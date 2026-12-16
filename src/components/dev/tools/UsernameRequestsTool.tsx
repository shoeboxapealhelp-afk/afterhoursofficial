import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";
import { listUsernameRequests, reviewUsernameRequest } from "@/lib/staff.functions";

export function UsernameRequestsTool() {
  const qc = useQueryClient();
  const list = useServerFn(listUsernameRequests);
  const review = useServerFn(reviewUsernameRequest);
  const query = useQuery({ queryKey: ["username-request-queue"], queryFn: () => list() });
  const mutation = useMutation({
    mutationFn: (input: { id: string; approve: boolean }) => review({ data: input }),
    onSuccess: () => { toast.success("Username request reviewed"); void qc.invalidateQueries({ queryKey: ["username-request-queue"] }); void qc.invalidateQueries({ queryKey: ["profiles"] }); },
    onError: (error) => toast.error(error.message),
  });
  if (query.isPending) return <p className="flex items-center gap-2"><Loader2 className="animate-spin" />Loading username requests…</p>;
  if (query.isError) return <p role="alert" className="text-destructive">{query.error.message}</p>;
  const pending = query.data.filter((request) => request.status === "pending");
  if (!pending.length) return <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">No pending username requests.</p>;
  return <ul className="space-y-3">{pending.map((request) => <li key={request.id} className="rounded-xl border bg-card p-4"><div className="flex items-start gap-3"><UserAvatar path={request.profile?.avatar_path} name={request.profile?.display_name} size="sm" /><div className="min-w-0 flex-1"><p className="font-semibold">{request.profile?.display_name ?? "Unknown member"}</p><p className="text-sm"><span className="text-muted-foreground">@{request.profile?.username ?? "unknown"}</span> → <span className="font-medium text-gold">@{request.requested_username}</span></p><p className="mt-1 text-xs text-muted-foreground">Account created {request.profile ? new Date(request.profile.created_at).toLocaleDateString() : "unknown"} · requested {new Date(request.created_at).toLocaleString()}</p>{request.reason && <p className="mt-2 text-sm">{request.reason}</p>}</div></div><div className="mt-3 flex gap-2"><Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: request.id, approve: true })}><Check />Approve</Button><Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: request.id, approve: false })}><X />Deny</Button></div></li>)}</ul>;
}
