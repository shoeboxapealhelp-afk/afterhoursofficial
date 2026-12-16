export const MAX_BET = 100_000_000;
export const START_CHIPS = 0;
export function allInBet(balance: number): number | null {
  return balance >= 1 ? Math.min(Math.floor(balance), MAX_BET) : null;
}
export function formatChips(n: number): string {
  if (n >= 1e9) return `${+(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(1)}K`;
  return String(n);
}
/** Parses "5m", "250k", "1000" into whole chips; null when invalid. */
export function parseBet(input: string): number | null {
  const m = input.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*([kmb]?)$/);
  if (!m) return null;
  const v = Math.floor(Number(m[1]) * ({ '': 1, k: 1e3, m: 1e6, b: 1e9 } as const)[m[2] as '' | 'k' | 'm' | 'b']);
  return Number.isSafeInteger(v) && v >= 1 ? v : null;
}
