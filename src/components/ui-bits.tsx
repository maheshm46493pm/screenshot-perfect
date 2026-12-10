import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-accent text-secondary">
        <Icon className="size-6" />
      </span>
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

const tones: Record<string, string> = {
  open: "bg-accent text-accent-foreground",
  pending: "bg-accent text-accent-foreground",
  matched: "bg-secondary/12 text-secondary",
  claimed: "bg-warning/15 text-foreground",
  confirmed: "bg-secondary/12 text-secondary",
  recovered: "bg-success/15 text-success",
  rejected: "bg-destructive/10 text-destructive",
  lost: "bg-destructive/10 text-destructive",
  found: "bg-success/15 text-success",
};

const labels: Record<string, string> = {
  open: "Searching",
  pending: "Potential match",
  matched: "Matched",
  claimed: "Claim sent",
  confirmed: "Ownership confirmed",
  recovered: "Recovered",
  rejected: "Declined",
  lost: "Lost",
  found: "Found",
};

export function StatusPill({ value, className }: { value: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        tones[value] ?? "bg-muted text-muted-foreground",
        className,
      )}
    >
      {labels[value] ?? value}
    </span>
  );
}

export function PageHeader({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {text ? <p className="mt-1 text-sm text-muted-foreground">{text}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
