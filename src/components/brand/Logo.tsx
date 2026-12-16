import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { box: "w-8 h-8 rounded-lg", icon: "w-4 h-4", text: "text-lg" },
  md: { box: "w-9 h-9 rounded-lg", icon: "w-5 h-5", text: "text-xl" },
  lg: { box: "w-11 h-11 rounded-xl", icon: "w-6 h-6", text: "text-2xl" },
};

export function LogoMark({
  size = "md",
  className,
}: {
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <div
      className={cn(
        "bg-[#0B6E64] flex items-center justify-center shrink-0 ring-1 ring-inset ring-black/10",
        s.box,
        className
      )}
    >
      <Activity className={cn("text-white stroke-[2.25]", s.icon)} />
    </div>
  );
}

export function Logo({
  size = "md",
  inverted = false,
  className,
}: {
  size?: keyof typeof SIZES;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span
        className={cn(
          "font-extrabold tracking-[-0.03em]",
          inverted ? "text-white" : "text-[#0E1A22]",
          SIZES[size].text
        )}
      >
        MedStock
      </span>
    </span>
  );
}
