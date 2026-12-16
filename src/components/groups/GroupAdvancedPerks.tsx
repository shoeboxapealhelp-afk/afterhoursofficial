import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Music2, Palette, Plus, Shield, Trash2, Upload, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, type Group } from "@/lib/data";
import { validateGroupMedia } from "@/lib/boosts";

const COLORS = ["gold", "pink", "lavender", "cyan", "coral", "green"];

export function GroupAppearanceEditor({ g, onSaved }: { g: Group; onSaved: () => void }) {
  const [badge, setBadge] = useState(g.badge_tag);
  const [accent, setAccent] = useState(g.accent_color);
  const [busy, setBusy] = useState(false);
  const save = async (icon = g.icon_path ?? "", banner = g.banner_path ?? "") => {
    const { error } = await supabase.rpc("set_group_appearance", { _gid: g.id, _badge: badge, _accent: accent, _icon: icon, _banner: banner });
    if (error) throw error;
    onSaved();
  };
  const upload = async (file: File | undefined, kind: "icon" | "banner") => {
    if (!file || busy) return;
    if (file.size > 50 * 1024 * 1024 || !["image/gif", "image/webp", "image/png", "image/jpeg"].includes(file.type)) { toast.error("Use a GIF, WebP, PNG or JPG up to 50MB"); return; }
    setBusy(true);
    const path = `${g.id}/${kind}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
    try {
      const { error } = await supabase.storage.from("group-public-media").upload(path, file, { contentType: file.type });
      if (error) throw error;
      await save(kind === "icon" ? path : g.icon_path ?? "", kind === "banner" ? path : g.banner_path ?? "");
      toast.success(`Group ${kind} saved`);
    } catch (error) { await supabase.storage.from("group-public-media").remove([path]); toast.error(errMsg(error)); }
    finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-xl border p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Palette className="size-4 text-primary" />Group identity</h3><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="group-badge">Custom tag (Tier 1)</Label><Input id="group-badge" value={badge} maxLength={20} disabled={g.boost_count < 1} onChange={(event) => setBadge(event.target.value)} placeholder="NIGHT OWLS" /></div><div className="space-y-1"><Label>Accent color (Tier 2)</Label><Select value={accent} disabled={g.boost_count < 2} onValueChange={setAccent}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{COLORS.map((color) => <SelectItem key={color} value={color} className="capitalize">{color}</SelectItem>)}</SelectContent></Select></div></div><Button type="button" variant="outline" disabled={busy} onClick={async () => { setBusy(true); try { await save(); toast.success("Group identity saved"); } catch (error) { toast.error(errMsg(error)); } finally { setBusy(false); } }}>{busy ? <Loader2 className="animate-spin" /> : <Palette />}Save identity</Button><div className="grid gap-3 sm:grid-cols-2">{(["icon", "banner"] as const).map((kind) => <div key={kind}><Label htmlFor={`group-${kind}`} className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-sm"><Upload className="size-4" />{g[`${kind}_path`] ? `Replace animated ${kind}` : `Upload animated ${kind}`}</Label><Input id={`group-${kind}`} className="hidden" type="file" accept="image/gif,image/webp,image/png,image/jpeg" disabled={busy || g.boost_count < 5} onChange={(event) => { void upload(event.target.files?.[0], kind); event.target.value = ""; }} /><p className="mt-1 text-xs text-muted-foreground">Tier 5 · up to 50MB{g[`${kind}_path`] ? " · uploaded" : ""}</p></div>)}</div></section>;
}

export function GroupSoundEditor({ g, onSaved }: { g: Group; onSaved: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const media = useQuery({ queryKey: ["group-media", g.id], queryFn: async () => { const { data, error } = await supabase.from("group_media").select("*").eq("group_id", g.id).maybeSingle(); if (error) throw error; return data; } });
  const upload = async (file: File | undefined, kind: "entry" | "exit") => {
    if (!file || busy) return;
    setBusy(true);
    const path = `${g.id}/${crypto.randomUUID()}.mp3`;
    try {
      validateGroupMedia(file, "sound");
      const { error } = await supabase.storage.from("group-sounds").upload(path, file, { contentType: file.type });
      if (error) throw error;
      const { error: saveError } = await supabase.rpc("set_group_sound_paths", { _gid: g.id, _entry: kind === "entry" ? path : media.data?.entry_sound_path ?? "", _exit: kind === "exit" ? path : media.data?.exit_sound_path ?? "" });
      if (saveError) throw saveError;
      await qc.invalidateQueries({ queryKey: ["group-media"] });
      toast.success(`${kind === "entry" ? "Entry" : "Exit"} sound saved`);
      onSaved();
    } catch (error) { await supabase.storage.from("group-sounds").remove([path]); toast.error(errMsg(error)); }
    finally { setBusy(false); }
  };
  return <section className="space-y-3 rounded-xl border p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Volume2 className="size-4 text-primary" />Voice entry and exit sounds</h3><p className="text-xs text-muted-foreground">Tier 3 · separate MP3 clips up to 100MB. Eligible voice calls use 128kbps audio.</p><div className="grid gap-3 sm:grid-cols-2">{(["entry", "exit"] as const).map((kind) => <div key={kind}><Label htmlFor={`${kind}-sound`} className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-sm"><Upload className="size-4" />Upload {kind} sound</Label><Input id={`${kind}-sound`} className="hidden" type="file" accept="audio/mpeg,audio/mp3" disabled={busy || g.boost_count < 3} onChange={(event) => { void upload(event.target.files?.[0], kind); event.target.value = ""; }} />{media.data?.[`${kind}_sound_path`] && <p className="mt-1 text-xs text-primary">Uploaded</p>}</div>)}</div></section>;
}

export function GroupRolesEditor({ g }: { g: Group }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [color, setColor] = useState("gold");
  const [busy, setBusy] = useState(false);
  const roles = useQuery({ queryKey: ["group-custom-roles", g.id], enabled: g.boost_count >= 8, queryFn: async () => { const { data, error } = await supabase.from("group_custom_roles").select("id,name,color").eq("group_id", g.id); if (error) throw error; return data ?? []; } });
  const create = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("save_group_custom_role", { _gid: g.id, _role: null!, _name: name, _color: color });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    setName(""); toast.success("Custom role created"); await qc.invalidateQueries({ queryKey: ["group-custom-roles", g.id] });
  };
  return <section className="space-y-3 rounded-xl border p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Shield className="size-4 text-primary" />Custom roles</h3><p className="text-xs text-muted-foreground">Tier 8 · titles, colors and animated badges appear in member lists and message headers.</p><div className="grid gap-2 sm:grid-cols-[1fr_140px_auto]"><Input value={name} maxLength={24} onChange={(event) => setName(event.target.value)} placeholder="Role title" aria-label="Custom role title" /><Select value={color} onValueChange={setColor}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{COLORS.map((item) => <SelectItem key={item} value={item} className="capitalize">{item}</SelectItem>)}</SelectContent></Select><Button disabled={busy || g.boost_count < 8 || name.trim().length < 2} onClick={create}>{busy ? <Loader2 className="animate-spin" /> : <Plus />}Create</Button></div><ul className="space-y-1">{roles.data?.map((role) => <li key={role.id} className="flex items-center gap-2 rounded-lg border p-2 text-sm"><span className="custom-role-badge rounded-full bg-gold-soft px-2 py-0.5 text-gold">{role.name}</span><span className="flex-1 text-xs capitalize text-muted-foreground">{role.color}</span><Button variant="ghost" size="icon" aria-label={`Delete ${role.name}`} onClick={async () => { const { error } = await supabase.rpc("delete_group_custom_role", { _gid: g.id, _role: role.id }); if (error) toast.error(error.message); else await qc.invalidateQueries({ queryKey: ["group-custom-roles", g.id] }); }}><Trash2 className="size-4" /></Button></li>)}</ul></section>;
}

export function SoundboardEditor({ g }: { g: Group }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const clips = useQuery({ queryKey: ["group-soundboard", g.id], enabled: g.boost_count >= 10, queryFn: async () => { const { data, error } = await supabase.from("group_soundboard_clips").select("id,name,path").eq("group_id", g.id).order("created_at", { ascending: false }); if (error) throw error; return data ?? []; } });
  const upload = async () => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024 || !["audio/mpeg", "audio/mp3"].includes(file.type)) { toast.error("Choose an MP3 up to 20MB"); return; }
    setBusy(true);
    const path = `${g.id}/${crypto.randomUUID()}.mp3`;
    try {
      const { error } = await supabase.storage.from("group-soundboard").upload(path, file, { contentType: file.type });
      if (error) throw error;
      const { error: saveError } = await supabase.rpc("save_soundboard_clip", { _gid: g.id, _name: name, _path: path });
      if (saveError) throw saveError;
      setName(""); setFile(null); toast.success("Soundboard clip added"); await qc.invalidateQueries({ queryKey: ["group-soundboard", g.id] });
    } catch (error) { await supabase.storage.from("group-soundboard").remove([path]); toast.error(errMsg(error)); }
    finally { setBusy(false); }
  };
  return <section className="space-y-3 rounded-xl border p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Music2 className="size-4 text-primary" />Voice soundboard</h3><p className="text-xs text-muted-foreground">Tier 10 · members in voice can play these MP3 clips to everyone in the call.</p><div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><Input value={name} maxLength={30} onChange={(event) => setName(event.target.value)} placeholder="Clip name" aria-label="Soundboard clip name" /><Input type="file" accept="audio/mpeg,audio/mp3" aria-label="Soundboard MP3" disabled={g.boost_count < 10} onChange={(event) => setFile(event.target.files?.[0] ?? null)} /><Button disabled={busy || g.boost_count < 10 || !file || name.trim().length < 2} onClick={upload}>{busy ? <Loader2 className="animate-spin" /> : <Plus />}Add</Button></div><ul className="space-y-1">{clips.data?.map((clip) => <li key={clip.id} className="flex items-center gap-2 rounded-lg border p-2 text-sm"><Music2 className="size-4 text-primary" /><span className="flex-1">{clip.name}</span><Button variant="ghost" size="icon" aria-label={`Delete ${clip.name}`} onClick={async () => { const { error } = await supabase.rpc("delete_soundboard_clip", { _gid: g.id, _clip: clip.id }); if (error) toast.error(error.message); else await qc.invalidateQueries({ queryKey: ["group-soundboard", g.id] }); }}><Trash2 className="size-4" /></Button></li>)}</ul></section>;
}
