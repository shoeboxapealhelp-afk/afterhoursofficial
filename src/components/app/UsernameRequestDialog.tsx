import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/data";

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function UsernameRequestDialog({ uid, current }: { uid: string; current: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const clean = name.trim().toLowerCase().replace(/^@/, "");
  const valid = USERNAME_RE.test(clean) && clean !== current;
  const submit = async () => {
    setBusy(true);
    const { error } = await supabase.from("reports").insert({ reporter_id: uid, reported_id: uid, category: "username_change", requested_username: clean, details: why.trim() });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Request sent — moderators will review it.");
    setOpen(false); setName(""); setWhy("");
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="link" size="sm" className="h-auto p-0 text-xs">Request username change</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Request a new username</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="new_username" aria-label="New username" maxLength={21} />
          <p className="text-xs text-muted-foreground">3–20 lowercase letters, numbers or underscores.</p>
          <Textarea value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why do you want to change it? (optional)" maxLength={500} />
          <Button className="w-full" disabled={!valid || busy} onClick={submit}>Send request</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
