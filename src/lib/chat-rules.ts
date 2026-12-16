export const CHAT_IMAGE_LIMIT = 20 * 1024 * 1024;
export const CHAT_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export function validateChatImage(file: { size: number; type: string }) {
  if (file.size > CHAT_IMAGE_LIMIT) throw new Error("Each chat image must be 20MB or smaller");
  if (!CHAT_IMAGE_TYPES.includes(file.type as (typeof CHAT_IMAGE_TYPES)[number])) throw new Error("Use PNG, JPG, WebP or GIF images");
}

export function coinGiftError(amount: number | null, balance: number) {
  if (!amount || !Number.isSafeInteger(amount) || amount < 1) return "Enter a whole-coin amount like 500m";
  if (amount > balance) return "Not enough AfterHours gamble coins";
  return null;
}

export function canAcceptCoinGift(senderId: string, userId: string, claimedBy: string | null) {
  return claimedBy === null && senderId !== userId;
}
