"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCLP, formatCLPCompact } from "@/lib/format";

export type SalesPoint = { label: string; total: number; count: number };

const SERIES_COLOR = "#3b82f6";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function TrendTooltip(props: any) {
  const { active, payload, label } = props as {
    active?: boolean;
    payload?: ReadonlyArray<{ payload: SalesPoint }>;
    label?: string;
  };
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="min-w-[150px] rounded-xl border border-slate-700/60 bg-slate-900 p-3 shadow-2xl">
      <p className="mb-1 text-sm font-semibold text-white">{label}</p>
      <p className="text-sm font-medium text-white">{formatCLP(point.total)}</p>
      <p className="text-xs text-slate-400">
        {point.count} venta{point.count !== 1 ? "s" : ""}
      </p>
    </div>
  );
}

export function SalesTrendChart({ data }: { data: SalesPoint[] }) {
  return (
    <>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={SERIES_COLOR} stopOpacity={0.35} />
                <stop offset="100%" stopColor={SERIES_COLOR} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.08)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#94a3b8", fontSize: 12 }}
              dy={6}
            />
            <YAxis
              width={56}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#64748b", fontSize: 11 }}
              tickFormatter={(v) => formatCLPCompact(Number(v))}
            />
            <Tooltip
              content={<TrendTooltip />}
              cursor={{ stroke: "rgba(148,163,184,0.35)", strokeWidth: 1, strokeDasharray: "4 4" }}
            />
            <Area
              type="monotone"
              dataKey="total"
              name="Ventas"
              stroke={SERIES_COLOR}
              strokeWidth={2}
              fill="url(#salesFill)"
              activeDot={{ r: 5, stroke: "#0b0e1c", strokeWidth: 2, fill: SERIES_COLOR }}
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Ventas completadas por mes</caption>
        <thead>
          <tr>
            <th>Mes</th>
            <th>Monto</th>
            <th>Ventas</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{formatCLP(d.total)}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
