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

const GROUPS = [
  {
    title: "Inventario",
    accent: "from-blue-500 to-cyan-400",
    items: [
      { icon: PackagePlus, name: "Compras", text: "Ingresa facturas de proveedor; el IVA se desglosa solo." },
      { icon: Package, name: "Bodega", text: "Stock por marca y categoría, valorizado a costo y a precio de venta." },
      { icon: Clock, name: "Préstamos", text: "Insumos prestados, con responsable y fecha de devolución." },
      { icon: Inbox, name: "Solicitudes", text: "Tu equipo pide productos con urgencia y justificación." },
      { icon: ArrowDownUp, name: "Movimientos", text: "Cada entrada y salida queda registrada con su origen." },
    ],
  },
  {
    title: "Comercial",
    accent: "from-violet-500 to-fuchsia-400",
    items: [
      { icon: ShoppingCart, name: "Ventas", text: "Registra ventas con medio de pago; el stock baja al instante." },
      { icon: FileText, name: "Cotizaciones", text: "PDF profesional con tus datos, listo para enviar por email." },
      { icon: KeyRound, name: "Arriendos", text: "Contrato en PDF, control de vencimientos y devoluciones." },
      { icon: Receipt, name: "Gastos y pagos", text: "Servicios, sueldos e insumos, ordenados por categoría." },
    ],
  },
  {
    title: "Caja y reportes",
    accent: "from-emerald-500 to-teal-400",
    items: [
      { icon: Wallet, name: "Resumen de caja", text: "Saldo de apertura, ingresos y egresos del período." },
      { icon: BarChart3, name: "Movimientos de caja", text: "Todo el flujo de dinero en un solo listado." },
      { icon: TrendingUp, name: "Reportes", text: "Ventas por mes y por categoría, con los productos más vendidos." },
    ],
  },
];

const HIGHLIGHTS = [
  {
    eyebrow: "Compras → Bodega",
    title: "Ingresas la factura y el stock se actualiza solo",
    text: "Registra la factura del proveedor con precios IVA incluido. MedStock calcula neto e IVA, suma las unidades a bodega, guarda el último precio de compra y crea el producto si aún no existía.",
    points: ["Neto e IVA 19% calculados automáticamente", "Anular una factura revierte el stock", "Historial de compras por mes"],
  },
  {
    eyebrow: "Bodega",
    title: "Sabes cuánto vale tu bodega hoy, no a fin de mes",
    text: "Cada producto muestra su stock, su costo y su precio de venta. Los totales se actualizan con cada compra, venta, arriendo o préstamo.",
    points: ["Valor a precio de compra y de venta", "Orden por marca o categoría", "Alertas de stock bajo en el panel"],
  },
  {
    eyebrow: "Arriendos y préstamos",
    title: "Cada equipo arrendado tiene contrato, fecha y responsable",
    text: "Genera el contrato de arriendo en PDF al momento de entregar el equipo. Al registrar la devolución, la unidad vuelve a bodega y queda el movimiento registrado.",
    points: ["Contrato PDF con los datos de tu empresa", "Arriendos activos, vencidos y devueltos", "Préstamos de insumos con su propio control"],
  },
];

export function ModulesSection() {
  return (
    <section id="modulos" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Todo conectado</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Un solo sistema para lo que hoy haces en cinco planillas
          </h2>
          <p className="mt-4 text-slate-400">
            Los módulos comparten el mismo inventario: una venta, un arriendo o una compra mueve el stock real, sin
            doble digitación.
          </p>
        </div>

        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {GROUPS.map((group) => (
            <div key={group.title} className="rounded-2xl border border-white/5 bg-white/[0.02] p-6 backdrop-blur-sm">
              <div className={`h-1 w-12 rounded-full bg-gradient-to-r ${group.accent}`} />
              <h3 className="mt-4 text-lg font-semibold text-white">{group.title}</h3>
              <ul className="mt-5 space-y-4">
                {group.items.map((item) => (
                  <li key={item.name} className="flex gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-slate-300">
                      <item.icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{item.name}</p>
                      <p className="text-sm text-slate-400">{item.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-24 space-y-20">
          {HIGHLIGHTS.map((h, i) => (
            <div key={h.title} className="grid items-center gap-10 lg:grid-cols-2">
              <div className={i % 2 === 1 ? "lg:order-2" : undefined}>
                <p className="text-sm font-semibold text-cyan-400">{h.eyebrow}</p>
                <h3 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">{h.title}</h3>
                <p className="mt-4 text-slate-400">{h.text}</p>
                <ul className="mt-6 space-y-3">
                  {h.points.map((p) => (
                    <li key={p} className="flex items-start gap-3 text-sm text-slate-300">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                        <Check className="h-3 w-3" />
                      </span>
                      {p}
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
    "relative rounded-2xl border border-white/10 bg-[#0a0d1c]/80 p-5 shadow-2xl shadow-blue-950/40 backdrop-blur-xl";

  if (index === 0) {
    return (
      <div className={frame} aria-hidden="true">
        <p className="text-xs uppercase tracking-wider text-slate-500">Factura N° 45.871 · Proveedor</p>
        <div className="mt-4 space-y-2">
          {[
            ["ResMed", "AirFit F20 talla M", "10", "$1.190.000"],
            ["Philips", "DreamWear nasal", "6", "$654.000"],
            ["ResMed", "ClimateLine Air", "4", "$476.000"],
          ].map(([brand, name, qty, total]) => (
            <div key={name} className="grid grid-cols-[64px_1fr_32px_88px] items-center gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-xs">
              <span className="text-slate-500">{brand}</span>
              <span className="truncate text-slate-200">{name}</span>
              <span className="text-right text-emerald-400">+{qty}</span>
              <span className="text-right text-slate-300">{total}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-1 border-t border-white/5 pt-4 text-xs">
          <Row label="Neto" value="$1.949.580" />
          <Row label="IVA 19%" value="$370.420" />
          <Row label="Total" value="$2.320.000" strong />
        </div>
      </div>
    );
  }

  if (index === 1) {
    return (
      <div className={frame} aria-hidden="true">
        <div className="grid grid-cols-2 gap-3">
          {[
            ["Productos", "64"],
            ["Unidades", "412"],
            ["Valor de compra", "$14,2M"],
            ["Valor de venta", "$21,7M"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-white/5 bg-white/[0.03] p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-bold text-white">{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {["Mascarilla", "CPAP", "Tubo calef.", "Otros"].map((c, i) => (
            <span
              key={c}
              className={
                i === 0
                  ? "rounded-full bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-300"
                  : "rounded-full bg-white/5 px-3 py-1 text-xs text-slate-400"
              }
            >
              {c}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={frame} aria-hidden="true">
      <div className="space-y-2.5">
        {[
          ["CPAP AirSense 10", "Vence en 3 días", "bg-amber-500/15 text-amber-300", "Activo"],
          ["Auto CPAP DreamStation", "Al día", "bg-emerald-500/15 text-emerald-300", "Activo"],
          ["CPAP Yuwell YH-550", "Venció hace 2 días", "bg-red-500/15 text-red-300", "Vencido"],
          ["CPAP AirSense 11", "Devuelto · stock +1", "bg-slate-500/15 text-slate-300", "Devuelto"],
        ].map(([name, note, tone, status]) => (
          <div key={name} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm text-slate-200">{name}</p>
              <p className="text-[11px] text-slate-500">{note}</p>
            </div>
            <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{status}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-xs text-blue-200">
        <FileText className="h-3.5 w-3.5" />
        contrato-arriendo.pdf generado
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={strong ? "font-semibold text-white" : "text-slate-500"}>{label}</span>
      <span className={strong ? "font-semibold text-white" : "text-slate-300"}>{value}</span>
    </div>
  );
}
