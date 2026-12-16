import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/UserAvatar";
import { useIsPremium, type Profile } from "@/lib/auth";
import { errMsg } from "@/lib/data";
import { cn } from "@/lib/utils";
import { completeProfileSetup } from "@/lib/profiles.functions";
import { SIGNUP_PROFILE_KEY } from "@/lib/auth";

export const ACCENTS = [
  { id: "gold", label: "Gold", premium: false, swatch: "oklch(0.78 0.11 80)" },
  { id: "cream", label: "Cream", premium: false, swatch: "oklch(0.86 0.04 85)" },
  { id: "slate", label: "Slate", premium: false, swatch: "oklch(0.7 0.02 250)" },
  { id: "rose", label: "Rose", premium: true, swatch: "oklch(0.72 0.11 15)" },
  { id: "emerald", label: "Emerald", premium: true, swatch: "oklch(0.72 0.11 160)" },
  { id: "sapphire", label: "Sapphire", premium: true, swatch: "oklch(0.7 0.11 250)" },
];

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function ProfileEditor({ profile, submitLabel, onSaved, extra, completeOnboarding }: {
  profile: Profile;
  submitLabel: string;
  onSaved?: () => void;
  extra?: React.ReactNode;
  completeOnboarding?: boolean;
}) {
  const qc = useQueryClient();
  const completeSetup = useServerFn(completeProfileSetup);
  const setupMutation = useMutation({ mutationFn: completeSetup });
  const { data: premium } = useIsPremium(profile.id);
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio);
  const [accent, setAccent] = useState(profile.accent_color);
  const [avatarPath, setAvatarPath] = useState(profile.avatar_path);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!completeOnboarding) return;
    try {
      const saved = JSON.parse(localStorage.getItem(SIGNUP_PROFILE_KEY) ?? "null") as { username?: string; displayName?: string } | null;
      if (saved?.username && /^[A-Za-z0-9_]{3,24}$/.test(saved.username)) setUsername(saved.username);
      if (saved?.displayName?.trim()) setDisplayName(saved.displayName.slice(0, 40));
    } catch {
      // Ignore unavailable storage or malformed pre-fill and keep the generated values.
    }
  }, [completeOnboarding]);

  async function upload(file: File) {
    setError(null);
    if (!TYPES.includes(file.type)) return setError("Use a JPG, PNG, WebP or GIF image.");
    if (file.size > MAX_BYTES) return setError("Images must be 10 MB or smaller.");
    setUploading(true);
    const ext = file.type.split("/")[1];
    const path = `${profile.id}/avatar-${Date.now()}.${ext}`;
    const { error: e } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false });
    setUploading(false);
    if (e) return setError(errMsg(e, "Upload failed. Try again."));
    setAvatarPath(path);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    const name = displayName.trim();
    if (!name || name.length > 40) return setError("Display name must be 1–40 characters.");
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return setError("Username must use 3–24 letters, numbers or underscores.");
    if (bio.length > 300) return setError("Bio can be up to 300 characters.");
    setSaving(true);
    try {
      if (completeOnboarding) {
        await setupMutation.mutateAsync({ data: { username, displayName: name, bio: bio.trim(), accentColor: accent, avatarPath } });
        try { localStorage.removeItem(SIGNUP_PROFILE_KEY); } catch { /* storage unavailable */ }
      } else {
        const { error: saveError } = await supabase
          .from("profiles")
          .update({ display_name: name, bio: bio.trim(), accent_color: accent, avatar_path: avatarPath })
          .eq("id", profile.id);
        if (saveError) throw saveError;
      }
      if (profile.avatar_path && profile.avatar_path !== avatarPath) {
        const { error: removeError } = await supabase.storage.from("avatars").remove([profile.avatar_path]);
        if (removeError) toast.error("Profile saved, but the previous photo could not be removed.");
      }
      await qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["profiles"] });
      toast.success("Profile saved");
      onSaved?.();
    } catch (caught) {
      setError(errMsg(caught, "Couldn't save your profile. Try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      <div className="flex items-center gap-4">
        <UserAvatar path={avatarPath} name={displayName} size="lg" />
        <div className="space-y-1">
          <input ref={fileRef} type="file" accept={TYPES.join(",")} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} aria-label="Upload profile picture" />
          <Button type="button" variant="quiet" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="animate-spin" /> : <Camera />} {avatarPath ? "Change photo" : "Upload photo"}
          </Button>
          {avatarPath && <Button type="button" variant="ghost" size="sm" onClick={() => setAvatarPath(null)}>Remove</Button>}
          <p className="text-xs text-muted-foreground">JPG, PNG, WebP or GIF, up to 10 MB.</p>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pe-name">Display name</Label>
        <Input id="pe-name" value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pe-username">Username</Label>
        {completeOnboarding ? (
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">@</span>
            <Input id="pe-username" className="pl-7" autoComplete="username" value={username} maxLength={24} onChange={(event) => setUsername(event.target.value.trim())} />
          </div>
        ) : (
          <p className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground">@{profile.username} <span className="text-xs">(request a change in Settings)</span></p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pe-bio">Bio</Label>
        <Textarea id="pe-bio" rows={3} maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A line or two about you (optional)" />
        <p className="text-right text-xs text-muted-foreground">{bio.length}/300</p>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Accent colour</legend>
        <div className="flex flex-wrap gap-2">
          {ACCENTS.map((a) => {
            const locked = a.premium && !premium;
            return (
              <button
                key={a.id}
                type="button"
                disabled={locked}
                aria-pressed={accent === a.id}
                onClick={() => setAccent(a.id)}
                title={locked ? "Premium colour" : a.label}
                className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition", accent === a.id ? "border-foreground" : "border-border hover:border-gold/60", locked && "cursor-not-allowed opacity-50")}
              >
                <span className="size-3.5 rounded-full" style={{ background: a.swatch }} aria-hidden />
                {a.label}
                {locked && <Lock className="size-3" aria-label="Premium only" />}
              </button>
            );
          })}
        </div>
        {!premium && <p className="text-xs text-muted-foreground">Rose, Emerald and Sapphire are Premium colours.</p>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="gold" disabled={saving || uploading}>
          {saving && <Loader2 className="animate-spin" />} {submitLabel}
        </Button>
        {extra}
      </div>
    </form>
  );
}
