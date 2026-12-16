import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useGroupMedia } from '@/hooks/use-group-media';
import { useIsPremium } from '@/lib/auth';
import { BOOST_EMOJIS } from '@/lib/boosts';
import { BoostCelebration } from '@/components/groups/BoostCelebration';
import { AlertCircle, Loader2, Search, RotateCw, SendHorizontal, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/UserAvatar";
import { EmojiPicker } from "./EmojiPicker";
import { GifPicker } from "./GifPicker";
import { MessageSearch } from "./MessageSearch";
import { HelperAvatar } from "./HelperAvatar";
import { ChatComposerMenu } from "./ChatComposerMenu";
import { ChatImages } from "./ChatImages";
import { CoinGift } from "./CoinGift";
import { useServerFn } from "@tanstack/react-start";
import { respondToHelper } from "@/lib/helper.functions";
import ReactMarkdown from "react-markdown";
import { clockTime, errMsg, GIF_URL_RE, useProfiles } from "@/lib/data";
import { cn } from "@/lib/utils";

type Msg = { id: string; sender_id: string; body: string; gif_url: string | null; created_at: string; image_paths: string[]; coin_amount: number | null; coin_claimed_by: string | null; coin_claimed_at: string | null };
type Pending = { tempId: string; body: string; gif_url: string | null; status: "sending" | "failed"; error?: string };
const PAGE = 40;

export function ChatView({ kind, id, uid, disabled, boostCount = 0 }: { kind: "dm" | "group"; id: string; uid: string; disabled?: string | undefined; boostCount?: number }) {
  const table = kind === "dm" ? "direct_messages" : "group_messages";
  const col = kind === "dm" ? "conversation_id" : "group_id";
  const qc = useQueryClient();
  const askHelper = useServerFn(respondToHelper);
  const key = ["messages", kind, id];
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const draftKey = `ah-draft-${kind}-${id}`;
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [celebrate, setCelebrate] = useState(false);
  const [searching, setSearching] = useState(false);
  const seenEvents = useRef<Set<string> | null>(null);
  const media = useGroupMedia(kind === 'group' ? id : '', boostCount);
  const premium = useIsPremium(uid);
  const booster = useQuery({ queryKey: ['group-booster',id,uid], enabled: kind === 'group', refetchInterval: 5000, queryFn: async () => {
    const { data, error } = await supabase.from('group_boosts').select('user_id').eq('group_id',id).eq('user_id',uid).maybeSingle(); if (error) throw error; return !!data;
  }});
  const events = useQuery({ queryKey: ['group-events',id], enabled: kind === 'group', refetchInterval: 2000, queryFn: async () => {
    const { data, error } = await supabase.from('group_events').select('*').eq('group_id',id).order('created_at',{ascending:false}).limit(40); if (error) throw error; return data ?? [];
  }});
  useEffect(() => { seenEvents.current = null; }, [id]);
  useEffect(() => {
    if (!events.data) return;
    const fresh = seenEvents.current && events.data.some(e => e.kind !== 'helper' && !seenEvents.current?.has(e.id) && Date.now()-new Date(e.created_at).getTime()<10000);
    seenEvents.current = new Set(events.data.map(e => e.id));
    if (!fresh) return;
    setCelebrate(true); const t = setTimeout(() => setCelebrate(false),2000); return () => clearTimeout(t);
  },[events.data]);

  useEffect(() => {
    try { setDraft(sessionStorage.getItem(draftKey) ?? ""); } catch { /* ignore */ }
    setPending([]);
    stick.current = true;
  }, [draftKey]);
  useEffect(() => {
    try { if (draft) sessionStorage.setItem(draftKey, draft); else sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
  }, [draft, draftKey]);

  const q = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let r = (supabase.from(table) as any).select("id,sender_id,body,gif_url,created_at,image_paths,coin_amount,coin_claimed_by,coin_claimed_at").eq(col, id).order("created_at", { ascending: false }).limit(PAGE);
      if (pageParam) r = r.lt("created_at", pageParam);
      const { data, error } = await r;
      if (error) throw error;
      return (data ?? []) as Msg[];
    },
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1]?.created_at ?? null : null),
  });
  const messages = (q.data?.pages ?? []).flat().slice().reverse();
  const { data: profiles } = useProfiles([...new Set(messages.flatMap((m) => m.coin_claimed_by ? [m.sender_id, m.coin_claimed_by] : [m.sender_id]))]);
  const timeline = [...messages.map(m => ({type:'message' as const,item:m})), ...(events.data ?? []).map(e => ({type:'event' as const,item:e}))].sort((a,b) => a.item.created_at.localeCompare(b.item.created_at));

  const markRead = () => {
    const t = kind === "dm" ? "conversation_participants" : "group_members";
    const c = kind === "dm" ? "conversation_id" : "group_id";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase.from(t) as any).update({ last_read_at: new Date().toISOString() }).eq(c, id).eq("user_id", uid).then(() => {
      qc.invalidateQueries({ queryKey: [kind === "dm" ? "conversations" : "my-groups"] });
    });
  };

  useEffect(() => {
    markRead();
    const ch = supabase
      .channel(`chat-${kind}-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table, filter: `${col}=eq.${id}` }, (payload) => {
        const m = payload.new as Msg;
        qc.setQueryData(key, (old: typeof q.data) => {
          if (!old) return old;
          if (old.pages.some((p) => p.some((x) => x.id === m.id))) return old;
          const [first = [], ...rest] = old.pages;
          return { ...old, pages: [[m, ...first], ...rest] };
        });
        markRead();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter: `${col}=eq.${id}` }, () => {
        void qc.invalidateQueries({ queryKey: key });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending.length]);

  async function send(body: string, gif_url: string | null, tempId: string = crypto.randomUUID()) {
    const text = body.trim();
    if (!text && !gif_url) return;
    if (text.length > 2000) return setPending((p) => [...p, { tempId, body: text, gif_url, status: "failed", error: "Messages can be up to 2000 characters." }]);
    if (gif_url && !GIF_URL_RE.test(gif_url)) return;
    stick.current = true;
    setPending((p) => [...p.filter((x) => x.tempId !== tempId), { tempId, body: text, gif_url, status: "sending" }]);
    const { data, error } = await supabase.from(table).insert({ [col]: id, body: text, gif_url } as never).select("id,sender_id,body,gif_url,created_at,image_paths,coin_amount,coin_claimed_by,coin_claimed_at").single();
    if (error) {
      setPending((p) => p.map((x) => (x.tempId === tempId ? { ...x, status: "failed", error: errMsg(error) } : x)));
      return;
    }
    const m = data as Msg;
    qc.setQueryData(key, (old: typeof q.data) => {
      if (!old) return old;
      if (old.pages.some((p) => p.some((x) => x.id === m.id))) return old;
      const [first = [], ...rest] = old.pages;
      return { ...old, pages: [[m, ...first], ...rest] };
    });
    setPending((p) => p.filter((x) => x.tempId !== tempId));
    if (kind === "group" && text) {
      askHelper({ data: { messageId: m.id } }).then((r) => { if (r.handled) qc.invalidateQueries({ queryKey: ["group-events", id] }); }).catch(() => {});
    }
    qc.invalidateQueries({ queryKey: [kind === "dm" ? "conversations" : "my-groups"] });
  }

  const submit = () => {
    if (!draft.trim()) return;
    const b = draft;
    setDraft("");
    send(b, null);
  };

  const loadOlder = async () => {
    const el = scroller.current;
    const prevH = el?.scrollHeight ?? 0;
    stick.current = false;
    await q.fetchNextPage();
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevH; });
  };

  return (
    <div className="relative isolate flex min-h-0 flex-1 flex-col">
      {media.data?.background && <img src={media.data.background} alt="" className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-30" />}
      {celebrate && <BoostCelebration />}
      {searching ? <MessageSearch kind={kind} id={id} onClose={() => setSearching(false)} /> : (
        <button onClick={() => setSearching(true)} aria-label="Search messages" className="absolute right-3 top-2 z-10 rounded-full border bg-background/90 p-1.5 text-muted-foreground shadow-sm hover:text-foreground"><Search className="size-4" /></button>
      )}
      <div
        ref={scroller}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6"
        role="log"
        aria-live="polite"
        aria-label="Messages"
      >
        {q.isLoading ? (
          <div className="grid h-full place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Loading messages" /></div>
        ) : q.isError ? (
          <div className="grid h-full place-items-center text-center text-sm text-muted-foreground">
            <div>
              <p>Couldn't load messages.</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => q.refetch()}>Try again</Button>
            </div>
          </div>
        ) : (
          <>
            {q.hasNextPage && (
              <div className="mb-4 text-center">
                <Button variant="ghost" size="sm" onClick={loadOlder} disabled={q.isFetchingNextPage}>
                  {q.isFetchingNextPage && <Loader2 className="animate-spin" />} Load older messages
                </Button>
              </div>
            )}
            {!messages.length && !pending.length && (
              <p className="py-16 text-center text-sm text-muted-foreground">No messages yet. Say hello 👋</p>
            )}
            <ul className="space-y-1">
              {timeline.map((entry, i) => {
                if (entry.type === 'event' && entry.item.kind === 'helper') return <li key={entry.item.id} className="my-3 flex gap-3 rounded-lg border border-primary/20 bg-background/95 p-3 text-sm"><HelperAvatar /><div className="min-w-0"><p className="font-semibold text-primary">AfterHours Helper <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] uppercase">Bot</span></p><div className="prose prose-sm max-w-none break-words dark:prose-invert"><ReactMarkdown>{entry.item.body}</ReactMarkdown></div></div></li>;
                if (entry.type === 'event') return <li key={entry.item.id} className="my-3 rounded-md bg-background/90 px-3 py-2 text-center text-sm text-primary">🚀 {entry.item.body}</li>;
                const m = entry.item;
                const previous = timeline[i - 1];
                const prev = previous?.type === 'message' ? previous.item : undefined;
                const grouped = prev && prev.sender_id === m.sender_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000;
                const p = profiles?.[m.sender_id];
                return <Bubble key={m.id} mine={m.sender_id === uid} grouped={!!grouped} showName={kind === "group"} name={p?.display_name} username={p?.username} avatar={p?.avatar_path} body={m.body} gif={m.gif_url} time={m.created_at} images={m.image_paths} coinAmount={m.coin_amount} coinClaimedBy={m.coin_claimed_by} claimerName={m.coin_claimed_by ? profiles?.[m.coin_claimed_by]?.display_name : undefined} kind={kind} chatId={id} messageId={m.id} senderId={m.sender_id} uid={uid} />;
              })}
              {pending.map((p) => (
                <li key={p.tempId} className="flex flex-col items-end">
                  <div className={cn("max-w-[80%] rounded-2xl bg-bubble-own px-3.5 py-2 text-bubble-own-foreground", p.status === "sending" && "opacity-60")}>
                    {p.gif_url && <img src={p.gif_url} alt="GIF" className="max-h-48 rounded-lg" />}
                    {p.body && <p className="whitespace-pre-wrap break-words text-sm">{p.body}</p>}
                  </div>
                  {p.status === "sending" ? (
                    <span className="mt-0.5 text-[11px] text-muted-foreground">Sending…</span>
                  ) : (
                    <span className="mt-0.5 flex items-center gap-2 text-[11px] text-destructive">
                      <AlertCircle className="size-3" aria-hidden /> Not sent{p.error ? `: ${p.error}` : ""}
                      <button className="inline-flex items-center gap-1 underline" onClick={() => send(p.body, p.gif_url, p.tempId)}><RotateCw className="size-3" />Retry</button>
                      <button aria-label="Discard message" onClick={() => setPending((x) => x.filter((y) => y.tempId !== p.tempId))}><X className="size-3" /></button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="border-t bg-background/95 px-2 py-2 sm:px-4" style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
        {disabled ? (
          <p className="py-2 text-center text-sm text-muted-foreground">{disabled}</p>
        ) : (
          <form className="flex items-end gap-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <ChatComposerMenu kind={kind} id={id} uid={uid} onSent={() => { stick.current = true; void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: [kind === "dm" ? "conversations" : "my-groups"] }); }} />
            <EmojiPicker booster={kind === 'group' && !!booster.data && !!premium.data} onPick={(e) => setDraft((d) => d + e)} />
            <GifPicker onPick={(url) => send("", url)} />
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
              placeholder="Write a message"
              aria-label="Message"
              rows={1}
              maxLength={2000}
              className="max-h-40 min-h-10 flex-1 resize-none"
            />
            <Button type="submit" variant="gold" size="icon" aria-label="Send message" disabled={!draft.trim()}>
              <SendHorizontal />
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

function Bubble(p: { mine: boolean; grouped: boolean; showName: boolean; name?: string | undefined; username?: string | undefined; avatar?: string | null | undefined; body: string; gif: string | null; time: string; images: string[]; coinAmount: number | null; coinClaimedBy: string | null; claimerName?: string | undefined; kind: "dm" | "group"; chatId: string; messageId: string; senderId: string; uid: string }) {
  const safeGif = p.gif && GIF_URL_RE.test(p.gif) ? p.gif : null;
  return (
    <li className={cn("flex gap-2", p.mine ? "justify-end" : "justify-start", !p.grouped && "pt-3")}>
      {!p.mine && p.showName && (
        <div className="w-8 shrink-0">
          {!p.grouped && p.username && (
            <Link to="/u/$username" params={{ username: p.username }} aria-label={`Open ${p.name}'s profile`}>
              <UserAvatar path={p.avatar} name={p.name} size="xs" className="size-8" />
            </Link>
          )}
        </div>
      )}
      <div className={cn("flex max-w-[80%] flex-col", p.mine ? "items-end" : "items-start")}>
        {!p.grouped && (
          <span className="mb-0.5 px-1 text-[11px] text-muted-foreground">
            {!p.mine && p.showName && <span className="mr-1.5 font-medium text-foreground">{p.name ?? "Unknown"}</span>}
            <time dateTime={p.time}>{clockTime(p.time)}</time>
          </span>
        )}
        <div className={cn("rounded-2xl px-3.5 py-2", p.mine ? "bg-bubble-own text-bubble-own-foreground" : "bg-surface-2 text-foreground")} title={clockTime(p.time)}>
          {p.coinAmount !== null ? <CoinGift messageId={p.messageId} kind={p.kind} chatId={p.chatId} amount={p.coinAmount} senderId={p.senderId} claimedBy={p.coinClaimedBy} claimerName={p.claimerName} uid={p.uid} mine={p.mine} /> : <>
            <ChatImages paths={p.images} />
            {p.gif && (safeGif ? <img src={safeGif} alt="GIF" width={480} height={270} loading="lazy" className="max-h-56 rounded-lg object-contain" onError={(e) => { e.currentTarget.replaceWith(Object.assign(document.createElement("span"), { textContent: "GIF unavailable", className: "text-xs text-muted-foreground" })); }} /> : <span className="text-xs text-muted-foreground">GIF unavailable</span>)}
            {p.body && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{p.body.split(/(:boost_(?:rocket|party|heart):)/g).map((part,i) => { const emoji = BOOST_EMOJIS.find(e => e.code === part); return emoji ? <span key={i} className="boost-emoji" title={emoji.label}>{emoji.glyph}</span> : part; })}</p>}
          </>}
        </div>
      </div>
    </li>
  );
}
