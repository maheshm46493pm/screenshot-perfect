import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  BellRing,
  BrainCircuit,
  Camera,
  Fingerprint,
  LayoutDashboard,
  Mail,
  MapPin,
  PackageCheck,
  PackageSearch,
  Quote,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { DetectiveVisual } from "@/components/detective-visual";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSessionUser } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

const description =
  "Your intelligent campus detective that connects lost belongings with their rightful owners.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "The Lost & Found Detective | Lost Something? Let AI Find It." },
      { name: "description", content: description },
      { property: "og:title", content: "The Lost & Found Detective" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const steps = [
  { icon: Camera, title: "Report it", text: "Describe what you lost or found, add a photo, the place and the time." },
  { icon: ScanEye, title: "AI studies the item", text: "The vision agent reads the photo and description to build a profile of the item." },
  { icon: BrainCircuit, title: "Detective matches", text: "The matching agent compares it with every open report and scores the likeness." },
  { icon: Fingerprint, title: "Verify and recover", text: "The owner proves it's theirs, the finder confirms, and contact details are shared." },
];

const features = [
  { icon: ScanEye, title: "Image intelligence", text: "Recognises item type, colour, brand and distinguishing marks from a single photo." },
  { icon: Sparkles, title: "Automated matching", text: "Every new report is checked against open cases the moment it is filed." },
  { icon: ShieldCheck, title: "Privacy first", text: "Photos showing IDs or personal details stay hidden until ownership is confirmed." },
  { icon: Fingerprint, title: "Ownership verification", text: "Owners describe a detail only they would know before anything is handed over." },
  { icon: BellRing, title: "Instant notifications", text: "Both sides are alerted when a match appears or a claim needs attention." },
  { icon: LayoutDashboard, title: "Personal case board", text: "Track your reports, matches and recoveries from one dashboard." },
];

// Illustrative quotes, to be replaced with real feedback.
const testimonials = [
  { quote: "I left my laptop in the library on Monday. By Tuesday morning the detective had matched it with a found report.", name: "Ananya R.", role: "Computer Science student" },
  { quote: "Handing things in used to mean a notice board and luck. Now the owner usually turns up within a day.", name: "Dr. Imran K.", role: "Faculty, Mechanical Engineering" },
  { quote: "The proof step means we never give an ID card to the wrong person.", name: "Lakshmi P.", role: "Campus administration" },
];

function Stats() {
  const { data, isPending } = useQuery({
    queryKey: ["platform-stats"],
    queryFn: async () => {
      const { data: raw, error } = await supabase.rpc("platform_stats");
      if (error) throw error;
      const stats = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
      const num = (key: string) => {
        const value = stats[key];
        return typeof value === "number" ? value : 0;
      };
      return [
        { label: "Items Reported", value: num("items_reported"), icon: PackageSearch },
        { label: "Successful Matches", value: num("successful_matches"), icon: Sparkles },
        { label: "Items Recovered", value: num("items_recovered"), icon: PackageCheck },
        { label: "Active Users", value: num("active_users"), icon: Users },
      ];
    },
  });
  const placeholders = ["Items Reported", "Successful Matches", "Items Recovered", "Active Users"];

  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {data
        ? data.map((s) => (
            <div key={s.label} className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5 p-6 backdrop-blur-sm">
              <s.icon className="size-5 text-cyan" />
              <dd className="mt-3 font-display text-4xl font-semibold">{s.value.toLocaleString()}</dd>
              <dt className="mt-1 text-sm text-primary-foreground/70">{s.label}</dt>
            </div>
          ))
        : placeholders.map((label) => (
            <div key={label} className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5 p-6">
              {isPending ? <Skeleton className="h-10 w-16 bg-primary-foreground/15" /> : <dd className="font-display text-4xl font-semibold">–</dd>}
              <dt className="mt-3 text-sm text-primary-foreground/70">{label}</dt>
            </div>
          ))}
    </dl>
  );
}

function Index() {
  const { data: user } = useSessionUser();

  return (
    <div className="bg-background">
      <section className="relative overflow-hidden bg-detective text-primary-foreground">
        <div className="bg-grid absolute inset-0 opacity-70" aria-hidden="true" />
        <header className="relative mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-5 sm:px-8">
          <Link to="/" className="min-w-0">
            <Logo light />
          </Link>
          <nav className="flex shrink-0 items-center gap-2" aria-label="Main">
            <a href="#how" className="hidden rounded-full px-3 py-2 text-sm font-medium text-primary-foreground/80 hover:text-primary-foreground md:inline">
              How it works
            </a>
            <a href="#features" className="hidden rounded-full px-3 py-2 text-sm font-medium text-primary-foreground/80 hover:text-primary-foreground md:inline">
              Features
            </a>
            <Button asChild className="rounded-full bg-primary-foreground text-primary hover:bg-primary-foreground/90">
              {user ? <Link to="/dashboard">Dashboard</Link> : <Link to="/auth">Sign in</Link>}
            </Button>
          </nav>
        </header>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-10 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:pb-28 lg:pt-16">
          <div className="animate-rise">
            <p className="inline-flex items-center gap-2 rounded-full border border-cyan/40 bg-cyan/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-cyan">
              <Sparkles className="size-3.5" /> AI-powered campus lost &amp; found
            </p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
              Lost Something? <span className="text-signal">Let AI Find It.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-primary-foreground/80">{description}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 rounded-full bg-signal px-7 text-base text-primary shadow-glow hover:opacity-90">
                <Link to="/report/lost">
                  <PackageSearch /> Report Lost Item
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-primary-foreground/30 bg-primary-foreground/5 px-7 text-base text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground">
                <Link to="/report/found">
                  <PackageCheck /> Report Found Item
                </Link>
              </Button>
            </div>
          </div>
          <DetectiveVisual />
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-secondary">How it works</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-semibold sm:text-4xl">From missing to matched in four steps</h2>
        <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="relative rounded-2xl border bg-card p-6 shadow-card transition-transform hover:-translate-y-1">
              <span className="absolute right-5 top-4 font-display text-4xl font-semibold text-muted">0{index + 1}</span>
              <span className="grid size-11 place-items-center rounded-xl bg-primary text-cyan">
                <step.icon className="size-5" />
              </span>
              <h3 className="mt-5 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="features" className="scroll-mt-8 border-y bg-card">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-secondary">Platform features</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-semibold sm:text-4xl">A detective that never clocks off</h2>
          <ul className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <li key={feature.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
                <span className="grid size-11 place-items-center rounded-xl bg-accent text-secondary">
                  <feature.icon className="size-5" />
                </span>
                <div>
                  <h3 className="text-base font-semibold">{feature.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{feature.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="relative overflow-hidden bg-detective text-primary-foreground">
        <div className="bg-grid absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-8">
          <h2 className="text-2xl font-semibold sm:text-3xl">The case file so far</h2>
          <p className="mt-1 text-sm text-primary-foreground/70">Live numbers from this campus.</p>
          <div className="mt-8">
            <Stats />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-secondary">Testimonials</p>
        <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Cases closed</h2>
        <ul className="mt-10 grid gap-5 lg:grid-cols-3">
          {testimonials.map((t) => (
            <li key={t.name} className="flex flex-col rounded-2xl border bg-card p-6 shadow-card">
              <Quote className="size-6 text-cyan" />
              <p className="mt-4 flex-1 text-base">{t.quote}</p>
              <p className="mt-5 text-sm font-semibold">{t.name}</p>
              <p className="text-sm text-muted-foreground">{t.role}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="bg-navy-deep text-primary-foreground">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <Logo light />
            <p className="mt-4 max-w-sm text-sm text-primary-foreground/70">{description}</p>
          </div>
          <nav aria-label="Footer">
            <h2 className="text-sm font-semibold text-cyan">Navigate</h2>
            <ul className="mt-3 space-y-2 text-sm text-primary-foreground/80">
              <li><Link to="/report/lost" className="hover:text-primary-foreground">Report Lost Item</Link></li>
              <li><Link to="/report/found" className="hover:text-primary-foreground">Report Found Item</Link></li>
              <li><Link to="/matches" className="hover:text-primary-foreground">AI Matches</Link></li>
              <li><Link to="/auth" className="hover:text-primary-foreground">Sign in</Link></li>
            </ul>
          </nav>
          <div>
            <h2 className="text-sm font-semibold text-cyan">Contact</h2>
            <ul className="mt-3 space-y-2 text-sm text-primary-foreground/80">
              <li className="flex items-center gap-2"><Mail className="size-4 shrink-0" /> lostfound@your-campus.edu</li>
              <li className="flex items-center gap-2"><MapPin className="size-4 shrink-0" /> Lost &amp; Found Office, your campus</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-primary-foreground/10 px-4 py-5 text-center text-xs text-primary-foreground/60">
          © {new Date().getFullYear()} The Lost &amp; Found Detective
        </div>
      </footer>
    </div>
  );
}
