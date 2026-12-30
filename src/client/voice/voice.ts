/**
 * Voice chat: WebRTC audio mesh with signalling over the room WebSocket.
 * - The member with the smaller id offers, the other answers (no glare).
 * - Mic mute = track.enabled=false (no renegotiation). Device switch = replaceTrack.
 * - Listen-only works: a peer without a mic still receives audio.
 * - ICE: STUN by default; TURN relay credentials if the server has them configured (/api/voice/ice).
 * Mesh is fine for the 2–8 voices a party has; beyond that an SFU is needed (see docs/VOICE.md).
 */
import type { RoomView } from '../../shared/protocol.ts';
import { api } from '../lib/api.ts';
import { prefs } from '../lib/prefs.ts';
import { Store } from '../lib/store.ts';
import { netStatus, on, roomState, sendRtc, sendVoice } from '../net/room.ts';

export interface VoiceState {
  joined: boolean;
  muted: boolean;
  mic: 'unknown' | 'granted' | 'denied' | 'unavailable';
  speaking: Record<string, boolean>;
  peerState: Record<string, RTCPeerConnectionState | 'new'>;
  volume: Record<string, number>;
  devices: MediaDeviceInfo[];
  relay: boolean;
  error: string | null;
}
export const voice = new Store<VoiceState>({ joined: false, muted: true, mic: 'unknown', speaking: {}, peerState: {}, volume: {}, devices: [], relay: false, error: null });

interface Peer {
  id: string;
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  stream: MediaStream | null;
  analyser: AnalyserNode | null;
  pendingIce: RTCIceCandidateInit[];
  initiator: boolean;
  restarts: number;
}

let localStream: MediaStream | null = null;
let localAnalyser: AnalyserNode | null = null;
let iceServers: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const peers = new Map<string, Peer>();
let actx: AudioContext | null = null;
let meterTimer: ReturnType<typeof setInterval> | null = null;
let offRtc: (() => void) | null = null;
let offRoom: (() => void) | null = null;

const myId = () => roomState.get()?.me ?? '';

function patch(p: Partial<VoiceState>) {
  voice.set((v) => ({ ...v, ...p }));
}

async function getMic(): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    patch({ mic: 'unavailable' });
    return null;
  }
  try {
    const deviceId = prefs.get().micDevice;
    const s = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(deviceId ? { deviceId: { ideal: deviceId } } : {}) },
      video: false,
    });
    patch({ mic: 'granted', devices: (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput') });
    return s;
  } catch (e) {
    const name = (e as DOMException).name;
    patch({ mic: name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable', error: name === 'NotAllowedError' ? 'المتصفح منع المايك. اسمحله من إعدادات الموقع.' : 'ما لقينا مايك شغال.' });
    return null;
  }
}

function analyserFor(stream: MediaStream): AnalyserNode | null {
  try {
    actx ??= new AudioContext();
    if (actx.state !== 'running') actx.resume().catch(() => {});
    const src = actx.createMediaStreamSource(stream);
    const an = actx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    return an;
  } catch {
    return null;
  }
}

const buf = new Uint8Array(512);
function level(an: AnalyserNode | null): number {
  if (!an) return 0;
  an.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < an.fftSize; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / an.fftSize);
}

function startMeters() {
  if (meterTimer) return;
  const hold: Record<string, number> = {};
  meterTimer = setInterval(() => {
    const now = performance.now();
    const next: Record<string, boolean> = {};
    const me = myId();
    const v = voice.get();
    const entries: [string, AnalyserNode | null][] = [[me, v.muted ? null : localAnalyser], ...[...peers.values()].map((p) => [p.id, p.analyser] as [string, AnalyserNode | null])];
    for (const [id, an] of entries) {
      if (level(an) > 0.035) hold[id] = now;
      next[id] = now - (hold[id] ?? 0) < 350;
    }
    const prev = v.speaking;
    if (Object.keys(next).some((k) => next[k] !== !!prev[k]) || Object.keys(prev).some((k) => !(k in next))) patch({ speaking: next });
  }, 100);
}

function setPeerState(id: string, s: VoiceState['peerState'][string] | null) {
  voice.set((v) => {
    const ps = { ...v.peerState };
    if (s == null) delete ps[id];
    else ps[id] = s;
    return { ...v, peerState: ps };
  });
}

function makePeer(id: string, initiator: boolean): Peer {
  const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
  const audio = new Audio();
  audio.autoplay = true;
  audio.setAttribute('playsinline', '');
  const p: Peer = { id, pc, audio, stream: null, analyser: null, pendingIce: [], initiator, restarts: 0 };
  peers.set(id, p);
  applyVolume(id);
  pc.onicecandidate = (e) => e.candidate && sendRtc(id, { type: 'ice', c: e.candidate.toJSON() });
  pc.ontrack = (e) => {
    const stream = e.streams[0] ?? new MediaStream([e.track]);
    p.stream = stream;
    audio.srcObject = stream;
    audio.play().catch(() => patch({ error: 'اكبس على الشاشة عشان تسمع الصوت.' }));
    p.analyser = analyserFor(stream);
  };
  pc.onconnectionstatechange = () => {
    setPeerState(id, pc.connectionState);
    if (pc.connectionState === 'failed' && p.initiator && p.restarts < 3) {
      p.restarts += 1;
      offer(p, true);
    }
  };
  setPeerState(id, 'new');
  return p;
}

async function attachLocal(p: Peer) {
  const track = localStream?.getAudioTracks()[0] ?? null;
  for (const t of p.pc.getTransceivers()) {
    if (t.receiver.track.kind !== 'audio') continue;
    t.direction = 'sendrecv';
    await t.sender.replaceTrack(track);
    if (track) t.sender.setStreams?.(localStream!);
  }
}

async function offer(p: Peer, restart = false) {
  if (!p.pc.getTransceivers().length) p.pc.addTransceiver('audio', { direction: 'sendrecv' });
  await attachLocal(p);
  const o = await p.pc.createOffer({ iceRestart: restart });
  await p.pc.setLocalDescription(o);
  sendRtc(p.id, { type: 'offer', sdp: p.pc.localDescription });
}

function closePeer(id: string) {
  const p = peers.get(id);
  if (!p) return;
  peers.delete(id);
  p.pc.close();
  p.audio.srcObject = null;
  setPeerState(id, null);
}

async function onSignal(from: string, d: { type?: string; sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit }) {
  if (!voice.get().joined) return;
  if (d.type === 'bye') return closePeer(from);
  let p = peers.get(from);
  if (d.type === 'offer' && d.sdp) {
    if (p && p.initiator) return; // they should not offer to us; ignore glare
    p ??= makePeer(from, false);
    await p.pc.setRemoteDescription(d.sdp);
    await attachLocal(p);
    const a = await p.pc.createAnswer();
    await p.pc.setLocalDescription(a);
    sendRtc(from, { type: 'answer', sdp: p.pc.localDescription });
    for (const c of p.pendingIce.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
  } else if (d.type === 'answer' && d.sdp && p) {
    if (p.pc.signalingState !== 'have-local-offer') return;
    await p.pc.setRemoteDescription(d.sdp);
    for (const c of p.pendingIce.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
  } else if (d.type === 'ice' && d.c) {
    if (!p || !p.pc.remoteDescription) {
      (p ?? makePeer(from, false)).pendingIce.push(d.c);
      return;
    }
    await p.pc.addIceCandidate(d.c).catch(() => {});
  }
}

/** keep the mesh in sync with who has voice on */
function reconcile(room: RoomView | null) {
  if (!room || !voice.get().joined) return;
  const me = room.me;
  const want = new Set(room.members.filter((m) => m.id !== me && m.connected && m.voice.on).map((m) => m.id));
  for (const id of [...peers.keys()]) if (!want.has(id)) closePeer(id);
  for (const id of want) {
    if (peers.has(id)) continue;
    if (me < id) offer(makePeer(id, true)).catch((e) => console.warn('offer failed', e));
  }
}

let joining: Promise<void> | null = null;
export function joinVoice(): Promise<void> {
  if (voice.get().joined) return Promise.resolve();
  joining ??= doJoin().finally(() => (joining = null));
  return joining;
}
async function doJoin() {
  if (voice.get().joined) return;
  try {
    const ice = await api<{ iceServers: RTCIceServer[]; relay: boolean }>('/voice/ice');
    iceServers = ice.iceServers;
    patch({ relay: ice.relay });
  } catch {
    /* fall back to public STUN */
  }
  localStream = await getMic();
  if (localStream) localAnalyser = analyserFor(localStream);
  const muted = !localStream;
  localStream?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  patch({ joined: true, muted, error: localStream ? null : voice.get().error });
  offRtc = on('rtc', (m) => onSignal(m.from, m.d as never).catch((e) => console.warn('signal', e)));
  offRoom = roomState.subscribe(() => reconcile(roomState.get()));
  sendVoice(true, muted);
  startMeters();
  reconcile(roomState.get());
}

export function leaveVoice() {
  for (const id of [...peers.keys()]) {
    sendRtc(id, { type: 'bye' });
    closePeer(id);
  }
  localStream?.getTracks().forEach((t) => t.stop());
  localStream = null;
  localAnalyser = null;
  offRtc?.();
  offRoom?.();
  offRtc = offRoom = null;
  if (meterTimer) clearInterval(meterTimer);
  meterTimer = null;
  sendVoice(false, true);
  patch({ joined: false, muted: true, speaking: {}, peerState: {} });
}

export async function toggleMute() {
  const v = voice.get();
  if (!v.joined) return;
  if (!localStream) {
    // listen-only so far: ask for the mic now
    localStream = await getMic();
    if (!localStream) return;
    localAnalyser = analyserFor(localStream);
    for (const p of peers.values()) await attachLocal(p);
  }
  const muted = !v.muted;
  localStream.getAudioTracks().forEach((t) => (t.enabled = !muted));
  patch({ muted });
  sendVoice(true, muted);
}

export async function switchMic(deviceId: string) {
  prefs.set((p) => ({ ...p, micDevice: deviceId }));
  if (!voice.get().joined) return;
  const old = localStream;
  localStream = await getMic();
  if (!localStream) return;
  localStream.getAudioTracks().forEach((t) => (t.enabled = !voice.get().muted));
  localAnalyser = analyserFor(localStream);
  for (const p of peers.values()) await attachLocal(p);
  old?.getTracks().forEach((t) => t.stop());
}

function applyVolume(id: string) {
  const p = peers.get(id);
  if (!p) return;
  // note: iOS Safari ignores element volume (system volume only)
  p.audio.volume = Math.max(0, Math.min(1, (voice.get().volume[id] ?? 1) * prefs.get().voice));
}
export function setPeerVolume(id: string, v: number) {
  voice.set((s) => ({ ...s, volume: { ...s.volume, [id]: v } }));
  applyVolume(id);
}
prefs.subscribe(() => peers.forEach((_, id) => applyVolume(id)));

/** resume blocked audio elements after a user gesture */
export function resumeVoiceAudio() {
  for (const p of peers.values()) if (p.audio.paused && p.audio.srcObject) p.audio.play().catch(() => {});
  patch({ error: null });
}

// test hook (local development only): lets the browser voice test read connection state
if (['localhost', '127.0.0.1'].includes(location.hostname)) (window as unknown as { __voice: typeof voice }).__voice = voice;

// after a reconnect the server has forgotten our voice status (and peers dropped us): announce it again
let lastNet = netStatus.get();
netStatus.subscribe(() => {
  const now = netStatus.get();
  if (now === 'open' && lastNet !== 'open' && voice.get().joined) {
    for (const id of [...peers.keys()]) closePeer(id);
    sendVoice(true, voice.get().muted);
    setTimeout(() => reconcile(roomState.get()), 300);
  }
  lastNet = now;
});
