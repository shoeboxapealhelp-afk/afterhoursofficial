import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Coins, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openArcadeTicket } from "@/lib/gamble/arcade.functions";
import { CHIP_TIERS, KIND_LABEL, type TicketKind } from "@/lib/gamble/rules";
import { formatChips } from "@/lib/gamble/chips";

export function TicketLauncher({ kind, label, disabled = false, disabledReason = "", arcade = false }: { kind: TicketKind; label: string; disabled?: boolean; disabledReason?: string; arcade?: boolean }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number>(1_000_000);
  const [ign, setIgn] = useState("");
  const [subject, setSubject] = useState(KIND_LABEL[kind]);
  const submit = useServerFn(openArcadeTicket);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: submit,
    onSuccess: async (id) => {
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ["arcade"] });
      await navigate({ to: "/tickets", search: { id } });
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <div>
        <Button type="button" disabled={disabled} className={arcade ? "arcade-button" : ""} onClick={() => setOpen(true)}>
          {kind === "chips" ? <Coins aria-hidden /> : <Ticket aria-hidden />}{label}
        </Button>
        {disabled && disabledReason && <p className="mt-2 max-w-sm text-xs font-semibold" role="note">{disabledReason}</p>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{KIND_LABEL[kind]}</DialogTitle>
            <DialogDescription>Free fictional play chips only. No money, server coins or Minecraft items are exchanged. Chat and attach pictures after opening your ticket.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate({ data: { kind, amount: kind === "chips" ? amount : 0, ign: kind === "chips" ? ign : "", subject } }); }}>
            {kind === "chips" && <>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Chip request amount">
                {CHIP_TIERS.map((tier) => <Button key={tier} type="button" variant={amount === tier ? "default" : "outline"} aria-pressed={amount === tier} onClick={() => setAmount(tier)}>{formatChips(tier)} coins</Button>)}
              </div>
              <div className="space-y-2"><Label htmlFor="minecraft-ign">Pls write your Minecraft username</Label><Input id="minecraft-ign" value={ign} onChange={(event) => setIgn(event.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" autoComplete="off" required /></div>
              <p className="rounded-lg bg-gold-soft p-3 text-sm font-medium">Upload proof of having Coconut coins 🥥 in the ticket chat after it opens. PNG, JPG, WebP or GIF, up to 100MB each.</p>
            </>}
            {kind === "debt" && <p className="text-sm">Staff can clear your fictional chip debt after reviewing your ticket. You do not owe any real payment or Minecraft items.</p>}
            {kind === "cashout" && <p className="text-sm">Your pending win is reserved in this ticket. Payment Complete banks it as playable chips; Payment Incomplete returns it to your pending winnings.</p>}
            {kind === "report" && <p className="text-sm">Use this private room to report an arcade or ticket issue to AfterHours Moderation.</p>}
            <div className="space-y-2"><Label htmlFor={`ticket-subject-${kind}`}>Ticket subject</Label><Input id={`ticket-subject-${kind}`} value={subject} onChange={(event) => setSubject(event.target.value)} minLength={3} maxLength={200} required /></div>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Opening…" : "Open ticket"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
