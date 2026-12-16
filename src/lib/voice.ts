/** Free public STUN servers only — no paid TURN relay. */
export const STUN_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

/** Exactly one side of each pair creates the offer, avoiding glare. */
export function shouldInitiate(me: string, peer: string) {
  return me < peer;
}
