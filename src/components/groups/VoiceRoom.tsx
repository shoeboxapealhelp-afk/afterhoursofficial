import { useEffect, useRef, useState } from "react";
import { BellRing, Headphones, Loader2, Mic, MicOff, Music2, PhoneOff } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";
import { useProfiles } from "@/lib/data";
import { configureVoiceBitrate, drainIceCandidates, queueIceCandidate, shouldInitiate, STUN_SERVERS } from "@/lib/voice";
import { useGroupMedia } from "@/hooks/use-group-media";
import { useAuth } from "@/lib/auth";

type Signal = { from: string; to: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };

function announceVoice(groupId: string | null) {
  try {
    if (groupId) sessionStorage.setItem("ah-active-voice-group", groupId);
    else sessionStorage.removeItem("ah-active-voice-group");
  } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent("afterhours:voice", { detail: { groupId } }));
}

/** Free peer-to-peer voice with persistent room presence and 30-second group rings. */
export function VoiceRoom({ groupId, uid, boostCount = 0, autoJoin = false }: { groupId: string; uid: string; boostCount?: number; autoJoin?: boolean }) {
  const qc = useQueryClient();
  const { session } = useAuth();
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [peers, setPeers] = useState<string[]>([]);
  const [speaking, setSpeaking] = useState<Record<string, boolean>>({});
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [now, setNow] = useState(Date.now());
  const stream = useRef<MediaStream | null>(null);
  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const pendingIce = useRef(new Map<string, RTCIceCandidateInit[]>());
  const audios = useRef(new Map<string, HTMLAudioElement>());
  const channel = useRef<RealtimeChannel | null>(null);
  const callSound = useRef<HTMLAudioElement | null>(null);
  const media = useGroupMedia(groupId, boostCount);
  const participants = useQuery({
    queryKey: ["voice-participants", groupId],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase.from("group_voice_participants").select("user_id,last_seen_at").eq("group_id", groupId).gte("last_seen_at", new Date(Date.now() - 45_000).toISOString());
      if (error) throw error;
      return data ?? [];
    },
  });
  const calls = useQuery({
    queryKey: ["latest-group-call", groupId],
    refetchInterval: 2000,
    queryFn: async () => {
      const { data, error } = await supabase.from("group_calls").select("id,created_at").eq("group_id", groupId).order("created_at", { ascending: false }).limit(1);
      if (error) throw error;
      return data ?? [];
    },
  });
  const soundboard = useQuery({
    queryKey: ["group-soundboard", groupId],
    enabled: joined && boostCount >= 10,
    queryFn: async () => {
      const { data, error } = await supabase.from("group_soundboard_clips").select("id,name,path").eq("group_id", groupId).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const everyone = [...new Set([...(participants.data ?? []).map((p) => p.user_id), ...(joined ? [uid] : []), ...peers])];
  const { data: profiles } = useProfiles(everyone);
  const latestCall = calls.data?.[0];
  const ringAgainIn = latestCall ? Math.max(0, 30 - Math.floor((now - new Date(latestCall.created_at).getTime()) / 1000)) : 0;

  const playSound = (kind: "entry" | "exit" = "entry") => {
    const url = kind === "exit" ? media.data?.exit ?? media.data?.sound : media.data?.entry ?? media.data?.sound;
    if (!url) return;
    callSound.current?.pause();
    const audio = new Audio(url);
    audio.volume = 0.35;
    callSound.current = audio;
    void audio.play().catch(() => {});
  };
  const send = (s: Signal) => channel.current?.send({ type: "broadcast", event: "signal", payload: s });
  const closePeer = (id: string, playExit = false) => {
    pcs.current.get(id)?.close();
    pcs.current.delete(id);
    pendingIce.current.delete(id);
    const audio = audios.current.get(id);
    if (audio) audio.srcObject = null;
    audios.current.delete(id);
    setRemoteStreams((current) => { const next = new Map(current); next.delete(id); return next; });
    if (playExit) playSound("exit");
  };
  const getPc = (peer: string) => {
    let pc = pcs.current.get(peer);
    if (pc) return pc;
    pc = new RTCPeerConnection({ iceServers: STUN_SERVERS });
    const connection = pc;
    const localStream = stream.current;
    if (localStream) localStream.getTracks().forEach((track) => connection.addTrack(track, localStream));
    void configureVoiceBitrate(connection, boostCount >= 3).catch(() => {});
    pc.onicecandidate = (event) => event.candidate && send({ from: uid, to: peer, candidate: event.candidate.toJSON() });
    pc.ontrack = (event) => {
      const remote = event.streams[0] ?? new MediaStream([event.track]);
      setRemoteStreams((current) => new Map(current).set(peer, remote));
    };
    pc.onconnectionstatechange = () => {
      if (connection.connectionState === "failed") toast.error("Couldn't connect audio to one participant. Their network may block direct calls.");
    };
    pcs.current.set(peer, pc);
    return pc;
  };

  const leave = async () => {
    void supabase.rpc("leave_group_voice", { _gid: groupId }).then(() => {
      qc.invalidateQueries({ queryKey: ["voice-participants", groupId] });
    });
    for (const id of [...pcs.current.keys()]) closePeer(id);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (channel.current) { await supabase.removeChannel(channel.current); channel.current = null; }
    announceVoice(null);
    setPeers([]); setJoined(false); setMuted(false); setSpeaking({}); setJoining(false); setRemoteStreams(new Map()); setAudioBlocked(false); pendingIce.current.clear();
  };

  const join = async () => {
    if (joining || joined) return;
    setJoining(true);
    try {
      if (session?.user.id !== uid) throw new Error("Sign in again to join voice.");
      const { data: member, error: membershipError } = await supabase.rpc("is_group_member", { _gid: groupId, _uid: uid });
      if (membershipError || !member) throw new Error("Only room members can join voice.");
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      setJoining(false);
      toast.error(error instanceof DOMException ? "Microphone access was blocked or no microphone is available." : error instanceof Error ? error.message : "Couldn't join voice. Try again.");
      return;
    }
    const ch = supabase.channel(`voice-${groupId}`, { config: { private: true, presence: { key: uid }, broadcast: { self: false } } });
    channel.current = ch;
    ch.on("presence", { event: "sync" }, () => {
      const ids = Object.keys(ch.presenceState()).filter((key) => key !== uid);
      if (ids.some((id) => !pcs.current.has(id)) || [...pcs.current.keys()].some((id) => !ids.includes(id))) playSound();
      setPeers(ids);
      for (const id of [...pcs.current.keys()]) if (!ids.includes(id)) closePeer(id, true);
      for (const id of ids) {
        if (pcs.current.has(id) || !shouldInitiate(uid, id)) continue;
        const pc = getPc(id);
        pc.createOffer().then(async (offer) => { await pc.setLocalDescription(offer); await send({ from: uid, to: id, sdp: offer }); }).catch(() => { closePeer(id); toast.error("Couldn't connect to a participant. Leave and rejoin to try again."); });
      }
    });
    ch.on("broadcast", { event: "signal" }, async ({ payload }) => {
      const signal = payload as Signal;
      if (signal.to !== uid) return;
      const pc = getPc(signal.from);
      try {
        if (signal.sdp) {
          await pc.setRemoteDescription(signal.sdp);
          for (const candidate of drainIceCandidates(pendingIce.current, signal.from)) await pc.addIceCandidate(candidate);
          if (signal.sdp.type === "offer") {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            send({ from: uid, to: signal.from, sdp: answer });
          }
        } else if (signal.candidate && queueIceCandidate(pendingIce.current, signal.from, signal.candidate, !!pc.remoteDescription)) await pc.addIceCandidate(signal.candidate);
      } catch { /* stale signal */ }
    });
    ch.on("broadcast", { event: "soundboard" }, ({ payload }) => {
      const signal = payload as { path?: string };
      if (!signal.path) return;
      void supabase.storage.from("group-soundboard").createSignedUrl(signal.path, 300).then(({ data, error }) => {
        if (error || !data?.signedUrl) return;
        const audio = new Audio(data.signedUrl);
        audio.volume = 0.6;
        void audio.play().catch(() => setAudioBlocked(true));
      });
    });
    ch.on("broadcast", { event: "speaking" }, ({ payload }) => {
      const p = payload as { id: string; on: boolean };
      setSpeaking((current) => ({ ...current, [p.id]: p.on }));
    });
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        if (channel.current !== ch || !stream.current) return;
        const result = await ch.track({ at: Date.now() });
        if (result !== "ok") { toast.error("Couldn't join voice. Try again."); void leave(); return; }
        const { error } = await supabase.rpc("join_group_voice", { _gid: groupId });
        if (error) { toast.error(error.message); void leave(); return; }
        setJoined(true); setJoining(false);
        announceVoice(groupId);
        qc.invalidateQueries({ queryKey: ["voice-participants", groupId] });
        qc.invalidateQueries({ queryKey: ["latest-group-call", groupId] });
        qc.invalidateQueries({ queryKey: ["active-group-calls"] });
        playSound();
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (channel.current === ch) { channel.current = null; toast.error("Voice connection ended. Rejoin to try again."); void supabase.removeChannel(ch); void leave(); }
      }
    });
  };
  const joinRef = useRef(join);
  joinRef.current = join;

  useEffect(() => { if (autoJoin) void joinRef.current(); }, [autoJoin, groupId]);
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);
  useEffect(() => {
    if (!joined) return;
    const heartbeat = () => void supabase.rpc("heartbeat_group_voice", { _gid: groupId }).then(({ error }) => { if (error) toast.error("Voice presence could not be refreshed"); });
    heartbeat();
    const iv = setInterval(heartbeat, 15_000);
    return () => clearInterval(iv);
  }, [joined, groupId]);
  useEffect(() => () => { callSound.current?.pause(); void leave(); }, [groupId]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMute = () => {
    const next = !muted;
    stream.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setMuted(next);
    channel.current?.send({ type: "broadcast", event: "speaking", payload: { id: uid, on: false } });
  };
  const ring = async () => {
    const { error } = await supabase.rpc("ring_group", { _gid: groupId });
    if (error) { toast.error(error.message); return; }
    toast.success("Calling room members for 30 seconds");
    qc.invalidateQueries({ queryKey: ["latest-group-call", groupId] });
    qc.invalidateQueries({ queryKey: ["active-group-calls"] });
    playSound();
  };

  const playClip = async (clip: { id: string; path: string }) => {
    const { error: permission } = await supabase.rpc("play_soundboard_clip", { _clip: clip.id });
    if (permission) { toast.error(permission.message); return; }
    const { data, error } = await supabase.storage.from("group-soundboard").createSignedUrl(clip.path, 300);
    if (error || !data?.signedUrl) { toast.error("Couldn't load that soundboard clip"); return; }
    const audio = new Audio(data.signedUrl);
    audio.volume = 0.6;
    await audio.play().catch(() => setAudioBlocked(true));
    channel.current?.send({ type: "broadcast", event: "soundboard", payload: { path: clip.path } });
  };

  const enableAudio = async () => {
    try {
      await Promise.all([...audios.current.values()].map((audio) => audio.play()));
      setAudioBlocked(false);
    } catch { toast.error("Your browser still blocked call audio. Check its sound permissions."); }
  };

  return (
    <section className="border-b bg-surface-1/90 px-4 py-3 sm:px-6" aria-label="Group voice call">
      {Array.from(remoteStreams.entries()).map(([peerId, remote]) => (
        <audio key={peerId} autoPlay playsInline className="hidden" ref={(element) => {
          if (!element) { audios.current.delete(peerId); return; }
          audios.current.set(peerId, element);
          if (element.srcObject !== remote) element.srcObject = remote;
          element.play().catch((error) => { console.warn("Autoplay blocked for peer", peerId, error); setAudioBlocked(true); });
        }} />
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary"><Headphones className="size-5" aria-hidden /></span>
          <div className="min-w-0"><h2 className="text-sm font-semibold">Group voice</h2><p className="text-xs text-muted-foreground">{everyone.length ? `${everyone.length} ${everyone.length === 1 ? "member" : "members"} in call` : "No one is in voice yet"}</p></div>
        </div>
        {joined ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={ring} disabled={ringAgainIn > 0}><BellRing />{ringAgainIn > 0 ? `Call again (${ringAgainIn}s)` : "Call members"}</Button>
            <Button size="sm" variant="outline" onClick={toggleMute} aria-pressed={muted}>{muted ? <MicOff /> : <Mic />}{muted ? "Unmute" : "Mute"}</Button>
            <Button size="sm" variant="destructive" onClick={leave}><PhoneOff />Leave</Button>
          </div>
        ) : <Button size="sm" variant="gold" onClick={join} disabled={joining}>{joining ? <Loader2 className="animate-spin" /> : <Mic />}{joining ? "Joining…" : "Join voice"}</Button>}
      </div>
      {joined && boostCount >= 10 && <div className="mt-3 flex flex-wrap gap-2" aria-label="Voice soundboard">{soundboard.data?.map((clip) => <Button key={clip.id} size="sm" variant="outline" onClick={() => void playClip(clip)}><Music2 className="size-4" />{clip.name}</Button>)}{!soundboard.isPending && !soundboard.data?.length && <p className="text-xs text-muted-foreground">The owner can add soundboard clips in group perks.</p>}</div>}
      {audioBlocked && <Button size="sm" variant="gold" className="mt-3" onClick={enableAudio}><Headphones />Enable call audio</Button>}
      {!!everyone.length && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Members currently in voice">
          {everyone.map((id) => {
            const profile = profiles?.[id];
            return <li key={id} className="flex items-center gap-1.5 rounded-full border bg-background/70 px-2 py-1 text-xs animate-in fade-in zoom-in-95"><UserAvatar path={profile?.avatar_path ?? null} name={profile?.display_name ?? "?"} size="xs" className={`size-6 ${speaking[id] ? "ring-2 ring-gold" : ""}`} /><span className="max-w-28 truncate">{id === uid && joined ? "You" : profile?.display_name ?? "Member"}</span>{id === uid && muted && <MicOff className="size-3 text-muted-foreground" aria-label="Muted" />}</li>;
          })}
        </ul>
      )}
    </section>
  );
}
