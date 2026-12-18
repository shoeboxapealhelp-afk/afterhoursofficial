import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { LogOut, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDevSession } from "@/lib/dev/DevSession";
import { PATCH_VERSION } from "@/lib/version";
import { GroupListTool, GroupMessageCheckerTool, PartnerRequestsTool } from "./tools/GroupTools";
import { BoostTestingTool } from "./tools/BoostTestingTool";
import { GambleLogTool } from "./tools/GambleLogTool";
import { ArcadeTicketsTool } from "./tools/ArcadeTicketsTool";
import { ReportsTool } from "./tools/ReportsTool";
import { UsersTool } from "./tools/UsersTool";
import { ModerationLogTool } from "./tools/ModerationLogTool";
import { MessagesTool } from "./tools/MessagesTool";
import { AnnouncementsTool } from "./tools/AnnouncementsTool";
import { AuditTool } from "./tools/AuditTool";
import { SecretsTool } from "./tools/SecretsTool";
import { NourTool } from "./tools/NourTool";
import { ModeratorApplicationsTool } from "./tools/ModeratorApplicationsTool";

import { MaintenanceTool } from "./tools/MaintenanceTool";
import { ModeratorsTool } from "./tools/ModeratorsTool";

const TOOLS = [
  { id: "partners", label: "Partner Requests", C: PartnerRequestsTool },
  { id: "groups", label: "Group List", C: GroupListTool },
  { id: "group-checker", label: "Group Message Checker", C: GroupMessageCheckerTool },
  { id: "boost-testing", label: "Boost Testing", C: BoostTestingTool },
  { id: "gamble", label: "Gamble Log", C: GambleLogTool },
  { id: "arcade-tickets", label: "Tickets", C: ArcadeTicketsTool },
  { id: "users", label: "Users", C: UsersTool },
  { id: "reports", label: "Reports", C: ReportsTool },
  { id: "moderation", label: "Mod logs", C: ModerationLogTool },
  { id: "messages", label: "DM review", C: MessagesTool },
  { id: "announcements", label: "Announce", C: AnnouncementsTool },
  { id: "nour", label: "NourGroup", C: NourTool },
  { id: "audit", label: "Audit", C: AuditTool },
  { id: "secrets", label: "Secrets", C: SecretsTool },
  { id: "maintenance", label: "Maintenance", C: MaintenanceTool },
  { id: "moderators", label: "Moderators", C: ModeratorsTool },
  { id: "applications", label: "Mod Applications", C: ModeratorApplicationsTool },
];

export function DevWorkspace() {
  const { end, remainingMs } = useDevSession();
  const [tab, setTab] = useState("users");
  const minutes = Math.floor(remainingMs / 60000);
  const seconds = Math.floor((remainingMs % 60000) / 1000).toString().padStart(2, "0");
  return <div className="min-h-[calc(100vh-4rem)]">
    <header className="flex flex-wrap items-center gap-3 border-b px-4 py-4 sm:px-6"><div className="min-w-0 flex-1"><h1 className="font-display text-2xl">Developer command center</h1><p className="text-xs text-muted-foreground">Patch {PATCH_VERSION} · root administrator · {minutes}:{seconds} idle remaining</p></div><Button variant="outline" size="sm" onClick={() => end("Developer session ended.")}><LogOut />End session</Button></header>
    <div className="grid min-h-[calc(100vh-9rem)] lg:grid-cols-[240px_minmax(0,1fr)]"><nav className="flex gap-1 overflow-x-auto border-b p-3 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r" aria-label="Developer tools">{TOOLS.map((tool) => <button key={tool.id} onClick={() => setTab(tool.id)} className={`shrink-0 rounded-lg px-3 py-2 text-left text-sm ${tab === tool.id ? "bg-gold-soft font-medium text-gold" : "hover:bg-accent"}`} aria-pressed={tab === tool.id}>{tool.label}</button>)}</nav><main className="min-w-0 p-4 sm:p-6">{TOOLS.map(({ id, C }) => id === tab ? <div key={id}>{id === "reports" ? <ReportsTool openTool={setTab} /> : <C />}</div> : null)}</main></div>
  </div>;
}

export function DevOverlay() {
  const { active } = useDevSession();
  if (!active) return null;
  return <Button asChild className="fixed bottom-20 right-4 z-40 shadow-lg md:bottom-5"><Link to="/dev"><Shield />Developer workspace</Link></Button>;
}
