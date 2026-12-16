import { useQuery } from "@tanstack/react-query";
import { Award, Crown, Handshake, HeartHandshake, Rocket, Sparkles, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";

export type BadgeInfo = {
  id: string;
  name: string;
  description: string;
  tone: string;
  rarity: string;
  icon: string;
  granted_at?: string;
};

export function useUserBadges(userId?: string) {
  return useQuery({
    queryKey: ["user-badges", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_badges")
        .select("granted_at, badges(id,name,description,tone,rarity,icon)")
        .eq("user_id", userId!);
      if (error) throw error;
      return (data ?? [])
        .map((r) => ({ ...(r.badges as Omit<BadgeInfo, "granted_at">), granted_at: r.granted_at }))
        .filter((b) => b.id) as BadgeInfo[];
    },
  });
}

const ICONS: Record<string, LucideIcon> = {
  award: Award,
  sparkles: Sparkles,
  crown: Crown,
  heart: HeartHandshake,
  rocket: Rocket,
  handshake: Handshake,
};

const PLACE_LABEL: Record<number, string> = { 1: "1st place", 2: "2nd place", 3: "3rd place" };

/** Current podium place of a partnered owner; null once knocked off the podium. */
export function usePartnerRank(userId?: string, enabled = true) {
  return useQuery({
    queryKey: ["partner-rank", userId],
    enabled: !!userId && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_rank", { _user: userId! });
      if (error) throw error;
      return (data as number | null) ?? null;
    },
  });
}

type RarityStyle = { label: string; chip: string; card: string };
export const RARITY: Record<string, RarityStyle> = {
  common: { label: "Common", chip: "border-border bg-muted text-muted-foreground", card: "badge-gradient-common" },
  rare: { label: "Rare", chip: "border-gold/40 bg-gold-soft text-gold", card: "badge-gradient-rare" },
  mythic: { label: "Mythic", chip: "border-[oklch(0.65_0.18_300/50%)] bg-[oklch(0.65_0.18_300/12%)] text-[oklch(0.75_0.15_300)]", card: "badge-gradient-mythic" },
  exotic: { label: "Exotic", chip: "border-gold/60 bg-gold-soft text-gold", card: "badge-gradient-exotic" },
};
const DEFAULT_RARITY: RarityStyle = RARITY["common"] as RarityStyle;

export function tenureLevel(grantedAt?: string): string {
  if (!grantedAt) return "Newbie";
  const days = (Date.now() - new Date(grantedAt).getTime()) / 86_400_000;
  if (days < 30) return "Newbie";
  if (days < 90) return "Adept";
  if (days < 180) return "Veteran";
  return "Elder";
}

/** Compact icon badge; hover or focus expands a rich card with rarity, tenure and description. */
export function BadgeIcon({ badge, rank }: { badge: BadgeInfo; rank?: number | null }) {
  const isPartner = badge.id === "partner_owner";
  const Icon = ICONS[badge.icon] ?? Award;
  const r = RARITY[badge.rarity] ?? DEFAULT_RARITY;
  return (
    <HoverCard openDelay={120} closeDelay={80}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          aria-label={`${badge.name} badge, ${r.label} rarity`}
          className={cn(
            "grid size-8 cursor-default place-items-center rounded-full border transition hover:scale-110 focus-visible:scale-110 focus-visible:outline-none",
            r.chip,
            isPartner && rank ? `partner-badge partner-rank-${rank}` : null,
          )}
        >
          <Icon className="size-4" aria-hidden />
        </button>
      </HoverCardTrigger>
      <HoverCardContent
        side="top"
        collisionPadding={12}
        className={cn("w-56 overflow-hidden border p-3 shadow-[var(--shadow-lift)]", r.card)}
      >
        <span className="relative block">
          <span className="flex items-center gap-2">
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="font-display text-sm font-semibold">{badge.name}</span>
          </span>
          <span className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
            <span className="rounded-full bg-background/60 px-2 py-0.5">{r.label}</span>
            <span className="rounded-full bg-background/60 px-2 py-0.5">{tenureLevel(badge.granted_at)}</span>
            {isPartner ? (
              <span className="rounded-full bg-background/60 px-2 py-0.5">{rank ? PLACE_LABEL[rank] : "Off podium"}</span>
            ) : null}
          </span>
          <span className="mt-2 block text-xs leading-snug opacity-90">{badge.description}</span>
        </span>
      </HoverCardContent>
    </HoverCard>
  );
}

/** Kept for contexts that still need a labelled pill (e.g. quiz result screen). */
export function BadgePill({ name, description, tone }: { name: string; description?: string; tone?: string }) {
  return (
    <span
      title={description}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tone === "green"
          ? "border-success/40 bg-success/10 text-success"
          : tone === "slate"
            ? "border-border bg-muted text-muted-foreground"
            : tone === "cream"
              ? "border-border bg-secondary text-foreground"
              : "border-gold/40 bg-gold-soft text-gold",
      )}
    >
      <Award className="size-3" aria-hidden />
      {name}
    </span>
  );
}

export function BadgeList({ userId, className }: { userId?: string | undefined; className?: string | undefined }) {
  const { data } = useUserBadges(userId);
  const hasPartner = !!data?.some((b) => b.id === "partner_owner");
  const { data: rank } = usePartnerRank(userId, hasPartner);
  if (!data?.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {data.map((b) => (
        <BadgeIcon key={b.id} badge={b} rank={rank ?? null} />
      ))}
    </div>
  );
}
