"use client";
import { memo, useEffect, useRef } from "react";
import {
  movePlayerLocal,
  stepRemotePlayer,
  type CourtTheme,
  type Match,
  type MatchEvent,
  type MatchFormat,
  type Point,
  type Technique,
} from "./match";
import { render } from "./render";
import { GamepadReader } from "./gamepad";
import type { PlayerProfile } from "./profile";

type Props = {
  matchRef: React.RefObject<Match | null>;
  theme: CourtTheme;
  format: MatchFormat;
  seat: number;
  offset: number;
  active: boolean;
  graphics?: "smooth" | "sharp" | "ultra";
  profiles?: PlayerProfile[];
  joyDirRef: React.RefObject<Point>;
  speakingSeatsRef?: React.RefObject<boolean[]>;
  hudLiveRef?: React.RefObject<{ fps: number }>;
  onHit: (t: Technique, aimX: number) => void;
  onDash: (dir: Point) => void;
  onChangeShuttle?: () => void;
  onLocalMove?: (pos: Point, vel: Point) => void;
  onGamepadState: (connected: boolean, touchHidden: boolean) => void;
  onUnlock: () => void;
  onConfirm?: () => void;
  onPause?: () => void;
  onTickPractice?: (now: number, dtMs: number) => void;
  onMatchEvent?: (ev: MatchEvent) => void;
};

function Arena(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);

  useEffect(() => {
    live.current = props;
  });

  const keysHeld = useRef<Set<string>>(new Set());
  const padReader = useRef(new GamepadReader());
  const lastTouchAt = useRef(0);
  const lastEventId = useRef(0);

  useEffect(() => {
    const el = canvas.current!;
    const g =
      el.getContext("2d", { alpha: false, desynchronized: true } as CanvasRenderingContext2DSettings) ??
      el.getContext("2d", { alpha: false })!;
    let w = 1;
    let h = 1;
    let dpr = 1;
    let id = 0;

    const resize = () => {
      const r = el.getBoundingClientRect();
      w = Math.max(1, r.width);
      h = Math.max(1, r.height);
      const isMobile =
        window.innerWidth <= 950 || !!window.matchMedia?.("(pointer: coarse)").matches;
      const maxDpr = live.current.graphics === "sharp" || live.current.graphics === "ultra" ? 2.2 : isMobile ? 1.25 : 1.5;
      dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    let lastGfx = live.current.graphics;

    const getKeyboardMove = (): Point => {
      const k = keysHeld.current;
      let x = 0;
      let y = 0;
      if (k.has("a") || k.has("arrowleft")) x -= 1;
      if (k.has("d") || k.has("arrowright")) x += 1;
      if (k.has("w") || k.has("arrowup")) y -= 1;
      if (k.has("s") || k.has("arrowdown")) y += 1;
      const l = Math.hypot(x, y);
      return l > 1 ? { x: x / l, y: y / l } : { x, y };
    };

    let lastFrameMs = performance.now();
    let avgFrameMs = 16.6;
    let lowFx = false;
    let padReportAt = 0;
    let lastMoveSentAt = 0;
    let lastSentVel: Point = { x: 0, y: 0 };
    let idleSentCount = 2;
    const prevNetPos: Point[] = [
      { x: 0.3, y: 0.73 },
      { x: 0.72, y: 0.83 },
      { x: 0.28, y: 0.22 },
      { x: 0.71, y: 0.33 },
    ];
    const lastNetAt = [0, 0, 0, 0];
    const smoothPositions: Point[] = [
      { x: 0.3, y: 0.73 },
      { x: 0.72, y: 0.83 },
      { x: 0.28, y: 0.22 },
      { x: 0.71, y: 0.33 },
    ];
    let smoothInit = false;

    const draw = (ms: number) => {
      id = requestAnimationFrame(draw);
      const dtMs = Math.min(50, Math.max(4, ms - lastFrameMs));
      lastFrameMs = ms;
      if (document.hidden) return;
      avgFrameMs = avgFrameMs * 0.9 + dtMs * 0.1;
      if (!lowFx && avgFrameMs > 21) lowFx = true;
      else if (lowFx && avgFrameMs < 17.5) lowFx = false;

      const p = live.current;
      if (p.hudLiveRef?.current) {
        p.hudLiveRef.current.fps = Math.min(144, Math.max(10, Math.round(1000 / Math.max(4, avgFrameMs))));
      }
      if (p.graphics !== lastGfx) {
        lastGfx = p.graphics;
        resize();
      }
      const now = Date.now() + p.offset;
      const pad = padReader.current.poll(now);

      if (ms - padReportAt > 180) {
        padReportAt = ms;
        const hideTouch =
          pad.connected &&
          padReader.current.lastUsedAt > lastTouchAt.current &&
          now - lastTouchAt.current > 4000;
        p.onGamepadState(pad.connected, hideTouch);
      }

      if (pad.pausePressed) p.onPause?.();
      if (!p.active && pad.confirmPressed) p.onConfirm?.();

      const m = p.matchRef.current;
      if (p.active && m) {
        const kb = getKeyboardMove();
        const joy = p.joyDirRef.current;
        let mx = joy.x + kb.x + pad.move.x;
        let my = joy.y + kb.y + pad.move.y;
        const ml = Math.hypot(mx, my);
        if (ml > 1) {
          mx /= ml;
          my /= ml;
        }
        const moveVec = { x: mx, y: my };

        if (m.phase === "flight" || m.phase === "serve") {
          movePlayerLocal(m, p.seat, m.phase === "flight" ? moveVec : { x: 0, y: 0 }, dtMs, now, true);
          if (m.phase === "flight" && p.onLocalMove) {
            const me = m.players[p.seat];
            if (me) {
              const spd = Math.hypot(me.vel.x, me.vel.y);
              const prevSpd = Math.hypot(lastSentVel.x, lastSentVel.y);
              const sharpTurn =
                spd > 0.05 &&
                prevSpd > 0.05 &&
                (me.vel.x * lastSentVel.x + me.vel.y * lastSentVel.y) / (spd * prevSpd) < 0.7;
              const startOrStop = (spd > 0.03) !== (prevSpd > 0.03);
              const due = ms - lastMoveSentAt >= 33;
              if (sharpTurn || startOrStop || (due && (spd > 0.03 || idleSentCount < 2))) {
                lastMoveSentAt = ms;
                lastSentVel = { x: me.vel.x, y: me.vel.y };
                idleSentCount = spd > 0.03 ? 0 : idleSentCount + 1;
                p.onLocalMove(me.pos, me.vel);
              }
            }
          }
        }

        if (pad.dashPressed) {
          p.onUnlock();
          p.onDash(moveVec);
        }
        if (pad.techniquePressed) {
          p.onUnlock();
          p.onHit(pad.techniquePressed, mx);
          if (pad.techniquePressed === "smash" && m.players[p.seat]?.rageActive) {
            padReader.current.rumble(0.85, 0.45, 160);
          } else {
            padReader.current.rumble(0.2, 0.1, 45);
          }
        }
        if (m.phase === "over" && pad.confirmPressed) {
          p.onConfirm?.();
        }

        p.onTickPractice?.(now, dtMs);

        if (m.lastEvent && m.lastEvent.id !== lastEventId.current) {
          lastEventId.current = m.lastEvent.id;
          p.onMatchEvent?.(m.lastEvent);
          if (m.lastEvent.type === "rage" && pad.connected) {
            padReader.current.rumble(0.3, 0.35, 90);
          } else if (m.lastEvent.type === "stumble" && pad.connected) {
            padReader.current.rumble(0.7, 0.2, 180);
          }
        }

        // Continuous 60-120FPS dead-reckoning + crisp smoothing for all remote players
        const blend = 1 - Math.exp(-20 * (dtMs / 1000));
        const isOnlineMatch = !p.onTickPractice;
        for (let i = 0; i < 4; i++) {
          const ps = m.players[i];
          if (!ps) continue;
          if (!smoothInit || i === p.seat || m.phase !== "flight") {
            smoothPositions[i] = { x: ps.pos.x, y: ps.pos.y };
            prevNetPos[i] = { x: ps.pos.x, y: ps.pos.y };
            lastNetAt[i] = ms;
          } else {
            const netMoved =
              Math.abs(ps.pos.x - prevNetPos[i].x) > 1e-5 ||
              Math.abs(ps.pos.y - prevNetPos[i].y) > 1e-5;
            if (netMoved) {
              lastNetAt[i] = ms;
            } else if (isOnlineMatch) {
              stepRemotePlayer(m, i, dtMs, now, ms - lastNetAt[i]);
            }
            prevNetPos[i] = { x: ps.pos.x, y: ps.pos.y };

            const tx = ps.pos.x + ps.vel.x * 0.012;
            const ty = ps.pos.y + ps.vel.y * 0.012;
            const cur = smoothPositions[i];
            if (Math.hypot(tx - cur.x, ty - cur.y) > 0.25) {
              smoothPositions[i] = { x: ps.pos.x, y: ps.pos.y };
            } else {
              cur.x += (tx - cur.x) * blend;
              cur.y += (ty - cur.y) * blend;
            }
          }
        }
        smoothInit = true;
      } else {
        lastEventId.current = 0;
        smoothInit = false;
      }

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      render(
        g,
        w,
        h,
        m,
        p.seat,
        now,
        ms / 1000,
        m?.theme ?? p.theme,
        m?.format ?? p.format,
        p.speakingSeatsRef?.current,
        dpr,
        m ? smoothPositions : undefined,
        p.profiles,
        lowFx || p.graphics === "smooth",
        p.graphics === "ultra",
      );
    };

    id = requestAnimationFrame(draw);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input,textarea,dialog")) return;
      const key = e.key.toLowerCase();
      keysHeld.current.add(key);

      const p = live.current;
      if (!p.active) return;

      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
        e.preventDefault();
      }
      if (e.repeat) return;

      const joy = p.joyDirRef.current;
      let aimX = joy.x;
      if (keysHeld.current.has("a") || keysHeld.current.has("arrowleft")) aimX = -1;
      else if (keysHeld.current.has("d") || keysHeld.current.has("arrowright")) aimX = 1;

      if (key === "j" || key === "1") {
        p.onUnlock();
        p.onHit("clear", aimX);
      } else if (key === "k" || key === "2") {
        p.onUnlock();
        p.onHit("drop", aimX);
      } else if (key === "l" || key === "3") {
        p.onUnlock();
        p.onHit("backhand", aimX);
      } else if (key === "u" || key === "i" || key === "4") {
        p.onUnlock();
        p.onHit("smash", aimX);
      } else if (key === "shift" || key === " ") {
        p.onUnlock();
        const kb = getKeyboardMove();
        p.onDash(kb);
      } else if (key === "r") {
        p.onChangeShuttle?.();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeld.current.delete(e.key.toLowerCase());
    };

    const markTouch = () => {
      lastTouchAt.current = Date.now();
    };

    const block = (e: Event) => e.preventDefault();
    const events = ["contextmenu", "selectstart", "dragstart", "gesturestart", "touchmove"];
    for (const ev of events) el.addEventListener(ev, block, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", markTouch, { passive: true });

    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
      for (const ev of events) el.removeEventListener(ev, block);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", markTouch);
    };
  }, []);

  return (
    <div className={"scene" + (props.active ? " active" : "")}>
      <canvas
        ref={canvas}
        width={420}
        height={640}
        aria-label="Sân cầu lông 2.5D. Dùng cần trái hoặc phím WASD để di chuyển, kết hợp các nút Phông, Bỏ nhỏ, Ve cầu và Đập / Nộ Smash."
      />
    </div>
  );
}

export default memo(Arena);
