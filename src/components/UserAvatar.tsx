import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export function useAvatarUrl(path?: string | null) {
  return useQuery({
    queryKey: ["avatar-url", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(path!, 3600);
      if (error) return null;
      return data.signedUrl;
    },
  });
}

const sizes = { xs: "size-7 text-[10px]", sm: "size-9 text-xs", md: "size-11 text-sm", lg: "size-20 text-2xl", xl: "size-28 text-3xl" };

export function UserAvatar({
  path,
  name,
  size = "sm",
  className,
}: {
  path?: string | null | undefined;
  name?: string | null | undefined;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const { data: url } = useAvatarUrl(path);
  const initials = ((name || "?").replace(/^\[[A-Z ]+\]\s*/, "") || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-2 font-display text-gold",
        sizes[size],
        className,
      )}
      aria-hidden={!name}
    >
      {url ? (
        <img src={url} alt={name ? `${name}'s avatar` : ""} className="size-full object-cover" />
      ) : (
        <span>{initials}</span>
      )}
    </span>
  );
}
