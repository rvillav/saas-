import type { ParsedSiiTed } from "./types";

export const KNOWN_SUPPLIERS_BY_RUT: Record<string, string> = {
  "77926760-1": "ISTEC INNOVA SERVICE TECNOLOGIA SPA",
  "76528811-8": "RESPILIFE CHILE SPA",
};

export function normalizeRutKey(rut: string): string {
  return rut.replace(/\./g, "").replace(/\s+/g, "").toUpperCase();
}

export function formatRut(raw: string): string {
  const clean = normalizeRutKey(raw).replace(/[^0-9K-]/g, "");
  const parts = clean.split("-");
  let body = parts[0] ?? "";
  let dv = parts[1] ?? "";
  if (!dv && body.length > 1) {
    dv = body.slice(-1);
    body = body.slice(0, -1);
  }
  if (!body || !dv) return raw.trim();
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedBody}-${dv}`;
}

function extractXmlTag(xml: string, tag: string): string {
  const regex = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = xml.match(regex);
  return match ? match[1].trim() : "";
}

/**
 * Decodifica el XML <TED> contenido en el Timbre Electrónico SII (código PDF417).
 * Ejemplo:
 * <TED version="1.0"><DD><RE>76528811-8</RE><TD>33</TD><F>15885</F><FE>2026-12-14</FE><RR>78040355-1</RR><RSR>...</RSR><MNT>612570</MNT><IT1>RESMED AirSense 10...</IT1>...
 */
export function parseSiiTedXml(rawText: string): ParsedSiiTed | null {
  if (!rawText || !/<TED/i.test(rawText) && !/<DD>/i.test(rawText)) {
    return null;
  }

  const re = extractXmlTag(rawText, "RE");
  const td = extractXmlTag(rawText, "TD");
  const f = extractXmlTag(rawText, "F");
  const fe = extractXmlTag(rawText, "FE");
  const rr = extractXmlTag(rawText, "RR");
  const mnt = extractXmlTag(rawText, "MNT");
  const it1 = extractXmlTag(rawText, "IT1");

  if (!re && !f) return null;

  const rutKey = normalizeRutKey(re);
  const formattedRut = re ? formatRut(re) : "";
  const supplierName = KNOWN_SUPPLIERS_BY_RUT[rutKey] ?? "";

  return {
    supplier_rut: formattedRut,
    supplier_name: supplierName,
    doc_type: td,
    invoice_number: f.replace(/\./g, ""),
    purchase_date: /^\d{4}-\d{2}-\d{2}$/.test(fe) ? fe : "",
    total_amount: parseInt(mnt.replace(/[^\d]/g, ""), 10) || 0,
    first_item: it1,
    receiver_rut: rr ? formatRut(rr) : "",
  };
}
