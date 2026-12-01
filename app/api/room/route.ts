import { getWorkerEnv } from "../../../lib/worker-env";
import { memoryD1 } from "../../../lib/memory-d1";
import {
  clampHalfCourt,
  dist,
  hit,
  newMatch,
  step,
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
  host: number;
  match: Match | null;
  theme?: CourtTheme;
  format?: MatchFormat;
  voice?: boolean[];
  signals?: VoiceSig[];
  sigSeq?: number;
};
type Row = { data: string; revision: number };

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

function view(code: string, r: Room, seat: number, now: number) {
  const format = r.format ?? r.match?.format ?? "2v2";
  return {
    code,
    seat,
    host: r.host,
    format,
    theme: r.theme ?? r.match?.theme ?? "garden",
    players: r.players.map((p) => !!p && now - p.last < 30000),
    voice: r.voice ?? [false, false, false, false],
    signals: (r.signals ?? []).filter((s) => s.to === seat && now - s.ts < 25000),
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

export async function POST(request: Request) {
  const db = getWorkerEnv()?.DB ?? memoryD1;

  const data = (await request.json().catch(() => null)) as {
    key: string;
    op: string;
    code?: string;
    technique?: string;
    aimX?: number;
    pos?: Point;
    vel?: Point;
    dir?: Point;
    serial?: number;
    theme?: string;
    format?: string;
    text?: string;
    active?: boolean;
    to?: number;
    kind?: string;
    data?: string;
  } | null;

  if (!data || !/^[a-f0-9-]{36}$/.test(data.key)) {
    return reply({ error: "Phiên chơi không hợp lệ." }, 400);
  }

  const { key, op } = data;
  const now = Date.now();

  if (op === "create") {
    await db.prepare("DELETE FROM rally_rooms WHERE expires < ?").bind(now).run();
    const theme: CourtTheme = parseTheme(data.theme);
    const format: MatchFormat = parseFormat(data.format);
    const r: Room = {
      players: [{ key, last: now }, null, null, null],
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
      const res = await db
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
    const row = await db
      .prepare("SELECT data, revision FROM rally_rooms WHERE code=? AND expires>?")
      .bind(code, now)
      .first<Row>();
    if (!row) return reply({ error: "Không tìm thấy phòng hoặc phòng đã hết hạn." }, 404);

    const r: Room = JSON.parse(row.data);
    const roomFormat: MatchFormat = r.format ?? r.match?.format ?? "2v2";
    r.format = roomFormat;
    if (!r.voice) r.voice = [false, false, false, false];
    if (!r.signals) r.signals = [];

    let seat = r.players.findIndex((p) => p?.key === key);
    let changed = false;

    if (r.match && r.match.version !== 3) {
      r.match = upgrade(r.match, now);
      changed = true;
    }

    // Prune expired WebRTC signals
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
          changed = true;
        }
      });
      seat = r.players.findIndex((p) => p?.key === key);
    }

    if (op === "join" && seat < 0) {
      if (r.match && r.match.phase !== "over") {
        return reply({ error: "Phòng này đang thi đấu." }, 409);
      }
      const order = roomFormat === "1v1" ? [0, 2] : [0, 2, 1, 3];
      seat = order.find((i) => !r.players[i]) ?? -1;
      if (seat < 0) {
        return reply(
          { error: roomFormat === "1v1" ? "Phòng 1v1 đã đủ 2 người." : "Phòng đã đủ 4 người." },
          409,
        );
      }
      r.players[seat] = { key, last: now };
      changed = true;
    }

    if (seat < 0) return reply({ error: "Bạn đã rời phòng. Hãy vào lại bằng mã." }, 403);

    if (now - r.players[seat]!.last > 7000) {
      r.players[seat]!.last = now;
      changed = true;
    }
    if (!r.players[r.host] || now - r.players[r.host]!.last > 30000) {
      r.host = seat;
      changed = true;
    }

    if (
      r.match &&
      r.match.phase === "flight" &&
      validPoint(data.pos) &&
      (op === "get" || op === "hit" || op === "dash")
    ) {
      const clamped = clampHalfCourt(data.pos, seat);
      if (dist(clamped, r.match.players[seat].pos) > 0.014) {
        r.match.players[seat].pos = clamped;
        if (validPoint(data.vel)) {
          r.match.players[seat].vel = {
            x: Math.max(-2, Math.min(2, data.vel.x)),
            y: Math.max(-2, Math.min(2, data.vel.y)),
          };
        }
        changed = true;
      }
    }

    if (op === "leave") {
      r.players[seat] = null;
      r.voice[seat] = false;
      changed = true;
      if (r.host === seat) {
        r.host = r.players.findIndex((p) => !!p && now - p.last < 30000);
      }
    } else if (op === "theme") {
      if (seat !== r.host) return reply({ error: "Chủ phòng sẽ chọn sân." }, 403);
      const nextTheme: CourtTheme = parseTheme(data.theme);
      r.theme = nextTheme;
      if (r.match) r.match.theme = nextTheme;
      changed = true;
    } else if (op === "format") {
      if (seat !== r.host) return reply({ error: "Chủ phòng sẽ đổi thể thức." }, 403);
      if (r.match && r.match.phase !== "over") return reply({ error: "Đang trong trận đấu." }, 409);
      const nextFormat = parseFormat(data.format);
      if (nextFormat === "1v1" && (r.players[1] || r.players[3])) {
        return reply({ error: "Đã có hơn 2 người trong phòng." }, 409);
      }
      r.format = nextFormat;
      changed = true;
    } else if (op === "voice") {
      r.voice[seat] = !!data.active;
      changed = true;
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
        return reply({ error: "Tín hiệu thoại không hợp lệ." }, 400);
      }
      const nextId = (r.sigSeq ?? 0) + 1;
      r.sigSeq = nextId;
      r.signals.push({
        id: nextId,
        from: seat,
        to,
        kind: data.kind as VoiceSig["kind"],
        data: data.data,
        ts: now,
      });
      if (r.signals.length > 48) r.signals = r.signals.slice(-48);
      changed = true;
    } else if (op === "start") {
      if (seat !== r.host) return reply({ error: "Chủ phòng sẽ bắt đầu trận." }, 403);
      if (!r.match || r.match.phase === "over") {
        const reqSeats = roomFormat === "1v1" ? [0, 2] : [0, 1, 2, 3];
        if (reqSeats.some((idx) => !r.players[idx] || now - r.players[idx]!.last > 30000)) {
          return reply(
            { error: roomFormat === "1v1" ? "Cần đủ 2 người để bắt đầu." : "Cần đủ 4 người để bắt đầu." },
            409,
          );
        }
        const theme: CourtTheme = data.theme ? parseTheme(data.theme) : (r.theme ?? "garden");
        r.theme = theme;
        r.match = newMatch(now, theme, roomFormat);
        changed = true;
      }
    } else if (op === "dash" && r.match && r.match.phase === "flight") {
      const dir = validPoint(data.dir) ? data.dir : { x: 0, y: -1 };
      if (triggerDash(r.match, seat, dir, now)) changed = true;
    } else if (op === "callout" && r.match && typeof data.text === "string" && CALLOUTS.has(data.text)) {
      r.match.players[seat].callout = { text: data.text, until: now + 1600 };
      changed = true;
    } else if (op === "hit" && r.match && r.match.serial === data.serial) {
      const tech = data.technique;
      if (!["clear", "drop", "backhand", "smash"].includes(tech ?? "")) {
        return reply({ error: "Kỹ thuật đánh không hợp lệ." }, 400);
      }
      const aimX = Number.isFinite(data.aimX) ? Math.max(-1, Math.min(1, data.aimX!)) : 0;
      const error = hit(
        r.match,
        seat,
        {
          technique: tech as Technique,
          aimX,
          pos: validPoint(data.pos) ? data.pos : undefined,
        },
        now,
      );
      if (error) return reply({ ...view(code, r, seat, now), hint: error });
      changed = true;
    } else if (!["get", "join", "hit"].includes(op)) {
      return reply({ error: "Thao tác không hợp lệ." }, 400);
    }

    if (r.match) {
      const bots = r.players.map((p, idx) => {
        if (roomFormat === "1v1" && (idx === 1 || idx === 3)) return false;
        return !p || now - p.last > 24000;
      });
      if (step(r.match, now, bots, 160)) changed = true;
    }

    if (changed) {
      const res = await db
        .prepare("UPDATE rally_rooms SET data=?, revision=revision+1, expires=? WHERE code=? AND revision=?")
        .bind(JSON.stringify(r), now + ttl, code, row.revision)
        .run();
      if (!res.meta.changes) continue;
    }

    return reply(view(code, r, seat, now));
  }

  return reply({ error: "Phòng đang đồng bộ. Hãy thử lại." }, 503);
}
