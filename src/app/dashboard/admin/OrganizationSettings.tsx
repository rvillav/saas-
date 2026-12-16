"use client";

import { useEffect, useState, useTransition } from "react";
import { Building2, CheckCircle2, AlertCircle, Save } from "lucide-react";
import { updateOrganization, type OrganizationInput } from "@/app/actions/organization";
import { useOrganization, useUserRole } from "@/components/RoleProvider";
import { orgContactLines, orgDisplayName, type OrgBranding } from "@/lib/organization";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

type FormState = Required<{ [K in keyof OrganizationInput]: string }>;

const FIELDS: { key: keyof FormState; label: string; placeholder: string; type?: string }[] = [
  { key: "name", label: "Nombre comercial", placeholder: "Ej: Clínica del Sueño Sur" },
  { key: "legal_name", label: "Razón social", placeholder: "Ej: Servicios Médicos Sur SpA" },
  { key: "rut", label: "RUT empresa", placeholder: "76.123.456-7" },
  { key: "phone", label: "Teléfono", placeholder: "+56 9 1234 5678", type: "tel" },
  { key: "email", label: "Email de contacto", placeholder: "contacto@empresa.cl", type: "email" },
  { key: "website", label: "Sitio web", placeholder: "https://empresa.cl", type: "url" },
  { key: "address", label: "Dirección", placeholder: "Av. Siempre Viva 123, Osorno" },
  { key: "logo_url", label: "URL del logo (https)", placeholder: "https://empresa.cl/logo.png", type: "url" },
];

function toForm(org: OrgBranding | null): FormState {
  return {
    name: org?.name ?? "",
    legal_name: org?.legal_name ?? "",
    rut: org?.rut ?? "",
    website: org?.website ?? "",
    phone: org?.phone ?? "",
    email: org?.email ?? "",
    address: org?.address ?? "",
    logo_url: org?.logo_url ?? "",
  };
}

export function OrganizationSettings({ userCount }: { userCount: number }) {
  const organization = useOrganization();
  const { refresh } = useUserRole();
  const [form, setForm] = useState<FormState>(() => toForm(organization));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setForm(toForm(organization));
  }, [organization]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await updateOrganization(form);
      if (result.ok) {
        await refresh();
        setMessage({ ok: true, text: "Datos de la empresa actualizados." });
      } else {
        setMessage({ ok: false, text: result.error });
      }
    });
  }

  const preview: OrgBranding = {
    id: organization?.id ?? "",
    ...Object.fromEntries(
      Object.entries(form).map(([k, v]) => [k, v.trim() === "" ? null : v.trim()])
    ),
    name: form.name,
  } as OrgBranding;

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 text-base">
          <Building2 className="w-4 h-4 text-primary" />
          Datos de la empresa
        </CardTitle>
        <CardDescription>
          Se imprimen en el encabezado de cotizaciones y contratos de arriendo ·{" "}
          {userCount} usuario{userCount !== 1 ? "s" : ""} en la organización
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`org-${field.key}`}>{field.label}</Label>
                <Input
                  id={`org-${field.key}`}
                  type={field.type ?? "text"}
                  value={form[field.key]}
                  placeholder={field.placeholder}
                  required={field.key === "name"}
                  onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
                />
              </div>
            ))}
            <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-3">
              <Button type="submit" disabled={pending}>
                <Save className="w-4 h-4" />
                {pending ? "Guardando…" : "Guardar cambios"}
              </Button>
              {message && (
                <p
                  className={
                    message.ok
                      ? "flex items-center gap-1.5 text-sm text-emerald-400"
                      : "flex items-center gap-1.5 text-sm text-red-400"
                  }
                >
                  {message.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                  {message.text}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Vista previa del documento
            </p>
            <div className="overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-black/5">
              <div className="bg-blue-800 px-4 py-3">
                <p className="truncate text-sm font-bold uppercase text-white">
                  {orgDisplayName(preview)}
                </p>
                {orgContactLines(preview).slice(0, 3).map((line) => (
                  <p key={line} className="truncate text-[10px] text-blue-200">
                    {line}
                  </p>
                ))}
              </div>
              <div className="space-y-1.5 p-4">
                <div className="h-2 w-2/3 rounded bg-slate-200" />
                <div className="h-2 w-1/2 rounded bg-slate-200" />
                <div className="mt-3 h-6 rounded bg-blue-100" />
                <div className="h-2 rounded bg-slate-100" />
                <div className="h-2 rounded bg-slate-100" />
              </div>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
