"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCLP, formatCLPCompact } from "@/lib/format";

export type SalesPoint = { label: string; total: number; count: number };

const SERIES_COLOR = "#0B6E64";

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
    <div className="min-w-[150px] rounded-xl border border-[#DCE3E8] bg-white p-3 shadow-lg">
      <p className="mb-1 text-xs font-semibold text-[#526471]">{label}</p>
      <p className="text-sm font-bold tabular-nums text-[#0E1A22]">{formatCLP(point.total)}</p>
      <p className="text-xs text-[#526471]">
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
                <stop offset="0%" stopColor={SERIES_COLOR} stopOpacity={0.22} />
                <stop offset="100%" stopColor={SERIES_COLOR} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#E4EBEF" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#526471", fontSize: 12 }}
              dy={6}
            />
            <YAxis
              width={56}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#647885", fontSize: 11 }}
              tickFormatter={(v) => formatCLPCompact(Number(v))}
            />
            <Tooltip
              content={<TrendTooltip />}
              cursor={{ stroke: "#B5C5CE", strokeWidth: 1, strokeDasharray: "4 4" }}
            />
            <Area
              type="monotone"
              dataKey="total"
              name="Ventas"
              stroke={SERIES_COLOR}
              strokeWidth={2.25}
              fill="url(#salesFill)"
              activeDot={{ r: 5, stroke: "#FFFFFF", strokeWidth: 2, fill: SERIES_COLOR }}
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
