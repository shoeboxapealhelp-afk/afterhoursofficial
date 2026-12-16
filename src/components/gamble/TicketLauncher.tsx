import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Coins, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMyProfile } from "@/lib/auth";
import { openArcadeTicket } from "@/lib/gamble/arcade.functions";
import { CHIP_TIERS, KIND_LABEL, type NewTicketKind } from "@/lib/gamble/rules";
import { formatChips } from "@/lib/gamble/chips";

export function TicketLauncher({ kind, label, disabled = false, disabledReason = "", arcade = false }: { kind: NewTicketKind; label: string; disabled?: boolean; disabledReason?: string; arcade?: boolean }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number>(1_000_000);
  const [username, setUsername] = useState("");
  const [subject, setSubject] = useState(KIND_LABEL[kind]);
  const { data: profile } = useMyProfile();
  const submit = useServerFn(openArcadeTicket);
  const qc = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    if (profile?.username) setUsername((current) => current || profile.username);
  }, [profile?.username]);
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
            <DialogDescription>{kind === "chips" ? "Request free website-only play coins. Use your AfterHours username; no Minecraft IGN, Donut SMP money or real payment is involved." : "Open a private room with AfterHours Moderation. Chat and attach pictures after opening your ticket."}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate({ data: { kind, amount: kind === "chips" ? amount : 0, ign: kind === "chips" ? username : "", subject } }); }}>
            {kind === "chips" && <>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Coin request amount">
                {CHIP_TIERS.map((tier) => <Button key={tier} type="button" variant={amount === tier ? "default" : "outline"} aria-pressed={amount === tier} onClick={() => setAmount(tier)}>{formatChips(tier)} coins</Button>)}
              </div>
              <div className="space-y-2"><Label htmlFor="website-username">Your website username</Label><Input id="website-username" value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" autoComplete="username" required /></div>
              <p className="rounded-lg bg-gold-soft p-3 text-sm font-medium">This is only a request for website play coins. It does not connect to Donut SMP or any external balance.</p>
            </>}
            <div className="space-y-2"><Label htmlFor={`ticket-subject-${kind}`}>Ticket subject</Label><Input id={`ticket-subject-${kind}`} value={subject} onChange={(event) => setSubject(event.target.value)} minLength={3} maxLength={200} required /></div>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Opening…" : "Open ticket"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
