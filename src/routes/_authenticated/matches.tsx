import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  BadgeCheck,
  CalendarClock,
  EyeOff,
  Handshake,
  Loader2,
  MapPin,
  PackageSearch,
  Phone,
  ScanSearch,
  ShieldQuestion,
  Sparkles,
  ThumbsDown,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader, StatusPill, formatWhen } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getMyMatches, markRecovered, reviewClaim, submitClaim } from "@/lib/detective.functions";
import type { MatchItemView, MatchView } from "@/lib/detective.server";

export const Route = createFileRoute("/_authenticated/matches")({
  head: () => ({
    meta: [
      { title: "AI Detective Matches | The Lost & Found Detective" },
      { name: "description", content: "Potential matches the AI detective found between lost and found reports." },
    ],
  }),
  component: Matches,
});

function ScoreRing({ score }: { score: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-20 shrink-0 place-items-center" aria-label={`${score}% match`}>
      <svg viewBox="0 0 64 64" className="size-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
          className="stroke-secondary transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute font-display text-lg font-semibold">{score}%</span>
    </div>
  );
}

function ItemPanel({ label, item, mine }: { label: string; item: MatchItemView; mine: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border bg-background p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
        {mine ? <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Your report</span> : null}
      </div>
      <div className="mt-3 grid aspect-[16/10] place-items-center overflow-hidden rounded-lg bg-muted">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.name || item.category} loading="lazy" className="size-full object-cover" />
        ) : item.imageHidden ? (
          <div className="px-4 text-center text-xs text-muted-foreground">
            <EyeOff className="mx-auto mb-1 size-5" />
            Photo hidden to protect personal details until ownership is confirmed
          </div>
        ) : (
          <PackageSearch className="size-7 text-muted-foreground" />
        )}
      </div>
      <h3 className="mt-3 truncate text-base font-semibold">{item.name || `Unnamed ${item.category}`}</h3>
      <p className="text-xs font-medium text-secondary">{item.category}</p>
      {item.description ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{item.description}</p> : null}
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0 text-muted-foreground" />
          <dd className="truncate">{item.location}</dd>
        </div>
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 shrink-0 text-muted-foreground" />
          <dd>{formatWhen(item.occurredAt)}</dd>
        </div>
        {item.holdingStatus ? (
          <div className="flex items-center gap-2">
            <Handshake className="size-4 shrink-0 text-muted-foreground" />
            <dd>{item.holdingStatus}</dd>
          </div>
        ) : null}
        {!mine && item.contact ? (
          <div className="flex items-center gap-2 rounded-lg bg-success/10 px-2 py-1.5 font-medium">
            <Phone className="size-4 shrink-0 text-success" />
            <dd className="min-w-0 break-words">
              {item.reporterName ? `${item.reporterName} · ` : ""}
              {item.contact}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function Matches() {
  const queryClient = useQueryClient();
  const fetchMatches = useServerFn(getMyMatches);
  const claim = useServerFn(submitClaim);
  const review = useServerFn(reviewClaim);
  const recover = useServerFn(markRecovered);
  const [claiming, setClaiming] = useState<MatchView | null>(null);
  const [proof, setProof] = useState("");

  const { data, isPending, isError } = useQuery({ queryKey: ["matches", "views"], queryFn: () => fetchMatches() });

  const done = async (message: string) => {
    await queryClient.invalidateQueries();
    toast.success(message);
  };
  const failed = (error: unknown) => toast.error(error instanceof Error ? error.message : "Something went wrong.");

  const claimMutation = useMutation({
    mutationFn: (input: { matchId: string; proof: string }) => claim({ data: input }),
    onSuccess: async () => {
      setClaiming(null);
      setProof("");
      await done("Claim sent. The finder will review your proof.");
    },
    onError: failed,
  });
  const reviewMutation = useMutation({
    mutationFn: (input: { matchId: string; approve: boolean }) => review({ data: input }),
    onSuccess: (_r, input) => done(input.approve ? "Ownership confirmed. Contact details are now shared." : "Claim declined."),
    onError: failed,
  });
  const recoverMutation = useMutation({
    mutationFn: (matchId: string) => recover({ data: { matchId } }),
    onSuccess: () => done("Case closed. Item marked as returned."),
    onError: failed,
  });

  return (
    <>
      <PageHeader
        title="AI Detective matches"
        text="The detective compares photos, descriptions, categories, times and locations to connect lost and found reports."
      />

      {isPending ? (
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <EmptyState icon={ScanSearch} title="Matches could not be loaded" text="Please refresh the page to try again." />
      ) : data.length === 0 ? (
        <EmptyState
          icon={ScanSearch}
          title="No matches yet"
          text="The detective is on the case. New matches appear here as soon as a similar report comes in."
          action={
            <Button asChild>
              <Link to="/report/lost">Report an item</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-5">
          {data.map((m) => (
            <li key={m.id} className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
                <ScoreRing score={m.score} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill value={m.status} />
                    <span className="text-xs text-muted-foreground">Detected {formatWhen(m.createdAt)}</span>
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {m.reasons.map((reason) => (
                      <li key={reason} className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
                        <Sparkles className="size-3 text-secondary" /> {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <ItemPanel label="Lost report" item={m.lost} mine={m.side === "owner"} />
                <ItemPanel label="Found report" item={m.found} mine={m.side === "finder"} />
              </div>

              {m.claimNote && m.status !== "pending" ? (
                <div className="mt-4 rounded-xl bg-muted p-4 text-sm">
                  <p className="flex items-center gap-2 font-semibold">
                    <ShieldQuestion className="size-4 text-secondary" /> Ownership proof
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{m.claimNote}</p>
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                {m.canClaim ? (
                  <Button variant="secondary" onClick={() => setClaiming(m)}>
                    <BadgeCheck /> This is mine
                  </Button>
                ) : null}
                {m.canResolve ? (
                  <>
                    <Button
                      variant="secondary"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ matchId: m.id, approve: true })}
                    >
                      {reviewMutation.isPending ? <Loader2 className="animate-spin" /> : <BadgeCheck />} Confirm owner
                    </Button>
                    <Button
                      variant="outline"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ matchId: m.id, approve: false })}
                    >
                      <ThumbsDown /> Not a match
                    </Button>
                  </>
                ) : null}
                {m.canMarkRecovered ? (
                  <Button disabled={recoverMutation.isPending} onClick={() => recoverMutation.mutate(m.id)}>
                    {recoverMutation.isPending ? <Loader2 className="animate-spin" /> : <Handshake />} Mark as returned
                  </Button>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  {m.status === "pending" && m.side === "finder" && "Waiting for the owner to claim this item."}
                  {m.status === "claimed" && m.side === "owner" && "Waiting for the finder to review your proof."}
                  {m.status === "claimed" && m.side === "finder" && "Check the proof above against the item you have."}
                  {m.status === "confirmed" && "Arrange the handover using the contact details above."}
                  {m.status === "recovered" && "Case closed. This item is back with its owner."}
                  {m.status === "rejected" && "The finder did not confirm this claim."}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={claiming !== null} onOpenChange={(open) => (open ? undefined : setClaiming(null))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Prove this item is yours</DialogTitle>
            <DialogDescription>
              Describe something only the owner would know: a scratch, a sticker, what's inside, the lock-screen picture. The finder checks it before any contact details are shared.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={5}
            value={proof}
            onChange={(e) => setProof(e.target.value)}
            placeholder="e.g. There's a blue sticker of a whale on the lid and a dent on the bottom-left corner."
            aria-label="Ownership proof"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setClaiming(null)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              disabled={proof.trim().length < 10 || claimMutation.isPending}
              onClick={() => (claiming ? claimMutation.mutate({ matchId: claiming.id, proof: proof.trim() }) : undefined)}
            >
              {claimMutation.isPending ? <Loader2 className="animate-spin" /> : null} Send claim
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
