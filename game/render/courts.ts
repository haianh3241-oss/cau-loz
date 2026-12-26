import {
  NET_HEIGHT,
  SINGLES_X_MAX,
  SINGLES_X_MIN,
  clamp,
  flightPosition,
  local,
  longLine,
  serviceBox,
  shortLine,
  team,
  type CourtTheme,
  type Match,
  type MatchFormat,
} from "../match";
import { courtQuad, project, type Camera25D } from "../projection";
import { line, netRippleAmp, oval, pLine, poly, shape, type G } from "./shared";

function drawVietnamFlag(g: G, x: number, y: number, w: number, h: number, clock: number, phase: number) {
  g.save();
  line(g, [x, y + h * 1.4, x, y - 2], "#4c3b46", 1.5);
  const wave = Math.sin(clock * 4.2 + phase) * 1.6;
  g.fillStyle = "#da251d";
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + w * 0.5, y + wave, x + w, y + wave * 0.5);
  g.lineTo(x + w, y + h + wave * 0.5);
  g.quadraticCurveTo(x + w * 0.5, y + h + wave, x, y + h);
  g.closePath();
  g.fill();

  const cx = x + w * 0.5;
  const cy = y + h * 0.5 + wave * 0.45;
  const rOut = h * 0.31;
  const rIn = rOut * 0.38;
  g.fillStyle = "#ffde00";
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  g.restore();
}

const ROOFTOP_BUILDINGS: [number, number, number, string, boolean][] = [
  [-10, 62, 56, "#4d394c", true],
  [48, 76, 44, "#5c4252", false],
  [118, 66, 62, "#463447", true],
  [182, 54, 38, "#664855", false],
  [234, 72, 58, "#4c384b", true],
  [302, 68, 48, "#5d4252", false],
  [352, 82, 66, "#473548", true],
];

export function drawRooftopFlags(g: G, cam: Camera25D, clock: number) {
  const horizonY = Math.max(40, project({ x: 0.5, y: -0.35, z: 0 }, cam).y);
  const baseH = Math.max(48, horizonY);
  for (let idx = 0; idx < ROOFTOP_BUILDINGS.length; idx++) {
    const [bx, bw, bh, , hasFlag] = ROOFTOP_BUILDINGS[idx];
    if (hasFlag) {
      drawVietnamFlag(g, bx + bw * 0.36, baseH - bh - 14, 15, 10, clock, idx * 1.3);
    }
  }
}

export function drawDog(g: G, x: number, y: number, s: number, clock: number, walking: boolean, dir: 1 | -1) {
  g.save();
  g.translate(x, y);
  g.scale(s * dir, s);
  oval(g, 0, 1, 9, 3.2, "#24191e55");
  const wag = Math.sin(clock * (walking ? 14 : 11)) * 0.55;
  const step = walking ? Math.sin(clock * 14) * 3 : 0;
  g.save();
  g.translate(-7, -7);
  g.rotate(-0.6 + wag);
  line(g, [0, 0, -5, -5], "#d49456", 2.5);
  g.restore();
  line(g, [-5, -5, -5 - step, 0], "#c48448", 2.5);
  line(g, [4, -5, 4 + step, 0], "#d49456", 2.5);
  oval(g, -1, -7, 7, 4.5, "#e0a260");
  oval(g, 6, -11, 4.5, 4, "#e6ac6b");
  oval(g, 4, -12, 1.8, 2.8, "#b06c38");
  oval(g, 9.5, -10.5, 2.2, 1.6, "#f2caa0");
  oval(g, 11, -11, 1, 0.9, "#2d2022");
  oval(g, 7.5, -12, 0.9, 1, "#2d2022");
  g.restore();
}

export function drawCat(
  g: G,
  x: number,
  y: number,
  s: number,
  clock: number,
  mode: "sleep" | "walk" | "sit",
  dir: 1 | -1,
  fur = "#f4be7e",
) {
  g.save();
  g.translate(x, y);
  g.scale(s * dir, s);
  oval(g, 0, 1, 7, 2.5, "#24191e45");
  if (mode === "sleep") {
    oval(g, 0, -3.5, 6.5, 4, fur);
    oval(g, 4, -5.5, 3.3, 3, fur);
    shape(g, "M2-8l1.2-3 2 2.5Z", fur);
    shape(g, "M5-8l1.5-2.8 1.4 2.7Z", fur);
    if (Math.sin(clock * 1.1) > 0.88) oval(g, 6.2, -4.5, 1.3, 1.3, "#c45b68");
    line(g, [-5, -3, -8, -1, -4, 0.5], fur, 2);
  } else if (mode === "sit") {
    oval(g, 0, -5, 4.2, 5.2, fur);
    oval(g, 1, -10.5, 3.4, 3, fur);
    shape(g, "M-1.5-12.5l1-2.8 1.8 2.2Z", fur);
    shape(g, "M2-12.5l1.3-2.7 1.2 2.5Z", fur);
    line(g, [-3, -2, -7, -6], fur, 2);
  } else {
    const step = Math.sin(clock * 11) * 2.5;
    line(g, [-4, -4, -4 - step, 0], fur, 2);
    line(g, [3, -4, 3 + step, 0], fur, 2);
    oval(g, 0, -5.5, 5.5, 3.2, fur);
    oval(g, 5, -8.5, 3.2, 2.8, fur);
    shape(g, "M3-10.5l1-2.6 1.6 2.1Z", fur);
    shape(g, "M5.5-10.5l1.2-2.5 1.2 2.4Z", fur);
    line(g, [-5, -6, -9, -12 + Math.sin(clock * 4) * 2], fur, 2);
  }
  g.restore();
}

function drawChild(
  g: G,
  x: number,
  y: number,
  s: number,
  pose: "sit" | "prone" | "squat" | "stand" | "hugcat",
  shirt: string,
  hair: string,
  clock: number,
  laughing: boolean,
  idx: number,
) {
  g.save();
  const bounce = laughing ? Math.abs(Math.sin(clock * 16 + idx)) * 3.5 : 0;
  g.translate(x, y - bounce);
  g.scale(s, s);
  oval(g, 0, 1 + bounce, 7.5, 2.8, "#24191e48");

  if (pose === "prone") {
    const kick = Math.sin(clock * 4.5 + idx) * 2.5;
    line(g, [-6, -2, -13, -5 - kick], "#dca983", 3.2);
    line(g, [-6, 0, -12, -3 + kick], "#cfa078", 3.2);
    oval(g, -2, -4, 7.5, 4, shirt);
    oval(g, 6.5, -7, 4.8, 4.6, "#dca983");
    shape(g, "M2-8Q7-14 11-8Z", hair);
  } else if (pose === "sit" || pose === "hugcat") {
    const legSwing = Math.sin(clock * 3.2 + idx) * 2;
    line(g, [-3, -2, -4, 4 + legSwing], "#dca983", 3);
    line(g, [3, -2, 4, 4 - legSwing], "#dca983", 3);
    g.fillStyle = shirt;
    g.beginPath();
    g.roundRect(-5.5, -13, 11, 10, 3);
    g.fill();
    oval(g, 0, -18, 4.8, 4.6, "#dca983");
    shape(g, "M-5-18Q0-25 5-18Z", hair);
    if (pose === "hugcat") {
      oval(g, 0, -8.5, 4.2, 3, "#f4be7e");
      oval(g, 2.8, -10.5, 2.2, 2, "#f4be7e");
    }
  } else if (pose === "squat") {
    oval(g, 0, -4, 6, 4.5, "#3a4554");
    g.fillStyle = shirt;
    g.beginPath();
    g.roundRect(-5, -14, 10, 9, 3);
    g.fill();
    oval(g, 0, -18.5, 4.7, 4.5, "#dca983");
    shape(g, "M-5-18Q0-25 5-18Z", hair);
  } else {
    line(g, [-2.5, -6, -3, 0], "#dca983", 2.8);
    line(g, [2.5, -6, 3, 0], "#dca983", 2.8);
    g.fillStyle = shirt;
    g.beginPath();
    g.roundRect(-5, -16, 10, 10, 2.5);
    g.fill();
    const armY = laughing ? -22 : -15 + Math.sin(clock * 4 + idx) * 2;
    line(g, [5, -14, 9, armY], "#dca983", 2.5);
    oval(g, 0, -21, 4.7, 4.5, "#dca983");
    shape(g, "M-5-21Q0-28 5-21Z", hair);
  }

  if (laughing) {
    oval(g, 0, pose === "prone" ? -5.5 : -16.5, 1.5, 1.3, "#7a2c38");
  }
  g.restore();
}

function drawBench(g: G, x: number, y: number, s: number, side: -1 | 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = "#162d2650";
  g.beginPath();
  g.roundRect(-8, -22, 22, 46, 4);
  g.fill();
  g.strokeStyle = "#445b4e";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-7, -15);
  g.lineTo(8, -15);
  g.moveTo(-7, 15);
  g.lineTo(8, 15);
  g.stroke();
  const colors = ["#dcac71", "#efc38b", "#e9b675", "#ba8e62"];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = colors[i];
    g.strokeStyle = "#9f7551";
    g.lineWidth = 0.7;
    g.beginPath();
    g.roundRect(-8 + i * 4.5, -22, 4, 44, 1.2);
    g.fill();
    g.stroke();
  }
  g.save();
  g.translate(side * 1, 7);
  g.rotate(side * -0.32);
  g.fillStyle = "#3a6369";
  g.beginPath();
  g.roundRect(-6, -4, 12, 8, 3);
  g.fill();
  g.strokeStyle = "#d7b986";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-4, 1);
  g.lineTo(4, 1);
  g.stroke();
  g.restore();
  g.restore();
}

function drawUmbrella(g: G, x: number, y: number, s: number) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  oval(g, 5, 11, 22, 14, "#1f3e3266");
  line(g, [0, 0, 0, 11], "#947a56", 2.2);
  for (let i = 0; i < 8; i++) {
    const a0 = (i * Math.PI) / 4;
    const a1 = ((i + 1) * Math.PI) / 4;
    g.fillStyle = i % 2 === 0 ? "#d28367" : "#f4d5a0";
    g.beginPath();
    g.moveTo(0, -2);
    g.lineTo(Math.cos(a0) * 21, Math.sin(a0) * 15 - 2);
    g.lineTo(Math.cos(a1) * 21, Math.sin(a1) * 15 - 2);
    g.closePath();
    g.fill();
  }
  oval(g, 0, -2, 2.2, 1.8, "#fce4b6");
  g.restore();
}

function drawUmpireChair(g: G, x: number, y: number, s: number) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  oval(g, 3, 2, 13, 5, "#10211c66");
  line(g, [-6, 0, -4, -24], "#899b8c", 2.1);
  line(g, [6, 0, 4, -24], "#899b8c", 2.1);
  line(g, [-5, -11, 5, -11], "#758778", 1.5);
  g.fillStyle = "#2b4238";
  g.beginPath();
  g.roundRect(-8, -27, 16, 5.5, 2);
  g.fill();
  // Umpire torso & head sitting cleanly
  g.fillStyle = "#1c2429";
  g.beginPath();
  g.roundRect(-4.5, -36, 9, 9.5, 2);
  g.fill();
  oval(g, 0, -39.5, 3.3, 3.5, "#dfaa7f");
  shape(g, "M-3.2-40Q0-44 3.2-40Z", "#262026");
  g.restore();
}

const ROOFTOP_MOTORBIKES = [
  [-0.68, 0.14, 1, "#d95b5b"],
  [-1.08, 0.18, -1, "#5ca4a9"],
  [-0.72, 0.11, 1, "#e6b85c"],
] as const;

const ROOFTOP_KIDS: {
  x: number;
  y: number;
  z: number;
  pose: "sit" | "prone" | "squat" | "stand" | "hugcat";
  shirt: string;
  hair: string;
}[] = [
  { x: 1.26, y: 0.04, z: 0.12, pose: "sit", shirt: "#f4b962", hair: "#2b2228" },
  { x: 1.22, y: 0.25, z: 0, pose: "hugcat", shirt: "#93d474", hair: "#362b2c" },
  { x: 1.21, y: 0.62, z: 0, pose: "prone", shirt: "#8ecae6", hair: "#2b242a" },
  { x: -0.19, y: 0.14, z: 0, pose: "stand", shirt: "#f1959b", hair: "#3d2d29" },
  { x: -0.19, y: 0.68, z: 0, pose: "sit", shirt: "#ffd166", hair: "#262026" },
  { x: 1.22, y: 0.86, z: 0, pose: "squat", shirt: "#e98a7a", hair: "#332828" },
  { x: 0.24, y: -0.14, z: 0, pose: "stand", shirt: "#b8e986", hair: "#2a2125" },
];

export function drawLayer0Static(g: G, cam: Camera25D, theme: CourtTheme) {
  const { w, h } = cam;
  const horizonY = Math.max(40, project({ x: 0.5, y: -0.35, z: 0 }, cam).y);

  if (theme === "rooftop") {
    const sky = g.createLinearGradient(0, 0, 0, Math.max(horizonY + 20, h * 0.45));
    sky.addColorStop(0, "#342647");
    sky.addColorStop(0.38, "#8f4558");
    sky.addColorStop(0.76, "#e88454");
    sky.addColorStop(1, "#ffd67f");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    const sunX = w * 0.72;
    const sunY = Math.max(36, horizonY - 42);
    const sunGlow = g.createRadialGradient(sunX, sunY, 6, sunX, sunY, 76);
    sunGlow.addColorStop(0, "#fff4b8");
    sunGlow.addColorStop(0.3, "#ffbd5988");
    sunGlow.addColorStop(1, "#ff8b4d00");
    g.fillStyle = sunGlow;
    g.fillRect(sunX - 78, sunY - 78, 156, 156);
    oval(g, sunX, sunY, 17, 17, "#ffe9a6");

    const baseH = Math.max(48, horizonY);
    for (let idx = 0; idx < ROOFTOP_BUILDINGS.length; idx++) {
      const [bx, bw, bh, col] = ROOFTOP_BUILDINGS[idx];
      const by = baseH - bh;
      g.fillStyle = col;
      g.fillRect(bx, by, bw, bh + 18);
      if (idx % 2 === 0) {
        g.fillStyle = "#9b8c98";
        g.fillRect(bx + bw * 0.65, by - 9, 10, 9);
        line(g, [bx + bw * 0.25, by, bx + bw * 0.25, by - 11], "#39293b", 1.2);
        line(g, [bx + bw * 0.25 - 4, by - 9, bx + bw * 0.25 + 4, by - 9], "#39293b", 1.1);
      }
      for (let wy = by + 8; wy < baseH - 6; wy += 12) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 13) {
          const lit = (wx * 7 + wy * 3 + idx) % 5 !== 0;
          g.fillStyle = lit ? "#ffd68499" : "#2e2030aa";
          g.fillRect(wx, wy, 6, 7);
        }
      }
    }

    const roofBase = g.createLinearGradient(0, baseH, 0, h);
    roofBase.addColorStop(0, "#4c4249");
    roofBase.addColorStop(1, "#2f272e");
    g.fillStyle = roofBase;
    g.fillRect(0, baseH, w, h - baseH);
    return;
  }

  if (theme === "garden") {
    const grass = g.createLinearGradient(0, horizonY, w * 0.9, h);
    grass.addColorStop(0, "#245d48");
    grass.addColorStop(0.45, "#3d765a");
    grass.addColorStop(1, "#1c4738");
    g.fillStyle = grass;
    g.fillRect(0, 0, w, h);

    if (horizonY > 18) {
      const sky = g.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#689e8c");
      sky.addColorStop(0.55, "#9ec4a3");
      sky.addColorStop(1, "#d0e4be");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, horizonY);

      g.fillStyle = "#4f8463";
      g.beginPath();
      g.moveTo(-20, horizonY);
      g.quadraticCurveTo(w * 0.25, horizonY - 26, w * 0.55, horizonY - 12);
      g.quadraticCurveTo(w * 0.82, horizonY - 30, w + 20, horizonY - 6);
      g.lineTo(w + 20, horizonY + 10);
      g.lineTo(-20, horizonY + 10);
      g.closePath();
      g.fill();

      for (const [fx, rad] of [
        [0.12, 28],
        [0.29, 34],
        [0.52, 26],
        [0.74, 35],
        [0.91, 29],
      ]) {
        const tx = fx * w;
        g.fillStyle = "#6e5543";
        g.fillRect(tx - 3.5, horizonY - rad * 1.1, 7, rad * 1.15);
        oval(g, tx, horizonY - rad * 1.25, rad, rad * 0.85, "#437a5b");
        oval(g, tx - rad * 0.28, horizonY - rad * 1.4, rad * 0.68, rad * 0.58, "#639a6c");
        oval(g, tx + rad * 0.18, horizonY - rad * 1.55, rad * 0.45, rad * 0.36, "#88b67966");
      }
      g.fillStyle = "#2d5c46";
      g.fillRect(-20, horizonY - 8, w + 40, 12);
      g.fillStyle = "#c9a679";
      g.fillRect(-20, horizonY + 2, w + 40, 3);
    }

    const drawPath = (pts: [number, number, number, number, number, number]) => {
      for (const [sw, col] of [
        [24, "#3c654f"],
        [20, "#b6ab8c"],
        [16, "#c3b69b"],
      ] as const) {
        g.strokeStyle = col;
        g.lineWidth = sw;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(pts[0], pts[1]);
        g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
        g.stroke();
      }
    };
    drawPath([-20, horizonY + h * 0.04, w * 0.12, h * 0.45, w * 0.14, h * 1.05]);
    drawPath([w * 0.96, horizonY, w * 0.85, h * 0.48, w * 1.06, h * 0.88]);
    return;
  }

  // BWF Broadcast Arena — deep dark stadium bowl with glowing crowd bokeh & volumetric light cones
  const hall = g.createLinearGradient(0, 0, 0, h);
  hall.addColorStop(0, "#090f0e");
  hall.addColorStop(0.32, "#121f1c");
  hall.addColorStop(1, "#0b1311");
  g.fillStyle = hall;
  g.fillRect(0, 0, w, h);

  if (horizonY > 18) {
    // Tiered dark stadium seating bokeh (emphasizes brightly lit court!)
    g.fillStyle = "#0e1916";
    g.fillRect(0, 0, w, horizonY);
    for (let row = 0; row < 3; row++) {
      const ry = Math.max(10, horizonY - 46 + row * 12);
      g.fillStyle = row % 2 === 0 ? "#13211d" : "#182823";
      g.fillRect(0, ry, w, 10);
      for (let sx = 12 + row * 9; sx < w; sx += 24) {
        const hueCol =
          (sx + row * 13) % 7 === 0
            ? "#5e8f7755"
            : (sx + row * 13) % 5 === 0
              ? "#9c5e6c44"
              : "#384b4455";
        oval(g, sx, ry + 5, 4.2, 4.2, hueCol);
      }
    }

    // Overhead steel stadium truss & volumetric light beams
    g.strokeStyle = "#24352e";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 22);
    g.lineTo(w, 22);
    g.moveTo(w * 0.14, 0);
    g.lineTo(w * 0.24, 22);
    g.moveTo(w * 0.86, 0);
    g.lineTo(w * 0.76, 22);
    g.stroke();

    for (const lx of [w * 0.22, w * 0.5, w * 0.78]) {
      const cone = g.createLinearGradient(lx, 20, lx, h * 0.75);
      cone.addColorStop(0, "#fff8d424");
      cone.addColorStop(0.5, "#9cf0dc0c");
      cone.addColorStop(1, "#00000000");
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(lx - 14, 22);
      g.lineTo(lx + 14, 22);
      g.lineTo(lx + 115, h * 0.82);
      g.lineTo(lx - 115, h * 0.82);
      g.closePath();
      g.fill();

      g.fillStyle = "#39483d";
      g.beginPath();
      g.arc(lx, 22, 9, Math.PI, 0);
      g.fill();
      oval(g, lx, 23, 6, 2, "#fff5cc");
    }
  }

  // Intense center overhead broadcast spotlight pool
  const spot = g.createRadialGradient(
    cam.cx,
    cam.topY + cam.courtH * 0.45,
    12,
    cam.cx,
    cam.topY + cam.courtH * 0.45,
    Math.max(w, h) * 0.56,
  );
  spot.addColorStop(0, "#c8ffea1c");
  spot.addColorStop(0.55, "#2b736514");
  spot.addColorStop(1, "#00000000");
  g.fillStyle = spot;
  g.fillRect(0, 0, w, h);
}

function drawRooftopSurroundStatic(g: G, cam: Camera25D) {
  poly(g, courtQuad(-3.2, -0.25, -0.22, 1.44, cam, -0.24));
  g.fillStyle = "#292c37";
  g.fill();
  poly(g, courtQuad(-3.2, -0.25, -1.35, 1.44, cam, -0.24));
  g.fillStyle = "#423b45";
  g.fill();
  for (const ry of [0.1, 0.45, 0.85]) {
    poly(g, courtQuad(-1.65, ry, -1.35, ry + 0.22, cam, -0.18));
    g.fillStyle = ry === 0.45 ? "#4a6375" : "#6a4d52";
    g.fill();
  }
  poly(g, courtQuad(-0.46, -0.2, -0.22, 1.44, cam, -0.24));
  g.fillStyle = "#4b464f";
  g.fill();
  pLine(g, { x: -0.46, y: -0.2 }, { x: -0.46, y: 1.42 }, cam, "#8e847b", 1.2, -0.24);
  pLine(g, { x: -0.88, y: -0.15 }, { x: -0.88, y: 1.4 }, cam, "#e8d6a870", 1.5, -0.24);

  for (const sy of [0.08, 0.48, 0.88, 1.2]) {
    const lp = project({ x: -0.37, y: sy, z: -0.24 }, cam);
    oval(g, lp.x, lp.y, 20 * lp.scale, 11 * lp.scale, "#ffd17a38");
    oval(g, lp.x, lp.y, 3.5 * lp.scale, 2.2 * lp.scale, "#ffe8a6");
    const tp = project({ x: -0.43, y: sy + 0.18, z: -0.2 }, cam);
    oval(g, tp.x, tp.y, 13 * tp.scale, 9 * tp.scale, "#3b6b4d");
  }

  poly(g, [
    project({ x: -0.24, y: -0.1, z: 0.025 }, cam),
    project({ x: -0.24, y: 1.44, z: 0.025 }, cam),
    project({ x: -0.24, y: 1.44, z: -0.24 }, cam),
    project({ x: -0.24, y: -0.1, z: -0.24 }, cam),
  ]);
  g.fillStyle = "#5c4246";
  g.fill();
  poly(g, courtQuad(-0.24, -0.1, -0.2, 1.44, cam, 0.025));
  g.fillStyle = "#a36c5b";
  g.fill();

  const terrace = courtQuad(-0.22, -0.1, 2.8, 1.44, cam);
  poly(g, terrace);
  const topMid = project({ x: 0.5, y: -0.1 }, cam);
  const botMid = project({ x: 0.5, y: 1.44 }, cam);
  const conc = g.createLinearGradient(topMid.x, topMid.y, botMid.x, botMid.y);
  conc.addColorStop(0, "#7c6b6c");
  conc.addColorStop(0.5, "#6b5c5f");
  conc.addColorStop(1, "#5a4a4e");
  g.fillStyle = conc;
  g.fill();

  for (let gx = 1.2; gx <= 2.1; gx += 0.22) {
    pLine(g, { x: gx, y: -0.06 }, { x: gx, y: 1.44 }, cam, "#47373a55", 1);
  }
  for (let gy = 1.12; gy <= 1.42; gy += 0.14) {
    pLine(g, { x: -0.2, y: gy }, { x: 2.15, y: gy }, cam, "#47373a55", 1);
  }

  for (const [bx, by] of [
    [1.26, 0.16],
    [1.33, 0.28],
    [1.27, 0.42],
    [1.34, 0.72],
    [1.56, 0.22],
  ]) {
    const bp = project({ x: bx, y: by, z: 0 }, cam);
    g.save();
    g.translate(bp.x, bp.y);
    g.scale(bp.scale, bp.scale);
    g.fillStyle = "#e6e1d8";
    g.beginPath();
    g.roundRect(-12, -7, 24, 12, 2);
    g.fill();
    for (let vx = -8; vx <= 8; vx += 4) oval(g, vx, -7, 3.6, 3.2, vx % 8 === 0 ? "#4a8b4f" : "#6fb35b");
    g.restore();
  }

  const tankP = project({ x: 1.4, y: 0.02, z: 0.12 }, cam);
  g.save();
  g.translate(tankP.x, tankP.y);
  g.scale(tankP.scale, tankP.scale);
  g.fillStyle = "#cfd8dc";
  g.beginPath();
  g.roundRect(-12, -19, 24, 19, 5);
  g.fill();
  g.fillStyle = "#eceff1";
  g.fillRect(-8, -17, 5, 15);
  g.restore();

  const teaP = project({ x: 1.16, y: 1.14, z: 0 }, cam);
  g.save();
  g.translate(teaP.x, teaP.y);
  g.scale(teaP.scale, teaP.scale);
  oval(g, 0, 2, 9, 4, "#24191e48");
  g.fillStyle = "#2c73b8";
  g.beginPath();
  g.roundRect(-7, -8, 14, 10, 2);
  g.fill();
  g.fillStyle = "#f2b84b";
  g.beginPath();
  g.roundRect(-3.5, -16, 7, 8, 2);
  g.fill();
  g.restore();
}

export function drawRooftopDynamic(g: G, cam: Camera25D, clock: number, laughing: boolean) {
  for (const [laneX, speed, dir, col] of ROOFTOP_MOTORBIKES) {
    const rawY = ((clock * speed + laneX * -3) % 1.45) - 0.15;
    const my = dir === 1 ? rawY : 1.25 - rawY;
    const mp = project({ x: laneX, y: my, z: -0.24 }, cam);
    g.save();
    g.translate(mp.x, mp.y);
    g.scale(mp.scale, mp.scale);
    oval(g, 0, dir * 10, 9, 14, "#ffda8033");
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(-3.5, -7, 7, 14, 2.5);
    g.fill();
    oval(g, 0, -2, 3, 3, "#2a2328");
    oval(g, 0, dir * 7, 2.2, 1.8, dir === 1 ? "#fff2b3" : "#ff5a5f");
    g.restore();
  }
  for (let c = 0; c < 3; c++) {
    const roamX = 1.32 + Math.sin(clock * 0.45 + c * 2.1) * 0.14;
    const roamY = 0.08 + c * 0.26 + Math.cos(clock * 0.35 + c) * 0.05;
    const cp = project({ x: roamX, y: roamY, z: 0 }, cam);
    const dir = Math.cos(clock * 0.45 + c * 2.1) >= 0 ? 1 : -1;
    drawCat(g, cp.x, cp.y, cp.scale * 0.85, clock + c, "walk", dir, c === 1 ? "#f2ece4" : "#d99d6a");
  }
  for (let idx = 0; idx < ROOFTOP_KIDS.length; idx++) {
    const k = ROOFTOP_KIDS[idx];
    const kp = project({ x: k.x, y: k.y, z: k.z }, cam);
    drawChild(g, kp.x, kp.y, kp.scale * 0.95, k.pose, k.shirt, k.hair, clock, laughing, idx);
  }
}

export function drawLayer1Static(g: G, cam: Camera25D, theme: CourtTheme) {
  if (theme === "rooftop") {
    drawRooftopSurroundStatic(g, cam);
    return;
  }

  // Deep contact AO under court platform
  poly(g, courtQuad(-0.24, -0.1, 1.24, 1.13, cam, -0.008));
  g.fillStyle = theme === "garden" ? "#1b423578" : "#060b09aa";
  g.fill();

  const apron = courtQuad(-0.22, -0.1, 1.22, 1.11, cam);
  poly(g, apron);
  const topMid = project({ x: 0.5, y: -0.1 }, cam);
  const botMid = project({ x: 0.5, y: 1.11 }, cam);
  const apronGrad = g.createLinearGradient(topMid.x, topMid.y, botMid.x, botMid.y);
  if (theme === "garden") {
    apronGrad.addColorStop(0, "#e6bd8d");
    apronGrad.addColorStop(0.5, "#ebbc8a");
    apronGrad.addColorStop(1, "#cc9371");
  } else {
    // BWF dark anthracite surround mat makes emerald green court POP vividly!
    apronGrad.addColorStop(0, "#242c2a");
    apronGrad.addColorStop(0.5, "#1b2220");
    apronGrad.addColorStop(1, "#141a18");
  }
  g.fillStyle = apronGrad;
  g.fill();
  g.strokeStyle = theme === "garden" ? "#9daa87" : "#3b5e54";
  g.lineWidth = 2;
  g.stroke();

  // Rear A-board / LED sponsorship banner
  const abLeftBot = project({ x: -0.2, y: -0.16, z: 0 }, cam);
  const abRightBot = project({ x: 1.2, y: -0.16, z: 0 }, cam);
  const abLeftTop = project({ x: -0.2, y: -0.16, z: 0.048 }, cam);
  const abRightTop = project({ x: 1.2, y: -0.16, z: 0.048 }, cam);
  poly(g, [abLeftTop, abRightTop, abRightBot, abLeftBot]);
  g.fillStyle = theme === "garden" ? "#265545" : "#0c1715";
  g.fill();
  g.strokeStyle = theme === "garden" ? "#8aa582" : "#44d49e";
  g.lineWidth = 1.6;
  g.stroke();
  g.fillStyle = theme === "garden" ? "#d9f4a6cc" : "#a8ffdd";
  g.font = `italic 900 ${Math.max(8, Math.round(8.8 * abLeftTop.scale))}px Arial, sans-serif`;
  g.textAlign = "center";
  g.fillText(
    theme === "arena" ? "RALLY21  ·  WORLD TOUR FINALS" : "CẦU LOZ  ·  BADMINTON CLUB",
    (abLeftTop.x + abRightTop.x) / 2,
    (abLeftTop.y + abLeftBot.y) / 2 + 3,
  );

  const bL1 = project({ x: -0.29, y: 0.23 }, cam);
  const bL2 = project({ x: -0.29, y: 0.78 }, cam);
  const bR1 = project({ x: 1.29, y: 0.25 }, cam);
  const bR2 = project({ x: 1.29, y: 0.76 }, cam);
  drawBench(g, bL1.x, bL1.y, bL1.scale * 0.9, -1);
  drawBench(g, bL2.x, bL2.y, bL2.scale * 0.9, -1);
  drawBench(g, bR1.x, bR1.y, bR1.scale * 0.9, 1);
  drawBench(g, bR2.x, bR2.y, bR2.scale * 0.9, 1);

  const ump = project({ x: 1.26, y: 0.5 }, cam);
  drawUmpireChair(g, ump.x, ump.y, ump.scale * 1.15);

  if (theme === "garden") {
    const u1 = project({ x: -0.42, y: 0.48 }, cam);
    const u2 = project({ x: 1.44, y: 0.56 }, cam);
    drawUmbrella(g, u1.x, u1.y, u1.scale * 1.15);
    drawUmbrella(g, u2.x, u2.y, u2.scale * 1.05);
  }
}

export function drawLayer2Static(g: G, cam: Camera25D, theme: CourtTheme, format: MatchFormat) {
  if (theme !== "rooftop") {
    poly(g, courtQuad(-0.088, -0.048, 1.088, 1.048, cam));
    g.fillStyle = theme === "garden" ? "#e9c699" : "#779c8f";
    g.fill();

    const mat = courtQuad(-0.082, -0.044, 1.082, 1.044, cam);
    poly(g, mat);
    const tTop = project({ x: 0.5, y: -0.044 }, cam);
    const tBot = project({ x: 0.5, y: 1.044 }, cam);
    const teal = g.createLinearGradient(tTop.x, tTop.y, tBot.x, tBot.y);
    if (theme === "garden") {
      teal.addColorStop(0, "#369080");
      teal.addColorStop(0.5, "#227d73");
      teal.addColorStop(1, "#216d68");
    } else {
      // Iconic BWF Pro Emerald-Teal mat!
      teal.addColorStop(0, "#2d917e");
      teal.addColorStop(0.45, "#1b786a");
      teal.addColorStop(1, "#145d54");
    }
    g.fillStyle = teal;
    g.fill();

    // Subtle synthetic court mat stripe sheen
    for (const [y0, y1] of [
      [0.0, 0.17],
      [0.33, 0.5],
      [0.67, 0.84],
    ]) {
      poly(g, courtQuad(-0.082, y0, 1.082, y1, cam));
      g.fillStyle = theme === "arena" ? "#e8fff80a" : "#d6e6c109";
      g.fill();
    }
  } else {
    for (const [y0, y1, col] of [
      [-0.04, 0.5, "#7e6e70"],
      [0.5, 1.04, "#746567"],
    ] as const) {
      poly(g, courtQuad(-0.08, y0, 1.08, y1, cam));
      g.fillStyle = col;
      g.fill();
    }
    pLine(g, { x: -0.08, y: 0.25 }, { x: 1.08, y: 0.25 }, cam, "#5b4f52", 1.1);
    pLine(g, { x: -0.08, y: 0.75 }, { x: 1.08, y: 0.75 }, cam, "#5b4f52", 1.1);
  }

  if (format === "1v1") {
    poly(g, courtQuad(0, 0, SINGLES_X_MIN, 1, cam));
    g.fillStyle = "#0000002c";
    g.fill();
    poly(g, courtQuad(SINGLES_X_MAX, 0, 1, 1, cam));
    g.fillStyle = "#0000002c";
    g.fill();
  }

  const lc = theme === "rooftop" ? "#f9efe2e0" : "#f4fae9";
  pLine(g, { x: 0, y: 0 }, { x: 1, y: 0 }, cam, lc, 2.1);
  pLine(g, { x: 0, y: 1 }, { x: 1, y: 1 }, cam, lc, 2.1);
  pLine(g, { x: 0, y: 0 }, { x: 0, y: 1 }, cam, lc, 2.1);
  pLine(g, { x: 1, y: 0 }, { x: 1, y: 1 }, cam, lc, 2.1);
  pLine(g, { x: 0.071, y: 0 }, { x: 0.071, y: 1 }, cam, lc, 1.8);
  pLine(g, { x: 0.929, y: 0 }, { x: 0.929, y: 1 }, cam, lc, 1.8);
  pLine(g, { x: 0, y: longLine }, { x: 1, y: longLine }, cam, lc, 1.75);
  pLine(g, { x: 0, y: 1 - longLine }, { x: 1, y: 1 - longLine }, cam, lc, 1.75);
  pLine(g, { x: 0, y: shortLine }, { x: 1, y: shortLine }, cam, lc, 1.75);
  pLine(g, { x: 0, y: 1 - shortLine }, { x: 1, y: 1 - shortLine }, cam, lc, 1.75);
  pLine(g, { x: 0.5, y: 0 }, { x: 0.5, y: shortLine }, cam, lc, 1.75);
  pLine(g, { x: 0.5, y: 1 - shortLine }, { x: 0.5, y: 1 }, cam, lc, 1.75);
  pLine(g, { x: 0, y: 0.5 }, { x: 1, y: 0.5 }, cam, theme === "rooftop" ? "#f9efe255" : "#eff6df44", 1.1);

  const topText = project({ x: 0.5, y: -0.02 }, cam);
  const botText = project({ x: 0.5, y: 1.024 }, cam);
  g.save();
  g.fillStyle = theme === "rooftop" ? "#f5e3ccaa" : "#dff4e6c4";
  g.textAlign = "center";
  g.font = `italic 900 ${Math.round(9 * topText.scale)}px Arial, sans-serif`;
  g.fillText(theme === "rooftop" ? "SÂN PHỦI CẦU LOZ" : theme === "arena" ? "BWF ARENA" : "CẦU LOZ CLUB", topText.x, topText.y);
  g.font = `italic 900 ${Math.round(9 * botText.scale)}px Arial, sans-serif`;
  g.fillText(theme === "rooftop" ? "CẦU LOZ 21" : "RALLY21 PRO", botText.x, botText.y);
  g.restore();
}

// Live electronic courtside scoreboard on Arena LED banner
export function drawLiveLedScoreboard(g: G, cam: Camera25D, m: Match | null) {
  if (!m) return;
  const p = project({ x: 0.5, y: -0.22, z: 0.145 }, cam);
  const bw = Math.max(82, 92 * p.scale);
  const bh = Math.max(22, 24 * p.scale);
  g.save();
  g.fillStyle = "#081210ec";
  g.strokeStyle = "#48e0a4";
  g.lineWidth = 1.4;
  g.beginPath();
  g.roundRect(p.x - bw / 2, p.y - bh, bw, bh, 4);
  g.fill();
  g.stroke();

  g.font = `900 ${Math.max(10, Math.round(12 * p.scale))}px monospace`;
  g.textAlign = "center";
  g.fillStyle = "#b8f26b";
  g.fillText(String(m.score[0]).padStart(2, "0"), p.x - bw * 0.24, p.y - bh * 0.28);
  g.fillStyle = "#d9ece4";
  g.fillText(":", p.x, p.y - bh * 0.3);
  g.fillStyle = "#f596c7";
  g.fillText(String(m.score[1]).padStart(2, "0"), p.x + bw * 0.24, p.y - bh * 0.28);
  g.restore();
}

export function drawLayer2Dynamic(
  g: G,
  cam: Camera25D,
  m: Match | null,
  seat: number,
  now: number,
  theme: CourtTheme,
) {
  if (m?.phase === "serve") {
    const b = serviceBox(m);
    const box = [
      local({ x: b.left, y: b.top }, m.server),
      local({ x: b.right, y: b.top }, m.server),
      local({ x: b.right, y: b.bottom }, m.server),
      local({ x: b.left, y: b.bottom }, m.server),
    ].map((pt) => project({ ...local(pt, seat), z: 0 }, cam));
    g.save();
    g.beginPath();
    box.forEach((pt, idx) => (idx ? g.lineTo(pt.x, pt.y) : g.moveTo(pt.x, pt.y)));
    g.closePath();
    g.fillStyle = theme === "rooftop" ? "#ffd2882c" : "#eef8a92a";
    g.fill();
    g.strokeStyle = theme === "rooftop" ? "#ffe3b09c" : "#eff9ab99";
    g.lineWidth = 1.6;
    g.setLineDash([6, 4]);
    g.stroke();
    g.restore();
  }

  // Footwork 4-corners glowing drill zone target ring
  if (m?.drill?.targetZone) {
    const tz = project({ ...local(m.drill.targetZone, seat), z: 0 }, cam);
    const pulse = 1 + 0.12 * Math.sin(now * 0.008);
    g.save();
    g.strokeStyle = "#66f2ffcc";
    g.fillStyle = "#48d8ff22";
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(tz.x, tz.y, 18 * tz.scale * pulse, 9.5 * tz.scale * pulse, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }

  if (m?.phase === "flight" && m.flight) {
    const f = m.flight;
    const anim = flightPosition(f, now);
    const dest = project({ ...local(f.to, seat), z: 0 }, cam);
    const shadow = project({ x: local(anim, seat).x, y: local(anim, seat).y, z: 0 }, cam);
    const incoming = team(f.sender) !== team(seat);

    g.save();
    g.setLineDash([4, 4]);
    g.strokeStyle =
      f.shot === "jump_smash" || f.shot === "smash" ? "#ffad5ce6" : incoming ? "#f7f396e6" : "#f5efbb99";
    g.lineWidth = incoming ? 2.0 : 1.4;
    g.beginPath();
    g.ellipse(dest.x, dest.y, 12 * dest.scale, 6.5 * dest.scale, 0, 0, Math.PI * 2);
    g.stroke();
    if (incoming) {
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(dest.x - 4.5 * dest.scale, dest.y);
      g.lineTo(dest.x + 4.5 * dest.scale, dest.y);
      g.moveTo(dest.x, dest.y - 2.6 * dest.scale);
      g.lineTo(dest.x, dest.y + 2.6 * dest.scale);
      g.stroke();
    }
    g.restore();

    if (incoming && anim.t >= 0.25) {
      const ringRadius = (26 - 16 * clamp(anim.t, 0, 1)) * shadow.scale;
      const perfectWindow = anim.t >= 0.58 && anim.t <= 0.94;
      g.save();
      g.strokeStyle =
        f.shot === "jump_smash" || f.shot === "smash"
          ? "#f59bffd9"
          : perfectWindow
            ? "#d4f993e6"
            : "#fff5d288";
      g.lineWidth = perfectWindow ? 2.2 : 1.3;
      g.beginPath();
      g.ellipse(
        shadow.x,
        shadow.y,
        Math.max(6, ringRadius),
        Math.max(3.5, ringRadius * 0.56),
        0,
        0,
        Math.PI * 2,
      );
      g.stroke();
      g.restore();
    }

    const shR = clamp(5.5 - anim.height * 9, 2.6, 5.5) * shadow.scale;
    oval(g, shadow.x + 1, shadow.y, shR, shR * 0.55, "#193b346b");

    if (anim.height > 0.025) {
      const airPt = project({ x: local(anim, seat).x, y: local(anim, seat).y, z: anim.height }, cam);
      g.save();
      g.setLineDash([2.5, 3.5]);
      g.strokeStyle = incoming ? "#eef9aa66" : "#ffffff38";
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(airPt.x, airPt.y);
      g.lineTo(shadow.x, shadow.y);
      g.stroke();
      g.restore();
    }
  }
}

function drawClotheslineNet(
  g: G,
  cam: Camera25D,
  rippleUntil: number,
  now: number,
  clock: number,
  catOnLineX: number | null,
  catDir: 1 | -1,
) {
  const leftBot = project({ x: -0.02, y: 0.5, z: 0 }, cam);
  const rightBot = project({ x: 1.02, y: 0.5, z: 0 }, cam);
  const leftTop = project({ x: -0.02, y: 0.5, z: NET_HEIGHT }, cam);
  const rightTop = project({ x: 1.02, y: 0.5, z: NET_HEIGHT }, cam);

  const ripple = netRippleAmp(rippleUntil, now, 5.2);
  const sagBase = 9 + ripple;
  const midX = (leftTop.x + rightTop.x) * 0.5;
  const midY = (leftTop.y + rightTop.y) * 0.5 + sagBase;
  g.strokeStyle = "#e8d7be";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(leftTop.x, leftTop.y);
  g.quadraticCurveTo(midX, midY, rightTop.x, rightTop.y);
  g.stroke();

  const items: { t: number; kind: "shorts" | "tank" | "tee" | "briefs" | "towel" | "socks"; color: string }[] = [
    { t: 0.1, kind: "tee", color: "#5fa8d3" },
    { t: 0.21, kind: "briefs", color: "#ff8fa3" },
    { t: 0.31, kind: "shorts", color: "#3d5a80" },
    { t: 0.42, kind: "tank", color: "#f8f9fa" },
    { t: 0.52, kind: "briefs", color: "#ffd166" },
    { t: 0.62, kind: "tee", color: "#e76f51" },
    { t: 0.72, kind: "towel", color: "#a8dadc" },
    { t: 0.82, kind: "shorts", color: "#6b9080" },
    { t: 0.91, kind: "socks", color: "#f4f1de" },
  ];

  const ropeHeightPx = leftBot.y - leftTop.y;
  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    const u = it.t;
    const rx = (1 - u) * (1 - u) * leftTop.x + 2 * (1 - u) * u * midX + u * u * rightTop.x;
    const ry = (1 - u) * (1 - u) * leftTop.y + 2 * (1 - u) * u * midY + u * u * rightTop.y;
    const breezeWave = Math.sin(clock * 2.4 - u * 5.5) * 0.085 + Math.cos(clock * 1.1 + idx) * 0.03;
    const hitSway = now < rippleUntil ? netRippleAmp(rippleUntil, now, 0.22, 0.04) * Math.cos(idx * 1.4) : 0;
    const sc = clamp(ropeHeightPx / 38, 0.7, 1.35);

    g.save();
    g.translate(rx, ry);
    g.scale(sc, sc);
    g.rotate(breezeWave + hitSway);
    g.fillStyle = "#d9a066";
    g.fillRect(-1.5, -2.5, 3, 5);
    g.fillStyle = it.color;
    g.strokeStyle = "#00000028";
    g.lineWidth = 0.7;
    if (it.kind === "tee") shape(g, "M-7 1L-11 5-8 8-6 6-6 17 6 17 6 6 8 8 11 5 7 1 3 1Q0 4-3 1Z", it.color);
    else if (it.kind === "tank") shape(g, "M-5 1L-6 16 6 16 5 1 3 1Q0 6-3 1Z", it.color);
    else if (it.kind === "shorts") shape(g, "M-7 1L7 1 8 13 2 13 0 8-2 13-8 13Z", it.color);
    else if (it.kind === "briefs") shape(g, "M-6 1L6 1 5 5 1 9-1 9-5 5Z", it.color);
    else if (it.kind === "towel") {
      g.fillRect(-5, 1, 10, 15);
      g.strokeRect(-5, 1, 10, 15);
    } else shape(g, "M-3 1L1 1 1 11 4 13 1 15-3 12Z", it.color);
    g.restore();
  }

  oval(g, leftBot.x + 1, leftBot.y, 4.5, 2, "#16202666");
  line(g, [leftBot.x, leftBot.y, leftTop.x, leftTop.y - 2], "#4e5359", 3.5);
  oval(g, rightBot.x + 1, rightBot.y, 4.5, 2, "#16202666");
  line(g, [rightBot.x, rightBot.y, rightTop.x, rightTop.y - 3], "#c2a868", 3.4);

  if (catOnLineX !== null) {
    const u = clamp((catOnLineX + 0.02) / 1.04, 0, 1);
    const cx = (1 - u) * (1 - u) * leftTop.x + 2 * (1 - u) * u * midX + u * u * rightTop.x;
    const cy = (1 - u) * (1 - u) * leftTop.y + 2 * (1 - u) * u * midY + u * u * rightTop.y;
    drawCat(g, cx, cy, leftTop.scale * 0.95, clock, "walk", catDir, "#f4be7e");
  }
}

export function drawLayer4Net(
  g: G,
  cam: Camera25D,
  theme: CourtTheme,
  rippleUntil: number,
  now: number,
  clock: number,
  catOnLineX: number | null,
  catDir: 1 | -1,
) {
  if (theme === "rooftop") {
    drawClotheslineNet(g, cam, rippleUntil, now, clock, catOnLineX, catDir);
    return;
  }

  const leftBot = project({ x: -0.02, y: 0.5, z: 0 }, cam);
  const rightBot = project({ x: 1.02, y: 0.5, z: 0 }, cam);
  const leftTop = project({ x: -0.02, y: 0.5, z: NET_HEIGHT }, cam);
  const rightTop = project({ x: 1.02, y: 0.5, z: NET_HEIGHT }, cam);

  // Soft floor AO shadow along the center line beneath net
  g.fillStyle = "#0e292458";
  g.fillRect(leftBot.x, leftBot.y - 1.5, rightBot.x - leftBot.x, 4.5);

  const ripple = netRippleAmp(rippleUntil, now, 4.8);
  const netTopY = leftTop.y;
  const netBotY = leftTop.y + (leftBot.y - leftTop.y) * 0.58;

  g.strokeStyle = "#d4e6dc88";
  g.lineWidth = 0.78;
  const cols = 40;
  for (let i = 0; i <= cols; i++) {
    const t = i / cols;
    const x = leftTop.x + (rightTop.x - leftTop.x) * t;
    const sag = Math.sin(t * Math.PI) * (2.6 + ripple);
    g.beginPath();
    g.moveTo(x, netTopY + sag);
    g.lineTo(x, netBotY + sag * 0.5);
    g.stroke();
  }

  for (let r = 0; r <= 4; r++) {
    const rt = r / 4;
    const y = netTopY + (netBotY - netTopY) * rt;
    g.beginPath();
    g.moveTo(leftTop.x, y);
    g.quadraticCurveTo(
      (leftTop.x + rightTop.x) * 0.5,
      y + (r === 0 ? 3.5 + ripple : 1.8),
      rightTop.x,
      y,
    );
    g.strokeStyle = r === 0 ? "#f8f7eb" : "#cfe3d888";
    g.lineWidth = r === 0 ? 3.0 : 0.8;
    g.stroke();
  }

  for (const [bot, top] of [
    [leftBot, leftTop],
    [rightBot, rightTop],
  ]) {
    oval(g, bot.x + 1, bot.y, 4.8, 2.2, "#10322b88");
    line(g, [bot.x, bot.y, top.x, top.y - 2], "#2b4540", 3.8);
    oval(g, top.x, top.y - 2, 2.4, 1.6, "#f1d396");
  }
}

export function drawStaticAtmosphere(g: G, cam: Camera25D, theme: CourtTheme) {
  const { w, h } = cam;
  if (theme === "rooftop") {
    const glow = g.createRadialGradient(w * 0.78, 30, 10, w * 0.78, 30, w * 0.7);
    glow.addColorStop(0, "#ffbe6b22");
    glow.addColorStop(1, "#ffbe6b00");
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
  } else if (theme === "arena") {
    const vig = g.createRadialGradient(
      w * 0.5,
      h * 0.48,
      Math.min(w, h) * 0.34,
      w * 0.5,
      h * 0.48,
      Math.max(w, h) * 0.74,
    );
    vig.addColorStop(0, "#00000000");
    vig.addColorStop(1, "#050b0978");
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
  }
}

export function drawAmbientScenery(
  g: G,
  cam: Camera25D,
  theme: CourtTheme,
  clock: number,
  excitedFlash: boolean,
) {
  const { w, h } = cam;
  const horizonY = Math.max(40, project({ x: 0.5, y: -0.35, z: 0 }, cam).y);

  if (theme === "garden") {
    if (horizonY > 22) {
      g.save();
      for (const [cx0, cyFrac, speed, rad] of [
        [0.12, 0.36, 0.012, 18],
        [0.48, 0.25, 0.009, 22],
        [0.82, 0.45, 0.014, 15],
      ] as const) {
        const cx = ((cx0 + clock * speed) % 1.2 - 0.1) * w;
        const cy = horizonY * cyFrac;
        oval(g, cx, cy, rad, rad * 0.42, "#ffffff40");
        oval(g, cx - rad * 0.55, cy + 2, rad * 0.65, rad * 0.34, "#ffffff36");
      }
      g.restore();
    }
    for (let k = 0; k < 6; k++) {
      const px = ((clock * (18 + (k % 3) * 7) + k * 143) % (w + 60)) - 30;
      const py = ((clock * (10 + (k % 2) * 5) + k * 97 + Math.sin(clock * 2 + k) * 14) % (h - 20)) + 10;
      g.save();
      g.translate(px, py);
      g.rotate(clock * 1.8 + k);
      oval(g, 0, 0, 3.0, 1.4, k % 2 === 0 ? "#ffd4a388" : "#9bd48088");
      g.restore();
    }
  } else if (theme === "arena") {
    for (let k = 0; k < 12; k++) {
      const mx = (w * (0.18 + k * 0.058) + Math.sin(clock * 0.6 + k * 1.7) * 16) % w;
      const my = (clock * 5.5 + k * 53) % Math.max(80, h * 0.72);
      const twinkle = 0.22 + 0.3 * Math.abs(Math.sin(clock * 2.1 + k));
      oval(g, mx, my, 1.4, 1.4, `rgba(245, 250, 220, ${twinkle.toFixed(2)})`);
    }
    if (excitedFlash) {
      for (let fIdx = 0; fIdx < 3; fIdx++) {
        if (Math.sin(clock * 19 + fIdx * 2.4) > 0.72) {
          const fx = w * (0.14 + fIdx * 0.34) + Math.sin(fIdx * 17) * 28;
          const fy = Math.max(18, horizonY - 26 + (fIdx % 2) * 8);
          oval(g, fx, fy, 7, 7, "#ffffff55");
          oval(g, fx, fy, 2.5, 2.5, "#ffffffdd");
        }
      }
    }
  } else if (horizonY > 24) {
    g.save();
    g.strokeStyle = "#3a2538cc";
    g.lineWidth = 1.4;
    for (let b = 0; b < 4; b++) {
      const bx = ((clock * 22 + b * 24) % (w + 120)) - 60;
      const by = 18 + (b % 2) * 8 + Math.sin(clock * 2.5 + b) * 4;
      const flap = Math.sin(clock * 9 + b * 0.8) * 3.2;
      g.beginPath();
      g.moveTo(bx - 5, by + flap);
      g.quadraticCurveTo(bx - 2, by - 2, bx, by);
      g.quadraticCurveTo(bx + 2, by - 2, bx + 5, by + flap);
      g.stroke();
    }
    g.restore();
  }
}

export function drawLeafCluster(g: G, x: number, y: number, r: number, sway: number) {
  g.save();
  g.translate(x + sway, y);
  for (const [ox, oy, rad, col] of [
    [-r * 0.4, 0, r * 0.72, "#3c7559"],
    [r * 0.35, -r * 0.15, r * 0.65, "#5a8e64"],
    [0, r * 0.25, r * 0.6, "#88b272"],
  ] as const) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(ox, oy, rad, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
