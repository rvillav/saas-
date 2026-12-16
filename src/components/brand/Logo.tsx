import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { box: "w-8 h-8 rounded-lg", icon: "w-5 h-5", text: "text-lg" },
  md: { box: "w-10 h-10 rounded-xl", icon: "w-6 h-6", text: "text-xl" },
  lg: { box: "w-12 h-12 rounded-xl", icon: "w-7 h-7", text: "text-2xl" },
};

export function LogoMark({ size = "md", className }: { size?: keyof typeof SIZES; className?: string }) {
  const s = SIZES[size];
  return (
    <div
      className={cn(
        "bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25 shrink-0",
        s.box,
        className
      )}
    >
      <Activity className={cn("text-white", s.icon)} />
    </div>
  );
}

export function Logo({ size = "md", className }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <LogoMark size={size} />
      <span className={cn("font-bold text-white tracking-tight", SIZES[size].text)}>MedStock</span>
    </span>
  );
}
