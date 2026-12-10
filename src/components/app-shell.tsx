import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Bell,
  CircleUserRound,
  FileSearch,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  PackageSearch,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { formatWhen } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { accountQuery, useSignOut } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/report/lost", label: "Report Lost", icon: PackageSearch },
  { to: "/report/found", label: "Report Found", icon: PackageCheck },
  { to: "/reports", label: "My Reports", icon: FileSearch },
  { to: "/matches", label: "AI Matches", icon: Sparkles },
  { to: "/profile", label: "Profile", icon: CircleUserRound },
] as const;

export const notificationsKey = (userId: string) => ["notifications", userId] as const;

function Notifications({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: notificationsKey(userId),
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(15);
      if (error) throw error;
      return rows;
    },
    refetchInterval: 60_000,
  });
  const unread = data?.filter((n) => !n.read).length ?? 0;

  const markRead = async () => {
    if (unread === 0) return;
    await supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
    await queryClient.invalidateQueries({ queryKey: notificationsKey(userId) });
  };

  return (
    <Popover onOpenChange={(open) => (open ? undefined : void markRead())}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="relative rounded-full" aria-label="Notifications">
          <Bell />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-secondary text-[10px] font-bold text-secondary-foreground">
              {unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b px-4 py-3 text-sm font-semibold">Notifications</div>
        <div className="max-h-80 overflow-y-auto">
          {data && data.length > 0 ? (
            data.map((n) => (
              <Link
                key={n.id}
                to="/matches"
                className="block border-b px-4 py-3 text-sm transition-colors last:border-0 hover:bg-accent"
              >
                <span className="flex items-center gap-2 font-medium">
                  {!n.read ? <span className="size-2 shrink-0 rounded-full bg-secondary" /> : null}
                  {n.title}
                </span>
                <span className="mt-0.5 block text-muted-foreground">{n.body}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{formatWhen(n.created_at)}</span>
              </Link>
            ))
          ) : (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Nothing yet. The detective will ping you here when a match appears.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function AppShell({ userId, email, children }: { userId: string; email: string; children: ReactNode }) {
  const signOut = useSignOut();
  const { data: account } = useQuery(accountQuery(userId));
  const name = account?.profile?.full_name || email;
  const links = account?.isAdmin
    ? [...nav, { to: "/admin", label: "Admin", icon: ShieldCheck } as const]
    : nav;

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden bg-sidebar text-sidebar-foreground lg:flex lg:flex-col">
        <div className="px-6 py-6">
          <Link to="/">
            <Logo light />
          </Link>
        </div>
        <nav className="flex-1 space-y-1 px-3" aria-label="Main">
          {links.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground shadow-glow" }}
            >
              <item.icon className="size-4.5 text-cyan" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="m-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
          <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">{name}</p>
          <p className="text-xs text-sidebar-foreground/70">{account?.roleLabel ?? "Member"}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-cyan hover:underline"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-8">
            <div className="min-w-0">
              <Link to="/" className="lg:hidden">
                <Logo />
              </Link>
              <p className="hidden truncate text-sm text-muted-foreground lg:block">
                Signed in as <span className="font-medium text-foreground">{name}</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Notifications userId={userId} />
              <Button
                variant="outline"
                size="icon"
                className="rounded-full lg:hidden"
                onClick={() => void signOut()}
                aria-label="Sign out"
              >
                <LogOut />
              </Button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden" aria-label="Main">
            {links.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground"
                activeProps={{ className: "bg-primary text-primary-foreground" }}
              >
                <item.icon className="size-4" />
                {item.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl animate-rise px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
