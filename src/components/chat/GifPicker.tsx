import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { searchGifs } from "@/lib/gif.functions";

export function GifPicker({ onPick }: { onPick: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const fn = useServerFn(searchGifs);
  useEffect(() => {
    const timeout = window.setTimeout(() => setTerm(q.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [q]);
  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: ["gifs", term],
    enabled: open,
    staleTime: 60_000,
    queryFn: () => fn({ data: { q: term } }),
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="px-2 text-xs font-semibold" aria-label="Insert GIF">
          GIF
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-3" align="start" side="top">
        <div className="mb-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search GIFs" aria-label="Search GIFs" />
        </div>
        <div className="h-64 overflow-y-auto">
          {isLoading || (isFetching && !data) ? (
            <div className="grid grid-cols-2 gap-2" aria-label="Loading GIFs">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-24" />)}</div>
          ) : isError ? (
            <p className="p-2 text-sm text-muted-foreground">Couldn't load GIFs. Try again in a moment.</p>
          ) : data && !data.configured ? (
            <p className="p-2 text-sm text-muted-foreground">GIFs aren't set up yet. The site owner needs to add a Giphy key. Text and emoji still work.</p>
          ) : data?.error ? (
            <p className="p-2 text-sm text-muted-foreground">{data.error}</p>
          ) : !data?.results.length ? (
            <p className="p-2 text-sm text-muted-foreground">No GIFs found.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {data.results.map((g) => (
                <button key={g.id} type="button" className="overflow-hidden rounded-md border hover:border-gold" onClick={() => { onPick(g.url); setOpen(false); }}>
                  <img src={g.preview} alt={g.title || "GIF"} loading="lazy" className="h-24 w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <p className="mt-2 text-right text-[10px] text-muted-foreground">Powered by GIPHY</p>
      </PopoverContent>
    </Popover>
  );
}
