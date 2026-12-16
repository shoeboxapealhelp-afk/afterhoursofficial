import { GroupPerksEditor } from "./GroupPerksEditor";
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Settings2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORIES, errMsg, type Group } from "@/lib/data";

export function GroupSettingsDialog({ g, hasPassword, onSaved }: { g: Group; hasPassword: boolean; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(g.name);
  const [description, setDescription] = useState(g.description);
  const [category, setCategory] = useState(g.category);
  const [visibility, setVisibility] = useState(g.visibility);
  const [password, setPassword] = useState("");
  const [clearPw, setClearPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const reset = (next: boolean) => {
    setOpen(next);
    if (next) { setName(g.name); setDescription(g.description); setCategory(g.category); setVisibility(g.visibility); setPassword(""); setClearPw(false); setErr(null); }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setErr(null);
    const { error } = await supabase.rpc("update_group", { _gid: g.id, _name: name, _description: description, _category: category, _visibility: visibility, _password: password, _clear_password: clearPw });
    setSaving(false);
    if (error) { setErr(errMsg(error)); return; }
    toast.success("Room updated"); setOpen(false); onSaved();
  };
  const del = async () => {
    setDeleting(true);
    const { error } = await supabase.rpc("delete_group", { _gid: g.id, _confirm_name: confirmName });
    setDeleting(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`${g.name} was deleted`);
    qc.invalidateQueries({ queryKey: ["my-groups"] });
    navigate({ to: "/groups" });
  };
  return (
    <>
      <Dialog open={open} onOpenChange={reset}>
        <DialogTrigger asChild><Button variant="outline" className="w-full"><Settings2 />Edit room</Button></DialogTrigger>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader><DialogTitle className="font-display text-2xl">Manage {g.name}</DialogTitle><DialogDescription>Room identity, access and boost customization · <span className="font-mono">#{g.custom_id}</span></DialogDescription></DialogHeader>
          <Tabs defaultValue="general" className="mt-2">
            <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="general"><Settings2 className="mr-2 size-4" />General</TabsTrigger><TabsTrigger value="perks"><Sparkles className="mr-2 size-4" />Perks & customization</TabsTrigger></TabsList>
            <TabsContent value="general" className="pt-4">
              <form onSubmit={save} className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="eg-name">Name</Label><Input id="eg-name" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div><div className="space-y-1.5"><Label htmlFor="eg-cat">Category</Label><Select value={category} onValueChange={setCategory}><SelectTrigger id="eg-cat" className="capitalize"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent></Select></div></div>
                <div className="space-y-1.5"><Label htmlFor="eg-desc">Description</Label><Textarea id="eg-desc" rows={4} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
                <div className="grid gap-5 rounded-xl border bg-surface-1 p-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="eg-vis">Who can find this room?</Label><Select value={visibility} onValueChange={setVisibility}><SelectTrigger id="eg-vis"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="public">Public — listed in Discover</SelectItem><SelectItem value="private">Private — invite link only</SelectItem></SelectContent></Select></div>{visibility === "public" ? <div className="space-y-1.5"><Label htmlFor="eg-pw">{hasPassword ? "New password (blank keeps current)" : "Room password (optional)"}</Label><Input id="eg-pw" type="password" minLength={4} value={password} disabled={clearPw} onChange={(e) => setPassword(e.target.value)} />{hasPassword && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={clearPw} onChange={(e) => setClearPw(e.target.checked)} />Remove password</label>}</div> : <p className="self-center text-sm text-muted-foreground">Only people with the exact invite link can join.</p>}</div>
                {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
                <DialogFooter className="gap-2 sm:justify-between"><Button type="button" variant="ghost" className="text-destructive" onClick={() => { setConfirmName(""); setDelOpen(true); }}><Trash2 />Delete room</Button><Button type="submit" variant="gold" disabled={saving}>{saving && <Loader2 className="animate-spin" />}Save changes</Button></DialogFooter>
              </form>
            </TabsContent>
            <TabsContent value="perks" className="pt-4"><GroupPerksEditor g={g} onSaved={onSaved} /></TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
      <Dialog open={delOpen} onOpenChange={setDelOpen}><DialogContent><DialogHeader><DialogTitle>Delete {g.name}?</DialogTitle><DialogDescription>This permanently removes the room, its members and all of its messages. This can't be undone.</DialogDescription></DialogHeader><div className="space-y-1.5"><Label htmlFor="del-name">Type <span className="font-medium text-foreground">{g.name}</span> to confirm</Label><Input id="del-name" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" /></div><DialogFooter><Button variant="outline" onClick={() => setDelOpen(false)}>Cancel</Button><Button variant="destructive" disabled={deleting || confirmName.trim() !== g.name} onClick={del}>{deleting && <Loader2 className="animate-spin" />}Delete forever</Button></DialogFooter></DialogContent></Dialog>
    </>
  );
}
