"use client";

import { updatePassword } from "@/app/actions/auth";
import { useActionState } from "react";
import { Lock, KeyRound, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { CosmicBackground } from "@/components/CosmicBackground";

export default function ResetPasswordPage() {
  const [state, formAction, pending] = useActionState(
    async (_prevState: { error: string } | undefined, formData: FormData) => {
      return await updatePassword(formData);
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
          <div className="mb-7 text-center">
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0E1A22]">
              Nueva contraseña
            </h1>
            <p className="mt-1.5 text-sm text-[#4E616E]">
              Define una contraseña segura de al menos 8 caracteres
            </p>
          </div>

          {state?.error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-center text-sm text-red-700">
              {state.error}
            </div>
          )}

          <form action={formAction} className="space-y-4">
            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-[#1E313D]"
              >
                Nueva contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Mínimo 8 caracteres"
                  className="w-full rounded-lg border border-[#CFD9E0] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0E1A22] placeholder:text-[#7A8E9B] transition-colors duration-150 focus:border-[#0B6E64] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="mb-1.5 block text-sm font-medium text-[#1E313D]"
              >
                Confirmar nueva contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]" />
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Repite tu nueva contraseña"
                  className="w-full rounded-lg border border-[#CFD9E0] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0E1A22] placeholder:text-[#7A8E9B] transition-colors duration-150 focus:border-[#0B6E64] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={pending}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B6E64] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#095A52] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Guardar nueva contraseña
                </>
              )}
            </button>
          </form>

          <div className="mt-6 border-t border-[#E8EEF1] pt-5 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B6E64] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver al inicio de sesión
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
