import {
  clamp,
  flightPosition,
  local,
  type Match,
  type Point,
} from "../match";
import { project, type Camera25D } from "../projection";
import { oval, type G } from "./shared";

// Aerodynamic ribbon trail: razor-sharp at cork nose, widens softly into wake vortices
function drawAerodynamicTrail(
  g: G,
  pts: { x: number; y: number; scale: number }[],
  shot: string,
  speed: number,
  wear: number,
) {
  if (pts.length < 2) return;
  const glowColor =
    shot === "jump_smash"
      ? "#ff842b"
      : shot === "smash"
        ? "#ffd252"
        : shot === "backhand"
          ? "#f08ce8"
          : shot === "block"
            ? "#6be6ff"
            : shot === "drive"
              ? "#9dff6b"
              : "#e6ffd4";

  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  const total = pts.length - 1;
  const avgScale = (pts[0].scale + pts[total].scale) * 0.5;
  const fastBoost = clamp((speed - 0.35) / 0.65, 0, 1);
  const wearDim = 1 - clamp(wear / 100, 0, 1) * 0.25;

  // 3 tapered aerodynamic wake bands
  const bands = 3;
  for (let b = 0; b < bands; b++) {
    const i0 = Math.floor((b * total) / bands);
    const i1 = Math.min(total, Math.ceil(((b + 1) * total) / bands));
    if (i1 <= i0) continue;
    const fade = 1 - b / bands;
    g.globalAlpha = fade * (0.28 + fastBoost * 0.24) * wearDim;
    g.strokeStyle = glowColor;
    g.lineWidth = Math.max(0.85, (5.5 + fastBoost * 4.5) * fade * avgScale);
    g.beginPath();
    g.moveTo(pts[i0].x, pts[i0].y);
    for (let i = i0 + 1; i <= i1; i++) g.lineTo(pts[i].x, pts[i].y);
    g.stroke();
  }

  // Sharp inner white speed core
  g.globalAlpha = 0.88 * wearDim;
  g.strokeStyle = "#fffef4";
  g.lineWidth = Math.max(0.75, (1.6 + fastBoost * 1.4) * avgScale);
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= total; i++) g.lineTo(pts[i].x, pts[i].y);
  g.stroke();
  g.restore();
}

// 16-feather axially spinning shuttlecock (cork tip strictly forward along velocity tangent)
function drawSpinningShuttleBody(
  g: G,
  spinAngle: number,
  shot: string,
  wear: number,
  lowFx: boolean,
) {
  const ruffle = wear > 55 ? ((wear - 55) / 45) * 1.35 : 0;

  // 1. Back cone silhouette (subtle shadow depth inside skirt)
  g.fillStyle = "#dce3d6";
  g.strokeStyle = "#18231f";
  g.lineWidth = 1.15;
  g.beginPath();
  g.moveTo(1.2, -1.9);
  g.lineTo(-7.8, -5.6 - ruffle * 0.4);
  g.quadraticCurveTo(-9.2, 0, -7.8, 5.6 + ruffle * 0.4);
  g.lineTo(1.2, 1.9);
  g.closePath();
  g.fill();
  g.stroke();

  // 2. Spinning 16-feather quills (front arc visible feathers oscillating smoothly via sin(spinAngle))
  const featherCount = lowFx ? 6 : 8;
  for (let k = 0; k < featherCount; k++) {
    const theta = spinAngle + (k * Math.PI * 2) / featherCount;
    const zDepth = Math.cos(theta);
    if (zDepth < -0.25) continue;
    const sinT = Math.sin(theta);
    const tipY = sinT * (5.3 + (k % 2 === 0 ? ruffle * 0.7 : ruffle * 0.25));
    const baseY = sinT * 1.85;
    const tipX = -7.9 - zDepth * 0.8;

    // Bright feather vane
    g.strokeStyle = zDepth > 0.35 ? "#ffffff" : "#e3e8dc";
    g.lineWidth = zDepth > 0.35 ? 1.55 : 1.0;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(0.8, baseY);
    g.lineTo(tipX, tipY);
    g.stroke();

    // Quill spine
    g.strokeStyle = "#b5c2b6";
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(0.8, baseY);
    g.lineTo(tipX + 0.3, tipY);
    g.stroke();
  }

  // 3. Cross-stitch twine rings tying the 16 feathers together
  g.strokeStyle = "#91a394";
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(-2.5, -2.9);
  g.quadraticCurveTo(-3.3, 0, -2.5, 2.9);
  g.moveTo(-5.0, -4.1);
  g.quadraticCurveTo(-6.0, 0, -5.0, 4.1);
  g.stroke();

  // 4. Collar tape band (classic crimson BWF / amber Smash / fiery orange Jump Smash)
  const bandCol =
    shot === "jump_smash" ? "#ff7024" : shot === "smash" ? "#f2a93b" : "#d9414e";
  g.fillStyle = bandCol;
  g.beginPath();
  g.roundRect(0.25, -2.15, 1.55, 4.3, 0.5);
  g.fill();

  // 5. Shaded 3D cork hemisphere pointing strictly forward (+X)
  oval(g, 2.75, 0, 2.65, 2.3, "#16221e");
  oval(
    g,
    2.65,
    0,
    2.18,
    1.88,
    shot === "jump_smash" ? "#ffd27a" : shot === "smash" ? "#ffe68a" : "#fcf8ec",
  );
  oval(g, 2.35, 0.6, 1.4, 0.8, "#c8baa099");
  oval(g, 3.25, -0.55, 0.8, 0.5, "#ffffff");
}

// Drifting tiny white feather wisps shed during heavy smashes or worn shuttles
function drawShedFeathers(
  g: G,
  cam: Camera25D,
  from: Point,
  fromZ: number,
  now: number,
  start: number,
  count: number,
) {
  const age = (now - start) / 1000;
  if (age < 0 || age > 1.1) return;
  g.save();
  for (let i = 0; i < count; i++) {
    const driftX = (i % 2 === 0 ? 1 : -1) * (0.018 + age * 0.04) + Math.sin(age * 9 + i * 2) * 0.012;
    const driftY = (i - 0.5) * 0.018;
    const z = Math.max(0.01, fromZ - age * 0.14);
    const sp = project({ x: from.x + driftX, y: from.y + driftY, z }, cam);
    g.globalAlpha = clamp(1 - age / 1.1, 0, 1) * 0.78;
    g.save();
    g.translate(sp.x, sp.y);
    g.rotate(age * 5 + i * 1.4);
    oval(g, 0, 0, 2.8 * sp.scale, 1.1 * sp.scale, "#fbfaf0");
    g.restore();
  }
  g.restore();
}

export function drawLayer6Shuttle(
  g: G,
  cam: Camera25D,
  m: Match | null,
  seat: number,
  now: number,
  clock: number,
  lowFx = false,
) {
  if (m?.phase === "serve" || (m && !m.flight)) return;
  const f = m?.flight;
  let pos3D: Point & { z: number };
  let tanPrev3D: Point & { z: number };
  let tanNext3D: Point & { z: number };
  let origin: Point;
  let destination: Point;
  let shot = "clear";
  let speed = 0.45;
  let wear = m?.shuttleWear ?? 0;
  let hitStopActive = false;
  const trailPts: { x: number; y: number; scale: number }[] = [];

  if (f) {
    const anim = flightPosition(f, now);
    const loc = local(anim, seat);
    pos3D = { x: loc.x, y: loc.y, z: anim.height };
    origin = local(f.from, seat);
    destination = local(f.to, seat);
    shot = f.shot;
    speed = f.speed;
    wear = f.wear ?? wear;
    hitStopActive = now < f.start;

    const tA = Math.max(f.start, now - 16);
    const tB = Math.min(f.start + f.duration, tA + 28);
    const pA = flightPosition(f, tA);
    const pB = flightPosition(f, tB);
    const locA = local(pA, seat);
    const locB = local(pB, seat);
    tanPrev3D = { x: locA.x, y: locA.y, z: pA.height };
    tanNext3D = { x: locB.x, y: locB.y, z: pB.height };

    if (m?.phase === "flight" && !hitStopActive) {
      const earlyCatchup = now - f.start < 280;
      const steps = lowFx ? 8 : earlyCatchup ? 14 : 11;
      const stepMs = earlyCatchup ? 22 : 18;
      for (let k = 0; k <= steps; k++) {
        const sampleT = Math.max(f.start, now - k * stepMs);
        const sp3 = flightPosition(f, sampleT);
        const sLoc = local(sp3, seat);
        trailPts.push(project({ x: sLoc.x, y: sLoc.y, z: sp3.height }, cam));
      }
    }

    // Shed feather wisps on heavy smashes or worn shuttles!
    if (!lowFx && m?.phase === "flight" && (f.shot === "jump_smash" || f.shot === "smash" || wear >= 60)) {
      drawShedFeathers(
        g,
        cam,
        origin,
        f.fromZ,
        now,
        f.start,
        f.shot === "jump_smash" ? 3 : 2,
      );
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
    const tA = Math.max(0, t - 0.015);
    const tB = Math.min(1, t + 0.015);
    tanPrev3D = {
      x: a.x + (b.x - a.x) * tA,
      y: a.y + (b.y - a.y) * tA,
      z: 0.04 + 0.16 * Math.sin(tA * Math.PI),
    };
    tanNext3D = {
      x: a.x + (b.x - a.x) * tB,
      y: a.y + (b.y - a.y) * tB,
      z: 0.04 + 0.16 * Math.sin(tB * Math.PI),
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

  drawAerodynamicTrail(g, trailPts, shot, speed, wear);

  const sp = project(pos3D, cam);
  const spPrev = project(tanPrev3D, cam);
  const spNext = project(tanNext3D, cam);
  const tDx = spNext.x - spPrev.x;
  const tDy = spNext.y - spPrev.y;
  const tLen = Math.hypot(tDx, tDy);
  const origP = project({ ...origin, z: 0.05 }, cam);
  const destP = project({ ...destination, z: 0 }, cam);
  const angle = tLen > 0.2 ? Math.atan2(tDy, tDx) : Math.atan2(destP.y - origP.y, destP.x - origP.x);

  g.save();
  g.translate(sp.x, sp.y);
  const sc = sp.scale * 1.24;
  g.scale(sc, sc);
  g.rotate(angle);

  // Hit-stop kinetic impact burst rays
  if (hitStopActive) {
    g.strokeStyle = shot === "block" ? "#8cf3ff" : "#ffe07d";
    g.lineWidth = 1.9;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      g.beginPath();
      g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      g.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
      g.stroke();
    }
  }

  const spinAngle = clock * (14 + speed * 26);
  drawSpinningShuttleBody(g, spinAngle, shot, wear, lowFx);
  g.restore();

  // Quality/net-cord spark ring on the net tape
  if (f?.netCord && m?.phase === "flight") {
    const tNow = clamp((now - f.start) / f.duration, 0, 1);
    const tc = f.netCordT ?? 0.42;
    if (Math.abs(tNow - tc) < 0.14) {
      const ringT = 1 - Math.abs(tNow - tc) / 0.14;
      g.save();
      g.strokeStyle = "#fff5b8";
      g.globalAlpha = ringT * 0.85;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(sp.x, sp.y, (8 + (1 - ringT) * 16) * sp.scale, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }
}
