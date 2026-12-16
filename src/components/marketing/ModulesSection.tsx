"use client";

import { useState } from "react";
import {
  ArrowDownUp,
  BarChart3,
  Check,
  Clock,
  FileText,
  Inbox,
  KeyRound,
  Package,
  PackagePlus,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    id: "inventario",
    title: "Inventario",
    summary:
      "Carga facturas PDF de proveedores, asocia números de serie y controla lotes y vencimientos en tiempo real.",
    items: [
      {
        icon: PackagePlus,
        name: "Compras con lectura PDF",
        text: "Sube la factura de ISTEC o RespiLife y registra productos, IVA, series, lotes y respaldo PDF en segundos.",
      },
      {
        icon: Package,
        name: "Bodega valorizada",
        text: "Stock por marca y categoría, valorizado a costo de compra y a precio de venta, con búsqueda por número de serie.",
      },
      {
        icon: Clock,
        name: "Préstamos de insumos",
        text: "Controla equipos e insumos prestados con responsable, fecha de entrega y devolución.",
      },
      {
        icon: Inbox,
        name: "Solicitudes internas",
        text: "Tu equipo solicita reposición de productos indicando urgencia y motivo.",
      },
      {
        icon: ArrowDownUp,
        name: "Movimientos auditados",
        text: "Cada entrada y salida queda registrada con usuario, fecha y documento de origen.",
      },
    ],
  },
  {
    id: "comercial",
    title: "Comercial",
    summary:
      "Vende, cotiza y arrienda equipos médicos con descuento automático de stock y documentos PDF con tu marca.",
    items: [
      {
        icon: ShoppingCart,
        name: "Ventas multi-ítem",
        text: "Registra ventas con medio de pago y RUT de cliente; el stock se descuenta de inmediato.",
      },
      {
        icon: FileText,
        name: "Cotizaciones en PDF",
        text: "Genera cotizaciones formales con los datos de tu empresa y envíalas directo por correo.",
      },
      {
        icon: KeyRound,
        name: "Arriendos de equipos",
        text: "Contrato en PDF, tarifa diaria, alertas de vencimiento y restauración de stock al devolver.",
      },
      {
        icon: Receipt,
        name: "Gastos y pagos",
        text: "Ordena servicios, arriendos de oficina, sueldos y proveedores por categoría.",
      },
    ],
  },
  {
    id: "caja",
    title: "Caja y reportes",
    summary:
      "Visualiza tus ingresos, egresos y ventas por categoría para tomar mejores decisiones de compra.",
    items: [
      {
        icon: Wallet,
        name: "Resumen de caja",
        text: "Saldo de apertura, entradas y salidas consolidadas del período.",
      },
      {
        icon: BarChart3,
        name: "Movimientos de caja",
        text: "Detalle completo del flujo diario vinculado a ventas, arriendos y gastos.",
      },
      {
        icon: TrendingUp,
        name: "Reportes por categoría",
        text: "Compara ventas mes a mes entre mascarillas, equipos CPAP, tubos calefaccionados y accesorios.",
      },
    ],
  },
] as const;

const HIGHLIGHTS = [
  {
    title: "Sube la factura PDF y carga tu bodega con series en segundos",
    text: "MedStock lee las facturas electrónicas de tus proveedores, calcula neto e IVA 19%, separa el despacho, asocia cada número de serie, lote y fecha de vencimiento, y guarda el PDF original como respaldo privado.",
    points: [
      "Lectura automática de PDF y código SII (PDF417)",
      "Trazabilidad individual por número de serie y vencimiento",
      "Respaldo PDF privado consultable en cualquier momento",
    ],
  },
  {
    title: "Conoce el valor exacto de tu bodega hoy, no a fin de mes",
    text: "Cada producto muestra su stock disponible, último precio de compra y precio de venta. Los totales se recalculan solos con cada factura, venta, arriendo o préstamo.",
    points: [
      "Valorización simultánea a costo de compra y precio de venta",
      "Búsqueda instantánea por SKU, marca o número de serie",
      "Alertas visibles de stock crítico y reposición",
    ],
  },
  {
    title: "Cada equipo arrendado tiene contrato, fecha y responsable",
    text: "Emite el contrato de arriendo en PDF con la marca de tu empresa al entregar el equipo. Cuando el cliente lo devuelve, la unidad regresa a bodega y se registra el ingreso en caja.",
    points: [
      "Contratos y cotizaciones PDF con tu nombre, RUT y contacto",
      "Seguimiento claro de arriendos activos, por vencer y vencidos",
      "Control separado para préstamos de insumos",
    ],
  },
];

export function ModulesSection() {
  const [activeTab, setActiveTab] = useState<(typeof GROUPS)[number]["id"]>("inventario");
  const currentGroup = GROUPS.find((g) => g.id === activeTab) ?? GROUPS[0];

  return (
    <section id="modulos" className="scroll-mt-20 border-t border-[#E2E9EE] bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#0E1A22] sm:text-4xl">
            Un solo sistema para lo que hoy haces en cinco planillas
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#4E616E]">
            Todos los módulos comparten el mismo inventario: una compra, una venta o un arriendo actualiza el stock real
            al instante, sin doble digitación.
          </p>
        </div>

        {/* Selector conectado (segmented control) */}
        <div className="mt-10 flex flex-col gap-8 lg:grid lg:grid-cols-[280px_1fr] lg:items-start">
          <div
            role="tablist"
            aria-label="Áreas de MedStock"
            className="flex gap-1 rounded-xl border border-[#DCE3E8] bg-[#F6F8FA] p-1 lg:flex-col"
          >
            {GROUPS.map((group) => {
              const selected = group.id === activeTab;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(group.id)}
                  className={cn(
                    "flex-1 rounded-lg px-4 py-3 text-left text-sm font-semibold transition-colors duration-150",
                    selected
                      ? "bg-white text-[#0B6E64] shadow-xs ring-1 ring-[#DCE3E8]"
                      : "text-[#4E616E] hover:text-[#0E1A22]"
                  )}
                >
                  {group.title}
                </button>
              );
            })}
          </div>

          <div role="tabpanel" className="rounded-2xl border border-[#E2E9EE] bg-[#FAFBFD] p-6 sm:p-8">
            <p className="max-w-2xl text-base text-[#334652]">{currentGroup.summary}</p>
            <div className="mt-6 grid gap-x-8 gap-y-6 border-t border-[#E2E9EE] pt-6 sm:grid-cols-2">
              {currentGroup.items.map((item) => (
                <div key={item.name} className="flex gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F4F1] text-[#0B6E64]">
                    <item.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0E1A22]">{item.name}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#4E616E]">{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Flujos clave con vistas previas claras */}
        <div className="mt-24 space-y-20">
          {HIGHLIGHTS.map((h, i) => (
            <div key={h.title} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
              <div className={cn("min-w-0", i % 2 === 1 && "lg:order-2")}>
                <h3 className="text-2xl font-bold tracking-[-0.02em] text-[#0E1A22] sm:text-3xl">
                  {h.title}
                </h3>
                <p className="mt-4 text-base leading-relaxed text-[#4E616E]">{h.text}</p>
                <ul className="mt-6 space-y-3">
                  {h.points.map((p) => (
                    <li key={p} className="flex items-start gap-3 text-base text-[#1E313D]">
                      <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E6F4F1] text-[#0B6E64]">
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      </span>
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <HighlightVisual index={i} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HighlightVisual({ index }: { index: number }) {
  const frame =
    "min-w-0 overflow-hidden rounded-2xl border border-[#DCE3E8] bg-[#F6F8FA] p-4 sm:p-6";

  if (index === 0) {
    return (
      <div className={frame} aria-hidden="true">
        <div className="flex items-center justify-between border-b border-[#DCE3E8] pb-3">
          <p className="text-sm font-semibold text-[#0E1A22]">
            Factura N° 15885 · RespiLife Chile SpA
          </p>
          <span className="text-xs font-semibold text-[#0B6E64]">PDF respaldado</span>
        </div>
        <div className="mt-4 divide-y divide-[#E4EBEF] rounded-xl border border-[#E2E9EE] bg-white">
          {[
            ["ResMed", "AirSense 10 CPAP AutoSet", "Serie 2123241231999", "+1", "$540.707"],
            ["ResMed", "ClimateLineAir Heated Tube", "Lote 101895313", "+1", "$56.273"],
          ].map(([brand, name, trace, qty, total]) => (
            <div key={name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#0E1A22]">
                  {brand} {name}
                </p>
                <p className="text-xs text-[#526471]">{trace}</p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="font-semibold text-[#0E1A22]">{total}</p>
                <p className="text-xs font-medium text-[#0B6E64]">{qty} en bodega</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-1.5 px-1 text-sm tabular-nums">
          <Row label="Despacho (separado de stock)" value="$15.590" />
          <Row label="Neto" value="$514.765" />
          <Row label="IVA 19%" value="$97.805" />
          <Row label="Total factura" value="$612.570" strong />
        </div>
      </div>
    );
  }

  if (index === 1) {
    return (
      <div className={frame} aria-hidden="true">
        <div className="grid grid-cols-2 gap-3">
          {[
            ["Productos distintos", "64"],
            ["Unidades en stock", "412"],
            ["Valor de compra", "$14.200.000"],
            ["Valor de venta", "$21.740.000"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-[#E2E9EE] bg-white p-4">
              <p className="text-xs font-medium text-[#526471]">{label}</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-[#0E1A22]">
                {value}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={frame} aria-hidden="true">
      <div className="divide-y divide-[#E4EBEF] rounded-xl border border-[#E2E9EE] bg-white">
        {[
          ["CPAP AirSense 10", "Vence en 3 días", "bg-[#FEF3E6] text-[#A3520E]", "Activo"],
          ["Auto CPAP DreamStation", "Al día", "bg-[#E6F4F1] text-[#0B6E64]", "Activo"],
          ["CPAP Yuwell YH-550", "Venció hace 2 días", "bg-[#FEECEB] text-[#B42318]", "Vencido"],
          ["CPAP AirSense 11", "Devuelto · stock +1", "bg-[#EEF2F5] text-[#4E616E]", "Devuelto"],
        ].map(([name, note, tone, status]) => (
          <div key={name} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#0E1A22]">{name}</p>
              <p className="text-xs text-[#526471]">{note}</p>
            </div>
            <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${tone}`}>
              {status}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 px-1 text-xs font-medium text-[#0B6E64]">
        <FileText className="h-4 w-4" />
        Contrato PDF listo para entregar al paciente
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={strong ? "font-semibold text-[#0E1A22]" : "text-[#526471]"}>{label}</span>
      <span className={strong ? "font-bold text-[#0E1A22]" : "text-[#334652]"}>{value}</span>
    </div>
  );
}
