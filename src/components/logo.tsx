import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-signal text-primary shadow-glow">
        <Search className="size-4.5" strokeWidth={2.75} />
      </span>
      <span
        className={cn(
          "font-display text-[15px] font-semibold leading-tight",
          light ? "text-primary-foreground" : "text-foreground",
        )}
      >
        Lost &amp; Found
        <span className={cn("block text-xs font-medium", light ? "text-cyan" : "text-secondary")}>
          Detective
        </span>
      </span>
    </span>
  );
}
