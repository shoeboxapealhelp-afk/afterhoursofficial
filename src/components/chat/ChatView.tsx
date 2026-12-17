import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useGroupMedia } from "@/hooks/use-group-media";
import { useIsPremium } from "@/lib/auth";
import { BOOST_EMOJIS } from "@/lib/boosts";
import { BoostCelebration } from "@/components/groups/BoostCelebration";
import { toast } from "sonner";
import { AlertCircle, CornerUpLeft, Forward, Loader2, Pencil, Pin, PinOff, Reply, RotateCw, Search, SendHorizontal, Trash2, X } from "lucide-react";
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
import { ForwardMessageDialog } from "./ForwardMessageDialog";
import { GroupPins, useGroupPins } from "@/components/groups/GroupPins";
import { roleColorClass, useGroupCustomRoles, type GroupCustomRole } from "@/hooks/use-group-custom-roles";
import { useServerFn } from "@tanstack/react-start";
import { respondToHelper } from "@/lib/helper.functions";
import { deleteChatMessage, editChatMessage, sendChatMessage } from "@/lib/chat.functions";
import { MESSAGE_COLUMNS, messagePreview, type ChatKind, type ChatMessage } from "@/lib/chat-message";
import ReactMarkdown from "react-markdown";
import { clockTime, errMsg, GIF_URL_RE, useProfiles, type PublicProfile } from "@/lib/data";
import { cn } from "@/lib/utils";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

type Pending = { tempId: string; body: string; gif_url: string | null; replyTo: ChatMessage | null; status: "sending" | "failed"; error?: string };
const PAGE = 40;

export function ChatView({ kind, id, uid, disabled, boostCount = 0, canManage = false }: { kind: ChatKind; id: string; uid: string; disabled?: string | undefined; boostCount?: number; canManage?: boolean }) {
  const table = kind === "dm" ? "direct_messages" : "group_messages";
  const col = kind === "dm" ? "conversation_id" : "group_id";
  const qc = useQueryClient();
  const askHelper = useServerFn(respondToHelper);
  const sendMessage = useServerFn(sendChatMessage);
  const sendMutation = useMutation({ mutationFn: sendMessage });
  const key = ["messages", kind, id];
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const draftKey = `ah-draft-${kind}-${id}`;
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [selectedGif, setSelectedGif] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [celebrate, setCelebrate] = useState(false);
  const [searching, setSearching] = useState(false);
  const seenEvents = useRef<Set<string> | null>(null);
  const media = useGroupMedia(kind === "group" ? id : "", boostCount);
  const premium = useIsPremium(uid);
  const customRoles = useGroupCustomRoles(id, kind === "group" && boostCount >= 8);
  const staff = useQuery({
    queryKey: ["my-staff-role", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("id").eq("user_id", uid).in("role", ["admin", "moderator"]).limit(1);
      if (error) throw error;
      return !!data?.length;
    },
  });
  const pins = useGroupPins(id, kind === "group");
  const booster = useQuery({ queryKey: ["group-booster", id, uid], enabled: kind === "group", refetchInterval: 5000, queryFn: async () => {
    const { data, error } = await supabase.from("group_boosts").select("user_id").eq("group_id", id).eq("user_id", uid).maybeSingle();
    if (error) throw error;
    return !!data;
  } });
  const events = useQuery({ queryKey: ["group-events", id], enabled: kind === "group", refetchInterval: 2000, queryFn: async () => {
    const { data, error } = await supabase.from("group_events").select("*").eq("group_id", id).order("created_at", { ascending: false }).limit(40);
    if (error) throw error;
    return data ?? [];
  } });

  useEffect(() => { seenEvents.current = null; }, [id]);
  useEffect(() => {
    if (!events.data) return;
    const fresh = seenEvents.current && events.data.some((event) => event.kind !== "helper" && !seenEvents.current?.has(event.id) && Date.now() - new Date(event.created_at).getTime() < 10000);
    seenEvents.current = new Set(events.data.map((event) => event.id));
    if (!fresh) return;
    setCelebrate(true);
    const timeout = setTimeout(() => setCelebrate(false), 2000);
    return () => clearTimeout(timeout);
  }, [events.data]);

  useEffect(() => {
    try { setDraft(sessionStorage.getItem(draftKey) ?? ""); } catch { /* storage unavailable */ }
    setPending([]);
    setReplyingTo(null);
    setSelectedGif(null);
    stick.current = true;
  }, [draftKey]);
  useEffect(() => {
    try { if (draft) sessionStorage.setItem(draftKey, draft); else sessionStorage.removeItem(draftKey); } catch { /* storage unavailable */ }
  }, [draft, draftKey]);

  const q = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      // The table name is selected from the two fixed values above.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let request = (supabase.from(table) as any).select(MESSAGE_COLUMNS).eq(col, id).order("created_at", { ascending: false }).limit(PAGE);
      if (pageParam) request = request.lt("created_at", pageParam);
      const { data, error } = await request;
      if (error) throw error;
      return (data ?? []) as ChatMessage[];
    },
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1]?.created_at ?? null : null),
  });
  const messages = (q.data?.pages ?? []).flat().slice().reverse();
  const loadedIds = new Set(messages.map((message) => message.id));
  const replyIds = [...new Set(messages.map((message) => message.reply_to_message_id).filter((messageId): messageId is string => !!messageId && !loadedIds.has(messageId)))].sort();
  const replyParents = useQuery({
    queryKey: ["message-reply-parents", kind, id, replyIds],
    enabled: replyIds.length > 0,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.from(table) as any).select(MESSAGE_COLUMNS).in("id", replyIds);
      if (error) throw error;
      return (data ?? []) as ChatMessage[];
    },
  });
  const replyLookup = new Map([...messages, ...(replyParents.data ?? [])].map((message) => [message.id, message]));
  const profileIds = [...messages, ...(replyParents.data ?? [])].flatMap((message) => message.coin_claimed_by ? [message.sender_id, message.coin_claimed_by] : [message.sender_id]);
  const { data: profiles } = useProfiles(profileIds);
  const timeline = [...messages.map((message) => ({ type: "message" as const, item: message })), ...(events.data ?? []).map((event) => ({ type: "event" as const, item: event }))].sort((a, b) => a.item.created_at.localeCompare(b.item.created_at));

  const markRead = () => {
    const readTable = kind === "dm" ? "conversation_participants" : "group_members";
    const readColumn = kind === "dm" ? "conversation_id" : "group_id";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase.from(readTable) as any).update({ last_read_at: new Date().toISOString() }).eq(readColumn, id).eq("user_id", uid).then(() => {
      qc.invalidateQueries({ queryKey: [kind === "dm" ? "conversations" : "my-groups"] });
    });
  };

  useEffect(() => {
    markRead();
    const channel = supabase
      .channel(`chat-${kind}-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table, filter: `${col}=eq.${id}` }, (payload) => {
        const message = payload.new as ChatMessage;
        qc.setQueryData(key, (old: typeof q.data) => {
          if (!old) return old;
          if (old.pages.some((page) => page.some((item) => item.id === message.id))) return old;
          const [first = [], ...rest] = old.pages;
          return { ...old, pages: [[message, ...first], ...rest] };
        });
        markRead();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter: `${col}=eq.${id}` }, () => {
        void qc.invalidateQueries({ queryKey: key });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && stick.current) element.scrollTop = element.scrollHeight;
  }, [messages.length, pending.length]);

  async function send(body: string, gifUrl: string | null, tempId: string = crypto.randomUUID(), replyTo: ChatMessage | null = null) {
    const text = body.trim();
    if (!text && !gifUrl) return;
    if (text.length > 2000) {
      setPending((current) => [...current, { tempId, body: text, gif_url: gifUrl, replyTo, status: "failed", error: "Messages can be up to 2000 characters." }]);
      return;
    }
    if (gifUrl && !GIF_URL_RE.test(gifUrl)) return;
    stick.current = true;
    setPending((current) => [...current.filter((item) => item.tempId !== tempId), { tempId, body: text, gif_url: gifUrl, replyTo, status: "sending" }]);
    try {
      const messageId = await sendMutation.mutateAsync({ data: { kind, id, body: text, gifUrl, replyTo: replyTo?.id ?? null } });
      setPending((current) => current.filter((item) => item.tempId !== tempId));
      await qc.invalidateQueries({ queryKey: key });
      if (kind === "group" && text && messageId) {
        askHelper({ data: { messageId } }).then((result) => { if (result.handled) qc.invalidateQueries({ queryKey: ["group-events", id] }); }).catch(() => {});
      }
      qc.invalidateQueries({ queryKey: [kind === "dm" ? "conversations" : "my-groups"] });
    } catch (error) {
      setPending((current) => current.map((item) => item.tempId === tempId ? { ...item, status: "failed", error: errMsg(error) } : item));
    }
  }

  const submit = () => {
    if (!draft.trim() && !selectedGif) return;
    const body = draft;
    const gif = selectedGif;
    const replyTo = replyingTo;
    setDraft("");
    setSelectedGif(null);
    setReplyingTo(null);
    void send(body, gif, crypto.randomUUID(), replyTo);
  };
  const startReply = (message: ChatMessage) => {
    setReplyingTo(message);
    requestAnimationFrame(() => composer.current?.focus());
  };
  const jumpToMessage = async (messageId: string) => {
    let target = document.getElementById(`msg-${messageId}`);
    let pagesLoaded = 1;
    while (!target && q.hasNextPage && pagesLoaded < 25) {
      const result = await q.fetchNextPage();
      pagesLoaded += 1;
      if (result.data?.pages.flat().some((message) => message.id === messageId)) break;
    }
    requestAnimationFrame(() => {
      target = document.getElementById(`msg-${messageId}`);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlighted(messageId);
      window.setTimeout(() => setHighlighted((current) => current === messageId ? null : current), 1600);
    });
  };
  const refreshMessages = () => {
    stick.current = true;
    setReplyingTo(null);
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: [kind === "dm" ? "conversations" : "my-groups"] });
  };

  const loadOlder = async () => {
    const element = scroller.current;
    const previousHeight = element?.scrollHeight ?? 0;
    stick.current = false;
    await q.fetchNextPage();
    requestAnimationFrame(() => { if (element) element.scrollTop = element.scrollHeight - previousHeight; });
  };

  return (
    <div className="relative isolate flex min-h-0 flex-1 flex-col">
      {media.data?.background && <img src={media.data.background} alt="" className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-30" />}
      {celebrate && <BoostCelebration />}
      {kind === "group" && <GroupPins groupId={id} canManage={canManage} onJump={jumpToMessage} />}
      {searching ? <MessageSearch kind={kind} id={id} onClose={() => setSearching(false)} /> : (
        <button onClick={() => setSearching(true)} aria-label="Search messages" className="absolute right-3 top-2 z-10 rounded-full border bg-background/90 p-1.5 text-muted-foreground shadow-sm hover:text-foreground"><Search className="size-4" /></button>
      )}
      <div ref={scroller} onScroll={(event) => { const element = event.currentTarget; stick.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80; }} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6" role="log" aria-live="polite" aria-label="Messages">
        {q.isLoading ? (
          <div className="grid h-full place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Loading messages" /></div>
        ) : q.isError ? (
          <div className="grid h-full place-items-center text-center text-sm text-muted-foreground"><div><p>Couldn't load messages.</p><Button variant="outline" size="sm" className="mt-2" onClick={() => q.refetch()}>Try again</Button></div></div>
        ) : (
          <>
            {q.hasNextPage && <div className="mb-4 text-center"><Button variant="ghost" size="sm" onClick={loadOlder} disabled={q.isFetchingNextPage}>{q.isFetchingNextPage && <Loader2 className="animate-spin" />} Load older messages</Button></div>}
            {!messages.length && !pending.length && <p className="py-16 text-center text-sm text-muted-foreground">No messages yet. Say hello 👋</p>}
            <ul className="space-y-1">
              {timeline.map((entry, index) => {
                if (entry.type === "event" && entry.item.kind === "helper") return <li key={entry.item.id} className="my-3 flex gap-3 rounded-lg border border-primary/20 bg-background/95 p-3 text-sm"><HelperAvatar /><div className="min-w-0"><p className="font-semibold text-primary">AfterHours Helper <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] uppercase">Bot</span></p><div className="prose prose-sm max-w-none break-words dark:prose-invert"><ReactMarkdown>{entry.item.body}</ReactMarkdown></div></div></li>;
                if (entry.type === "event") return <li key={entry.item.id} className="my-3 rounded-md bg-background/90 px-3 py-2 text-center text-sm text-primary">🚀 {entry.item.body}</li>;
                const message = entry.item;
                const previous = timeline[index - 1];
                const previousMessage = previous?.type === "message" ? previous.item : undefined;
                const grouped = previousMessage && previousMessage.sender_id === message.sender_id && new Date(message.created_at).getTime() - new Date(previousMessage.created_at).getTime() < 5 * 60_000 && !message.reply_to_message_id && !message.forwarded_from_author;
                const profile = profiles?.[message.sender_id];
                const replyTo = message.reply_to_message_id ? replyLookup.get(message.reply_to_message_id) : undefined;
                const isPinned = !!pins.data?.some((pin) => pin.message_id === message.id);
                const togglePin = async () => {
                  const { error } = await supabase.rpc(isPinned ? "unpin_group_message" : "pin_group_message", { _group: id, _message: message.id });
                  if (error) toast.error(error.message);
                  else await qc.invalidateQueries({ queryKey: ["group-pins", id] });
                };
                return <Bubble key={message.id} message={message} mine={message.sender_id === uid} grouped={!!grouped} showName={kind === "group"} profile={profile} customRole={customRoles.data?.byUser[message.sender_id]} claimerProfile={message.coin_claimed_by ? profiles?.[message.coin_claimed_by] : undefined} replyTo={replyTo} replyProfile={replyTo ? profiles?.[replyTo.sender_id] : undefined} kind={kind} chatId={id} uid={uid} highlighted={highlighted === message.id} canManage={kind === "group" && canManage} canDeleteOthers={canManage || !!staff.data} isPinned={isPinned} onPin={togglePin} onReply={() => startReply(message)} onJump={jumpToMessage} onSent={refreshMessages} />;
              })}
              {pending.map((item) => (
                <li key={item.tempId} className="flex flex-col items-end">
                  <div className={cn("max-w-[80%] rounded-2xl bg-bubble-own px-3.5 py-2 text-bubble-own-foreground", item.status === "sending" && "opacity-60")}>
                    {item.replyTo && <p className="mb-1 border-l-2 border-bubble-own-foreground/40 pl-2 text-xs opacity-75">Replying to {messagePreview(item.replyTo)}</p>}
                    {item.gif_url && <img src={item.gif_url} alt="GIF" className="max-h-48 rounded-lg" />}
                    {item.body && <p className="whitespace-pre-wrap break-words text-sm">{item.body}</p>}
                  </div>
                  {item.status === "sending" ? <span className="mt-0.5 text-[11px] text-muted-foreground">Sending…</span> : (
                    <span className="mt-0.5 flex items-center gap-2 text-[11px] text-destructive">
                      <AlertCircle className="size-3" aria-hidden /> Not sent{item.error ? `: ${item.error}` : ""}
                      <button className="inline-flex items-center gap-1 underline" onClick={() => send(item.body, item.gif_url, item.tempId, item.replyTo)}><RotateCw className="size-3" />Retry</button>
                      <button aria-label="Discard message" onClick={() => setPending((current) => current.filter((pendingItem) => pendingItem.tempId !== item.tempId))}><X className="size-3" /></button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="border-t bg-background/95 px-2 py-2 sm:px-4" style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
        {disabled ? <p className="py-2 text-center text-sm text-muted-foreground">{disabled}</p> : (
          <>
            {replyingTo && (
              <div className="mb-2 flex items-center gap-2 rounded-lg border border-gold/30 bg-gold-soft px-3 py-2">
                <CornerUpLeft className="size-4 shrink-0 text-gold" />
                <UserAvatar path={profiles?.[replyingTo.sender_id]?.avatar_path} name={profiles?.[replyingTo.sender_id]?.display_name} size="xs" className="size-7" />
                <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">Replying to {profiles?.[replyingTo.sender_id]?.display_name ?? "member"}</p><p className="truncate text-xs text-muted-foreground">{messagePreview(replyingTo)}</p></div>
                <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label="Cancel reply" onClick={() => setReplyingTo(null)}><X className="size-4" /></Button>
              </div>
            )}
            {selectedGif && <div className="relative mb-2 w-fit"><img src={selectedGif} alt="Selected GIF" className="max-h-40 max-w-full rounded-lg border" /><Button type="button" variant="secondary" size="icon" className="absolute right-1 top-1 size-7" aria-label="Remove selected GIF" onClick={() => setSelectedGif(null)}><X className="size-4" /></Button></div>}
            <form className="flex items-end gap-1" onSubmit={(event) => { event.preventDefault(); submit(); }}>
              <ChatComposerMenu kind={kind} id={id} uid={uid} replyToId={replyingTo?.id} onSent={refreshMessages} />
              <EmojiPicker booster={kind === "group" && !!booster.data && !!premium.data} onPick={(emoji) => setDraft((current) => current + emoji)} />
              <GifPicker onPick={(url) => { setSelectedGif(url); requestAnimationFrame(() => composer.current?.focus()); }} />
              <Textarea ref={composer} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }} placeholder="Write a message" aria-label="Message" rows={1} maxLength={2000} className="max-h-40 min-h-10 flex-1 resize-none" />
              <Button type="submit" variant="gold" size="icon" aria-label="Send message" disabled={!draft.trim() && !selectedGif}><SendHorizontal /></Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

function Bubble({ message: m, mine, grouped, showName, profile, customRole, claimerProfile, replyTo, replyProfile, kind, chatId, uid, highlighted, canManage, canDeleteOthers, isPinned, onPin, onReply, onJump, onSent }: { message: ChatMessage; mine: boolean; grouped: boolean; showName: boolean; profile?: PublicProfile | undefined; customRole?: GroupCustomRole | undefined; claimerProfile?: PublicProfile | undefined; replyTo?: ChatMessage | undefined; replyProfile?: PublicProfile | undefined; kind: ChatKind; chatId: string; uid: string; highlighted: boolean; canManage: boolean; canDeleteOthers: boolean; isPinned: boolean; onPin: () => void; onReply: () => void; onJump: (id: string) => void; onSent: () => void }) {
  const safeGif = m.gif_url && GIF_URL_RE.test(m.gif_url) ? m.gif_url : null;
  const edit = useServerFn(editChatMessage);
  const remove = useServerFn(deleteChatMessage);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(m.body);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editMutation = useMutation({
    mutationFn: (body: string) => edit({ data: { kind, messageId: m.id, body } }),
    onSuccess: () => { setEditing(false); onSent(); },
    onError: (error) => toast.error(error.message),
  });
  const deleteMutation = useMutation({
    mutationFn: () => remove({ data: { kind, messageId: m.id } }),
    onSuccess: () => { setConfirmDelete(false); onSent(); },
    onError: (error) => toast.error(error.message),
  });
  const deleted = !!m.deleted_at;
  const mayEdit = mine && !deleted && m.coin_amount === null;
  const mayDelete = (mine || canDeleteOthers) && !deleted && m.coin_amount === null;
  return (
    <li id={`msg-${m.id}`} className={cn("group flex scroll-mt-24 gap-1 rounded-xl transition-shadow sm:gap-2", mine ? "justify-end" : "justify-start", !grouped && "pt-3", highlighted && "ring-2 ring-gold ring-offset-2 ring-offset-background")}>
      {!mine && showName && <div className="w-8 shrink-0">{!grouped && profile?.username && <Link to="/u/$username" params={{ username: profile.username }} aria-label={`Open ${profile.display_name}'s profile`}><UserAvatar path={profile.avatar_path} name={profile.display_name} size="xs" className="size-8" /></Link>}</div>}
      <div className={cn("flex min-w-0 max-w-[80%] flex-col", mine ? "items-end" : "items-start")}>
        {!grouped && <span className="mb-0.5 px-1 text-[11px] text-muted-foreground">{!mine && showName && <span className="mr-1.5 font-medium text-foreground">{profile?.display_name ?? "Unknown"}</span>}{customRole && <span className={`custom-role-badge mr-1.5 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${roleColorClass(customRole.color)}`}>{customRole.name}</span>}<time dateTime={m.created_at}>{clockTime(m.created_at)}</time></span>}
        {m.forwarded_from_author && <span className="mb-1 inline-flex items-center gap-1 px-1 text-[11px] font-medium text-muted-foreground"><Forward className="size-3" />Forwarded from {m.forwarded_from_author}</span>}
        <div className={cn("min-w-0 rounded-2xl px-3.5 py-2", mine ? "bg-bubble-own text-bubble-own-foreground" : "bg-surface-2 text-foreground")} title={clockTime(m.created_at)}>
          {replyTo && (
            <button type="button" onClick={() => onJump(replyTo.id)} className="mb-2 flex w-full min-w-0 items-center gap-2 border-l-2 border-gold pl-2 text-left opacity-80 hover:opacity-100" aria-label={`Jump to ${replyProfile?.display_name ?? "member"}'s original message`}>
              <UserAvatar path={replyProfile?.avatar_path} name={replyProfile?.display_name} size="xs" className="size-5 shrink-0" />
              <span className="min-w-0"><span className="block truncate text-[11px] font-semibold">{replyProfile?.display_name ?? "Member"}</span><span className="block max-w-60 truncate text-[11px]">{messagePreview(replyTo)}</span></span>
            </button>
          )}
          {editing ? (
            <div className="w-64 max-w-full space-y-2">
              <Textarea value={editBody} onChange={(event) => setEditBody(event.target.value)} maxLength={2000} rows={3} aria-label="Edit message" />
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                <Button type="button" size="sm" variant="gold" disabled={!editBody.trim() || editMutation.isPending} onClick={() => editMutation.mutate(editBody.trim())}>Save edit</Button>
              </div>
            </div>
          ) : deleted ? <p className="text-sm italic text-muted-foreground">Message deleted</p> : m.coin_amount !== null ? <CoinGift messageId={m.id} kind={kind} chatId={chatId} amount={m.coin_amount} senderId={m.sender_id} claimedBy={m.coin_claimed_by} claimerName={m.coin_claimed_by ? claimerProfile?.display_name : undefined} uid={uid} mine={mine} /> : <>
            <ChatImages paths={m.image_paths} />
            {m.gif_url && (safeGif ? <img src={safeGif} alt="GIF" width={480} height={270} loading="lazy" className="max-h-56 rounded-lg object-contain" onError={(event) => { event.currentTarget.replaceWith(Object.assign(document.createElement("span"), { textContent: "GIF unavailable", className: "text-xs text-muted-foreground" })); }} /> : <span className="text-xs text-muted-foreground">GIF unavailable</span>)}
            {m.body && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.body.split(/(:boost_(?:rocket|party|heart):)/g).map((part, index) => { const emoji = BOOST_EMOJIS.find((item) => item.code === part); return emoji ? <span key={index} className="boost-emoji" title={emoji.label}>{emoji.glyph}</span> : part; })}</p>}
          </>}
        </div>
        {m.edited_at && !deleted && <span className="px-1 text-[10px] text-muted-foreground">Edited</span>}
      </div>
      {!deleted && <div className="flex shrink-0 items-center self-center opacity-100 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
        <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Reply to message" title="Reply to message" onClick={onReply}><Reply className="size-4" /></Button>
        {m.coin_amount === null && !m.image_paths.length && <ForwardMessageDialog message={m} sourceKind={kind} sourceId={chatId} uid={uid} onSent={onSent} />}
        {mayEdit && <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Edit message" title="Edit message" onClick={() => { setEditBody(m.body); setEditing(true); }}><Pencil className="size-4" /></Button>}
        {mayDelete && <Button type="button" variant="ghost" size="icon" className="size-8 text-destructive" aria-label="Delete message" title="Delete message" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" /></Button>}
        {canManage && <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={isPinned ? "Unpin message" : "Pin message"} title={isPinned ? "Unpin message" : "Pin message"} onClick={onPin}>{isPinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}</Button>}
      </div>}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete this message?</AlertDialogTitle><AlertDialogDescription>The text and attachments will be removed. A “Message deleted” placeholder remains so replies stay understandable.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground" disabled={deleteMutation.isPending} onClick={(event) => { event.preventDefault(); deleteMutation.mutate(); }}>Delete message</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
