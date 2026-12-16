import { GroupListTool, GroupMessageCheckerTool, PartnerRequestsTool } from "./tools/GroupTools";
import { BoostTestingTool } from "./tools/BoostTestingTool";
import { GambleLogTool } from "./tools/GambleLogTool";
import { ArcadeTicketsTool } from "./tools/ArcadeTicketsTool";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { devReports } from "@/lib/dev/dev.functions";
import { useDevAction } from "./useDevAction";
import { ReportsTool } from "./tools/ReportsTool";
import { Shield, X, LogOut } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useDevSession } from "@/lib/dev/DevSession";
import { PATCH_VERSION } from "@/lib/version";
import { UsersTool } from "./tools/UsersTool";
import { ModerationLogTool } from "./tools/ModerationLogTool";
import { MessagesTool } from "./tools/MessagesTool";
import { AnnouncementsTool } from "./tools/AnnouncementsTool";
import { AuditTool } from "./tools/AuditTool";
import { SecretsTool } from "./tools/SecretsTool";
import { NourTool } from "./tools/NourTool";
import { ModeratorApplicationsTool } from "./tools/ModeratorApplicationsTool";

// Add a new tool by appending to this list.
const TOOLS = [
  { id: "partners", label: "Partner Requests", C: PartnerRequestsTool },
  { id: "groups", label: "Group List", C: GroupListTool },
  { id: "group-checker", label: "Group Message Checker", C: GroupMessageCheckerTool },
  { id: "boost-testing", label: "Boost Testing", C: BoostTestingTool },
  { id: "gamble", label: "Gamble Log", C: GambleLogTool },
  { id: "arcade-tickets", label: "Arcade Tickets", C: ArcadeTicketsTool },
  { id: "users", label: "Users", C: UsersTool },
  { id: "reports", label: "Reports", C: ReportsTool },
  { id: "moderation", label: "Mod logs", C: ModerationLogTool },
  { id: "messages", label: "DM review", C: MessagesTool },
  { id: "announcements", label: "Announce", C: AnnouncementsTool },
  { id: "nour", label: "NourGroup", C: NourTool },
  { id: "audit", label: "Audit", C: AuditTool },
  { id: "secrets", label: "Secrets", C: SecretsTool },
  { id: "applications", label: "Mod Applications", C: ModeratorApplicationsTool },
];

export function DevOverlay() {
  const { active, panelOpen, setPanelOpen, end, touch, remainingMs } = useDevSession();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState("users");
  const { run } = useDevAction();
  const seen = useRef<Set<string> | null>(null);

  // Alert the developer within ~10s when a new member report arrives.
  useEffect(() => {
    if (!active) return;
    const check = async () => {
      const rows = await run((token) => devReports({ data: { token } }));
      if (!rows) return;
      const pending = rows.filter((r) => r.status === "pending");
      if (seen.current) {
        for (const r of pending) if (!seen.current.has(r.id)) toast.info(`New report: Case #${r.case_number} against @${r.reported}`);
      }
      seen.current = new Set(pending.map((r) => r.id));
    };
    check();
    const iv = setInterval(check, 10000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (!panelOpen) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPanelOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen, setPanelOpen]);

  if (!active) return null;
  const mins = Math.floor(remainingMs / 60000);
  const secs = Math.floor((remainingMs % 60000) / 1000).toString().padStart(2, "0");

  return (
    <>
      {!panelOpen && (
        <button
          ref={triggerRef}
          onClick={() => {
            touch();
            setPanelOpen(true);
          }}
          className="fixed bottom-20 right-4 z-[60] inline-flex items-center gap-2 rounded-full border border-gold/50 bg-popover px-4 py-2 text-sm font-medium text-gold shadow-[var(--shadow-lift)] transition hover:brightness-110 md:bottom-5 fade-up"
        >
          <Shield className="size-4" aria-hidden /> Panel
        </button>
      )}
      {panelOpen && (
        <>
          <div className="fixed inset-0 z-[60] bg-background/30" onClick={() => setPanelOpen(false)} aria-hidden />
          <div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Developer control panel"
            onPointerDown={touch}
            onKeyDown={touch}
            className="fixed inset-x-2 bottom-2 top-14 z-[61] flex flex-col overflow-hidden rounded-2xl border border-gold/30 bg-popover shadow-[var(--shadow-lift)] outline-none animate-in fade-in slide-in-from-bottom-4 duration-200 md:inset-x-auto md:right-5 md:top-auto md:bottom-5 md:h-[min(720px,calc(100vh-40px))] md:w-[640px]"
          >
            <header className="flex items-center justify-between gap-3 border-b px-5 py-3">
              <div>
                <p className="font-display text-lg">Developer panel</p>
                <p className="text-xs text-muted-foreground">
                  Patch {PATCH_VERSION} · session active · idle timeout in {mins}:{secs}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" onClick={() => end("Developer session ended.")}>
                  <LogOut /> End session
                </Button>
                <Button size="icon" variant="ghost" aria-label="Close panel" onClick={() => setPanelOpen(false)}>
                  <X />
                </Button>
              </div>
            </header>
            <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
              <TabsList className="mx-4 mt-3 flex h-auto flex-wrap justify-start bg-muted">
                {TOOLS.map((t) => (
                  <TabsTrigger key={t.id} value={t.id} className="text-xs">
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {TOOLS.map(({ id, C }) => (
                <TabsContent key={id} value={id} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                  {id === "reports" ? <ReportsTool openTool={setTab} /> : <C />}
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </>
      )}
    </>
  );
}
