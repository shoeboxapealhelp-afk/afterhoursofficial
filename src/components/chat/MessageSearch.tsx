import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { clockTime, useProfiles } from "@/lib/data";

type Hit = { id: string; sender_id: string; body: string; created_at: string };
type Member = { id: string; username: string; display_name: string | null };

/** Strips "[name]" or "@name" wrapping so members can type either form. */
export function parseMemberToken(raw: string) {
  return raw.trim().replace(/^\[(.*)\]$/, "$1").replace(/^@/, "").trim().toLowerCase();
}

export function MessageSearch({ kind, id, onClose }: { kind: "dm" | "group"; id: string; onClose: () => void }) {
  const table = kind === "dm" ? "direct_messages" : "group_messages";
  const col = kind === "dm" ? "conversation_id" : "group_id";
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [member, setMember] = useState<Member | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => { const t = setTimeout(() => setTerm(text.trim()), 300); return () => clearTimeout(t); }, [text]);

  const results = useQuery({
    queryKey: ["msg-search", kind, id, term, member?.id],
    enabled: term.length >= 2 || !!member,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let r = (supabase.from(table) as any).select("id,sender_id,body,created_at").eq(col, id).order("created_at", { ascending: false }).limit(50);
      if (term.length >= 2) r = r.ilike("body", `%${term.replace(/[%_\\]/g, (c) => "\\" + c)}%`);
      if (member) r = r.eq("sender_id", member.id);
      const { data, error } = await r;
      if (error) throw error;
      return (data ?? []) as Hit[];
    },
  });
  const { data: profiles } = useProfiles([...new Set((results.data ?? []).map((m) => m.sender_id))]);

  const onEnter = async () => {
    if (kind !== "group" || member) return;
    const name = parseMemberToken(text);
    if (!name) return;
    const { data } = await supabase.from("profiles").select("id,username,display_name").ilike("username", name).maybeSingle();
    if (!data) { setNote(`No member named "${name}" — searching text instead.`); return; }
    const { data: mem } = await supabase.from("group_members").select("user_id").eq("group_id", id).eq("user_id", data.id).maybeSingle();
    if (!mem) { setNote(`@${data.username} isn't in this group.`); return; }
    setMember(data as Member); setText(""); setNote("");
  };

  return (
    <div className="border-b bg-background/95 px-3 py-2 sm:px-6">
      <div className="flex items-center gap-2">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        {member && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            @{member.username}
            <button aria-label="Remove member filter" onClick={() => setMember(null)}><X className="size-3" /></button>
          </span>
        )}
        <Input
          autoFocus value={text} onChange={(e) => { setText(e.target.value); setNote(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void onEnter(); } if (e.key === "Escape") onClose(); }}
          placeholder={kind === "group" ? "Search messages, or type a username + Enter to filter" : "Search messages"}
          aria-label="Search messages" className="h-8"
        />
        <button aria-label="Close search" onClick={onClose} className="rounded p-1 text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
      </div>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
      {(term.length >= 2 || member) && (
        <div className="mt-2 max-h-64 overflow-y-auto rounded-md border bg-card">
          {results.isLoading ? <div className="grid place-items-center p-4"><Loader2 className="size-4 animate-spin" /></div>
            : results.isError ? <p className="p-3 text-sm text-destructive">Search failed.</p>
            : !results.data?.length ? <p className="p-3 text-sm text-muted-foreground">No matching messages.</p>
            : <ul className="divide-y">{results.data.map((m) => {
                const p = profiles?.[m.sender_id];
                return <li key={m.id} className="px-3 py-2 text-sm">
                  <div className="flex justify-between gap-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">{p?.display_name ?? p?.username ?? "Member"}</span><span>{new Date(m.created_at).toLocaleDateString()} {clockTime(m.created_at)}</span></div>
                  <p className="whitespace-pre-wrap break-words">{m.body || "(GIF)"}</p>
                </li>;
              })}</ul>}
        </div>
      )}
    </div>
  );
}
