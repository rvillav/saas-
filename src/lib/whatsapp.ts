/**
 * Normaliza un teléfono chileno (ej. "+56 9 1234 5678", "912345678", "56912345678")
 * y genera el enlace directo a WhatsApp Web / App (wa.me).
 */
export function normalizeChileanPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("56") && digits.length >= 11) return digits;
  if (digits.length === 9 && digits.startsWith("9")) return `56${digits}`;
  if (digits.length === 8) return `569${digits}`;
  return digits;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  message: string
): string {
  const normalized = normalizeChileanPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
