export const BACKGROUND_LIMIT = 200 * 1024 * 1024;
export const SOUND_LIMIT = 100 * 1024 * 1024;
export const BOOST_EMOJIS = [
  { code: ':boost_rocket:', label: 'Hyper rocket', glyph: '🚀' },
  { code: ':boost_party:', label: 'Boost party', glyph: '🎉' },
  { code: ':boost_heart:', label: 'Electric heart', glyph: '💖' },
] as const;
export function boostPerks(count: number, uniqueBoosters = 0) {
  return {
    invite: count >= 1,
    pins20: count >= 1,
    badge: count >= 1,
    background: count >= 2,
    accent: count >= 2,
    gradient: count >= 2,
    sound: count >= 3,
    voiceQuality: count >= 3,
    animatedIcon: count >= 5,
    animatedBanner: count >= 5,
    customRoles: count >= 8,
    animatedRoles: count >= 8,
    soundboard: count >= 10,
    partner: uniqueBoosters > 3,
  };
}
export function pinLimit(boostCount: number) {
  return boostCount >= 1 ? 20 : 5;
}
export function boostCapacity(isPremium: boolean, extraBoosts: number) {
  return (isPremium ? 2 : 0) + Math.max(0, extraBoosts);
}
export function placeOnPodium<T extends { group_id: string; place: number }>(rows: T[], groupId: string, place: number) {
  if (![1, 2, 3].includes(place)) throw new Error('Invalid place');
  return [...rows.filter(r => r.group_id !== groupId).map(r => ({ ...r, place: r.place >= place ? r.place + 1 : r.place })).filter(r => r.place <= 3), { group_id: groupId, place }].sort((a,b) => a.place-b.place);
}
export function validateGroupMedia(file: Pick<File, 'size' | 'type'>, kind: 'background' | 'sound') {
  const limit = kind === 'background' ? BACKGROUND_LIMIT : SOUND_LIMIT;
  const types = kind === 'background' ? ['image/jpeg','image/png','image/gif','image/webp','image/avif'] : ['audio/mpeg','audio/mp3'];
  if (!types.includes(file.type)) throw new Error(kind === 'background' ? 'Choose a JPG, PNG, GIF, WebP or AVIF image.' : 'Choose an MP3 sound.');
  if (file.size > limit) throw new Error(`Choose a file up to ${kind === 'background' ? 200 : 100}MB.`);
}