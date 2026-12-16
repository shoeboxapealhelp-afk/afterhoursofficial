import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { devAnnouncements, devSaveAnnouncement } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

type A = Awaited<ReturnType<typeof devAnnouncements>>[number];

export function AnnouncementsTool() {
  const { run, busy } = useDevAction();
  const [rows, setRows] = useState<A[] | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [publish, setPublish] = useState(true);
  const load = () => run((token) => devAnnouncements({ data: { token } })).then((r) => r && setRows(r));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-5 pt-3">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await run((token) => devSaveAnnouncement({ data: { token, title, body, published: publish } }), publish ? "Announcement published" : "Draft saved");
          if (r) { setTitle(""); setBody(""); load(); }
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="ann-title">Title</Label>
          <Input id="ann-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ann-body">Message</Label>
          <Textarea id="ann-body" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={publish} onCheckedChange={setPublish} aria-label="Publish immediately" /> Publish immediately
          </label>
          <Button type="submit" variant="gold" size="sm" disabled={busy || !title.trim() || !body.trim()}>Save</Button>
        </div>
      </form>
      <ul className="space-y-2">
        {rows?.length === 0 && <li className="text-sm text-muted-foreground">No announcements yet.</li>}
        {rows?.map((a) => (
          <li key={a.id} className="rounded-lg border p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{a.title}</span>
              <Button size="sm" variant="ghost" disabled={busy}
                onClick={async () => { if (await run((token) => devSaveAnnouncement({ data: { token, id: a.id, published: !a.published } }), a.published ? "Unpublished" : "Published")) load(); }}>
                {a.published ? "Unpublish" : "Publish"}
              </Button>
            </div>
            <p className="mt-1 line-clamp-2 text-muted-foreground">{a.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">{a.published ? "Published" : "Draft"} · {format(new Date(a.created_at), "PP p")}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
