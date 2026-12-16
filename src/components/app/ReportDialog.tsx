import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/data";

const CATS = [
  { id: "group_behavior", label: "Behaviour in groups" },
  { id: "dm_harassment", label: "Harassment in messages" },
  { id: "spam_account", label: "Spam account" },
  { id: "inappropriate_profile", label: "Inappropriate profile" },
  { id: "other", label: "Something else" },
] as const;
const MAX_BYTES = 100 * 1024 * 1024;

export function ReportDialog({ reportedId, username, reporterId }: { reportedId: string; username: string; reporterId: string }) {
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<string>("");
  const [details, setDetails] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!cat || busy) return;
    setBusy(true);
    try {
      const paths: string[] = [];
      for (const f of files) {
        const path = `${reporterId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]/g, "_")}`;
        const { error } = await supabase.storage.from("report-evidence").upload(path, f, { contentType: f.type });
        if (error) throw error;
        paths.push(path);
      }
      const { error } = await supabase.from("reports").insert({ reporter_id: reporterId, reported_id: reportedId, category: cat, details: details.trim(), attachment_paths: paths });
      if (error) throw error;
      toast.success("Report sent. Our moderators will review it.");
      setOpen(false); setCat(""); setDetails(""); setFiles([]);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="quiet"><Flag /> Report</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Report @{username}</DialogTitle>
          <DialogDescription>Tell our moderators what happened. Reports are private.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-2" role="radiogroup" aria-label="Reason">
            {CATS.map((c) => (
              <Button key={c.id} type="button" variant={cat === c.id ? "gold" : "quiet"} className="justify-start" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                {c.label}
              </Button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="report-details">Details</Label>
            <Textarea id="report-details" rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What happened, and where?" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="report-files">Screenshots (optional, up to 100MB each)</Label>
            <input id="report-files" type="file" accept="image/*" multiple className="block w-full text-sm"
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []).slice(0, 5);
                if (list.some((f) => f.size > MAX_BYTES)) { toast.error("Each image must be 100MB or smaller."); e.target.value = ""; return; }
                setFiles(list);
              }} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="gold" onClick={submit} disabled={!cat || busy}>{busy && <Loader2 className="animate-spin" />} Send report</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
