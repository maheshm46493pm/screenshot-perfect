import { Backpack, IdCard, KeyRound, Laptop, ScanSearch, Sparkles, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const chips: { icon: LucideIcon; label: string; className: string; delay: string }[] = [
  { icon: Laptop, label: "Laptop", className: "left-[4%] top-[14%]", delay: "0s" },
  { icon: KeyRound, label: "Keys", className: "right-[6%] top-[22%]", delay: "1.2s" },
  { icon: Wallet, label: "Wallet", className: "left-[10%] bottom-[16%]", delay: "2.1s" },
  { icon: IdCard, label: "ID card", className: "right-[2%] bottom-[26%]", delay: "0.6s" },
  { icon: Backpack, label: "Backpack", className: "left-[38%] top-[2%]", delay: "1.7s" },
];

/** Animated radar: the detective scanning campus reports for a match. */
export function DetectiveVisual() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[460px]" aria-hidden="true">
      <div className="absolute inset-[8%] rounded-full border border-cyan/25" />
      <div className="absolute inset-[22%] rounded-full border border-cyan/25" />
      <div className="absolute inset-[36%] rounded-full border border-cyan/30" />
      <div className="radar-cone absolute inset-[8%] animate-radar rounded-full" />
      <div className="absolute inset-[30%] animate-ping-slow rounded-full border border-cyan/50" />

      <div className="absolute left-1/2 top-1/2 grid size-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-3xl bg-signal text-primary shadow-glow">
        <ScanSearch className="size-11" strokeWidth={2} />
      </div>

      {chips.map((chip) => (
        <div
          key={chip.label}
          className={`absolute ${chip.className} flex animate-float items-center gap-2 rounded-2xl border border-primary-foreground/15 bg-primary-foreground/10 px-3 py-2 text-sm font-medium text-primary-foreground backdrop-blur-md`}
          style={{ animationDelay: chip.delay }}
        >
          <chip.icon className="size-4 text-cyan" />
          {chip.label}
        </div>
      ))}

      <div className="absolute bottom-[2%] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-card">
        <Sparkles className="size-4 text-secondary" />
        Match found · 94%
      </div>
    </div>
  );
}
