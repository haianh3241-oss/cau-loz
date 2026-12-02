import { hub } from "./room-hub.mjs";

export type RamRoomEntry = {
  code: string;
  revision: number;
  data: string;
  roomObj?: unknown;
  expires: number;
};

const rooms: Map<string, RamRoomEntry> = hub.rooms;

export function pruneRamRooms(now: number) {
  for (const [code, row] of rooms.entries()) {
    if (row.expires < now) {
      rooms.delete(code);
    }
  }
}

export function insertRamRoom(code: string, roomObj: unknown, expires: number, now: number): boolean {
  const existing = rooms.get(code);
  if (existing && existing.expires >= now) return false;
  rooms.set(code, {
    code,
    revision: 0,
    data: "",
    roomObj,
    expires,
  });
  return true;
}

export function getRamRoom(code: string, now: number): RamRoomEntry | null {
  const cur = rooms.get(code);
  if (!cur || cur.expires <= now) return null;
  if (!cur.roomObj && cur.data) {
    cur.roomObj = JSON.parse(cur.data);
  }
  return cur;
}

export function touchRamRoom(entry: RamRoomEntry, expires: number) {
  entry.revision += 1;
  entry.expires = expires;
  entry.data = "";
}

/**
 * In-memory D1-compatible fallback kept for SQL callers when Cloudflare env.DB is absent.
 */
export const memoryD1 = {
  prepare(sql: string) {
    return {
      bind(...args: unknown[]) {
        return {
          async run(): Promise<{ meta: { changes: number } }> {
            if (sql.startsWith("DELETE FROM rally_rooms WHERE expires < ?")) {
              const now = Number(args[0]);
              let changes = 0;
              for (const [code, row] of rooms.entries()) {
                if (row.expires < now) {
                  rooms.delete(code);
                  changes++;
                }
              }
              return { meta: { changes } };
            }

            if (sql.startsWith("INSERT OR IGNORE INTO rally_rooms")) {
              const code = String(args[0]);
              const data = String(args[1]);
              const expires = Number(args[2]);
              const existing = rooms.get(code);
              if (existing && existing.expires >= Date.now()) {
                return { meta: { changes: 0 } };
              }
              rooms.set(code, { code, revision: 0, data, expires });
              return { meta: { changes: 1 } };
            }

            if (sql.startsWith("UPDATE rally_rooms SET data=?")) {
              const data = String(args[0]);
              const expires = Number(args[1]);
              const code = String(args[2]);
              const revision = Number(args[3]);
              const cur = rooms.get(code);
              if (!cur || cur.revision !== revision) {
                return { meta: { changes: 0 } };
              }
              rooms.set(code, { code, data, revision: cur.revision + 1, expires });
              return { meta: { changes: 1 } };
            }

            return { meta: { changes: 0 } };
          },

          async first<T = Record<string, unknown>>(): Promise<T | null> {
            if (sql.startsWith("SELECT data, revision FROM rally_rooms WHERE code=? AND expires>?")) {
              const code = String(args[0]);
              const now = Number(args[1]);
              const cur = rooms.get(code);
              if (!cur || cur.expires <= now) return null;
              return { data: cur.data, revision: cur.revision } as T;
            }
            return null;
          },
        };
      },
    };
  },
};
