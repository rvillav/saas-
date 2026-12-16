import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  blue: "bg-sky-50 text-sky-700 border-sky-200/80",
  emerald: "bg-[#E6F4F1] text-[#0B6E64] border-[#CBE5E1]",
  violet: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
  cyan: "bg-teal-50 text-teal-700 border-teal-200/80",
  amber: "bg-amber-50 text-amber-700 border-amber-200/80",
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

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "emerald",
  hint,
  change,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "card-shine rounded-xl border border-border bg-card p-5 transition-colors duration-150 hover:border-[#C2D0D8]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
            TONES[tone]
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2.5 text-2xl font-bold tabular-nums tracking-tight text-foreground">
        {value}
      </p>
      {(change !== undefined || hint) && (
        <div className="mt-1.5 flex items-center gap-2 text-xs">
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
    <span
      className={cn(
        "flex items-center gap-0.5 font-semibold",
        up ? "text-[#0B6E64]" : "text-red-700"
      )}
    >
      {up ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
      {up ? "+" : ""}
      {rounded}%
    </span>
  );
}
