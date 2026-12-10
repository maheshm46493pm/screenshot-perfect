import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const sessionUserQuery = queryOptions({
  queryKey: ["auth", "user"],
  queryFn: async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.user ?? null;
  },
});

export function useSessionUser() {
  return useQuery(sessionUserQuery);
}

export const accountQuery = (userId: string) =>
  queryOptions({
    queryKey: ["account", userId],
    queryFn: async () => {
      const [profile, roles] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId),
      ]);
      if (profile.error) throw profile.error;
      if (roles.error) throw roles.error;
      const list = roles.data.map((r) => r.role);
      return {
        profile: profile.data,
        roles: list,
        isAdmin: list.includes("admin"),
        roleLabel: list.includes("admin") ? "Admin" : list.includes("faculty") ? "Faculty" : "Student",
      };
    },
  });

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };
}
