export const MODERATOR_TOOLS = [
  { id: "users", label: "Users" }, { id: "groups", label: "Group List" },
  { id: "group-checker", label: "Group Message Checker" }, { id: "gamble", label: "Gamble Log" },
  { id: "arcade-tickets", label: "Tickets" }, { id: "reports", label: "Reports" },
  { id: "moderation", label: "Mod logs" }, { id: "messages", label: "DM review" },
  { id: "usernames", label: "Username Requests" },
] as const;
export type ModeratorPermission = typeof MODERATOR_TOOLS[number]["id"];
export function staffDestination(access: { root: boolean; moderator: boolean }) {
  return access.root ? "/dev" : access.moderator ? "/mod" : null;
}
export function canUseModeratorTool(permissions: readonly string[], tool: string) {
  return MODERATOR_TOOLS.some((entry) => entry.id === tool) && permissions.includes(tool);
}
export function maintenanceAllows(enabled: boolean, root: boolean, testing: boolean) {
  return !enabled || root || testing;
}
