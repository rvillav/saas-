-- ============================================================
-- Security hardening de los RPC SECURITY DEFINER
--
-- Corrige dos fallas:
--
-- 1. Escalada de privilegios / autorización rota:
--    Los RPC mutantes solo validaban pertenencia a la organización
--    (get_user_org_id) pero NO el rol. El gate de rol vivía únicamente
--    en los Server Actions, que no son el único camino al RPC: un
--    usuario autenticado (incluso VIEWER) puede invocar
--    /rest/v1/rpc/<fn> directamente con su JWT y saltarse el gate.
--    Además, sin REVOKE, las funciones conservan el EXECUTE por
--    defecto a PUBLIC. Se agrega validación de rol dentro de cada
--    función y se restringe EXECUTE a `authenticated`.
--
-- 2. IDOR cross-tenant en productos:
--    create_sale / create_rental / create_loan buscaban y
--    descontaban stock por `WHERE id = <product_id>` sin filtrar
--    organization_id. Al ser SECURITY DEFINER (bypass de RLS), un
--    usuario podía mutar el stock de un producto de otra organización
--    pasando un product_id ajeno. Se agrega `AND organization_id = p_org_id`
--    (create_purchase_invoice ya lo hacía).
--
-- Roles (idénticos a los Server Actions):
--   USER+  = ('USER','ADMIN','SUPER_ADMIN'):
--     create_sale, delete_sale, create_rental, return_rental,
--     create_loan, return_loan, create_purchase_invoice
--   ADMIN+ = ('ADMIN','SUPER_ADMIN'):
--     delete_rental, cancel_purchase_invoice
-- ============================================================

-- ── create_sale (USER+, org filter en products) ───────────────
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
  v_stock int;
  v_total numeric := 0;
  v_subtotal numeric;
  v_tax numeric;
  v_pm_label text;
BEGIN
  -- Validate org ownership — prevents IDOR when called from client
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
    SET current_stock = current_stock - (v_item->>'quantity')::int
    WHERE id = (v_item->>'product_id')::uuid
      AND organization_id = p_org_id;

    INSERT INTO sale_items (sale_id, product_id, quantity, unit_price)
    VALUES (
      v_sale_id,
      (v_item->>'product_id')::uuid,
      (v_item->>'quantity')::int,
      (v_item->>'unit_price')::numeric
    );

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

-- ── delete_sale (USER+) ───────────────────────────────────────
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

  -- Validate org ownership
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
    SET current_stock = current_stock + v_item.quantity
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

  DELETE FROM public.sales WHERE id = p_sale_id;
END;
$$;

-- ── create_rental (USER+, org filter en products) ─────────────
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
  p_user_id uuid DEFAULT NULL::uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stock int;
  v_rental_id uuid;
BEGIN
  -- Validate org ownership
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

  UPDATE products
  SET current_stock = current_stock - p_quantity
  WHERE id = p_product_id
    AND organization_id = p_org_id;

  INSERT INTO rentals (
    organization_id, product_id, client_name, client_rut,
    client_phone, client_email, quantity, daily_rate,
    start_date, expected_return_date, notes, status
  ) VALUES (
    p_org_id, p_product_id, p_client_name, p_client_rut,
    p_client_phone, p_client_email, p_quantity, p_daily_rate,
    p_start_date, p_expected_return_date, p_notes, 'ACTIVE'
  ) RETURNING id INTO v_rental_id;

  INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
  VALUES (
    p_org_id, p_product_id, 'OUT', p_quantity, p_user_id,
    'Arriendo a ' || p_client_name
  );

  RETURN v_rental_id;
END;
$$;

-- ── return_rental (USER+) ─────────────────────────────────────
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

  -- Validate org ownership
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
  SET current_stock = current_stock + v_rental.quantity
  WHERE id = v_rental.product_id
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

-- ── delete_rental (ADMIN+) ────────────────────────────────────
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

  -- Si estaba activo o vencido, devolver el stock
  IF v_rental.status IN ('ACTIVE', 'OVERDUE') THEN
    UPDATE products
    SET current_stock = current_stock + v_rental.quantity
    WHERE id = v_rental.product_id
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

-- ── create_loan (USER+, org filter en products) ───────────────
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
  p_user_id uuid DEFAULT NULL::uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stock int;
  v_loan_id uuid;
BEGIN
  -- Validate org ownership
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

  UPDATE products
  SET current_stock = current_stock - p_quantity
  WHERE id = p_product_id
    AND organization_id = p_org_id;

  INSERT INTO loans (
    organization_id, product_id, borrower_name, borrower_rut,
    borrower_phone, borrower_email, quantity,
    start_date, expected_return_date, notes, status
  ) VALUES (
    p_org_id, p_product_id, p_borrower_name, p_borrower_rut,
    p_borrower_phone, p_borrower_email, p_quantity,
    p_start_date, p_expected_return_date, p_notes, 'ACTIVE'
  ) RETURNING id INTO v_loan_id;

  INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
  VALUES (
    p_org_id, p_product_id, 'OUT', p_quantity, p_user_id,
    'Préstamo de insumo a ' || p_borrower_name
  );

  RETURN v_loan_id;
END;
$$;

-- ── return_loan (USER+) ───────────────────────────────────────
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

  -- Validate org ownership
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

  -- If returned, restore the stock. If lost, it is permanently gone (no stock restoration needed).
  IF p_status = 'RETURNED' THEN
    UPDATE products
    SET current_stock = current_stock + v_loan.quantity
    WHERE id = v_loan.product_id
      AND organization_id = v_loan.organization_id;

    INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
    VALUES (
      v_loan.organization_id, v_loan.product_id, 'IN', v_loan.quantity, p_user_id,
      'Devolución de préstamo de ' || v_loan.borrower_name
    );
  ELSIF p_status = 'LOST' THEN
    INSERT INTO inventory_movements (organization_id, product_id, type, quantity, user_id, notes)
    VALUES (
      v_loan.organization_id, v_loan.product_id, 'OUT', 0, p_user_id,
      'Préstamo de ' || v_loan.borrower_name || ' marcado como PERDIDO'
    );
  END IF;
END;
$$;

-- ── create_purchase_invoice (USER+) ───────────────────────────
-- Reproduce la versión de ingreso manual (20260622000000) + guard de rol.
CREATE OR REPLACE FUNCTION public.create_purchase_invoice(
  p_org_id          uuid,
  p_invoice_number  text,
  p_supplier_name   text,
  p_supplier_rut    text    DEFAULT NULL::text,
  p_purchase_date   date    DEFAULT CURRENT_DATE,
  p_notes           text    DEFAULT NULL::text,
  p_user_id         uuid    DEFAULT NULL::uuid,
  p_items           jsonb   DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice_id      uuid;
  v_item            jsonb;
  v_resolved        jsonb;
  v_resolved_items  jsonb := '[]'::jsonb;
  v_product_id      uuid;
  v_quantity        integer;
  v_unit_price      numeric;
  v_total           numeric := 0;
  v_subtotal        numeric;
  v_tax             numeric;
  v_prefix          text;
  v_next_num        integer;
  v_sku             text;
BEGIN
  -- Validar pertenencia a la organización
  IF p_org_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'La factura debe tener al menos un ítem.';
  END IF;

  -- Primera pasada: resolver product_id (buscar o crear) y acumular total
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_quantity   := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_purchase_price')::numeric;

    IF v_quantity < 1 THEN
      RAISE EXCEPTION 'La cantidad debe ser al menos 1.';
    END IF;

    -- Resolver product_id: usar el provisto o buscar/crear por nombre+marca
    IF v_item ? 'product_id'
       AND (v_item->>'product_id') IS NOT NULL
       AND (v_item->>'product_id') <> ''
    THEN
      v_product_id := (v_item->>'product_id')::uuid;
      IF NOT EXISTS (
        SELECT 1 FROM products
        WHERE id = v_product_id AND organization_id = p_org_id
      ) THEN
        RAISE EXCEPTION 'Producto no encontrado o no pertenece a la organización.';
      END IF;

    ELSE
      -- Ingreso manual: buscar por nombre + marca (case-insensitive)
      SELECT id INTO v_product_id
      FROM products
      WHERE organization_id = p_org_id
        AND lower(trim(name))  = lower(trim(v_item->>'product_name'))
        AND lower(trim(brand)) = lower(trim(v_item->>'brand'))
      LIMIT 1;

      IF v_product_id IS NULL THEN
        -- Generar SKU automático
        v_prefix := CASE v_item->>'category'
          WHEN 'MASCARILLA'          THEN 'MASC'
          WHEN 'CPAP'                THEN 'CPAP'
          WHEN 'TUBO_CALEFACCIONADO' THEN 'TUBO'
          ELSE                           'OTRO'
        END;

        SELECT COALESCE(
          MAX(
            CASE
              WHEN sku ~ ('^' || v_prefix || '-[0-9]+$')
              THEN split_part(sku, '-', 2)::integer
              ELSE 0
            END
          ),
          0
        ) + 1
        INTO v_next_num
        FROM products
        WHERE organization_id = p_org_id
          AND sku LIKE v_prefix || '-%';

        v_sku := v_prefix || '-' || lpad(v_next_num::text, 4, '0');

        INSERT INTO products (
          name, brand, category,
          unit_price, current_stock,
          organization_id, sku, description
        ) VALUES (
          trim(v_item->>'product_name'),
          trim(v_item->>'brand'),
          v_item->>'category',
          0, 0,
          p_org_id, v_sku, NULL
        )
        RETURNING id INTO v_product_id;
      END IF;
    END IF;

    v_total := v_total + (v_quantity * v_unit_price);

    -- Guardar ítem resuelto
    v_resolved_items := v_resolved_items || jsonb_build_array(
      jsonb_build_object(
        'product_id',          v_product_id,
        'quantity',            v_quantity,
        'unit_purchase_price', v_unit_price
      )
    );
  END LOOP;

  -- Desglose IVA: precios son IVA incluido → neto = total / 1.19
  v_subtotal := round(v_total / 1.19, 0);
  v_tax      := v_total - v_subtotal;

  -- Insertar cabecera de factura
  INSERT INTO purchase_invoices (
    organization_id, invoice_number, supplier_name, supplier_rut,
    purchase_date, subtotal, tax_amount, total_amount, notes, created_by
  ) VALUES (
    p_org_id, p_invoice_number, p_supplier_name, p_supplier_rut,
    p_purchase_date, v_subtotal, v_tax, v_total, p_notes, p_user_id
  )
  RETURNING id INTO v_invoice_id;

  -- Segunda pasada: insertar ítems, incrementar stock, registrar movimientos
  FOR v_resolved IN SELECT * FROM jsonb_array_elements(v_resolved_items)
  LOOP
    v_product_id := (v_resolved->>'product_id')::uuid;
    v_quantity   := (v_resolved->>'quantity')::integer;
    v_unit_price := (v_resolved->>'unit_purchase_price')::numeric;

    INSERT INTO purchase_invoice_items (
      purchase_invoice_id, product_id, quantity, unit_purchase_price
    ) VALUES (v_invoice_id, v_product_id, v_quantity, v_unit_price);

    UPDATE products
    SET current_stock  = current_stock + v_quantity,
        purchase_price = v_unit_price,
        updated_at     = now()
    WHERE id = v_product_id AND organization_id = p_org_id;

    INSERT INTO inventory_movements (
      organization_id, product_id, type, quantity, user_id, notes
    ) VALUES (
      p_org_id, v_product_id, 'IN', v_quantity, p_user_id,
      'Factura de compra N° ' || p_invoice_number || ' — ' || p_supplier_name
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$$;

-- ── cancel_purchase_invoice (ADMIN+) ──────────────────────────
CREATE OR REPLACE FUNCTION public.cancel_purchase_invoice(
  p_invoice_id uuid,
  p_user_id    uuid DEFAULT NULL::uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice   purchase_invoices%ROWTYPE;
  v_item      purchase_invoice_items%ROWTYPE;
  v_stock     integer;
BEGIN
  SELECT * INTO v_invoice
  FROM purchase_invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura no encontrada.';
  END IF;

  IF v_invoice.organization_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF v_invoice.status <> 'CONFIRMED' THEN
    RAISE EXCEPTION 'Solo se pueden anular facturas confirmadas (estado actual: %).', v_invoice.status;
  END IF;

  -- Validate sufficient stock before reversing
  FOR v_item IN
    SELECT * FROM purchase_invoice_items WHERE purchase_invoice_id = p_invoice_id
  LOOP
    SELECT current_stock INTO v_stock
    FROM products WHERE id = v_item.product_id FOR UPDATE;

    IF v_stock < v_item.quantity THEN
      RAISE EXCEPTION
        'No se puede anular: stock insuficiente para revertir el ítem (disponible: %, requerido: %).',
        v_stock, v_item.quantity;
    END IF;
  END LOOP;

  -- Reverse stock and record movements
  FOR v_item IN
    SELECT * FROM purchase_invoice_items WHERE purchase_invoice_id = p_invoice_id
  LOOP
    UPDATE products
    SET current_stock = current_stock - v_item.quantity,
        updated_at    = now()
    WHERE id = v_item.product_id AND organization_id = v_invoice.organization_id;

    INSERT INTO inventory_movements (
      organization_id, product_id, type, quantity, user_id, notes
    )
    VALUES (
      v_invoice.organization_id, v_item.product_id, 'OUT', v_item.quantity, p_user_id,
      'Anulación factura de compra N° ' || v_invoice.invoice_number
    );
  END LOOP;

  -- Mark as cancelled
  UPDATE purchase_invoices
  SET status     = 'CANCELLED',
      updated_at = now()
  WHERE id = p_invoice_id;
END;
$$;

-- ── Restringir EXECUTE: quitar el grant por defecto a PUBLIC/anon ──
REVOKE EXECUTE ON FUNCTION
  public.create_sale(uuid, text, text, text, text, text, text, jsonb, uuid),
  public.delete_sale(uuid, uuid),
  public.create_rental(uuid, uuid, text, text, text, text, integer, numeric, date, date, text, uuid),
  public.return_rental(uuid, uuid),
  public.delete_rental(uuid, uuid),
  public.create_loan(uuid, uuid, text, text, text, text, integer, date, date, text, uuid),
  public.return_loan(uuid, text, uuid),
  public.create_purchase_invoice(uuid, text, text, text, date, text, uuid, jsonb),
  public.cancel_purchase_invoice(uuid, uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.create_sale(uuid, text, text, text, text, text, text, jsonb, uuid),
  public.delete_sale(uuid, uuid),
  public.create_rental(uuid, uuid, text, text, text, text, integer, numeric, date, date, text, uuid),
  public.return_rental(uuid, uuid),
  public.delete_rental(uuid, uuid),
  public.create_loan(uuid, uuid, text, text, text, text, integer, date, date, text, uuid),
  public.return_loan(uuid, text, uuid),
  public.create_purchase_invoice(uuid, text, text, text, date, text, uuid, jsonb),
  public.cancel_purchase_invoice(uuid, uuid)
TO authenticated;
