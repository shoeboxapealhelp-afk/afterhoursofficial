import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Empty, Page, PageHeader } from "@/components/app/AppShell";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dev-logs")({
  head: () => ({
    meta: [
      { title: "Dev Logs — AfterHours" },
      { name: "description", content: "Every AfterHours patch note and announcement in one searchable place." },
      { property: "og:title", content: "Dev Logs — AfterHours" },
      { property: "og:description", content: "Searchable archive of AfterHours patch notes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DevLogs,
});

function category(title: string) {
  return /^patch\s/i.test(title) ? "Patch" : "Announcement";
}

function DevLogs() {
  const [q, setQ] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["dev-logs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("announcements").select("id,title,body,created_at").eq("published", true).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const term = q.trim().toLowerCase();
  const list = (data ?? []).filter((a) => !term || a.title.toLowerCase().includes(term) || a.body.toLowerCase().includes(term));
  const reopen = async (id: string) => {
    await supabase.from("announcement_reads").delete().eq("announcement_id", id);
    location.reload();
  };
  return (
    <Page>
      <PageHeader title="Dev Logs" subtitle="Patch notes and announcements, newest first." />
      <Input placeholder="Search patch notes…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search patch notes" />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p>
        : error ? <p className="text-sm text-destructive">Couldn't load dev logs.</p>
        : list.length === 0 ? <Empty title="Nothing found" body={term ? "Try another search." : "No patch notes yet."} />
        : (
          <ul className="space-y-4">
            {list.map((a) => (
              <li key={a.id} className="rounded-xl border bg-card p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">{category(a.title)}</span>
                  <time dateTime={a.created_at}>{new Date(a.created_at).toLocaleDateString()}</time>
                </div>
                <h2 className="mt-2 text-lg font-semibold">{a.title}</h2>
                <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{a.body}</p>
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => reopen(a.id)}>Show popup again</Button>
              </li>
            ))}
          </ul>
        )}
    </Page>
  );
}
