import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { accountQuery } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My Profile | The Lost & Found Detective" },
      { name: "description", content: "Your name, campus and department." },
    ],
  }),
  component: Profile,
});

function Profile() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: account, isPending } = useQuery(accountQuery(user.id));
  const [form, setForm] = useState({ full_name: "", campus: "", department: "" });

  useEffect(() => {
    if (account?.profile) {
      setForm({
        full_name: account.profile.full_name,
        campus: account.profile.campus,
        department: account.profile.department,
      });
    }
  }, [account?.profile]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .upsert({ id: user.id, ...form, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: accountQuery(user.id).queryKey });
      toast.success("Profile saved.");
    },
    onError: () => toast.error("Your profile could not be saved."),
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (form.full_name.trim().length < 2) {
      toast.error("Please enter your full name.");
      return;
    }
    save.mutate();
  };

  return (
    <>
      <PageHeader title="My profile" text="These details help campus staff reach the right person." />
      {isPending ? (
        <Skeleton className="h-80 max-w-xl rounded-2xl" />
      ) : (
        <form onSubmit={onSubmit} className="max-w-xl space-y-5 rounded-2xl border bg-card p-6 shadow-card">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={user.email ?? ""} disabled />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Input value={account?.roleLabel ?? ""} disabled />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="full_name">Full name</Label>
            <Input id="full_name" maxLength={120} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campus">Campus / Institution</Label>
            <Input id="campus" maxLength={120} value={form.campus} onChange={(e) => setForm({ ...form, campus: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="department">Department</Label>
            <Input id="department" maxLength={120} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          </div>
          <Button type="submit" variant="secondary" disabled={save.isPending}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Save changes
          </Button>
        </form>
      )}
    </>
  );
}
