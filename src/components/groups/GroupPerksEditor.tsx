import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Handshake, Image, Link2, Loader2, Lock, Save, Upload, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, type Group } from "@/lib/data";
import { boostPerks, validateGroupMedia } from "@/lib/boosts";
import { PartnerMark } from "./PartnerMark";
import { GroupAppearanceEditor, GroupRolesEditor, GroupSoundEditor, SoundboardEditor } from "./GroupAdvancedPerks";

export function GroupPerksEditor({ g, onSaved }: { g: Group; onSaved: () => void }) {
  const [slug, setSlug] = useState(g.invite_slug ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const boosters = useQuery({ queryKey: ["unique-group-boosters", g.id], queryFn: async () => {
    const { count, error } = await supabase.from("group_boosts").select("user_id", { count: "exact", head: true }).eq("group_id", g.id);
    if (error) throw error;
    return count ?? 0;
  } });
  const perks = boostPerks(g.boost_count, boosters.data ?? 0);
  const activeSlug = g.invite_slug || g.custom_id;
  const media = useQuery({ queryKey: ["group-media", g.id], queryFn: async () => {
    const { data, error } = await supabase.from("group_media").select("*").eq("group_id", g.id).maybeSingle();
    if (error) throw error; return data;
  } });
  const request = useQuery({ queryKey: ["partner-request", g.id], queryFn: async () => {
    const { data, error } = await supabase.from("partner_requests").select("status").eq("group_id", g.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error; return data;
  } });
  const save = async (background = media.data?.background_path ?? "", sound = media.data?.sound_path ?? "") => {
    const { error } = await supabase.rpc("set_group_perks", { _gid: g.id, _slug: slug, _background: background, _sound: sound });
    if (error) throw error;
    await media.refetch(); onSaved();
  };
  const upload = async (file: File | undefined, kind: "background" | "sound") => {
    if (!file || busy) return;
    setBusy(true); setError("");
    const bucket = kind === "background" ? "group-backgrounds" : "group-sounds";
    const path = `${g.id}/${crypto.randomUUID()}.${kind === "sound" ? "mp3" : file.type.split("/")[1]}`;
    let uploaded = false;
    try {
      validateGroupMedia(file, kind);
      const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
      if (error) throw error; uploaded = true;
      await save(kind === "background" ? path : media.data?.background_path ?? "", kind === "sound" ? path : media.data?.sound_path ?? "");
      toast.success(kind === "background" ? "Group background saved" : "Call sound saved");
    } catch (e) { if (uploaded) await supabase.storage.from(bucket).remove([path]); setError(errMsg(e)); }
    finally { setBusy(false); }
  };
  const copyInvite = () => navigator.clipboard.writeText(`${window.location.origin}${g.invite_slug ? `/g/${activeSlug}` : `/invite/${activeSlug}`}`).then(() => toast.success("Invite link copied"), () => toast.error("Could not copy invite link"));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2" aria-label={`${g.boost_count} group boosts`}>{[{ n: 1, label: "Tag & 20 pins", on: perks.invite }, { n: 2, label: "Theme", on: perks.background }, { n: 3, label: "HD voice", on: perks.sound }, { n: 5, label: "Animation", on: perks.animatedIcon }, { n: 8, label: "Roles", on: perks.customRoles }, { n: 10, label: "Soundboard", on: perks.soundboard }].map((tier) => <div key={tier.n} className={`rounded-xl border p-3 text-center ${tier.on ? "border-primary/30 bg-primary/10" : "bg-muted/50"}`}><span className={`mx-auto grid size-6 place-items-center rounded-full text-xs font-bold ${tier.on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{tier.on ? <Check className="size-3.5" /> : tier.n}</span><p className="mt-1.5 text-xs font-medium">{tier.label}</p><p className="text-[10px] text-muted-foreground">{tier.on ? "Unlocked" : `${tier.n} ${tier.n === 1 ? "boost" : "boosts"}`}</p></div>)}</div>
      <section className="space-y-3 rounded-xl border p-4">
        <div className="flex items-center gap-2"><Link2 className="size-4 text-primary" /><h3 className="text-sm font-semibold">Invite link</h3></div>
        <div className="flex gap-2"><Input readOnly value={g.invite_slug ? `/g/${activeSlug}` : `/invite/${activeSlug}`} aria-label="Current group invite link" /><Button type="button" size="icon" variant="outline" onClick={copyInvite} aria-label="Copy invite link"><Copy /></Button></div>
        {perks.invite ? <div className="space-y-2 border-t pt-3"><Label htmlFor="invite-slug">Custom vanity link</Label><div className="flex gap-2"><Input id="invite-slug" value={slug} maxLength={40} onChange={(e) => setSlug(e.target.value.toLowerCase())} placeholder={g.custom_id} /><Button type="button" size="icon" aria-label="Save invite link" disabled={busy || media.isPending || media.isError} onClick={async () => { setBusy(true); setError(""); try { await save(); toast.success("Invite saved"); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); } }}><Save /></Button></div><p className="text-xs text-muted-foreground">Use 3–40 lowercase letters, numbers or hyphens. Clear it to use the default group ID.</p></div> : <p className="text-xs text-muted-foreground">The default link works now. One boost unlocks a custom vanity link.</p>}
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["background", "sound"] as const).map((kind) => {
          const unlocked = perks[kind];
          const path = media.data?.[kind === "background" ? "background_path" : "sound_path"];
          return <section className="space-y-3 rounded-xl border p-4" key={kind}><div className="flex items-center gap-2">{kind === "background" ? <Image className="size-4 text-primary" /> : <Volume2 className="size-4 text-primary" />}<h3 className="text-sm font-semibold">{kind === "background" ? "Group background" : "Custom call sound"}</h3></div><p className="text-xs text-muted-foreground">{kind === "background" ? "Image up to 200MB, visible to every member." : "MP3 up to 100MB, played for group calls."}</p>{unlocked ? <><Label htmlFor={`group-${kind}`} className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-5 text-sm hover:bg-accent"><Upload className="size-4" />{path ? `Replace ${kind}` : `Upload ${kind}`}</Label><Input className="hidden" type="file" id={`group-${kind}`} accept={kind === "background" ? "image/jpeg,image/png,image/gif,image/webp,image/avif" : "audio/mpeg,audio/mp3"} disabled={busy || media.isPending || media.isError} onChange={(e) => { void upload(e.target.files?.[0], kind); e.target.value = ""; }} />{path && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await save(kind === "background" ? "" : media.data?.background_path ?? "", kind === "sound" ? "" : media.data?.sound_path ?? ""); toast.success(`${kind === "background" ? "Background" : "Call sound"} removed`); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); } }}>Remove {kind}</Button>}</> : <p className="flex items-center gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground"><Lock className="size-3.5" />Unlocks at {kind === "background" ? 2 : 3} boosts.</p>}</section>;
        })}
      </div>
      <GroupAppearanceEditor g={g} onSaved={onSaved} />
      <GroupSoundEditor g={g} onSaved={onSaved} />
      <GroupRolesEditor g={g} />
      <SoundboardEditor g={g} />
      {(perks.partner || g.partnered) && <section className="rounded-xl border p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Group partnership</h3><p className="mt-1 text-xs text-muted-foreground">More than 3 different boosters · public groups only.</p></div>{g.partnered ? <PartnerMark partnered /> : <Button type="button" variant="outline" disabled={busy || request.data?.status === "pending"} onClick={async () => { setBusy(true); setError(""); const { error } = await supabase.rpc("request_group_partner", { _gid: g.id }); if (error) setError(errMsg(error)); else { toast.success("Partner request sent"); await request.refetch(); } setBusy(false); }}><Handshake />{request.data?.status === "pending" ? "Request pending" : "Request Partner"}</Button>}</div></section>}
      {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Saving group customization…</p>}
      {(error || media.isError) && <p role="alert" className="text-sm text-destructive">{error || "Could not load group media."}</p>}
    </div>
  );
}
