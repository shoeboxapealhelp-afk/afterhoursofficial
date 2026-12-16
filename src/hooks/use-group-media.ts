import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useGroupMedia(groupId: string, boostCount: number) {
  return useQuery({
    queryKey: ["group-media-urls", groupId, boostCount],
    enabled: !!groupId && boostCount >= 2,
    refetchInterval: 240000,
    queryFn: async () => {
      const { data, error } = await supabase.from("group_media").select("*").eq("group_id", groupId).maybeSingle();
      if (error) throw error;
      const sign = async (bucket: string, path: string | null | undefined) => {
        if (!path) return null;
        const { data: signed, error: signError } = await supabase.storage.from(bucket).createSignedUrl(path, 300);
        if (signError) throw signError;
        return signed.signedUrl;
      };
      const entry = boostCount >= 3 ? await sign("group-sounds", data?.entry_sound_path ?? data?.sound_path) : null;
      const exit = boostCount >= 3 ? await sign("group-sounds", data?.exit_sound_path) : null;
      return { background: await sign("group-backgrounds", data?.background_path), sound: entry, entry, exit };
    },
  });
}
