import { useState } from "react";
import { format } from "date-fns";
import { ShieldAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { devListUserConversations, devListUsers, devViewConversation } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

export function MessagesTool() {
  const { run, busy } = useDevAction();
  const [username, setUsername] = useState("");
  const [convs, setConvs] = useState<{ id: string; other: string; last_message_at: string }[] | null>(null);
  const [cid, setCid] = useState<string | null>(null);
  const [justification, setJustification] = useState("");
  const [msgs, setMsgs] = useState<Awaited<ReturnType<typeof devViewConversation>> | null>(null);

  const find = async () => {
    setConvs(null); setMsgs(null); setCid(null);
    const users = await run((token) => devListUsers({ data: { token, q: username } }));
    const u = users?.find((x) => x.username.toLowerCase() === username.trim().toLowerCase());
    if (!users) return;
    if (!u) return setConvs([]);
    const c = await run((token) => devListUserConversations({ data: { token, userId: u.id } }));
    if (c) setConvs(c);
  };

  return (
    <div className="space-y-4 pt-3">
      <p className="flex gap-2 rounded-lg border border-gold/30 bg-gold-soft p-3 text-xs text-foreground">
        <ShieldAlert className="size-4 shrink-0 text-gold" aria-hidden />
        For investigating reports only. Every conversation you open is recorded in the audit log with your justification.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); find(); }} className="flex gap-2">
        <Input aria-label="Exact username" placeholder="Exact username of reported user" value={username} onChange={(e) => setUsername(e.target.value)} />
        <Button type="submit" variant="quiet" disabled={busy || !username.trim()}>Find</Button>
      </form>
      {convs && (convs.length === 0 ? <p className="text-sm text-muted-foreground">No conversations found for that username.</p> : (
        <ul className="space-y-1">
          {convs.map((c) => (
            <li key={c.id}>
              <button onClick={() => { setCid(c.id); setMsgs(null); }} className={`w-full rounded-md border px-3 py-2 text-left text-sm hover:bg-accent ${cid === c.id ? "border-gold/50" : ""}`}>
                With @{c.other} <span className="text-xs text-muted-foreground">· {format(new Date(c.last_message_at), "PP")}</span>
              </button>
            </li>
          ))}
        </ul>
      ))}
      {cid && !msgs && (
        <div className="space-y-2">
          <Label htmlFor="just">Justification (report details)</Label>
          <Textarea id="just" rows={2} value={justification} onChange={(e) => setJustification(e.target.value)} />
          <Button size="sm" variant="gold" disabled={busy || justification.trim().length < 10}
            onClick={async () => { const r = await run((token) => devViewConversation({ data: { token, conversationId: cid, justification } })); if (r) setMsgs(r); }}>
            Open conversation
          </Button>
        </div>
      )}
      {msgs && (
        <ul className="space-y-2 rounded-lg border p-3">
          {msgs.length === 0 && <li className="text-sm text-muted-foreground">No messages.</li>}
          {msgs.map((m) => (
            <li key={m.id} className="text-sm">
              <span className="font-medium">@{m.username}</span>{" "}
              <span className="text-xs text-muted-foreground">{format(new Date(m.created_at), "PP p")}</span>
              <p className="whitespace-pre-wrap break-words">{m.body || (m.gif_url ? "[GIF]" : "")}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
