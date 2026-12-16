import { describe, it, expect } from 'vitest';
import { START_CHIPS, MAX_BET, allInBet, parseBet } from '@/lib/gamble/chips';
import { betError, CHIP_TIERS, IMAGE_LIMIT, ticketSchema, validateTicketImage } from '@/lib/gamble/rules';

describe('Minecraft Gamble rules', () => {
  it('starts new players at zero', () => expect(START_CHIPS).toBe(0));
  it('allows a 100M initial bet but not more', () => {
    expect(betError(MAX_BET, 1e9, 0, 0)).toBeNull();
    expect(betError(MAX_BET + 1, 1e9, 0, 0)).toBe('Max bet is 100M chips');
  });
  it('allows another spin immediately after a final loss when chips remain', () => {
    expect(betError(1, 100, 0, 0)).toBeNull();
  });
  it('requires a double-down or cash-out choice after a win', () => {
    expect(betError(1, 100, 0, 2)).toBe('Double or cash out your win first');
  });
  it('blocks play while existing fictional debts remain', () => {
    expect(betError(1, 100, 10, 0)).toBe('Clear your fictional chip debts first');
  });
  it('makes all-in use the whole balance up to the 100M limit', () => {
    expect(allInBet(50_000_000)).toBe(50_000_000);
    expect(allInBet(1_000_000_000)).toBe(100_000_000);
    expect(allInBet(0)).toBeNull();
  });
  it('offers only the four requested grant tiers', () => {
    expect(CHIP_TIERS).toEqual([1e6, 1e7, 1e8, 1e9]);
    for (const amount of CHIP_TIERS) {
      expect(ticketSchema.safeParse({ kind: 'chips', amount, ign: 'Test_Player', subject: 'Chip request' }).success).toBe(true);
    }
    expect(ticketSchema.safeParse({ kind: 'chips', amount: 2e6, ign: 'Test_Player', subject: 'Chip request' }).success).toBe(false);
  });
  it('asks for Minecraft username on chip tickets', () => {
    expect(ticketSchema.safeParse({ kind: 'chips', amount: 1e6, ign: '', subject: 'Chip request' }).success).toBe(false);
  });
  it('accepts 100MB images and rejects larger uploads', () => {
    expect(() => validateTicketImage({ size: IMAGE_LIMIT, type: 'image/png' })).not.toThrow();
    expect(() => validateTicketImage({ size: IMAGE_LIMIT + 1, type: 'image/png' })).toThrow();
  });
  it('rejects non-image evidence', () => {
    expect(() => validateTicketImage({ size: 10, type: 'text/html' })).toThrow();
  });
  it('parses chip shorthand without allowing unsafe integers', () => {
    expect(parseBet('100m')).toBe(1e8);
    expect(parseBet('1b')).toBe(1e9);
    expect(parseBet('9007199254740992')).toBeNull();
  });
});
