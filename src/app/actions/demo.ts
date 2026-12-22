"use server";

import { z } from "zod";
import * as Sentry from "@sentry/nextjs";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_TYPES } from "@/lib/demo";

const DemoRequestSchema = z.object({
  full_name: z.string().trim().min(2, "Ingresa tu nombre.").max(120),
  company: z.string().trim().min(2, "Ingresa el nombre de tu empresa.").max(160),
  email: z.string().trim().email("El email no es válido.").max(254),
  phone: z.string().trim().max(30).optional(),
  company_type: z.enum(COMPANY_TYPES).optional(),
  message: z.string().trim().max(1000).optional(),
  // Honeypot: campo oculto que solo completan bots.
  website: z.string().max(0).optional(),
});

export type DemoRequestState =
  | { status: "idle" }
  | { status: "success" }
  | { status: "error"; error: string };

export async function submitDemoRequest(
  _prev: DemoRequestState,
  formData: FormData
): Promise<DemoRequestState> {
  const raw = Object.fromEntries(
    ["full_name", "company", "email", "phone", "company_type", "message", "website"].map((k) => [
      k,
      formData.get(k) || undefined,
    ])
  );

  const parsed = DemoRequestSchema.safeParse(raw);
  if (!parsed.success) {
    if (parsed.error.issues[0].path[0] === "website") return { status: "success" };
    return { status: "error", error: parsed.error.issues[0].message };
  }

  const { full_name, company, email, phone, company_type, message } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_demo_request", {
    p_full_name: full_name,
    p_company: company,
    p_email: email,
    p_phone: phone ?? null,
    p_company_type: company_type ?? null,
    p_message: message ?? null,
  });

  if (error) {
    if (error.message.includes("DEMO_REQUEST_THROTTLED")) {
      return { status: "success" };
    }
    if (error.message.includes("INVALID_EMAIL")) {
      return { status: "error", error: "El email no es válido." };
    }
    Sentry.captureException(error);
    return {
      status: "error",
      error: "No pudimos enviar tu solicitud. Intenta nuevamente en unos minutos.",
    };
  }

  return { status: "success" };
}

const DemoStatusSchema = z.enum(["NEW", "CONTACTED", "WON", "LOST"]);

export async function updateDemoRequestStatus(
  id: string,
  status: z.infer<typeof DemoStatusSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, error: "ID inválido." };
  }
  const statusParsed = DemoStatusSchema.safeParse(status);
  if (!statusParsed.success) {
    return { ok: false, error: "Estado inválido." };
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

  if (!profile || profile.role !== "SUPER_ADMIN") {
    return { ok: false, error: "Solo SUPER_ADMIN puede gestionar solicitudes de demo." };
  }

  const { error } = await supabase
    .from("demo_requests")
    .update({ status: statusParsed.data })
    .eq("id", id);

  if (error) return { ok: false, error: "No se pudo actualizar el estado." };
  return { ok: true };
}
