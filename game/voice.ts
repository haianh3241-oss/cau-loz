export type VoiceSignal = {
  id: number;
  from: number;
  to: number;
  kind: "offer" | "answer" | "ice";
  data: string;
  ts: number;
};

export type P2PGamePacket =
  | { t: "pos"; seat: number; x: number; y: number; vx: number; vy: number }
  | {
      t: "hit";
      seat: number;
      technique: string;
      aimX: number;
      pos: { x: number; y: number };
      serial: number;
      at: number;
    }
  | { t: "dash"; seat: number; dir: { x: number; y: number }; pos: { x: number; y: number } }
  | { t: "ping"; ts: number }
  | { t: "pong"; ts: number };

type SendSignalFn = (to: number, kind: "offer" | "answer" | "ice", data: string) => Promise<void>;

type PeerState = {
  seat: number;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  audio: HTMLAudioElement;
  analyser: AnalyserNode | null;
  buf: Uint8Array<ArrayBuffer> | null;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
  queue: Promise<void>;
  sender: RTCRtpSender | null;
  rttMs: number | null;
  transport: "p2p" | "turn" | "none";
  iceTimer: ReturnType<typeof setTimeout> | null;
  iceRestarts: number;
};

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.nextcloud.com:443" },
];

export class VoiceManager {
  private peers = new Map<number, PeerState>();
  private seenSignals = new Set<number>();
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localBuf: Uint8Array<ArrayBuffer> | null = null;
  private muted = true;
  private deafened = false;
  private mySeat = 0;
  private sendSignal: SendSignalFn | null = null;
  private onGamePacket: ((pkt: P2PGamePacket) => void) | null = null;
  private iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS;
  private iceFetchPromise: Promise<void> | null = null;

  private ensureIceServers() {
    if (this.iceFetchPromise || typeof fetch === "undefined") return;
    this.iceFetchPromise = fetch("/api/turn", {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ iceServers?: RTCIceServer[]; hasTurn?: boolean }>)
          : null,
      )
      .then((data) => {
        if (data?.iceServers && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          this.iceServers = data.iceServers;
          if (data.hasTurn) {
            for (const p of this.peers.values()) {
              if (p.pc.signalingState !== "closed") {
                try {
                  p.pc.setConfiguration({ iceServers: this.iceServers });
                  if (p.dc?.readyState !== "open") p.pc.restartIce();
                } catch {}
              }
            }
          }
        }
      })
      .catch(() => {});
  }

  private ensureAudioCtx() {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private attachAnalyser(stream: MediaStream): {
    analyser: AnalyserNode | null;
    buf: Uint8Array<ArrayBuffer> | null;
  } {
    const ctx = this.ensureAudioCtx();
    if (!ctx) return { analyser: null, buf: null };
    try {
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      return { analyser, buf: new Uint8Array(analyser.frequencyBinCount) };
    } catch {
      return { analyser: null, buf: null };
    }
  }

  async enableMic(): Promise<{ ok: boolean; error?: string }> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      return { ok: false, error: "Trình duyệt cần HTTPS (hoặc localhost) để dùng Micro." };
    }
    try {
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        const { analyser, buf } = this.attachAnalyser(this.localStream);
        this.localAnalyser = analyser;
        this.localBuf = buf;
      }
      this.muted = false;
      const track = this.localStream.getAudioTracks()[0] ?? null;
      if (track) track.enabled = true;

      for (const peer of this.peers.values()) {
        if (track) {
          if (peer.sender) {
            await peer.sender.replaceTrack(track).catch(() => {});
          } else {
            peer.sender = peer.pc.addTrack(track, this.localStream);
          }
        }
      }
      return { ok: true };
    } catch {
      return { ok: false, error: "Chưa được cấp quyền Micro." };
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
  }

  isMuted() {
    return this.muted || !this.localStream;
  }

  setDeafened(deafened: boolean) {
    this.deafened = deafened;
    for (const p of this.peers.values()) {
      p.audio.muted = deafened;
    }
  }

  private wireDataChannel(entry: PeerState, dc: RTCDataChannel) {
    entry.dc = dc;
    dc.onopen = () => {
      if (entry.iceTimer) {
        clearTimeout(entry.iceTimer);
        entry.iceTimer = null;
      }
      entry.iceRestarts = 0;
      try {
        dc.send(JSON.stringify({ t: "ping", ts: Date.now() }));
      } catch {}
    };
    dc.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      try {
        const pkt = JSON.parse(ev.data) as P2PGamePacket;
        if (pkt.t === "ping") {
          if (dc.readyState === "open") {
            dc.send(JSON.stringify({ t: "pong", ts: pkt.ts }));
          }
          return;
        }
        if (pkt.t === "pong") {
          const rtt = Math.max(1, Date.now() - pkt.ts);
          entry.rttMs =
            entry.rttMs === null ? rtt : Math.round(entry.rttMs * 0.65 + rtt * 0.35);
          return;
        }
        this.onGamePacket?.(pkt);
      } catch {}
    };
    dc.onclose = () => {
      if (entry.dc === dc) {
        entry.dc = null;
        entry.rttMs = null;
      }
    };
  }

  private scheduleIceWatch(entry: PeerState, delayMs: number) {
    if (entry.iceTimer) clearTimeout(entry.iceTimer);
    entry.iceTimer = setTimeout(() => {
      entry.iceTimer = null;
      if (entry.dc?.readyState === "open" || entry.pc.signalingState === "closed") return;
      if (entry.iceRestarts < 3) {
        entry.iceRestarts++;
        try {
          entry.pc.restartIce();
        } catch {}
      }
    }, delayMs);
  }

  private createPeer(peerSeat: number): PeerState {
    this.ensureIceServers();
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const audio = document.createElement("audio");
    audio.autoplay = true;
    audio.setAttribute("playsinline", "true");
    audio.muted = this.deafened;

    const entry: PeerState = {
      seat: peerSeat,
      pc,
      dc: null,
      audio,
      analyser: null,
      buf: null,
      makingOffer: false,
      ignoreOffer: false,
      pendingIce: [],
      queue: Promise.resolve(),
      sender: null,
      rttMs: null,
      transport: "none",
      iceTimer: null,
      iceRestarts: 0,
    };

    if (this.mySeat < peerSeat) {
      const dc = pc.createDataChannel("game", { ordered: false, maxRetransmits: 0 });
      this.wireDataChannel(entry, dc);
    }
    pc.ondatachannel = (ev) => {
      if (ev.channel.label === "game") {
        this.wireDataChannel(entry, ev.channel);
      }
    };

    // Only attach audio track if local mic is active (avoids iOS Safari mDNS/ICE stalls for DataChannel-only games)
    const track = this.localStream?.getAudioTracks()[0];
    if (track && this.localStream) {
      entry.sender = pc.addTrack(track, this.localStream);
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.sendSignal) {
        void this.sendSignal(peerSeat, "ice", JSON.stringify(ev.candidate));
      }
    };

    pc.onnegotiationneeded = () => {
      if (!this.sendSignal) return;
      entry.queue = entry.queue
        .then(async () => {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription && this.sendSignal) {
            await this.sendSignal(peerSeat, "offer", JSON.stringify(pc.localDescription));
          }
        })
        .catch(() => {})
        .finally(() => {
          entry.makingOffer = false;
        });
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      audio.srcObject = stream;
      void audio.play().catch(() => {});
      const { analyser, buf } = this.attachAnalyser(stream);
      entry.analyser = analyser;
      entry.buf = buf;
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === "connected" || st === "completed") {
        if (entry.iceTimer) {
          clearTimeout(entry.iceTimer);
          entry.iceTimer = null;
        }
        entry.iceRestarts = 0;
      } else if (st === "failed") {
        if (entry.iceRestarts < 3) {
          entry.iceRestarts++;
          pc.restartIce();
        }
      } else if (st === "disconnected") {
        this.scheduleIceWatch(entry, 2500);
      } else if (st === "checking") {
        this.scheduleIceWatch(entry, 5500);
      }
    };

    this.scheduleIceWatch(entry, 5500);
    this.peers.set(peerSeat, entry);
    return entry;
  }

  private closePeer(peerSeat: number) {
    const entry = this.peers.get(peerSeat);
    if (!entry) return;
    if (entry.iceTimer) {
      clearTimeout(entry.iceTimer);
      entry.iceTimer = null;
    }
    try {
      entry.dc?.close();
    } catch {}
    entry.pc.close();
    entry.audio.srcObject = null;
    entry.audio.remove();
    this.peers.delete(peerSeat);
  }

  nudgePeer(peerSeat: number) {
    const entry = this.peers.get(peerSeat);
    if (!entry || entry.dc?.readyState === "open") return;
    if (this.mySeat < peerSeat && entry.pc.signalingState === "stable" && entry.iceRestarts < 3) {
      entry.iceRestarts++;
      try {
        entry.pc.restartIce();
      } catch {}
    }
  }

  sendGamePacket(pkt: P2PGamePacket): boolean {
    let sent = false;
    let raw: string | null = null;
    for (const p of this.peers.values()) {
      if (p.dc && p.dc.readyState === "open") {
        if (raw === null) raw = JSON.stringify(pkt);
        try {
          p.dc.send(raw);
          sent = true;
        } catch {}
      }
    }
    return sent;
  }

  hasOpenGameChannel(): boolean {
    for (const p of this.peers.values()) {
      if (p.dc && p.dc.readyState === "open") return true;
    }
    return false;
  }

  pingPeers() {
    let raw: string | null = null;
    for (const p of this.peers.values()) {
      if (p.dc && p.dc.readyState === "open") {
        if (raw === null) raw = JSON.stringify({ t: "ping", ts: Date.now() });
        try {
          p.dc.send(raw);
        } catch {}
      }
    }
  }

  async getP2pPingStats(): Promise<{
    openCount: number;
    avgRttMs: number | null;
    transport: "p2p" | "turn" | "none";
  }> {
    let openCount = 0;
    let sum = 0;
    let rttCount = 0;
    let anyTurn = false;
    let anyP2p = false;
    for (const p of this.peers.values()) {
      if (p.dc && p.dc.readyState === "open") {
        openCount++;
        if (p.rttMs !== null) {
          sum += p.rttMs;
          rttCount++;
        }
        if (p.transport === "none") {
          try {
            const stats = await p.pc.getStats();
            let activeLocalId = "";
            let activeRemoteId = "";
            stats.forEach((rep) => {
              if (rep.type === "candidate-pair" && (rep as RTCIceCandidatePairStats).nominated) {
                activeLocalId = (rep as RTCIceCandidatePairStats).localCandidateId;
                activeRemoteId = (rep as RTCIceCandidatePairStats).remoteCandidateId;
              }
            });
            const localCand = activeLocalId ? stats.get(activeLocalId) : null;
            const remoteCand = activeRemoteId ? stats.get(activeRemoteId) : null;
            const isRelay =
              (localCand as { candidateType?: string } | null)?.candidateType === "relay" ||
              (remoteCand as { candidateType?: string } | null)?.candidateType === "relay";
            p.transport = isRelay ? "turn" : "p2p";
          } catch {
            p.transport = "p2p";
          }
        }
        if (p.transport === "turn") anyTurn = true;
        else anyP2p = true;
      } else {
        p.transport = "none";
      }
    }
    return {
      openCount,
      avgRttMs: rttCount > 0 ? Math.round(sum / rttCount) : null,
      transport: anyP2p ? "p2p" : anyTurn ? "turn" : "none",
    };
  }

  sync(
    players: boolean[],
    mySeat: number,
    signals: VoiceSignal[],
    sendSignal: SendSignalFn,
    onGamePacket?: (pkt: P2PGamePacket) => void,
  ) {
    this.mySeat = mySeat;
    this.sendSignal = sendSignal;
    if (onGamePacket) this.onGamePacket = onGamePacket;

    for (let s = 0; s < players.length; s++) {
      if (s === mySeat) continue;
      if (players[s]) {
        if (!this.peers.has(s)) {
          this.createPeer(s);
        }
      } else if (this.peers.has(s)) {
        this.closePeer(s);
      }
    }

    for (const sig of signals) {
      if (this.seenSignals.has(sig.id)) continue;
      this.seenSignals.add(sig.id);
      if (this.seenSignals.size > 200) {
        const first = this.seenSignals.values().next().value;
        if (first !== undefined) this.seenSignals.delete(first);
      }

      const peer = this.peers.get(sig.from) ?? (players[sig.from] ? this.createPeer(sig.from) : null);
      if (!peer) continue;

      const polite = mySeat > sig.from;
      peer.queue = peer.queue
        .then(async () => {
          if (sig.kind === "ice") {
            const cand = JSON.parse(sig.data) as RTCIceCandidateInit;
            if (peer.pc.remoteDescription) {
              await peer.pc.addIceCandidate(cand).catch(() => {});
            } else {
              peer.pendingIce.push(cand);
            }
            return;
          }

          const desc = JSON.parse(sig.data) as RTCSessionDescriptionInit;
          const readyForOffer =
            !peer.makingOffer &&
            (peer.pc.signalingState === "stable" || peer.ignoreOffer);
          const offerCollision = sig.kind === "offer" && !readyForOffer;
          peer.ignoreOffer = !polite && offerCollision;
          if (peer.ignoreOffer) return;

          await peer.pc.setRemoteDescription(desc);
          while (peer.pendingIce.length > 0) {
            const c = peer.pendingIce.shift()!;
            await peer.pc.addIceCandidate(c).catch(() => {});
          }
          if (sig.kind === "offer") {
            const track = this.localStream?.getAudioTracks()[0];
            if (track && this.localStream && !peer.sender) {
              peer.sender = peer.pc.addTrack(track, this.localStream);
            }
            await peer.pc.setLocalDescription();
            if (peer.pc.localDescription && this.sendSignal) {
              await this.sendSignal(sig.from, "answer", JSON.stringify(peer.pc.localDescription));
            }
          }
        })
        .catch(() => {});
    }
  }

  private sampleSpeaking(analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer> | null): boolean {
    if (!analyser || !buf) return false;
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / buf.length) > 0.032;
  }

  getSpeakingSeats(voiceFlags?: boolean[]): boolean[] {
    const out = [false, false, false, false];
    const anyVoice = !this.isMuted() || !!voiceFlags?.some(Boolean);
    if (!anyVoice) return out;
    if (!this.isMuted() && this.localStream) {
      out[this.mySeat] = this.sampleSpeaking(this.localAnalyser, this.localBuf);
    }
    if (!this.deafened) {
      for (const p of this.peers.values()) {
        if (voiceFlags && !voiceFlags[p.seat]) continue;
        out[p.seat] = this.sampleSpeaking(p.analyser, p.buf);
      }
    }
    return out;
  }

  destroy() {
    for (const s of [...this.peers.keys()]) this.closePeer(s);
    this.seenSignals.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.localAnalyser = null;
    this.localBuf = null;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.muted = true;
  }
}
