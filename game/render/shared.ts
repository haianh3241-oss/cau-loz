import {
  clamp,
  local,
  type PlayerState,
  type Point,
} from "../match";
import { project, type Camera25D } from "../projection";

export type G = CanvasRenderingContext2D;
export type GraphicsTier = "low" | "balanced" | "ultra";

export function poly(g: G, pts: { x: number; y: number }[]) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

export function line(g: G, pts: number[], color: string, width: number) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}

export function oval(g: G, x: number, y: number, rx: number, ry: number, c: string) {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  g.fill();
}

const PATH_CACHE = new Map<string, Path2D>();

export function getPath(path: string): Path2D {
  let p = PATH_CACHE.get(path);
  if (!p) {
    p = new Path2D(path);
    PATH_CACHE.set(path, p);
  }
  return p;
}

export function shape(g: G, path: string, c: string | CanvasGradient) {
  g.fillStyle = c;
  g.fill(getPath(path));
}

export function drawOutlinedShape(
  g: G,
  pathStr: string,
  fill: string | CanvasGradient,
  outlineColor: string,
  lineWidth: number,
) {
  const p = getPath(pathStr);
  g.fillStyle = fill;
  g.fill(p);
  if (lineWidth > 0) {
    g.strokeStyle = outlineColor;
    g.lineWidth = lineWidth;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.stroke(p);
  }
}

export function pLine(
  g: G,
  a: Point,
  b: Point,
  cam: Camera25D,
  color: string,
  width: number,
  z = 0,
) {
  const pa = project({ ...a, z }, cam);
  const pb = project({ ...b, z }, cam);
  g.strokeStyle = color;
  g.lineWidth = width * ((pa.scale + pb.scale) * 0.5);
  g.lineCap = "butt";
  g.beginPath();
  g.moveTo(pa.x, pa.y);
  g.lineTo(pb.x, pb.y);
  g.stroke();
}

const NAME_WIDTH_CACHE = new Map<string, number>();

export function getCachedTextWidth(g: G, text: string): number {
  const key = g.font + "|" + text;
  let w = NAME_WIDTH_CACHE.get(key);
  if (w === undefined) {
    w = g.measureText(text).width;
    if (NAME_WIDTH_CACHE.size > 120) NAME_WIDTH_CACHE.clear();
    NAME_WIDTH_CACHE.set(key, w);
  }
  return w;
}

let racketHeadPath: Path2D | null = null;
let racketStringsPath: Path2D | null = null;

export function getRacketPaths(): { head: Path2D; strings: Path2D } {
  if (!racketHeadPath || !racketStringsPath) {
    const head = new Path2D();
    head.ellipse(0, -25.5, 6.2, 9.2, 0, 0, Math.PI * 2);
    const strings = new Path2D();
    for (const x of [-4.0, -1.5, 1.5, 4.0]) {
      const dy = Math.sqrt(Math.max(0, 1 - (x / 6.2) ** 2)) * 8.9;
      strings.moveTo(x, -25.5 - dy);
      strings.lineTo(x, -25.5 + dy);
    }
    for (const y of [-31.5, -28.5, -25.5, -22.5, -19.5]) {
      const dx = Math.sqrt(Math.max(0, 1 - ((y + 25.5) / 9.2) ** 2)) * 6.0;
      strings.moveTo(-dx, y);
      strings.lineTo(dx, y);
    }
    racketHeadPath = head;
    racketStringsPath = strings;
  }
  return { head: racketHeadPath, strings: racketStringsPath };
}

export function drawRacket(
  g: G,
  x: number,
  y: number,
  angle: number,
  color: string,
  gripColor = "#efd1a1",
) {
  const { head, strings } = getRacketPaths();
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  // Thin carbon shaft + ergonomic T-joint
  line(g, [0, 1, 0, -16.8], "#1c2628", 2.2);
  line(g, [0, 1, 0, -16.8], "#587379", 1.2);
  line(g, [0, 1, 0, -6.2], gripColor, 3.6);
  // Metallic frame glint
  g.fillStyle = "#e6f5ea40";
  g.fill(head);
  g.strokeStyle = "#eef6f0b8";
  g.lineWidth = 0.55;
  g.stroke(strings);
  g.lineWidth = 2.0;
  g.strokeStyle = color;
  g.stroke(head);
  // Subtle T-joint accent
  oval(g, 0, -16.3, 1.5, 1.2, color);
  g.restore();
}

export function drawDroppedRacket(
  g: G,
  cam: Camera25D,
  pState: PlayerState,
  seat: number,
  now: number,
) {
  const dr = pState.droppedRacket;
  if (!dr) return;
  const raw = clamp((now - dr.start) / dr.duration, 0, 1);
  const inAir = raw < 1;
  const curWorld = {
    x: dr.from.x + (dr.pos.x - dr.from.x) * raw,
    y: dr.from.y + (dr.pos.y - dr.from.y) * raw,
  };
  const z = inAir ? Math.sin(Math.PI * raw) * dr.apexZ : 0;
  const loc = local(curWorld, seat);
  const sp = project({ x: loc.x, y: loc.y, z }, cam);
  const shadow = project({ x: loc.x, y: loc.y, z: 0 }, cam);

  oval(g, shadow.x, shadow.y, 8 * shadow.scale, 3.5 * shadow.scale, "#162d2655");

  if (!inAir) {
    const pulse = 1 + 0.15 * Math.sin(now * 0.01);
    g.save();
    g.strokeStyle = "#ffd66bcc";
    g.lineWidth = 1.7;
    g.setLineDash([4, 3]);
    g.beginPath();
    g.ellipse(shadow.x, shadow.y, 16 * shadow.scale * pulse, 8 * shadow.scale * pulse, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  g.save();
  g.translate(sp.x, sp.y - 2);
  g.scale(sp.scale * 0.95, sp.scale * 0.95);
  g.rotate(inAir ? raw * 14 : 1.18);
  drawRacket(g, 0, 10, 0, "#ffe082");
  g.restore();
}

export function solveTwoBoneIK(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  l1: number,
  l2: number,
  bendSign: number,
): { jx: number; jy: number; ex: number; ey: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  const maxR = Math.max(0.1, l1 + l2 - 0.15);
  const minR = Math.max(0.1, Math.abs(l1 - l2) + 0.15);
  const dRaw = Math.hypot(dx, dy);
  const d = clamp(dRaw, minR, maxR);
  const ux = dRaw > 0.001 ? dx / dRaw : 0;
  const uy = dRaw > 0.001 ? dy / dRaw : 1;
  const ex = sx + ux * d;
  const ey = sy + uy * d;
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA)) * (bendSign >= 0 ? 1 : -1);
  const px = -uy;
  const py = ux;
  return {
    jx: sx + (ux * cosA + px * sinA) * l1,
    jy: sy + (uy * cosA + py * sinA) * l1,
    ex,
    ey,
  };
}

export function drawLimbChain(
  g: G,
  pts: number[],
  thickness: number,
  outline: string,
  shade: string,
  fill: string,
  lowFx = false,
) {
  line(g, pts, outline, thickness + 2.6);
  if (!lowFx) {
    line(g, pts, shade, thickness);
    line(g, [pts[0] - 0.45, pts[1] - 0.35, pts[2] - 0.45, pts[3] - 0.35, pts[4] - 0.3, pts[5] - 0.3], fill, Math.max(1.5, thickness - 1.35));
  } else {
    line(g, pts, fill, thickness);
  }
}

export type AthleteAnimState = {
  stridePhase: number;
  smoothVx: number;
  smoothVy: number;
  smoothLean: number;
  pantBlend: number;
  squash: number;
  prevJump: boolean;
  prevDash: boolean;
};

export const ANIM_STATES: AthleteAnimState[] = Array.from({ length: 4 }, () => ({
  stridePhase: 0,
  smoothVx: 0,
  smoothVy: 0,
  smoothLean: 0,
  pantBlend: 0,
  squash: 0,
  prevJump: false,
  prevDash: false,
}));

export function netRippleAmp(rippleUntil: number, now: number, scale: number, speed = 0.048): number {
  if (now >= rippleUntil) return 0;
  const rem = clamp((rippleUntil - now) / 450, 0, 1);
  return Math.sin((450 - (rippleUntil - now)) * speed) * scale * (rem * rem);
}
