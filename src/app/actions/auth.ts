"use server";

import { createClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

// ── Validation schemas ───────────────────────────────────────────────────────

const loginSchema = z.object({
  email: z
    .string()
    .email("El correo electrónico no es válido.")
    .max(254, "El correo es demasiado largo."),
  password: z
    .string()
    .min(1, "La contraseña es obligatoria.")
    .max(128, "La contraseña es demasiado larga."),
});

const resetRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Ingresa un correo electrónico válido.")
    .max(254, "El correo es demasiado largo."),
});

const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "La contraseña debe tener al menos 8 caracteres.")
      .max(128, "La contraseña es demasiado larga."),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Las contraseñas no coinciden.",
    path: ["confirmPassword"],
  });

// ── Actions ──────────────────────────────────────────────────────────────────

export async function login(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (error.message === "Invalid login credentials") {
      return { error: "Correo o contraseña incorrectos." };
    }
    if (error.message === "Email not confirmed") {
      return {
        error:
          "Tu correo no ha sido confirmado. Revisa tu bandeja de entrada.",
      };
    }
    return { error: "Error al iniciar sesión. Intenta nuevamente." };
  }

  redirect("/dashboard");
}

export async function requestPasswordReset(formData: FormData) {
  const parsed = resetRequestSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const headerList = await headers();
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    headerList.get("origin") ||
    "https://saas-brown-five-50.vercel.app";

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${origin}/auth/confirm?next=/auth/reset-password`,
    }
  );

  if (error) {
    if (error.status === 429) {
      return {
        error:
          "Has solicitado demasiados correos seguidos. Espera unos minutos e intenta nuevamente.",
      };
    }
    return {
      error: "No pudimos enviar el correo de recuperación. Intenta más tarde.",
    };
  }

  return {
    success:
      "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Revisa tu bandeja de entrada y spam.",
  };
}

export async function updatePassword(formData: FormData) {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error:
        "El enlace de recuperación expiró o no es válido. Solicita uno nuevo desde el inicio de sesión.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      error: "No se pudo actualizar la contraseña. Intenta nuevamente.",
    };
  }

  redirect("/dashboard");
}

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

