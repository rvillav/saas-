import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  ClipboardList,
  FileSpreadsheet,
  History,
  KeyRound,
  LineChart,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand/Logo";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { HeroMockup } from "@/components/marketing/HeroMockup";
import { ModulesSection } from "@/components/marketing/ModulesSection";
import { DemoRequestForm } from "@/components/marketing/DemoRequestForm";

export const metadata: Metadata = {
  title: {
    absolute: "MedStock · Software de inventario, ventas y arriendos para empresas médicas",
  },
};

const PAINS = [
  {
    icon: FileSpreadsheet,
    title: "El stock de la planilla no coincide con la bodega",
    text: "Alguien vendió una mascarilla y no la descontó. Te enteras cuando el cliente ya está esperando.",
  },
  {
    icon: KeyRound,
    title: "Equipos arrendados sin seguimiento",
    text: "Cuántos CPAP tienes afuera, qué número de serie tiene cada paciente y cuándo vuelven no debería vivir en un cuaderno.",
  },
  {
    icon: ClipboardList,
    title: "Cotizaciones armadas a mano",
    text: "Copiar precios, calcular el IVA y dar formato a cada cotización quita tiempo a tu equipo y abre espacio a errores.",
  },
  {
    icon: LineChart,
    title: "A fin de mes no sabes qué se vendió más",
    text: "Sin datos por categoría es difícil decidir qué reponer, qué promocionar y dónde está el margen real.",
  },
];

const STEPS = [
  {
    step: "Paso 1",
    title: "Agenda una demo",
    text: "Te mostramos MedStock con un caso real de tu rubro y resolvemos tus dudas en una videollamada de 30 minutos.",
  },
  {
    step: "Paso 2",
    title: "Creamos tu organización",
    text: "Configuramos los datos de tu empresa e invitamos a tu equipo con el rol que corresponde a cada persona.",
  },
  {
    step: "Paso 3",
    title: "Cargas tu primera factura",
    text: "Sube el PDF de tu proveedor y tu bodega queda cargada con precios y series. Desde ahí, cada venta y arriendo mueve el stock.",
  },
];

const SECURITY = [
  {
    icon: Lock,
    title: "Datos aislados por empresa",
    text: "Cada organización solo ve su propia información. La separación se aplica directamente en la base de datos.",
  },
  {
    icon: Users,
    title: "Roles y permisos claros",
    text: "Administrador, Usuario o Solo lectura. Las acciones sensibles quedan reservadas a administradores.",
  },
  {
    icon: History,
    title: "Trazabilidad completa del stock",
    text: "Cada entrada y salida queda registrada con su origen: compra, venta, arriendo o préstamo.",
  },
  {
    icon: ShieldCheck,
    title: "Respaldo cifrado en la nube",
    text: "Comunicación por HTTPS, acceso personal y respaldo privado de tus facturas PDF.",
  },
];

const FAQ = [
  {
    q: "¿Necesito instalar algo?",
    a: "No. MedStock funciona en el navegador, en computador, tablet o celular. Solo necesitas conexión a internet.",
  },
  {
    q: "¿Reemplaza mi sistema de facturación electrónica del SII?",
    a: "No. MedStock controla tus compras, bodega, series, ventas, arriendos y caja; la emisión tributaria ante el SII sigue en tu sistema actual.",
  },
  {
    q: "Mis productos no son solo CPAP. ¿Me sirve?",
    a: "Sí. El inventario se organiza por marca y por categoría (mascarillas, equipos CPAP, tubos calefaccionados y otros), por lo que sirve para cualquier insumo o equipo médico.",
  },
  {
    q: "¿Los documentos salen con los datos de mi empresa?",
    a: "Sí. Cotizaciones y contratos de arriendo se generan en PDF con el nombre, RUT, dirección y contacto de tu organización.",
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
    <div className="min-h-screen overflow-x-hidden bg-[#F6F8FA] text-[#0E1A22]">
      {/* Superficie superior continua desde y=0 detrás del header sin bordes */}
      <div
        className="relative"
        style={{
          background:
            "linear-gradient(180deg, #EAF3F1 0%, #F6F8FA 48%, #F6F8FA 100%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-clinical-grid opacity-50" aria-hidden="true" />
        <div className="relative z-10">
          <SiteHeader isLoggedIn={Boolean(user)} />

          {/* ── Hero monumental centrado + stage interactivo ───────── */}
          <section className="mx-auto max-w-6xl px-4 pb-20 pt-14 text-center sm:px-6 sm:pt-20 lg:pb-24">
            <h1 className="mx-auto max-w-4xl text-[clamp(2.5rem,5.8vw,4.75rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-[#0E1A22]">
              Controla tus equipos médicos sin depender de{" "}
              <span className="text-[#0B6E64]">planillas</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#4E616E] sm:text-lg">
              Compras con lectura de PDF, bodega con números de serie, ventas, cotizaciones, arriendos y caja en una sola
              plataforma hecha para empresas médicas en Chile.
            </p>
            <div className="mt-8 flex justify-center">
              <a
                href="#demo"
                className="group inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B6E64] px-6 py-3.5 text-base font-semibold text-white transition-colors duration-150 hover:bg-[#095A52]"
              >
                Solicitar una demo
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </a>
            </div>

            <div className="mt-14 sm:mt-16">
              <HeroMockup />
            </div>
          </section>
        </div>
      </div>

      <main>
        {/* ── Problema ─────────────────────────────────────────────── */}
        <section className="border-t border-[#E2E9EE] py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="max-w-2xl text-3xl font-bold tracking-[-0.025em] text-[#0E1A22] sm:text-4xl">
              Vender y arrendar equipos médicos no debería depender de una hoja de cálculo
            </h2>
            <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2">
              {PAINS.map((p) => (
                <div key={p.title} className="border-t border-[#D7E0E6] pt-6">
                  <p.icon className="h-5 w-5 text-[#0B6E64]" />
                  <h3 className="mt-4 text-lg font-semibold text-[#0E1A22]">{p.title}</h3>
                  <p className="mt-2 max-w-[58ch] text-base leading-relaxed text-[#4E616E]">
                    {p.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <ModulesSection />

        {/* ── Cómo funciona ────────────────────────────────────────── */}
        <section id="como-funciona" className="scroll-mt-20 border-t border-[#E2E9EE] bg-[#F6F8FA] py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="max-w-xl text-3xl font-bold tracking-[-0.025em] text-[#0E1A22] sm:text-4xl">
              De la demo a operar tu bodega en tres pasos
            </h2>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {STEPS.map((s) => (
                <div key={s.step} className="rounded-2xl border border-[#DCE3E8] bg-white p-6">
                  <p className="text-sm font-semibold text-[#0B6E64]">{s.step}</p>
                  <h3 className="mt-3 text-lg font-bold text-[#0E1A22]">{s.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-[#4E616E]">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Seguridad ────────────────────────────────────────────── */}
        <section id="seguridad" className="scroll-mt-20 border-t border-[#E2E9EE] bg-white py-20 sm:py-28">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#0E1A22] sm:text-4xl">
                La información de tu empresa, protegida y solo para tu equipo
              </h2>
              <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-[#4E616E]">
                Precios, clientes y márgenes son información sensible. MedStock aísla cada organización en su propio
                espacio con permisos claros por persona.
              </p>
            </div>
            <div className="grid gap-8 sm:grid-cols-2">
              {SECURITY.map((s) => (
                <div key={s.title} className="border-t border-[#DCE3E8] pt-5">
                  <s.icon className="h-5 w-5 text-[#0B6E64]" />
                  <h3 className="mt-3 text-base font-semibold text-[#0E1A22]">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4E616E]">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────────────── */}
        <section id="preguntas" className="scroll-mt-20 border-t border-[#E2E9EE] bg-[#F6F8FA] py-20 sm:py-28">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#0E1A22] sm:text-4xl">
              Preguntas frecuentes
            </h2>
            <div className="mt-10 divide-y divide-[#DCE3E8] border-y border-[#DCE3E8]">
              {FAQ.map((f) => (
                <details key={f.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-[#0E1A22] [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="text-xl leading-none text-[#0B6E64] transition-transform duration-150 group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-[#4E616E]">
                    {f.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA final + formulario (bloque de alto contraste teal profundo) */}
        <section id="demo" className="scroll-mt-20 bg-[#0A3D38] py-20 text-white sm:py-28">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div>
              <h2 className="text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
                Mira tu operación funcionando en MedStock
              </h2>
              <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-[#CBE5E1]">
                En 30 minutos te mostramos cómo se verían tus facturas, tu bodega con series y tus arriendos dentro de
                la plataforma.
              </p>
              <ul className="mt-8 space-y-4 text-base text-[#E6F4F1]">
                {[
                  "Demo con ejemplos reales de equipamiento e insumos médicos",
                  "Revisión de cómo migrar tus productos desde planillas",
                  "Propuesta según el tamaño de tu equipo",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <BadgeCheck className="mt-1 h-5 w-5 shrink-0 text-[#5CE0D2]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-white p-6 text-[#0E1A22] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)] sm:p-8">
              <DemoRequestForm />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DCE3E8] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 pb-[calc(2rem_+_env(safe-area-inset-bottom))] sm:flex-row sm:px-6">
          <Logo size="sm" />
          <p className="text-sm text-[#526471]">
            © {new Date().getFullYear()} MedStock · Gestión para empresas médicas en Chile
          </p>
          <Link
            href={user ? "/dashboard" : "/login"}
            className="text-sm font-semibold text-[#0B6E64] hover:underline"
          >
            {user ? "Ir al panel" : "Ingresar"}
          </Link>
        </div>
      </footer>
    </div>
  );
}
