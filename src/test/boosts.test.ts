import { describe, expect, it } from 'vitest';
import { boostCapacity, boostPerks, pinLimit, placeOnPodium, validateGroupMedia } from '@/lib/boosts';
describe('Patch 8.2 perk rules', () => {
  it('unlocks custom invite at 1 boost', () => { expect(boostPerks(0).invite).toBe(false); expect(boostPerks(1).invite).toBe(true); });
  it('unlocks group background at 2 boosts', () => { expect(boostPerks(1).background).toBe(false); expect(boostPerks(2).background).toBe(true); });
  it('unlocks call sounds at 3 boosts', () => { expect(boostPerks(2).sound).toBe(false); expect(boostPerks(3).sound).toBe(true); });
  it('requires more than 3 distinct boosters, not four units from one person', () => { expect(boostPerks(4, 1).partner).toBe(false); expect(boostPerks(4, 4).partner).toBe(true); });
  it('unlocks animated identity, custom roles and soundboard at their exact tiers', () => {
    expect(boostPerks(4).animatedIcon).toBe(false); expect(boostPerks(5).animatedIcon).toBe(true);
    expect(boostPerks(7).customRoles).toBe(false); expect(boostPerks(8).customRoles).toBe(true);
    expect(boostPerks(9).soundboard).toBe(false); expect(boostPerks(10).soundboard).toBe(true);
  });
  it('raises pins from 5 to 20 at Tier 1', () => { expect(pinLimit(0)).toBe(5); expect(pinLimit(1)).toBe(20); });
  it('counts Premium and extra boosts as allocatable units', () => { expect(boostCapacity(false, 0)).toBe(0); expect(boostCapacity(true, 0)).toBe(2); expect(boostCapacity(true, 3)).toBe(5); expect(boostCapacity(false, 3)).toBe(3); });
  it('accepts a 200MB image and rejects a larger image', () => { expect(() => validateGroupMedia({size:200*1024*1024,type:'image/png'},'background')).not.toThrow(); expect(() => validateGroupMedia({size:200*1024*1024+1,type:'image/png'},'background')).toThrow(); });
  it('accepts a 100MB MP3 and rejects a larger MP3', () => { expect(() => validateGroupMedia({size:100*1024*1024,type:'audio/mpeg'},'sound')).not.toThrow(); expect(() => validateGroupMedia({size:100*1024*1024+1,type:'audio/mpeg'},'sound')).toThrow(); });
  it('call sounds must be MP3', () => { expect(() => validateGroupMedia({size:100,type:'audio/wav'},'sound')).toThrow(); });
  it('first place pushes second and third down, evicting previous third', () => { expect(placeOnPodium([{group_id:'a',place:1},{group_id:'b',place:2},{group_id:'c',place:3}], 'new',1)).toEqual([{group_id:'new',place:1},{group_id:'a',place:2},{group_id:'b',place:3}]); });
  it('second place keeps first and evicts previous third', () => { expect(placeOnPodium([{group_id:'a',place:1},{group_id:'b',place:2},{group_id:'c',place:3}], 'new',2)).toEqual([{group_id:'a',place:1},{group_id:'new',place:2},{group_id:'b',place:3}]); });
  it('third place replaces previous third', () => { expect(placeOnPodium([{group_id:'a',place:1},{group_id:'c',place:3}], 'new',3)).toEqual([{group_id:'a',place:1},{group_id:'new',place:3}]); });
});