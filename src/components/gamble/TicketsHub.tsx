import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Check, ImagePlus, Loader2, Send, ShieldCheck, Ticket, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatChips } from "@/lib/gamble/chips";
import { KIND_LABEL, validateTicketImage, type TicketKind } from "@/lib/gamble/rules";
import { arcadeTicketDetail, claimArcadeTicket, listArcadeTickets, postArcadeMessage, resolveArcadeTicket, devArcadeTickets, devArcadeDetail, devArcadeReply, devArcadeResolve, devArcadeUpload, devClaimArcadeTicket } from "@/lib/gamble/arcade.functions";
import { UserAvatar } from "@/components/UserAvatar";

type Profile = { id: string; username: string; display_name: string; avatar_path: string | null; created_at: string } | null;

function ProfileCard({ label, profile }: { label: string; profile: Profile }) {
  return <div className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/50 p-2"><UserAvatar path={profile?.avatar_path} name={profile?.display_name} size="xs" className="size-8" /><div className="min-w-0"><p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p><p className="truncate text-xs font-semibold">{profile?.display_name ?? "Unknown member"}</p><p className="truncate text-[11px] text-muted-foreground">{profile ? `@${profile.username}` : "No profile"}</p></div></div>;
}

export function TicketsHub({ token, id, onSelect, onOpener }: { token?: string | undefined; id?: string | undefined; onSelect: (id: string | undefined) => void; onOpener?: ((id: string | undefined) => void) | undefined }) {
  const qc = useQueryClient();
  const { session } = useAuth();
  const list = useServerFn(listArcadeTickets);
  const devList = useServerFn(devArcadeTickets);
  const detail = useServerFn(arcadeTicketDetail);
  const devDetail = useServerFn(devArcadeDetail);
  const post = useServerFn(postArcadeMessage);
  const devPost = useServerFn(devArcadeReply);
  const resolve = useServerFn(resolveArcadeTicket);
  const devResolve = useServerFn(devArcadeResolve);
  const upload = useServerFn(devArcadeUpload);
  const claim = useServerFn(claimArcadeTicket);
  const devClaim = useServerFn(devClaimArcadeTicket);
  const scope = token ? "developer" : session?.user.id;
  const rows = useQuery({ queryKey: ["arcade", "tickets", scope], queryFn: () => token ? devList({ data: { token } }) : list(), refetchInterval: token ? 10000 : false });
  const room = useQuery({ queryKey: ["arcade", "ticket", scope, id], enabled: !!id, queryFn: () => token ? devDetail({ data: { token, id: id! } }) : detail({ data: { id: id! } }), refetchInterval: token ? 10000 : 8 * 60 * 1000 });
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("open");

  useEffect(() => { setBody(""); setFiles([]); setNote(""); }, [id]);
  useEffect(() => { onOpener?.(room.data?.ticket.user_id); }, [room.data?.ticket.user_id, onOpener]);
  useEffect(() => {
    if (token) return;
    const channel = supabase.channel(`arcade-tickets-${crypto.randomUUID()}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "arcade_tickets" }, () => void qc.invalidateQueries({ queryKey: ["arcade", "tickets"] })).on("postgres_changes", { event: "UPDATE", schema: "public", table: "arcade_tickets" }, () => void qc.invalidateQueries({ queryKey: ["arcade"] }));
    if (id) channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "arcade_ticket_messages", filter: `ticket_id=eq.${id}` }, () => void qc.invalidateQueries({ queryKey: ["arcade", "ticket", scope, id] }));
    channel.subscribe((status) => { if (status === "SUBSCRIBED") void qc.invalidateQueries({ queryKey: ["arcade", "tickets"] }); });
    return () => { void supabase.removeChannel(channel); };
  }, [id, token, scope, qc]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["arcade"] });
  const claimMutation = useMutation({
    mutationFn: () => token ? devClaim({ data: { token, id: id! } }) : claim({ data: { id: id! } }),
    onSuccess: () => { toast.success("Ticket claimed"); void refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const send = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error("Select a ticket");
      const paths: string[] = [];
      for (const file of files) {
        validateTicketImage(file);
        const extension = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } as const)[file.type as "image/png" | "image/jpeg" | "image/webp" | "image/gif"];
        if (token) {
          const signed = await upload({ data: { token, id, extension } });
          const { error } = await supabase.storage.from("ticket-images").uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type });
          if (error) throw new Error(error.message);
          paths.push(signed.path);
        } else {
          if (!session) throw new Error("Sign in first");
          const path = `${id}/${session.user.id}/${crypto.randomUUID()}.${extension}`;
          const { error } = await supabase.storage.from("ticket-images").upload(path, file, { contentType: file.type });
          if (error) throw new Error(error.message);
          paths.push(path);
        }
      }
      return token ? devPost({ data: { token, id, body, paths } }) : post({ data: { id, body, paths } });
    },
    onSuccess: () => { setBody(""); setFiles([]); void refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const decision = useMutation({
    mutationFn: (complete: boolean) => token ? devResolve({ data: { token, id: id!, complete, note } }) : resolve({ data: { id: id!, complete, note } }),
    onSuccess: () => { toast.success("Ticket decision recorded"); void refresh(); void qc.invalidateQueries({ queryKey: ["user-badges"] }); },
    onError: (error) => toast.error(error.message),
  });

  if (rows.isError) return <p role="alert" className="text-destructive">{rows.error.message}<Button variant="outline" onClick={() => void rows.refetch()}>Try again</Button></p>;
  if (!id) {
    const filtered = (rows.data?.tickets ?? []).filter((ticket) => {
      if (filter === "open" && ticket.status !== "open") return false;
      if (filter === "unclaimed" && (ticket.status !== "open" || ticket.claimed_by_user_id)) return false;
      if (filter === "mine" && ticket.claimed_by_user_id !== session?.user.id) return false;
      return `${ticket.subject} ${ticket.opener?.username ?? ""} ${ticket.opener?.display_name ?? ""}`.toLowerCase().includes(search.toLowerCase());
    });
    return <div className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{rows.data?.isStaff ? "Ticket queue" : "Your tickets"}</h2><Button variant="outline" size="sm" onClick={() => void refresh()}>Refresh</Button></div>
      {rows.data?.isStaff && <div className="grid gap-2 sm:grid-cols-2"><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tickets or members" aria-label="Search ticket queue" /><Select value={filter} onValueChange={setFilter}><SelectTrigger aria-label="Filter tickets"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="unclaimed">Unclaimed</SelectItem><SelectItem value="mine">Claimed by me</SelectItem><SelectItem value="all">All</SelectItem></SelectContent></Select></div>}
      {rows.isPending ? <p>Loading tickets…</p> : !filtered.length ? <div className="rounded-xl border border-dashed p-8 text-center"><Ticket className="mx-auto mb-2 text-muted-foreground" /><p>No tickets in this view.</p></div> : <ul className="space-y-2">{filtered.map((ticket) => <li key={ticket.id}><button onClick={() => onSelect(ticket.id)} className="w-full rounded-xl border bg-card p-3 text-left transition hover:bg-accent"><span className="flex items-start gap-3"><UserAvatar path={ticket.opener?.avatar_path} name={ticket.opener?.display_name} size="xs" className="size-9" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{ticket.subject}</span><span className="block truncate text-xs text-muted-foreground">{ticket.opener?.display_name} · @{ticket.opener?.username ?? "unknown"}</span><span className="mt-1 block text-[11px] text-muted-foreground">{KIND_LABEL[ticket.kind as TicketKind]} · {formatChips(ticket.amount)} coins · {new Date(ticket.created_at).toLocaleDateString()}</span></span><span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs">{ticket.status}</span></span>{ticket.claimer && <span className="mt-2 flex items-center gap-1 text-[11px] text-gold"><UserCheck className="size-3" />Claimed by {ticket.claimer.display_name}</span>}</button></li>)}</ul>}
      <p className="text-xs text-muted-foreground">Showing the latest 200 tickets.</p>
    </div>;
  }
  if (room.isError) return <div><Button variant="outline" onClick={() => onSelect(undefined)}>Back to tickets</Button><p role="alert">{room.error.message}</p></div>;
  if (!room.data) return <p className="flex items-center gap-2"><Loader2 className="animate-spin" />Loading ticket…</p>;
  const { ticket, messages } = room.data;
  const isStaff = !!rows.data?.isStaff;
  const claimedByMe = ticket.claimed_by_user_id === session?.user.id;
  const canStaffAct = isStaff && claimedByMe;
  return <div className="space-y-4">
    <Button size="sm" variant="ghost" onClick={() => onSelect(undefined)}><ArrowLeft />Back to tickets</Button>
    <header className="rounded-xl border bg-card p-4">
      <p className="text-xs uppercase tracking-widest text-gold">{KIND_LABEL[ticket.kind as TicketKind]} · {ticket.status}</p>
      <h2 className="mt-1 text-xl font-semibold">{ticket.subject}</h2>
      {ticket.kind === "chips" && <p className="text-sm">{formatChips(ticket.amount)} AfterHours gamble coins{ticket.minecraft_username ? ` · Website username: ${ticket.minecraft_username}` : ""}</p>}
      <div className="mt-3 grid gap-2 sm:grid-cols-2"><ProfileCard label="Opened by" profile={ticket.opener} /><ProfileCard label="Claimed by" profile={ticket.claimer} /></div>
      <p className="mt-2 break-all text-xs text-muted-foreground">Ticket #{ticket.id}</p>
      {isStaff && ticket.status === "open" && !ticket.claimed_by_user_id && <Button className="mt-3" onClick={() => claimMutation.mutate()} disabled={claimMutation.isPending}>{claimMutation.isPending ? <Loader2 className="animate-spin" /> : <UserCheck />}Claim Ticket</Button>}
      {isStaff && ticket.status === "open" && ticket.claimed_by_user_id && !claimedByMe && <p className="mt-3 rounded-lg bg-muted p-3 text-sm">Claimed by {ticket.claimer?.display_name ?? "another staff member"}. Only that claimer can reply or resolve it.</p>}
    </header>
    <div className="max-h-[440px] space-y-3 overflow-y-auto rounded-xl border bg-muted/30 p-3" role="log" aria-label="Ticket messages">
      {!messages.length && <p className="py-8 text-center text-sm text-muted-foreground">Start chatting with AfterHours Moderation here.</p>}
      {messages.map((message) => <article key={message.id} className="rounded-lg border bg-card p-3"><p className="text-xs font-semibold">{message.sender_label}<span className="ml-2 font-normal text-muted-foreground">{new Date(message.created_at).toLocaleString()}</span></p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{message.body}</p>{message.images.map((image) => image.url ? <a key={image.path} href={image.url} target="_blank" rel="noreferrer"><img src={image.url} alt="Ticket attachment" width={400} height={300} loading="lazy" className="mt-2 aspect-[4/3] max-h-48 rounded-lg object-contain" /></a> : <p key={image.path} className="text-xs text-destructive">Image unavailable. Refresh the ticket.</p>)}</article>)}
    </div>
    {ticket.status === "open" ? <>
      {(!isStaff || canStaffAct) ? <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); send.mutate(); }}><Label htmlFor="ticket-message">Message to {isStaff ? "member" : "moderators"}</Label><Textarea id="ticket-message" value={body} maxLength={4000} onChange={(event) => setBody(event.target.value)} placeholder="Write here…" /><div className="flex flex-wrap items-center gap-2"><Label htmlFor="ticket-files" className="flex items-center gap-1 text-sm"><ImagePlus />Images (up to 4, 100MB each)</Label><Input key={`${id}-${files.length}`} id="ticket-files" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple onChange={(event) => { try { const selected = Array.from(event.target.files ?? []); if (selected.length > 4) throw new Error("Attach up to 4 images"); selected.forEach(validateTicketImage); setFiles(selected); } catch (error) { toast.error(error instanceof Error ? error.message : "Invalid image"); event.target.value = ""; } }} /></div>{files.length > 0 && <p className="text-xs">Ready: {files.map((file) => file.name).join(", ")} <Button type="button" variant="ghost" size="sm" onClick={() => setFiles([])}>Remove images</Button></p>}<Button disabled={send.isPending || (!body.trim() && !files.length)} type="submit"><Send />{send.isPending ? "Sending…" : "Send message"}</Button></form> : isStaff && !ticket.claimed_by_user_id && <p className="rounded-lg border border-gold/30 bg-gold-soft p-3 text-sm">Claim this ticket to unlock the conversation and staff decisions.</p>}
      {canStaffAct && <section className="space-y-2 rounded-xl border border-gold/30 p-4"><h3 className="font-semibold">Staff decision</h3><Label htmlFor="ticket-note">Final note</Label><Textarea id="ticket-note" maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} /><div className="flex flex-wrap gap-2"><Button disabled={decision.isPending || send.isPending} onClick={() => decision.mutate(true)}><Check />{ticket.kind === "report" ? "Resolve report" : "Complete request"}</Button><Button variant="outline" disabled={decision.isPending || send.isPending} onClick={() => decision.mutate(false)}>{ticket.kind === "report" ? "Close report" : "Request incomplete"}</Button></div></section>}
    </> : <div className="rounded-xl border bg-card p-4"><p className="font-semibold">Ticket closed: {ticket.status}</p><p className="whitespace-pre-wrap text-sm">{ticket.resolution || "No additional note."}</p><p className="text-xs text-muted-foreground">Resolved by {ticket.resolved_by}</p></div>}
    <p className="text-xs text-muted-foreground">The latest 200 messages are shown; all messages remain logged.</p>
  </div>;
}
