import {
  NET_HEIGHT,
  OVERHEAD_MIN_Z,
  SINGLES_X_MAX,
  SINGLES_X_MIN,
  activeSeats,
  clamp,
  flightPosition,
  local,
  longLine,
  playerJumpZ,
  serviceBox,
  shortLine,
  team,
  type CourtTheme,
  type Match,
  type MatchFormat,
  type PlayerState,
  type Point,
} from "./match";
import {
  courtQuad,
  createCamera,
  depthScale,
  project,
  type Camera25D,
} from "./projection";

type G = CanvasRenderingContext2D;

function poly(g: G, pts: { x: number; y: number }[]) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

function line(g: G, pts: number[], color: string, width: number) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}

function oval(g: G, x: number, y: number, rx: number, ry: number, c: string) {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  g.fill();
}

const PATH_CACHE = new Map<string, Path2D>();

function getPath(path: string): Path2D {
  let p = PATH_CACHE.get(path);
  if (!p) {
    p = new Path2D(path);
    PATH_CACHE.set(path, p);
  }
  return p;
}

function shape(g: G, path: string, c: string | CanvasGradient) {
  g.fillStyle = c;
  g.fill(getPath(path));
}

let racketHeadPath: Path2D | null = null;
let racketStringsPath: Path2D | null = null;

function getRacketPaths(): { head: Path2D; strings: Path2D } {
  if (!racketHeadPath || !racketStringsPath) {
    const head = new Path2D();
    head.ellipse(0, -24, 6.4, 9.5, 0, 0, Math.PI * 2);
    const strings = new Path2D();
    for (const x of [-4.2, -1.6, 1.6, 4.2]) {
      const dy = Math.sqrt(Math.max(0, 1 - (x / 6.4) ** 2)) * 9.2;
      strings.moveTo(x, -24 - dy);
      strings.lineTo(x, -24 + dy);
    }
    for (const y of [-30, -27, -24, -21, -18]) {
      const dx = Math.sqrt(Math.max(0, 1 - ((y + 24) / 9.5) ** 2)) * 6.2;
      strings.moveTo(-dx, y);
      strings.lineTo(dx, y);
    }
    racketHeadPath = head;
    racketStringsPath = strings;
  }
  return { head: racketHeadPath, strings: racketStringsPath };
}

function pLine(g: G, a: Point, b: Point, cam: Camera25D, color: string, width: number, z = 0) {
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

function drawVietnamFlag(g: G, x: number, y: number, w: number, h: number, clock: number, phase: number) {
  g.save();
  // Pole
  line(g, [x, y + h * 1.4, x, y - 2], "#4c3b46", 1.5);
  const wave = Math.sin(clock * 4.2 + phase) * 1.6;
  // Red flag banner with gentle wind ripple
  g.fillStyle = "#da251d";
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + w * 0.5, y + wave, x + w, y + wave * 0.5);
  g.lineTo(x + w, y + h + wave * 0.5);
  g.quadraticCurveTo(x + w * 0.5, y + h + wave, x, y + h);
  g.closePath();
  g.fill();

  // Golden 5-pointed star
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

function drawRooftopFlags(g: G, cam: Camera25D, clock: number) {
  const horizonY = Math.max(40, project({ x: 0.5, y: -0.35, z: 0 }, cam).y);
  const baseH = Math.max(48, horizonY);
  for (let idx = 0; idx < ROOFTOP_BUILDINGS.length; idx++) {
    const [bx, bw, bh, , hasFlag] = ROOFTOP_BUILDINGS[idx];
    if (hasFlag) {
      drawVietnamFlag(g, bx + bw * 0.36, baseH - bh - 14, 15, 10, clock, idx * 1.3);
    }
  }
}

// LAYER 0 STATIC (cached once per size/theme): Sky, skyline/trees/hall & base floor
function drawLayer0Static(g: G, cam: Camera25D, theme: CourtTheme) {
  const { w, h } = cam;
  const horizonY = Math.max(40, project({ x: 0.5, y: -0.35, z: 0 }, cam).y);

  if (theme === "rooftop") {
    const sky = g.createLinearGradient(0, 0, 0, Math.max(horizonY + 20, h * 0.45));
    sky.addColorStop(0, "#3b2c4e");
    sky.addColorStop(0.38, "#934b5c");
    sky.addColorStop(0.76, "#e68557");
    sky.addColorStop(1, "#ffd27a");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    const sunX = w * 0.72;
    const sunY = Math.max(36, horizonY - 42);
    const sunGlow = g.createRadialGradient(sunX, sunY, 6, sunX, sunY, 72);
    sunGlow.addColorStop(0, "#fff4b8");
    sunGlow.addColorStop(0.3, "#ffbd5988");
    sunGlow.addColorStop(1, "#ff8b4d00");
    g.fillStyle = sunGlow;
    g.fillRect(sunX - 75, sunY - 75, 150, 150);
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

    g.strokeStyle = "#3a293a66";
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-20, baseH - 28);
    g.quadraticCurveTo(w * 0.5, baseH - 18, w + 20, baseH - 32);
    g.stroke();

    const roofBase = g.createLinearGradient(0, baseH, 0, h);
    roofBase.addColorStop(0, "#4c4249");
    roofBase.addColorStop(1, "#332c33");
    g.fillStyle = roofBase;
    g.fillRect(0, baseH, w, h - baseH);
    return;
  }

  if (theme === "garden") {
    const grass = g.createLinearGradient(0, horizonY, w * 0.9, h);
    grass.addColorStop(0, "#27624d");
    grass.addColorStop(0.45, "#427b5f");
    grass.addColorStop(1, "#21503f");
    g.fillStyle = grass;
    g.fillRect(0, 0, w, h);

    if (horizonY > 18) {
      const sky = g.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#6fa390");
      sky.addColorStop(0.55, "#9ec4a3");
      sky.addColorStop(1, "#c8deb6");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, horizonY);

      g.fillStyle = "#568a69";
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
    g.strokeStyle = "#b6c48938";
    g.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      const gx = (i * 97) % w;
      const gy = horizonY + 12 + ((i * 151) % Math.max(40, h - horizonY));
      g.beginPath();
      g.moveTo(gx, gy);
      g.lineTo(gx - 2, gy - 4);
      g.moveTo(gx, gy);
      g.lineTo(gx + 2, gy - 4);
      g.stroke();
    }
  } else {
    const hall = g.createLinearGradient(0, 0, 0, h);
    hall.addColorStop(0, "#121917");
    hall.addColorStop(0.35, "#1e2a25");
    hall.addColorStop(1, "#141b18");
    g.fillStyle = hall;
    g.fillRect(0, 0, w, h);

    if (horizonY > 18) {
      g.fillStyle = "#16211c";
      g.fillRect(0, 0, w, horizonY);
      g.strokeStyle = "#26362e";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, 26);
      g.lineTo(w, 26);
      g.moveTo(w * 0.15, 0);
      g.lineTo(w * 0.25, 26);
      g.moveTo(w * 0.85, 0);
      g.lineTo(w * 0.75, 26);
      g.stroke();

      g.fillStyle = "#1c2b24";
      g.fillRect(0, horizonY - 42, w, 20);
      for (let sx = 18; sx < w; sx += 26) {
        oval(g, sx, horizonY - 30, 5, 5, sx % 52 === 18 ? "#485d50" : "#5a4d54");
        g.fillStyle = sx % 52 === 18 ? "#3a4d41" : "#4a3f46";
        g.beginPath();
        g.roundRect(sx - 6, horizonY - 25, 12, 9, 3);
        g.fill();
      }

      g.fillStyle = "#24342b";
      g.fillRect(0, horizonY - 12, w, 12);
      g.fillStyle = "#486048";
      g.fillRect(0, horizonY - 2, w, 2);

      for (const lx of [w * 0.22, w * 0.5, w * 0.78]) {
        const glow = g.createRadialGradient(lx, 20, 2, lx, 34, 88);
        glow.addColorStop(0, "#f5f0c838");
        glow.addColorStop(1, "#f5f0c800");
        g.fillStyle = glow;
        g.fillRect(lx - 90, 0, 180, horizonY + 40);
        line(g, [lx, 0, lx, 22], "#4c5c50", 1.5);
        g.fillStyle = "#39483d";
        g.beginPath();
        g.arc(lx, 26, 9, Math.PI, 0);
        g.fill();
        oval(g, lx, 27, 5.5, 2, "#fff2bd");
      }
    }

    g.strokeStyle = "#ffffff08";
    g.lineWidth = 1;
    for (let i = -4; i <= 4; i++) {
      const topX = cam.cx + i * (w * 0.11);
      const botX = cam.cx + i * (w * 0.19);
      g.beginPath();
      g.moveTo(topX, horizonY);
      g.lineTo(botX, h);
      g.stroke();
    }
    const spot = g.createRadialGradient(
      cam.cx,
      cam.topY + cam.courtH * 0.45,
      10,
      cam.cx,
      cam.topY + cam.courtH * 0.45,
      Math.max(w, h) * 0.58,
    );
    spot.addColorStop(0, "#d7efaa18");
    spot.addColorStop(0.55, "#427b6512");
    spot.addColorStop(1, "#0b110f00");
    g.fillStyle = spot;
    g.fillRect(0, 0, w, h);
  }
}

// Rooftop living props: Dog, Cat, Kids, Vegetable Boxes, Tum Nước, Street Drop-off
function drawDog(g: G, x: number, y: number, s: number, clock: number, walking: boolean, dir: 1 | -1) {
  g.save();
  g.translate(x, y);
  g.scale(s * dir, s);
  oval(g, 0, 1, 9, 3.2, "#24191e55");
  const wag = Math.sin(clock * (walking ? 14 : 11)) * 0.55;
  const step = walking ? Math.sin(clock * 14) * 3 : 0;
  // Tail
  g.save();
  g.translate(-7, -7);
  g.rotate(-0.6 + wag);
  line(g, [0, 0, -5, -5], "#d49456", 2.5);
  g.restore();
  // Legs
  line(g, [-5, -5, -5 - step, 0], "#c48448", 2.5);
  line(g, [4, -5, 4 + step, 0], "#d49456", 2.5);
  // Body & Head (classic Vietnamese yellow/tan dog "Chó Vàng")
  oval(g, -1, -7, 7, 4.5, "#e0a260");
  oval(g, 6, -11, 4.5, 4, "#e6ac6b");
  // Floppy ears + snout
  oval(g, 4, -12, 1.8, 2.8, "#b06c38");
  oval(g, 9.5, -10.5, 2.2, 1.6, "#f2caa0");
  oval(g, 11, -11, 1, 0.9, "#2d2022");
  oval(g, 7.5, -12, 0.9, 1, "#2d2022");
  g.restore();
}

function drawCat(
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
    // Curled sleeping & occasional yawn
    oval(g, 0, -3.5, 6.5, 4, fur);
    oval(g, 4, -5.5, 3.3, 3, fur);
    // Pointy ears
    shape(g, "M2-8l1.2-3 2 2.5Z", fur);
    shape(g, "M5-8l1.5-2.8 1.4 2.7Z", fur);
    const yawn = Math.sin(clock * 1.1) > 0.88;
    if (yawn) oval(g, 6.2, -4.5, 1.3, 1.3, "#c45b68");
    // Curled tail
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
    const tailSway = Math.sin(clock * 4) * 2;
    line(g, [-5, -6, -9, -12 + tailSway], fur, 2);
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
    // Lying on stomach propping chin, kicking heels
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
    // Standing cheering / pointing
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
  oval(g, 3, 2, 12, 5, "#14262055");
  line(g, [-6, 0, -4, -22], "#899b8c", 2);
  line(g, [6, 0, 4, -22], "#899b8c", 2);
  line(g, [-5, -10, 5, -10], "#758778", 1.5);
  g.fillStyle = "#dcac71";
  g.beginPath();
  g.roundRect(-7, -25, 14, 5, 2);
  g.fill();
  g.fillStyle = "#c9eb96";
  g.beginPath();
  g.roundRect(-5, -31, 10, 6, 2);
  g.fill();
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

function drawRooftopSurroundStatic(g: G, cam: Camera25D) {
  // 1. LEFT WING: Evening neighborhood street below the rooftop parapet
  const streetQuad = courtQuad(-3.2, -0.25, -0.22, 1.44, cam, -0.24);
  poly(g, streetQuad);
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
  pLine(g, { x: -1.35, y: -0.2 }, { x: -1.35, y: 1.42 }, cam, "#8e847b", 1.2, -0.24);

  for (const sy of [0.08, 0.48, 0.88, 1.2]) {
    const lp = project({ x: -0.37, y: sy, z: -0.24 }, cam);
    oval(g, lp.x, lp.y, 20 * lp.scale, 11 * lp.scale, "#ffd17a38");
    oval(g, lp.x, lp.y, 3.5 * lp.scale, 2.2 * lp.scale, "#ffe8a6");
    const tp = project({ x: -0.43, y: sy + 0.18, z: -0.2 }, cam);
    oval(g, tp.x, tp.y, 13 * tp.scale, 9 * tp.scale, "#3b6b4d");
    oval(g, tp.x - 3 * tp.scale, tp.y - 2 * tp.scale, 8 * tp.scale, 6 * tp.scale, "#53875b");
  }

  const paraWall = [
    project({ x: -0.24, y: -0.1, z: 0.025 }, cam),
    project({ x: -0.24, y: 1.44, z: 0.025 }, cam),
    project({ x: -0.24, y: 1.44, z: -0.24 }, cam),
    project({ x: -0.24, y: -0.1, z: -0.24 }, cam),
  ];
  poly(g, paraWall);
  g.fillStyle = "#5c4246";
  g.fill();
  for (const ay of [0.22, 0.72]) {
    const ac = project({ x: -0.26, y: ay, z: -0.08 }, cam);
    g.save();
    g.translate(ac.x, ac.y);
    g.scale(ac.scale, ac.scale);
    g.fillStyle = "#c9c4be";
    g.fillRect(-5, -5, 8, 10);
    oval(g, -1, 0, 2.6, 2.6, "#5c6670");
    g.restore();
  }

  poly(g, courtQuad(-0.24, -0.1, -0.2, 1.44, cam, 0.025));
  g.fillStyle = "#a36c5b";
  g.fill();

  // 2. MAIN EXPANDED ROOFTOP TERRACE FLOOR
  const terrace = courtQuad(-0.22, -0.1, 2.8, 1.44, cam);
  poly(g, terrace);
  const topMid = project({ x: 0.5, y: -0.1 }, cam);
  const botMid = project({ x: 0.5, y: 1.44 }, cam);
  const conc = g.createLinearGradient(topMid.x, topMid.y, botMid.x, botMid.y);
  conc.addColorStop(0, "#7f6e6f");
  conc.addColorStop(0.5, "#6e5f62");
  conc.addColorStop(1, "#5e4e52");
  g.fillStyle = conc;
  g.fill();

  poly(g, courtQuad(1.16, -0.06, 2.15, 1.44, cam));
  g.fillStyle = "#8a5a5355";
  g.fill();
  poly(g, courtQuad(-0.2, 1.05, 2.15, 1.44, cam));
  g.fillStyle = "#7a534f44";
  g.fill();

  for (let gx = 1.2; gx <= 2.1; gx += 0.22) {
    pLine(g, { x: gx, y: -0.06 }, { x: gx, y: 1.44 }, cam, "#47373a55", 1);
  }
  for (let gy = 1.12; gy <= 1.42; gy += 0.14) {
    pLine(g, { x: -0.2, y: gy }, { x: 2.15, y: gy }, cam, "#47373a55", 1);
  }
  pLine(g, { x: -0.2, y: 1.12 }, { x: 2.1, y: 1.12 }, cam, "#3b2f33", 2);

  poly(g, courtQuad(2.08, -0.1, 2.14, 1.44, cam, 0.025));
  g.fillStyle = "#9b6757";
  g.fill();

  // 3. RIGHT WING STATIC PROPS
  for (const [bx, by] of [
    [1.26, 0.16],
    [1.33, 0.28],
    [1.27, 0.42],
    [1.34, 0.72],
    [1.56, 0.22],
    [1.58, 0.39],
    [1.62, 0.65],
  ]) {
    const bp = project({ x: bx, y: by, z: 0 }, cam);
    g.save();
    g.translate(bp.x, bp.y);
    g.scale(bp.scale, bp.scale);
    g.fillStyle = "#e6e1d8";
    g.strokeStyle = "#b5aca3";
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(-12, -7, 24, 12, 2);
    g.fill();
    g.stroke();
    for (let vx = -8; vx <= 8; vx += 4) {
      oval(g, vx, -7, 3.6, 3.2, vx % 8 === 0 ? "#4a8b4f" : "#6fb35b");
    }
    g.restore();
  }

  const trA = project({ x: 1.72, y: 0.48, z: 0 }, cam);
  const trB = project({ x: 1.88, y: 0.56, z: 0 }, cam);
  const trAT = project({ x: 1.72, y: 0.48, z: 0.13 }, cam);
  const trBT = project({ x: 1.88, y: 0.56, z: 0.13 }, cam);
  line(g, [trA.x, trA.y, trAT.x, trAT.y, trBT.x, trBT.y, trB.x, trB.y], "#c4a867", 2.2);
  for (let k = 0; k < 5; k++) {
    const mx = trAT.x + ((trBT.x - trAT.x) * k) / 4;
    const my = trAT.y + ((trBT.y - trAT.y) * k) / 4;
    oval(g, mx, my + 4, 6 * trA.scale, 5 * trA.scale, "#4b8b4f");
  }

  const rackP = project({ x: 1.78, y: 0.85, z: 0 }, cam);
  g.save();
  g.translate(rackP.x, rackP.y);
  g.scale(rackP.scale, rackP.scale);
  line(g, [-14, 0, -10, -26, 12, -26, 16, 0], "#b8c0c4", 2);
  g.fillStyle = "#e76f51";
  g.fillRect(-7, -25, 8, 12);
  g.fillStyle = "#f4f1de";
  g.fillRect(3, -25, 7, 10);
  g.restore();

  const tumBot = courtQuad(1.18, -0.06, 1.52, 0.11, cam, 0);
  const tumTop = courtQuad(1.18, -0.06, 1.52, 0.11, cam, 0.12);
  poly(g, [tumTop[3], tumTop[2], tumBot[2], tumBot[3]]);
  g.fillStyle = "#916258";
  g.fill();
  poly(g, [tumTop[0], tumTop[3], tumBot[3], tumBot[0]]);
  g.fillStyle = "#7a5149";
  g.fill();
  poly(g, tumTop);
  g.fillStyle = "#ad7868";
  g.fill();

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

  const hTank = project({ x: 1.72, y: 0.04, z: 0 }, cam);
  g.save();
  g.translate(hTank.x, hTank.y);
  g.scale(hTank.scale, hTank.scale);
  line(g, [-12, 0, -10, -16, 10, -16, 12, 0], "#5a6368", 2);
  g.fillStyle = "#c8d2d6";
  g.beginPath();
  g.roundRect(-16, -28, 32, 14, 7);
  g.fill();
  g.fillStyle = "#eef4f7";
  g.fillRect(-12, -26, 22, 3);
  g.restore();

  // 4. FRONT FOREGROUND DETAILS (y > 1.05)
  for (const [sx, sy, col] of [
    [0.14, 1.09, "#d9d4be"],
    [0.86, 1.08, "#72a6b8"],
  ] as const) {
    const sp = project({ x: sx, y: sy, z: 0 }, cam);
    g.save();
    g.translate(sp.x, sp.y);
    g.scale(sp.scale, sp.scale);
    g.rotate(0.28);
    oval(g, -4, 0, 3, 5.2, col);
    g.rotate(-0.52);
    oval(g, 5, 2, 3, 5.2, col);
    g.restore();
  }

  const tubeP = project({ x: -0.07, y: 1.12, z: 0 }, cam);
  g.save();
  g.translate(tubeP.x, tubeP.y);
  g.scale(tubeP.scale, tubeP.scale);
  g.rotate(-0.4);
  g.fillStyle = "#2f6b56";
  g.beginPath();
  g.roundRect(-3, -12, 6, 16, 2);
  g.fill();
  g.fillStyle = "#f2f4e6";
  g.fillRect(-3, -12, 6, 3);
  g.restore();
  for (const [fx, fy] of [
    [-0.02, 1.15],
    [0.03, 1.13],
  ]) {
    const fp = project({ x: fx, y: fy, z: 0 }, cam);
    oval(g, fp.x, fp.y, 3 * fp.scale, 2 * fp.scale, "#fdfae4");
  }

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
  g.fillStyle = "#eef6f9";
  g.fillRect(4.5, -12, 3, 4);
  g.restore();

  for (const [px, py, petal] of [
    [-0.16, 1.17, "#ea6f96"],
    [1.36, 1.17, "#f08a6c"],
  ] as const) {
    const pp = project({ x: px, y: py, z: 0 }, cam);
    g.save();
    g.translate(pp.x, pp.y);
    g.scale(pp.scale, pp.scale);
    g.fillStyle = "#b5644d";
    g.beginPath();
    g.moveTo(-6, -9);
    g.lineTo(6, -9);
    g.lineTo(4.5, 0);
    g.lineTo(-4.5, 0);
    g.closePath();
    g.fill();
    oval(g, 0, -13, 8, 6, "#49804f");
    oval(g, -4, -15, 2.6, 2.2, petal);
    oval(g, 4, -14, 2.6, 2.2, petal);
    oval(g, 0, -17, 2.5, 2.1, petal);
    g.restore();
  }
}

function drawRooftopDynamic(g: G, cam: Camera25D, clock: number, laughing: boolean) {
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

function drawLayer1Static(g: G, cam: Camera25D, theme: CourtTheme) {
  if (theme === "rooftop") {
    drawRooftopSurroundStatic(g, cam);
    return;
  }

  poly(g, courtQuad(-0.24, -0.1, 1.24, 1.13, cam, -0.008));
  g.fillStyle = theme === "garden" ? "#1d463970" : "#0b110e88";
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
    apronGrad.addColorStop(0, "#3a332e");
    apronGrad.addColorStop(0.5, "#332c28");
    apronGrad.addColorStop(1, "#27221f");
  }
  g.fillStyle = apronGrad;
  g.fill();
  g.strokeStyle = theme === "garden" ? "#9daa87" : "#566353";
  g.lineWidth = 2;
  g.stroke();

  const fl = project({ x: -0.22, y: 1.11, z: 0 }, cam);
  const fr = project({ x: 1.22, y: 1.11, z: 0 }, cam);
  const flb = project({ x: -0.22, y: 1.11, z: -0.025 }, cam);
  const frb = project({ x: 1.22, y: 1.11, z: -0.025 }, cam);
  poly(g, [fl, fr, frb, flb]);
  g.fillStyle = theme === "garden" ? "#9b6b4e" : "#1b1715";
  g.fill();

  pLine(g, { x: -0.195, y: -0.07 }, { x: -0.195, y: 1.08 }, cam, theme === "garden" ? "#7c9679" : "#5d6b59", 2.2);
  pLine(g, { x: 1.195, y: -0.07 }, { x: 1.195, y: 1.08 }, cam, theme === "garden" ? "#7c9679" : "#5d6b59", 2.2);

  const abLeftBot = project({ x: -0.2, y: -0.16, z: 0 }, cam);
  const abRightBot = project({ x: 1.2, y: -0.16, z: 0 }, cam);
  const abLeftTop = project({ x: -0.2, y: -0.16, z: 0.045 }, cam);
  const abRightTop = project({ x: 1.2, y: -0.16, z: 0.045 }, cam);
  poly(g, [abLeftTop, abRightTop, abRightBot, abLeftBot]);
  g.fillStyle = theme === "garden" ? "#265545" : "#243229";
  g.fill();
  g.strokeStyle = "#8aa582";
  g.lineWidth = 1.4;
  g.stroke();
  g.fillStyle = "#d9f4a6cc";
  g.font = `italic 900 ${Math.max(8, Math.round(8.5 * abLeftTop.scale))}px Arial, sans-serif`;
  g.textAlign = "center";
  g.fillText("CẦU LOZ  ·  BADMINTON CLUB", (abLeftTop.x + abRightTop.x) / 2, (abLeftTop.y + abLeftBot.y) / 2 + 3);

  const bL1 = project({ x: -0.29, y: 0.23 }, cam);
  const bL2 = project({ x: -0.29, y: 0.78 }, cam);
  const bR1 = project({ x: 1.29, y: 0.25 }, cam);
  const bR2 = project({ x: 1.29, y: 0.76 }, cam);
  drawBench(g, bL1.x, bL1.y, bL1.scale * 0.9, -1);
  drawBench(g, bL2.x, bL2.y, bL2.scale * 0.9, -1);
  drawBench(g, bR1.x, bR1.y, bR1.scale * 0.9, 1);
  drawBench(g, bR2.x, bR2.y, bR2.scale * 0.9, 1);

  const ump = project({ x: 1.25, y: 0.5 }, cam);
  drawUmpireChair(g, ump.x, ump.y, ump.scale * 1.15);

  if (theme === "garden") {
    const u1 = project({ x: -0.42, y: 0.48 }, cam);
    const u2 = project({ x: 1.44, y: 0.56 }, cam);
    drawUmbrella(g, u1.x, u1.y, u1.scale * 1.15);
    drawUmbrella(g, u2.x, u2.y, u2.scale * 1.05);
  }
}

// LAYER 2 STATIC: Court mat, 1v1 alley shading, chalk lines, painted brand text
function drawLayer2Static(g: G, cam: Camera25D, theme: CourtTheme, format: MatchFormat) {
  if (theme !== "rooftop") {
    poly(g, courtQuad(-0.088, -0.048, 1.088, 1.048, cam));
    g.fillStyle = theme === "garden" ? "#e9c699" : "#96a88c";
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
      teal.addColorStop(0, "#2f897e");
      teal.addColorStop(0.5, "#1f7168");
      teal.addColorStop(1, "#1a5f58");
    }
    g.fillStyle = teal;
    g.fill();

    for (const [y0, y1] of [
      [0.01, 0.17],
      [0.34, 0.5],
      [0.67, 0.83],
    ]) {
      poly(g, courtQuad(-0.082, y0, 1.082, y1, cam));
      g.fillStyle = "#d6e6c109";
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
    pLine(g, { x: 0.18, y: 0.61 }, { x: 0.31, y: 0.67 }, cam, "#4e4346", 0.9);
  }

  if (format === "1v1") {
    poly(g, courtQuad(0, 0, SINGLES_X_MIN, 1, cam));
    g.fillStyle = "#0000002c";
    g.fill();
    poly(g, courtQuad(SINGLES_X_MAX, 0, 1, 1, cam));
    g.fillStyle = "#0000002c";
    g.fill();
  }

  const lc = theme === "rooftop" ? "#f9efe2e0" : "#eff6df";
  pLine(g, { x: 0, y: 0 }, { x: 1, y: 0 }, cam, lc, 2);
  pLine(g, { x: 0, y: 1 }, { x: 1, y: 1 }, cam, lc, 2);
  pLine(g, { x: 0, y: 0 }, { x: 0, y: 1 }, cam, lc, 2);
  pLine(g, { x: 1, y: 0 }, { x: 1, y: 1 }, cam, lc, 2);
  pLine(g, { x: 0.071, y: 0 }, { x: 0.071, y: 1 }, cam, lc, 1.7);
  pLine(g, { x: 0.929, y: 0 }, { x: 0.929, y: 1 }, cam, lc, 1.7);
  pLine(g, { x: 0, y: longLine }, { x: 1, y: longLine }, cam, lc, 1.7);
  pLine(g, { x: 0, y: 1 - longLine }, { x: 1, y: 1 - longLine }, cam, lc, 1.7);
  pLine(g, { x: 0, y: shortLine }, { x: 1, y: shortLine }, cam, lc, 1.7);
  pLine(g, { x: 0, y: 1 - shortLine }, { x: 1, y: 1 - shortLine }, cam, lc, 1.7);
  pLine(g, { x: 0.5, y: 0 }, { x: 0.5, y: shortLine }, cam, lc, 1.7);
  pLine(g, { x: 0.5, y: 1 - shortLine }, { x: 0.5, y: 1 }, cam, lc, 1.7);
  pLine(g, { x: 0, y: 0.5 }, { x: 1, y: 0.5 }, cam, theme === "rooftop" ? "#f9efe255" : "#eff6df44", 1.1);

  const topText = project({ x: 0.5, y: -0.02 }, cam);
  const botText = project({ x: 0.5, y: 1.024 }, cam);
  g.save();
  g.fillStyle = theme === "rooftop" ? "#f5e3ccaa" : "#dce9c8b0";
  g.textAlign = "center";
  g.font = `italic 900 ${Math.round(9 * topText.scale)}px Arial, sans-serif`;
  g.fillText(theme === "rooftop" ? "SÂN PHỦI CẦU LOZ" : "CẦU LOZ CLUB", topText.x, topText.y);
  g.font = `italic 900 ${Math.round(9 * botText.scale)}px Arial, sans-serif`;
  g.fillText(theme === "rooftop" ? "CẦU LOZ 21" : "CẦU LOZ", botText.x, botText.y);
  g.restore();
}

function drawLayer2Dynamic(
  g: G,
  cam: Camera25D,
  m: Match | null,
  seat: number,
  now: number,
  theme: CourtTheme,
) {

  if (m?.phase === "serve") {
    const b = serviceBox(m);
    const p1 = local(local({ x: b.left, y: b.top }, m.server), seat);
    const p2 = local(local({ x: b.right, y: b.bottom }, m.server), seat);
    const box = courtQuad(
      Math.min(p1.x, p2.x),
      Math.min(p1.y, p2.y),
      Math.max(p1.x, p2.x),
      Math.max(p1.y, p2.y),
      cam,
    );
    poly(g, box);
    g.fillStyle = theme === "rooftop" ? "#ffd27a38" : "#d7f3a130";
    g.fill();
    g.save();
    g.strokeStyle = theme === "rooftop" ? "#ffe3a3" : "#dfefa9";
    g.lineWidth = 1.8;
    g.setLineDash([6, 4]);
    g.stroke();
    g.restore();
  }

  if (m?.phase === "flight" && m.flight) {
    const f = m.flight;
    const anim = flightPosition(f, now);
    const dest = project({ ...local(f.to, seat), z: 0 }, cam);
    const shadow = project({ x: local(anim, seat).x, y: local(anim, seat).y, z: 0 }, cam);

    g.save();
    g.setLineDash([4, 4]);
    g.strokeStyle =
      f.shot === "jump_smash" || f.shot === "smash" ? "#ffad5caa" : "#f5efbbba";
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(dest.x, dest.y, 11 * dest.scale, 6 * dest.scale, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();

    if (team(f.sender) !== team(seat) && anim.t >= 0.25) {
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
      g.strokeStyle = team(f.sender) !== team(seat) ? "#eef9aa66" : "#ffffff38";
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(airPt.x, airPt.y);
      g.lineTo(shadow.x, shadow.y);
      g.stroke();
      g.restore();
    }
  }
}

function drawRacket(g: G, x: number, y: number, angle: number, color: string) {
  const { head, strings } = getRacketPaths();
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  line(g, [0, 1, 0, -18], "#345257", 2);
  line(g, [0, 0, 0, -5], "#efd1a1", 3.5);
  g.fillStyle = "#dce9df57";
  g.fill(head);
  g.strokeStyle = "#e6eee4aa";
  g.lineWidth = 0.6;
  g.stroke(strings);
  g.lineWidth = 2;
  g.strokeStyle = color;
  g.stroke(head);
  g.restore();
}

function drawDroppedRacket(g: G, cam: Camera25D, pState: PlayerState, seat: number, now: number) {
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
    // Pulsing pickup ring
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

function drawAthlete(
  g: G,
  i: number,
  groundPt: { x: number; y: number; scale: number },
  jumpPx: number,
  front: boolean,
  clock: number,
  running: boolean,
  swing: number,
  swingType: string,
  dashing: boolean,
  stumbling: boolean,
  hasRacket: boolean,
  rageActive: boolean,
  rage: number,
  stamina: number,
  own: boolean,
  serving: boolean,
  rooftop: boolean,
  speaking: boolean,
  callout?: string,
) {
  const lime = i < 2;
  const base = lime ? "#9cd467" : "#f1959b";
  const light = lime ? "#d4f993" : "#ffc4b5";
  const dark = lime ? "#528b51" : "#b66275";
  const skin = ["#dfaa7f", "#b97e5e", "#e4ae84", "#bd8a69"][i];
  const shade = ["#b7815e", "#905f49", "#b47b59", "#986c51"][i];
  const hair = ["#403438", "#302d34", "#694334", "#302b35"][i];

  const dir = front ? -1 : 1;
  const s = groundPt.scale * 1.12;

  g.save();
  g.translate(groundPt.x, groundPt.y);
  g.scale(s, s);

  const shadowShrink = clamp(1 - jumpPx / 120, 0.55, 1);
  oval(g, 2, 1, 16.5 * shadowShrink, 5.2 * shadowShrink, "#164c4355");

  // Rage aura or Own player ring
  if (rageActive || rage >= 100) {
    const pulse = 1 + 0.1 * Math.sin(clock * 9 + i);
    g.beginPath();
    g.ellipse(0, 0, 21 * pulse, 7.2 * pulse, 0, 0, Math.PI * 2);
    g.strokeStyle = "#ffd66b";
    g.lineWidth = 2.4;
    g.stroke();
  } else if (own) {
    g.beginPath();
    g.ellipse(0, 0, 17.8, 6, 0, 0, Math.PI * 2);
    g.strokeStyle = "#eef9aa";
    g.lineWidth = 1.8;
    g.stroke();
  }

  // Own player compact stamina bar right below ring
  if (own) {
    const stPct = clamp(stamina / 100, 0, 1);
    g.fillStyle = "#0e1915cc";
    g.beginPath();
    g.roundRect(-14, 7.5, 28, 3.6, 2);
    g.fill();
    g.fillStyle = rageActive ? "#ffd66b" : stPct <= 0.18 ? "#ff7979" : "#67e8c3";
    g.beginPath();
    g.roundRect(-13.5, 8, 27 * stPct, 2.6, 1.5);
    g.fill();
  }

  // Stumbling on the floor!
  if (stumbling) {
    g.save();
    g.translate(0, -6);
    g.rotate(dir * 1.25);
    oval(g, -6, 0, 12, 6, rooftop && (i === 0 || i === 3) ? skin : base);
    shape(g, "M-12-4Q-18-5-22 2L-16 6Z", lime ? "#78b84c" : "#d97581");
    oval(g, 7, -1, 8, 7.5, skin);
    // Spinning dizzy stars
    for (let k = 0; k < 3; k++) {
      const a = clock * 7 + (k * Math.PI * 2) / 3;
      oval(g, 7 + Math.cos(a) * 10, -10 + Math.sin(a) * 4, 2, 2, "#ffe169");
    }
    g.restore();
    g.restore();
    return;
  }

  if (dashing) {
    line(g, [-16, -2, -26, 2], "#e6f8c880", 1.6);
    line(g, [14, -4, 24, 0], "#e6f8c880", 1.6);
  }

  g.translate(0, -jumpPx / s);
  if (dashing) g.rotate(dir * 0.14);

  const t = clock * (running ? 11 : 1.7) + i;
  const leg = Math.sin(t) * (running ? 1 : 0.18);
  const gradient = g.createLinearGradient(-10, 0, 12, 17);
  gradient.addColorStop(0, light);
  gradient.addColorStop(0.45, base);
  gradient.addColorStop(1, dark);

  // Legs + Footwear (Rooftop: flip-flops / bare feet; Court: athletic socks & shoes)
  for (const k of [-1, 1]) {
    const x = 6 * k + (jumpPx > 4 ? k * 2 : leg * 2.8);
    const y = jumpPx > 4 ? -4 : dashing ? k * 3.5 : leg * k * 3;
    line(g, [k * 6, -15, x, -7, x + k, y - 1], shade, 6.5);
    line(g, [k * 6 - 1, -14, x - 1, -7, x + k - 1, y - 1], skin, 4.3);
    if (rooftop) {
      // Barefoot / flip-flop (dép tổ ong / dép lê)
      g.save();
      g.translate(x + k, y + 1);
      g.rotate(k * 0.16 + leg * 0.12);
      if (i % 2 === 0) {
        oval(g, 0, 0.2, 3.6, 5.1, i === 0 ? "#e6e0c8" : "#6495a6");
        oval(g, 0, -0.5, 2.7, 3.3, skin);
        line(g, [-2.2, -1, 0, -3.2, 2.2, -1], "#36464f", 1.2);
      } else {
        oval(g, 0, 0, 3.2, 4.6, skin);
      }
      g.restore();
    } else {
      line(g, [x + k, y - 3, x + k, y + 1], "#e5efdc", 5);
      g.save();
      g.translate(x + k, y + 1);
      g.rotate(k * 0.19 + leg * 0.13);
      oval(g, 0.4, 0.7, 3.8, 5.2, "#43505a");
      oval(g, -0.2, -0.5, 3.6, 4.8, "#fff5dc");
      line(g, [-2, 1, 1.8, 1], light, 1.3);
      g.restore();
    }
  }

  g.translate(0, -Math.abs(leg) * 1.4);
  // Shorts (baggy team-colored shorts on Rooftop so teams remain crystal clear even shirtless!)
  shape(
    g,
    "M-11-19Q0-23 11-19L13-8 4-7 0-12-4-7-13-8Z",
    rooftop ? (lime ? "#7cb84d" : "#dc7984") : "#324851",
  );

  // 3 Distinct Swing Postures: Overhead (Smash/Clear/Jump Smash), Side/Backhand Drive, Underhand Scoop (Drop/Lift)
  const phase = Math.sin(swing * Math.PI);
  const backhandSwing = swingType === "backhand" || swingType === "block";
  const overheadSwing = swingType === "smash" || swingType === "jump_smash" || swingType === "clear";
  const underhandSwing = swingType === "drop" || swingType === "serve";

  let hx = dir * (17 + phase * 6);
  let hy = -23 - phase * 9;
  if (backhandSwing) {
    hx = -dir * (16 + phase * 8);
    hy = -24 - phase * 4;
  } else if (overheadSwing) {
    hx = dir * (13 - phase * 4);
    hy = jumpPx > 4 ? -39 - phase * 6 : -31 - phase * 11;
  } else if (underhandSwing) {
    hx = dir * (18 + phase * 5);
    hy = -15 - phase * 7;
  }

  line(g, [-10 * dir, -28, -15 * dir, -23, -13 * dir, -17 + leg * 1.6], shade, 5.4);
  line(g, [-10 * dir, -28, -15 * dir, -23, -13 * dir, -18 + leg * 1.6], skin, 4.2);
  line(g, [10 * dir * (backhandSwing ? -0.4 : 1), -28, hx * 0.7, -21, hx, hy], shade, 5.7);
  line(g, [10 * dir * (backhandSwing ? -0.4 : 1), -28, hx * 0.7, -22, hx, hy - 0.6], skin, 4.4);
  line(g, [hx - 2 * dir, hy + 1, hx, hy - 0.5], "#f5e8c8", 3.7);

  // Torso (Rooftop male seats 0,3 = shirtless tanned skin! Female seats 1,2 = tank top!)
  g.save();
  g.translate(0, -32);
  const shirtless = rooftop && (i === 0 || i === 3);
  if (shirtless) {
    shape(g, "M-5 0Q-11 1-14 6L-11 11-9 10-9 18Q0 21 9 17L9 9 11 10 14 6Q11 0 6-1Z", skin);
    shape(g, "M-6 7Q0 9 6 7", shade);
    if (!front) {
      g.fillStyle = "#f5f4dc99";
      g.font = "bold 8px Arial";
      g.textAlign = "center";
      g.fillText(String((i % 2) + 1), 0, 14);
    }
  } else if (rooftop) {
    // Sleeveless tank top (áo ba lỗ)
    shape(g, "M-5 0Q-9 1-11 5L-9 18Q0 21 9 17L11 5Q9 0 6-1Z", gradient);
    shape(g, "M-4 0Q0 6 4 0Z", skin);
  } else {
    shape(g, "M-5 0Q-11 1-15 6L-12 11-9 10-9 18Q0 22 10 17L9 9 12 10 15 6Q11 0 6-1Z", gradient);
    shape(g, "M-8 16Q0 19 9 15L9 18Q0 21-8 18Z", light);
    shape(g, "M-5 0Q0 7 6 0L5-3-4-3Z", shade);
    if (front) shape(g, "M3 6l5-1-2 3-4 0Z", "#f4f6de");
    else {
      g.fillStyle = "#f5f4dc";
      g.font = "bold 9px Arial";
      g.textAlign = "center";
      g.fillText(String((i % 2) + 1), 0, 13);
    }
  }
  g.restore();

  if (i === 1 || i === 2) {
    oval(g, 9, -44, 5, 5, hair);
    shape(g, "M9-44Q19-43 15-34Q13-38 9-38Z", hair);
  }
  oval(g, -9, -41, 2.6, 3, skin);
  oval(g, 9, -41, 2.6, 3, skin);

  if (front) {
    oval(g, 0, -42, 10.5, 10.2, skin);
    shape(g, "M-10-41Q-13-49-6-54Q3-59 10-51Q13-47 10-41L7-47Q2-45-3-47Q-6-43-9-44Z", hair);
    shape(g, "M-10-47Q1-50 10-47L10-44Q1-47-10-44Z", light);
    oval(g, -4.2, -41.5, 0.95, 1.25, "#332c30");
    oval(g, 4.5, -41.8, 0.95, 1.25, "#332c30");
    line(g, [-5.8, -44, -3.1, -44.6], hair, 0.8);
    line(g, [3, -44.7, 6, -44.3], hair, 0.8);
    g.strokeStyle = shade;
    g.lineWidth = 0.95;
    g.stroke(getPath("M-1-37Q1-35 3-37"));
  } else {
    oval(g, 0, -43, 10.8, 10.6, hair);
    shape(g, "M-9-48Q-5-57 5-52Q-2-53-8-46Z", "#ffffff25");
    shape(g, "M-10-43Q0-40 10-45L10-42Q0-37-10-40Z", light);
    shape(g, "M-9-42l-6 3 2 1-2 3 7-5Z", base);
  }

  // Sweat drops when exhausted
  if (!rageActive && stamina <= 15) {
    const dropY = -47 + ((clock * 14) % 8);
    oval(g, -11, dropY, 1.6, 2.4, "#8ee8ff");
    oval(g, 11, dropY - 2, 1.4, 2.1, "#8ee8ff");
  }

  if (hasRacket) {
    const racketAngle = backhandSwing
      ? -dir * (0.9 + 2.2 * swing)
      : overheadSwing
        ? dir * (-0.3 + 2.5 * swing)
        : underhandSwing
          ? dir * (1.2 - 1.1 * swing)
          : dir * (0.74 + 1.8 * swing + leg * 0.07);
    drawRacket(g, hx, hy, racketAngle, lime ? "#cbef92" : "#ffc6bb");
  }

  if (swing > 0.05 && swing < 0.85 && backhandSwing) {
    g.strokeStyle = "#f4a4ebcc";
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(0, -28, 22, -Math.PI * 0.85, -Math.PI * 0.15);
    g.stroke();
  }

  if (serving && hasRacket) oval(g, -14 * dir, -16, 2.9, 2.1, "#ffedb0");

  const bubble = callout ?? (!hasRacket && own ? "NHẶT VỢT!" : undefined);
  if (bubble) {
    g.font = "bold 9px Arial";
    const bw = g.measureText(bubble).width + 12;
    g.fillStyle = !hasRacket ? "#ffe169" : "#eef7d8";
    g.beginPath();
    g.roundRect(-bw / 2, -88, bw, 15, 6);
    g.fill();
    g.fillStyle = "#182920";
    g.textAlign = "center";
    g.fillText(bubble, 0, -77);
  } else if (own) {
    g.fillStyle = "#193c31";
    g.beginPath();
    g.roundRect(-14, -69, 28, 12, 6);
    g.fill();
    g.fillStyle = "#eef9c6";
    g.font = "bold 8px Arial";
    g.textAlign = "center";
    g.fillText("BẠN", 0, -60);
  }

  // Animated green voice-chat wave indicator when player is speaking on mic
  if (speaking) {
    const waveR = 4 + Math.sin(clock * 14) * 1.5;
    const vx = own || bubble ? 20 : 0;
    const vy = own || bubble ? -64 : -66;
    oval(g, vx, vy, 3.2, 3.2, "#7df59e");
    g.strokeStyle = "#7df59ebb";
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(vx, vy, waveR + 2.5, -0.7, 0.7);
    g.stroke();
  }

  g.restore();
}

// LAYER 4: 2.5D Net OR Rooftop Clothesline full of colorful garments (+ Cat walking on line!)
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

  const ripple = now < rippleUntil ? Math.sin(now * 0.06) * 4 : 0;
  const sagBase = 9 + ripple;

  // Rope
  const midX = (leftTop.x + rightTop.x) * 0.5;
  const midY = (leftTop.y + rightTop.y) * 0.5 + sagBase;
  g.strokeStyle = "#e8d7be";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(leftTop.x, leftTop.y);
  g.quadraticCurveTo(midX, midY, rightTop.x, rightTop.y);
  g.stroke();

  // Laundry items hanging along the clothesline: shorts, tank top, T-shirts, underwear (quần sịp/lót), socks, towel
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
    const sway = Math.sin(clock * 2.2 + idx * 0.9) * 0.08 + (now < rippleUntil ? Math.sin(now * 0.04 + idx) * 0.15 : 0);
    const sc = clamp(ropeHeightPx / 38, 0.7, 1.35);

    g.save();
    g.translate(rx, ry);
    g.scale(sc, sc);
    g.rotate(sway);
    // Clothespin
    g.fillStyle = "#d9a066";
    g.fillRect(-1.5, -2.5, 3, 5);

    g.fillStyle = it.color;
    g.strokeStyle = "#00000028";
    g.lineWidth = 0.7;
    if (it.kind === "tee") {
      shape(g, "M-7 1L-11 5-8 8-6 6-6 17 6 17 6 6 8 8 11 5 7 1 3 1Q0 4-3 1Z", it.color);
    } else if (it.kind === "tank") {
      shape(g, "M-5 1L-6 16 6 16 5 1 3 1Q0 6-3 1Z", it.color);
    } else if (it.kind === "shorts") {
      shape(g, "M-7 1L7 1 8 13 2 13 0 8-2 13-8 13Z", it.color);
    } else if (it.kind === "briefs") {
      shape(g, "M-6 1L6 1 5 5 1 9-1 9-5 5Z", it.color);
    } else if (it.kind === "towel") {
      g.fillRect(-5, 1, 10, 15);
      g.strokeRect(-5, 1, 10, 15);
    } else {
      shape(g, "M-3 1L1 1 1 11 4 13 1 15-3 12Z", it.color);
    }
    g.restore();
  }

  // Posts (rust iron left + bamboo pole right)
  oval(g, leftBot.x + 1, leftBot.y, 4.5, 2, "#16202666");
  line(g, [leftBot.x, leftBot.y, leftTop.x, leftTop.y - 2], "#4e5359", 3.5);
  oval(g, rightBot.x + 1, rightBot.y, 4.5, 2, "#16202666");
  line(g, [rightBot.x, rightBot.y, rightTop.x, rightTop.y - 3], "#c2a868", 3.4);

  // Cat walking across the clothesline!
  if (catOnLineX !== null) {
    const u = clamp((catOnLineX + 0.02) / 1.04, 0, 1);
    const cx = (1 - u) * (1 - u) * leftTop.x + 2 * (1 - u) * u * midX + u * u * rightTop.x;
    const cy = (1 - u) * (1 - u) * leftTop.y + 2 * (1 - u) * u * midY + u * u * rightTop.y;
    drawCat(g, cx, cy, leftTop.scale * 0.95, clock, "walk", catDir, "#f4be7e");
  }
}

function drawLayer4Net(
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

  g.fillStyle = "#14352f4f";
  g.fillRect(leftBot.x, leftBot.y - 1, rightBot.x - leftBot.x, 4);

  const ripple = now < rippleUntil ? Math.sin(now * 0.06) * 3.5 : 0;
  const netTopY = leftTop.y;
  const netBotY = leftTop.y + (leftBot.y - leftTop.y) * 0.58;

  g.strokeStyle = "#c9ded38a";
  g.lineWidth = 0.8;
  const cols = 38;
  for (let i = 0; i <= cols; i++) {
    const t = i / cols;
    const x = leftTop.x + (rightTop.x - leftTop.x) * t;
    const sag = Math.sin(t * Math.PI) * (3 + ripple);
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
      y + (r === 0 ? 4 + ripple : 2),
      rightTop.x,
      y,
    );
    g.strokeStyle = r === 0 ? "#f5f2d9" : "#c9dfd388";
    g.lineWidth = r === 0 ? 2.8 : 0.85;
    g.stroke();
  }

  for (const [bot, top] of [
    [leftBot, leftTop],
    [rightBot, rightTop],
  ]) {
    oval(g, bot.x + 1, bot.y, 4.5, 2, "#164b3f88");
    line(g, [bot.x, bot.y, top.x, top.y - 2], "#364f4a", 3.6);
    oval(g, top.x, top.y - 2, 2.3, 1.6, "#f1d396");
  }
}

// LAYER 6: 3D Shuttlecock & Luminous Tapered 3D Ribbon Trail (batched for low draw calls)
function drawLuminousTrail(
  g: G,
  pts: { x: number; y: number; scale: number }[],
  shot: string,
) {
  if (pts.length < 2) return;
  const glowColor =
    shot === "jump_smash"
      ? "#ff9b3d"
      : shot === "smash"
        ? "#ffd75e"
        : shot === "backhand"
          ? "#f29ae9"
          : shot === "block"
            ? "#8ce8ff"
            : shot === "drive"
              ? "#c1ff7a"
              : "#e6ffd4";

  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  const total = pts.length - 1;
  const avgScale = (pts[0].scale + pts[total].scale) * 0.5;
  const isJump = shot === "jump_smash";

  // 3 tapered glow bands instead of per-segment stroke calls
  const bands = 3;
  for (let b = 0; b < bands; b++) {
    const i0 = Math.floor((b * total) / bands);
    const i1 = Math.min(total, Math.ceil(((b + 1) * total) / bands));
    if (i1 <= i0) continue;
    const fade = 1 - b / bands;
    g.globalAlpha = fade * (isJump ? 0.5 : 0.32);
    g.strokeStyle = glowColor;
    g.lineWidth = Math.max(0.9, (isJump ? 10 : 7) * fade * avgScale);
    g.beginPath();
    g.moveTo(pts[i0].x, pts[i0].y);
    for (let i = i0 + 1; i <= i1; i++) g.lineTo(pts[i].x, pts[i].y);
    g.stroke();
  }

  // Crisp bright inner core in a single stroke
  g.globalAlpha = 0.85;
  g.strokeStyle = "#fffef2";
  g.lineWidth = Math.max(0.8, (isJump ? 3.2 : 2.1) * avgScale);
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= total; i++) g.lineTo(pts[i].x, pts[i].y);
  g.stroke();
  g.restore();
}

function drawLayer6Shuttle(
  g: G,
  cam: Camera25D,
  m: Match | null,
  seat: number,
  now: number,
  clock: number,
) {
  if (m?.phase === "serve") return;
  const f = m?.flight;
  let pos3D: Point & { z: number };
  let origin: Point;
  let destination: Point;
  let shot = "clear";
  let hitStopActive = false;
  const trailPts: { x: number; y: number; scale: number }[] = [];

  if (f) {
    const anim = flightPosition(f, now);
    const loc = local(anim, seat);
    pos3D = { x: loc.x, y: loc.y, z: anim.height };
    origin = local(f.from, seat);
    destination = local(f.to, seat);
    shot = f.shot;
    hitStopActive = now < f.start;

    if (m?.phase === "flight" && !hitStopActive) {
      const steps = 11;
      for (let k = 0; k <= steps; k++) {
        const sampleT = Math.max(f.start, now - k * 18);
        const sp3 = flightPosition(f, sampleT);
        const sLoc = local(sp3, seat);
        trailPts.push(project({ x: sLoc.x, y: sLoc.y, z: sp3.height }, cam));
      }
    }
  } else {
    const t = (clock * 0.44) % 1;
    const rev = Math.floor(clock * 0.44) % 2;
    const a = rev ? { x: 0.72, y: 0.24 } : { x: 0.28, y: 0.76 };
    const b = rev ? { x: 0.28, y: 0.76 } : { x: 0.72, y: 0.24 };
    origin = a;
    destination = b;
    pos3D = {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: 0.04 + 0.16 * Math.sin(t * Math.PI),
    };
    for (let k = 0; k <= 9; k++) {
      const pt = Math.max(0, t - k * 0.02);
      trailPts.push(
        project(
          {
            x: a.x + (b.x - a.x) * pt,
            y: a.y + (b.y - a.y) * pt,
            z: 0.04 + 0.16 * Math.sin(pt * Math.PI),
          },
          cam,
        ),
      );
    }
  }

  drawLuminousTrail(g, trailPts, shot);

  const sp = project(pos3D, cam);
  const origP = project({ ...origin, z: 0.05 }, cam);
  const destP = project({ ...destination, z: 0 }, cam);
  const angle = Math.atan2(destP.y - origP.y, destP.x - origP.x);

  g.save();
  g.translate(sp.x, sp.y);
  const sc = sp.scale * 1.15;
  g.scale(sc, sc);
  g.rotate(angle);

  if (hitStopActive) {
    g.strokeStyle = shot === "block" ? "#a6f3ff" : "#ffe07d";
    g.lineWidth = 1.8;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      g.beginPath();
      g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      g.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
      g.stroke();
    }
  }

  shape(g, "M2-1.5-7-5Q-10-4-7-2.5Q-10-1-7 0Q-10 1.7-7 2.4Q-9 5-6 4.6L2 1.5Z", "#fdfae4");
  line(g, [-6, -2, 1, 0], "#b7cbb7", 0.8);
  line(g, [-6, 2, 1, 0], "#c2cec0", 0.8);
  oval(
    g,
    2.4,
    0,
    2.5,
    2.2,
    shot === "jump_smash" ? "#ffbe5c" : shot === "smash" ? "#ffe270" : "#ffe3a1",
  );
  g.restore();
}

// LAYER 7: Foreground leaves / sunset vignette / floating callouts
function drawLeafCluster(g: G, x: number, y: number, r: number, sway: number) {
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

function drawStaticAtmosphere(g: G, cam: Camera25D, theme: CourtTheme) {
  const { w, h } = cam;
  if (theme === "rooftop") {
    const glow = g.createRadialGradient(w * 0.78, 30, 10, w * 0.78, 30, w * 0.7);
    glow.addColorStop(0, "#ffbe6b20");
    glow.addColorStop(1, "#ffbe6b00");
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
  } else if (theme === "arena") {
    const vig = g.createRadialGradient(
      w * 0.5,
      h * 0.48,
      Math.min(w, h) * 0.36,
      w * 0.5,
      h * 0.48,
      Math.max(w, h) * 0.72,
    );
    vig.addColorStop(0, "#00000000");
    vig.addColorStop(1, "#090e0c6b");
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
  }
}

function drawDynamicForeground(
  g: G,
  cam: Camera25D,
  m: Match | null,
  seat: number,
  now: number,
  clock: number,
  theme: CourtTheme,
  renderPositions?: Point[],
) {
  const { w, h } = cam;
  if (theme === "garden") {
    const sway = Math.sin(clock * 1.1) * 4;
    drawLeafCluster(g, 14, 18, 28, sway);
    drawLeafCluster(g, w - 16, 22, 26, -sway * 0.8);
    drawLeafCluster(g, 10, h - 18, 22, sway * 0.6);
    drawLeafCluster(g, w - 12, h - 14, 24, -sway * 0.6);
  }

  if (m?.lastQuality && now < m.lastQuality.until) {
    const q = m.lastQuality;
    const qp = renderPositions?.[q.seat] ?? m.players[q.seat].pos;
    const progress = clamp((q.until - now) / 900, 0, 1);
    const p = project({ ...local(qp, seat), z: 0.22 }, cam);
    g.save();
    g.globalAlpha = Math.min(1, progress * 1.6);
    g.font = `italic 900 ${Math.round(14 * depthScale(local(qp, seat).y))}px Arial, sans-serif`;
    g.textAlign = "center";
    g.fillStyle = "#16241d";
    g.fillText(q.label, p.x + 1, p.y - (1 - progress) * 18 + 1);
    g.fillStyle = q.label.includes("SMASH") || q.label.includes("ĐẬP")
      ? "#ffd66b"
      : q.label.includes("VẤP") || q.label.includes("HỤT")
        ? "#ff9aa2"
        : q.label.includes("PHẢN")
          ? "#9ce8ff"
          : "#d4f993";
    g.fillText(q.label, p.x, p.y - (1 - progress) * 18);
    g.restore();
  }
}

type BgCacheEntry = {
  key: string;
  canvas: HTMLCanvasElement;
};
let bgCache: BgCacheEntry | null = null;

function getStaticLayer(
  w: number,
  h: number,
  dpr: number,
  theme: CourtTheme,
  format: MatchFormat,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const cw = Math.max(1, Math.round(w * dpr));
  const ch = Math.max(1, Math.round(h * dpr));
  const key = `${cw}x${ch}:${theme}:${format}`;
  if (bgCache && bgCache.key === key) return bgCache.canvas;

  const off = bgCache?.canvas ?? document.createElement("canvas");
  off.width = cw;
  off.height = ch;
  const og = off.getContext("2d", { alpha: false });
  if (!og) return null;

  og.setTransform(dpr, 0, 0, dpr, 0, 0);
  const staticCam = createCamera(w, h, 0, 0);
  drawLayer0Static(og, staticCam, theme);
  drawLayer1Static(og, staticCam, theme);
  drawLayer2Static(og, staticCam, theme, format);
  drawStaticAtmosphere(og, staticCam, theme);

  bgCache = { key, canvas: off };
  return off;
}

export function render(
  g: G,
  w: number,
  h: number,
  m: Match | null,
  seat: number,
  now: number,
  clock: number,
  themeOverride?: CourtTheme,
  formatOverride: MatchFormat = "2v2",
  speakingSeats?: boolean[],
  dpr = 1,
  smoothPositions?: Point[],
) {
  const theme: CourtTheme = themeOverride ?? m?.theme ?? "garden";
  const format: MatchFormat = m?.format ?? formatOverride;
  const f = m?.flight;

  let shakeX = 0;
  let shakeY = 0;
  if (f && (f.shot === "jump_smash" || f.shot === "smash") && now >= f.start - 20 && now < f.start + 130) {
    const mag = f.shot === "jump_smash" ? 4.8 : 2.6;
    shakeX = Math.sin(now * 0.37) * mag;
    shakeY = Math.cos(now * 0.43) * (mag * 0.75);
  }

  const cam = createCamera(w, h, shakeX, shakeY);
  const laughing = m?.lastEvent?.type === "stumble" && now < m.lastEvent.until;

  // Blit pre-cached static world (Layer 0 + Layer 1 static + Court lines + vignette) in 1 call!
  const cachedBg = getStaticLayer(w, h, dpr, theme, format);
  if (cachedBg) {
    if (shakeX !== 0 || shakeY !== 0) {
      g.fillStyle = theme === "rooftop" ? "#332c33" : theme === "arena" ? "#121917" : "#21503f";
      g.fillRect(0, 0, w, h);
    }
    g.drawImage(cachedBg, shakeX, shakeY, w, h);
  } else {
    drawLayer0Static(g, cam, theme);
    drawLayer1Static(g, cam, theme);
    drawLayer2Static(g, cam, theme, format);
    drawStaticAtmosphere(g, cam, theme);
  }

  // Compute Rooftop alternating Dog & Cat schedule (32s cycle)
  let dogPos: { x: number; y: number; walking: boolean; dir: 1 | -1 } | null = null;
  let catSidePos: { x: number; y: number; dir: 1 | -1 } | null = null;
  let catOnLineX: number | null = null;
  let catOnLineDir: 1 | -1 = -1;

  if (theme === "rooftop") {
    drawRooftopFlags(g, cam, clock);
    drawRooftopDynamic(g, cam, clock, !!laughing);

    const cyc = clock % 32;
    if (cyc < 11) {
      dogPos = { x: -0.26, y: 0.51, walking: false, dir: 1 };
      catSidePos = { x: 1.22, y: 0.5, dir: -1 };
    } else if (cyc < 16) {
      const p = (cyc - 11) / 5;
      dogPos = { x: -0.26 + 1.48 * p, y: 0.51, walking: true, dir: 1 };
      catSidePos = { x: 1.22, y: 0.5, dir: -1 };
    } else if (cyc < 27) {
      dogPos = { x: 1.22, y: 0.51, walking: false, dir: -1 };
      catSidePos = { x: 1.22, y: 0.46, dir: -1 };
    } else {
      const p = (cyc - 27) / 5;
      dogPos = { x: 1.22, y: 0.51, walking: false, dir: -1 };
      catOnLineX = 1.02 - 1.04 * p;
      catOnLineDir = -1;
    }
  }

  // Layer 2 dynamic overlays (serve box, target circle, timing ring, shuttle shadow)
  drawLayer2Dynamic(g, cam, m, seat, now, theme);

  const visibleSeats = m ? activeSeats(m) : format === "1v1" ? [0, 2] : [0, 1, 2, 3];

  if (m) {
    for (const i of visibleSeats) {
      if (m.players[i].droppedRacket) drawDroppedRacket(g, cam, m.players[i], seat, now);
    }
  }

  if (theme === "rooftop" && catSidePos) {
    const cp = project({ x: catSidePos.x, y: catSidePos.y, z: 0 }, cam);
    drawCat(g, cp.x, cp.y, cp.scale, clock, "sleep", catSidePos.dir);
  }
  if (theme === "rooftop" && dogPos && !dogPos.walking) {
    const dp = project({ x: dogPos.x, y: dogPos.y, z: 0 }, cam);
    drawDog(g, dp.x, dp.y, dp.scale, clock, false, dogPos.dir);
  }

  const previewHome =
    format === "1v1"
      ? [
          { x: 0.52, y: 0.77 },
          { x: 0.72, y: 0.83 },
          { x: 0.48, y: 0.25 },
          { x: 0.71, y: 0.33 },
        ]
      : [
          { x: 0.3, y: 0.73 },
          { x: 0.72, y: 0.83 },
          { x: 0.28, y: 0.22 },
          { x: 0.71, y: 0.33 },
        ];

  const athletes = visibleSeats
    .map((i) => {
      const pState = m?.players[i];
      const worldPos = pState
        ? (smoothPositions?.[i] ?? pState.pos)
        : {
            x: previewHome[i].x + 0.028 * Math.sin(clock * 1.5 + i * 2),
            y: previewHome[i].y + 0.02 * Math.cos(clock + i),
          };
      const locPos = local(worldPos, seat);
      const jumpZ = pState ? playerJumpZ(pState, now) : 0;
      const gp = project({ ...locPos, z: 0 }, cam);
      const jp = project({ ...locPos, z: jumpZ }, cam);
      const jumpPx = gp.y - jp.y;
      const running = pState ? Math.hypot(pState.vel.x, pState.vel.y) > 0.05 : true;
      const swing = pState
        ? clamp((now - pState.swingAt) / 280, 0, 1)
        : (Math.floor(clock * 0.44) % 2 ? (format === "1v1" ? 2 : 3) : 0) === i
          ? clamp(((clock * 0.44) % 1) * 3, 0, 1)
          : 0;
      const callout =
        pState?.callout && now < pState.callout.until ? pState.callout.text : undefined;
      return {
        i,
        locY: locPos.y,
        gp,
        jumpPx,
        running,
        swing: swing === 1 ? 0 : swing,
        swingType: pState?.swingType ?? "clear",
        dashing: pState ? now < pState.dashUntil : false,
        stumbling: pState ? now < pState.stumbleUntil : false,
        hasRacket: pState ? !pState.droppedRacket : true,
        rageActive: pState?.rageActive ?? false,
        rage: pState?.rage ?? 0,
        stamina: pState?.stamina ?? 100,
        speaking: !!speakingSeats?.[i],
        callout,
      };
    })
    .sort((a, b) => a.locY - b.locY);

  const drawOne = (v: (typeof athletes)[number]) =>
    drawAthlete(
      g,
      v.i,
      v.gp,
      v.jumpPx,
      team(v.i) !== team(seat),
      clock,
      v.running,
      v.swing,
      v.swingType,
      v.dashing,
      v.stumbling,
      v.hasRacket,
      v.rageActive,
      v.rage,
      v.stamina,
      !!m && v.i === seat,
      m?.phase === "serve" && m.server === v.i,
      theme === "rooftop",
      v.speaking,
      v.callout,
    );

  athletes.filter((v) => v.locY < 0.5).forEach(drawOne);

  if (theme === "rooftop" && dogPos && dogPos.walking) {
    const dp = project({ x: dogPos.x, y: dogPos.y, z: 0 }, cam);
    drawDog(g, dp.x, dp.y, dp.scale, clock, true, dogPos.dir);
  }

  drawLayer4Net(
    g,
    cam,
    theme,
    m?.netRippleUntil ?? 0,
    now,
    clock,
    catOnLineX,
    catOnLineDir,
  );

  athletes.filter((v) => v.locY >= 0.5).forEach(drawOne);

  drawLayer6Shuttle(g, cam, m, seat, now, clock);

  drawDynamicForeground(g, cam, m, seat, now, clock, theme, smoothPositions);

  void OVERHEAD_MIN_Z;
}
