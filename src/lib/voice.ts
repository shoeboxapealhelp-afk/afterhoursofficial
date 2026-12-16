/** Free public STUN servers only — no paid TURN relay. */
export const STUN_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

/** Exactly one side of each pair creates the offer, avoiding glare. */
export function shouldInitiate(me: string, peer: string) {
  return me < peer;
}

/** Returns true when the candidate can be added now, false when it was queued. */
export function queueIceCandidate(queue: Map<string, RTCIceCandidateInit[]>, peer: string, candidate: RTCIceCandidateInit, hasRemoteDescription: boolean) {
  if (hasRemoteDescription) return true;
  queue.set(peer, [...(queue.get(peer) ?? []), candidate]);
  return false;
}

export function drainIceCandidates(queue: Map<string, RTCIceCandidateInit[]>, peer: string) {
  const pending = queue.get(peer) ?? [];
  queue.delete(peer);
  return pending;
}

export async function configureVoiceBitrate(pc: RTCPeerConnection, highQuality: boolean) {
  if (!highQuality) return;
  const audioSender = pc.getSenders().find((sender) => sender.track?.kind === "audio");
  if (!audioSender) return;
  const parameters = audioSender.getParameters();
  if (!parameters.encodings.length) parameters.encodings = [{}];
  const encoding = parameters.encodings[0];
  if (encoding) encoding.maxBitrate = 128_000;
  await audioSender.setParameters(parameters);
}
