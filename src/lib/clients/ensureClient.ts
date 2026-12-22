import type { SupabaseClient } from "@supabase/supabase-js";

type ClientInput = {
  full_name: string;
  rut?: string | null;
  phone?: string | null;
  email?: string | null;
};

/**
 * Registra automáticamente el cliente en `public.clients` si aún no existe
 * en la organización (por RUT o por nombre exacto). Nunca interrumpe la operación principal.
 */
export async function ensureClientExists(
  supabase: SupabaseClient,
  organizationId: string,
  input: ClientInput
) {
  try {
    const name = input.full_name?.trim();
    if (!name || name.length < 2) return;

    const rut = input.rut?.trim() || null;
    const phone = input.phone?.trim() || null;
    const email = input.email?.trim() || null;

    if (rut) {
      const { data: existing } = await supabase
        .from("clients")
        .select("id, phone, email")
        .eq("organization_id", organizationId)
        .ilike("rut", rut)
        .maybeSingle();

      if (existing) {
        const patch: Record<string, string> = {};
        if (!existing.phone && phone) patch.phone = phone;
        if (!existing.email && email) patch.email = email;
        if (Object.keys(patch).length > 0) {
          await supabase.from("clients").update(patch).eq("id", existing.id);
        }
        return;
      }
    } else {
      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("organization_id", organizationId)
        .ilike("full_name", name)
        .maybeSingle();

      if (existing) return;
    }

    await supabase.from("clients").insert({
      organization_id: organizationId,
      full_name: name,
      rut,
      phone,
      email,
    });
  } catch {
    // Non-blocking: no interrumpir la venta/arriendo/cotización
  }
}
