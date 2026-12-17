-- ============================================================
-- MedStock Mejoras Integrales:
-- 1. Tabla clients (directorio de clientes / pacientes) con RLS
-- 2. products.min_stock configurable por producto
-- 3. Vinculación de product_units con sales, rentals y loans
-- 4. rentals.serial_number snapshot para contratos PDF
-- 5. RPC adjust_product_stock (ajustes auditados con motivo)
-- 6. Actualización de create_sale, delete_sale, create_rental,
--    return_rental, delete_rental, create_loan, return_loan
--    manteniendo hardening de org + rol + REVOKE/GRANT
-- ============================================================

-- ── 1. Tabla clients ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.clients (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  full_name       text NOT NULL,
  rut             text DEFAULT NULL,
  phone           text DEFAULT NULL,
  email           text DEFAULT NULL,
  address         text DEFAULT NULL,
  notes           text DEFAULT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_org_name
  ON public.clients (organization_id, lower(full_name));

CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_org_rut_unique
  ON public.clients (organization_id, lower(trim(rut)))
  WHERE rut IS NOT NULL AND trim(rut) <> '';

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clients_select ON public.clients;
CREATE POLICY clients_select ON public.clients FOR SELECT
  USING (organization_id = get_user_org_id());

DROP POLICY IF EXISTS clients_insert ON public.clients;
CREATE POLICY clients_insert ON public.clients FOR INSERT
  WITH CHECK (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  );

DROP POLICY IF EXISTS clients_update ON public.clients;
CREATE POLICY clients_update ON public.clients FOR UPDATE
  USING (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  )
  WITH CHECK (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  );

DROP POLICY IF EXISTS clients_delete ON public.clients;
CREATE POLICY clients_delete ON public.clients FOR DELETE
  USING (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('ADMIN', 'SUPER_ADMIN')
  );

-- ── 2. products.min_stock ────────────────────────────────────
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS min_stock integer NOT NULL DEFAULT 3 CHECK (min_stock >= 0);

-- ── 3. Vinculación de product_units y rentals.serial_number ──
ALTER TABLE public.product_units
  ADD COLUMN IF NOT EXISTS sale_id   uuid DEFAULT NULL REFERENCES public.sales(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rental_id uuid DEFAULT NULL REFERENCES public.rentals(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS loan_id   uuid DEFAULT NULL REFERENCES public.loans(id) ON DELETE SET NULL;

ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS serial_number text DEFAULT NULL;

ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS serial_number text DEFAULT NULL;

-- ── 4. RPC adjust_product_stock (USER+) ──────────────────────
CREATE OR REPLACE FUNCTION public.adjust_product_stock(
  p_product_id uuid,
  p_delta      integer,
  p_reason     text,
  p_notes      text DEFAULT NULL,
  p_user_id    uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id    uuid := get_user_org_id();
  v_stock     integer;
  v_new_stock integer;
  v_mov_type  text;
  v_note_text text;
BEGIN
  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_delta = 0 THEN
    RAISE EXCEPTION 'El ajuste debe ser distinto de cero.';
  END IF;

  SELECT current_stock INTO v_stock
  FROM products
  WHERE id = p_product_id AND organization_id = v_org_id
  FOR UPDATE;

  IF v_stock IS NULL THEN
    RAISE EXCEPTION 'Producto no encontrado.';
  END IF;

  v_new_stock := v_stock + p_delta;
  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'El stock resultante no puede ser negativo (actual: %, ajuste: %).', v_stock, p_delta;
  END IF;

  UPDATE products
  SET current_stock = v_new_stock,
      updated_at    = now()
  WHERE id = p_product_id AND organization_id = v_org_id;

  v_mov_type := CASE WHEN p_delta > 0 THEN 'IN' ELSE 'OUT' END;
  v_note_text := 'Ajuste (' || trim(p_reason) || ')' ||
    CASE WHEN p_notes IS NOT NULL AND trim(p_notes) <> '' THEN ' · ' || trim(p_notes) ELSE '' END;

  INSERT INTO inventory_movements (
    organization_id, product_id, type, quantity, user_id, notes
  ) VALUES (
    v_org_id, p_product_id, v_mov_type, abs(p_delta), p_user_id, v_note_text
  );

  RETURN v_new_stock;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_product_stock(uuid, integer, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_product_stock(uuid, integer, text, text, uuid) TO authenticated;

-- ── 5. create_sale (soporta unit_ids opcional por ítem) ──────
CREATE OR REPLACE FUNCTION public.create_sale(
  p_org_id uuid,
  p_client_name text,
  p_client_rut text DEFAULT NULL::text,
  p_client_email text DEFAULT NULL::text,
  p_client_phone text DEFAULT NULL::text,
  p_payment_method text DEFAULT 'CASH'::text,
  p_notes text DEFAULT NULL::text,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_user_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale_id uuid;
  v_sale_number int;
  v_item jsonb;
  v_unit_id uuid;
  v_stock int;
  v_total numeric := 0;
  v_subtotal numeric;
  v_tax numeric;
  v_pm_label text;
BEGIN
  IF p_org_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'La venta debe tener al menos un producto.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_total := v_total + (v_item->>'quantity')::int * (v_item->>'unit_price')::numeric;
  END LOOP;

  v_subtotal := ROUND(v_total / 1.19);
  v_tax := v_total - v_subtotal;

  INSERT INTO sales (
    organization_id, client_name, client_rut, client_email, client_phone,
    payment_method, notes, subtotal, tax_amount, total_amount, status
  ) VALUES (
    p_org_id, p_client_name, p_client_rut, p_client_email, p_client_phone,
    p_payment_method, p_notes, v_subtotal, v_tax, v_total, 'COMPLETED'
  ) RETURNING id, sale_number INTO v_sale_id, v_sale_number;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT current_stock INTO v_stock
    FROM products
    WHERE id = (v_item->>'product_id')::uuid
      AND organization_id = p_org_id
    FOR UPDATE;

    IF v_stock IS NULL THEN
      RAISE EXCEPTION 'Producto no encontrado: %', (v_item->>'product_id');
    END IF;

    IF v_stock < (v_item->>'quantity')::int THEN
      RAISE EXCEPTION 'Stock insuficiente para producto %. Disponible: %, Solicitado: %',
        (v_item->>'product_id'), v_stock, (v_item->>'quantity');
    END IF;

    UPDATE products
    SET current_stock = current_stock - (v_item->>'quantity')::int,
        updated_at    = now()
    WHERE id = (v_item->>'product_id')::uuid
      AND organization_id = p_org_id;

    INSERT INTO sale_items (sale_id, product_id, quantity, unit_price)
    VALUES (
      v_sale_id,
      (v_item->>'product_id')::uuid,
      (v_item->>'quantity')::int,
      (v_item->>'unit_price')::numeric
    );

    -- Marcar unidades seriadas seleccionadas como SOLD
    IF v_item ? 'unit_ids' AND jsonb_typeof(v_item->'unit_ids') = 'array' THEN
      FOR v_unit_id IN
        SELECT (elem#>>'{}')::uuid FROM jsonb_array_elements(v_item->'unit_ids') AS elem
      LOOP
        UPDATE product_units
        SET status     = 'SOLD',
            sale_id    = v_sale_id,
            updated_at = now()
        WHERE id = v_unit_id
          AND organization_id = p_org_id
          AND product_id = (v_item->>'product_id')::uuid
          AND status = 'IN_STOCK';
      END LOOP;
    END IF;

    INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
    VALUES (
      p_org_id,
      (v_item->>'product_id')::uuid,
      'OUT',
      (v_item->>'quantity')::int,
      p_user_id,
      'Venta N° ' || LPAD(v_sale_number::text, 4, '0') || ' — ' || p_client_name
    );
  END LOOP;

  v_pm_label := CASE p_payment_method
    WHEN 'CASH' THEN 'Efectivo'
    WHEN 'TRANSFER' THEN 'Transferencia'
    WHEN 'CARD' THEN 'Tarjeta'
    WHEN 'CHECK' THEN 'Cheque'
    ELSE p_payment_method
  END;

  INSERT INTO cash_transactions (
    organization_id, type, category, amount, description,
    reference_type, reference_id, transaction_date, created_by
  ) VALUES (
    p_org_id, 'INCOME', 'VENTA', v_total,
    'Venta N° ' || LPAD(v_sale_number::text, 4, '0') || ' a ' || p_client_name || ' — ' || v_pm_label,
    'SALE', v_sale_id, CURRENT_DATE, p_user_id
  );

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'sale_number', v_sale_number,
    'total_amount', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_sale(uuid, text, text, text, text, text, text, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_sale(uuid, text, text, text, text, text, text, jsonb, uuid) TO authenticated;

-- ── 6. delete_sale (restaura product_units a IN_STOCK) ───────
CREATE OR REPLACE FUNCTION public.delete_sale(
  p_sale_id uuid,
  p_user_id uuid DEFAULT NULL::uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale record;
  v_item record;
  v_org_id uuid;
BEGIN
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venta no encontrada.';
  END IF;

  IF v_sale.organization_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  v_org_id := v_sale.organization_id;

  FOR v_item IN
    SELECT product_id, quantity FROM public.sale_items WHERE sale_id = p_sale_id
  LOOP
    UPDATE public.products
    SET current_stock = current_stock + v_item.quantity,
        updated_at    = now()
    WHERE id = v_item.product_id
      AND organization_id = v_org_id;

    INSERT INTO public.inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
    VALUES (
      v_org_id,
      v_item.product_id,
      'IN',
      v_item.quantity,
      p_user_id,
      'Reversión por venta eliminada (N° ' || LPAD(v_sale.sale_number::text, 4, '0') || ') — Cliente: ' || v_sale.client_name
    );
  END LOOP;

  UPDATE public.product_units
  SET status     = 'IN_STOCK',
      sale_id    = NULL,
      updated_at = now()
  WHERE sale_id = p_sale_id
    AND organization_id = v_org_id;

  DELETE FROM public.sales WHERE id = p_sale_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_sale(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_sale(uuid, uuid) TO authenticated;

-- ── 7. create_rental / return_rental / delete_rental (series) ─
DROP FUNCTION IF EXISTS public.create_rental(uuid, uuid, text, text, text, text, integer, numeric, date, date, text, uuid);

CREATE OR REPLACE FUNCTION public.create_rental(
  p_org_id uuid,
  p_product_id uuid,
  p_client_name text,
  p_client_rut text DEFAULT NULL::text,
  p_client_phone text DEFAULT NULL::text,
  p_client_email text DEFAULT NULL::text,
  p_quantity integer DEFAULT 1,
  p_daily_rate numeric DEFAULT 0,
  p_start_date date DEFAULT CURRENT_DATE,
  p_expected_return_date date DEFAULT NULL::date,
  p_notes text DEFAULT NULL::text,
  p_user_id uuid DEFAULT NULL::uuid,
  p_unit_id uuid DEFAULT NULL::uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stock int;
  v_rental_id uuid;
  v_serial text := NULL;
BEGIN
  IF p_org_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_quantity < 1 THEN
    RAISE EXCEPTION 'La cantidad debe ser al menos 1.';
  END IF;

  SELECT current_stock INTO v_stock
  FROM products
  WHERE id = p_product_id
    AND organization_id = p_org_id
  FOR UPDATE;

  IF v_stock IS NULL THEN
    RAISE EXCEPTION 'Producto no encontrado.';
  END IF;

  IF v_stock < p_quantity THEN
    RAISE EXCEPTION 'Stock insuficiente. Disponible: %, Solicitado: %', v_stock, p_quantity;
  END IF;

  IF p_unit_id IS NOT NULL THEN
    SELECT serial_number INTO v_serial
    FROM product_units
    WHERE id = p_unit_id
      AND organization_id = p_org_id
      AND product_id = p_product_id
      AND status = 'IN_STOCK'
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La serie seleccionada no está disponible en bodega.';
    END IF;
  END IF;

  UPDATE products
  SET current_stock = current_stock - p_quantity,
      updated_at    = now()
  WHERE id = p_product_id
    AND organization_id = p_org_id;

  INSERT INTO rentals (
    organization_id, product_id, client_name, client_rut,
    client_phone, client_email, quantity, daily_rate,
    start_date, expected_return_date, notes, status, serial_number
  ) VALUES (
    p_org_id, p_product_id, p_client_name, p_client_rut,
    p_client_phone, p_client_email, p_quantity, p_daily_rate,
    p_start_date, p_expected_return_date, p_notes, 'ACTIVE', v_serial
  ) RETURNING id INTO v_rental_id;

  IF p_unit_id IS NOT NULL THEN
    UPDATE product_units
    SET status     = 'RENTED',
        rental_id  = v_rental_id,
        updated_at = now()
    WHERE id = p_unit_id
      AND organization_id = p_org_id;
  END IF;

  INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
  VALUES (
    p_org_id, p_product_id, 'OUT', p_quantity, p_user_id,
    'Arriendo a ' || p_client_name || CASE WHEN v_serial IS NOT NULL THEN ' (S/N: ' || v_serial || ')' ELSE '' END
  );

  RETURN v_rental_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_rental(uuid, uuid, text, text, text, text, integer, numeric, date, date, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_rental(uuid, uuid, text, text, text, text, integer, numeric, date, date, text, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.return_rental(
  p_rental_id uuid,
  p_user_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rental rentals%ROWTYPE;
  v_product_name text;
  v_days int;
  v_total numeric;
  v_org_id uuid;
BEGIN
  SELECT * INTO v_rental
  FROM rentals
  WHERE id = p_rental_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Arriendo no encontrado.';
  END IF;

  IF v_rental.organization_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF v_rental.status <> 'ACTIVE' AND v_rental.status <> 'OVERDUE' THEN
    RAISE EXCEPTION 'Este arriendo no se puede devolver (estado: %).', v_rental.status;
  END IF;

  v_org_id := v_rental.organization_id;

  UPDATE rentals
  SET status = 'RETURNED',
      actual_return_date = CURRENT_DATE,
      updated_at = now()
  WHERE id = p_rental_id;

  UPDATE products
  SET current_stock = current_stock + v_rental.quantity,
      updated_at    = now()
  WHERE id = v_rental.product_id
    AND organization_id = v_org_id;

  UPDATE product_units
  SET status     = 'IN_STOCK',
      rental_id  = NULL,
      updated_at = now()
  WHERE rental_id = p_rental_id
    AND organization_id = v_org_id;

  SELECT name INTO v_product_name FROM products WHERE id = v_rental.product_id;

  INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
  VALUES (
    v_org_id, v_rental.product_id, 'IN', v_rental.quantity, p_user_id,
    'Devolución arriendo de ' || v_rental.client_name
  );

  v_days := GREATEST(1, CURRENT_DATE - v_rental.start_date);
  v_total := v_days * v_rental.daily_rate * v_rental.quantity;

  INSERT INTO cash_transactions (
    organization_id, type, category, amount, description,
    reference_type, reference_id, transaction_date, created_by
  ) VALUES (
    v_org_id, 'INCOME', 'ARRIENDO', v_total,
    'Arriendo devuelto — ' || v_rental.client_name || ' (' || COALESCE(v_product_name, 'Equipo') || ', ' || v_days || ' días)',
    'RENTAL', p_rental_id, CURRENT_DATE, p_user_id
  );

  RETURN jsonb_build_object(
    'rental_id', p_rental_id,
    'days', v_days,
    'total', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.return_rental(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.return_rental(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_rental(
  p_rental_id uuid,
  p_user_id   uuid DEFAULT NULL::uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rental rentals%ROWTYPE;
BEGIN
  SELECT * INTO v_rental
  FROM rentals
  WHERE id = p_rental_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Arriendo no encontrado.';
  END IF;

  IF v_rental.organization_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF v_rental.status IN ('ACTIVE', 'OVERDUE') THEN
    UPDATE products
    SET current_stock = current_stock + v_rental.quantity,
        updated_at    = now()
    WHERE id = v_rental.product_id
      AND organization_id = v_rental.organization_id;

    UPDATE product_units
    SET status     = 'IN_STOCK',
        rental_id  = NULL,
        updated_at = now()
    WHERE rental_id = p_rental_id
      AND organization_id = v_rental.organization_id;

    INSERT INTO inventory_movements (
      organization_id, product_id, type, quantity, user_id, notes
    ) VALUES (
      v_rental.organization_id,
      v_rental.product_id,
      'IN',
      v_rental.quantity,
      p_user_id,
      'Eliminacion de arriendo — ' || v_rental.client_name
    );
  END IF;

  DELETE FROM rentals WHERE id = p_rental_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_rental(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_rental(uuid, uuid) TO authenticated;

-- ── 8. create_loan / return_loan (soporta p_unit_id opcional) ─
DROP FUNCTION IF EXISTS public.create_loan(uuid, uuid, text, text, text, text, integer, date, date, text, uuid);

CREATE OR REPLACE FUNCTION public.create_loan(
  p_org_id uuid,
  p_product_id uuid,
  p_borrower_name text,
  p_borrower_rut text DEFAULT NULL::text,
  p_borrower_phone text DEFAULT NULL::text,
  p_borrower_email text DEFAULT NULL::text,
  p_quantity integer DEFAULT 1,
  p_start_date date DEFAULT CURRENT_DATE,
  p_expected_return_date date DEFAULT NULL::date,
  p_notes text DEFAULT NULL::text,
  p_user_id uuid DEFAULT NULL::uuid,
  p_unit_id uuid DEFAULT NULL::uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stock int;
  v_loan_id uuid;
  v_serial text := NULL;
BEGIN
  IF p_org_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_quantity < 1 THEN
    RAISE EXCEPTION 'La cantidad debe ser al menos 1.';
  END IF;

  SELECT current_stock INTO v_stock
  FROM products
  WHERE id = p_product_id
    AND organization_id = p_org_id
  FOR UPDATE;

  IF v_stock IS NULL THEN
    RAISE EXCEPTION 'Producto no encontrado.';
  END IF;

  IF v_stock < p_quantity THEN
    RAISE EXCEPTION 'Stock insuficiente. Disponible: %, Solicitado: %', v_stock, p_quantity;
  END IF;

  IF p_unit_id IS NOT NULL THEN
    SELECT serial_number INTO v_serial
    FROM product_units
    WHERE id = p_unit_id
      AND organization_id = p_org_id
      AND product_id = p_product_id
      AND status = 'IN_STOCK'
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La serie seleccionada no está disponible en bodega.';
    END IF;
  END IF;

  UPDATE products
  SET current_stock = current_stock - p_quantity,
      updated_at    = now()
  WHERE id = p_product_id
    AND organization_id = p_org_id;

  INSERT INTO loans (
    organization_id, product_id, borrower_name, borrower_rut,
    borrower_phone, borrower_email, quantity,
    start_date, expected_return_date, notes, status, serial_number
  ) VALUES (
    p_org_id, p_product_id, p_borrower_name, p_borrower_rut,
    p_borrower_phone, p_borrower_email, p_quantity,
    p_start_date, p_expected_return_date, p_notes, 'ACTIVE', v_serial
  ) RETURNING id INTO v_loan_id;

  IF p_unit_id IS NOT NULL THEN
    UPDATE product_units
    SET status     = 'LOANED',
        loan_id    = v_loan_id,
        updated_at = now()
    WHERE id = p_unit_id
      AND organization_id = p_org_id;
  END IF;

  INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
  VALUES (
    p_org_id, p_product_id, 'OUT', p_quantity, p_user_id,
    'Préstamo de insumo a ' || p_borrower_name || CASE WHEN v_serial IS NOT NULL THEN ' (S/N: ' || v_serial || ')' ELSE '' END
  );

  RETURN v_loan_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_loan(uuid, uuid, text, text, text, text, integer, date, date, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_loan(uuid, uuid, text, text, text, text, integer, date, date, text, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.return_loan(
  p_loan_id uuid,
  p_status text DEFAULT 'RETURNED',
  p_user_id uuid DEFAULT NULL::uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan loans%ROWTYPE;
BEGIN
  SELECT * INTO v_loan
  FROM loans
  WHERE id = p_loan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Préstamo no encontrado.';
  END IF;

  IF v_loan.organization_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF v_loan.status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'Este préstamo no está activo (estado: %).', v_loan.status;
  END IF;

  IF p_status NOT IN ('RETURNED', 'LOST') THEN
    RAISE EXCEPTION 'Estado no válido: %', p_status;
  END IF;

  UPDATE loans
  SET status = p_status,
      actual_return_date = CURRENT_DATE,
      updated_at = now()
  WHERE id = p_loan_id;

  IF p_status = 'RETURNED' THEN
    UPDATE products
    SET current_stock = current_stock + v_loan.quantity,
        updated_at    = now()
    WHERE id = v_loan.product_id
      AND organization_id = v_loan.organization_id;

    UPDATE product_units
    SET status     = 'IN_STOCK',
        loan_id    = NULL,
        updated_at = now()
    WHERE loan_id = p_loan_id
      AND organization_id = v_loan.organization_id;

    INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
    VALUES (
      v_loan.organization_id, v_loan.product_id, 'IN', v_loan.quantity, p_user_id,
      'Devolución de préstamo de ' || v_loan.borrower_name
    );
  ELSIF p_status = 'LOST' THEN
    UPDATE product_units
    SET status     = 'CANCELLED',
        updated_at = now()
    WHERE loan_id = p_loan_id
      AND organization_id = v_loan.organization_id;

    INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
    VALUES (
      v_loan.organization_id, v_loan.product_id, 'OUT', 0, p_user_id,
      'Préstamo de ' || v_loan.borrower_name || ' marcado como PERDIDO'
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.return_loan(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.return_loan(uuid, text, uuid) TO authenticated;
