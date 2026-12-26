import { getWorkerEnv } from "../../../lib/worker-env";
import { getRamRoom, insertRamRoom, pruneRamRooms, touchRamRoom } from "../../../lib/memory-d1";
import { hub } from "../../../lib/room-hub.mjs";
import {
  defaultProfileForSeat,
  sanitizeProfile,
  type PlayerProfile,
} from "../../../game/profile";
import {
  advanceRoomMatch,
  changeShuttle,
  clampHalfCourt,
  dist,
  hit,
  newMatch,
  triggerDash,
  upgrade,
  type CourtTheme,
  type Match,
  type MatchFormat,
  type Point,
  type Technique,
} from "../../../game/match";

type Player = { key: string; last: number };
type VoiceSig = {
  id: number;
  from: number;
  to: number;
  kind: "offer" | "answer" | "ice";
  data: string;
  ts: number;
};
type Room = {
  players: (Player | null)[];
  profiles?: (PlayerProfile | null)[];
  host: number;
  match: Match | null;
  theme?: CourtTheme;
  format?: MatchFormat;
  voice?: boolean[];
  signals?: VoiceSig[];
  sigSeq?: number;
};
type Row = { data: string; revision: number };

type RoomPayload = {
  key: string;
  op: string;
  code?: string;
  technique?: string;
  aimX?: number;
  pos?: Point;
  vel?: Point;
  dir?: Point;
  serial?: number;
  clientAt?: number;
  theme?: string;
  format?: string;
  text?: string;
  active?: boolean;
  to?: number;
  kind?: string;
  data?: string;
  profile?: unknown;
};

type WsSub = {
  ws: { readyState: number; send: (msg: string) => void };
  key: string;
  seat: number;
};

const ttl = 3 * 3600 * 1000;
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CALLOUTS = new Set(["Để tôi!", "Ép lưới!", "Quá đỉnh!"]);

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function parseTheme(t?: string): CourtTheme {
  return t === "arena" || t === "rooftop" ? t : "garden";
}

function parseFormat(f?: string): MatchFormat {
  return f === "1v1" ? "1v1" : "2v2";
}

function view(
  code: string,
  r: Room,
  seat: number,
  now: number,
  includeSignals = true,
  includeProfiles = true,
) {
  const format = r.format ?? r.match?.format ?? "2v2";
  return {
    code,
    seat,
    host: r.host,
    format,
    theme: r.theme ?? r.match?.theme ?? "garden",
    players: r.players.map((p) => !!p && now - p.last < 30000),
    ...(includeProfiles
      ? { profiles: [0, 1, 2, 3].map((i) => r.profiles?.[i] ?? defaultProfileForSeat(i, !r.players[i])) }
      : {}),
    voice: r.voice ?? [false, false, false, false],
    signals: includeSignals ? (r.signals ?? []).filter((s) => s.to === seat && now - s.ts < 25000) : [],
    match: r.match,
    now,
  };
}

function validPoint(p: unknown): p is Point {
  return (
    !!p &&
    typeof p === "object" &&
    Number.isFinite((p as Point).x) &&
    Number.isFinite((p as Point).y)
  );
}

function pushDirectSignal(code: string, sig: VoiceSig) {
  const set = hub.subs.get(code) as Set<WsSub> | undefined;
  if (!set || set.size === 0) return;
  const raw = JSON.stringify({ t: "sig", signal: sig });
  for (const client of set) {
    if (client.ws.readyState === 1 && client.seat === sig.to) {
      try {
        client.ws.send(raw);
      } catch {}
    }
  }
}

function broadcastRoom(code: string, r: Room, now: number, includeProfiles = true) {
  const set = hub.subs.get(code) as Set<WsSub> | undefined;
  if (!set || set.size === 0) return;
  for (const client of set) {
    if (client.ws.readyState !== 1) continue;
    const seat = r.players.findIndex((p) => p?.key === client.key);
    if (seat < 0) continue;
    client.seat = seat;
    try {
      client.ws.send(JSON.stringify({ t: "room", ...view(code, r, seat, now, false, includeProfiles) }));
    } catch {}
  }
}

function mutateRoom(
  code: string,
  r: Room,
  op: string,
  key: string,
  data: RoomPayload,
  now: number,
): {
  error?: { body: unknown; status: number };
  seat: number;
  changed: boolean;
  broadcast: boolean;
  hint?: string;
  rejectedSerial?: number;
} {
  const roomFormat: MatchFormat = r.format ?? r.match?.format ?? "2v2";
  r.format = roomFormat;
  if (!r.voice) r.voice = [false, false, false, false];
  if (!r.signals) r.signals = [];
  if (!r.profiles) r.profiles = [null, null, null, null];

  let seat = r.players.findIndex((p) => p?.key === key);
  let changed = false;
  let broadcast = false;
  let hint: string | undefined;
  let rejectedSerial: number | undefined;

  if (r.match && r.match.version !== 4) {
    r.match = upgrade(r.match, now);
    changed = true;
    broadcast = true;
  }

  const freshSignals = r.signals.filter((s) => now - s.ts < 25000);
  if (freshSignals.length !== r.signals.length) {
    r.signals = freshSignals;
    changed = true;
  }

  if (!r.match || r.match.phase === "over") {
    r.players.forEach((p, i) => {
      if (p && now - p.last > 45000) {
        r.players[i] = null;
        r.voice![i] = false;
        r.profiles![i] = null;
        changed = true;
        broadcast = true;
      }
    });
    seat = r.players.findIndex((p) => p?.key === key);
  }

  if (op === "join" && seat < 0) {
    if (r.match && r.match.phase !== "over") {
      return { error: { body: { error: "Phòng này đang thi đấu." }, status: 409 }, seat, changed, broadcast };
    }
    const order = roomFormat === "1v1" ? [0, 2] : [0, 2, 1, 3];
    seat = order.find((i) => !r.players[i]) ?? -1;
    if (seat < 0) {
      return {
        error: {
          body: { error: roomFormat === "1v1" ? "Phòng 1v1 đã đủ 2 người." : "Phòng đã đủ 4 người." },
          status: 409,
        },
        seat,
        changed,
        broadcast,
      };
    }
    r.players[seat] = { key, last: now };
    r.profiles[seat] = sanitizeProfile(data.profile, seat);
    changed = true;
    broadcast = true;
  }

  if (seat < 0) {
    return {
      error: { body: { error: "Bạn đã rời phòng. Hãy vào lại bằng mã." }, status: 403 },
      seat,
      changed,
      broadcast,
    };
  }

  if (op === "join" && data.profile) {
    r.profiles[seat] = sanitizeProfile(data.profile, seat);
    changed = true;
    broadcast = true;
  }

  if (now - r.players[seat]!.last > 5000) {
    r.players[seat]!.last = now;
    changed = true;
  }
  if (!r.players[r.host] || now - r.players[r.host]!.last > 30000) {
    r.host = seat;
    changed = true;
    broadcast = true;
  }

  if (
    r.match &&
    r.match.phase === "flight" &&
    validPoint(data.pos) &&
    (op === "get" || op === "hit" || op === "dash")
  ) {
    const clamped = clampHalfCourt(data.pos, seat);
    if (dist(clamped, r.match.players[seat].pos) > 0.012) {
      r.match.players[seat].pos = clamped;
      if (validPoint(data.vel)) {
        r.match.players[seat].vel = {
          x: Math.max(-2, Math.min(2, data.vel.x)),
          y: Math.max(-2, Math.min(2, data.vel.y)),
        };
      }
      changed = true;
      broadcast = true;
    }
  }

  if (op === "leave") {
    r.players[seat] = null;
    r.voice[seat] = false;
    r.profiles![seat] = null;
    changed = true;
    broadcast = true;
    if (r.host === seat) {
      r.host = r.players.findIndex((p) => !!p && now - p.last < 30000);
    }
  } else if (op === "profile") {
    const clean = sanitizeProfile(data.profile, seat);
    r.profiles![seat] = clean;
    if (r.match) {
      if (!r.match.profiles) {
        r.match.profiles = [0, 1, 2, 3].map((i) => defaultProfileForSeat(i, !r.players[i]));
      }
      r.match.profiles[seat] = clean;
    }
    changed = true;
    broadcast = true;
  } else if (op === "theme") {
    if (seat !== r.host) return { error: { body: { error: "Chủ phòng sẽ chọn sân." }, status: 403 }, seat, changed, broadcast };
    const nextTheme: CourtTheme = parseTheme(data.theme);
    r.theme = nextTheme;
    if (r.match) r.match.theme = nextTheme;
    changed = true;
    broadcast = true;
  } else if (op === "format") {
    if (seat !== r.host) return { error: { body: { error: "Chủ phòng sẽ đổi thể thức." }, status: 403 }, seat, changed, broadcast };
    if (r.match && r.match.phase !== "over") return { error: { body: { error: "Đang trong trận đấu." }, status: 409 }, seat, changed, broadcast };
    const nextFormat = parseFormat(data.format);
    if (nextFormat === "1v1" && (r.players[1] || r.players[3])) {
      return { error: { body: { error: "Đã có hơn 2 người trong phòng." }, status: 409 }, seat, changed, broadcast };
    }
    r.format = nextFormat;
    changed = true;
    broadcast = true;
  } else if (op === "voice") {
    r.voice[seat] = !!data.active;
    changed = true;
    broadcast = true;
  } else if (op === "signal") {
    const to = Number(data.to);
    if (
      !Number.isInteger(to) ||
      to < 0 ||
      to > 3 ||
      to === seat ||
      !["offer", "answer", "ice"].includes(data.kind ?? "") ||
      typeof data.data !== "string" ||
      data.data.length > 16000
    ) {
      return { error: { body: { error: "Tín hiệu thoại không hợp lệ." }, status: 400 }, seat, changed, broadcast };
    }
    const nextId = (r.sigSeq ?? 0) + 1;
    r.sigSeq = nextId;
    const newSig: VoiceSig = {
      id: nextId,
      from: seat,
      to,
      kind: data.kind as VoiceSig["kind"],
      data: data.data,
      ts: now,
    };
    r.signals.push(newSig);
    if (r.signals.length > 48) r.signals = r.signals.slice(-48);
    pushDirectSignal(code, newSig);
    changed = true;
  } else if (op === "start") {
    if (seat !== r.host) return { error: { body: { error: "Chủ phòng sẽ bắt đầu trận." }, status: 403 }, seat, changed, broadcast };
    if (!r.match || r.match.phase === "over") {
      const reqSeats = roomFormat === "1v1" ? [0, 2] : [0, 1, 2, 3];
      if (reqSeats.some((idx) => !r.players[idx] || now - r.players[idx]!.last > 30000)) {
        return {
          error: {
            body: { error: roomFormat === "1v1" ? "Cần đủ 2 người để bắt đầu." : "Cần đủ 4 người để bắt đầu." },
            status: 409,
          },
          seat,
          changed,
          broadcast,
        };
      }
      const theme: CourtTheme = data.theme ? parseTheme(data.theme) : (r.theme ?? "garden");
      r.theme = theme;
      const matchProfiles = [0, 1, 2, 3].map(
        (i) => r.profiles?.[i] ?? defaultProfileForSeat(i, !r.players[i]),
      );
      r.match = newMatch(now, theme, roomFormat, matchProfiles);
      changed = true;
      broadcast = true;
    }
  } else if (op === "dash" && r.match && r.match.phase === "flight") {
    const dir = validPoint(data.dir) ? data.dir : { x: 0, y: -1 };
    if (triggerDash(r.match, seat, dir, now)) {
      changed = true;
      broadcast = true;
    }
  } else if (op === "shuttle" && r.match) {
    if (changeShuttle(r.match, seat, now)) {
      changed = true;
      broadcast = true;
    }
  } else if (op === "callout" && r.match && typeof data.text === "string" && CALLOUTS.has(data.text)) {
    r.match.players[seat].callout = { text: data.text, until: now + 1600 };
    changed = true;
    broadcast = true;
  } else if (op === "hit" && r.match && r.match.serial === data.serial) {
    const tech = data.technique;
    if (!["clear", "drop", "backhand", "smash"].includes(tech ?? "")) {
      return { error: { body: { error: "Kỹ thuật đánh không hợp lệ." }, status: 400 }, seat, changed, broadcast };
    }
    const aimX = Number.isFinite(data.aimX) ? Math.max(-1, Math.min(1, data.aimX!)) : 0;
    const clientAt = Number.isFinite(data.clientAt) ? data.clientAt : undefined;
    const errMsg = hit(
      r.match,
      seat,
      {
        technique: tech as Technique,
        aimX,
        pos: validPoint(data.pos) ? data.pos : undefined,
      },
      now,
      clientAt,
    );
    if (errMsg) {
      hint = errMsg;
      rejectedSerial = data.serial;
    } else {
      changed = true;
      broadcast = true;
    }
  } else if (op === "hit" && r.match && Number.isFinite(data.serial) && r.match.serial !== data.serial) {
    hint = "Đồng đội đã đỡ cầu!";
    rejectedSerial = data.serial;
  } else if (!["get", "join", "hit"].includes(op)) {
    return { error: { body: { error: "Thao tác không hợp lệ." }, status: 400 }, seat, changed, broadcast };
  }

  if (r.match) {
    const bots = r.players.map((p, idx) => {
      if (roomFormat === "1v1" && (idx === 1 || idx === 3)) return false;
      return !p || now - p.last > 24000;
    });
    if (advanceRoomMatch(r.match, now, bots)) {
      changed = true;
      broadcast = true;
    }
  }

  return { seat, changed, broadcast, hint, rejectedSerial };
}

function handleRamOp(payload: RoomPayload): { status: number; body: unknown } {
  if (!payload || !/^[a-f0-9-]{36}$/.test(payload.key)) {
    return { status: 400, body: { error: "Phiên chơi không hợp lệ." } };
  }
  const { key, op } = payload;
  const now = Date.now();

  if (op === "create") {
    pruneRamRooms(now);
    const theme: CourtTheme = parseTheme(payload.theme);
    const format: MatchFormat = parseFormat(payload.format);
    const r: Room = {
      players: [{ key, last: now }, null, null, null],
      profiles: [sanitizeProfile(payload.profile, 0), null, null, null],
      host: 0,
      match: null,
      theme,
      format,
      voice: [false, false, false, false],
      signals: [],
      sigSeq: 0,
    };
    for (let i = 0; i < 5; i++) {
      const code = Array.from(
        crypto.getRandomValues(new Uint8Array(6)),
        (v) => alphabet[v % alphabet.length],
      ).join("");
      if (insertRamRoom(code, r, now + ttl, now)) {
        return { status: 200, body: view(code, r, 0, now) };
      }
    }
    return { status: 503, body: { error: "Chưa tạo được mã phòng. Hãy thử lại." } };
  }

  const code = typeof payload.code === "string" ? payload.code.toUpperCase() : "";
  if (!/^[A-Z2-9]{6}$/.test(code)) {
    return { status: 400, body: { error: "Nhập đủ mã phòng gồm 6 ký tự." } };
  }

  const entry = getRamRoom(code, now);
  if (!entry || !entry.roomObj) {
    return { status: 404, body: { error: "Không tìm thấy phòng hoặc phòng đã hết hạn." } };
  }
  const r = entry.roomObj as Room;
  const res = mutateRoom(code, r, op, key, payload, now);
  if (res.error) return { status: res.error.status, body: res.error.body };

  if (res.changed) {
    touchRamRoom(entry, now + ttl);
  }
  if (res.broadcast && op !== "get") {
    const slimBroadcast = r.match?.phase === "flight" && op !== "profile" && op !== "join" && op !== "start";
    broadcastRoom(code, r, now, !slimBroadcast);
  }

  const base = view(code, r, res.seat, now, op !== "signal");
  const out =
    res.hint || res.rejectedSerial !== undefined
      ? {
          ...base,
          ...(res.hint ? { hint: res.hint } : {}),
          ...(res.rejectedSerial !== undefined ? { rejectedSerial: res.rejectedSerial } : {}),
        }
      : base;
  return { status: 200, body: out };
}

hub.dispatcher = handleRamOp;
hub.broadcastRoom = broadcastRoom;
hub.tickActive = (now: number) => {
  for (const code of hub.subs.keys()) {
    const entry = getRamRoom(code, now);
    const r = entry?.roomObj as Room | undefined;
    if (!entry || !r?.match || r.match.phase === "over") continue;
    const roomFormat: MatchFormat = r.format ?? r.match.format ?? "2v2";
    const bots = r.players.map((p, idx) => {
      if (roomFormat === "1v1" && (idx === 1 || idx === 3)) return false;
      return !p || now - p.last > 24000;
    });
    if (advanceRoomMatch(r.match, now, bots)) {
      touchRamRoom(entry, now + ttl);
      broadcastRoom(code, r, now, r.match.phase !== "flight");
    }
  }
};

export async function POST(request: Request) {
  const data = (await request.json().catch(() => null)) as RoomPayload | null;
  if (!data || !/^[a-f0-9-]{36}$/.test(data.key)) {
    return reply({ error: "Phiên chơi không hợp lệ." }, 400);
  }

  const cfDb = getWorkerEnv()?.DB;
  if (!cfDb) {
    const res = handleRamOp(data);
    return reply(res.body, res.status);
  }

  // Cloudflare Workers D1 SQL path (for local Wrangler / Workers runtime)
  const { key, op } = data;
  const now = Date.now();

  if (op === "create") {
    await cfDb.prepare("DELETE FROM rally_rooms WHERE expires < ?").bind(now).run();
    const theme: CourtTheme = parseTheme(data.theme);
    const format: MatchFormat = parseFormat(data.format);
    const r: Room = {
      players: [{ key, last: now }, null, null, null],
      profiles: [sanitizeProfile(data.profile, 0), null, null, null],
      host: 0,
      match: null,
      theme,
      format,
      voice: [false, false, false, false],
      signals: [],
      sigSeq: 0,
    };
    for (let i = 0; i < 5; i++) {
      const code = Array.from(
        crypto.getRandomValues(new Uint8Array(6)),
        (v) => alphabet[v % alphabet.length],
      ).join("");
      const res = await cfDb
        .prepare("INSERT OR IGNORE INTO rally_rooms (code,revision,data,expires) VALUES (?,0,?,?)")
        .bind(code, JSON.stringify(r), now + ttl)
        .run();
      if (res.meta.changes) return reply(view(code, r, 0, now));
    }
    return reply({ error: "Chưa tạo được mã phòng. Hãy thử lại." }, 503);
  }

  const code = typeof data.code === "string" ? data.code.toUpperCase() : "";
  if (!/^[A-Z2-9]{6}$/.test(code)) {
    return reply({ error: "Nhập đủ mã phòng gồm 6 ký tự." }, 400);
  }

  for (let retry = 0; retry < 9; retry++) {
    const row = await cfDb
      .prepare("SELECT data, revision FROM rally_rooms WHERE code=? AND expires>?")
      .bind(code, now)
      .first<Row>();
    if (!row) return reply({ error: "Không tìm thấy phòng hoặc phòng đã hết hạn." }, 404);

    const r: Room = JSON.parse(row.data);
    const res = mutateRoom(code, r, op, key, data, now);
    if (res.error) return reply(res.error.body, res.error.status);

    if (res.changed) {
      const upd = await cfDb
        .prepare("UPDATE rally_rooms SET data=?, revision=revision+1, expires=? WHERE code=? AND revision=?")
        .bind(JSON.stringify(r), now + ttl, code, row.revision)
        .run();
      if (!upd.meta.changes) continue;
    }

    const base = view(code, r, res.seat, now);
    return reply(res.hint ? { ...base, hint: res.hint } : base);
  }

  return reply({ error: "Phòng đang đồng bộ. Hãy thử lại." }, 503);
}
