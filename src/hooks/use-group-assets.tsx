import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useGroupAssets(groupId: string, iconPath: string | null, bannerPath: string | null, boostCount: number) {
  return useQuery({
    queryKey: ["group-assets", groupId, iconPath, bannerPath, boostCount >= 5],
    enabled: boostCount >= 5 && !!(iconPath || bannerPath),
    refetchInterval: 4 * 60_000,
    queryFn: async () => {
      const sign = async (path: string | null) => {
        if (!path) return null;
        const { data, error } = await supabase.storage.from("group-public-media").createSignedUrl(path, 300);
        if (error) throw error;
        return data.signedUrl;
      };
      return { icon: await sign(iconPath), banner: await sign(bannerPath) };
    },
  });
}

export function GroupIcon({ url, name, className = "size-8" }: { url?: string | null | undefined; name: string; className?: string }) {
  if (!url) return <span className={`grid shrink-0 place-items-center rounded-lg bg-gold-soft font-display text-gold ${className}`} aria-hidden>{name.slice(0, 1).toUpperCase()}</span>;
  return <img src={url} alt="" width={64} height={64} className={`shrink-0 rounded-lg object-cover ${className}`} />;
}
