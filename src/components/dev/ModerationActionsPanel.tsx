import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { staffModerate } from "@/lib/staff.functions";

export function ModerationActionsPanel({ userId }: { userId?: string | undefined }) {
  const moderate = useServerFn(staffModerate);
  const qc = useQueryClient();
  const [action, setAction] = useState<"warn" | "mute" | "kick" | "ban">("warn");
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("0");
  const [groupId, setGroupId] = useState("");
  const history = useQuery({
    queryKey: ["staff-member-history", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("moderation_actions").select("*").eq("target_user_id", userId!).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });
  const mutation = useMutation({
    mutationFn: () => moderate({ data: { target: userId!, action, reason, hours: Number(hours), groupId: action === "kick" ? groupId.trim() : null } }),
    onSuccess: () => { toast.success("Moderation action recorded"); setReason(""); void qc.invalidateQueries({ queryKey: ["staff-member-history", userId] }); },
    onError: (error) => toast.error(error.message),
  });
  if (!userId) return <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Select a ticket to see the opener's moderation history and actions.</div>;
  return <div className="space-y-4"><section><h2 className="flex items-center gap-2 font-semibold"><ShieldAlert className="size-4 text-gold" />Member moderation</h2><div className="mt-3 space-y-3"><Select value={action} onValueChange={(value) => setAction(value as typeof action)}><SelectTrigger aria-label="Moderation action"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="warn">Warn</SelectItem><SelectItem value="mute">Mute</SelectItem><SelectItem value="kick">Kick from group</SelectItem><SelectItem value="ban">Ban</SelectItem></SelectContent></Select>{action === "kick" && <div className="space-y-1"><Label htmlFor="kick-group">Group UUID</Label><Input id="kick-group" value={groupId} onChange={(event) => setGroupId(event.target.value)} /></div>}{(action === "mute" || action === "ban") && <div className="space-y-1"><Label htmlFor="action-hours">Duration in hours (0 = no expiry)</Label><Input id="action-hours" type="number" min={0} max={8760} value={hours} onChange={(event) => setHours(event.target.value)} /></div>}<div className="space-y-1"><Label htmlFor="action-reason">Reason</Label><Textarea id="action-reason" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /></div><Button className="w-full" disabled={reason.trim().length < 2 || mutation.isPending || (action === "kick" && !groupId.trim())} onClick={() => mutation.mutate()}>{mutation.isPending ? <Loader2 className="animate-spin" /> : <ShieldAlert />}Apply {action}</Button></div></section><section><h3 className="text-sm font-semibold">Recent history</h3>{history.isPending ? <p className="mt-2 text-sm">Loading…</p> : history.isError ? <p role="alert" className="text-sm text-destructive">{history.error.message}</p> : !history.data.length ? <p className="mt-2 text-sm text-muted-foreground">No recorded actions.</p> : <ul className="mt-2 space-y-2">{history.data.map((item) => <li key={item.id} className="rounded-lg border p-3 text-xs"><p className="font-medium capitalize">{item.action} · {item.scope}</p><p className="mt-1 text-muted-foreground">{item.reason}</p><p className="mt-1 text-muted-foreground">{new Date(item.created_at).toLocaleString()}{item.revoked_at ? " · revoked" : ""}</p></li>)}</ul>}</section></div>;
}
