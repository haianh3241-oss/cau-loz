import { createServer } from "node:http";
import next from "next";
import { WebSocketServer } from "ws";
import { addSub, hub, removeSub } from "../lib/room-hub.mjs";

const port = Number(process.env.PORT || 10000);
const hostname = "0.0.0.0";

const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const server = createServer((req, res) => {
  void handle(req, res);
});

const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
const r3 = (n) => Math.round(n * 1000) / 1000;

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  socket.setNoDelay?.(true);
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws);
  });
});

wss.on("connection", (ws, req) => {
  req?.socket?.setNoDelay?.(true);
  ws._socket?.setNoDelay?.(true);
  let subCode = "";
  let subClient = null;

  const sendJson = (obj) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(obj));
  };

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.t === "ping") {
      sendJson({ t: "pong", ts: msg.ts, now: Date.now() });
      return;
    }

    if (msg.t === "auth") {
      const code = typeof msg.code === "string" ? msg.code.toUpperCase() : "";
      const key = typeof msg.key === "string" ? msg.key : "";
      if (!code || !key) return;
      if (subClient && subCode) removeSub(subCode, subClient);
      subCode = code;
      subClient = { ws, key, seat: -1 };
      addSub(code, subClient);

      if (hub.dispatcher) {
        const res = hub.dispatcher({ op: "get", code, key });
        if (res.status === 200) {
          subClient.seat = res.body.seat;
          sendJson({ t: "room", ...res.body });
          const subs = hub.subs.get(code);
          if (subs) {
            const readyPkt = JSON.stringify({ t: "peer_ready", seat: subClient.seat });
            for (const other of subs) {
              if (other !== subClient && other.ws.readyState === 1) {
                other.ws.send(readyPkt);
              }
            }
          }
        } else {
          sendJson({ t: "err", status: res.status, error: res.body?.error });
        }
      }
      return;
    }

    if (msg.t === "pos" && subClient && subCode) {
      const entry = hub.rooms.get(subCode);
      const r = entry?.roomObj;
      if (!r) return;
      const now = Date.now();
      const seat = r.players.findIndex((p) => p?.key === subClient.key);
      if (seat < 0) return;
      subClient.seat = seat;
      r.players[seat].last = now;
      const m = r.match;
      if (m && m.phase === "flight" && Number.isFinite(msg.x) && Number.isFinite(msg.y)) {
        const teamSide = seat < 2 ? 0 : 1;
        const lx = teamSide === 0 ? msg.x : 1 - msg.x;
        const ly = teamSide === 0 ? msg.y : 1 - msg.y;
        const cx = Math.max(-0.06, Math.min(1.06, lx));
        const cy = Math.max(0.525, Math.min(1.05, ly));
        m.players[seat].pos = {
          x: teamSide === 0 ? cx : 1 - cx,
          y: teamSide === 0 ? cy : 1 - cy,
        };
        if (Number.isFinite(msg.vx) && Number.isFinite(msg.vy)) {
          m.players[seat].vel = {
            x: Math.max(-2, Math.min(2, msg.vx)),
            y: Math.max(-2, Math.min(2, msg.vy)),
          };
        }
        const subs = hub.subs.get(subCode);
        if (subs) {
          const pkt = JSON.stringify({
            t: "pos",
            seat,
            x: r3(m.players[seat].pos.x),
            y: r3(m.players[seat].pos.y),
            vx: r3(m.players[seat].vel.x),
            vy: r3(m.players[seat].vel.y),
            now,
          });
          for (const other of subs) {
            if (other !== subClient && other.ws.readyState === 1) {
              other.ws.send(pkt);
            }
          }
        }
      }
      return;
    }

    if (msg.t === "op" && subClient && subCode && hub.dispatcher) {
      const res = hub.dispatcher({ ...msg.payload, op: msg.op, code: subCode, key: subClient.key });
      if (res.status === 200) {
        subClient.seat = res.body.seat;
        if (res.body.hint || msg.op === "get") {
          sendJson({ t: "room", ...res.body });
        }
      } else {
        sendJson({ t: "err", status: res.status, error: res.body?.error });
      }
    }
  });

  ws.on("close", () => {
    if (subClient && subCode) removeSub(subCode, subClient);
  });
});

setInterval(() => {
  if (hub.subs.size > 0 && hub.tickActive) {
    hub.tickActive(Date.now());
  }
}, 16);

server.listen(port, hostname, () => {
  console.log(`Cầu loz ready on http://${hostname}:${port}`);
});
