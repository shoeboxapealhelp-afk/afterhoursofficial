import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export function ChatImages({ paths }: { paths: string[] }) {
  const images = useQuery({
    queryKey: ["chat-images", paths],
    enabled: paths.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("chat-media").createSignedUrls(paths, 3600);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
  if (!paths.length) return null;
  return (
    <div className={cn("mt-1 grid gap-2", paths.length > 1 && "sm:grid-cols-2")} aria-label="Chat images">
      {paths.map((path, index) => {
        const url = images.data?.find((image) => image.path === path)?.signedUrl;
        return url ? (
          <a key={path} href={url} target="_blank" rel="noreferrer" aria-label={`Open chat image ${index + 1}`}>
            <img src={url} alt={`Chat attachment ${index + 1}`} width={640} height={360} loading="lazy" className="aspect-video max-h-72 w-full rounded-lg bg-muted object-contain" />
          </a>
        ) : (
          <div key={path} className="grid aspect-video w-full min-w-48 place-items-center rounded-lg bg-muted text-xs text-muted-foreground">
            {images.isError ? "Image unavailable" : "Loading image…"}
          </div>
        );
      })}
    </div>
  );
}
