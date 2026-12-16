-- ============================================================
-- 1. Datos de marca por organización
--
-- Hasta ahora "CPAP Osorno" estaba fijo en el código (PDF de
-- cotizaciones/arriendos y detalle de cotización). Para vender el
-- producto a otras organizaciones, cada org define sus propios datos
-- de contacto, que se imprimen en los documentos.
--
-- La política organizations_update existente (ADMIN de la org o
-- SUPER_ADMIN, con WITH CHECK) ya cubre la edición de estas columnas.
-- ============================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS rut        text,
  ADD COLUMN IF NOT EXISTS website    text,
  ADD COLUMN IF NOT EXISTS phone      text,
  ADD COLUMN IF NOT EXISTS email      text,
  ADD COLUMN IF NOT EXISTS address    text,
  ADD COLUMN IF NOT EXISTS logo_url   text;

ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_legal_name_len CHECK (legal_name IS NULL OR char_length(legal_name) <= 200),
  ADD CONSTRAINT organizations_rut_len        CHECK (rut        IS NULL OR char_length(rut)        <= 20),
  ADD CONSTRAINT organizations_website_len    CHECK (website    IS NULL OR char_length(website)    <= 200),
  ADD CONSTRAINT organizations_phone_len      CHECK (phone      IS NULL OR char_length(phone)      <= 30),
  ADD CONSTRAINT organizations_email_len      CHECK (email      IS NULL OR char_length(email)      <= 254),
  ADD CONSTRAINT organizations_address_len    CHECK (address    IS NULL OR char_length(address)    <= 300),
  ADD CONSTRAINT organizations_logo_url_len   CHECK (logo_url   IS NULL OR char_length(logo_url)   <= 500);

-- Preserva los datos que estaban fijos en el código para la org existente.
UPDATE public.organizations
   SET website = 'https://cpaposorno.cl/'
 WHERE name ILIKE '%osorno%' AND website IS NULL;

-- ============================================================
-- 2. Solicitudes de demo desde la landing pública
--
-- Los visitantes no están autenticados (rol anon). No se otorga
-- INSERT directo sobre la tabla: la única vía de escritura es el RPC
-- submit_demo_request, que valida largos y limita reenvíos por email.
-- Solo SUPER_ADMIN puede leer/gestionar las solicitudes.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.demo_requests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name    text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  company      text NOT NULL CHECK (char_length(company) BETWEEN 2 AND 160),
  email        text NOT NULL CHECK (char_length(email) BETWEEN 5 AND 254),
  phone        text CHECK (phone IS NULL OR char_length(phone) <= 30),
  company_type text CHECK (company_type IS NULL OR char_length(company_type) <= 60),
  message      text CHECK (message IS NULL OR char_length(message) <= 1000),
  status       text NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'CONTACTED', 'WON', 'LOST')),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS demo_requests_email_created_idx
  ON public.demo_requests (lower(email), created_at DESC);

ALTER TABLE public.demo_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_requests FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.demo_requests FROM PUBLIC, anon;
GRANT SELECT, UPDATE ON public.demo_requests TO authenticated;

CREATE POLICY demo_requests_select ON public.demo_requests FOR SELECT
  TO authenticated
  USING (get_user_role() = 'SUPER_ADMIN');

CREATE POLICY demo_requests_update ON public.demo_requests FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'SUPER_ADMIN')
  WITH CHECK (get_user_role() = 'SUPER_ADMIN');

CREATE OR REPLACE FUNCTION public.submit_demo_request(
  p_full_name    text,
  p_company      text,
  p_email        text,
  p_phone        text DEFAULT NULL,
  p_company_type text DEFAULT NULL,
  p_message      text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_email IS NULL OR p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'INVALID_EMAIL';
  END IF;

  -- Anti-spam básico: una solicitud por email cada 10 minutos.
  IF EXISTS (
    SELECT 1 FROM public.demo_requests
     WHERE lower(email) = lower(trim(p_email))
       AND created_at > now() - interval '10 minutes'
  ) THEN
    RAISE EXCEPTION 'DEMO_REQUEST_THROTTLED';
  END IF;

  INSERT INTO public.demo_requests (full_name, company, email, phone, company_type, message)
  VALUES (
    trim(p_full_name),
    trim(p_company),
    lower(trim(p_email)),
    NULLIF(trim(p_phone), ''),
    NULLIF(trim(p_company_type), ''),
    NULLIF(trim(p_message), '')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_demo_request(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_demo_request(text, text, text, text, text, text) TO anon, authenticated;
