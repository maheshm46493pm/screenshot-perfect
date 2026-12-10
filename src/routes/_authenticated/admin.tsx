import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck, ShieldX } from "lucide-react";
import { EmptyState, PageHeader, StatusPill, formatWhen } from "@/components/ui-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { accountQuery } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin Overview | The Lost & Found Detective" },
      { name: "description", content: "Campus-wide view of every lost and found report." },
    ],
  }),
  component: Admin,
});

function Admin() {
  const { user } = Route.useRouteContext();
  const { data: account, isPending: accountPending } = useQuery(accountQuery(user.id));
  const isAdmin = account?.isAdmin ?? false;

  // The database only returns other people's rows to admins, so this list is safe for everyone.
  const { data, isPending } = useQuery({
    queryKey: ["admin", "overview"],
    enabled: isAdmin,
    queryFn: async () => {
      const [items, matches] = await Promise.all([
        supabase
          .from("items")
          .select("id, kind, status, name, category, location, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.from("matches").select("id, status"),
      ]);
      if (items.error) throw items.error;
      if (matches.error) throw matches.error;
      return { items: items.data, matches: matches.data };
    },
  });

  if (accountPending) return <Skeleton className="h-64 rounded-2xl" />;
  if (!isAdmin) {
    return <EmptyState icon={ShieldX} title="Admins only" text="This page is for campus administrators." />;
  }

  const counts = [
    { label: "Reports (latest 100)", value: data?.items.length ?? 0 },
    { label: "Open cases", value: data?.items.filter((i) => i.status === "open").length ?? 0 },
    { label: "Matches", value: data?.matches.length ?? 0 },
    { label: "Recovered", value: data?.matches.filter((m) => m.status === "recovered").length ?? 0 },
  ];

  return (
    <>
      <PageHeader title="Admin overview" text="Every report on campus, newest first." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {counts.map((c) => (
          <div key={c.label} className="rounded-2xl border bg-card p-5 shadow-card">
            <p className="font-display text-3xl font-semibold">{isPending ? "–" : c.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto rounded-2xl border bg-card shadow-card">
        {isPending ? (
          <Skeleton className="h-64" />
        ) : data && data.items.length > 0 ? (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reported</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 font-medium">{i.name || "Unnamed"}</td>
                  <td className="px-4 py-3"><StatusPill value={i.kind} /></td>
                  <td className="px-4 py-3">{i.category}</td>
                  <td className="px-4 py-3">{i.location}</td>
                  <td className="px-4 py-3"><StatusPill value={i.status} /></td>
                  <td className="px-4 py-3 text-muted-foreground">{formatWhen(i.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-6">
            <EmptyState icon={ShieldCheck} title="No reports yet" text="Reports from across campus will appear here." />
          </div>
        )}
      </div>
    </>
  );
}
