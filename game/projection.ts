import { clamp, type Point } from "./match";

export type Camera25D = {
  w: number;
  h: number;
  cx: number;
  topY: number;
  courtH: number;
  baseW: number;
  zScale: number;
  shakeX: number;
  shakeY: number;
  parallaxX: number;
  horizonY: number;
  camX: number;
  camY: number;
  camZ: number;
  cosPitch: number;
  sinPitch: number;
  focal: number;
  centerY: number;
  landscapeShort: boolean;
};

// Real court meters: width 6.1m (x in [0,1]), length 13.4m (y in [0,1]), height Z in meters (1.55m net = 0.092 norm)
const COURT_W_M = 6.1;
const COURT_L_M = 13.4;
const Z_TO_M = 1.55 / 0.092;

export function createCamera(
  w: number,
  h: number,
  shakeX = 0,
  shakeY = 0,
): Camera25D {
  const landscapeShort = h < 540 && w > h * 1.15;
  const pitchDeg = landscapeShort ? 30 : 22.5;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  // Lock static world camera center so cached Offscreen background stays pixel-aligned at 60FPS
  const camX = 0;
  const parallaxX = 0;
  const camY = landscapeShort ? -3.95 : -5.85;
  const camZ = landscapeShort ? 6.25 : 4.68;
  const focal = landscapeShort
    ? Math.max(220, Math.min((w - 276) * 0.94, h * 1.04))
    : Math.min(w * 1.14, h * 0.72);
  const centerY = (landscapeShort ? h * 0.405 : h * 0.49) + shakeY;
  const horizonY = centerY - (sinPitch / cosPitch) * focal;
  const baseW = Math.min(w * 0.96, h * 0.68);
  const courtH = h * 0.44;
  return {
    w,
    h,
    cx: w * 0.5 + shakeX,
    topY: centerY - courtH * 0.44,
    courtH,
    baseW,
    zScale: focal * 0.08,
    shakeX,
    shakeY,
    parallaxX,
    horizonY,
    camX,
    camY,
    camZ,
    cosPitch,
    sinPitch,
    focal,
    centerY,
    landscapeShort,
  };
}

export function depthScale(y: number, camDist = 1.75): number {
  const py = clamp(y, -0.45, 1.45);
  return (camDist - 1) / (camDist - py);
}

export function project(
  p: Point & { z?: number },
  cam: Camera25D,
): { x: number; y: number; scale: number } {
  const xm = (p.x - 0.5) * COURT_W_M;
  const ym = (1 - p.y) * COURT_L_M;
  const rawZ = p.z ?? 0;
  // Compress extreme lob altitude slightly in compact landscape so shuttlecock apex never clips above HUD
  const effZ =
    cam.landscapeShort && rawZ > 0.12 ? 0.12 + (rawZ - 0.12) * 0.48 : rawZ;
  const zm = effZ * Z_TO_M;

  const dx = xm - cam.camX;
  const dy = ym - cam.camY;
  const dz = zm - cam.camZ;

  const camDepth = Math.max(1.2, dy * cam.cosPitch - dz * cam.sinPitch);
  const camUp = dy * cam.sinPitch + dz * cam.cosPitch;

  return {
    x: cam.cx + (dx / camDepth) * cam.focal,
    y: cam.centerY - (camUp / camDepth) * cam.focal,
    scale: cam.focal / camDepth / 44,
  };
}

export function courtQuad(
  left: number,
  top: number,
  right: number,
  bottom: number,
  cam: Camera25D,
  z = 0,
) {
  return [
    project({ x: left, y: top, z }, cam),
    project({ x: right, y: top, z }, cam),
    project({ x: right, y: bottom, z }, cam),
    project({ x: left, y: bottom, z }, cam),
  ];
}
