import { AlertTriangle, ArrowDownLeft, ArrowUpRight, FileText, KeyRound, Package, ShoppingCart } from "lucide-react";

const BARS = [38, 52, 46, 61, 58, 74, 69, 88];

const STOCK = [
  { name: "Mascarilla nasal AirFit N20", stock: 2, tone: "text-amber-300 bg-amber-500/10" },
  { name: "Tubo calefaccionado ClimateLine", stock: 1, tone: "text-red-300 bg-red-500/10" },
  { name: "CPAP AirSense 11 AutoSet", stock: 4, tone: "text-emerald-300 bg-emerald-500/10" },
];

/** Ilustración del producto (datos de ejemplo) para el hero de la landing. */
export function HeroMockup() {
  return (
    <div className="relative" aria-hidden="true">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-blue-600/25 via-indigo-500/10 to-cyan-400/20 blur-3xl" />

      <div className="relative rounded-2xl border border-white/10 bg-[#0a0d1c]/90 shadow-2xl shadow-blue-950/50 backdrop-blur-xl overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/5 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
          <span className="ml-3 rounded-md bg-white/5 px-3 py-1 text-[10px] text-slate-500">
            app.medstock.cl/dashboard
          </span>
        </div>

        <div className="grid grid-cols-[52px_1fr] sm:grid-cols-[150px_1fr]">
          <div className="hidden sm:block border-r border-white/5 p-3 space-y-1.5">
            {["Dashboard", "Compras", "Bodega", "Ventas", "Cotizaciones", "Arriendos", "Caja", "Reportes"].map(
              (item, i) => (
                <div
                  key={item}
                  className={
                    i === 0
                      ? "rounded-md bg-blue-500/15 px-2.5 py-1.5 text-[11px] font-medium text-blue-300"
                      : "px-2.5 py-1.5 text-[11px] text-slate-500"
                  }
                >
                  {item}
                </div>
              )
            )}
          </div>
          <div className="sm:hidden border-r border-white/5 p-2 space-y-2">
            {[Package, ShoppingCart, FileText, KeyRound].map((Icon, i) => (
              <div key={i} className="flex h-8 items-center justify-center rounded-md text-slate-500">
                <Icon className="h-4 w-4" />
              </div>
            ))}
          </div>

          <div className="space-y-3 p-3 sm:p-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Ventas del mes", value: "$8,4M", delta: "+12%", up: true },
                { label: "Valor bodega", value: "$21,7M", delta: "142 u.", up: true },
                { label: "Arriendos activos", value: "18", delta: "2 vencen", up: false },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-lg border border-white/5 bg-white/[0.03] p-2.5">
                  <p className="truncate text-[9px] uppercase tracking-wider text-slate-500">{kpi.label}</p>
                  <p className="mt-1 text-sm sm:text-lg font-bold text-white">{kpi.value}</p>
                  <p
                    className={
                      kpi.up
                        ? "flex items-center gap-0.5 text-[10px] text-emerald-400"
                        : "flex items-center gap-0.5 text-[10px] text-amber-400"
                    }
                  >
                    {kpi.up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownLeft className="h-3 w-3" />}
                    {kpi.delta}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-medium text-slate-300">Ventas por mes</p>
                <p className="text-[10px] text-slate-500">CLP · IVA incluido</p>
              </div>
              <div className="flex h-24 items-end gap-1.5">
                {BARS.map((h, i) => (
                  <div
                    key={i}
                    className={
                      i === BARS.length - 1
                        ? "flex-1 rounded-t bg-gradient-to-t from-blue-600 to-cyan-400"
                        : "flex-1 rounded-t bg-gradient-to-t from-blue-600/50 to-indigo-400/40"
                    }
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                Stock bajo
              </p>
              <div className="space-y-1.5">
                {STOCK.map((p) => (
                  <div key={p.name} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] text-slate-400">{p.name}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${p.tone}`}>
                      {p.stock} u.
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -bottom-6 -left-4 sm:-left-10 hidden sm:flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1124]/95 px-4 py-3 shadow-xl backdrop-blur-xl">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
          <FileText className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs font-semibold text-white">Cotización N° 0128 lista</p>
          <p className="text-[10px] text-slate-400">PDF con tu marca · enviada por email</p>
        </div>
      </div>
    </div>
  );
}
