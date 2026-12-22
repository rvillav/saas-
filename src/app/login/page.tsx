"use client";

import { login, requestPasswordReset } from "@/app/actions/auth";
import { useActionState, useEffect, useState } from "react";
import {
  LogIn,
  Mail,
  Lock,
  ArrowRight,
  ArrowLeft,
  Send,
  CheckCircle2,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { CosmicBackground } from "@/components/CosmicBackground";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "confirmation_failed") {
      setUrlError(
        "El enlace de verificación o recuperación expiró o no es válido. Solicita uno nuevo."
      );
    }
  }, []);

  const [loginState, loginAction, loginPending] = useActionState(
    async (_prevState: { error: string } | undefined, formData: FormData) => {
      const result = await login(formData);
      return result;
    },
    undefined
  );

  const [resetState, resetAction, resetPending] = useActionState(
    async (
      _prevState: { error?: string; success?: string } | undefined,
      formData: FormData
    ) => {
      return await requestPasswordReset(formData);
    },
    undefined
  );

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F6F8FA] p-4">
      <CosmicBackground />

      <div className="relative z-10 w-full max-w-md">
        <Link
          href="/"
          className="mb-8 flex justify-center"
          aria-label="Volver al inicio"
        >
          <Logo size="lg" />
        </Link>

        <div className="rounded-2xl border border-[#DCE3E8] bg-white p-8 shadow-[0_12px_36px_-16px_rgba(14,26,34,0.12)]">
          {mode === "login" ? (
            <>
              <div className="mb-7 text-center">
                <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0E1A22]">
                  Bienvenido de vuelta
                </h1>
                <p className="mt-1.5 text-sm text-[#4E616E]">
                  Ingresa a tu cuenta para gestionar tu operación
                </p>
              </div>

              {(loginState?.error || urlError) && (
                <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-center text-sm text-red-700">
                  {loginState?.error || urlError}
                </div>
              )}

              <form action={loginAction} className="space-y-4">
                <div>
                  <label
                    htmlFor="email"
                    className="mb-1.5 block text-sm font-medium text-[#1E313D]"
                  >
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]" />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      required
                      placeholder="tu@empresa.cl"
                      className="w-full rounded-lg border border-[#CFD9E0] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0E1A22] placeholder:text-[#7A8E9B] transition-colors duration-150 focus:border-[#0B6E64] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="password"
                      className="block text-sm font-medium text-[#1E313D]"
                    >
                      Contraseña
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setUrlError(null);
                        setMode("forgot");
                      }}
                      className="text-xs font-medium text-[#0B6E64] hover:underline"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]" />
                    <input
                      id="password"
                      name="password"
                      type="password"
                      required
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-[#CFD9E0] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0E1A22] placeholder:text-[#7A8E9B] transition-colors duration-150 focus:border-[#0B6E64] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginPending}
                  className="group mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B6E64] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#095A52] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loginPending ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" />
                      Iniciar sesión
                      <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-7 text-center">
                <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0E1A22]">
                  Recuperar contraseña
                </h1>
                <p className="mt-1.5 text-sm text-[#4E616E]">
                  Te enviaremos un enlace a tu correo para crear una nueva contraseña
                </p>
              </div>

              {resetState?.error && (
                <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-center text-sm text-red-700">
                  {resetState.error}
                </div>
              )}

              {resetState?.success && (
                <div className="mb-6 flex items-start gap-2.5 rounded-lg border border-[#CBE5E1] bg-[#E6F4F1] p-3.5 text-sm text-[#0B6E64]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{resetState.success}</span>
                </div>
              )}

              <form action={resetAction} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-sm font-medium text-[#1E313D]"
                  >
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]" />
                    <input
                      id="reset-email"
                      name="email"
                      type="email"
                      required
                      placeholder="tu@empresa.cl"
                      className="w-full rounded-lg border border-[#CFD9E0] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0E1A22] placeholder:text-[#7A8E9B] transition-colors duration-150 focus:border-[#0B6E64] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={resetPending}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B6E64] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#095A52] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resetPending ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Enviar enlace de recuperación
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className="flex w-full items-center justify-center gap-1.5 pt-1 text-sm font-medium text-[#4E616E] hover:text-[#0E1A22] transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Volver a iniciar sesión
                </button>
              </form>
            </>
          )}

          <div className="mt-6 border-t border-[#E8EEF1] pt-5 text-center">
            <p className="text-xs text-[#647885]">
              El acceso es por invitación de tu administrador.
            </p>
            <p className="mt-2.5 text-sm text-[#4E616E]">
              ¿Tu empresa aún no usa MedStock?{" "}
              <Link
                href="/#demo"
                className="font-semibold text-[#0B6E64] hover:underline"
              >
                Solicita una demo
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
