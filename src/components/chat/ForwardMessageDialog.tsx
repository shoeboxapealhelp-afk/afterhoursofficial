import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Forward, Loader2, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/UserAvatar";
import { forwardChatMessage } from "@/lib/chat.functions";
import { messagePreview, type ChatKind, type ChatMessage } from "@/lib/chat-message";
import { useConversations, useMyGroups } from "@/lib/data";
import { cn } from "@/lib/utils";

type Destination = { key: string; kind: ChatKind; id: string; name: string; detail: string; unread: string | null; avatar?: string | null | undefined };

export function ForwardMessageDialog({ message, sourceKind, sourceId, uid, onSent }: { message: ChatMessage; sourceKind: ChatKind; sourceId: string; uid: string; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const groups = useMyGroups(uid);
  const conversations = useConversations(uid);
  const forward = useServerFn(forwardChatMessage);
  const destinations = useMemo<Destination[]>(() => [
    ...(groups.data ?? []).filter((group) => !(sourceKind === "group" && group.id === sourceId)).map((group) => ({
      key: `group:${group.id}`, kind: "group" as const, id: group.id, name: group.name, detail: `#${group.custom_id}`, unread: group.unread ? "New activity" : null,
    })),
    ...(conversations.data ?? []).filter((conversation) => !(sourceKind === "dm" && conversation.id === sourceId)).map((conversation) => ({
      key: `dm:${conversation.id}`, kind: "dm" as const, id: conversation.id, name: conversation.other?.display_name ?? "Unknown member", detail: conversation.other ? `@${conversation.other.username}` : "Direct message", unread: conversation.unread ? `${conversation.unread} unread` : null, avatar: conversation.other?.avatar_path,
    })),
  ], [groups.data, conversations.data, sourceKind, sourceId]);
  const filtered = destinations.filter((destination) => `${destination.name} ${destination.detail}`.toLowerCase().includes(search.trim().toLowerCase()));
  const mutation = useMutation({
    mutationFn: async (destination: Destination) => forward({ data: { sourceKind, sourceMessageId: message.id, targetKind: destination.kind, destination: destination.id } }),
    onSuccess: (_id, destination) => {
      toast.success(`Forwarded to ${destination.name}`);
      setOpen(false);
      setSelected(null);
      onSent();
    },
    onError: (error) => toast.error(error.message),
  });
  const chosen = destinations.find((destination) => destination.key === selected);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!mutation.isPending) { setOpen(next); if (!next) setSelected(null); } }}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Forward message" title="Forward message"><Forward className="size-4" /></Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Forward message</DialogTitle>
          <DialogDescription className="line-clamp-2">Send “{messagePreview(message)}” to one of your groups or direct messages.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search groups and people" aria-label="Search forward destinations" className="pl-9" />
        </div>
        <div className="max-h-80 space-y-1 overflow-y-auto" aria-label="Forward destinations">
          {(groups.isLoading || conversations.isLoading) ? <div className="grid place-items-center py-8"><Loader2 className="animate-spin text-gold" aria-label="Loading destinations" /></div>
            : (groups.isError || conversations.isError) ? <p className="py-6 text-center text-sm text-destructive">Couldn't load destinations. Close and try again.</p>
            : !filtered.length ? <p className="py-6 text-center text-sm text-muted-foreground">No other destinations found.</p>
            : filtered.map((destination) => (
              <button key={destination.key} type="button" onClick={() => setSelected(destination.key)} className={cn("flex w-full items-center gap-3 rounded-lg border border-transparent p-3 text-left hover:bg-accent", selected === destination.key && "border-gold bg-gold-soft")} aria-pressed={selected === destination.key}>
                {destination.kind === "group" ? <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Users className="size-5" /></span> : <UserAvatar path={destination.avatar} name={destination.name} size="md" />}
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{destination.name}</span><span className="block truncate text-xs text-muted-foreground">{destination.detail}</span></span>
                {destination.unread && <span className="shrink-0 text-xs text-gold">{destination.unread}</span>}
              </button>
            ))}
        </div>
        <Button className="w-full" disabled={!chosen || mutation.isPending} onClick={() => { if (chosen) mutation.mutate(chosen); }}>
          {mutation.isPending ? <Loader2 className="animate-spin" /> : <Forward />}{mutation.isPending ? "Forwarding…" : chosen ? `Forward to ${chosen.name}` : "Choose a destination"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
