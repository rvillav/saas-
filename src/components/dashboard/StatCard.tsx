import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  blue: "from-blue-500 to-indigo-600 shadow-blue-500/20",
  emerald: "from-emerald-500 to-teal-600 shadow-emerald-500/20",
  violet: "from-violet-500 to-fuchsia-600 shadow-violet-500/20",
  cyan: "from-cyan-500 to-blue-500 shadow-cyan-500/20",
  amber: "from-amber-500 to-orange-500 shadow-amber-500/20",
} as const;

type StatCardProps = {
  label: string;
  value: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  tone?: keyof typeof TONES;
  hint?: React.ReactNode;
  /** Variación porcentual vs. período anterior; null = sin base de comparación. */
  change?: number | null;
  className?: string;
};

export function StatCard({ label, value, icon: Icon, tone = "blue", hint, change, className }: StatCardProps) {
  return (
    <div
      className={cn(
        "card-shine rounded-xl bg-card p-4 ring-1 ring-foreground/10 backdrop-blur-sm transition-colors hover:bg-accent/40",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br shadow-md", TONES[tone])}>
          <Icon className="h-4 w-4 text-white" />
        </div>
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight">{value}</p>
      {(change !== undefined || hint) && (
        <div className="mt-1 flex items-center gap-2 text-xs">
          {change !== undefined && <ChangeBadge change={change} />}
          {hint && <span className="truncate text-muted-foreground">{hint}</span>}
        </div>
      )}
    </div>
  );
}

function ChangeBadge({ change }: { change: number | null }) {
  if (change === null) return <span className="text-muted-foreground">Nuevo</span>;
  const rounded = Math.round(change);
  if (rounded === 0) {
    return (
      <span className="flex items-center gap-0.5 font-medium text-muted-foreground">
        <Minus className="h-3 w-3" /> 0%
      </span>
    );
  }
  const up = rounded > 0;
  return (
    <span className={cn("flex items-center gap-0.5 font-medium", up ? "text-emerald-400" : "text-red-400")}>
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {up ? "+" : ""}
      {rounded}%
    </span>
  );
}
