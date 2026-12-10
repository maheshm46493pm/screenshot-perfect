import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileSearch, Loader2, MapPin, PackageSearch, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader, StatusPill, formatWhen } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { IMAGE_BUCKET } from "@/lib/constants";
import { analyzeReport, matchReport } from "@/lib/detective.functions";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "My Reports | The Lost & Found Detective" },
      { name: "description", content: "All the lost and found reports you have filed." },
    ],
  }),
  component: Reports,
});

function Reports() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const analyze = useServerFn(analyzeReport);
  const match = useServerFn(matchReport);

  const { data, isPending } = useQuery({
    queryKey: ["items", user.id, "full"],
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("items")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const paths = rows.flatMap((r) => (r.image_path ? [r.image_path] : []));
      const urls = new Map<string, string>();
      if (paths.length > 0) {
        const { data: signed } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrls(paths, 3600);
        for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
      }
      return rows.map((r) => ({ ...r, imageUrl: r.image_path ? (urls.get(r.image_path) ?? null) : null }));
    },
  });

  const rerun = useMutation({
    mutationFn: async (itemId: string) => {
      const analysis = await analyze({ data: { itemId } });
      if (!analysis.ok) throw new Error(analysis.error);
      const result = await match({ data: { itemId } });
      if (!result.ok) throw new Error(result.error);
      return result.matches;
    },
    onSuccess: async (count) => {
      await queryClient.invalidateQueries();
      toast.success(count > 0 ? `${count} new potential match${count === 1 ? "" : "es"} found.` : "No new matches this time.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Something went wrong."),
  });

  const remove = useMutation({
    mutationFn: async (item: { id: string; image_path: string | null }) => {
      const { error } = await supabase.from("items").delete().eq("id", item.id);
      if (error) throw error;
      if (item.image_path) await supabase.storage.from(IMAGE_BUCKET).remove([item.image_path]);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Report deleted.");
    },
    onError: () => toast.error("The report could not be deleted."),
  });

  return (
    <>
      <PageHeader
        title="My reports"
        text="Everything you have reported, with its current case status."
        action={
          <Button asChild variant="secondary">
            <Link to="/report/lost">
              <PackageSearch /> New report
            </Link>
          </Button>
        }
      />
      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No reports yet"
          text="When you report a lost or found item it will appear here with its case status."
          action={
            <Button asChild>
              <Link to="/report/lost">Report a lost item</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {data.map((item) => (
            <li key={item.id} className="flex gap-4 rounded-2xl border bg-card p-4 shadow-card">
              <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.name || item.category} loading="lazy" className="size-full object-cover" />
                ) : (
                  <PackageSearch className="size-7 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill value={item.kind} />
                  <StatusPill value={item.status} />
                </div>
                <h2 className="mt-2 truncate text-base font-semibold">{item.name || `Unnamed ${item.category}`}</h2>
                <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted-foreground">
                  <MapPin className="size-3.5 shrink-0" /> {item.location} · {formatWhen(item.occurred_at)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.status !== "recovered" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={rerun.isPending}
                      onClick={() => rerun.mutate(item.id)}
                    >
                      {rerun.isPending && rerun.variables === item.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                      Search again
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm("Delete this report? Its matches will be removed too.")) {
                        remove.mutate({ id: item.id, image_path: item.image_path });
                      }
                    }}
                  >
                    <Trash2 /> Delete
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
