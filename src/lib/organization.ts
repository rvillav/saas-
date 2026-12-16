export type OrgBranding = {
  id: string;
  name: string;
  legal_name: string | null;
  rut: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  logo_url: string | null;
};

export const ORG_BRANDING_COLUMNS =
  "id, name, legal_name, rut, website, phone, email, address, logo_url";

/** Líneas de contacto para encabezados de documentos, omitiendo las vacías. */
export function orgContactLines(org: OrgBranding): string[] {
  return [
    org.rut ? `RUT ${org.rut}` : null,
    org.address,
    [org.phone, org.email].filter(Boolean).join("  ·  ") || null,
    org.website,
  ].filter((line): line is string => Boolean(line));
}

export function orgDisplayName(org: Pick<OrgBranding, "name" | "legal_name"> | null): string {
  return org?.legal_name || org?.name || "Mi organización";
}

export function orgOrFallback(org: OrgBranding | null): OrgBranding {
  return (
    org ?? {
      id: "",
      name: "Mi organización",
      legal_name: null,
      rut: null,
      website: null,
      phone: null,
      email: null,
      address: null,
      logo_url: null,
    }
  );
}
