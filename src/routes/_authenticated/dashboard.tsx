import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Bell,
  FileSearch,
  PackageCheck,
  PackageSearch,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { notificationsKey } from "@/components/app-shell";
import { StatusPill, formatWhen } from "@/components/ui-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { accountQuery } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORIES } from "@/lib/constants";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard | The Lost & Found Detective" },
      { name: "description", content: "Your lost and found reports, AI matches and notifications at a glance." },
    ],
  }),
  component: Dashboard,
});

function StatCard({ icon: Icon, label, value, loading }: { icon: LucideIcon; label: string; value: number; loading: boolean }) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card transition-transform hover:-translate-y-0.5">
      <span className="grid size-10 place-items-center rounded-xl bg-accent text-secondary">
        <Icon className="size-5" />
      </span>
      {loading ? <Skeleton className="mt-4 h-9 w-14" /> : <p className="mt-4 font-display text-3xl font-semibold">{value}</p>}
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

const quick = [
  { to: "/report/lost", label: "Report Lost Item", icon: PackageSearch },
  { to: "/report/found", label: "Report Found Item", icon: PackageCheck },
  { to: "/reports", label: "View My Reports", icon: FileSearch },
  { to: "/matches", label: "View AI Matches", icon: Sparkles },
] as const;

function Dashboard() {
  const { user } = Route.useRouteContext();
  const { data: account } = useQuery(accountQuery(user.id));

  const items = useQuery({
    queryKey: ["items", user.id, "summary"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("items")
        .select("id, kind, status, name, category, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const matches = useQuery({
    queryKey: ["matches", user.id, "summary"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select("id, status, score, created_at")
        .or(`lost_user_id.eq.${user.id},found_user_id.eq.${user.id}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const notifications = useQuery({
    queryKey: notificationsKey(user.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(15);
      if (error) throw error;
      return data;
    },
  });

  const list = items.data ?? [];
  const matchList = matches.data ?? [];
  const loading = items.isPending || matches.isPending;
  const chart = CATEGORIES.map((category) => ({
    category,
    Lost: list.filter((i) => i.kind === "lost" && i.category === category).length,
    Found: list.filter((i) => i.kind === "found" && i.category === category).length,
  }));

  const activity = [
    ...list.map((i) => ({
      id: i.id,
      at: i.created_at,
      text: `You reported a ${i.kind} item: ${i.name || i.category}`,
      pill: i.kind,
    })),
    ...matchList.map((m) => ({
      id: m.id,
      at: m.created_at,
      text: `The detective found a ${m.score}% match`,
      pill: m.status,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);

  const firstName = account?.profile?.full_name.split(" ")[0] || "detective";

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-detective p-6 text-primary-foreground shadow-glow sm:p-8">
        <div className="bg-grid absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="relative">
          <p className="text-sm font-medium text-cyan">Case board</p>
          <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Welcome back, {firstName}</h1>
          <p className="mt-2 max-w-xl text-sm text-primary-foreground/75">
            Here is where your cases stand. File a new report and the detective starts investigating straight away.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {quick.map((q) => (
              <Link
                key={q.to}
                to={q.to}
                className="inline-flex items-center gap-2 rounded-xl border border-primary-foreground/15 bg-primary-foreground/10 px-3.5 py-2.5 text-sm font-medium backdrop-blur-sm transition-colors hover:bg-primary-foreground/20"
              >
                <q.icon className="size-4 shrink-0 text-cyan" />
                {q.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Summary">
        <StatCard icon={PackageSearch} label="Total Lost Items" value={list.filter((i) => i.kind === "lost").length} loading={loading} />
        <StatCard icon={PackageCheck} label="Total Found Items" value={list.filter((i) => i.kind === "found").length} loading={loading} />
        <StatCard icon={Sparkles} label="Potential AI Matches" value={matchList.filter((m) => m.status === "pending" || m.status === "claimed").length} loading={loading} />
        <StatCard icon={Trophy} label="Successfully Recovered" value={matchList.filter((m) => m.status === "recovered").length} loading={loading} />
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="text-base font-semibold">Your reports by category</h2>
          <p className="text-sm text-muted-foreground">Lost versus found</p>
          <div className="mt-4 h-64">
            {loading ? (
              <Skeleton className="size-full rounded-xl" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ left: -24, right: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="category" tickLine={false} axisLine={false} fontSize={11} interval={0} angle={-25} textAnchor="end" height={50} stroke="var(--muted-foreground)" />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" />
                  <Tooltip cursor={{ fill: "var(--accent)" }} contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)" }} />
                  <Bar dataKey="Lost" fill="var(--chart-3)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Found" fill="var(--chart-2)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Bell className="size-4 text-secondary" /> Notifications
          </h2>
          <ul className="mt-3 divide-y">
            {notifications.isPending ? (
              <Skeleton className="h-32 rounded-xl" />
            ) : notifications.data && notifications.data.length > 0 ? (
              notifications.data.slice(0, 5).map((n) => (
                <li key={n.id} className="py-3 text-sm">
                  <p className="font-medium">{n.title}</p>
                  <p className="text-muted-foreground">{n.body}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatWhen(n.created_at)}</p>
                </li>
              ))
            ) : (
              <li className="py-8 text-center text-sm text-muted-foreground">No notifications yet.</li>
            )}
          </ul>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-5 shadow-card">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Activity className="size-4 text-secondary" /> Recent activity
        </h2>
        {loading ? (
          <Skeleton className="mt-3 h-28 rounded-xl" />
        ) : activity.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No activity yet. Report your first item to open a case.
          </p>
        ) : (
          <ul className="mt-3 divide-y">
            {activity.map((a) => (
              <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.text}</p>
                  <p className="text-xs text-muted-foreground">{formatWhen(a.at)}</p>
                </div>
                <StatusPill value={a.pill} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
