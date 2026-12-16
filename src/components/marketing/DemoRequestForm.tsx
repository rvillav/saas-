"use client";

import { useActionState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { submitDemoRequest, type DemoRequestState } from "@/app/actions/demo";
import { COMPANY_TYPES } from "@/lib/demo";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full rounded-lg border border-[#CFD9E0] bg-white px-3.5 py-2.5 text-sm text-[#0E1A22] placeholder:text-[#7A8E9B] transition-colors duration-150 focus:border-[#0B6E64] focus:outline-none focus:ring-2 focus:ring-[#0B6E64]/20";

export function DemoRequestForm() {
  const [state, formAction, pending] = useActionState<DemoRequestState, FormData>(
    submitDemoRequest,
    { status: "idle" }
  );

  if (state.status === "success") {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E6F4F1] text-[#0B6E64]">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h3 className="text-xl font-bold text-[#0E1A22]">Solicitud recibida</h3>
        <p className="max-w-sm text-sm text-[#4E616E]">
          Te contactaremos por email para coordinar la demo en el horario que más te acomode.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="full_name">
          <input
            id="full_name"
            name="full_name"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            placeholder="Tu nombre"
            className={inputClass}
          />
        </Field>
        <Field label="Empresa" htmlFor="company">
          <input
            id="company"
            name="company"
            required
            minLength={2}
            maxLength={160}
            autoComplete="organization"
            placeholder="Nombre de tu empresa"
            className={inputClass}
          />
        </Field>
        <Field label="Email" htmlFor="email">
          <input
            id="email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder="tu@empresa.cl"
            className={inputClass}
          />
        </Field>
        <Field label="Teléfono (opcional)" htmlFor="phone">
          <input
            id="phone"
            name="phone"
            type="tel"
            maxLength={30}
            autoComplete="tel"
            placeholder="+56 9 1234 5678"
            className={inputClass}
          />
        </Field>
      </div>

      <Field label="Tipo de empresa" htmlFor="company_type">
        <select
          id="company_type"
          name="company_type"
          defaultValue=""
          className={cn(inputClass, "appearance-none")}
        >
          <option value="" disabled>
            Selecciona una opción
          </option>
          {COMPANY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </Field>

      <Field label="¿Qué te gustaría resolver? (opcional)" htmlFor="message">
        <textarea
          id="message"
          name="message"
          rows={3}
          maxLength={1000}
          placeholder="Ej: controlar el stock de mascarillas, series de CPAP y arriendos"
          className={cn(inputClass, "resize-none")}
        />
      </Field>

      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label htmlFor="website">No completar</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {state.status === "error" && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-center text-sm text-red-700"
        >
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="group flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B6E64] px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#095A52] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        ) : (
          <>
            Quiero ver una demo
            <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </>
        )}
      </button>
      <p className="text-center text-xs text-[#526471]">
        Sin compromiso. Solo usamos tus datos para contactarte sobre MedStock.
      </p>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-[#1E313D]">
        {label}
      </label>
      {children}
    </div>
  );
}
