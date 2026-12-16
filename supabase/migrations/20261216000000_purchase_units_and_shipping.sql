-- ============================================================
-- Trazabilidad de unidades por factura de compra (Serie, Lote,
-- Vencimiento) + costo de despacho separado + anti-duplicados
-- ============================================================

-- ── 1. Columnas adicionales en purchase_invoices e items ─────
ALTER TABLE public.purchase_invoices
  ADD COLUMN IF NOT EXISTS shipping_cost numeric NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0);

ALTER TABLE public.purchase_invoice_items
  ADD COLUMN IF NOT EXISTS supplier_code text DEFAULT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_invoices_unique_confirmed
  ON public.purchase_invoices (organization_id, lower(trim(supplier_rut)), lower(trim(invoice_number)))
  WHERE status = 'CONFIRMED' AND supplier_rut IS NOT NULL AND trim(supplier_rut) <> '';

-- ── 2. Tabla product_units (series, lotes y vencimientos) ────
CREATE TABLE IF NOT EXISTS public.product_units (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id               uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  purchase_invoice_id      uuid DEFAULT NULL REFERENCES public.purchase_invoices(id) ON DELETE SET NULL,
  purchase_invoice_item_id uuid DEFAULT NULL REFERENCES public.purchase_invoice_items(id) ON DELETE SET NULL,
  serial_number            text DEFAULT NULL,
  lot_number               text DEFAULT NULL,
  expiration_date          date DEFAULT NULL,
  purchase_price           numeric NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  status                   text NOT NULL DEFAULT 'IN_STOCK'
                           CHECK (status IN ('IN_STOCK', 'SOLD', 'RENTED', 'LOANED', 'CANCELLED')),
  notes                    text DEFAULT NULL,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_units_org_product_status
  ON public.product_units (organization_id, product_id, status);

CREATE INDEX IF NOT EXISTS idx_product_units_invoice
  ON public.product_units (purchase_invoice_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_units_unique_active_serial
  ON public.product_units (organization_id, lower(trim(serial_number)))
  WHERE serial_number IS NOT NULL AND trim(serial_number) <> '' AND status <> 'CANCELLED';

-- ── 3. RLS en product_units ──────────────────────────────────
ALTER TABLE public.product_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_units FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_units_select ON public.product_units;
CREATE POLICY product_units_select ON public.product_units FOR SELECT
  USING (organization_id = get_user_org_id());

DROP POLICY IF EXISTS product_units_insert ON public.product_units;
CREATE POLICY product_units_insert ON public.product_units FOR INSERT
  WITH CHECK (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  );

DROP POLICY IF EXISTS product_units_update ON public.product_units;
CREATE POLICY product_units_update ON public.product_units FOR UPDATE
  USING (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  )
  WITH CHECK (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  );

DROP POLICY IF EXISTS product_units_delete ON public.product_units;
CREATE POLICY product_units_delete ON public.product_units FOR DELETE
  USING (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('ADMIN', 'SUPER_ADMIN')
  );

-- ── 4. RPC create_purchase_invoice (USER+) ───────────────────
-- Soporta shipping_cost y array opcional `units` por ítem con
-- serial_number, lot_number y expiration_date.
DROP FUNCTION IF EXISTS public.create_purchase_invoice(uuid, text, text, text, date, text, uuid, jsonb);

CREATE OR REPLACE FUNCTION public.create_purchase_invoice(
  p_org_id          uuid,
  p_invoice_number  text,
  p_supplier_name   text,
  p_supplier_rut    text    DEFAULT NULL::text,
  p_purchase_date   date    DEFAULT CURRENT_DATE,
  p_notes           text    DEFAULT NULL::text,
  p_user_id         uuid    DEFAULT NULL::uuid,
  p_items           jsonb   DEFAULT '[]'::jsonb,
  p_shipping_cost   numeric DEFAULT 0
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice_id      uuid;
  v_item_id         uuid;
  v_item            jsonb;
  v_unit            jsonb;
  v_resolved        jsonb;
  v_resolved_items  jsonb := '[]'::jsonb;
  v_product_id      uuid;
  v_quantity        integer;
  v_unit_price      numeric;
  v_supplier_code   text;
  v_units           jsonb;
  v_shipping        numeric := GREATEST(0, COALESCE(p_shipping_cost, 0));
  v_total           numeric := 0;
  v_subtotal        numeric;
  v_tax             numeric;
  v_prefix          text;
  v_next_num        integer;
  v_sku             text;
  v_serial          text;
  v_lot             text;
  v_exp_text        text;
  v_exp_date        date;
BEGIN
  IF p_org_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'La factura debe tener al menos un ítem.';
  END IF;

  -- Evitar factura duplicada para el mismo proveedor
  IF p_supplier_rut IS NOT NULL AND trim(p_supplier_rut) <> '' THEN
    IF EXISTS (
      SELECT 1 FROM purchase_invoices
      WHERE organization_id = p_org_id
        AND status = 'CONFIRMED'
        AND lower(trim(supplier_rut)) = lower(trim(p_supplier_rut))
        AND lower(trim(invoice_number)) = lower(trim(p_invoice_number))
    ) THEN
      RAISE EXCEPTION 'Ya existe una factura confirmada N° % para el proveedor %.', p_invoice_number, p_supplier_rut;
    END IF;
  END IF;

  -- Primera pasada: resolver product_id (buscar o crear) y acumular total
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_quantity      := (v_item->>'quantity')::integer;
    v_unit_price    := (v_item->>'unit_purchase_price')::numeric;
    v_supplier_code := NULLIF(trim(COALESCE(v_item->>'supplier_code', '')), '');
    v_units         := COALESCE(v_item->'units', '[]'::jsonb);

    IF v_quantity < 1 THEN
      RAISE EXCEPTION 'La cantidad debe ser al menos 1.';
    END IF;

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
      SELECT id INTO v_product_id
      FROM products
      WHERE organization_id = p_org_id
        AND lower(trim(name))  = lower(trim(v_item->>'product_name'))
        AND lower(trim(brand)) = lower(trim(v_item->>'brand'))
      LIMIT 1;

      IF v_product_id IS NULL THEN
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

    v_resolved_items := v_resolved_items || jsonb_build_array(
      jsonb_build_object(
        'product_id',          v_product_id,
        'quantity',            v_quantity,
        'unit_purchase_price', v_unit_price,
        'supplier_code',       v_supplier_code,
        'units',               v_units
      )
    );
  END LOOP;

  v_total    := v_total + v_shipping;
  v_subtotal := round(v_total / 1.19, 0);
  v_tax      := v_total - v_subtotal;

  INSERT INTO purchase_invoices (
    organization_id, invoice_number, supplier_name, supplier_rut,
    purchase_date, subtotal, tax_amount, total_amount, shipping_cost, notes, created_by
  ) VALUES (
    p_org_id, trim(p_invoice_number), trim(p_supplier_name), NULLIF(trim(COALESCE(p_supplier_rut, '')), ''),
    p_purchase_date, v_subtotal, v_tax, v_total, v_shipping, p_notes, p_user_id
  )
  RETURNING id INTO v_invoice_id;

  -- Segunda pasada: insertar ítems, unidades seriadas, stock y movimientos
  FOR v_resolved IN SELECT * FROM jsonb_array_elements(v_resolved_items)
  LOOP
    v_product_id    := (v_resolved->>'product_id')::uuid;
    v_quantity      := (v_resolved->>'quantity')::integer;
    v_unit_price    := (v_resolved->>'unit_purchase_price')::numeric;
    v_supplier_code := NULLIF(trim(COALESCE(v_resolved->>'supplier_code', '')), '');
    v_units         := COALESCE(v_resolved->'units', '[]'::jsonb);

    INSERT INTO purchase_invoice_items (
      purchase_invoice_id, product_id, quantity, unit_purchase_price, supplier_code
    ) VALUES (v_invoice_id, v_product_id, v_quantity, v_unit_price, v_supplier_code)
    RETURNING id INTO v_item_id;

    -- Insertar trazabilidad de unidades (serie / lote / vencimiento)
    IF jsonb_typeof(v_units) = 'array' AND jsonb_array_length(v_units) > 0 THEN
      FOR v_unit IN SELECT * FROM jsonb_array_elements(v_units)
      LOOP
        v_serial   := NULLIF(trim(COALESCE(v_unit->>'serial_number', '')), '');
        v_lot      := NULLIF(trim(COALESCE(v_unit->>'lot_number', '')), '');
        v_exp_text := NULLIF(trim(COALESCE(v_unit->>'expiration_date', '')), '');
        v_exp_date := CASE
          WHEN v_exp_text ~ '^\d{4}-\d{2}-\d{2}$' THEN v_exp_text::date
          ELSE NULL
        END;

        IF v_serial IS NOT NULL OR v_lot IS NOT NULL OR v_exp_date IS NOT NULL THEN
          IF v_serial IS NOT NULL AND EXISTS (
            SELECT 1 FROM product_units
            WHERE organization_id = p_org_id
              AND lower(trim(serial_number)) = lower(v_serial)
              AND status <> 'CANCELLED'
          ) THEN
            RAISE EXCEPTION 'El número de serie "%" ya se encuentra registrado en bodega.', v_serial;
          END IF;

          INSERT INTO product_units (
            organization_id, product_id, purchase_invoice_id, purchase_invoice_item_id,
            serial_number, lot_number, expiration_date, purchase_price, status
          ) VALUES (
            p_org_id, v_product_id, v_invoice_id, v_item_id,
            v_serial, v_lot, v_exp_date, v_unit_price, 'IN_STOCK'
          );
        END IF;
      END LOOP;
    END IF;

    UPDATE products
    SET current_stock  = current_stock + v_quantity,
        purchase_price = v_unit_price,
        updated_at     = now()
    WHERE id = v_product_id AND organization_id = p_org_id;

    INSERT INTO inventory_movements (
      organization_id, product_id, type, quantity, user_id, notes
    ) VALUES (
      p_org_id, v_product_id, 'IN', v_quantity, p_user_id,
      'Factura de compra N° ' || trim(p_invoice_number) || ' — ' || trim(p_supplier_name)
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_purchase_invoice(uuid, text, text, text, date, text, uuid, jsonb, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_purchase_invoice(uuid, text, text, text, date, text, uuid, jsonb, numeric) TO authenticated;

-- ── 5. RPC cancel_purchase_invoice (ADMIN+) ──────────────────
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

  FOR v_item IN
    SELECT * FROM purchase_invoice_items WHERE purchase_invoice_id = p_invoice_id
  LOOP
    UPDATE products
    SET current_stock = current_stock - v_item.quantity,
        updated_at    = now()
    WHERE id = v_item.product_id AND organization_id = v_invoice.organization_id;

    INSERT INTO inventory_movements (
      organization_id, product_id, type, quantity, user_id, notes
    ) VALUES (
      v_invoice.organization_id, v_item.product_id, 'OUT', v_item.quantity, p_user_id,
      'Anulación factura de compra N° ' || v_invoice.invoice_number
    );
  END LOOP;

  -- Marcar unidades asociadas como anuladas
  UPDATE product_units
  SET status     = 'CANCELLED',
      updated_at = now()
  WHERE purchase_invoice_id = p_invoice_id
    AND organization_id = v_invoice.organization_id
    AND status = 'IN_STOCK';

  UPDATE purchase_invoices
  SET status     = 'CANCELLED',
      updated_at = now()
  WHERE id = p_invoice_id;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_purchase_invoice(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_purchase_invoice(uuid, uuid) TO authenticated;
