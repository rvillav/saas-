import {
  AlertTriangle,
  ArrowUpRight,
  FileText,
  KeyRound,
  Package,
  PackagePlus,
  ShoppingCart,
} from "lucide-react";

const BARS = [
  { month: "Jul", pct: 44 },
  { month: "Ago", pct: 58 },
  { month: "Sep", pct: 52 },
  { month: "Oct", pct: 68 },
  { month: "Nov", pct: 76 },
  { month: "Dic", pct: 92 },
];

const STOCK = [
  {
    name: "CPAP AirSense 10 AutoSet",
    meta: "Serie 2123241231999 · ResMed",
    qty: "4 u.",
    tone: "text-[#0B6E64] bg-[#E6F4F1]",
  },
  {
    name: "Mascarilla buconasal YF-06 S/M/L",
    meta: "Lote 1251036 · Vence 28/10/2030",
    qty: "2 u.",
    tone: "text-[#A3520E] bg-[#FEF3E6]",
  },
  {
    name: "Tubo calefaccionado ClimateLineAir",
    meta: "Lote 101895313 · ResMed",
    qty: "1 u.",
    tone: "text-[#B42318] bg-[#FEECEB]",
  },
];

/** Vista previa arquitectónica del panel MedStock con datos de ejemplo. */
export function HeroMockup() {
  return (
    <div
      className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-[#D4DFE5] bg-white shadow-[0_24px_60px_-24px_rgba(14,26,34,0.16)]"
      aria-hidden="true"
    >
      {/* Barra superior del navegador */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E5ECEF] bg-[#F8FAFB] px-4 py-2.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D1DCE2]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D1DCE2]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D1DCE2]" />
        </div>
        <span className="truncate text-xs font-medium text-[#5A6D7A]">
          app.medstock.cl/dashboard
        </span>
        <span className="hidden shrink-0 text-xs font-medium text-[#0B6E64] sm:inline">
          Bodega sincronizada
        </span>
      </div>

      {/* Cuerpo del workspace */}
      <div className="grid grid-cols-1 md:grid-cols-[190px_1fr]">
        {/* Sidebar limpio */}
        <div className="hidden border-r border-[#E8EEF1] bg-[#FCFDFE] p-4 md:block">
          <p className="px-2.5 pb-3 text-xs font-semibold text-[#5A6D7A]">
            Equipo Salud Osorno
          </p>
          <div className="space-y-1">
            {[
              { label: "Resumen", active: true, icon: Package },
              { label: "Compras PDF", active: false, icon: PackagePlus },
              { label: "Bodega y series", active: false, icon: Package },
              { label: "Ventas", active: false, icon: ShoppingCart },
              { label: "Cotizaciones", active: false, icon: FileText },
              { label: "Arriendos", active: false, icon: KeyRound },
            ].map((item) => (
              <div
                key={item.label}
                className={
                  item.active
                    ? "flex items-center gap-2.5 rounded-lg bg-[#E6F4F1] px-2.5 py-2 text-xs font-semibold text-[#0B6E64]"
                    : "flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium text-[#526471]"
                }
              >
                <item.icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </div>
            ))}
          </div>
        </div>

        {/* Contenido principal */}
        <div className="bg-[#F6F8FA] p-4 sm:p-6">
          {/* Fila de métricas */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                label: "Ventas del mes",
                value: "$8.420.000",
                note: "+14% vs. mes anterior",
                positive: true,
              },
              {
                label: "Valorización de bodega",
                value: "$21.740.000",
                note: "142 unidades con serie",
                positive: true,
              },
              {
                label: "Arriendos activos",
                value: "18 equipos",
                note: "2 devoluciones esta semana",
                positive: false,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-[#E2E9EE] bg-white p-4"
              >
                <p className="text-xs font-medium text-[#526471]">{kpi.label}</p>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-[#0E1A22]">
                  {kpi.value}
                </p>
                <p
                  className={
                    kpi.positive
                      ? "mt-1 flex items-center gap-1 text-xs font-medium text-[#0B6E64]"
                      : "mt-1 text-xs font-medium text-[#A3520E]"
                  }
                >
                  {kpi.positive && <ArrowUpRight className="h-3.5 w-3.5" />}
                  {kpi.note}
                </p>
              </div>
            ))}
          </div>

          {/* Gráfico + Alertas de bodega */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
            <div className="rounded-xl border border-[#E2E9EE] bg-white p-4">
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm font-semibold text-[#0E1A22]">
                  Evolución de ventas
                </p>
                <span className="text-xs text-[#526471]">CLP con IVA</span>
              </div>
              <div className="flex h-32 items-end gap-3">
                {BARS.map((bar, i) => (
                  <div
                    key={bar.month}
                    className="flex flex-1 flex-col items-center gap-1.5"
                  >
                    <div className="flex h-24 w-full items-end">
                      <div
                        className={
                          i === BARS.length - 1
                            ? "w-full rounded-t-md bg-[#0B6E64]"
                            : "w-full rounded-t-md bg-[#CFE7E3]"
                        }
                        style={{ height: `${bar.pct}%` }}
                      />
                    </div>
                    <span className="text-xs text-[#526471]">{bar.month}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E9EE] bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-[#0E1A22]">
                  <AlertTriangle className="h-4 w-4 text-[#C86D1F]" />
                  Trazabilidad y stock crítico
                </p>
              </div>
              <div className="divide-y divide-[#EDF2F5]">
                {STOCK.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#0E1A22]">
                        {item.name}
                      </p>
                      <p className="truncate text-xs text-[#526471]">
                        {item.meta}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${item.tone}`}
                    >
                      {item.qty}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
