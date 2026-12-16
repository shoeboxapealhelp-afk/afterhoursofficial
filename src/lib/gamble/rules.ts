import { z } from "zod";

export const CHIP_TIERS = [1_000_000, 10_000_000, 100_000_000, 1_000_000_000] as const;
export const IMAGE_LIMIT = 100 * 1024 * 1024;
export const ticketKind = z.enum(["chips", "debt", "cashout", "report"]);
export const newTicketKind = z.enum(["chips", "report"]);
export type TicketKind = z.infer<typeof ticketKind>;
export type NewTicketKind = z.infer<typeof newTicketKind>;
export const ticketSchema = z.object({
  kind: newTicketKind,
  amount: z.number().int().nonnegative(),
  ign: z.string().max(24),
  subject: z.string().trim().min(3).max(200),
}).superRefine((value, context) => {
  if (value.kind === "chips" && !CHIP_TIERS.some((amount) => amount === value.amount)) context.addIssue({ code: "custom", message: "Choose 1M, 10M, 100M or 1B coins", path: ["amount"] });
  if (value.kind === "chips" && !/^[A-Za-z0-9_]{3,24}$/.test(value.ign)) context.addIssue({ code: "custom", message: "Enter your website username", path: ["ign"] });
});

export function validateTicketImage(file: { size: number; type: string }) {
  if (file.size > IMAGE_LIMIT) throw new Error("Each image must be 100MB or smaller");
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) throw new Error("Use PNG, JPG, WebP or GIF images");
}

export function betError(bet: number | null, balance: number, pendingWin: number) {
  if (pendingWin > 0) return "Cash out or double your win first";
  if (!bet || !Number.isSafeInteger(bet)) return "Enter a whole-coin bet like 500k or 5m";
  if (bet > 100_000_000) return "Max bet is 100M coins";
  if (bet > balance) return "Not enough AfterHours gamble coins — request coins or receive a chat gift";
  return null;
}

export const KIND_LABEL: Record<TicketKind, string> = { chips: "Coin request", debt: "Historical debt ticket", cashout: "Historical win ticket", report: "Report" };
