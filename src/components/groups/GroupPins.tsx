import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pin, PinOff, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { messagePreview } from "@/lib/chat-message";

export function useGroupPins(groupId: string, enabled = true) {
  return useQuery({
    queryKey: ["group-pins", groupId],
    enabled: !!groupId && enabled,
    queryFn: async () => {
      const { data: pins, error } = await supabase.from("group_pins").select("message_id,created_at").eq("group_id", groupId).order("created_at", { ascending: false });
      if (error) throw error;
      const ids = (pins ?? []).map((pin) => pin.message_id);
      const { data: messages, error: messageError } = ids.length ? await supabase.from("group_messages").select("id,body,gif_url,image_paths,coin_amount").in("id", ids) : { data: [], error: null };
      if (messageError) throw messageError;
      return (pins ?? []).flatMap((pin) => {
        const message = (messages ?? []).find((item) => item.id === pin.message_id);
        return message ? [{ ...pin, preview: messagePreview({ ...message, coin_amount: message.coin_amount ?? null }) }] : [];
      });
    },
  });
}

export function GroupPins({ groupId, canManage, onJump }: { groupId: string; canManage: boolean; onJump: (id: string) => void }) {
  const pins = useGroupPins(groupId);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  if (!pins.data?.length) return null;
  const unpin = async (messageId: string) => {
    const { error } = await supabase.rpc("unpin_group_message", { _group: groupId, _message: messageId });
    if (error) toast.error(error.message);
    else void qc.invalidateQueries({ queryKey: ["group-pins", groupId] });
  };
  return <div className="border-b bg-gold-soft px-3 py-2"><div className="flex items-center gap-2"><Pin className="size-4 text-gold" /><button type="button" className="min-w-0 flex-1 truncate text-left text-xs font-medium" onClick={() => setOpen((current) => !current)}>{pins.data.length} pinned {pins.data.length === 1 ? "message" : "messages"} · {pins.data[0]?.preview}</button><Button variant="ghost" size="icon" className="size-7" aria-label={open ? "Hide pinned messages" : "Show pinned messages"} onClick={() => setOpen((current) => !current)}><X className={open ? "size-4" : "hidden"} /><Pin className={open ? "hidden" : "size-4"} /></Button></div>{open && <ul className="mt-2 space-y-1">{pins.data.map((pin) => <li key={pin.message_id} className="flex items-center gap-1 rounded bg-background/70 px-2 py-1"><button type="button" className="min-w-0 flex-1 truncate text-left text-xs" onClick={() => onJump(pin.message_id)}>{pin.preview}</button>{canManage && <Button variant="ghost" size="icon" className="size-6" aria-label="Unpin message" onClick={() => void unpin(pin.message_id)}><PinOff className="size-3" /></Button>}</li>)}</ul>}</div>;
}
