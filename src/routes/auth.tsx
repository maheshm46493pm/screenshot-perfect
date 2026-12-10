import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DetectiveVisual } from "@/components/detective-visual";
import { Logo } from "@/components/logo";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSessionUser } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in | The Lost & Found Detective" },
      { name: "description", content: "Sign in or create an account to report lost and found items on campus." },
      { property: "og:title", content: "Sign in | The Lost & Found Detective" },
      { property: "og:description", content: "Sign in or create an account to report lost and found items on campus." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(8, "Use at least 8 characters").max(72),
  campus: z.string().trim().min(2, "Enter your campus or institution").max(120),
  department: z.string().trim().min(2, "Enter your department").max(120),
  role: z.enum(["student", "faculty"], { error: "Choose a role" }),
});

function AuthPage() {
  const navigate = useNavigate();
  const { data: sessionUser } = useSessionUser();
  const [mode, setMode] = useState<"tabs" | "forgot" | "sent">("tabs");
  const [busy, setBusy] = useState(false);
  const [signIn, setSignIn] = useState({ email: "", password: "" });
  const [signUp, setSignUp] = useState({ fullName: "", email: "", password: "", campus: "", department: "", role: "" });
  const [resetEmail, setResetEmail] = useState("");
  const [sentMessage, setSentMessage] = useState("");

  useEffect(() => {
    if (sessionUser) void navigate({ to: "/dashboard", replace: true });
  }, [sessionUser, navigate]);

  const onSignIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: signIn.email.trim(), password: signIn.password });
    setBusy(false);
    if (error) {
      toast.error(
        error.message.toLowerCase().includes("confirm")
          ? "Please confirm your email first. Check your inbox for the link."
          : "Wrong email or password.",
      );
      return;
    }
    toast.success("Welcome back!");
    await navigate({ to: "/dashboard" });
  };

  const onSignUp = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = signUpSchema.safeParse(signUp);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the form.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          full_name: parsed.data.fullName,
          campus: parsed.data.campus,
          department: parsed.data.department,
          role: parsed.data.role,
        },
      },
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (data.session) {
      await navigate({ to: "/dashboard" });
      return;
    }
    setSentMessage(`We sent a confirmation link to ${parsed.data.email}. Open it to activate your account, then sign in.`);
    setMode("sent");
  };

  const onForgot = async (event: FormEvent) => {
    event.preventDefault();
    if (!z.string().email().safeParse(resetEmail.trim()).success) {
      toast.error("Enter a valid email.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSentMessage(`If an account exists for ${resetEmail.trim()}, a password reset link is on its way.`);
    setMode("sent");
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-detective p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="bg-grid absolute inset-0 opacity-60" aria-hidden="true" />
        <Link to="/" className="relative">
          <Logo light />
        </Link>
        <div className="relative">
          <DetectiveVisual />
        </div>
        <p className="relative max-w-md text-lg font-medium text-primary-foreground/85">
          Every lost item is a case. Sign in and let the detective get to work.
        </p>
      </div>

      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-8 inline-block lg:hidden">
            <Logo />
          </Link>

          {mode === "sent" ? (
            <div className="rounded-2xl border bg-card p-8 text-center shadow-card">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent text-secondary">
                <MailCheck className="size-6" />
              </span>
              <h1 className="mt-4 text-2xl font-semibold">Check your email</h1>
              <p className="mt-2 text-sm text-muted-foreground">{sentMessage}</p>
              <Button className="mt-6" variant="outline" onClick={() => setMode("tabs")}>
                Back to sign in
              </Button>
            </div>
          ) : mode === "forgot" ? (
            <form onSubmit={onForgot} className="space-y-5 rounded-2xl border bg-card p-8 shadow-card">
              <div>
                <h1 className="text-2xl font-semibold">Forgot password</h1>
                <p className="mt-1 text-sm text-muted-foreground">We'll email you a link to choose a new one.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reset-email">Email</Label>
                <Input id="reset-email" type="email" autoComplete="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} required />
              </div>
              <Button type="submit" variant="secondary" className="w-full" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : null} Send reset link
              </Button>
              <button type="button" onClick={() => setMode("tabs")} className="w-full cursor-pointer text-sm font-medium text-secondary hover:underline">
                Back to sign in
              </button>
            </form>
          ) : (
            <div className="rounded-2xl border bg-card p-6 shadow-card sm:p-8">
              <h1 className="text-2xl font-semibold">Open your case file</h1>
              <p className="mt-1 text-sm text-muted-foreground">Sign in to report items and see your matches.</p>
              <Tabs defaultValue="signin" className="mt-6">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="signin">Log in</TabsTrigger>
                  <TabsTrigger value="signup">Sign up</TabsTrigger>
                </TabsList>

                <TabsContent value="signin">
                  <form onSubmit={onSignIn} className="mt-4 space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="si-email">Email</Label>
                      <Input id="si-email" type="email" autoComplete="email" required value={signIn.email} onChange={(e) => setSignIn({ ...signIn, email: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="si-password">Password</Label>
                      <Input id="si-password" type="password" autoComplete="current-password" required value={signIn.password} onChange={(e) => setSignIn({ ...signIn, password: e.target.value })} />
                    </div>
                    <Button type="submit" variant="secondary" className="w-full" disabled={busy}>
                      {busy ? <Loader2 className="animate-spin" /> : null} Log in
                    </Button>
                    <button type="button" onClick={() => setMode("forgot")} className="w-full cursor-pointer text-sm font-medium text-secondary hover:underline">
                      Forgot password?
                    </button>
                  </form>
                </TabsContent>

                <TabsContent value="signup">
                  <form onSubmit={onSignUp} noValidate className="mt-4 space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="su-name">Full name</Label>
                      <Input id="su-name" autoComplete="name" value={signUp.fullName} onChange={(e) => setSignUp({ ...signUp, fullName: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="su-email">Email</Label>
                      <Input id="su-email" type="email" autoComplete="email" value={signUp.email} onChange={(e) => setSignUp({ ...signUp, email: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="su-password">Password</Label>
                      <Input id="su-password" type="password" autoComplete="new-password" value={signUp.password} onChange={(e) => setSignUp({ ...signUp, password: e.target.value })} />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="su-campus">Campus / Institution</Label>
                        <Input id="su-campus" value={signUp.campus} onChange={(e) => setSignUp({ ...signUp, campus: e.target.value })} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="su-department">Department</Label>
                        <Input id="su-department" value={signUp.department} onChange={(e) => setSignUp({ ...signUp, department: e.target.value })} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="su-role">Role</Label>
                      <Select value={signUp.role} onValueChange={(role) => setSignUp({ ...signUp, role })}>
                        <SelectTrigger id="su-role">
                          <SelectValue placeholder="Choose your role" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="student">Student</SelectItem>
                          <SelectItem value="faculty">Faculty</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">Admin access is granted by the campus team, not chosen here.</p>
                    </div>
                    <Button type="submit" variant="secondary" className="w-full" disabled={busy}>
                      {busy ? <Loader2 className="animate-spin" /> : null} Create account
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
