import type { Point, Technique } from "./match";

export type GamepadSnapshot = {
  connected: boolean;
  name: string;
  move: Point;
  dashPressed: boolean;
  techniquePressed: Technique | null;
  confirmPressed: boolean;
  pausePressed: boolean;
};

const DEADZONE = 0.16;

function applyDeadzone(v: number): number {
  if (Math.abs(v) < DEADZONE) return 0;
  const sign = Math.sign(v);
  return sign * ((Math.abs(v) - DEADZONE) / (1 - DEADZONE));
}

export class GamepadReader {
  private prevButtons: boolean[] = [];
  private activeIndex = -1;
  lastUsedAt = 0;

  poll(now: number): GamepadSnapshot {
    const empty: GamepadSnapshot = {
      connected: false,
      name: "",
      move: { x: 0, y: 0 },
      dashPressed: false,
      techniquePressed: null,
      confirmPressed: false,
      pausePressed: false,
    };
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
      return empty;
    }
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    if (this.activeIndex >= 0 && pads[this.activeIndex]?.connected) {
      pad = pads[this.activeIndex];
    } else {
      for (let i = 0; i < pads.length; i++) {
        if (pads[i]?.connected) {
          pad = pads[i];
          this.activeIndex = i;
          break;
        }
      }
    }
    if (!pad) {
      this.activeIndex = -1;
      this.prevButtons = [];
      return empty;
    }

    // Left stick + D-pad (12=up, 13=down, 14=left, 15=right)
    let mx = applyDeadzone(pad.axes[0] ?? 0);
    let my = applyDeadzone(pad.axes[1] ?? 0);
    const btn = (idx: number) => !!pad!.buttons[idx]?.pressed;
    if (btn(14)) mx -= 1;
    if (btn(15)) mx += 1;
    if (btn(12)) my -= 1;
    if (btn(13)) my += 1;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    const edge = (idx: number) => {
      const cur = btn(idx);
      const prev = !!this.prevButtons[idx];
      return cur && !prev;
    };

    const dashPressed = edge(4) || edge(6); // LB / LT
    const smashEdge = edge(3) || edge(7); // Y / RT
    const bhEdge = edge(1) || edge(5); // B / RB
    const dropEdge = edge(2); // X
    const clearEdge = edge(0); // A
    const pausePressed = edge(9); // Start / Options

    let techniquePressed: Technique | null = null;
    if (smashEdge) techniquePressed = "smash";
    else if (bhEdge) techniquePressed = "backhand";
    else if (dropEdge) techniquePressed = "drop";
    else if (clearEdge) techniquePressed = "clear";

    const anyActivity =
      len > 0.1 ||
      dashPressed ||
      techniquePressed !== null ||
      pausePressed ||
      pad.buttons.some((b) => b.pressed);
    if (anyActivity) this.lastUsedAt = now;

    this.prevButtons = pad.buttons.map((b) => b.pressed);

    return {
      connected: true,
      name: pad.id,
      move: { x: mx, y: my },
      dashPressed,
      techniquePressed,
      confirmPressed: clearEdge,
      pausePressed,
    };
  }

  rumble(strong: number, weak: number, durationMs: number) {
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return;
    const pad = this.activeIndex >= 0 ? navigator.getGamepads()[this.activeIndex] : null;
    const act = pad?.vibrationActuator as
      | { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> }
      | undefined;
    if (act?.playEffect) {
      void act
        .playEffect("dual-rumble", {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: weak,
          strongMagnitude: strong,
        })
        .catch(() => {});
    }
  }
}
