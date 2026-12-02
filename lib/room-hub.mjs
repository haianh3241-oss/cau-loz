/**
 * Shared in-process hub between Next.js /api/room and the Render WebSocket server.
 */

const g = globalThis;

if (!g.__cauLozHub) {
  g.__cauLozHub = {
    rooms: new Map(),
    subs: new Map(),
    dispatcher: null,
    tickActive: null,
    broadcastRoom: null,
  };
}

export const hub = g.__cauLozHub;

export function getRoomSubs(code) {
  let set = hub.subs.get(code);
  if (!set) {
    set = new Set();
    hub.subs.set(code, set);
  }
  return set;
}

export function addSub(code, client) {
  getRoomSubs(code).add(client);
}

export function removeSub(code, client) {
  const set = hub.subs.get(code);
  if (!set) return;
  set.delete(client);
  if (set.size === 0) hub.subs.delete(code);
}
