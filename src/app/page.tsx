import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  History,
  KeyRound,
  LineChart,
  Lock,
  PackageSearch,
  Receipt,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { CosmicBackground } from "@/components/CosmicBackground";
import { Logo } from "@/components/brand/Logo";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { HeroMockup } from "@/components/marketing/HeroMockup";
import { ModulesSection } from "@/components/marketing/ModulesSection";
import { DemoRequestForm } from "@/components/marketing/DemoRequestForm";

export const metadata: Metadata = {
  title: { absolute: "MedStock — Software de inventario, ventas y arriendos para empresas médicas" },
};

const TRUST = [
  { icon: Receipt, label: "IVA 19% calculado" },
  { icon: BadgeCheck, label: "Montos en pesos chilenos" },
  { icon: Building2, label: "RUT de clientes y proveedores" },
  { icon: FileText, label: "PDF con tu marca" },
  { icon: Smartphone, label: "Funciona en computador y celular" },
];

const PAINS = [
  {
    icon: FileSpreadsheet,
    title: "El stock de la planilla no coincide con la bodega",
    text: "Alguien vendió una mascarilla y no la descontó. Te enteras cuando el cliente ya está esperando.",
  },
  {
    icon: KeyRound,
    title: "Equipos arrendados sin seguimiento",
    text: "¿Cuántos CPAP tienes afuera, quién los tiene y cuándo vuelven? La respuesta está en un cuaderno o en la memoria de alguien.",
  },
  {
    icon: ClipboardList,
    title: "Cotizaciones armadas a mano",
    text: "Copiar precios, calcular el IVA y darle formato a cada cotización le quita tiempo a tu equipo y abre espacio a errores.",
  },
  {
    icon: LineChart,
    title: "A fin de mes no sabes qué se vendió más",
    text: "Sin datos por categoría es difícil decidir qué reponer, qué promocionar y dónde se va el margen.",
  },
];

const STEPS = [
  {
    n: "01",
    title: "Agenda una demo",
    text: "Te mostramos MedStock con un caso real de tu rubro y resolvemos tus dudas en una videollamada.",
  },
  {
    n: "02",
    title: "Creamos tu organización",
    text: "Configuramos los datos de tu empresa e invitamos a tu equipo con el rol que corresponde a cada persona.",
  },
  {
    n: "03",
    title: "Ingresas tu primera compra",
    text: "Registra una factura de proveedor y tu bodega queda cargada. Desde ahí, cada venta y arriendo mueve el stock.",
  },
];

const SECURITY = [
  {
    icon: Lock,
    title: "Datos aislados por empresa",
    text: "Cada organización solo ve su propia información. La separación se aplica en la base de datos, no solo en la pantalla.",
  },
  {
    icon: Users,
    title: "Roles y permisos",
    text: "Administrador, Usuario o Solo lectura. Las acciones sensibles, como anular facturas o eliminar arriendos, quedan reservadas a administradores.",
  },
  {
    icon: History,
    title: "Trazabilidad del stock",
    text: "Cada entrada y salida de bodega queda registrada como movimiento, con su origen: compra, venta, arriendo o préstamo.",
  },
  {
    icon: ShieldCheck,
    title: "Conexión cifrada",
    text: "Toda la comunicación viaja por HTTPS y el acceso es con usuario y contraseña personal.",
  },
];

const FAQ = [
  {
    q: "¿Necesito instalar algo?",
    a: "No. MedStock funciona en el navegador, en computador, tablet o celular. Solo necesitas conexión a internet.",
  },
  {
    q: "¿Reemplaza mi sistema de facturación electrónica del SII?",
    a: "No. MedStock no emite boletas ni facturas electrónicas. Registra tus compras, ventas y arriendos para controlar stock, caja y resultados; la emisión tributaria sigue en tu sistema actual.",
  },
  {
    q: "Mis productos no son solo CPAP. ¿Me sirve?",
    a: "Sí. El inventario se organiza por marca y por categoría (mascarillas, equipos CPAP, tubos calefaccionados y otros), por lo que funciona para cualquier insumo o equipo que compres, vendas o arriendes.",
  },
  {
    q: "¿Los documentos salen con los datos de mi empresa?",
    a: "Sí. Cotizaciones y contratos de arriendo se generan en PDF con el nombre, RUT, dirección y datos de contacto de tu organización.",
  },
  {
    q: "¿Puede usarlo todo mi equipo?",
    a: "Sí. Invitas a cada persona con su propio acceso y le asignas un rol: Administrador, Usuario o Solo lectura.",
  },
  {
    q: "¿Cuánto cuesta?",
    a: "El plan depende del tamaño de tu operación. En la demo revisamos lo que necesitas y te enviamos una propuesta sin compromiso.",
  },
];

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#05060f] text-slate-200">
      <CosmicBackground />

      <div className="relative z-10">
        <SiteHeader isLoggedIn={Boolean(user)} />

        <main>
          {/* ── Hero ─────────────────────────────────────────────── */}
          <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:pb-28">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                Para distribuidores y tiendas de insumos médicos en Chile
              </p>
              <h1 className="mt-6 text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
                Deja de cuadrar tu stock de equipos médicos en{" "}
                <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
                  planillas
                </span>
              </h1>
              <p className="mt-6 max-w-xl text-lg text-slate-400">
                MedStock une compras, bodega, ventas, cotizaciones, arriendos y caja en una sola plataforma. El stock se
                actualiza solo con cada operación y tus documentos salen en PDF con la marca de tu empresa.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <a
                  href="#demo"
                  className="group inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3.5 font-semibold text-white shadow-lg shadow-blue-500/25 transition-all hover:from-blue-500 hover:to-indigo-500"
                >
                  Solicitar una demo
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </a>
                <a
                  href="#modulos"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-6 py-3.5 font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <PackageSearch className="h-4 w-4" />
                  Ver qué incluye
                </a>
              </div>
              <p className="mt-5 text-sm text-slate-500">Sin instalación · Demo guiada de 30 minutos · Sin compromiso</p>
            </div>

            <HeroMockup />
          </section>

          {/* ── Hecho para Chile ─────────────────────────────────── */}
          <section className="border-y border-white/5 bg-white/[0.015]">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-4 px-4 py-6 sm:px-6">
              {TRUST.map((t) => (
                <span key={t.label} className="flex items-center gap-2 text-sm text-slate-400">
                  <t.icon className="h-4 w-4 text-cyan-400" />
                  {t.label}
                </span>
              ))}
            </div>
          </section>

          {/* ── Problema ─────────────────────────────────────────── */}
          <section className="py-20 sm:py-28">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="max-w-2xl">
                <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">¿Te suena familiar?</p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Vender y arrendar equipos médicos no debería depender de una planilla
                </h2>
              </div>
              <div className="mt-12 grid gap-5 sm:grid-cols-2">
                {PAINS.map((p) => (
                  <div key={p.title} className="rounded-2xl border border-white/5 bg-white/[0.02] p-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
                      <p.icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-semibold text-white">{p.title}</h3>
                    <p className="mt-2 text-sm text-slate-400">{p.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <ModulesSection />

          {/* ── Cómo funciona ────────────────────────────────────── */}
          <section id="como-funciona" className="scroll-mt-20 py-20 sm:py-28">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Cómo funciona</p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  De la demo a operar, en tres pasos
                </h2>
              </div>
              <div className="relative mt-14 grid gap-6 md:grid-cols-3">
                <div className="absolute left-0 right-0 top-8 hidden h-px bg-gradient-to-r from-transparent via-blue-500/30 to-transparent md:block" />
                {STEPS.map((s) => (
                  <div key={s.n} className="relative rounded-2xl border border-white/5 bg-[#080a17]/80 p-6 backdrop-blur-sm">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-lg shadow-blue-500/25">
                      {s.n}
                    </span>
                    <h3 className="mt-5 text-lg font-semibold text-white">{s.title}</h3>
                    <p className="mt-2 text-sm text-slate-400">{s.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── Seguridad ────────────────────────────────────────── */}
          <section id="seguridad" className="scroll-mt-20 py-20 sm:py-28">
            <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Seguridad</p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  La información de tu empresa, protegida y solo para tu equipo
                </h2>
                <p className="mt-4 text-slate-400">
                  Precios, clientes y márgenes son información sensible. MedStock está construido para que cada empresa
                  opere en su propio espacio, con permisos claros para cada persona.
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                {SECURITY.map((s) => (
                  <div key={s.title} className="rounded-2xl border border-white/5 bg-white/[0.02] p-6">
                    <s.icon className="h-5 w-5 text-emerald-400" />
                    <h3 className="mt-4 font-semibold text-white">{s.title}</h3>
                    <p className="mt-2 text-sm text-slate-400">{s.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── FAQ ──────────────────────────────────────────────── */}
          <section id="preguntas" className="scroll-mt-20 py-20 sm:py-28">
            <div className="mx-auto max-w-3xl px-4 sm:px-6">
              <h2 className="text-center text-3xl font-bold tracking-tight text-white sm:text-4xl">Preguntas frecuentes</h2>
              <div className="mt-10 divide-y divide-white/5 rounded-2xl border border-white/5 bg-white/[0.02]">
                {FAQ.map((f) => (
                  <details key={f.q} className="group px-6 py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-white [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <span className="text-xl leading-none text-slate-500 transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-slate-400">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          {/* ── CTA final + formulario ───────────────────────────── */}
          <section id="demo" className="scroll-mt-20 pb-24 pt-8 sm:pb-32">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-blue-950/60 via-[#0a0d1c]/90 to-indigo-950/60 p-6 shadow-2xl sm:p-12">
                <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
                <div className="relative grid gap-10 lg:grid-cols-2">
                  <div>
                    <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                      Mira tu operación funcionando en MedStock
                    </h2>
                    <p className="mt-4 text-slate-300">
                      En 30 minutos te mostramos cómo se verían tus compras, tu bodega y tus arriendos dentro de la
                      plataforma. Tú eliges el horario.
                    </p>
                    <ul className="mt-8 space-y-4 text-sm text-slate-300">
                      {[
                        "Demo con ejemplos de tu rubro, no una presentación genérica",
                        "Respondemos tus dudas sobre migración desde planillas",
                        "Propuesta según el tamaño de tu equipo",
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-3">
                          <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#05060f]/70 p-6 backdrop-blur-xl sm:p-8">
                    <DemoRequestForm />
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-white/5">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 pb-[calc(2rem_+_env(safe-area-inset-bottom))] sm:flex-row sm:px-6">
            <Logo size="sm" />
            <p className="text-sm text-slate-500">© {new Date().getFullYear()} MedStock · Gestión para empresas médicas</p>
            <Link href={user ? "/dashboard" : "/login"} className="text-sm text-slate-400 hover:text-white">
              {user ? "Ir al panel" : "Ingresar"}
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
