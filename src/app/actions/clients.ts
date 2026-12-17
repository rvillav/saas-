"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";

const ClientSchema = z.object({
  full_name: z.string().min(2, "Nombre requerido").max(200),
  rut: z.string().max(20).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  email: z
    .union([z.literal(""), z.string().email("Correo inválido").max(254)])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  address: z.string().max(300).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createClientRecord(
  input: z.infer<typeof ClientSchema>
): Promise<ActionResult> {
  const parsed = ClientSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "No autenticado." };

  const { data: profile } = await supabase
    .from("users")
    .select("organization_id, role")
    .eq("id", user.id)
    .single();

  if (!profile || !["USER", "ADMIN", "SUPER_ADMIN"].includes(profile.role)) {
    return { ok: false, error: "Sin permiso para crear clientes." };
  }

  const { data, error } = await supabase
    .from("clients")
    .insert({
      organization_id: profile.organization_id,
      full_name: parsed.data.full_name.trim(),
      rut: parsed.data.rut?.trim() || null,
      phone: parsed.data.phone?.trim() || null,
      email: parsed.data.email || null,
      address: parsed.data.address?.trim() || null,
      notes: parsed.data.notes?.trim() || null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Ya existe un cliente registrado con ese RUT." };
    }
    return { ok: false, error: friendlyError(error.message) };
  }

  revalidatePath("/dashboard/clients");
  return { ok: true, id: data.id };
}

export async function updateClientRecord(
  id: string,
  input: z.infer<typeof ClientSchema>
): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, error: "ID de cliente inválido." };
  }
  const parsed = ClientSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "No autenticado." };

  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["USER", "ADMIN", "SUPER_ADMIN"].includes(profile.role)) {
    return { ok: false, error: "Sin permiso para editar clientes." };
  }

  const { error } = await supabase
    .from("clients")
    .update({
      full_name: parsed.data.full_name.trim(),
      rut: parsed.data.rut?.trim() || null,
      phone: parsed.data.phone?.trim() || null,
      email: parsed.data.email || null,
      address: parsed.data.address?.trim() || null,
      notes: parsed.data.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Ya existe otro cliente con ese RUT." };
    }
    return { ok: false, error: friendlyError(error.message) };
  }

  revalidatePath("/dashboard/clients");
  return { ok: true };
}

export async function deleteClientRecord(id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, error: "ID de cliente inválido." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "No autenticado." };

  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["ADMIN", "SUPER_ADMIN"].includes(profile.role)) {
    return { ok: false, error: "Solo administradores pueden eliminar clientes." };
  }

  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) return { ok: false, error: friendlyError(error.message) };

  revalidatePath("/dashboard/clients");
  return { ok: true };
}
