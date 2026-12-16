"use server";

import { z } from "zod";
import * as Sentry from "@sentry/nextjs";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const OrganizationSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio.").max(120),
  legal_name: optionalText(200),
  rut: optionalText(20),
  website: optionalText(200).refine(
    (v) => !v || /^https?:\/\/\S+\.\S+/.test(v),
    "El sitio web debe comenzar con http:// o https://"
  ),
  phone: optionalText(30),
  email: optionalText(254).refine(
    (v) => !v || z.string().email().safeParse(v).success,
    "El email no es válido."
  ),
  address: optionalText(300),
  logo_url: optionalText(500).refine(
    (v) => !v || /^https:\/\/\S+/.test(v),
    "La URL del logo debe comenzar con https://"
  ),
});

export type OrganizationInput = z.input<typeof OrganizationSchema>;

type ActionResult = { ok: true } | { ok: false; error: string };

export async function updateOrganization(input: OrganizationInput): Promise<ActionResult> {
  const parsed = OrganizationSchema.safeParse(input);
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

  if (!profile) return { ok: false, error: "Perfil no encontrado." };
  if (!["ADMIN", "SUPER_ADMIN"].includes(profile.role)) {
    return { ok: false, error: "Solo un administrador puede editar los datos de la empresa." };
  }

  const { error } = await supabase
    .from("organizations")
    .update(parsed.data)
    .eq("id", profile.organization_id);

  if (error) {
    Sentry.captureException(error);
    return { ok: false, error: friendlyError(error.message) };
  }

  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
