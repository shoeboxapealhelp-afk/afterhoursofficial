import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { devNourStatus, devSetNourArchived } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

/** Archive or reopen the NourGroup quiz. Archiving upgrades Nour badges to Mythic. */
export function NourTool() {
  const { run, busy } = useDevAction();
  const [archived, setArchived] = useState<boolean | null>(null);

  useEffect(() => {
    run((token) => devNourStatus({ data: { token } })).then((r) => r && setArchived(r.archived));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async () => {
    const next = !archived;
    const r = await run(
      (token) => devSetNourArchived({ data: { token, archived: next } }),
      next ? "NourGroup archived — badges upgraded to Mythic" : "NourGroup reopened",
    );
    if (r) setArchived(next);
  };

  return (
    <div className="space-y-4 pt-3">
      <div className="rounded-lg border p-4">
        <p className="font-medium">NourGroup quiz</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {archived === null
            ? "Loading status…"
            : archived
              ? "Archived. The quiz is hidden from members and shown to you as “Archived Nour Group”. Existing Nour badges are Mythic."
              : "Live. Members can take the quiz once and earn a Rare Nour badge."}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Archiving hides the quiz from non-developers, blocks new attempts, and upgrades all Nour badges to Mythic rarity. Reopening restores them to Rare.
        </p>
        <Button
          className="mt-3"
          size="sm"
          variant={archived ? "quiet" : "gold"}
          disabled={busy || archived === null}
          onClick={toggle}
        >
          {busy ? <Loader2 className="animate-spin" /> : archived ? <ArchiveRestore /> : <Archive />}
          {archived ? "Reopen quiz" : "Archive quiz"}
        </Button>
      </div>
    </div>
  );
}
