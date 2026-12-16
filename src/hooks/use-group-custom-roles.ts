import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type GroupCustomRole = { id: string; name: string; color: string };

export function useGroupCustomRoles(groupId: string, enabled = true) {
  return useQuery({
    queryKey: ["group-custom-roles", groupId],
    enabled: !!groupId && enabled,
    refetchInterval: 30_000,
    queryFn: async () => {
      const [{ data: roles, error: roleError }, { data: assignments, error: assignmentError }] = await Promise.all([
        supabase.from("group_custom_roles").select("id,name,color").eq("group_id", groupId),
        supabase.from("group_member_custom_roles").select("user_id,role_id").eq("group_id", groupId),
      ]);
      if (roleError) throw roleError;
      if (assignmentError) throw assignmentError;
      const roleMap = new Map((roles ?? []).map((role) => [role.id, role]));
      const byUser: Record<string, GroupCustomRole> = {};
      for (const assignment of assignments ?? []) {
        const role = roleMap.get(assignment.role_id);
        if (role) byUser[assignment.user_id] = role;
      }
      return { roles: (roles ?? []) as GroupCustomRole[], byUser };
    },
  });
}

export function roleColorClass(color: string) {
  return ({ gold: "border-gold/40 bg-gold-soft text-gold", pink: "border-primary/40 bg-primary/10 text-primary", lavender: "border-primary/40 bg-primary/10 text-primary", cyan: "border-primary/40 bg-primary/10 text-primary", coral: "border-destructive/40 bg-destructive/10 text-destructive", green: "border-primary/40 bg-primary/10 text-primary" } as Record<string, string>)[color] ?? "border-border bg-muted text-muted-foreground";
}
