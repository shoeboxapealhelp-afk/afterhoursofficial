import { describe, expect, it } from "vitest";
import { MODERATOR_TOOLS, canUseModeratorTool, maintenanceAllows, staffDestination } from "@/lib/staff-permissions";
import { moderatorSetupSchema } from "@/lib/moderator-setup";
describe("staff governance", () => {
  it("sends only Rupert to admin and approved moderators to their panel", () => {
    expect(staffDestination({ root: true, moderator: true })).toBe("/dev");
    expect(staffDestination({ root: false, moderator: true })).toBe("/mod");
    expect(staffDestination({ root: false, moderator: false })).toBeNull();
  });
  it("requires both confirmations and preserves the exact username", () => {
    const input = { applicationId: "00000000-0000-4000-8000-000000000001", username: "ExactName", email: "person@example.com", confirmations: 1 };
    expect(moderatorSetupSchema.safeParse(input).success).toBe(false);
    expect(moderatorSetupSchema.parse({ ...input, confirmations: 2 }).username).toBe("ExactName");
  });
  it("accepts only the approved email and valid exact username", () => {
    const input = { applicationId: "00000000-0000-4000-8000-000000000001", username: "ExactName", email: " PERSON@example.com ", confirmations: 2 };
    expect(moderatorSetupSchema.parse(input).email).toBe("person@example.com");
    expect(moderatorSetupSchema.safeParse({ ...input, email: "not-an-email" }).success).toBe(false);
    expect(moderatorSetupSchema.safeParse({ ...input, username: "bad name" }).success).toBe(false);
  });
  it("never gives moderators restricted admin tools, even in a forged permission list", () => {
    for (const tool of ["partners", "applications", "moderators", "boost-testing", "announcements", "audit", "secrets", "nour", "maintenance"]) {
      expect(canUseModeratorTool([tool], tool)).toBe(false);
    }
  });
  it("honors Rupert's individual tool assignments and removals", () => {
    for (const tool of MODERATOR_TOOLS) {
      expect(canUseModeratorTool([tool.id], tool.id)).toBe(true);
      expect(canUseModeratorTool([], tool.id)).toBe(false);
    }
  });
  it("locks out everyone except Rupert and explicitly approved test accounts during Maintenance", () => {
    expect(maintenanceAllows(true, false, false)).toBe(false);
    expect(maintenanceAllows(true, true, false)).toBe(true);
    expect(maintenanceAllows(true, false, true)).toBe(true);
    expect(maintenanceAllows(false, false, false)).toBe(true);
  });
});
