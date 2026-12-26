export type ShirtStyle = "club" | "polo" | "tank" | "sleeveless" | "shirtless";
export type BottomStyle = "shorts" | "stripe" | "jogger" | "skirt";
export type FootwearStyle =
  | "pro_red"
  | "pro_neon"
  | "pro_blue"
  | "honeycomb"
  | "flipflop"
  | "barefoot";
export type RacketStyle = "classic" | "carbon_red" | "gold" | "cyan" | "purple" | "sakura";

export type PlayerProfile = {
  name: string;
  shirtStyle: ShirtStyle;
  shirtColor: string;
  bottomStyle: BottomStyle;
  bottomColor: string;
  footwear: FootwearStyle;
  racket: RacketStyle;
};

export const DEFAULT_PROFILES: PlayerProfile[] = [
  {
    name: "Bạn",
    shirtStyle: "club",
    shirtColor: "#9cd467",
    bottomStyle: "shorts",
    bottomColor: "#2e3f47",
    footwear: "pro_neon",
    racket: "classic",
  },
  {
    name: "Lâm",
    shirtStyle: "tank",
    shirtColor: "#4fa8e8",
    bottomStyle: "stripe",
    bottomColor: "#1f2428",
    footwear: "honeycomb",
    racket: "cyan",
  },
  {
    name: "Minh",
    shirtStyle: "polo",
    shirtColor: "#f1959b",
    bottomStyle: "shorts",
    bottomColor: "#2e3f47",
    footwear: "pro_red",
    racket: "sakura",
  },
  {
    name: "Hà",
    shirtStyle: "sleeveless",
    shirtColor: "#f4b942",
    bottomStyle: "skirt",
    bottomColor: "#eae6dc",
    footwear: "pro_blue",
    racket: "gold",
  },
];

export function defaultProfileForSeat(seat: number, isBot = false): PlayerProfile {
  const base = DEFAULT_PROFILES[seat % 4] ?? DEFAULT_PROFILES[0];
  return {
    ...base,
    name: isBot ? "Newbie" : seat === 0 ? "Bạn" : `Tay vợt ${seat + 1}`,
  };
}

export type Point = { x: number; y: number };
export type Technique = "clear" | "drop" | "backhand" | "smash";
export type Shot = Technique | "drive" | "jump_smash" | "block" | "serve";
export type TimingQuality = "perfect" | "good" | "late" | "block";
export type CourtTheme = "garden" | "arena" | "rooftop";
export type MatchFormat = "1v1" | "2v2";
export type AiDifficulty = "easy" | "medium" | "hard";
export type DrillMode = "smash_defense" | "net_drop" | "four_corners";

export type CloseCall = {
  point: Point;
  inBounds: boolean;
  marginMm: number;
  lineX: number | null;
  lineY: number | null;
  from: Point;
  fromZ: number;
  net: boolean;
  until: number;
  id: number;
};

export type DrillState = {
  mode: DrillMode;
  combo: number;
  best: number;
  hits: number;
  misses: number;
  targetZone?: Point;
  lastStepIndex?: number;
};

export type ActionInput = {
  technique: Technique;
  aimX?: number;
  pos?: Point;
  dashing?: boolean;
};

export type DroppedRacket = {
  pos: Point;
  from: Point;
  start: number;
  duration: number;
  apexZ: number;
};

export type PlayerState = {
  pos: Point;
  vel: Point;
  rage: number;
  rageActive: boolean;
  stamina: number;
  dashUntil: number;
  dashCooldown: number;
  recoverUntil: number;
  stumbleUntil: number;
  dashDir: Point;
  swingAt: number;
  swingType: Shot | "lunge" | "miss" | "stumble";
  jumpUntil: number;
  droppedRacket: DroppedRacket | null;
  callout?: { text: string; until: number };
};

export type Flight = {
  from: Point;
  to: Point;
  fromZ: number;
  netZ: number;
  apexZ: number;
  drag: number;
  curve: number;
  sender: number;
  receiver: number;
  start: number;
  duration: number;
  speed: number;
  shot: Shot;
  quality: TimingQuality;
  hitStop: number;
  net: boolean;
  netCord?: boolean;
  netCordT?: number;
  wear?: number;
  id: number;
};

export type QueuedAction = {
  input: ActionInput;
  until: number;
};

export type MatchEvent = {
  type: "stumble" | "pickup" | "whiff" | "rage" | "block" | "net_cord" | "new_shuttle";
  seat: number;
  id: number;
  until: number;
};

export type Match = {
  version: 4;
  format: MatchFormat;
  theme: CourtTheme;
  phase: "serve" | "flight" | "point" | "over";
  score: [number, number];
  server: number;
  right: [number, number];
  serial: number;
  next: number;
  rally: number;
  shuttleWear: number;
  flight: Flight | null;
  players: PlayerState[];
  profiles?: PlayerProfile[];
  queued: (QueuedAction | null)[];
  pointTo: number;
  call: string;
  closeCall?: CloseCall;
  aiDifficulty?: AiDifficulty;
  drill?: DrillState;
  lastQuality?: { seat: number; label: string; until: number };
  lastEvent?: MatchEvent;
  netRippleUntil?: number;
  lastStepAt?: number;
};

export const NET_HEIGHT = 0.092;
export const OVERHEAD_MIN_Z = 0.115;
export const shortLine = 0.352;
export const longLine = 0.057;
export const SINGLES_X_MIN = 0.071;
export const SINGLES_X_MAX = 0.929;
const lineX = 0.006;
const lineY = 0.003;

export const team = (seat: number) => (seat < 2 ? 0 : 1);
export const partner = (i: number) => i ^ 1;
export const activeSeats = (m: Pick<Match, "format">): number[] =>
  m.format === "1v1" ? [0, 2] : [0, 1, 2, 3];
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const local = (p: Point, seat: number): Point =>
  team(seat) === 0 ? { ...p } : { x: 1 - p.x, y: 1 - p.y };
export const dist = (a: Point, b: Point) => Math.hypot(0.56 * (a.x - b.x), a.y - b.y);
const mix = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

function formationPositions(m: Pick<Match, "right" | "server" | "format" | "score">): Point[] {
  if (m.format === "1v1") {
    const serverSide = team(m.server);
    const even = m.score[serverSide] % 2 === 0;
    const srvLocal: Point = { x: even ? 0.66 : 0.34, y: 0.71 };
    const rcvLocal: Point = { x: even ? 0.66 : 0.34, y: 0.74 };
    return [0, 1, 2, 3].map((i) =>
      local(i === m.server ? srvLocal : rcvLocal, i),
    );
  }
  return [0, 1, 2, 3].map((i) =>
    local(
      {
        x: m.right[team(i)] === i ? 0.72 : 0.28,
        y: m.server === i ? 0.69 : 0.79,
      },
      i,
    ),
  );
}

function makePlayer(pos: Point, rage = 0, stamina = 100): PlayerState {
  return {
    pos,
    vel: { x: 0, y: 0 },
    rage,
    rageActive: rage >= 100,
    stamina,
    dashUntil: 0,
    dashCooldown: 0,
    recoverUntil: 0,
    stumbleUntil: 0,
    dashDir: { x: 0, y: -1 },
    swingAt: -9999,
    swingType: "clear",
    jumpUntil: 0,
    droppedRacket: null,
  };
}

export function newMatch(
  now: number,
  theme: CourtTheme = "garden",
  format: MatchFormat = "2v2",
  profiles?: PlayerProfile[],
  aiDifficulty: AiDifficulty = "easy",
): Match {
  const m: Match = {
    version: 4,
    format,
    theme,
    phase: "serve",
    score: [0, 0],
    server: 0,
    right: [0, 2],
    serial: 0,
    next: now + 1500,
    rally: 0,
    shuttleWear: 0,
    flight: null,
    players: [],
    profiles:
      profiles && profiles.length === 4
        ? profiles.map((p) => ({ ...p }))
        : [0, 1, 2, 3].map((i) => defaultProfileForSeat(i, i > 0)),
    queued: [null, null, null, null],
    pointTo: -1,
    call: "",
    aiDifficulty,
    lastStepAt: now,
  };
  m.players = formationPositions(m).map((p) => makePlayer(p, 0, 100));
  return m;
}

export function changeShuttle(m: Match, seat: number, now: number): boolean {
  if (m.phase !== "serve" || m.server !== seat) return false;
  if ((m.shuttleWear ?? 0) < 40) return false;
  m.shuttleWear = 0;
  m.lastEvent = { type: "new_shuttle", seat, id: (m.lastEvent?.id ?? 0) + 1, until: now + 900 };
  m.lastQuality = { seat, label: "CẦU MỚI!", until: now + 900 };
  return true;
}

export function upgrade(raw: unknown, now: number): Match {
  const m = raw as Partial<Omit<Match, "version">> & { version?: number };
  if (
    m &&
    m.version === 4 &&
    Array.isArray(m.players) &&
    m.players.length === 4 &&
    typeof m.players[0]?.stamina === "number" &&
    (m.format === "1v1" || m.format === "2v2")
  ) {
    if (typeof m.shuttleWear !== "number") m.shuttleWear = 0;
    return m as Match;
  }
  if (
    m &&
    m.version === 3 &&
    Array.isArray(m.players) &&
    m.players.length === 4 &&
    typeof m.players[0]?.stamina === "number" &&
    (m.format === "1v1" || m.format === "2v2")
  ) {
    const up = m as unknown as Match;
    up.version = 4;
    up.shuttleWear = typeof up.shuttleWear === "number" ? up.shuttleWear : 0;
    if (!up.aiDifficulty) up.aiDifficulty = "easy";
    return up;
  }
  const theme: CourtTheme =
    m?.theme === "arena" || m?.theme === "rooftop" ? m.theme : "garden";
  const format: MatchFormat = m?.format === "1v1" ? "1v1" : "2v2";
  const game = newMatch(now, theme, format);
  if (typeof m?.server === "number") game.server = clamp(m.server, 0, 3);
  if (Array.isArray(m?.score) && m.score.length === 2) {
    game.score = [Number(m.score[0]) || 0, Number(m.score[1]) || 0];
  }
  if (typeof m?.pointTo === "number") game.pointTo = m.pointTo;
  if (typeof m?.serial === "number") game.serial = m.serial + 1;
  game.right[team(game.server)] =
    game.format === "1v1"
      ? game.server
      : game.score[team(game.server)] % 2
        ? partner(game.server)
        : game.server;
  const pos = formationPositions(game);
  game.players = pos.map((p) => makePlayer(p, 0, 100));
  if (m?.phase === "over") game.phase = "over";
  return game;
}

export function serviceBox(m: Pick<Match, "score" | "server" | "format">) {
  const even = m.score[team(m.server)] % 2 === 0;
  if (m.format === "1v1") {
    return {
      left: even ? SINGLES_X_MIN - lineX / 2 : 0.5 - lineX / 2,
      right: even ? 0.5 + lineX / 2 : SINGLES_X_MAX + lineX / 2,
      top: -lineY / 2,
      bottom: shortLine + lineY / 2,
    };
  }
  return {
    left: even ? 0 : 0.5 - lineX / 2,
    right: even ? 0.5 + lineX / 2 : 1,
    top: longLine - lineY / 2,
    bottom: shortLine + lineY / 2,
  };
}

export const inside = (p: Point, format: MatchFormat = "2v2") =>
  p.x >= (format === "1v1" ? SINGLES_X_MIN : 0) - 1e-9 &&
  p.x <= (format === "1v1" ? SINGLES_X_MAX : 1) + 1e-9 &&
  p.y >= -1e-9 &&
  p.y <= 1 + 1e-9;

export function serviceOK(m: Pick<Match, "score" | "server" | "format">, p: Point) {
  const q = local(p, m.server);
  const b = serviceBox(m);
  return (
    inside(p, m.format) &&
    q.x >= b.left - 1e-9 &&
    q.x <= b.right + 1e-9 &&
    q.y >= b.top - 1e-9 &&
    q.y <= b.bottom + 1e-9
  );
}

function painted(p: Point, format: MatchFormat = "2v2") {
  return (
    inside(p, format) &&
    ((format === "2v2" && (p.x <= lineX || p.x >= 1 - lineX)) ||
      p.y <= lineY ||
      p.y >= 1 - lineY ||
      [longLine, shortLine, 1 - longLine, 1 - shortLine].some(
        (y) => Math.abs(p.y - y) < lineY / 2,
      ) ||
      (Math.abs(p.x - 0.5) < lineX / 2 && (p.y <= shortLine || p.y >= 1 - shortLine)) ||
      [SINGLES_X_MIN, SINGLES_X_MAX].some((x) => Math.abs(p.x - x) < lineX / 2))
  );
}

/**
 * Feather drag horizontal progress: fast burst off the racket strings, then decelerates sharply
 * due to shuttlecock skirt aerodynamic drag.
 */
export function featherEase(t: number, drag: number): number {
  const ct = clamp(t, 0, 1);
  return 1 - Math.pow(1 - ct, drag);
}

export function flightPosition(f: Flight, now: number) {
  const raw = (now - f.start) / f.duration;
  const t = clamp(raw, 0, 1);
  const drag = f.drag || 1.7;
  const ease = featherEase(t, drag);
  const base = mix(f.from, f.to, ease);
  const bend = f.curve * Math.sin(Math.PI * t);

  let height = 0;
  if (f.net) {
    height = Math.max(0, (1 - t) * f.fromZ + Math.sin(Math.PI * t) * 0.045);
  } else if (f.netCord) {
    const tc = clamp(f.netCordT ?? 0.42, 0.22, 0.62);
    const dy = f.to.y - f.from.y;
    const uNet = Math.abs(dy) > 0.02 ? clamp((0.5 - f.from.y) / dy, 0.16, 0.84) : 0.5;
    if (t <= tc) {
      const s = t / tc;
      const netBase = mix(f.from, f.to, uNet * s);
      const lift = f.fromZ + (NET_HEIGHT - f.fromZ) * Math.sin(s * Math.PI * 0.5);
      return { x: netBase.x + bend * 0.4, y: netBase.y, height: Math.max(0, lift), t, raw };
    }
    const s = (t - tc) / (1 - tc);
    const trickleEase = 1 - Math.pow(1 - s, 1.45);
    const trickleBase = mix(f.from, f.to, uNet + (1 - uNet) * trickleEase);
    const hop = NET_HEIGHT * Math.pow(1 - s, 1.25) + Math.sin(Math.min(1, s * 1.4) * Math.PI) * 0.015 * (1 - s);
    return { x: trickleBase.x + bend * (1 - s) * 0.3, y: trickleBase.y, height: Math.max(0, hop), t, raw };
  } else if (f.shot === "clear" || (f.shot === "serve" && f.apexZ > 0.15)) {
    // Terminal aerodynamic plunge: climbs cleanly over net to rear apex (~t=0.55), stalls, then plunges sharply below 0.27 by t=0.75
    const skewT = Math.pow(t, 1.12);
    const plunge = t > 0.56 ? 1 - Math.pow((t - 0.56) / 0.44, 1.55) * 0.34 : 1;
    height = Math.max(
      0,
      (f.fromZ * (1 - t) + Math.sin(Math.PI * skewT) * f.apexZ) * plunge,
    );
  } else {
    // 3-point net-constrained trajectory: (0, fromZ) -> (tNet, netZ) -> (1, 0)
    const dy = f.to.y - f.from.y;
    const uNet = Math.abs(dy) > 0.02 ? clamp((0.5 - f.from.y) / dy, 0.16, 0.84) : 0.5;
    const tNet = 1 - Math.pow(1 - uNet, 1 / drag);

    if (f.shot === "smash" || f.shot === "jump_smash" || (f.shot === "drop" && f.fromZ >= OVERHEAD_MIN_Z)) {
      // Overhead smash / slice-drop: monotonically descends from contact through netZ to floor (never balloons!)
      if (t <= tNet) {
        const s = tNet > 0.001 ? t / tNet : 1;
        height = f.fromZ + (f.netZ - f.fromZ) * Math.pow(s, 0.92);
      } else {
        const s = 1 - tNet > 0.001 ? (t - tNet) / (1 - tNet) : 1;
        height = f.netZ * Math.pow(1 - s, f.shot === "drop" ? 1.18 : 0.94);
      }
    } else {
      // Drive, Backhand, Net Drop, Block, Short Serve: lifts cleanly just over netZ then drops
      if (t <= tNet) {
        const s = tNet > 0.001 ? t / tNet : 1;
        const arc = Math.sin(s * Math.PI * 0.5);
        height = f.fromZ + (f.netZ - f.fromZ) * arc;
      } else {
        const s = 1 - tNet > 0.001 ? (t - tNet) / (1 - tNet) : 1;
        height = f.netZ * (1 - Math.pow(s, 1.38));
      }
    }
  }

  return { x: base.x + bend, y: base.y, height: Math.max(0, height), t, raw };
}

export function playerJumpZ(p: PlayerState, now: number): number {
  if (now >= p.jumpUntil) return 0;
  const duration = 420;
  const left = clamp((p.jumpUntil - now) / duration, 0, 1);
  const progress = 1 - left;
  return Math.sin(Math.PI * progress) * 0.125;
}

export function clampHalfCourt(worldPos: Point, seat: number): Point {
  const q = local(worldPos, seat);
  const clamped: Point = {
    x: clamp(q.x, -0.06, 1.06),
    y: clamp(q.y, 0.525, 1.05),
  };
  return local(clamped, seat);
}

export function isBackhandZone(m: Match, seat: number, now: number): boolean {
  if (m.phase !== "flight" || !m.flight) return false;
  const f = m.flight;
  if (team(f.sender) === team(seat)) return false;
  const p = flightPosition(f, now);
  const qp = local(p, seat);
  const qMe = local(m.players[seat].pos, seat);
  return qp.x < qMe.x - 0.028 || qp.y > qMe.y + 0.025;
}

export function canJumpSmashNow(m: Match, seat: number, now: number): boolean {
  const player = m.players[seat];
  if (!player || (!player.rageActive && player.rage < 100)) return false;
  if (player.droppedRacket) return false;
  if (m.phase !== "flight" || !m.flight) return false;
  if (team(m.flight.sender) === team(seat)) return false;
  const p = flightPosition(m.flight, now);
  return p.height >= NET_HEIGHT + 0.012 && p.t >= 0.36;
}

// Kept exported under original name for callers/tests checking smash readiness
export const canSmashNow = canJumpSmashNow;

function seededUnit(a: number, b: number, salt = 0): number {
  let x =
    (Math.imul(a | 0, 374761393) +
      Math.imul(b | 0, 668265263) +
      Math.imul(salt | 0, 2147483647)) |
    0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function spawnDroppedRacket(
  p: PlayerState,
  seat: number,
  dirLocal: Point,
  now: number,
  serial: number,
) {
  const qMe = local(p.pos, seat);
  const ang =
    Math.atan2(dirLocal.y, dirLocal.x) + (seededUnit(serial, seat, 3) - 0.5) * 0.9;
  const throwDist = 0.2 + seededUnit(serial, seat, 7) * 0.08;
  const qLand: Point = {
    x: clamp(qMe.x + Math.cos(ang) * throwDist, 0.04, 0.96),
    y: clamp(qMe.y + Math.sin(ang) * throwDist, 0.56, 0.98),
  };
  p.droppedRacket = {
    from: { ...p.pos },
    pos: local(qLand, seat),
    start: now,
    duration: 620,
    apexZ: 0.24,
  };
}

export function triggerDash(m: Match, seat: number, dirLocal: Point, now: number): boolean {
  if (m.phase !== "flight") return false;
  const p = m.players[seat];
  if (!p || now < p.dashCooldown || now < p.dashUntil || now < p.stumbleUntil) return false;

  const len = Math.hypot(dirLocal.x, dirLocal.y);
  let dx = len > 0.1 ? dirLocal.x / len : 0;
  let dy = len > 0.1 ? dirLocal.y / len : -1;
  if (len <= 0.1 && m.flight) {
    const target = local(m.flight.to, seat);
    const me = local(p.pos, seat);
    const vx = target.x - me.x;
    const vy = target.y - me.y;
    const vl = Math.hypot(vx, vy);
    if (vl > 0.02) {
      dx = vx / vl;
      dy = vy / vl;
    }
  }

  // Attempting to Dash below 10% stamina stumbles & flings racket (even while Rage is active!)
  if (p.stamina < 10) {
    p.stamina = Math.max(0, p.stamina - 4);
    p.stumbleUntil = now + 900;
    p.dashCooldown = now + 1850;
    p.dashDir = { x: dx, y: dy };
    p.swingType = "stumble";
    p.swingAt = now;
    if (!p.droppedRacket) {
      spawnDroppedRacket(p, seat, { x: dx, y: dy }, now, m.serial);
    }
    m.lastEvent = { type: "stumble", seat, id: (m.lastEvent?.id ?? 0) + 1, until: now + 1800 };
    m.lastQuality = { seat, label: "VẤP NGÃ!", until: now + 1000 };
    return true;
  }

  p.stamina = clamp(p.stamina - 14, 0, 100);
  p.dashUntil = now + 185;
  p.recoverUntil = now + 380;
  p.dashCooldown = now + 1450;
  p.dashDir = { x: dx, y: dy };
  p.swingType = "lunge";
  p.swingAt = now;
  return true;
}

export function movePlayerLocal(
  m: Match,
  seat: number,
  dirLocal: Point,
  dtMs: number,
  now: number,
  assist = true,
) {
  if (dtMs <= 0 || m.phase === "over") return;
  const p = m.players[seat];
  if (!p) return;
  const dt = Math.min(dtMs, 80) / 1000;
  const qMe = local(p.pos, seat);

  // Stumbling on the floor: cannot move or steer until getting back up
  if (now < p.stumbleUntil) {
    p.vel = { x: 0, y: 0 };
    return;
  }

  const dashing = now < p.dashUntil;
  const recovering = !dashing && now < p.recoverUntil;

  let vx = dashing ? p.dashDir.x : clamp(dirLocal.x, -1, 1);
  let vy = dashing ? p.dashDir.y : clamp(dirLocal.y, -1, 1);
  const mag = Math.hypot(vx, vy);
  if (mag > 1) {
    vx /= mag;
    vy /= mag;
  }

  // Running drains stamina slightly; standing still rests and recovers stamina (never locked)
  if (!dashing && mag > 0.35) {
    p.stamina = clamp(p.stamina - 3.4 * dt, 0, 100);
  } else if (!dashing && mag < 0.08) {
    p.stamina = clamp(p.stamina + 11 * dt, 0, 100);
  }

  // Magnetic Footwork Assist toward landing zone OR dropped racket
  if (assist && !dashing && mag > 0.18) {
    const pullTarget =
      p.droppedRacket && now >= p.droppedRacket.start + p.droppedRacket.duration
        ? local(p.droppedRacket.pos, seat)
        : m.phase === "flight" && m.flight && team(m.flight.sender) !== team(seat)
          ? local(m.flight.shot === "serve" ? m.flight.to : mix(m.flight.from, m.flight.to, 0.94), seat)
          : null;
    if (pullTarget) {
      const tx = pullTarget.x - qMe.x;
      const ty = pullTarget.y - qMe.y;
      const td = Math.hypot(0.56 * tx, ty);
      if (td > 0.015 && td < 0.21) {
        const dot = (vx * tx + vy * ty) / (mag * Math.hypot(tx, ty));
        if (dot > 0.2) {
          const len = Math.hypot(tx, ty);
          vx = vx * 0.76 + (tx / len) * 0.3;
          vy = vy * 0.76 + (ty / len) * 0.3;
        }
      }
    }
  }

  const tired = p.stamina <= 20;
  const exhausted = p.stamina < 10;
  const targetSpeed = dashing ? 0.84 : recovering ? 0.2 : exhausted ? 0.23 : tired ? 0.27 : 0.36;

  // Smooth footwork inertia (~90ms response)
  const targetWorldVel = {
    x: (team(seat) === 0 ? 1 : -1) * ((vx * targetSpeed) / 0.56),
    y: (team(seat) === 0 ? 1 : -1) * (vy * targetSpeed),
  };
  const blend = clamp(dt / 0.09, 0.15, 1);
  p.vel = {
    x: p.vel.x + (targetWorldVel.x - p.vel.x) * blend,
    y: p.vel.y + (targetWorldVel.y - p.vel.y) * blend,
  };

  const nextWorld = clampHalfCourt(
    {
      x: p.pos.x + p.vel.x * dt,
      y: p.pos.y + p.vel.y * dt,
    },
    seat,
  );
  p.pos = nextWorld;

  // Auto-pickup dropped racket once it lands and player reaches it
  if (p.droppedRacket && now >= p.droppedRacket.start + p.droppedRacket.duration) {
    if (dist(p.pos, p.droppedRacket.pos) <= 0.095) {
      p.droppedRacket = null;
      m.lastEvent = { type: "pickup", seat, id: (m.lastEvent?.id ?? 0) + 1, until: now + 700 };
      m.lastQuality = { seat, label: "NHẶT VỢT!", until: now + 650 };
    }
  }
}

/**
 * Dead-reckoning step for remote human players between P2P/WebSocket position updates.
 * Keeps movement fluid at 60-120FPS while gently damping stale velocities after 60ms.
 */
export function stepRemotePlayer(
  m: Match,
  seat: number,
  dtMs: number,
  now: number,
  staleMs: number,
) {
  if (dtMs <= 0 || m.phase !== "flight") return;
  const p = m.players[seat];
  if (!p || now < p.stumbleUntil) return;
  const dt = Math.min(dtMs, 60) / 1000;
  const speedSq = p.vel.x * p.vel.x + p.vel.y * p.vel.y;
  if (speedSq < 1e-5) return;

  const damp = staleMs > 60 ? Math.exp(-9 * dt) : 1;
  p.vel = { x: p.vel.x * damp, y: p.vel.y * damp };
  p.pos = clampHalfCourt(
    {
      x: p.pos.x + p.vel.x * dt,
      y: p.pos.y + p.vel.y * dt,
    },
    seat,
  );
}

export function reachInfo(m: Match, seat: number, now: number) {
  const f = m.flight;
  if (!f || m.phase !== "flight" || team(f.sender) === team(seat) || f.net) {
    return { reachable: false, quality: "late" as TimingQuality, dist: 9, z: 0, t: 0 };
  }
  const p = flightPosition(f, now);
  if (f.shot === "serve" && (f.receiver !== seat || !serviceOK(m, f.to))) {
    return { reachable: false, quality: "late" as TimingQuality, dist: 9, z: p.height, t: p.t };
  }
  const qp = local(p, seat);
  const player = m.players[seat];
  const d = dist(player.pos, p);
  const dashing = now < player.recoverUntil;
  const racketStyle = m.profiles?.[seat]?.racket ?? "classic";
  const rBonus =
    racketStyle === "cyan"
      ? 0.006
      : racketStyle === "sakura"
        ? 0.004
        : racketStyle === "gold"
          ? 0.001
          : racketStyle === "carbon_red"
            ? -0.002
            : 0;
  const maxReach = (dashing ? 0.145 : 0.118) + rBonus;
  const lateGrace = now <= f.start + f.duration + 95;

  const reachable =
    !player.droppedRacket &&
    now >= player.stumbleUntil &&
    qp.y >= 0.47 &&
    p.t >= 0.36 &&
    lateGrace &&
    d <= maxReach &&
    p.height <= 0.29;

  let quality: TimingQuality = "late";
  if ((f.shot === "smash" || f.shot === "jump_smash") && p.t >= 0.56 && now <= f.start + f.duration + 75 && d <= 0.125) {
    quality = "block";
  } else if (d <= 0.068 && p.t >= 0.58 && p.t <= 0.94 && now <= f.start + f.duration) {
    quality = "perfect";
  } else if (d <= 0.102 && p.t <= 0.975 && now <= f.start + f.duration + 40) {
    quality = "good";
  }
  return { reachable, quality, dist: d, z: p.height, t: p.t };
}

export function canReturn(m: Match, seat: number, now: number): boolean {
  return reachInfo(m, seat, now).reachable;
}

function computeOutOffset(aimX: number, quality: TimingQuality, stamina: number, strongShot: boolean) {
  const exhausted = stamina < 10;
  // Skilled timing with stamina stays cleanly inside the lines
  if (!exhausted && quality !== "late") return { dx: 0, dy: 0 };

  let dx = 0;
  let dy = 0;
  if (strongShot && Math.abs(aimX) > 0.85 && (quality === "late" || exhausted)) {
    // Aggressive sideline push while off-timing or exhausted can drift slightly out
    dx = Math.sign(aimX) * (exhausted ? 0.085 : 0.068);
  }
  if (strongShot && exhausted) {
    dy = -0.055; // Tired strong clear/smash can sail long past baseline
  }
  return { dx, dy };
}

function buildTargetAndArc(
  m: Match,
  seat: number,
  input: ActionInput,
  quality: TimingQuality,
  now: number,
) {
  const aimX = clamp(input.aimX ?? 0, -1, 1);
  const serve = m.phase === "serve";
  const player = m.players[seat];

  if (serve) {
    const b = serviceBox(m);
    const pad = 0.055;
    const span = Math.max(0.05, b.right - b.left - pad * 2);
    const localX = clamp((b.left + b.right) / 2 + aimX * (span / 2), b.left + 0.03, b.right - 0.03);
    const shortServe = input.technique === "drop";
    const localY = shortServe
      ? shortLine - 0.042
      : input.technique === "backhand"
        ? (longLine + shortLine) * 0.42
        : m.format === "1v1"
          ? 0.032
          : longLine + 0.055;
    const target = local({ x: localX, y: localY }, seat);
    const curve = input.technique === "backhand" ? (localX < 0.5 ? 0.05 : -0.05) : 0;
    const duration = shortServe ? 1180 : 1840;
    return {
      shot: "serve" as Shot,
      target,
      fromZ: 0.055,
      netZ: shortServe ? 0.101 : 0.14,
      apexZ: shortServe ? 0.05 : 0.24,
      drag: shortServe ? 1.85 : 2.1,
      curve,
      duration,
      speed: shortServe ? 0.42 : 0.34,
      hitStop: 0,
      rageDelta: 0,
      staminaCost: 0,
      quality: "good" as TimingQuality,
    };
  }

  const f = m.flight!;
  const current = flightPosition(f, now);
  const bhZone = isBackhandZone(m, seat, now);
  const qMe = local(player.pos, seat);
  const tiredMul = player.stamina < 10 ? 0.82 : player.stamina <= 20 ? 0.91 : 1.0;

  // Miracle Block counter against opponent's Smash / Jump Smash
  if (
    (f.shot === "smash" || f.shot === "jump_smash") &&
    (input.technique === "backhand" || input.technique === "drop") &&
    quality === "block"
  ) {
    const targetX = clamp(0.5 + aimX * 0.41, 0.08, 0.92);
    return {
      shot: "block" as Shot,
      target: local({ x: targetX, y: 0.415 }, seat),
      fromZ: clamp(current.height, 0.04, 0.09),
      netZ: 0.1,
      apexZ: 0.04,
      drag: 1.9,
      curve: input.technique === "backhand" ? (qMe.x < 0.5 ? 0.04 : -0.04) : 0,
      duration: 1120,
      speed: 0.52,
      hitStop: 65,
      rageDelta: 22,
      staminaCost: 8,
      quality: "block" as TimingQuality,
    };
  }

  const qualitySpeedMul = (quality === "perfect" ? 1.12 : quality === "good" ? 1.0 : 0.88) * tiredMul;
  const spanX = m.format === "1v1" ? 0.39 : 0.46;
  const baseTargetX = 0.5 + aimX * spanX;

  // 1. SMASH BUTTON: Jump Smash if Rage Active + high, Regular Smash if high, Flat Drive if low!
  if (input.technique === "smash") {
    if (player.rageActive && current.height >= NET_HEIGHT + 0.01) {
      const out = computeOutOffset(aimX, quality, player.stamina, false);
      const targetX = clamp(baseTargetX + out.dx, -0.06, 1.06);
      const targetY = clamp(0.24 - aimX * 0.01 + (seededUnit(m.serial, seat, 11) - 0.5) * 0.04, 0.16, 0.34);
      return {
        shot: "jump_smash" as Shot,
        target: local({ x: targetX, y: targetY }, seat),
        fromZ: Math.max(current.height, 0.22),
        netZ: 0.097,
        apexZ: 0.01,
        drag: 1.5,
        curve: 0,
        duration: 640,
        speed: 0.98,
        hitStop: 85,
        rageDelta: -100,
        staminaCost: 10,
        quality: "perfect" as TimingQuality,
      };
    }

    if (current.height >= OVERHEAD_MIN_Z) {
      // Regular overhead Smash (available anytime shuttle is high!)
      const out = computeOutOffset(aimX, quality, player.stamina, true);
      const targetX = clamp(baseTargetX + out.dx, -0.06, 1.06);
      const targetY = clamp((quality === "late" ? 0.31 : 0.24) + out.dy, 0.15, 0.36);
      return {
        shot: "smash" as Shot,
        target: local({ x: targetX, y: targetY }, seat),
        fromZ: current.height,
        netZ: 0.101,
        apexZ: 0.01,
        drag: 1.55,
        curve: 0,
        duration: Math.round(810 / qualitySpeedMul),
        speed: 0.82 * qualitySpeedMul,
        hitStop: quality === "perfect" ? 40 : 0,
        rageDelta: quality === "perfect" ? 14 : quality === "good" ? 8 : 4,
        staminaCost: 16,
        quality,
      };
    }

    // Low shuttle + Smash button -> Flat Fast Drive just over net (NEVER balloons into Clear!)
    const out = computeOutOffset(aimX, quality, player.stamina, true);
    const targetX = clamp(baseTargetX + out.dx, -0.06, 1.06);
    const targetY = clamp(0.18 + out.dy, -0.04, 0.3);
    return {
      shot: "drive" as Shot,
      target: local({ x: targetX, y: targetY }, seat),
      fromZ: clamp(current.height, 0.035, 0.114),
      netZ: 0.106,
      apexZ: 0.02,
      drag: 1.65,
      curve: 0,
      duration: Math.round(980 / qualitySpeedMul),
      speed: 0.64 * qualitySpeedMul,
      hitStop: 0,
      rageDelta: quality === "perfect" ? 12 : quality === "good" ? 7 : 3,
      staminaCost: 13,
      quality,
    };
  }

  // 2. DROP (Slice drop from overhead OR Net drop from low)
  if (input.technique === "drop") {
    const targetX = clamp(0.5 + aimX * (m.format === "1v1" ? 0.36 : 0.43), m.format === "1v1" ? 0.09 : 0.03, m.format === "1v1" ? 0.91 : 0.97);
    const targetY = quality === "late" ? 0.445 : quality === "perfect" ? 0.38 : 0.41;
    return {
      shot: "drop" as Shot,
      target: local({ x: targetX, y: targetY }, seat),
      fromZ: clamp(current.height, 0.03, 0.2),
      netZ: current.height >= OVERHEAD_MIN_Z ? 0.099 : 0.103,
      apexZ: 0.03,
      drag: 1.85,
      curve: 0,
      duration: Math.round((current.height >= OVERHEAD_MIN_Z ? 1180 : 1320) / qualitySpeedMul),
      speed: 0.44 * qualitySpeedMul,
      hitStop: 0,
      rageDelta: quality === "perfect" ? 12 : quality === "good" ? 7 : 3,
      staminaCost: 10,
      quality,
    };
  }

  // 3. BACKHAND (Ve trái xoáy cong ngang lưới)
  if (input.technique === "backhand") {
    const bhBonus = bhZone ? 1.16 : 1.0;
    const crossBias = aimX !== 0 ? aimX : qMe.x < 0.5 ? 0.72 : -0.72;
    const out = computeOutOffset(crossBias, quality, player.stamina, true);
    const bhTargetX = clamp(0.5 + crossBias * spanX + out.dx, -0.06, 1.06);
    const bhTargetY = clamp((quality === "late" ? 0.23 : bhZone ? 0.15 : 0.2) + out.dy, -0.04, 0.32);
    const worldDir = team(seat) === 0 ? 1 : -1;
    const curve = (crossBias >= 0 ? -0.085 : 0.085) * worldDir;
    const baseRage = quality === "perfect" ? 12 : quality === "good" ? 7 : 3;
    return {
      shot: "backhand" as Shot,
      target: local({ x: bhTargetX, y: bhTargetY }, seat),
      fromZ: clamp(current.height, 0.04, 0.19),
      netZ: 0.112,
      apexZ: 0.04,
      drag: 1.72,
      curve,
      duration: Math.round(1080 / (qualitySpeedMul * bhBonus)),
      speed: clamp(0.56 * qualitySpeedMul * bhBonus, 0.3, 0.85),
      hitStop: bhZone && quality === "perfect" ? 30 : 0,
      rageDelta: bhZone && quality === "perfect" ? 16 : baseRage,
      staminaCost: 13,
      quality,
    };
  }

  // 4. CLEAR (Phông sâu / Bung cầu bổng)
  const out = computeOutOffset(aimX, quality, player.stamina, true);
  const clearX = clamp(baseTargetX + out.dx, -0.06, 1.06);
  const clearY = clamp((quality === "late" ? 0.21 : quality === "perfect" ? 0.075 : 0.115) + out.dy, -0.05, 0.26);
  return {
    shot: "clear" as Shot,
    target: local({ x: clearX, y: clearY }, seat),
    fromZ: clamp(current.height, 0.035, 0.18),
    netZ: 0.24,
    apexZ: quality === "late" ? 0.25 : 0.31,
    drag: 2.15,
    curve: 0,
    duration: Math.round(1960 / qualitySpeedMul),
    speed: 0.34 * qualitySpeedMul,
    hitStop: 0,
    rageDelta: quality === "perfect" ? 12 : quality === "good" ? 7 : 3,
    staminaCost: 13,
    quality,
  };
}

export function launchShot(
  m: Match,
  seat: number,
  input: ActionInput,
  now: number,
  forced?: { target: Point; shot?: Shot; speed?: number; net?: boolean; quality?: TimingQuality },
) {
  const player = m.players[seat];
  if (input.pos) {
    player.pos = clampHalfCourt(input.pos, seat);
  }
  const serve = m.phase === "serve";
  const info = serve
    ? { reachable: true, quality: "good" as TimingQuality, dist: 0, z: 0.05, t: 0 }
    : reachInfo(m, seat, now);

  const built = buildTargetAndArc(m, seat, input, forced?.quality ?? info.quality, now);
  const racketStyle = m.profiles?.[seat]?.racket ?? "classic";
  const smashBonus =
    racketStyle === "carbon_red"
      ? 1.05
      : racketStyle === "purple"
        ? 1.03
        : racketStyle === "cyan"
          ? 0.97
          : racketStyle === "sakura"
            ? 0.98
            : racketStyle === "gold"
              ? 0.99
              : 1.0;
  const rageBonus = racketStyle === "purple" ? 1.12 : racketStyle === "sakura" ? 1.04 : racketStyle === "carbon_red" ? 1.02 : 1.0;
  const isPowerShot = built.shot === "smash" || built.shot === "jump_smash" || built.shot === "drive";
  const spdMul = isPowerShot ? smashBonus : 1.0;

  let to = forced?.target ?? built.target;
  const qTo = local(to, seat);
  const net = forced?.net ?? qTo.y >= 0.497;
  const wearNow = clamp(m.shuttleWear ?? 0, 0, 100);
  // Subtle aerodynamic wear: ruffled feathers lose some braking drag (>45% wear) & curve precision
  const wearDragDrop = wearNow > 45 ? ((wearNow - 45) / 55) * 0.22 : 0;
  const effDrag = Math.max(1.25, built.drag - wearDragDrop);
  const effCurve = built.curve * (wearNow > 45 ? 1 - ((wearNow - 45) / 55) * 0.08 : 1);

  // Deterministic Net-Cord Clip (cầu sượt băng trắng mép lưới leo sang sân đối phương!)
  const canNetCord =
    !net &&
    !forced &&
    (built.shot === "drop" || built.shot === "block" || built.shot === "drive") &&
    built.netZ <= 0.106 &&
    seededUnit(m.serial + 17, seat, 41) < 0.055;
  let netCord = false;
  let netCordT: number | undefined;
  if (canNetCord) {
    netCord = true;
    netCordT = 0.42;
    const dropX = clamp(qTo.x + (seededUnit(m.serial, seat, 47) - 0.5) * 0.06, 0.08, 0.92);
    to = local({ x: dropX, y: 0.445 }, seat);
    m.netRippleUntil = now + 520;
    m.lastEvent = { type: "net_cord", seat, id: (m.lastEvent?.id ?? 0) + 1, until: now + 900 };
    m.lastQuality = { seat, label: "LEO LƯỚI!", until: now + 950 };
  }

  const finalTo = net ? { x: to.x, y: 0.5 } : to;
  const shot = forced?.shot ?? built.shot;
  const speed = forced?.speed ?? built.speed * spdMul;
  const baseDur = netCord ? built.duration + 260 : Math.round(built.duration / spdMul);
  const duration = forced
    ? clamp(420 + (dist(player.pos, finalTo) * 1000) / (0.28 + speed * 0.52), net ? 480 : 880, 2800)
    : baseDur;

  // Update shuttle wear cleanly
  const wearGain =
    shot === "jump_smash"
      ? 16
      : shot === "smash"
        ? 9
        : netCord
          ? 10
          : shot === "serve"
            ? 2
            : 4;
  m.shuttleWear = clamp(wearNow + wearGain, 0, 100);

  const from = serve
    ? { ...player.pos }
    : (() => {
        const p = flightPosition(m.flight!, now);
        return { x: p.x, y: p.y };
      })();

  // Stamina is NEVER locked even while Rage is active
  player.stamina = clamp(player.stamina - built.staminaCost, 0, 100);
  if (built.rageDelta < 0) {
    // Executed Jump Smash: consumes Rage mode & returns to normal
    player.rage = 0;
    player.rageActive = false;
    player.jumpUntil = now + 420;
  } else {
    const rallyBonus = m.rally > 6 ? 2 : 0;
    const dashBonus = now < player.recoverUntil ? 3 : 0;
    if (!player.rageActive) {
      player.rage = clamp(
        player.rage + Math.round((built.rageDelta + rallyBonus + dashBonus) * rageBonus),
        0,
        100,
      );
      if (player.rage >= 100) {
        // Activate unlimited-time Rage state & restore +30% stamina (without locking drain)
        player.rageActive = true;
        player.stamina = clamp(player.stamina + 30, 0, 100);
        m.lastEvent = { type: "rage", seat, id: (m.lastEvent?.id ?? 0) + 1, until: now + 1200 };
      }
    }
  }

  player.swingAt = now;
  player.swingType = shot;

  const firstOpp = team(seat) === 0 ? 2 : 0;
  const receiver =
    m.format === "1v1"
      ? firstOpp
      : serve
        ? m.score[team(seat)] % 2
          ? partner(m.right[1 - team(seat)])
          : m.right[1 - team(seat)]
        : dist(m.players[firstOpp].pos, finalTo) <= dist(m.players[firstOpp + 1].pos, finalTo)
          ? firstOpp
          : firstOpp + 1;

  m.serial++;
  m.rally++;
  m.phase = "flight";
  m.queued = [null, null, null, null];

  if (shot === "jump_smash" || shot === "smash" || shot === "block" || built.quality === "perfect") {
    m.lastQuality = {
      seat,
      label:
        shot === "jump_smash"
          ? "NỘ SMASH!"
          : shot === "smash"
            ? "ĐẬP CẦU!"
            : shot === "block"
              ? "PHẢN ĐẬP!"
              : "CHUẨN NHỊP!",
      until: now + 900,
    };
  }

  m.flight = {
    from,
    to: finalTo,
    fromZ: built.fromZ,
    netZ: built.netZ,
    apexZ: built.apexZ,
    drag: effDrag,
    curve: effCurve,
    sender: seat,
    receiver,
    start: now + built.hitStop,
    duration,
    speed,
    shot,
    quality: built.quality,
    hitStop: built.hitStop,
    net,
    ...(netCord ? { netCord: true, netCordT } : {}),
    wear: m.shuttleWear,
    id: m.serial,
  };
}

export function hit(
  m: Match,
  seat: number,
  input: ActionInput,
  now: number,
  clientAt?: number,
): string | null {
  const player = m.players[seat];
  if (input.pos) {
    player.pos = clampHalfCourt(input.pos, seat);
  }
  if (now < player.stumbleUntil) {
    return "Đang vấp ngã!";
  }
  if (player.droppedRacket) {
    player.swingAt = now;
    player.swingType = "miss";
    return "Chạy tới nhặt vợt!";
  }
  if (m.phase === "serve") {
    if (m.server !== seat) return "Đợi tay vợt giao cầu.";
    const evalServeNow =
      typeof clientAt === "number" && Number.isFinite(clientAt)
        ? clamp(clientAt, now - 220, now + 45)
        : now;
    launchShot(m, seat, input, evalServeNow);
    return null;
  }
  const f = m.flight;
  if (m.phase !== "flight" || !f) return "Chờ lượt giao cầu tiếp theo.";
  if (team(f.sender) === team(seat)) return "Chờ đối thủ trả cầu.";
  if (f.shot === "serve" && f.receiver !== seat) return "Đồng đội nhận giao cầu.";

  // Lag compensation: evaluate shuttle contact at client's press timestamp within safe ±220ms window
  const evalNow =
    typeof clientAt === "number" && Number.isFinite(clientAt)
      ? clamp(clientAt, Math.max(f.start, now - 220), now + 45)
      : now;

  if (evalNow > f.start + f.duration + 95) return "Cầu đã chạm sân.";

  const info = reachInfo(m, seat, evalNow);
  if (info.reachable) {
    // Deterministic rare rim-whiff only when exhausted (<10% stamina) & lunging at edge late
    if (
      player.stamina < 10 &&
      info.quality === "late" &&
      info.dist > 0.1 &&
      seededUnit(m.serial, seat, 29) < 0.12
    ) {
      player.swingAt = now;
      player.swingType = "miss";
      m.lastEvent = { type: "whiff", seat, id: (m.lastEvent?.id ?? 0) + 1, until: now + 500 };
      m.lastQuality = { seat, label: "HỤT VỢT!", until: now + 700 };
      return "Hụt rìa vợt!";
    }
    launchShot(m, seat, input, evalNow);
    return null;
  }

  // If shuttle is already crossing/past on our side and player swings out of reach -> real Whiff!
  const p = flightPosition(f, evalNow);
  if (p.t >= 0.48 && info.dist > 0.145) {
    player.swingAt = now;
    player.swingType = "miss";
    player.stamina = clamp(player.stamina - 6, 0, 100);
    m.lastEvent = { type: "whiff", seat, id: (m.lastEvent?.id ?? 0) + 1, until: now + 500 };
    return "Đánh hụt tầm vợt!";
  }

  m.queued[seat] = { input, until: now + 340 };
  return null;
}

export function computeLineCall(
  p: Point,
  format: MatchFormat,
  isServe = false,
  box?: ReturnType<typeof serviceBox>,
  serverSeat = 0,
): { margin: number; lineX: number | null; lineY: number | null; inBounds: boolean } {
  const minX = format === "1v1" ? SINGLES_X_MIN : 0;
  const maxX = format === "1v1" ? SINGLES_X_MAX : 1;
  const q = isServe && box ? local(p, serverSeat) : p;
  const bMinX = isServe && box ? box.left : minX;
  const bMaxX = isServe && box ? box.right : maxX;
  const bMinY = isServe && box ? box.top : 0;
  const bMaxY = isServe && box ? box.bottom : 1;

  const dLeft = q.x - bMinX;
  const dRight = bMaxX - q.x;
  const dTop = q.y - bMinY;
  const dBot = bMaxY - q.y;

  const candidates = [
    { d: dLeft, lineX: bMinX, lineY: null as number | null },
    { d: dRight, lineX: bMaxX, lineY: null as number | null },
    { d: dTop, lineX: null as number | null, lineY: bMinY },
    { d: dBot, lineX: null as number | null, lineY: bMaxY },
  ];
  candidates.sort((a, b) => a.d - b.d);
  const nearest = candidates[0];
  return {
    margin: nearest.d,
    lineX: nearest.lineX,
    lineY: nearest.lineY,
    inBounds: nearest.d >= -1e-9,
  };
}

export function scorePoint(m: Match, winner: number, now: number, reason: string) {
  const f = m.flight;
  if (f && !f.net) {
    const isServe = f.shot === "serve";
    const lc = computeLineCall(
      f.to,
      m.format,
      isServe,
      isServe ? serviceBox(m) : undefined,
      m.server,
    );
    if (Math.abs(lc.margin) <= 0.036) {
      m.closeCall = {
        point: { ...f.to },
        inBounds: lc.inBounds,
        marginMm: Math.round(lc.margin * 6100),
        lineX: lc.lineX,
        lineY: lc.lineY,
        from: { ...f.from },
        fromZ: f.fromZ,
        net: f.net,
        until: now + 1600,
        id: m.serial,
      };
    } else {
      m.closeCall = undefined;
    }
  } else {
    m.closeCall = undefined;
  }

  if (m.format === "1v1") {
    m.score[winner]++;
    m.server = winner === 0 ? 0 : 2;
  } else {
    if (team(m.server) === winner) m.right[winner] = partner(m.right[winner]);
    m.score[winner]++;
    m.server = m.score[winner] % 2 ? partner(m.right[winner]) : m.right[winner];
  }
  m.pointTo = winner;
  m.call = reason;
  m.phase = m.score[winner] >= 21 ? "over" : "point";
  m.next = now + (m.closeCall ? 1950 : 1650);
  m.serial++;
  m.rally = 0;
  if ((m.shuttleWear ?? 0) >= 92) {
    m.shuttleWear = 0;
  }
  m.queued = [null, null, null, null];
  m.players.forEach((p) => {
    p.droppedRacket = null;
    p.stumbleUntil = 0;
    p.stamina = clamp(p.stamina + 14, 0, 100);
  });
}

export const AI_LABELS: Record<AiDifficulty, string> = {
  easy: "Newbie",
  medium: "Phong trào",
  hard: "Cao thủ",
};

function getMainOpponentLocal(m: Match, aiSeat: number): { pos: Point; vel: Point } {
  const oppSeats = activeSeats(m).filter((s) => team(s) !== team(aiSeat));
  const opp = oppSeats[0] ?? (team(aiSeat) === 0 ? 2 : 0);
  const p = m.players[opp];
  if (!p) return { pos: { x: 0.5, y: 0.25 }, vel: { x: 0, y: 0 } };
  const q = local(p.pos, aiSeat);
  const sign = team(aiSeat) === 0 ? 1 : -1;
  return {
    pos: q,
    vel: { x: p.vel.x * sign, y: p.vel.y * sign },
  };
}

export function chooseBotAction(m: Match, seat: number, now: number): ActionInput {
  const diff: AiDifficulty = m.aiDifficulty ?? "easy";

  if (m.phase === "serve") {
    const roll = Math.random();
    if (diff === "hard") {
      return {
        technique: roll < 0.55 ? "drop" : roll < 0.8 ? "backhand" : "clear",
        aimX: roll < 0.5 ? -0.65 : 0.65,
      };
    }
    return {
      technique: roll < 0.35 ? "drop" : roll < 0.55 ? "backhand" : "clear",
      aimX: (Math.random() - 0.5) * (diff === "medium" ? 1.35 : 1.1),
    };
  }

  const p = m.players[seat];
  const f = m.flight!;
  const bh = isBackhandZone(m, seat, now);
  const pos = flightPosition(f, now);

  if (diff === "easy") {
    const aimX = Math.random() < 0.5 ? -0.78 + Math.random() * 0.32 : 0.78 - Math.random() * 0.32;
    if ((f.shot === "smash" || f.shot === "jump_smash") && Math.random() < 0.28) {
      return { technique: "backhand", aimX };
    }
    if (p.rageActive && pos.height >= NET_HEIGHT + 0.015 && Math.random() < 0.76) {
      return { technique: "smash", aimX };
    }
    if (pos.height >= OVERHEAD_MIN_Z + 0.015 && Math.random() < 0.45) {
      return { technique: "smash", aimX };
    }
    if (bh && Math.random() < 0.72) {
      return { technique: "backhand", aimX };
    }
    return { technique: Math.random() < 0.4 ? "drop" : "clear", aimX };
  }

  const opp = getMainOpponentLocal(m, seat);
  const predX = clamp(opp.pos.x + opp.vel.x * 0.28, 0.08, 0.92);
  const openSide = predX < 0.5 ? 1 : -1;
  const tightAim =
    openSide * (diff === "hard" ? 0.78 : 0.62) +
    (Math.random() - 0.5) * (diff === "hard" ? 0.16 : 0.32);
  const aimX = clamp(tightAim, -0.92, 0.92);

  if (f.shot === "smash" || f.shot === "jump_smash") {
    if (Math.random() < (diff === "hard" ? 0.68 : 0.42)) {
      return { technique: "backhand", aimX };
    }
  }

  if (p.rageActive && pos.height >= NET_HEIGHT + 0.012) {
    if (Math.random() < (diff === "hard" ? 0.92 : 0.82)) {
      return { technique: "smash", aimX };
    }
  }

  if (diff === "hard") {
    const oppNearNet = opp.pos.y > 0.34;
    const oppDeepBack = opp.pos.y < 0.19;
    if (pos.height >= OVERHEAD_MIN_Z + 0.008) {
      if (oppNearNet) return { technique: "clear", aimX };
      if (oppDeepBack && Math.random() < 0.42) return { technique: "drop", aimX };
      return { technique: "smash", aimX };
    }
    if (bh && Math.random() < 0.82) return { technique: "backhand", aimX };
    const technique: Technique = oppDeepBack
      ? "drop"
      : oppNearNet
        ? "clear"
        : Math.random() < 0.46
          ? "drop"
          : "clear";
    return { technique, aimX };
  }

  if (pos.height >= OVERHEAD_MIN_Z + 0.012 && Math.random() < 0.64) {
    return { technique: "smash", aimX };
  }
  if (bh && Math.random() < 0.78) return { technique: "backhand", aimX };
  return { technique: Math.random() < 0.44 ? "drop" : "clear", aimX };
}

export function botReturnPressure(
  m: Match,
  shot: string,
  distToShuttle: number,
  speed: number,
): number {
  const diff: AiDifficulty = m.aiDifficulty ?? "easy";
  if (diff === "hard") {
    return (
      (shot === "jump_smash" ? 0.14 : shot === "smash" ? 0.07 : 0.01) +
      (distToShuttle > 0.105 ? 0.08 : 0) +
      speed * 0.05
    );
  }
  if (diff === "medium") {
    return (
      (shot === "jump_smash" ? 0.24 : shot === "smash" ? 0.13 : 0.025) +
      (distToShuttle > 0.1 ? 0.12 : 0) +
      speed * 0.09
    );
  }
  return (
    (shot === "jump_smash" ? 0.34 : shot === "smash" ? 0.2 : 0.04) +
    (distToShuttle > 0.095 ? 0.16 : 0) +
    speed * 0.14
  );
}

function stepBotsMovement(m: Match, bots: boolean[], dtMs: number, now: number): boolean {
  if (m.phase !== "flight" || !m.flight || !bots.some(Boolean)) return false;
  const f = m.flight;
  const defendTeam = 1 - team(f.sender);
  let moved = false;

  for (const i of activeSeats(m)) {
    if (!bots[i]) continue;
    const p = m.players[i];
    const me = local(p.pos, i);
    let goalLocal: Point;

    if (p.droppedRacket) {
      goalLocal = local(p.droppedRacket.pos, i);
    } else if (m.format === "1v1") {
      if (team(i) === defendTeam) {
        goalLocal = local(mix(f.from, f.to, 0.94), i);
        const td = Math.hypot(0.56 * (goalLocal.x - me.x), goalLocal.y - me.y);
        if (td > 0.25 && f.shot === "drop" && p.stamina >= 24 && Math.random() < 0.1) {
          triggerDash(m, i, { x: goalLocal.x - me.x, y: goalLocal.y - me.y }, now);
        }
      } else {
        goalLocal = { x: 0.5, y: 0.77 };
      }
    } else if (team(i) === defendTeam) {
      const mate = partner(i);
      const land = f.to;
      const myDist = dist(p.pos, land);
      const mateDist = dist(m.players[mate].pos, land);
      const iTake =
        f.shot === "serve"
          ? f.receiver === i
          : bots[mate]
            ? myDist <= mateDist + (i === f.receiver ? 0.03 : -0.03)
            : myDist + 0.07 < mateDist;

      if (iTake) {
        goalLocal = local(mix(f.from, f.to, 0.94), i);
        const td = Math.hypot(0.56 * (goalLocal.x - me.x), goalLocal.y - me.y);
        if (td > 0.24 && f.shot === "drop" && p.stamina >= 24 && Math.random() < 0.1) {
          triggerDash(m, i, { x: goalLocal.x - me.x, y: goalLocal.y - me.y }, now);
        }
      } else {
        const mateLocal = local(m.players[mate].pos, i);
        goalLocal = {
          x: mateLocal.x < 0.5 ? 0.71 : 0.29,
          y: mateLocal.y < 0.7 ? 0.85 : 0.67,
        };
      }
    } else {
      const mate = partner(i);
      const mateLocal = local(m.players[mate].pos, i);
      const frontRole = f.shot === "drop" || f.shot === "block" ? f.sender === i : mateLocal.y > 0.78;
      goalLocal = {
        x: i % 2 === 0 ? 0.3 : 0.7,
        y: frontRole ? 0.66 : 0.82,
      };
    }

    const dx = goalLocal.x - me.x;
    const dy = goalLocal.y - me.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.025) {
      movePlayerLocal(m, i, { x: dx / d, y: dy / d }, dtMs, now, false);
      moved = true;
    } else {
      movePlayerLocal(m, i, { x: 0, y: 0 }, dtMs, now, false);
    }
  }
  return moved;
}

export function step(
  m: Match,
  now: number,
  bots: boolean[],
  dtMs = 32,
): boolean {
  m.lastStepAt = now;
  if (m.phase === "over") return false;
  if (m.phase === "point") {
    if (now < m.next) return false;
    m.phase = "serve";
    m.serial++;
    m.flight = null;
    const pos = formationPositions(m);
    m.players.forEach((p, idx) => {
      p.pos = pos[idx];
      p.vel = { x: 0, y: 0 };
      p.dashUntil = 0;
      p.recoverUntil = 0;
      p.stumbleUntil = 0;
      p.jumpUntil = 0;
      p.droppedRacket = null;
    });
    m.next = now + 1500;
    return true;
  }

  if (m.phase === "serve") {
    if (!bots[m.server] || now < m.next) return false;
    launchShot(m, m.server, chooseBotAction(m, m.server, now), now);
    return true;
  }

  const f = m.flight!;
  const botsMoved = stepBotsMovement(m, bots, dtMs, now);

  // Check queued human actions entering reach
  const queuedSeats = m.format === "1v1" ? [f.receiver] : [f.receiver, partner(f.receiver)];
  for (const seat of queuedSeats) {
    const q = m.queued[seat];
    if (q) {
      if (now > q.until) {
        m.queued[seat] = null;
      } else {
        const info = reachInfo(m, seat, now);
        if (info.reachable && (info.t >= 0.68 || info.dist <= 0.072)) {
          m.queued[seat] = null;
          launchShot(m, seat, q.input, now);
          return true;
        }
      }
    }
  }

  // Bot hitting check
  const defendTeam = 1 - team(f.sender);
  const candidates =
    m.format === "1v1" ? [defendTeam * 2] : [defendTeam * 2, defendTeam * 2 + 1];
  for (const seat of candidates) {
    if (!bots[seat]) continue;
    const info = reachInfo(m, seat, now);
    if (info.reachable && (info.quality === "perfect" || info.t >= 0.84)) {
      const pressure = botReturnPressure(m, f.shot, info.dist, f.speed);
      if (Math.random() > pressure) {
        launchShot(m, seat, chooseBotAction(m, seat, now), now);
        return true;
      }
    }
  }

  const end = f.start + f.duration;
  if (now < end + 100) return botsMoved;

  const foul = f.net || !inside(f.to, m.format) || (f.shot === "serve" && !serviceOK(m, f.to));
  const side = team(f.sender);
  if (f.net) m.netRippleUntil = now + 450;
  const reason = f.net
    ? "Cầu mắc lưới"
    : !inside(f.to, m.format)
      ? "Cầu ngoài sân"
      : foul
        ? "Giao sai ô"
        : painted(f.to, m.format)
          ? "Chạm vạch · Trong sân"
          : "Cầu chạm sân";
  scorePoint(m, foul ? 1 - side : side, now, reason);
  return true;
}

/**
 * Steps a server-side authoritative match using exact elapsed wall time since last tick.
 */
export function advanceRoomMatch(m: Match, now: number, bots: boolean[]): boolean {
  const dtMs = clamp(now - (m.lastStepAt ?? now), 16, 220);
  return step(m, now, bots, dtMs);
}
