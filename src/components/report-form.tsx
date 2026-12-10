import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ImagePlus, Loader2, ScanEye, Send, ShieldAlert, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORIES, HOLDING_STATUSES, IMAGE_BUCKET } from "@/lib/constants";
import { analyzeReport, matchReport } from "@/lib/detective.functions";
import { cn } from "@/lib/utils";

type Kind = "lost" | "found";
type Step = "idle" | "saving" | "analyzing" | "matching";

const copy = {
  lost: {
    name: "Item name",
    image: "Upload item image",
    when: "Lost date and time",
    where: "Last seen location",
    features: "Additional identifying features",
    featuresHint: "Kept private. Used by the detective to verify the item is yours.",
    submit: "Submit lost report",
  },
  found: {
    name: "Item name (optional if unknown)",
    image: "Upload found item image",
    when: "Found date and time",
    where: "Found location",
    features: "Additional details",
    featuresHint: "Kept private. Don't type ID numbers or phone numbers you see on the item.",
    submit: "Submit found report",
  },
} as const;

const schema = (kind: Kind) =>
  z.object({
    name:
      kind === "lost"
        ? z.string().trim().min(2, "Give the item a name").max(120)
        : z.string().trim().max(120),
    category: z.enum(CATEGORIES, { error: "Choose a category" }),
    description: z.string().trim().min(10, "Describe the item in at least 10 characters").max(1500),
    occurredAt: z
      .string()
      .min(1, "Choose a date and time")
      .refine((v) => !Number.isNaN(Date.parse(v)) && Date.parse(v) <= Date.now(), "This can't be in the future"),
    location: z.string().trim().min(2, "Add a location").max(200),
    features: z.string().trim().max(1000),
    contact: z.string().trim().min(5, "Add a way to reach you").max(200),
    holdingStatus: kind === "found" ? z.enum(HOLDING_STATUSES, { error: "Choose where the item is now" }) : z.string(),
  });

async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not read image"))), "image/jpeg", 0.85),
  );
}

const steps: { id: Step; label: string; icon: typeof Send }[] = [
  { id: "saving", label: "Filing your report", icon: Send },
  { id: "analyzing", label: "Vision agent is studying the item", icon: ScanEye },
  { id: "matching", label: "Matching agent is comparing reports", icon: Sparkles },
];

export function ReportForm({ kind, userId }: { kind: Kind; userId: string }) {
  const text = copy[kind];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const analyze = useServerFn(analyzeReport);
  const match = useServerFn(matchReport);
  const fileInput = useRef<HTMLInputElement>(null);

  const [values, setValues] = useState({
    name: "",
    category: "",
    description: "",
    occurredAt: "",
    location: "",
    features: "",
    contact: "",
    holdingStatus: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [step, setStep] = useState<Step>("idle");

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const set = (key: keyof typeof values) => (value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const pickFile = (candidate: File | undefined) => {
    if (!candidate) return;
    if (!candidate.type.startsWith("image/")) {
      toast.error("Please choose an image file.");
      return;
    }
    if (candidate.size > 15 * 1024 * 1024) {
      toast.error("That image is too large. Choose one under 15 MB.");
      return;
    }
    setFile(candidate);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    pickFile(event.dataTransfer.files[0]);
  };

  const submit = useMutation({
    mutationFn: async (input: z.infer<ReturnType<typeof schema>>) => {
      setStep("saving");
      let imagePath: string | null = null;
      if (file) {
        const blob = await shrinkImage(file);
        imagePath = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage
          .from(IMAGE_BUCKET)
          .upload(imagePath, blob, { contentType: "image/jpeg" });
        if (error) throw new Error("The photo could not be uploaded. Try again.");
      }
      const { data: item, error } = await supabase
        .from("items")
        .insert({
          user_id: userId,
          kind,
          name: input.name,
          category: input.category,
          description: input.description,
          features: input.features,
          location: input.location,
          occurred_at: new Date(input.occurredAt).toISOString(),
          contact_info: input.contact,
          holding_status: kind === "found" ? input.holdingStatus : null,
          image_path: imagePath,
        })
        .select("id")
        .single();
      if (error) throw new Error("Your report could not be saved. Try again.");

      setStep("analyzing");
      const analysis = await analyze({ data: { itemId: item.id } });
      if (!analysis.ok) return { saved: true, matches: 0, warning: analysis.error };

      setStep("matching");
      const result = await match({ data: { itemId: item.id } });
      if (!result.ok) return { saved: true, matches: 0, warning: result.error };
      return { saved: true, matches: result.matches, warning: null };
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      if (result.warning) {
        toast.warning("Report saved", { description: result.warning });
        await navigate({ to: "/reports" });
      } else if (result.matches > 0) {
        toast.success(
          `The detective found ${result.matches} potential match${result.matches === 1 ? "" : "es"}!`,
        );
        await navigate({ to: "/matches" });
      } else {
        toast.success("Report saved", {
          description: "No match yet. The detective checks again whenever a new report comes in.",
        });
        await navigate({ to: "/reports" });
      }
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
    },
    onSettled: () => setStep("idle"),
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = schema(kind).safeParse(values);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        next[key] ??= issue.message;
      }
      setErrors(next);
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setErrors({});
    submit.mutate(parsed.data);
  };

  const busy = submit.isPending;
  const activeIndex = steps.findIndex((s) => s.id === step);

  const field = (key: string) => (errors[key] ? <p className="text-xs font-medium text-destructive">{errors[key]}</p> : null);

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-5 rounded-2xl border bg-card p-5 shadow-card sm:p-7">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="name">{text.name}</Label>
            <Input id="name" value={values.name} onChange={(e) => set("name")(e.target.value)} placeholder="e.g. Black Dell laptop" />
            {field("name")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="category">Item category</Label>
            <Select value={values.category} onValueChange={set("category")}>
              <SelectTrigger id="category">
                <SelectValue placeholder="Choose a category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {field("category")}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            rows={4}
            value={values.description}
            onChange={(e) => set("description")(e.target.value)}
            placeholder="Colour, brand, size, what was inside…"
          />
          {field("description")}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="occurredAt">{text.when}</Label>
            <Input
              id="occurredAt"
              type="datetime-local"
              value={values.occurredAt}
              onChange={(e) => set("occurredAt")(e.target.value)}
            />
            {field("occurredAt")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="location">{text.where}</Label>
            <Input id="location" value={values.location} onChange={(e) => set("location")(e.target.value)} placeholder="e.g. Library, 2nd floor" />
            {field("location")}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="features">{text.features}</Label>
          <Textarea id="features" rows={3} value={values.features} onChange={(e) => set("features")(e.target.value)} />
          <p className="text-xs text-muted-foreground">{text.featuresHint}</p>
          {field("features")}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="contact">Contact information</Label>
            <Input id="contact" value={values.contact} onChange={(e) => set("contact")(e.target.value)} placeholder="Phone or email" />
            <p className="text-xs text-muted-foreground">Shared only after ownership is confirmed.</p>
            {field("contact")}
          </div>
          {kind === "found" ? (
            <div className="space-y-2">
              <Label htmlFor="holding">Current item status</Label>
              <Select value={values.holdingStatus} onValueChange={set("holdingStatus")}>
                <SelectTrigger id="holding">
                  <SelectValue placeholder="Where is the item now?" />
                </SelectTrigger>
                <SelectContent>
                  {HOLDING_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {field("holdingStatus")}
            </div>
          ) : null}
        </div>
      </div>

      <div className="space-y-5">
        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <Label>{text.image}</Label>
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " " ? fileInput.current?.click() : undefined)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              "relative mt-3 grid aspect-[4/3] cursor-pointer place-items-center overflow-hidden rounded-xl border-2 border-dashed text-center transition-colors",
              dragging ? "border-secondary bg-accent" : "border-border bg-muted/50 hover:border-secondary/60",
            )}
          >
            {preview ? (
              <>
                <img src={preview} alt="Selected item" className="absolute inset-0 size-full object-cover" />
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                  }}
                  className="absolute right-2 top-2 grid size-8 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground"
                >
                  <X className="size-4" />
                </button>
              </>
            ) : (
              <div className="px-4">
                <ImagePlus className="mx-auto size-8 text-secondary" />
                <p className="mt-2 text-sm font-medium">Drag and drop a photo here</p>
                <p className="text-xs text-muted-foreground">or click to browse</p>
              </div>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label={text.image}
            onChange={(e) => {
              pickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {kind === "found" ? (
            <p className="mt-3 flex gap-2 text-xs text-muted-foreground">
              <ShieldAlert className="size-4 shrink-0 text-warning" />
              Photos of ID cards or anything showing personal details stay hidden from others until ownership is confirmed.
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl bg-detective p-5 text-primary-foreground shadow-glow">
          <h2 className="text-base font-semibold">What happens next</h2>
          <ol className="mt-4 space-y-3">
            {steps.map((s, index) => {
              const done = busy && activeIndex > index;
              const active = busy && activeIndex === index;
              return (
                <li key={s.id} className={cn("flex items-center gap-3 text-sm", !busy || active || done ? "opacity-100" : "opacity-50")}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-foreground/10 text-cyan">
                    {active ? <Loader2 className="size-4 animate-spin" /> : done ? <CheckCircle2 className="size-4" /> : <s.icon className="size-4" />}
                  </span>
                  {s.label}
                </li>
              );
            })}
          </ol>
          <Button type="submit" disabled={busy} className="mt-5 w-full bg-signal text-primary hover:opacity-90" size="lg">
            {busy ? (
              <>
                <Loader2 className="animate-spin" /> Investigating…
              </>
            ) : (
              text.submit
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
