import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

const COUNTDOWN_SECONDS = 10;

// The database is the only source of truth: only the newest announcement is offered,
// and once the account confirms it, the server records it and it never shows again.
export function AnnouncementPopup() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const qc = useQueryClient();
  const key = ["announcement", "unseen", uid];
  const { data: next, refetch } = useQuery({
    queryKey: key,
    enabled: !!uid,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("next_unseen_announcement");
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  // Re-check on every page entry.
  useEffect(() => { if (uid) void refetch(); }, [pathname, uid, refetch]);

  const [remaining, setRemaining] = useState(COUNTDOWN_SECONDS);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setRemaining(COUNTDOWN_SECONDS);
    if (!next) return;
    const iv = setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(iv);
  }, [next?.id]);

  const dismiss = async () => {
    if (!next || remaining > 0 || saving) return;
    setSaving(true);
    const { error } = await supabase.rpc("mark_announcement_read", { _id: next.id });
    setSaving(false);
    if (error) { toast.error("Couldn't save that you've seen this. Please try again."); return; }
    qc.setQueryData(key, null);
    void qc.invalidateQueries({ queryKey: ["announcement"] });
  };

  return (
    <Dialog open={!!next} onOpenChange={(o) => !o && void dismiss()}>
      <DialogContent className="max-w-md border-gold/30" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => remaining > 0 && e.preventDefault()}>
        <DialogHeader>
          <p className="flex items-center gap-2 text-xs uppercase tracking-widest text-gold"><Megaphone className="size-3.5" aria-hidden />Official announcement</p>
          <DialogTitle className="font-display text-2xl">{next?.title}</DialogTitle>
          <DialogDescription className="whitespace-pre-wrap text-foreground/80">{next?.body}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="items-center gap-3">
          {remaining > 0 && <p className="text-sm text-muted-foreground" aria-live="polite">You can close this in {remaining}s</p>}
          <Button variant="gold" onClick={() => void dismiss()} disabled={remaining > 0 || saving}>
            {remaining > 0 ? `OK (${remaining})` : saving ? "Saving…" : "OK"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
