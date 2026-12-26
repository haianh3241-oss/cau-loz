import {
  clamp,
  launchShot,
  movePlayerLocal,
  newMatch,
  type CourtTheme,
  type DrillMode,
  type Match,
  type Point,
  type Shot,
} from "./match";
import { defaultProfileForSeat, type PlayerProfile } from "./profile";

export type DrillSpec = {
  id: DrillMode;
  label: string;
  desc: string;
  badge: string;
};

export const DRILL_SPECS: DrillSpec[] = [
  {
    id: "smash_defense",
    label: "Phòng thủ Smash",
    desc: "Máy bắn đập tốc độ cao — luyện kê vợt (Ve cầu) giữ chuỗi combo!",
    badge: "Kê vợt · Block",
  },
  {
    id: "net_drop",
    label: "Bỏ nhỏ & Cứu lưới",
    desc: "Xen kẽ phông sâu và bỏ nhỏ sát lưới — luyện Lướt & bật tốc!",
    badge: "Dash · Lưới",
  },
  {
    id: "four_corners",
    label: "Footwork 4 Góc",
    desc: "Bắn lần lượt 4 góc sân — luyện bộ chân chuẩn nhịp Perfect!",
    badge: "Bộ chân BWF",
  },
];

const FOUR_CORNERS_TARGETS: Point[] = [
  { x: 0.14, y: 0.61 }, // Front-left net
  { x: 0.86, y: 0.61 }, // Front-right net
  { x: 0.16, y: 0.91 }, // Back-left deep
  { x: 0.84, y: 0.91 }, // Back-right deep
];

export function newDrillMatch(
  now: number,
  mode: DrillMode,
  theme: CourtTheme,
  playerProfile: PlayerProfile,
): Match {
  const profiles: PlayerProfile[] = [
    playerProfile,
    defaultProfileForSeat(1, true),
    { ...defaultProfileForSeat(2, true), name: "Máy bắn cầu", shirtColor: "#48b1f0", racket: "cyan" },
    defaultProfileForSeat(3, true),
  ];
  const m = newMatch(now, theme, "1v1", profiles, "hard");
  m.drill = {
    mode,
    combo: 0,
    best: 0,
    hits: 0,
    misses: 0,
    targetZone: FOUR_CORNERS_TARGETS[0],
    lastStepIndex: -1,
  };
  m.phase = "point";
  m.call = "Sẵn sàng!";
  m.next = now + 700;
  m.players[2].pos = { x: 0.5, y: 0.16 };
  return m;
}

function fireDrillShot(m: Match, now: number) {
  const drill = m.drill!;
  const stepIdx = (drill.lastStepIndex ?? -1) + 1;
  drill.lastStepIndex = stepIdx;

  // Position the shuttle machine calmly on back-center / side
  let fromX = 0.5;
  let fromY = 0.16;
  let target: Point;
  let shot: Shot;
  let speed: number;

  if (drill.mode === "smash_defense") {
    fromX = stepIdx % 2 === 0 ? 0.34 : 0.66;
    fromY = 0.22;
    const lane = stepIdx % 3 === 0 ? 0.24 : stepIdx % 3 === 1 ? 0.76 : 0.5;
    target = { x: clamp(lane + (Math.random() - 0.5) * 0.08, 0.14, 0.86), y: 0.78 + Math.random() * 0.1 };
    shot = "smash";
    speed = Math.min(0.95, 0.76 + drill.combo * 0.012);
  } else if (drill.mode === "net_drop") {
    const isDrop = stepIdx % 2 === 0;
    fromX = isDrop ? (stepIdx % 4 === 0 ? 0.24 : 0.76) : 0.5;
    fromY = isDrop ? 0.32 : 0.14;
    target = isDrop
      ? { x: 0.2 + Math.random() * 0.6, y: 0.59 + Math.random() * 0.05 }
      : { x: 0.18 + Math.random() * 0.64, y: 0.88 + Math.random() * 0.05 };
    shot = isDrop ? "drop" : "clear";
    speed = isDrop ? 0.48 : 0.35;
  } else {
    // four_corners
    const idx = stepIdx % FOUR_CORNERS_TARGETS.length;
    const base = FOUR_CORNERS_TARGETS[idx];
    target = { x: base.x, y: base.y };
    shot = base.y < 0.7 ? "drop" : "clear";
    speed = base.y < 0.7 ? 0.47 : 0.37;
    fromX = base.x < 0.5 ? 0.65 : 0.35;
    fromY = 0.18;
  }

  drill.targetZone = target;
  m.players[2].pos = { x: fromX, y: fromY };
  m.players[2].vel = { x: 0, y: 0 };
  m.players[2].stamina = 100;
  m.phase = "flight";
  m.flight = {
    from: { x: fromX, y: fromY },
    to: target,
    fromZ: shot === "smash" ? 0.23 : shot === "drop" ? 0.14 : 0.09,
    netZ: shot === "smash" ? 0.1 : shot === "drop" ? 0.104 : 0.23,
    apexZ: shot === "clear" ? 0.26 : 0.02,
    drag: shot === "smash" ? 1.55 : shot === "drop" ? 1.85 : 2.1,
    curve: 0,
    sender: 2,
    receiver: 0,
    start: now,
    duration: shot === "smash" ? 760 : shot === "drop" ? 1120 : 1620,
    speed,
    shot,
    quality: "good",
    hitStop: 0,
    net: false,
    wear: 0,
    id: ++m.serial,
  };
  m.players[2].swingAt = now;
  m.players[2].swingType = shot;
  // Reset shuttle wear inside drill academy so machine always feeds crisp shuttles
  m.shuttleWear = 0;
  m.lastQuality = {
    seat: 0,
    label: drill.mode === "smash_defense" ? "KÊ VỢT!" : shot === "drop" ? "LÊN LƯỚI!" : "LÙI SÂU!",
    until: now + 700,
  };
}

/**
 * Steps the Academy Shuttle Machine loop cleanly inside practice mode.
 */
export function stepDrill(m: Match, now: number, dtMs: number): boolean {
  const drill = m.drill;
  if (!drill) return false;
  m.lastStepAt = now;

  // Recover player stamina smoothly between drill feeds so focus stays on timing/footwork
  const me = m.players[0];
  if (me && m.phase !== "flight") {
    me.stamina = clamp(me.stamina + 28 * (Math.min(dtMs, 80) / 1000), 0, 100);
  }

  if (m.phase === "point" || m.phase === "serve") {
    if (now < m.next) return false;
    fireDrillShot(m, now);
    return true;
  }

  if (m.phase === "flight" && m.flight) {
    const f = m.flight;
    // Check player queued shot
    const q = m.queued[0];
    if (q) {
      if (now > q.until) m.queued[0] = null;
      else if (f.sender === 2) {
        const elapsed = (now - f.start) / f.duration;
        if (elapsed >= 0.6) {
          m.queued[0] = null;
          launchShot(m, 0, q.input, now);
        }
      }
    }

    // Player successfully returned the machine's feed!
    if (f.sender === 0) {
      if (now >= f.start + Math.min(480, f.duration * 0.55)) {
        drill.hits++;
        drill.combo++;
        if (drill.combo > drill.best) drill.best = drill.combo;
        m.score[0] = drill.hits;
        m.score[1] = drill.misses;
        m.phase = "point";
        m.pointTo = 0;
        m.call = `Combo ×${drill.combo}!`;
        m.next = now + (drill.mode === "smash_defense" ? 560 : 720);
        m.flight = null;
        return true;
      }
      return false;
    }

    // Machine feed hit the ground -> miss, reset combo, feed next!
    if (now >= f.start + f.duration + 110) {
      drill.misses++;
      drill.combo = 0;
      m.score[0] = drill.hits;
      m.score[1] = drill.misses;
      m.phase = "point";
      m.pointTo = 1;
      m.call = "Lỡ nhịp! Thử lại";
      m.next = now + 850;
      m.flight = null;
      movePlayerLocal(m, 0, { x: 0, y: 0 }, dtMs, now, false);
      return true;
    }
  }
  return false;
}
