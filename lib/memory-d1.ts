type StoredRoom = {
  code: string;
  revision: number;
  data: string;
  expires: number;
};

type GlobalRoomCache = typeof globalThis & {
  __rallyRooms?: Map<string, StoredRoom>;
};

const rooms: Map<string, StoredRoom> =
  (globalThis as GlobalRoomCache).__rallyRooms ??
  ((globalThis as GlobalRoomCache).__rallyRooms = new Map<string, StoredRoom>());

/**
 * In-memory D1-compatible room store used when running outside Cloudflare Workers (e.g. Render Node.js).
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
