import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GIF_RE = /^https:\/\/media[0-9]*\.giphy\.com\/[^\s"'<>]+$/;

export type GifResult = { id: string; url: string; preview: string; title: string };

/** Searches Giphy server-side so the API key never reaches the browser. */
export const searchGifs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { q?: string }) => ({ q: String(i?.q ?? "").slice(0, 60) }))
  .handler(async ({ data }): Promise<{ configured: boolean; results: GifResult[]; error?: string }> => {
    const key = process.env["GIPHY_API_KEY"];
    if (!key) return { configured: false, results: [] };
    const base = data.q.trim() ? "https://api.giphy.com/v1/gifs/search" : "https://api.giphy.com/v1/gifs/trending";
    const url = `${base}?api_key=${encodeURIComponent(key)}&limit=24&rating=pg-13${data.q.trim() ? `&q=${encodeURIComponent(data.q.trim())}` : ""}`;
    try {
      const res = await fetch(url);
      if (!res.ok) return { configured: true, results: [], error: "The GIF service is unavailable right now." };
      const json = (await res.json()) as {
        data: { id: string; title: string; images: { fixed_height?: { url: string }; fixed_height_small?: { url: string } } }[];
      };
      const results = json.data
        .map((g) => {
          const full = g.images.fixed_height?.url?.split("?")[0] ?? "";
          const prev = g.images.fixed_height_small?.url?.split("?")[0] ?? full;
          return { id: g.id, url: full, preview: prev, title: g.title };
        })
        .filter((g) => GIF_RE.test(g.url) && GIF_RE.test(g.preview));
      return { configured: true, results };
    } catch {
      return { configured: true, results: [], error: "The GIF service is unavailable right now." };
    }
  });
