-- ============================================================
-- Respaldo de PDFs de facturas de compra en Supabase Storage
-- Bucket privado: purchase-invoices (ruta: <org_id>/<invoice_id>.pdf)
-- ============================================================

-- 1. Columna pdf_path en purchase_invoices
ALTER TABLE public.purchase_invoices
  ADD COLUMN IF NOT EXISTS pdf_path text DEFAULT NULL;

-- 2. Bucket privado en Supabase Storage (solo PDF, max 10 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'purchase-invoices',
  'purchase-invoices',
  false,
  10485760,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public             = false,
    file_size_limit    = 10485760,
    allowed_mime_types = ARRAY['application/pdf'];

-- 3. Políticas RLS en storage.objects por organization_id
DROP POLICY IF EXISTS purchase_invoices_storage_select ON storage.objects;
CREATE POLICY purchase_invoices_storage_select
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'purchase-invoices'
    AND (storage.foldername(name))[1] = get_user_org_id()::text
  );

DROP POLICY IF EXISTS purchase_invoices_storage_insert ON storage.objects;
CREATE POLICY purchase_invoices_storage_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'purchase-invoices'
    AND (storage.foldername(name))[1] = get_user_org_id()::text
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  );

DROP POLICY IF EXISTS purchase_invoices_storage_update ON storage.objects;
CREATE POLICY purchase_invoices_storage_update
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'purchase-invoices'
    AND (storage.foldername(name))[1] = get_user_org_id()::text
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  )
  WITH CHECK (
    bucket_id = 'purchase-invoices'
    AND (storage.foldername(name))[1] = get_user_org_id()::text
    AND get_user_role() IN ('USER', 'ADMIN', 'SUPER_ADMIN')
  );

DROP POLICY IF EXISTS purchase_invoices_storage_delete ON storage.objects;
CREATE POLICY purchase_invoices_storage_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'purchase-invoices'
    AND (storage.foldername(name))[1] = get_user_org_id()::text
    AND get_user_role() IN ('ADMIN', 'SUPER_ADMIN')
  );

-- 4. RPC attach_purchase_invoice_pdf (USER+, valida org y prefijo de ruta)
CREATE OR REPLACE FUNCTION public.attach_purchase_invoice_pdf(
  p_invoice_id uuid,
  p_pdf_path   text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
BEGIN
  IF get_user_role() NOT IN ('USER', 'ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT organization_id INTO v_org_id
  FROM purchase_invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura no encontrada.';
  END IF;

  IF v_org_id IS DISTINCT FROM get_user_org_id() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_pdf_path IS NULL OR left(p_pdf_path, length(v_org_id::text) + 1) <> (v_org_id::text || '/') THEN
    RAISE EXCEPTION 'Ruta de archivo inválida.';
  END IF;

  UPDATE purchase_invoices
  SET pdf_path   = p_pdf_path,
      updated_at = now()
  WHERE id = p_invoice_id
    AND organization_id = v_org_id;
END;
$$;

REVOKE ALL ON FUNCTION public.attach_purchase_invoice_pdf(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attach_purchase_invoice_pdf(uuid, text) TO authenticated;
