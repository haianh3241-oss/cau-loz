"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Gamepad2,
  UsersRound,
  User,
  Hash,
  Plus,
  Trophy,
  Copy,
  Link as LinkIcon,
  DoorOpen,
  Check,
  X,
  Keyboard,
  RotateCcw,
  Flame,
  Wind,
  Play,
  Footprints,
  Settings,
  Mic,
  MicOff,
  Move,
  Shirt,
  ChevronDown,
  BookOpen,
} from "lucide-react";
import Arena from "../game/Arena";
import Controls, { DEFAULT_HUD, type HudSettings } from "../game/Controls";
import { VoiceManager, type P2PGamePacket, type VoiceSignal } from "../game/voice";
import {
  BOTTOM_COLORS,
  BOTTOM_STYLES,
  FOOTWEAR_OPTIONS,
  RACKET_OPTIONS,
  SHIRT_COLORS,
  SHIRT_STYLES,
  defaultProfileForSeat,
  getRacketMeta,
  sanitizeProfile,
  type PlayerProfile,
} from "../game/profile";
import {
  canSmashNow,
  changeShuttle,
  hit,
  isBackhandZone,
  newMatch,
  step,
  team,
  triggerDash,
  type AiDifficulty,
  type CourtTheme,
  type DrillMode,
  type Match,
  type MatchEvent,
  type MatchFormat,
  type Point,
  type Technique,
} from "../game/match";
import { AI_LABELS } from "../game/ai";
import { DRILL_SPECS, newDrillMatch, stepDrill } from "../game/drills";
import { drawAthletePreview } from "../game/render";
import { sound, unlockAudio } from "../game/audio";

type Room = {
  code: string;
  seat: number;
  host: number;
  format?: MatchFormat;
  theme?: CourtTheme;
  players: boolean[];
  profiles?: PlayerProfile[];
  voice?: boolean[];
  signals?: VoiceSignal[];
  match: Match | null;
  now: number;
  hint?: string;
  rejectedSerial?: number;
};
type Mode = "lobby" | "practice" | "online";

const techniques = [
  {
    icon: Footprints,
    name: "Di chuyển, Lướt & Thể lực",
    action: "Cần trái / WASD · Shift/Space Lướt",
    text: "Chạy & đánh liên tiếp làm giảm thể lực. Dưới 20% VĐV toát mồ hôi & chống tay thở gấp khi đứng yên; dưới 10% bấm Lướt (14% TL) sẽ vấp ngã văng vợt!",
  },
  {
    icon: Wind,
    name: "Phông · Bỏ nhỏ · Ve cầu",
    action: "J/1 Phông · K/2 Bỏ nhỏ · L/3 Ve cầu",
    text: "Cầu lông nổ nhanh đầu pha và hãm tốc cuối sân. Ve cầu xoáy chéo sân & dùng để Kê vợt phản Smash!",
  },
  {
    icon: Flame,
    name: "Đập cầu · Nộ & Tay cầm",
    action: "U/4 Đập thường / Nộ Smash · Tay cầm",
    text: "Bấm Đập khi cầu cao (cầu thấp sẽ phản tạt ngang). Đầy 100% Nộ hồi +30% Thể lực (vẫn tiêu hao TL bình thường) tới khi tung Nộ Smash!",
  },
];

const label = (side: number) => (side === 0 ? "Đội Lime" : "Đội Hồng");

function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dialoginner">
        <div className="dialoghead">
          <h2>{title}</h2>
          <button className="iconbtn" aria-label="Đóng" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function WardrobePreview({ profile }: { profile: PlayerProfile }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const profileRef = useRef(profile);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const g = el.getContext("2d");
    if (!g) return;
    let raf = 0;
    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop);
      drawAthletePreview(g, el.width, el.height, profileRef.current, ms / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={180}
      height={160}
      className="wardrobepreview"
      aria-label="Xem trước trang phục nhân vật"
    />
  );
}

export default function Game() {
  const [mode, setMode] = useState<Mode>("lobby");
  const [room, setRoom] = useState<Room | null>(null);
  const [practice, setPractice] = useState<Match | null>(null);
  const [theme, setTheme] = useState<CourtTheme>("rooftop");
  const [format, setFormat] = useState<MatchFormat>("1v1");
  const [aiDiff, setAiDiff] = useState<AiDifficulty>("medium");
  const [roomOpen, setRoomOpen] = useState(false);
  const [dialog, setDialog] = useState<"join" | "leave" | "settings" | "wardrobe" | null>(null);
  const [settingsTab, setSettingsTab] = useState<"controls" | "guide">("controls");
  const [profile, setProfile] = useState<PlayerProfile>(() => defaultProfileForSeat(0, false));
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [offline, setOffline] = useState(false);
  const [padState, setPadState] = useState({ connected: false, touchHidden: false });
  const [offsetMs, setOffsetMs] = useState(0);
  const [hudSettings, setHudSettings] = useState<HudSettings>(DEFAULT_HUD);
  const [editingHud, setEditingHud] = useState(false);
  const [micMuted, setMicMuted] = useState(true);
  const [voiceDeafened, setVoiceDeafened] = useState(false);
  const [speakingSeats, setSpeakingSeats] = useState<boolean[]>([false, false, false, false]);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [p2pPingMs, setP2pPingMs] = useState<number | null>(null);
  const [p2pTransport, setP2pTransport] = useState<"p2p" | "turn" | "none">("none");
  const [wsLive, setWsLive] = useState(false);
  const [hud, setHud] = useState<{
    rageActive: boolean;
    staminaTier: 0 | 1 | 2;
    dashReady: boolean;
    canSmash: boolean;
    backhandHot: boolean;
    incomingSmash: boolean;
    hasNoRacket: boolean;
    stumbling: boolean;
  }>({
    rageActive: false,
    staminaTier: 2,
    dashReady: true,
    canSmash: false,
    backhandHot: false,
    incomingSmash: false,
    hasNoRacket: false,
    stumbling: false,
  });

  const hudLiveRef = useRef({ stamina: 100, rage: 0, dashCoolRatio: 0, fps: 60 });
  const session = useRef("");
  const serverOffset = useRef(0);
  const bestRtt = useRef(9999);
  const rttSamples = useRef<{ offset: number; rtt: number }[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const wsConnected = useRef(false);
  const p2pPosAt = useRef([0, 0, 0, 0]);
  const p2pFlightAt = useRef(0);
  const p2pPeersOpenRef = useRef(0);
  const lastWsPosAt = useRef(0);
  const lastUiKey = useRef("");
  const playedSoundSerial = useRef(-1);
  const lastPredictedSerial = useRef(-1);
  const predictedAt = useRef(0);
  const roomRef = useRef<Room | null>(null);
  const practiceRef = useRef<Match | null>(null);
  const matchRef = useRef<Match | null>(null);
  const profileRef = useRef<PlayerProfile>(defaultProfileForSeat(0, false));
  const joyDirRef = useRef<Point>({ x: 0, y: 0 });
  const speakingSeatsRef = useRef<boolean[]>([false, false, false, false]);
  const voiceMgr = useRef<VoiceManager | null>(null);
  const pttHeld = useRef(false);
  const generation = useRef(0);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soundOn = useRef(true);
  const lastSound = useRef("");
  const hitInFlight = useRef(false);
  const lastHudSync = useRef(0);
  const gestureBusy = useRef(false);

  const isMatch = (mode === "online" && !!room?.match) || mode === "practice";
  const m = mode === "online" ? (room?.match ?? null) : practice;
  const seat = mode === "online" ? (room?.seat ?? 0) : 0;
  const activeTheme: CourtTheme =
    mode === "online" ? (room?.theme ?? room?.match?.theme ?? theme) : theme;
  const activeFormat: MatchFormat =
    mode === "online"
      ? (room?.format ?? room?.match?.format ?? format)
      : (practice?.format ?? format);
  const visibleSeats = activeFormat === "1v1" ? [0, 2] : [0, 1, 2, 3];
  const roomFull = room ? visibleSeats.every((i) => room.players[i]) : false;

  const activeProfiles: PlayerProfile[] =
    mode === "online" && room?.profiles
      ? room.profiles
      : [
          profile,
          defaultProfileForSeat(1, true),
          defaultProfileForSeat(2, true),
          defaultProfileForSeat(3, true),
        ];

  const refreshHud = useCallback((match: Match | null, mySeat: number, now: number) => {
    if (!match) return;
    const p = match.players[mySeat];
    const rage = p?.rage ?? 0;
    const rageActive = !!p?.rageActive;
    const stamina = p?.stamina ?? 100;
    const canSmash = canSmashNow(match, mySeat, now);
    const backhandHot = isBackhandZone(match, mySeat, now);
    const incomingSmash =
      match.phase === "flight" &&
      (match.flight?.shot === "smash" || match.flight?.shot === "jump_smash") &&
      team(match.flight.sender) !== team(mySeat);
    const hasNoRacket = !!p?.droppedRacket;
    const stumbling = !!p && now < p.stumbleUntil;
    const dashCoolRatio =
      p && p.dashCooldown > now ? Math.min(1, (p.dashCooldown - now) / 1450) : 0;

    hudLiveRef.current.stamina = stamina;
    hudLiveRef.current.rage = rage;
    hudLiveRef.current.dashCoolRatio = dashCoolRatio;

    const staminaTier: 0 | 1 | 2 = stamina < 10 ? 0 : stamina <= 20 ? 1 : 2;
    const dashReady = dashCoolRatio <= 0.01;

    setHud((prev) =>
      prev.rageActive === rageActive &&
      prev.staminaTier === staminaTier &&
      prev.dashReady === dashReady &&
      prev.canSmash === canSmash &&
      prev.backhandHot === backhandHot &&
      prev.incomingSmash === incomingSmash &&
      prev.hasNoRacket === hasNoRacket &&
      prev.stumbling === stumbling
        ? prev
        : {
            rageActive,
            staminaTier,
            dashReady,
            canSmash,
            backhandHot,
            incomingSmash,
            hasNoRacket,
            stumbling,
          },
    );
  }, []);

  useEffect(() => {
    matchRef.current =
      mode === "practice" ? practiceRef.current : mode === "online" ? (roomRef.current?.match ?? null) : null;
  }, [mode, room, practice]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const notice = useCallback((s: string) => {
    setHint(s);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(""), 2200);
  }, []);

  const unlock = useCallback(() => {
    if (soundOn.current) unlockAudio();
  }, []);

  const getVoice = useCallback(() => {
    if (!voiceMgr.current) voiceMgr.current = new VoiceManager();
    return voiceMgr.current;
  }, []);

  const api = useCallback(
    async (op: string, roomCode: string, extra: Record<string, unknown> = {}) => {
      const res = await fetch("/api/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op, key: session.current, code: roomCode, ...extra }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json().catch(() => ({ error: "Máy chủ chưa phản hồi." }))) as Room & {
        error?: string;
      };
      if (!res.ok) {
        throw Object.assign(new Error(data.error || "Không thể kết nối phòng."), {
          status: res.status,
        });
      }
      return data as Room;
    },
    [],
  );

  const updateClockOffset = useCallback((serverNow: number, rtt: number) => {
    const sample = serverNow - (Date.now() - rtt * 0.5);
    const buf = rttSamples.current;
    buf.push({ offset: sample, rtt });
    if (buf.length > 6) buf.shift();
    let best = buf[0];
    for (let i = 1; i < buf.length; i++) {
      if (buf[i].rtt < best.rtt) best = buf[i];
    }
    if (bestRtt.current >= 9000) {
      bestRtt.current = best.rtt;
      serverOffset.current = best.offset;
      setOffsetMs(best.offset);
      return;
    }
    if (rtt <= best.rtt * 1.35 + 18) {
      bestRtt.current = Math.min(bestRtt.current * 1.03, best.rtt);
      const inFlight = matchRef.current?.phase === "flight";
      const drift = Math.abs(best.offset - serverOffset.current);
      const alpha = inFlight ? (drift > 120 ? 0.35 : 0.08) : 0.3;
      const next = serverOffset.current + (best.offset - serverOffset.current) * alpha;
      serverOffset.current = next;
      setOffsetMs((prev) => (Math.abs(prev - next) >= 12 ? next : prev));
    }
  }, []);

  const handleP2PPacket = useCallback((pkt: P2PGamePacket) => {
    const live = matchRef.current;
    const r = roomRef.current;
    if (!live || !r || pkt.t === "ping" || pkt.t === "pong" || pkt.seat === r.seat) return;
    const now = Date.now() + serverOffset.current;

    if (pkt.t === "pos" && live.phase === "flight") {
      const ps = live.players[pkt.seat];
      if (ps) {
        ps.pos = { x: pkt.x, y: pkt.y };
        ps.vel = { x: pkt.vx, y: pkt.vy };
        p2pPosAt.current[pkt.seat] = Date.now();
      }
      return;
    }

    if (pkt.t === "dash" && live.phase === "flight") {
      const ps = live.players[pkt.seat];
      if (ps) ps.pos = pkt.pos;
      if (triggerDash(live, pkt.seat, pkt.dir, now) && soundOn.current && now >= (ps?.stumbleUntil ?? 0)) {
        sound("dash");
      }
      return;
    }

    if (pkt.t === "hit" && (live.serial === pkt.serial || (live.phase === "serve" && pkt.serial >= live.serial))) {
      const err = hit(
        live,
        pkt.seat,
        { technique: pkt.technique as Technique, aimX: pkt.aimX, pos: pkt.pos },
        now,
        pkt.at,
      );
      if (!err && live.phase === "flight" && live.flight) {
        p2pFlightAt.current = Date.now();
        playedSoundSerial.current = live.serial;
        if (soundOn.current) sound(live.flight.shot);
      }
    }
  }, []);

  const syncVoice = useCallback(
    (r: Room) => {
      const vm = getVoice();
      void vm.sync(
        r.players,
        r.seat,
        r.signals ?? [],
        async (to, kind, payloadData) => {
          if (wsConnected.current && wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({ t: "op", op: "signal", payload: { to, kind, data: payloadData } }),
            );
            return;
          }
          await api("signal", r.code, { to, kind, data: payloadData }).catch(() => {});
        },
        handleP2PPacket,
      );
    },
    [api, getVoice, handleP2PPacket],
  );

  const apply = useCallback(
    (data: Room, start: number) => {
      if (roomRef.current?.code === data.code && data.now < roomRef.current.now) return;
      if (start > 0) {
        const rtt = Math.max(2, Date.now() - start);
        updateClockOffset(data.now, rtt);
        setPingMs((prev) => (prev === null ? Math.round(rtt) : Math.round(prev * 0.7 + rtt * 0.3)));
      }

      const prev = roomRef.current?.match;
      const rejectedPrediction =
        data.rejectedSerial !== undefined && data.rejectedSerial === lastPredictedSerial.current;
      const peerWonSerialRace =
        !!prev &&
        !!data.match &&
        data.match.serial === prev.serial &&
        !!data.match.flight &&
        !!prev.flight &&
        data.match.flight.sender !== data.seat &&
        prev.flight.sender === data.seat;

      if (rejectedPrediction || peerWonSerialRace) {
        lastPredictedSerial.current = -1;
        predictedAt.current = 0;
        if (data.hint) notice(data.hint);
      }

      if (
        !rejectedPrediction &&
        !data.hint &&
        prev &&
        data.match &&
        data.match.phase === "flight" &&
        data.match.serial < prev.serial &&
        (Date.now() - predictedAt.current < 550 || Date.now() - p2pFlightAt.current < 550)
      ) {
        data.match = prev;
      } else if (
        prev &&
        data.match &&
        prev.phase === "flight" &&
        data.match.phase === "flight"
      ) {
        // Client-authoritative local movement: NEVER rubber-band local player when serial advances!
        const locPrev = prev.players[data.seat];
        const locSrv = data.match.players[data.seat];
        if (locPrev && locSrv) {
          locSrv.pos = locPrev.pos;
          locSrv.vel = locPrev.vel;
          locSrv.dashUntil = locPrev.dashUntil;
          locSrv.dashDir = locPrev.dashDir;
          locSrv.recoverUntil = locPrev.recoverUntil;
          locSrv.stamina = locPrev.stamina;
          if (locPrev.stumbleUntil > locSrv.stumbleUntil) {
            locSrv.stumbleUntil = locPrev.stumbleUntil;
          }
        }
        const nowWall = Date.now();
        for (let i = 0; i < 4; i++) {
          if (i !== data.seat && nowWall - p2pPosAt.current[i] < 450) {
            data.match.players[i].pos = prev.players[i].pos;
            data.match.players[i].vel = prev.players[i].vel;
          }
        }
      }

      if (!data.profiles && roomRef.current?.profiles) {
        data.profiles = roomRef.current.profiles;
      }

      const wasPlaying = !!prev;
      const nowPlaying = !!data.match;
      if (!wasPlaying && nowPlaying) {
        setRoomOpen(false);
      }

      roomRef.current = data;
      matchRef.current = data.match;
      if (data.theme) setTheme(data.theme);
      if (data.format) setFormat(data.format);
      setOffline(false);
      refreshHud(data.match, data.seat, Date.now() + serverOffset.current);
      sessionStorage.setItem("r21-room", data.code);

      const mNow = data.match;
      const profKey = (data.profiles ?? []).map((p) => `${p.name}|${p.shirtStyle}${p.shirtColor}${p.bottomStyle}${p.bottomColor}${p.footwear}${p.racket}`).join(",");
      const uiKey =
        data.code +
        ":" +
        data.seat +
        ":" +
        data.host +
        ":" +
        (data.format ?? "") +
        ":" +
        (data.theme ?? "") +
        ":" +
        data.players.join("") +
        ":" +
        (data.voice ?? []).join("") +
        ":" +
        profKey +
        ":" +
        (mNow ? `${mNow.serial}:${mNow.phase}:${mNow.score[0]}:${mNow.score[1]}:${mNow.server}` : "none");

      if (lastUiKey.current !== uiKey) {
        lastUiKey.current = uiKey;
        setRoom(data);
      }
      setMode("online");

      const playerCount = data.players.filter(Boolean).length;
      if (playerCount > 1 || voiceMgr.current || data.voice?.some(Boolean) || (data.signals && data.signals.length > 0)) {
        syncVoice(data);
      }
    },
    [notice, refreshHud, syncVoice, updateClockOffset],
  );

  const booted = useRef(false);

  const enter = useCallback(
    async (op: "create" | "join", roomCode: string) => {
      if (gestureBusy.current) return;
      gestureBusy.current = true;
      setBusy(true);
      setError("");
      const g = ++generation.current;
      const t = Date.now();
      try {
        const extra =
          op === "create"
            ? { theme, format, profile: profileRef.current }
            : { profile: profileRef.current };
        const data = await api(op, roomCode, extra);
        if (g !== generation.current) return;
        apply(data, t);
        setDialog(null);
        setRoomOpen(true);
        setHint("");
        const u = new URL(location.href);
        u.searchParams.set("room", data.code);
        history.replaceState(null, "", u);
        setCode("");
      } catch (e) {
        if (g === generation.current) {
          setError((e as Error).message);
          if (op === "join") {
            setDialog("join");
            sessionStorage.removeItem("r21-room");
          }
        }
      } finally {
        gestureBusy.current = false;
        setBusy(false);
      }
    },
    [api, apply, format, theme],
  );

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    session.current = sessionStorage.getItem("r21-key") || crypto.randomUUID();
    sessionStorage.setItem("r21-key", session.current);
    soundOn.current = localStorage.getItem("r21-sound") !== "off";
    setEnabled(soundOn.current);
    const savedTheme = localStorage.getItem("r21-theme");
    if (savedTheme === "arena" || savedTheme === "garden" || savedTheme === "rooftop") setTheme(savedTheme);
    const savedFormat = localStorage.getItem("r21-format");
    if (savedFormat === "1v1" || savedFormat === "2v2") setFormat(savedFormat);
    try {
      const savedProfile = JSON.parse(localStorage.getItem("cauloz-profile") || "null");
      if (savedProfile && typeof savedProfile === "object") {
        const clean = sanitizeProfile(savedProfile, 0);
        profileRef.current = clean;
        setProfile(clean);
      }
    } catch {}
    try {
      const savedHud = JSON.parse(localStorage.getItem("r21-hud") || "null");
      if (savedHud && typeof savedHud === "object") {
        setHudSettings({
          ...DEFAULT_HUD,
          ...savedHud,
          joy: savedHud.joy ?? DEFAULT_HUD.joy,
          dash: savedHud.dash ?? DEFAULT_HUD.dash,
          actions: savedHud.actions ?? DEFAULT_HUD.actions,
        });
      }
    } catch {}
    const invite = new URLSearchParams(location.search).get("room") || sessionStorage.getItem("r21-room");
    if (invite) {
      setCode(invite);
      void enter("join", invite);
    }
  }, [enter]);

  useEffect(() => {
    return () => {
      if (hintTimer.current) clearTimeout(hintTimer.current);
      voiceMgr.current?.destroy();
    };
  }, []);

  const reset = useCallback(() => {
    generation.current++;
    wsConnected.current = false;
    try {
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;
    bestRtt.current = 9999;
    rttSamples.current = [];
    p2pFlightAt.current = 0;
    lastUiKey.current = "";
    playedSoundSerial.current = -1;
    lastPredictedSerial.current = -1;
    roomRef.current = null;
    practiceRef.current = null;
    matchRef.current = null;
    lastSound.current = "";
    pttHeld.current = false;
    voiceMgr.current?.destroy();
    voiceMgr.current = null;
    setMicMuted(true);
    setVoiceDeafened(false);
    setPingMs(null);
    setP2pPingMs(null);
    setP2pTransport("none");
    setWsLive(false);
    p2pPeersOpenRef.current = 0;
    speakingSeatsRef.current = [false, false, false, false];
    setSpeakingSeats([false, false, false, false]);
    setMode("lobby");
    setRoom(null);
    setPractice(null);
    setError("");
    setHint("");
    setDialog(null);
    setRoomOpen(false);
    setOffline(false);
    sessionStorage.removeItem("r21-room");
    const u = new URL(location.href);
    u.searchParams.delete("room");
    history.replaceState(null, "", u);
  }, []);

  useEffect(() => {
    if (mode !== "online" || !room?.code) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let pingTimer: ReturnType<typeof setInterval>;
    let reconnectTimer: ReturnType<typeof setTimeout>;
    let backoffMs = 600;
    let lastPongAt = Date.now();
    const c = room.code;
    const g = generation.current;

    const proto = location.protocol === "https:" ? "wss:" : "ws:";

    const connectWs = () => {
      if (cancelled || generation.current !== g) return;
      clearInterval(pingTimer);
      try {
        const ws = new WebSocket(`${proto}//${location.host}/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (cancelled || generation.current !== g) {
            ws.close();
            return;
          }
          backoffMs = 600;
          lastPongAt = Date.now();
          wsConnected.current = true;
          setWsLive(true);
          ws.send(JSON.stringify({ t: "auth", code: c, key: session.current }));
          ws.send(JSON.stringify({ t: "ping", ts: Date.now() }));
          pingTimer = setInterval(() => {
            if (ws.readyState !== WebSocket.OPEN) return;
            if (!document.hidden && Date.now() - lastPongAt > 5500) {
              try {
                ws.close();
              } catch {}
              return;
            }
            if (!document.hidden) {
              ws.send(JSON.stringify({ t: "ping", ts: Date.now() }));
            }
          }, 1800);
        };

        ws.onmessage = (ev) => {
          if (cancelled || generation.current !== g) return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          } catch {
            return;
          }
          if (msg.t === "pong" && typeof msg.ts === "number" && typeof msg.now === "number") {
            lastPongAt = Date.now();
            const rtt = Math.max(2, lastPongAt - msg.ts);
            setPingMs((prev) => (prev === null ? Math.round(rtt) : Math.round(prev * 0.6 + rtt * 0.4)));
            updateClockOffset(msg.now, rtt);
            return;
          }
          if (msg.t === "pos" && typeof msg.seat === "number") {
            const live = matchRef.current;
            const r = roomRef.current;
            if (
              live &&
              r &&
              msg.seat !== r.seat &&
              live.phase === "flight" &&
              Date.now() - p2pPosAt.current[msg.seat] > 400
            ) {
              const ps = live.players[msg.seat];
              if (ps) {
                ps.pos = { x: Number(msg.x), y: Number(msg.y) };
                ps.vel = { x: Number(msg.vx), y: Number(msg.vy) };
              }
            }
            return;
          }
          if (msg.t === "peer_ready" && typeof msg.seat === "number") {
            voiceMgr.current?.nudgePeer(msg.seat);
            return;
          }
          if (msg.t === "sig" && msg.signal) {
            const cur = roomRef.current;
            if (cur) {
              syncVoice({ ...cur, signals: [msg.signal as VoiceSignal] });
            }
            return;
          }
          if (msg.t === "err") {
            if ([403, 404].includes(Number(msg.status) || 0)) {
              reset();
              setError(String(msg.error || "Mất kết nối phòng."));
            }
            return;
          }
          if (msg.t === "room") {
            const roomMsg = msg as unknown as Room;
            apply(roomMsg, 0);
            if (roomMsg.hint) notice(roomMsg.hint);
          }
        };

        ws.onerror = () => {
          wsConnected.current = false;
        };
        ws.onclose = () => {
          wsConnected.current = false;
          setWsLive(false);
          clearInterval(pingTimer);
          if (!cancelled && generation.current === g) {
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(connectWs, backoffMs);
            backoffMs = Math.min(4000, backoffMs * 2);
          }
        };
      } catch {
        wsConnected.current = false;
        setWsLive(false);
        if (!cancelled && generation.current === g) {
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connectWs, backoffMs);
          backoffMs = Math.min(4000, backoffMs * 2);
        }
      }
    };

    connectWs();

    const poll = async () => {
      const t = Date.now();
      if (!wsConnected.current) {
        try {
          const cur = roomRef.current;
          const syncExtra =
            cur?.match?.phase === "flight"
              ? {
                  pos: cur.match.players[cur.seat].pos,
                  vel: cur.match.players[cur.seat].vel,
                }
              : {};
          const data = await api("get", c, syncExtra);
          if (!cancelled && generation.current === g) apply(data, t);
        } catch (e) {
          if (!cancelled && generation.current === g) {
            if ([403, 404].includes((e as { status?: number }).status ?? 0)) {
              reset();
              setError((e as Error).message);
              return;
            }
            setOffline(true);
          }
        }
      }
      if (!cancelled) {
        const curRoom = roomRef.current;
        const curMatch = curRoom?.match;
        const voiceBusy = !!curRoom?.voice?.some(Boolean);
        const delay = document.hidden
          ? 2000
          : wsConnected.current
            ? 3500
            : curMatch?.phase === "over"
              ? 1200
              : curMatch
                ? 150
                : voiceBusy
                  ? 360
                  : 800;
        timer = setTimeout(poll, delay);
      }
    };
    timer = setTimeout(poll, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(reconnectTimer);
      clearInterval(pingTimer);
      wsConnected.current = false;
      setWsLive(false);
      try {
        wsRef.current?.close();
      } catch {}
      wsRef.current = null;
    };
  }, [mode, room?.code, api, apply, notice, reset, syncVoice, updateClockOffset]);

  useEffect(() => {
    if (mode !== "online") return;
    let tickCount = 0;
    const id = setInterval(() => {
      const mgr = voiceMgr.current;
      const r = roomRef.current;
      if (!mgr) return;
      const next = mgr.getSpeakingSeats(r?.voice);
      speakingSeatsRef.current = next;
      setSpeakingSeats((prev) =>
        prev[0] === next[0] && prev[1] === next[1] && prev[2] === next[2] && prev[3] === next[3]
          ? prev
          : next,
      );
      if (++tickCount % 12 === 0 && !document.hidden) {
        mgr.pingPeers();
        void mgr.getP2pPingStats().then((stats) => {
          p2pPeersOpenRef.current = stats.openCount;
          setP2pPingMs(stats.avgRttMs);
          setP2pTransport(stats.transport);
        });
      }
    }, 100);
    return () => clearInterval(id);
  }, [mode]);

  const buildLocalProfiles = useCallback(
    (p: PlayerProfile) => [
      p,
      defaultProfileForSeat(1, true),
      defaultProfileForSeat(2, true),
      defaultProfileForSeat(3, true),
    ],
    [],
  );

  const startPracticeWith = useCallback(
    (chosenFormat: MatchFormat, chosenDiff?: AiDifficulty) => {
      unlock();
      setError("");
      lastSound.current = "";
      const now = Date.now();
      const diff = chosenDiff ?? aiDiff;
      const profiles = buildLocalProfiles(profileRef.current).map((p, idx) =>
        idx > 0 ? { ...p, name: AI_LABELS[diff] } : p,
      );
      const game = newMatch(now, theme, chosenFormat, profiles, diff);
      practiceRef.current = game;
      matchRef.current = game;
      refreshHud(game, 0, now);
      setPractice({ ...game });
      setMode("practice");
      setHint("");
      setDialog(null);
      setRoomOpen(false);
    },
    [aiDiff, buildLocalProfiles, refreshHud, theme, unlock],
  );

  const startPractice = useCallback(() => startPracticeWith(format), [startPracticeWith, format]);

  const startDrill = useCallback(
    (drillMode: DrillMode) => {
      unlock();
      setError("");
      lastSound.current = "";
      const now = Date.now();
      const game = newDrillMatch(now, drillMode, theme, profileRef.current);
      practiceRef.current = game;
      matchRef.current = game;
      refreshHud(game, 0, now);
      setPractice({ ...game });
      setMode("practice");
      setHint("");
      setDialog(null);
      setRoomOpen(false);
    },
    [refreshHud, theme, unlock],
  );

  const onTickPractice = useCallback(
    (now: number, dtMs: number) => {
      if (mode !== "practice" || dialog || editingHud || roomOpen) return;
      const game = practiceRef.current;
      if (!game) return;
      const prevSerial = game.serial;
      const prevPhase = game.phase;
      if (game.drill) stepDrill(game, now, dtMs);
      else step(game, now, [false, true, true, true], dtMs);

      if (game.serial !== prevSerial || game.phase !== prevPhase) {
        lastHudSync.current = now;
        refreshHud(game, 0, now);
        setPractice({ ...game, score: [...game.score] });
      } else if (now - lastHudSync.current > 75) {
        lastHudSync.current = now;
        refreshHud(game, 0, now);
      }
    },
    [mode, dialog, editingHud, roomOpen, refreshHud],
  );

  useEffect(() => {
    if (!isMatch || !m) return;
    const id = mode + ":" + m.serial + ":" + m.phase;
    if (lastSound.current === id) return;
    lastSound.current = id;
    if (soundOn.current) {
      if (m.phase === "flight" && playedSoundSerial.current !== m.serial) {
        sound(m.flight!.shot);
      }
      if (m.phase === "point" || m.phase === "over") sound("point");
    }
  }, [isMatch, m, m?.serial, m?.phase, mode]);

  useEffect(() => {
    if (mode !== "online" || !room?.match) return;
    const id = setInterval(() => {
      const r = roomRef.current;
      if (r?.match) refreshHud(r.match, r.seat, Date.now() + serverOffset.current);
    }, 75);
    return () => clearInterval(id);
  }, [mode, room?.match, refreshHud]);

  const sendRealtimeOp = useCallback(
    (op: string, payload: Record<string, unknown>) => {
      if (!roomRef.current) return;
      if (wsConnected.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ t: "op", op, payload }));
        return;
      }
      void api(op, roomRef.current.code, payload).catch(() => {});
    },
    [api],
  );

  const handleLocalMove = useCallback(
    (pos: Point, vel: Point) => {
      const r = roomRef.current;
      if (mode !== "online" || !r) return;
      const r3 = (n: number) => Math.round(n * 1000) / 1000;
      const px = r3(pos.x);
      const py = r3(pos.y);
      const vx = r3(vel.x);
      const vy = r3(vel.y);
      voiceMgr.current?.sendGamePacket({
        t: "pos",
        seat: r.seat,
        x: px,
        y: py,
        vx,
        vy,
      });
      const remoteHumanCount = r.players.filter((filled, idx) => filled && idx !== r.seat).length;
      const fullP2p = remoteHumanCount > 0 && p2pPeersOpenRef.current >= remoteHumanCount;
      const wall = Date.now();
      if (
        wsConnected.current &&
        wsRef.current?.readyState === WebSocket.OPEN &&
        (!fullP2p || wall - lastWsPosAt.current >= 95)
      ) {
        lastWsPosAt.current = wall;
        wsRef.current.send(JSON.stringify({ t: "pos", x: px, y: py, vx, vy }));
      }
    },
    [mode],
  );

  const playTechnique = useCallback(
    async (technique: Technique, aimXOverride?: number) => {
      const liveMatch = matchRef.current;
      if (!isMatch || !liveMatch || liveMatch.phase === "over") return;
      unlock();
      const aimX = aimXOverride ?? joyDirRef.current.x;

      if (mode === "practice") {
        const warning = hit(liveMatch, 0, { technique, aimX }, Date.now());
        if (warning) notice(warning);
        else {
          setHint("");
          setPractice({ ...liveMatch });
        }
        return;
      }

      const r = roomRef.current;
      if (!r) return;
      const preSerial = liveMatch.serial;
      if (liveMatch.phase === "flight" && lastPredictedSerial.current === preSerial) return;

      const clientNow = Date.now() + serverOffset.current;
      const posSnap = { ...liveMatch.players[r.seat].pos };
      const canPredict =
        liveMatch.phase === "serve" ||
        (liveMatch.phase === "flight" && liveMatch.flight && team(liveMatch.flight.sender) !== team(r.seat));

      if (canPredict) {
        const warning = hit(liveMatch, r.seat, { technique, aimX }, clientNow);
        if (warning) {
          notice(warning);
          return;
        }
        setHint("");
        lastPredictedSerial.current = preSerial;
        predictedAt.current = Date.now();
        if (liveMatch.phase === "flight" && liveMatch.flight) {
          playedSoundSerial.current = liveMatch.serial;
          if (soundOn.current) sound(liveMatch.flight.shot);
          voiceMgr.current?.sendGamePacket({
            t: "hit",
            seat: r.seat,
            technique,
            aimX,
            pos: posSnap,
            serial: preSerial,
            at: clientNow,
          });
        }
        refreshHud(liveMatch, r.seat, clientNow);
      }

      if (wsConnected.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            t: "op",
            op: "hit",
            payload: { technique, aimX, pos: posSnap, serial: preSerial, clientAt: clientNow },
          }),
        );
        return;
      }

      if (hitInFlight.current) return;
      const g = generation.current;
      const t = Date.now();
      hitInFlight.current = true;
      try {
        const data = await api("hit", r.code, {
          technique,
          aimX,
          pos: posSnap,
          serial: preSerial,
          clientAt: clientNow,
        });
        if (g === generation.current) {
          apply(data, t);
          if (data.hint) notice(data.hint);
        }
      } catch {
        if (g === generation.current) notice("Mất kết nối, đang thử lại…");
      } finally {
        hitInFlight.current = false;
      }
    },
    [api, apply, isMatch, mode, notice, refreshHud, unlock],
  );

  const handleDash = useCallback(
    (dirOverride?: Point) => {
      const liveMatch = matchRef.current;
      if (!isMatch || !liveMatch || liveMatch.phase !== "flight") return;
      unlock();
      const dir = dirOverride ?? joyDirRef.current;
      const now = Date.now() + (mode === "online" ? serverOffset.current : 0);
      if (triggerDash(liveMatch, seat, dir, now)) {
        const stumbled = now < liveMatch.players[seat].stumbleUntil;
        if (soundOn.current && !stumbled) sound("dash");
        if (mode === "practice") setPractice({ ...liveMatch });
        else if (roomRef.current) {
          const posSnap = liveMatch.players[seat].pos;
          voiceMgr.current?.sendGamePacket({ t: "dash", seat, dir, pos: posSnap });
          sendRealtimeOp("dash", { dir, pos: posSnap, serial: liveMatch.serial });
        }
      }
    },
    [isMatch, mode, seat, sendRealtimeOp, unlock],
  );

  const handleCallout = useCallback(
    (text: string) => {
      const liveMatch = matchRef.current;
      if (!liveMatch) return;
      const now = Date.now() + (mode === "online" ? serverOffset.current : 0);
      liveMatch.players[seat].callout = { text, until: now + 1600 };
      if (mode === "online" && roomRef.current) {
        sendRealtimeOp("callout", { text });
      }
    },
    [mode, seat, sendRealtimeOp],
  );

  const handleChangeShuttle = useCallback(() => {
    const liveMatch = matchRef.current;
    if (!liveMatch) return;
    const now = Date.now() + (mode === "online" ? serverOffset.current : 0);
    if (changeShuttle(liveMatch, seat, now)) {
      if (soundOn.current) sound("pickup");
      if (mode === "practice") setPractice({ ...liveMatch });
      else if (roomRef.current) sendRealtimeOp("shuttle", {});
      notice("Đã đổi quả cầu mới 100%!");
    }
  }, [mode, notice, seat, sendRealtimeOp]);

  const updateHudSettings = useCallback((next: HudSettings) => {
    setHudSettings(next);
    localStorage.setItem("r21-hud", JSON.stringify(next));
  }, []);

  const resetHudSettings = useCallback(() => {
    setHudSettings(DEFAULT_HUD);
    localStorage.setItem("r21-hud", JSON.stringify(DEFAULT_HUD));
    notice("Đã đặt lại vị trí mặc định");
  }, [notice]);

  const updateProfile = useCallback(
    (next: PlayerProfile) => {
      setProfile(next);
      profileRef.current = next;
      localStorage.setItem("cauloz-profile", JSON.stringify(next));
      if (practiceRef.current?.profiles) {
        practiceRef.current.profiles[0] = next;
      }
      if (mode === "online" && roomRef.current) {
        sendRealtimeOp("profile", { profile: next });
      }
    },
    [mode, sendRealtimeOp],
  );

  const toggleMic = useCallback(async () => {
    if (mode !== "online" || !roomRef.current) return;
    const vm = getVoice();
    if (micMuted) {
      const res = await vm.enableMic();
      if (!res.ok) {
        notice(res.error || "Không mở được micro");
        return;
      }
      vm.setMuted(false);
      setMicMuted(false);
      const r = roomRef.current;
      syncVoice(r);
      void api("voice", r.code, { active: true }).catch(() => {});
      notice("Đã bật Mic");
    } else {
      vm.setMuted(true);
      setMicMuted(true);
      void api("voice", roomRef.current.code, { active: false }).catch(() => {});
      notice("Đã tắt Mic");
    }
  }, [api, getVoice, micMuted, mode, notice, syncVoice]);

  const handlePtt = useCallback(
    async (held: boolean) => {
      pttHeld.current = held;
      if (mode !== "online" || !roomRef.current) return;
      const vm = getVoice();
      if (held) {
        const res = await vm.enableMic();
        if (!res.ok) {
          notice(res.error || "Không mở được micro");
          return;
        }
        if (!pttHeld.current) {
          vm.setMuted(true);
          return;
        }
        vm.setMuted(false);
        setMicMuted(false);
        const r = roomRef.current;
        syncVoice(r);
        void api("voice", r.code, { active: true }).catch(() => {});
      } else {
        vm.setMuted(true);
        setMicMuted(true);
        void api("voice", roomRef.current.code, { active: false }).catch(() => {});
      }
    },
    [api, getVoice, mode, notice, syncVoice],
  );

  const toggleVoiceDeafen = useCallback(() => {
    const next = !voiceDeafened;
    setVoiceDeafened(next);
    getVoice().setDeafened(next);
    notice(next ? "Đã tắt nghe Voice Chat" : "Đã bật nghe Voice Chat");
  }, [getVoice, notice, voiceDeafened]);

  useEffect(() => {
    if (mode !== "online") return;
    const isInput = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA");
    const down = (e: KeyboardEvent) => {
      if (e.repeat || dialog || isInput(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === "m" && !hudSettings.ptt) void toggleMic();
      else if (k === "v" && hudSettings.ptt) void handlePtt(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "v" && hudSettings.ptt && pttHeld.current) {
        void handlePtt(false);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [dialog, handlePtt, hudSettings.ptt, mode, toggleMic]);

  const changeFormat = async (next: MatchFormat) => {
    setFormat(next);
    localStorage.setItem("r21-format", next);
    if (mode === "online" && room && room.host === room.seat && (!room.match || room.match.phase === "over")) {
      const t = Date.now();
      try {
        const data = await api("format", room.code, { format: next });
        apply(data, t);
      } catch (e) {
        notice((e as Error).message);
      }
    }
  };

  const changeTheme = async (next: CourtTheme) => {
    setTheme(next);
    localStorage.setItem("r21-theme", next);
    if (practiceRef.current) {
      practiceRef.current.theme = next;
      setPractice({ ...practiceRef.current });
    }
    if (mode === "online" && room && room.host === room.seat) {
      const t = Date.now();
      try {
        const data = await api("theme", room.code, { theme: next });
        apply(data, t);
      } catch {}
    }
  };

  function toggleSound() {
    const on = !enabled;
    soundOn.current = on;
    setEnabled(on);
    localStorage.setItem("r21-sound", on ? "on" : "off");
    if (on) {
      unlockAudio();
      sound("drop");
    }
  }

  async function copy(link: boolean) {
    if (!room) return;
    const u = new URL(location.href);
    u.searchParams.set("room", room.code);
    const value = link ? u.toString() : room.code;
    try {
      await navigator.clipboard.writeText(value);
      notice(link ? "Đã chép link mời" : "Đã chép mã phòng");
    } catch {
      const input = document.createElement("textarea");
      input.value = value;
      input.style.position = "fixed";
      input.style.top = "0";
      document.body.appendChild(input);
      input.select();
      const ok = document.execCommand("copy");
      input.remove();
      notice(ok ? "Đã sao chép" : value);
    }
  }

  async function startOnline() {
    if (!room || busy) return;
    unlock();
    setBusy(true);
    setError("");
    const t = Date.now();
    const g = generation.current;
    try {
      const data = await api("start", room.code, { theme: activeTheme, format: activeFormat });
      if (g === generation.current) {
        apply(data, t);
        setRoomOpen(false);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    if (mode === "online" && room) {
      setBusy(true);
      try {
        await api("leave", room.code);
      } catch (e) {
        if (![403, 404].includes((e as { status?: number }).status ?? 0)) {
          setError("Chưa rời được phòng. Hãy thử lại.");
          setBusy(false);
          setDialog(null);
          return;
        }
      }
      setBusy(false);
    }
    reset();
  }

  const rageActive = hud.rageActive;
  const staminaTier = hud.staminaTier;
  const dashReady = hud.dashReady;
  const smashReady = hud.canSmash;
  const bhHot = hud.backhandHot;
  const incomingSmash = hud.incomingSmash;
  const hasNoRacket = hud.hasNoRacket;
  const stumbling = hud.stumbling;

  const overlay =
    m?.phase === "over"
      ? m.pointTo === team(seat)
        ? "Bạn thắng ván!"
        : "Đối thủ thắng ván"
      : m?.phase === "point"
        ? m.drill
          ? m.pointTo === 0
            ? `Tốt lắm! Combo ×${m.drill.combo}`
            : `Lỡ nhịp! (${m.drill.hits} đạt · Kỷ lục ×${m.drill.best})`
          : m.score[0] === 20 && m.score[1] === 20
          ? "20 đều · Điểm quyết định"
          : label(m.pointTo) + " ghi điểm!"
        : "";

  const serverName = m
    ? (activeProfiles[m.server]?.name ?? `VĐV ${m.server + 1}`)
    : "";

  const stateTip =
    m?.phase === "serve"
      ? m.server === seat
        ? "Bạn giao cầu: Bấm Giao sâu / Giao ngắn / Ve cầu"
        : `Đợi ${serverName} phát cầu vào ô sáng`
      : m?.phase === "flight"
        ? hasNoRacket
          ? "Văng vợt rồi! Chạy tới nhặt lại vợt!"
          : incomingSmash
            ? "Đối thủ Đập! Bấm Ve cầu để Phản đập!"
            : staminaTier === 0
              ? "Dưới 10% thể lực! Đứng yên thở gấp — cố Lướt sẽ ngã!"
              : staminaTier === 1
                ? "Đang mệt (≤20%)! Đứng yên chống gối hồi sức nhanh!"
                : rageActive
                  ? "ĐANG NỘ: Đón cầu cao & bấm NỘ SMASH!"
                  : m.queued[seat]
                    ? "Đã vào thế đánh"
                    : ""
        : m?.call || "";

  const canSwitchTheme =
    mode === "lobby" || mode === "practice" || (mode === "online" && room?.host === room?.seat && (!m || m.phase === "over"));

  const roomBtnLabel =
    mode === "online" && room
      ? `${room.code} (${visibleSeats.filter((i) => room.players[i]).length}/${visibleSeats.length})`
      : mode === "practice"
        ? `Đấu tập (${activeFormat})`
        : "Phòng chơi";

  return (
    <main className={"courtshell" + (isMatch ? " playing" : "")}>
      {/* Compact top HUD strip — zero wasted Lobby/Intro header */}
      <header className="hudbar">
        <div className="hudleft">
          <button
            type="button"
            className="minibrand"
            aria-label="Cầu loz"
            onClick={() => {
              if (mode !== "lobby") setDialog("leave");
              else setRoomOpen((v) => !v);
            }}
          >
            <img src="/court/shuttle.svg" alt="" />
            <span>
              CẦU <em>LOZ</em>
            </span>
          </button>
          <span className="courttag">
            {activeTheme === "arena"
              ? "Trong nhà"
              : activeTheme === "rooftop"
                ? "Sân phủi"
                : "Sân vườn"}
            {" · "}
            {activeFormat}
          </span>
        </div>

        <div className="miniscore" aria-label="Tỷ số">
          <span className="team lime">
            <i />
            <b>LIME</b>
          </span>
          <div className="digits compactdigits">
            <b>{String(m?.score[0] ?? 0).padStart(2, "0")}</b>
            <s>:</s>
            <b>{String(m?.score[1] ?? 0).padStart(2, "0")}</b>
          </div>
          <span className="team pink">
            <b>HỒNG</b>
            <i />
          </span>
        </div>

        <div className="hudactions">
          {offline && <span className="offpill">Mạng yếu</span>}
          <button
            type="button"
            className={"roombtn" + (roomOpen ? " open" : "") + (mode !== "lobby" ? " live" : "")}
            aria-expanded={roomOpen}
            onClick={() => setRoomOpen((v) => !v)}
          >
            <UsersRound size={15} />
            <span>{roomBtnLabel}</span>
            <ChevronDown size={14} />
          </button>

          <button
            type="button"
            className="toolicon"
            aria-label="Tủ đồ"
            title="Tủ đồ & Nhân vật"
            onClick={() => {
              setRoomOpen(false);
              setDialog("wardrobe");
            }}
          >
            <Shirt size={16} />
            <span className="tooltext">Tủ đồ</span>
          </button>

          <button
            type="button"
            className="toolicon"
            aria-label="Cài đặt & Hướng dẫn"
            title="Cài đặt & Hướng dẫn"
            onClick={() => {
              setRoomOpen(false);
              setSettingsTab("controls");
              setDialog("settings");
              setError("");
            }}
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* Full-viewport 2.5D Court Playfield */}
      <div className="playfield fullplay" onContextMenu={(e) => e.preventDefault()}>
        <Arena
          matchRef={matchRef}
          theme={activeTheme}
          format={activeFormat}
          seat={seat}
          offset={mode === "online" ? offsetMs : 0}
          active={isMatch}
          graphics={hudSettings.graphics}
          profiles={activeProfiles}
          joyDirRef={joyDirRef}
          speakingSeatsRef={speakingSeatsRef}
          hudLiveRef={hudLiveRef}
          onHit={(t, ax) => void playTechnique(t, ax)}
          onDash={handleDash}
          onChangeShuttle={handleChangeShuttle}
          onLocalMove={handleLocalMove}
          onGamepadState={(connected, touchHidden) =>
            setPadState((prev) =>
              prev.connected === connected && prev.touchHidden === touchHidden
                ? prev
                : { connected, touchHidden },
            )
          }
          onUnlock={unlock}
          onConfirm={() => {
            if (!isMatch && mode === "lobby") startPractice();
            else if (m?.phase === "over") {
              if (mode === "practice") startPractice();
              else if (room?.host === room?.seat) void startOnline();
            }
          }}
          onPause={() => {
            if (isMatch) setDialog((d) => (d === "leave" ? null : "leave"));
          }}
          onTickPractice={onTickPractice}
          onMatchEvent={(ev: MatchEvent) => {
            if (!soundOn.current) return;
            if (ev.type === "stumble") {
              sound("stumble");
              sound("crowdLaugh");
            } else if (ev.type === "pickup") {
              sound("pickup");
            } else if (ev.type === "whiff") {
              sound("whiff");
            } else if (ev.type === "rage") {
              sound("rageReady");
            } else if (ev.type === "net_cord") {
              sound("block");
            } else if (ev.type === "new_shuttle") {
              sound("pickup");
            }
          }}
        />

        <Controls
          active={isMatch && m?.phase !== "over"}
          editing={editingHud}
          isServe={m?.phase === "serve"}
          rageActive={rageActive}
          staminaTier={staminaTier}
          dashReady={dashReady}
          hudLiveRef={hudLiveRef}
          canJumpSmash={smashReady}
          backhandHot={bhHot}
          incomingSmash={incomingSmash}
          hasNoRacket={hasNoRacket}
          stumbling={stumbling}
          gamepadConnected={padState.connected}
          hideTouchControls={padState.touchHidden}
          isOnline={mode === "online"}
          shuttleWear={m?.shuttleWear ?? 0}
          canChangeShuttle={
            !!m && m.phase === "serve" && m.server === seat && (m.shuttleWear ?? 0) >= 40
          }
          onChangeShuttle={handleChangeShuttle}
          pingMs={p2pPingMs ?? pingMs}
          pingMode={
            p2pPingMs !== null
              ? p2pTransport === "turn"
                ? "turn"
                : "p2p"
              : wsLive
                ? "ws"
                : "http"
          }
          hud={hudSettings}
          onUpdateHud={updateHudSettings}
          onResetHud={resetHudSettings}
          onFinishEditHud={() => setEditingHud(false)}
          onMoveChange={(d) => {
            joyDirRef.current = d;
          }}
          onDash={() => handleDash()}
          onTechnique={(t) => void playTechnique(t)}
          onCallout={handleCallout}
        />

        {mode === "online" && !editingHud && (
          <button
            type="button"
            className={
              "quickmic " +
              (micMuted ? "off" : "on") +
              (!micMuted && (speakingSeats[seat] ?? false) ? " speaking" : "")
            }
            title={
              hudSettings.ptt
                ? "Giữ để nói (V)"
                : micMuted
                  ? "Mic đang tắt — Bấm để bật (M)"
                  : "Mic đang bật — Bấm để tắt (M)"
            }
            aria-label={
              hudSettings.ptt
                ? micMuted
                  ? "Giữ để nói"
                  : "Đang nói"
                : micMuted
                  ? "Mic đang tắt, bấm để bật"
                  : "Mic đang bật, bấm để tắt"
            }
            onPointerDown={(e) => {
              e.preventDefault();
              if (hudSettings.ptt) void handlePtt(true);
              else void toggleMic();
            }}
            onPointerUp={(e) => {
              if (hudSettings.ptt) {
                e.preventDefault();
                void handlePtt(false);
              }
            }}
            onPointerCancel={() => {
              if (hudSettings.ptt) void handlePtt(false);
            }}
          >
            {micMuted ? <MicOff size={17} /> : <Mic size={17} />}
            <span>{hudSettings.ptt ? (micMuted ? "GIỮ" : "NÓI") : micMuted ? "TẮT" : "BẬT"}</span>
          </button>
        )}

        {isMatch && overlay && (
          <div className="overlay">
            <div>
              <strong>{overlay}</strong>
              <small>{m?.call}</small>
              {m?.phase === "over" && (
                <span>
                  {m.score[0]} – {m.score[1]}
                </span>
              )}
              {m?.phase === "over" && (mode === "practice" || room?.host === room?.seat) && (
                <button
                  type="button"
                  className="rematch overlayrematch"
                  onClick={mode === "practice" ? startPractice : startOnline}
                >
                  Đấu lại
                </button>
              )}
            </div>
          </div>
        )}

        {isMatch && stateTip && !editingHud && (
          <div className="hudtip" aria-live="polite">
            {stateTip}
          </div>
        )}

        {/* Collapsible Room Popover triggered by top-right "Phòng chơi" button */}
        {roomOpen && (
          <div
            className="popoverbackdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setRoomOpen(false);
            }}
          >
            <div className="roompopover" role="dialog" aria-label="Phòng chơi">
              <div className="pophead">
                <b>
                  {mode === "online"
                    ? "Phòng Online"
                    : mode === "practice"
                      ? "Đang đấu tập"
                      : "Chọn phòng chơi"}
                </b>
                <button
                  type="button"
                  className="iconbtn small"
                  aria-label="Đóng"
                  onClick={() => setRoomOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>

              {canSwitchTheme && (
                <div className="popblock">
                  <div className="segpills fullseg" role="group" aria-label="Thể thức">
                    <button
                      type="button"
                      className={activeFormat === "1v1" ? "on" : ""}
                      onClick={() => void changeFormat("1v1")}
                    >
                      <User size={13} /> 1v1 Đơn
                    </button>
                    <button
                      type="button"
                      className={activeFormat === "2v2" ? "on" : ""}
                      onClick={() => void changeFormat("2v2")}
                    >
                      <UsersRound size={13} /> 2v2 Đôi
                    </button>
                  </div>
                  <div className="segpills fullseg" role="group" aria-label="Mặt sân">
                    <button
                      type="button"
                      className={activeTheme === "garden" ? "on" : ""}
                      onClick={() => void changeTheme("garden")}
                    >
                      Sân vườn
                    </button>
                    <button
                      type="button"
                      className={activeTheme === "arena" ? "on" : ""}
                      onClick={() => void changeTheme("arena")}
                    >
                      Trong nhà
                    </button>
                    <button
                      type="button"
                      className={activeTheme === "rooftop" ? "on" : ""}
                      onClick={() => void changeTheme("rooftop")}
                    >
                      Sân phủi
                    </button>
                  </div>
                </div>
              )}

              {mode === "lobby" ? (
                <div className="popactions">
                  <div className="popfield">
                    <small>Độ khó AI</small>
                    <div className="segpills">
                      {(["easy", "medium", "hard"] as AiDifficulty[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          className={aiDiff === d ? "on" : ""}
                          onClick={() => setAiDiff(d)}
                        >
                          {AI_LABELS[d]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button type="button" className="bigbtn primary compact" onClick={startPractice}>
                    <Play size={16} />
                    Đấu tập với {AI_LABELS[aiDiff]} ({format})
                  </button>
                  <div className="popfield">
                    <small>Máy bắn cầu tập luyện</small>
                    <div className="drilllist">
                      {DRILL_SPECS.map((dr) => (
                        <button
                          key={dr.id}
                          type="button"
                          className="drillbtn"
                          onClick={() => startDrill(dr.id)}
                          title={dr.desc}
                        >
                          <b>{dr.label}</b>
                          <span>{dr.badge}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="bigbtn secondary compact"
                    disabled={busy}
                    onClick={() => {
                      unlock();
                      void enter("create", "");
                    }}
                  >
                    <Plus size={16} />
                    {busy ? "Đang tạo phòng…" : `Tạo phòng Online (${format})`}
                  </button>
                  <button
                    type="button"
                    className="bigbtn secondary compact"
                    disabled={busy}
                    onClick={() => {
                      setRoomOpen(false);
                      setError("");
                      setCode("");
                      setDialog("join");
                    }}
                  >
                    <Hash size={16} />
                    Nhập mã phòng bạn bè
                  </button>
                </div>
              ) : mode === "practice" ? (
                <div className="popactions">
                  <button type="button" className="bigbtn primary compact" onClick={startPractice}>
                    <RotateCcw size={16} />
                    Đấu lại ván mới
                  </button>
                  <button
                    type="button"
                    className="bigbtn secondary compact"
                    onClick={() => {
                      setRoomOpen(false);
                      setDialog("leave");
                    }}
                  >
                    <DoorOpen size={16} />
                    Thoát về xem sân
                  </button>
                </div>
              ) : (
                room && (
                  <div className="popactions">
                    <div className="roomcode">
                      <span>MÃ PHÒNG</span>
                      <button onClick={() => copy(false)} aria-label={"Sao chép mã " + room.code}>
                        {room.code}
                        <Copy size={15} />
                      </button>
                    </div>
                    <button type="button" className="bigbtn secondary compact" onClick={() => copy(true)}>
                      <LinkIcon size={15} />
                      Sao chép link mời
                    </button>
                    <div className="rosterhead">
                      <b>Tay vợt ({activeFormat})</b>
                      <div className="rostertools">
                        <button
                          type="button"
                          className={"roommic " + (micMuted ? "off" : "on")}
                          onClick={() => void toggleMic()}
                        >
                          {micMuted ? <MicOff /> : <Mic />}
                          {micMuted ? "Mic: Tắt" : "Mic: Bật"}
                        </button>
                        <span>
                          {visibleSeats.filter((i) => room.players[i]).length}/{visibleSeats.length}
                        </span>
                      </div>
                    </div>
                    <div className="roster">
                      {visibleSeats.map((i) => {
                        const p = room.players[i];
                        const profName = room.profiles?.[i]?.name ?? (i < 2 ? "Lime" : "Hồng");
                        const talk = speakingSeats[i] || (i === room.seat && !micMuted && speakingSeats[seat]);
                        const voiceOn = room.voice?.[i] || (i === room.seat && !micMuted);
                        return (
                          <div
                            key={i}
                            className={
                              (i < 2 ? "green " : "rose ") +
                              (p ? "filled" : "empty") +
                              (talk ? " talking" : "")
                            }
                          >
                            <span className="persondot" />
                            <span>
                              {profName}
                              {p && i === room.seat ? " · Bạn" : ""}
                            </span>
                            {p ? (
                              voiceOn && (
                                <small className={"voicebadge" + (talk ? " hot" : "")}>
                                  <Mic />
                                </small>
                              )
                            ) : (
                              <small>Trống</small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {(!m || m.phase === "over") &&
                      (room.host === room.seat ? (
                        <button
                          type="button"
                          className="bigbtn primary compact"
                          disabled={busy || !roomFull}
                          onClick={startOnline}
                        >
                          <Gamepad2 size={16} />
                          {m
                            ? "Đấu lại"
                            : roomFull
                              ? "Bắt đầu trận"
                              : "Chờ đủ " + visibleSeats.length + " người"}
                        </button>
                      ) : (
                        <p className="waitmsg">
                          {roomFull
                            ? "Đang chờ chủ phòng bắt đầu."
                            : "Đang chờ đủ " + visibleSeats.length + " tay vợt."}
                        </p>
                      ))}
                    <button
                      type="button"
                      className="textbtn"
                      onClick={() => {
                        setRoomOpen(false);
                        setDialog("leave");
                      }}
                    >
                      <DoorOpen size={15} />
                      Rời phòng
                    </button>
                  </div>
                )
              )}

              {error && dialog !== "join" && (
                <p className="err" role="alert">
                  {error}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {hint && (
        <div className="toast" role="status">
          {hint}
        </div>
      )}

      {dialog === "join" && (
        <Dialog
          title="Vào phòng bạn bè"
          close={() => {
            setDialog(null);
            setError("");
          }}
        >
          <p>Nhập mã gồm 6 ký tự mà chủ phòng gửi cho bạn.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              unlock();
              (document.activeElement as HTMLElement)?.blur();
              void enter("join", code);
            }}
          >
            <label htmlFor="room-input">Mã phòng</label>
            <input
              id="room-input"
              autoFocus
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={6}
              placeholder="ABC234"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
                setError("");
              }}
            />
            {error && (
              <p className="err" role="alert">
                {error}
              </p>
            )}
            <button className="bigbtn primary" disabled={busy || code.length !== 6}>
              <UsersRound />
              {busy ? "Đang vào phòng…" : "Vào phòng"}
            </button>
          </form>
        </Dialog>
      )}

      {dialog === "wardrobe" && (
        <Dialog title="Tủ đồ & Nhân vật" close={() => setDialog(null)}>
          <div className="wardrobewrap">
            <div className="wardrobetop">
              <WardrobePreview profile={profile} />
              <div className="wardrobename">
                <label htmlFor="player-name-input">Tên hiển thị trên sân</label>
                <input
                  id="player-name-input"
                  className="nameinput"
                  maxLength={14}
                  placeholder="Tên của bạn"
                  value={profile.name}
                  onChange={(e) => updateProfile({ ...profile, name: e.target.value })}
                />
                <small>Đồng bộ trực tiếp với mọi người trong phòng đấu.</small>
              </div>
            </div>

            <div className="wardroberow">
              <b>Kiểu áo</b>
              <div className="chiplist">
                {SHIRT_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={profile.shirtStyle === s.id ? "on" : ""}
                    onClick={() => updateProfile({ ...profile, shirtStyle: s.id })}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {profile.shirtStyle !== "shirtless" && (
                <div className="swatches">
                  {SHIRT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={"Màu áo " + c}
                      className={"swatch" + (profile.shirtColor === c ? " on" : "")}
                      style={{ background: c }}
                      onClick={() => updateProfile({ ...profile, shirtColor: c })}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="wardroberow">
              <b>Kiểu quần / váy</b>
              <div className="chiplist">
                {BOTTOM_STYLES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={profile.bottomStyle === b.id ? "on" : ""}
                    onClick={() => updateProfile({ ...profile, bottomStyle: b.id })}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <div className="swatches">
                {BOTTOM_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={"Màu quần " + c}
                    className={"swatch" + (profile.bottomColor === c ? " on" : "")}
                    style={{ background: c }}
                    onClick={() => updateProfile({ ...profile, bottomColor: c })}
                  />
                ))}
              </div>
            </div>

            <div className="wardroberow">
              <b>Giày / Dép</b>
              <div className="chiplist">
                {FOOTWEAR_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={profile.footwear === f.id ? "on" : ""}
                    onClick={() => updateProfile({ ...profile, footwear: f.id })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="wardroberow">
              <b>
                Vợt cầu lông ·{" "}
                <em className="racketarch">{getRacketMeta(profile.racket).archetype}</em>
              </b>
              <div className="chiplist">
                {RACKET_OPTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={profile.racket === r.id ? "on" : ""}
                    onClick={() => updateProfile({ ...profile, racket: r.id })}
                  >
                    <i className="racketdot" style={{ background: r.frame }} />
                    {r.label}
                  </button>
                ))}
              </div>
              {(() => {
                const st = getRacketMeta(profile.racket).stats;
                return (
                  <div className="racketstats">
                    <div>
                      <span>Công</span>
                      <i><b style={{ width: `${st.power * 20}%`, background: "#ff8c69" }} /></i>
                    </div>
                    <div>
                      <span>Điều cầu</span>
                      <i><b style={{ width: `${st.control * 20}%`, background: "#ffd65c" }} /></i>
                    </div>
                    <div>
                      <span>Thủ</span>
                      <i><b style={{ width: `${st.defense * 20}%`, background: "#5be7ff" }} /></i>
                    </div>
                  </div>
                );
              })()}
            </div>

            <button type="button" className="bigbtn primary compact" onClick={() => setDialog(null)}>
              <Check size={16} />
              Lưu & Đóng
            </button>
          </div>
        </Dialog>
      )}

      {dialog === "leave" && (
        <Dialog
          title={mode === "practice" ? "Kết thúc đấu tập?" : "Rời phòng đấu?"}
          close={() => setDialog(null)}
        >
          <p>
            {mode === "practice"
              ? "Ván tập hiện tại sẽ kết thúc."
              : "Nếu trận đang diễn ra, máy sẽ đánh thay vị trí của bạn."}
          </p>
          <button className="bigbtn primary" onClick={() => setDialog(null)}>
            Tiếp tục chơi
          </button>
          <button className="bigbtn secondary" disabled={busy} onClick={leave}>
            <DoorOpen />
            Thoát về sân chính
          </button>
        </Dialog>
      )}

      {dialog === "settings" && (
        <Dialog title="Cài đặt & Hướng dẫn" close={() => setDialog(null)}>
          <div className="segpills fullseg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={settingsTab === "controls"}
              className={settingsTab === "controls" ? "on" : ""}
              onClick={() => setSettingsTab("controls")}
            >
              <Settings size={14} /> Điều khiển & Đồ họa
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={settingsTab === "guide"}
              className={settingsTab === "guide" ? "on" : ""}
              onClick={() => setSettingsTab("guide")}
            >
              <BookOpen size={14} /> Hướng dẫn chơi
            </button>
          </div>

          {settingsTab === "controls" ? (
            <div className="settingsform">
              <div className="settingrow">
                <span>
                  <b>Âm thanh trận đấu</b>
                  <small>Tiếng vợt cầu, còi và khán giả</small>
                </span>
                <button
                  type="button"
                  className={"togglepill" + (enabled ? " on" : "")}
                  onClick={toggleSound}
                >
                  {enabled ? "Đang bật" : "Đang tắt"}
                </button>
              </div>

              <div className="settingrow">
                <span>
                  <b>Nghe Voice Chat</b>
                  <small>Âm lượng thoại từ bạn bè trong phòng</small>
                </span>
                <button
                  type="button"
                  className={"togglepill" + (!voiceDeafened ? " on" : "")}
                  onClick={toggleVoiceDeafen}
                >
                  {voiceDeafened ? "Đang tắt" : "Đang bật"}
                </button>
              </div>

              <div className="settingrow">
                <span>
                  <b>Chế độ Micro</b>
                  <small>Phím PC: M (Bật/Tắt) · V (Giữ nói)</small>
                </span>
                <div className="segpills">
                  <button
                    type="button"
                    className={!hudSettings.ptt ? "on" : ""}
                    onClick={() => updateHudSettings({ ...hudSettings, ptt: false })}
                  >
                    Bật/Tắt
                  </button>
                  <button
                    type="button"
                    className={hudSettings.ptt ? "on" : ""}
                    onClick={() => {
                      if (!micMuted) void handlePtt(false);
                      updateHudSettings({ ...hudSettings, ptt: true });
                    }}
                  >
                    Giữ nói
                  </button>
                </div>
              </div>

              <div className="settingrow">
                <span>
                  <b>Thuận tay trái</b>
                  <small>Đổi bên Cần trái &amp; cụm Nút đánh</small>
                </span>
                <button
                  type="button"
                  className={"togglepill" + (hudSettings.leftHanded ? " on" : "")}
                  onClick={() =>
                    updateHudSettings({ ...hudSettings, leftHanded: !hudSettings.leftHanded })
                  }
                >
                  {hudSettings.leftHanded ? "Đã đảo" : "Mặc định"}
                </button>
              </div>

              <div className="settingrow">
                <span>
                  <b>Đồ họa sân đấu</b>
                  <small>Ultra BWF bật phản chiếu mặt thảm & lông cầu bay</small>
                </span>
                <div className="segpills">
                  <button
                    type="button"
                    className={hudSettings.graphics === "smooth" ? "on" : ""}
                    onClick={() => updateHudSettings({ ...hudSettings, graphics: "smooth" })}
                  >
                    Siêu mượt
                  </button>
                  <button
                    type="button"
                    className={hudSettings.graphics === "sharp" ? "on" : ""}
                    onClick={() => updateHudSettings({ ...hudSettings, graphics: "sharp" })}
                  >
                    Cân bằng
                  </button>
                  <button
                    type="button"
                    className={hudSettings.graphics === "ultra" ? "on" : ""}
                    onClick={() => updateHudSettings({ ...hudSettings, graphics: "ultra" })}
                  >
                    Ultra BWF
                  </button>
                </div>
              </div>

              <label className="slidersetting">
                <span>
                  <b>Kích thước nút</b>
                  <small>{Math.round(hudSettings.scale * 100)}%</small>
                </span>
                <input
                  type="range"
                  min={75}
                  max={130}
                  step={5}
                  value={Math.round(hudSettings.scale * 100)}
                  onChange={(e) =>
                    updateHudSettings({ ...hudSettings, scale: Number(e.target.value) / 100 })
                  }
                />
              </label>

              <label className="slidersetting">
                <span>
                  <b>Độ mờ nút điều khiển</b>
                  <small>{Math.round(hudSettings.opacity * 100)}%</small>
                </span>
                <input
                  type="range"
                  min={45}
                  max={100}
                  step={5}
                  value={Math.round(hudSettings.opacity * 100)}
                  onChange={(e) =>
                    updateHudSettings({ ...hudSettings, opacity: Number(e.target.value) / 100 })
                  }
                />
              </label>

              <button
                type="button"
                className="bigbtn primary"
                onClick={() => {
                  setDialog(null);
                  setEditingHud(true);
                }}
              >
                <Move />
                Tùy chỉnh vị trí nút trên sân
              </button>

              <button type="button" className="bigbtn secondary" onClick={resetHudSettings}>
                <RotateCcw />
                Đặt lại vị trí mặc định
              </button>
            </div>
          ) : (
            <div className="guidewrap">
              <div className="helpintro">
                <Trophy />
                <p>
                  Mỗi pha cầu được <b>1 điểm</b>. Đội đầu tiên đạt <b>21 điểm</b> thắng ván. Khi hòa{" "}
                  <b>20–20</b>, pha kế tiếp quyết định thắng thua.
                </p>
              </div>
              <p>
                Dùng <b>cần trái</b> để di chuyển và chọn hướng đánh trái/phải. Bấm <b>Lướt</b> để xoạc chân cứu
                cầu xa tầm. Canh đúng vòng tròn nhịp dưới bóng cầu để tích nhiều <b>Nộ</b> nhất.
              </p>
              <div className="helpmoves">
                {techniques.map((t, i) => (
                  <div key={i}>
                    <span className="guideicon">
                      <t.icon />
                    </span>
                    <span>
                      <b>
                        {t.name} · {t.action}
                      </b>
                      <small>{t.text}</small>
                    </span>
                  </div>
                ))}
              </div>
              <p>
                <b>Tay cầm (Gamepad):</b> Cần trái di chuyển · LB/LT Lướt · A Phông · X Bỏ nhỏ · B/RB Ve cầu · Y/RT Nộ Smash.
              </p>
              <small className="keynote">
                <Keyboard size={17} />
                Phím PC: WASD/Mũi tên di chuyển · Shift/Space Lướt · J/K/L/U đánh cầu · M/V Voice.
              </small>
              <button className="bigbtn primary" onClick={() => setDialog(null)}>
                <Check />
                Đã hiểu
              </button>
            </div>
          )}
        </Dialog>
      )}
    </main>
  );
}
