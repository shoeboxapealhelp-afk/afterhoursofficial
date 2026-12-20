import { z } from "zod";
export const moderatorSetupSchema = z.object({
  applicationId: z.string().uuid(),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  username: z.string().regex(/^[A-Za-z0-9_]{3,24}$/, "Use the exact username, 3–24 letters, numbers or underscores"),
  confirmations: z.literal(2),
});
