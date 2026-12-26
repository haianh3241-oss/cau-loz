import { clamp, type Point } from "../match";
import { getFootwearMeta, getRacketMeta, type PlayerProfile } from "../profile";
import {
  drawLimbChain,
  drawOutlinedShape,
  drawRacket,
  getCachedTextWidth,
  getPath,
  line,
  oval,
  shape,
  solveTwoBoneIK,
  type AthleteAnimState,
  type G,
} from "./shared";

/**
 * 5.5-head Athletic Proportions Badminton Athlete Renderer with simulated 3D Torso Yaw,
 * off-hand shuttle tracking during overhead wind-up, deep badminton lunges & Jump Smash arch-kick.
 * Preserves full Wardrobe support (club/polo/tank/sleeveless/shirtless, skirt/jogger, honeycomb sandals, etc.)
 */
export function drawAthlete(
  g: G,
  i: number,
  groundPt: { x: number; y: number; scale: number },
  jumpPx: number,
  front: boolean,
  clock: number,
  running: boolean,
  velLocal: Point,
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
  profile: PlayerProfile,
  callout?: string,
  landscapeShort = false,
  anim?: AthleteAnimState,
  lowFx = false,
  floorReflect = false,
) {
  const lime = i < 2;
  const teamCol = lime ? "#b8f26b" : "#f596c7";
  const base = profile.shirtColor || (lime ? "#9cd467" : "#f1959b");
  const skin = ["#dfab80", "#b87d5c", "#e4b086", "#bc8967"][i % 4];
  const shade = ["#b57e5a", "#8d5c45", "#b27856", "#95684d"][i % 4];
  const hair = ["#32272c", "#26222a", "#5c392b", "#242029"][i % 4];
  const outline = "#141d1b";

  const vx = anim ? anim.smoothVx : velLocal.x;
  const vy = anim ? anim.smoothVy : velLocal.y;
  const speed = Math.hypot(vx, vy);
  const isMoving = running && speed > 0.035;
  const dir = front ? -1 : 1;
  // Slightly taller athletic scale so 5.5-head silhouette commands strong broadcast court presence
  const s = landscapeShort
    ? clamp(Math.max(0.7, groundPt.scale) * 1.24, 0.84, 1.5)
    : Math.max(0.76, groundPt.scale) * 1.18;

  const fwMeta = getFootwearMeta(profile.footwear);
  const rkMeta = getRacketMeta(profile.racket);

  g.save();
  g.translate(groundPt.x, groundPt.y);
  g.scale(s, s);

  // Subtle BWF court floor specular mirror reflection beneath shoes (Ultra / Arena!)
  if (floorReflect && !lowFx && !stumbling) {
    g.save();
    g.globalAlpha = 0.14 * clamp(1 - jumpPx / 110, 0.3, 1);
    g.scale(1, -0.46);
    g.translate(0, -10);
    oval(g, 0, -24, 8.5, 16, profile.shirtStyle === "shirtless" ? skin : base);
    oval(g, 0, -11, 7, 10, profile.bottomColor || "#2c3d45");
    g.restore();
  }

  // Ground contact AO shadow
  const shadowShrink = clamp(1 - jumpPx / 130, 0.52, 1);
  oval(g, 2, 1.5, 15.5 * shadowShrink, 4.8 * shadowShrink, "#0e292478");
  oval(g, 0.5, 0.5, 9 * shadowShrink, 2.8 * shadowShrink, "#08171455");

  // Court shoe squeak dust / dash friction wisps
  if ((isMoving && speed > 0.16) || dashing) {
    const ux = speed > 0.01 ? -vx / speed : 0;
    const uy = speed > 0.01 ? -vy / speed : 1;
    const pPhase = (clock * 9.5 + i) % 1;
    oval(
      g,
      ux * (9 + pPhase * 13),
      uy * (3.5 + pPhase * 4.5) - pPhase * 2.5,
      3.4 * (1 - pPhase * 0.5),
      1.8 * (1 - pPhase * 0.5),
      rooftop ? "#d8c8be66" : "#e3f5df66",
    );
    if (dashing && !lowFx) {
      oval(
        g,
        ux * (15 + pPhase * 10) + 3,
        uy * (5 + pPhase * 4) - 1.5,
        2.6 * (1 - pPhase * 0.5),
        1.5 * (1 - pPhase * 0.5),
        rooftop ? "#ffdcb044" : "#fff5b855",
      );
    }
  }

  // Ground indicator ring (Rage / Own / Teammate)
  if (rageActive || rage >= 100) {
    const pulse = 1 + 0.1 * Math.sin(clock * 9 + i);
    g.beginPath();
    g.ellipse(0, 0, 20.5 * pulse, 7.0 * pulse, 0, 0, Math.PI * 2);
    g.strokeStyle = "#ffd66b";
    g.lineWidth = 2.4;
    g.stroke();
  } else if (own) {
    g.beginPath();
    g.ellipse(0, 0, 17.5, 6.0, 0, 0, Math.PI * 2);
    g.strokeStyle = "#eef9aa";
    g.lineWidth = 1.9;
    g.stroke();
  } else {
    g.beginPath();
    g.ellipse(0, 0, 14.8, 4.9, 0, 0, Math.PI * 2);
    g.strokeStyle = lime ? "#b8f26b60" : "#f596c760";
    g.lineWidth = 1.3;
    g.stroke();
  }

  if (own && isMoving) {
    const ang = Math.atan2(vy * 0.55, vx);
    const px = Math.cos(ang) * 20;
    const py = Math.sin(ang) * 8;
    g.save();
    g.translate(px, py);
    g.rotate(ang);
    g.fillStyle = "#eef9aa";
    g.beginPath();
    g.moveTo(4.2, 0);
    g.lineTo(-1.8, -2.8);
    g.lineTo(-1.8, 2.8);
    g.closePath();
    g.fill();
    g.restore();
  }

  // Compact player stamina bar below feet
  if (own) {
    const stPct = clamp(stamina / 100, 0, 1);
    g.fillStyle = "#0b1411dc";
    g.beginPath();
    g.roundRect(-13.5, 7.5, 27, 3.6, 2);
    g.fill();
    g.fillStyle = stPct < 0.1 ? "#ff6868" : stPct <= 0.2 ? "#ffad5c" : rageActive ? "#ffd66b" : "#67e8c3";
    g.beginPath();
    g.roundRect(-13, 8, 26 * stPct, 2.6, 1.4);
    g.fill();
  }

  // Continuous stride + biomechanical state params
  const t = anim ? anim.stridePhase : clock * (isMoving ? 12 : 2) + i * 1.4;
  const isSideMove = isMoving && Math.abs(vx) > Math.abs(vy) * 1.15 && !dashing;
  const phase = Math.sin(swing * Math.PI);
  const backhandSwing = swingType === "backhand" || swingType === "block";
  const overheadSwing = swingType === "smash" || swingType === "jump_smash" || swingType === "clear";
  const underhandSwing = swingType === "drop" || swingType === "serve";

  const isPanting = stamina < 20 && !isMoving && !dashing && swing === 0 && !stumbling && jumpPx <= 2;
  const pant = anim ? anim.pantBlend : isPanting ? 1 : 0;
  const breath = Math.sin(clock * 9.0) * pant;

  // 3D-style shoulder/torso yaw coil during wind-up -> whip strike
  const coilYaw =
    overheadSwing && swing > 0
      ? swing < 0.38
        ? (swing / 0.38) * -0.22 // Coil back sideways
        : -0.22 + ((swing - 0.38) / 0.62) * 0.42 // Whip forward through contact
      : backhandSwing && swing > 0
        ? Math.sin(swing * Math.PI) * -0.24
        : 0;

  const swingLean = swing > 0 ? dir * phase * (backhandSwing ? -0.11 : 0.14) : 0;
  const baseLean = anim ? anim.smoothLean : clamp(vx * 0.24, -0.22, 0.22);
  const leanAngle = clamp(baseLean + (dashing ? dir * 0.14 : 0) + swingLean, -0.28, 0.28);

  // Higher athletic hip height (5.5-head proportions: longer powerful legs!)
  const crouch =
    (dashing ? 5.2 : jumpPx > 4 ? -1.8 : serving && swing === 0 ? 2.6 : isMoving ? 1.8 : 0.6) * (1 - pant) +
    (5.8 + breath * 0.6) * pant;
  const bounce =
    (dashing ? 0.3 : isMoving ? Math.abs(Math.sin(t)) * 2.4 : Math.abs(Math.sin(t)) * 0.55) * (1 - pant) +
    Math.abs(breath) * 0.6 * pant;

  const pelvisX = leanAngle * 6.0;
  const pelvisY = -23.5 - bounce + crouch;
  const squashVal = anim ? anim.squash : 0;
  const scaleX = 1 - squashVal * 0.4;
  const scaleY = 1 + squashVal * 0.55;

  if (stumbling) {
    g.save();
    g.translate(0, -6);
    g.rotate(dir * 1.25);
    oval(g, -7, 0, 14.5, 6.2, outline);
    oval(g, -7, 0, 13.2, 5.2, profile.shirtStyle === "shirtless" ? skin : base);
    shape(g, "M-13-4Q-20-5-24 2L-18 6Z", profile.bottomColor || "#324851");
    oval(g, 8.5, -1, 7.6, 7.2, outline);
    oval(g, 8.5, -1, 6.6, 6.2, skin);
    for (let k = 0; k < 3; k++) {
      const a = clock * 7 + (k * Math.PI * 2) / 3;
      oval(g, 8.5 + Math.cos(a) * 9.5, -9 + Math.sin(a) * 3.8, 1.9, 1.9, "#ffe169");
    }
    g.restore();
  } else {
    g.save();
    g.translate(0, -jumpPx / s);
    g.scale(scaleX, scaleY);

    if (dashing) {
      line(g, [-15, -3, -30, 0], "#e6f8c8b0", 2.0);
      line(g, [14, -5, 29, -1], "#e6f8c8b0", 1.8);
    }

    // 1. TWO-BONE IK ATHLETIC LEGS (longer femur + tibia, deep lunge, Jump-Smash arch-kick!)
    const hipRot = leanAngle * 0.65;
    const cosH = Math.cos(hipRot);
    const sinH = Math.sin(hipRot);
    const lateralBend = isSideMove && Math.abs(vx) > 0.08 ? -Math.sign(vx) : 0;
    const kneePoints: Point[] = [
      { x: -5.5, y: -12 },
      { x: 5.5, y: -12 },
    ];

    for (let legIdx = 0; legIdx < 2; legIdx++) {
      const k = legIdx === 0 ? -1 : 1;
      const hipX = pelvisX + cosH * (5.0 * k);
      const hipY = pelvisY + sinH * (5.0 * k) + 1.0;

      const phaseK = k === -1 ? t : t + Math.PI;
      let footTx: number;
      let footTy: number;

      if (jumpPx > 5) {
        // Jump Smash Arch-Kick: legs tuck behind cleanly then snap forward!
        const tuck = clamp(jumpPx / 26, 0, 1);
        footTx = 5.4 * k + k * (1.8 + tuck * 2.2);
        footTy = k === -1 ? -6.5 - tuck * 3.5 : -2.2 - tuck * 2.5;
      } else if (dashing) {
        // Deep Badminton Lunge: lead leg wide planted, rear leg trailing heel!
        const isLead = k === (dir > 0 ? 1 : -1);
        footTx = isLead ? dir * 13.5 : -dir * 10.5;
        footTy = isLead ? -0.4 : -2.4;
      } else if (pant > 0.5 && !isMoving) {
        footTx = 6.8 * k;
        footTy = 0;
      } else if (isSideMove) {
        const slide = Math.sin(phaseK) * 7.6;
        const lift = Math.max(0, Math.cos(phaseK)) * 4.2;
        footTx = 5.4 * k + slide;
        footTy = -lift;
      } else {
        const stepX = Math.sin(phaseK) * (isMoving ? 5.2 : 0.45);
        const liftY = Math.max(0, Math.cos(phaseK)) * (isMoving ? 5.6 : 0.2);
        footTx = 5.3 * k + stepX * (front ? -0.68 : 0.68);
        footTy = -liftY;
      }

      const bendSign = lateralBend !== 0 ? lateralBend : k === -1 ? 0.85 : -0.85;
      const legIK = solveTwoBoneIK(hipX, hipY, footTx, footTy, 12.6, 12.4, bendSign);
      kneePoints[legIdx] = { x: legIK.jx, y: legIK.jy };

      // Tapered thigh & calf muscular contour
      drawLimbChain(g, [hipX, hipY, legIK.jx, legIK.jy, legIK.ex, legIK.ey - 1.2], 5.6, outline, shade, skin, lowFx);
      // Calf definition dot/highlight
      if (!lowFx) {
        const mx = (legIK.jx + legIK.ex) * 0.5;
        const my = (legIK.jy + legIK.ey) * 0.5;
        oval(g, mx, my, 2.3, 3.0, shade + "44");
      }

      const footAngle = Math.atan2(legIK.ey - legIK.jy, legIK.ex - legIK.jx) - Math.PI * 0.5;

      // Footwear (full Wardrobe support: Pro gum-sole badminton shoes, honeycomb, flipflop, barefoot!)
      if (fwMeta.kind === "barefoot") {
        oval(g, legIK.ex, legIK.ey + 0.5, 3.8, 5.0, outline);
        oval(g, legIK.ex, legIK.ey + 0.5, 2.9, 4.1, skin);
      } else if (fwMeta.kind === "honeycomb") {
        g.save();
        g.translate(legIK.ex, legIK.ey + 0.6);
        g.rotate(k * 0.14 + footAngle * 0.35);
        oval(g, 0, 0, 4.5, 5.8, outline);
        oval(g, 0, 0, 3.6, 4.9, fwMeta.base);
        oval(g, 0, -0.5, 2.3, 2.9, skin);
        oval(g, -1.1, 1.9, 0.7, 0.7, fwMeta.accent);
        oval(g, 1.1, 1.9, 0.7, 0.7, fwMeta.accent);
        g.restore();
      } else if (fwMeta.kind === "flipflop") {
        g.save();
        g.translate(legIK.ex, legIK.ey + 0.6);
        g.rotate(k * 0.14 + footAngle * 0.35);
        oval(g, 0, 0.2, 4.3, 5.7, outline);
        oval(g, 0, 0.2, 3.4, 4.8, fwMeta.base);
        oval(g, 0, -0.6, 2.3, 2.9, skin);
        line(g, [-2.0, -0.8, 0, -3.1, 2.0, -0.8], fwMeta.accent, 1.35);
        g.restore();
      } else {
        // Athletic mid-calf crew sock with crisp collar stripe
        const sockX = legIK.jx + (legIK.ex - legIK.jx) * 0.52;
        const sockY = legIK.jy + (legIK.ey - legIK.jy) * 0.52;
        line(g, [sockX, sockY, legIK.ex, legIK.ey], outline, 5.8);
        line(g, [sockX, sockY, legIK.ex, legIK.ey], "#f1f5ec", 3.9);
        line(g, [sockX - 1.8, sockY, sockX + 1.8, sockY], fwMeta.accent, 1.2);
        // Pro gum-sole badminton court shoe
        g.save();
        g.translate(legIK.ex, legIK.ey + 0.8);
        g.rotate(k * 0.14 + footAngle * 0.35);
        oval(g, 0.2, 0.6, 4.6, 6.2, outline);
        oval(g, 0.3, 1.0, 3.7, 4.8, "#c9975a"); // Classic gum-rubber court sole!
        oval(g, -0.1, -0.4, 3.6, 4.8, fwMeta.base);
        line(g, [-2.0, 0.8, 2.0, 0.8], fwMeta.accent, 1.7);
        g.restore();
      }
    }

    // 2. PELVIS + V-TAPER ATHLETIC TORSO (simulated 3D coilYaw compression!)
    g.save();
    g.translate(pelvisX, pelvisY);
    g.rotate(leanAngle);

    const cosL = Math.cos(-leanAngle);
    const sinL = Math.sin(-leanAngle);
    const toPelvisLocal = (pt: Point): Point => {
      const dx = pt.x - pelvisX;
      const dy = pt.y - pelvisY;
      return { x: dx * cosL - dy * sinL, y: dx * sinL + dy * cosL };
    };
    const offKneePt = toPelvisLocal(kneePoints[dir < 0 ? 1 : 0]);
    const rkKneePt = toPelvisLocal(kneePoints[dir < 0 ? 0 : 1]);

    // Athletic shorts / pleated badminton skirt / joggers
    const bCol = profile.bottomColor || "#2c3d45";
    if (profile.bottomStyle === "skirt") {
      drawOutlinedShape(g, "M-9.2-1.5Q0-5.2 9.2-1.5L14.8 11.2Q0 14.0-14.8 11.2Z", bCol, outline, 2.0);
      line(g, [-7.5, 9.8, -9.2, 0], "#ffffff35", 1);
      line(g, [7.5, 9.8, 9.2, 0], "#ffffff35", 1);
      line(g, [0, 11.5, 0, -0.5], "#00000028", 1);
    } else if (profile.bottomStyle === "jogger") {
      drawOutlinedShape(g, "M-9.2-1.5Q0-5.0 9.2-1.5L10.6 13.8 3.6 14.8 0 6.5-3.6 14.8-10.6 13.8Z", bCol, outline, 2.0);
    } else {
      drawOutlinedShape(g, "M-9.2-1.5Q0-5.0 9.2-1.5L11.6 9.5 3.8 10.6 0 4.8-3.8 10.6-11.6 9.5Z", bCol, outline, 2.0);
      if (profile.bottomStyle === "stripe") {
        line(g, [-9.8, -0.5, -11.4, 8.6], "#f6f8f0cc", 1.7);
        line(g, [9.8, -0.5, 11.4, 8.6], "#f6f8f0cc", 1.7);
      }
    }

    const torsoHunchY = pant * (2.2 + breath * 0.85);
    const torsoWidthScale = 1 - Math.abs(coilYaw) * 0.42;
    const torsoTwist = coilYaw * 14 * dir;
    const offShX = -11.8 * dir * torsoWidthScale + torsoTwist * 0.45;
    const offShY = -17.5 + torsoHunchY;
    const rkShX = 11.8 * dir * torsoWidthScale - torsoTwist * 0.55;
    const rkShY = -17.5 + torsoHunchY;

    // Off-arm biomechanics: points straight UP toward shuttle during overhead wind-up!
    const armPump = isMoving && swing === 0 ? Math.cos(t) * 4.5 : 0;
    let baseOffHandX = -13.8 * dir;
    let baseOffHandY = -5.5 - armPump;
    if (overheadSwing && swing > 0) {
      if (swing < 0.38) {
        const ct = swing / 0.38;
        baseOffHandX = -dir * (13 - ct * 4.5);
        baseOffHandY = -8 - ct * 21.5; // High pointing non-racket guide arm!
      } else {
        const st = (swing - 0.38) / 0.62;
        baseOffHandX = -dir * (8.5 - st * 11.5);
        baseOffHandY = -29.5 + st * 24; // Tuck sharply across ribs for angular momentum!
      }
    }
    const offHandX = baseOffHandX * (1 - pant) + offKneePt.x * pant;
    const offHandY = baseOffHandY * (1 - pant) + (offKneePt.y - 0.5) * pant;
    const offArmIK = solveTwoBoneIK(offShX, offShY, offHandX, offHandY, 9.6, 9.2, dir);

    // Racket arm whip strike + panting knee brace
    let wristX = dir * (16.5 + phase * 3.5);
    let wristY = -9.5 - phase * 7.5 + armPump * 0.3;
    if (backhandSwing && swing > 0) {
      wristX = dir * (5 - phase * 19.5);
      wristY = -16.5 - phase * 3.5;
    } else if (overheadSwing && swing > 0) {
      const preT = swing < 0.35 ? swing / 0.35 : 0;
      const strikeT = swing >= 0.35 ? (swing - 0.35) / 0.65 : 0;
      if (swing < 0.35) {
        wristX = dir * (14.5 - preT * 7.5);
        wristY = -15.5 - preT * 14.5;
      } else {
        wristX = dir * (7 + Math.sin(strikeT * Math.PI) * 7.2);
        wristY = -30.0 + strikeT * 23.0;
      }
    } else if (underhandSwing && swing > 0) {
      wristX = dir * (17.5 + phase * 3.5);
      wristY = -3.0 - phase * 6.5;
    }
    wristX = wristX * (1 - pant) + rkKneePt.x * pant;
    wristY = wristY * (1 - pant) + (rkKneePt.y - 0.5) * pant;

    const rkBend = overheadSwing && swing > 0 ? dir : backhandSwing && swing > 0 ? -dir : dir;
    const rkArmIK = solveTwoBoneIK(rkShX, rkShY, wristX, wristY, 9.8, 9.6, rkBend);

    const drawOffArm = () => {
      drawLimbChain(g, [offShX, offShY, offArmIK.jx, offArmIK.jy, offArmIK.ex, offArmIK.ey], 4.8, outline, shade, skin, lowFx);
      oval(g, offArmIK.ex, offArmIK.ey, 2.0, 2.0, skin);
    };

    const racketAngle =
      pant > 0.45
        ? dir * (2.62 + breath * 0.05)
        : backhandSwing && swing > 0
          ? -dir * (0.9 + 2.15 * swing)
          : overheadSwing && swing > 0
            ? swing < 0.35
              ? dir * (0.25 - (swing / 0.35) * 1.15)
              : dir * (-0.9 + ((swing - 0.35) / 0.65) * 2.95)
            : underhandSwing && swing > 0
              ? dir * (1.28 - 1.15 * swing)
              : dir * (0.72 + 1.45 * swing + (isMoving ? Math.sin(t) * 0.08 : 0));

    const drawRacketArmAndRacket = () => {
      drawLimbChain(g, [rkShX, rkShY, rkArmIK.jx, rkArmIK.jy, rkArmIK.ex, rkArmIK.ey], 5.0, outline, shade, skin, lowFx);
      // Pro wristband
      line(g, [rkArmIK.ex - 1.6 * dir, rkArmIK.ey + 0.9, rkArmIK.ex, rkArmIK.ey - 0.4], "#f5f4e6", 3.4);
      if (hasRacket) {
        drawRacket(g, rkArmIK.ex, rkArmIK.ey, racketAngle, rkMeta.frame, rkMeta.grip);
      }
    };

    const drawTorsoLayer = () => {
      g.save();
      g.translate(0, -21.5 + torsoHunchY);
      g.scale(torsoWidthScale, 1);

      // Strong neck bridge
      oval(g, 0, -2.2, 3.4, 4.2, outline);
      oval(g, 0, -2.2, 2.6, 3.6, skin);

      if (profile.shirtStyle === "shirtless") {
        drawOutlinedShape(g, "M-5.2-1Q-11.5 0-14.5 5.5L-11.8 11.2-9.5 10.2-8.2 21.5Q0 23.8 8.2 21.5L9.5 10.2 11.8 11.2 14.5 5.5Q11.5 0 5.2-1Z", skin, outline, 2.0);
        shape(g, "M-6.2 8.5Q0 10.5 6.2 8.5", shade);
        if (!front) {
          g.fillStyle = "#f8f9e4cc";
          g.font = "900 9px Arial";
          g.textAlign = "center";
          g.fillText(String((i % 2) + 1), 0, 17);
        }
      } else if (profile.shirtStyle === "tank") {
        drawOutlinedShape(g, "M-5.2-1Q-9.2 0.5-11 5.5L-8.4 21.5Q0 23.8 8.4 21.5L11 5.5Q9.2 0.5 5.2-1Z", base, outline, 2.0);
        shape(g, "M-4.2-1Q0 6.5 4.2-1Z", skin);
      } else if (profile.shirtStyle === "sleeveless") {
        drawOutlinedShape(g, "M-6.2-1Q-10.2 0.5-11.5 6.5L-8.4 21.5Q0 23.8 8.4 21.5L11.5 6.5Q10.2 0.5 6.2-1Z", base, outline, 2.0);
        line(g, [-7.5, 0.5, -9.2, 8.2], "#ffffffb0", 1.5);
        line(g, [7.5, 0.5, 9.2, 8.2], "#ffffffb0", 1.5);
        shape(g, "M-4.2-1Q0 6.5 4.2-1Z", skin);
      } else if (profile.shirtStyle === "polo") {
        drawOutlinedShape(g, "M-5.2-1Q-12 0.5-15.5 6.2L-12.5 11.4-9.8 10.4-8.4 21.8Q0 24.4 8.4 21.8L9.8 10.4 12.5 11.4 15.5 6.2Q12 0.5 5.2-1Z", base, outline, 2.0);
        shape(g, "M-5.8-1.5L-2 4.2 0 1 2 4.2 5.8-1.5Z", "#ffffffdd");
        if (front) line(g, [0, 2, 0, 9.5], "#00000055", 1.2);
      } else {
        // Pro V-taper BWF jersey with crisp diagonal athletic side panel shading
        drawOutlinedShape(g, "M-5.2-1Q-12 0.5-15.5 6.2L-12.5 11.4-9.8 10.4-8.4 21.8Q0 24.4 8.4 21.8L9.8 10.4 12.5 11.4 15.5 6.2Q12 0.5 5.2-1Z", base, outline, 2.0);
        shape(g, "M-8.2 14.5L-5.2 1.2-2.2 21.5-8.2 21.5Z", "#0000001c");
        shape(g, "M8.2 14.5L5.2 1.2 2.2 21.5 8.2 21.5Z", "#ffffff28");
        shape(g, "M-4.6-1Q0 6.5 4.6-1L4-3.2-4-3.2Z", "#1c2824");
        if (front) {
          shape(g, "M3.2 7l5-1-2 3-3.8 0Z", "#f4f6de");
        } else {
          g.fillStyle = "#f9fbf2";
          g.font = "900 9.5px Arial";
          g.textAlign = "center";
          g.fillText(String((i % 2) + 1), 0, 15.5);
        }
      }
      g.restore();
    };

    const racketInFront = pant > 0.35 || (backhandSwing && swing > 0 ? front : front || overheadSwing);
    if (pant > 0.35) {
      drawTorsoLayer();
      drawOffArm();
      drawRacketArmAndRacket();
    } else {
      drawOffArm();
      if (racketInFront) {
        drawTorsoLayer();
        drawRacketArmAndRacket();
      } else {
        drawRacketArmAndRacket();
        drawTorsoLayer();
      }
    }

    // 3. ATHLETIC 5.5-HEAD SCALED HEAD (smaller, sharper jawline, dynamic hair/headband ribbons)
    const hairDrag = clamp(-vx * 11, -4.5, 4.5);
    g.save();
    g.translate(0, -30.5 + torsoHunchY * 1.15);
    g.rotate(-leanAngle * 0.32 + breath * 0.04);

    if (i === 1 || i === 2) {
      g.save();
      g.translate(6.6, -1.8);
      g.rotate(hairDrag * 0.08 + Math.sin(t) * 0.06);
      oval(g, 0, 0, 4.2, 4.2, outline);
      oval(g, 0, 0, 3.4, 3.4, hair);
      drawOutlinedShape(g, "M0 0Q8.5 1.2 4.8 9.2Q3.2 5 0 4.5Z", hair, outline, 1.5);
      g.restore();
    }

    // Ears
    oval(g, -6.9, 0.2, 2.2, 2.7, outline);
    oval(g, -6.9, 0.2, 1.5, 2.0, skin);
    oval(g, 6.9, 0.2, 2.2, 2.7, outline);
    oval(g, 6.9, 0.2, 1.5, 2.0, skin);

    if (front) {
      oval(g, 0, -0.4, 7.6, 8.2, outline);
      oval(g, 0, -0.4, 6.7, 7.3, skin);
      // Athletic sculpted hair
      drawOutlinedShape(g, "M-7.2-0.5Q-9.2-6.8-4.2-9.8Q2.5-13.2 7.5-7.2Q9.4-4.2 7.2-0.5L5.0-4.6Q1.2-2.6-2.5-4.5Q-4.5-1.5-6.6-2.2Z", hair, outline, 1.5);
      // Team headband
      shape(g, "M-7.0-4.6Q0.5-6.8 7.0-4.6L7.0-2.4Q0.5-4.6-7.0-2.4Z", teamCol);
      // Sharp athletic eyes & determined brows
      oval(g, -2.8, 0.2, 0.9, 1.1, "#221b1f");
      oval(g, 2.9, 0.1, 0.9, 1.1, "#221b1f");
      line(g, [-4.3, -1.9, -1.8, -2.3], hair, 0.85);
      line(g, [1.8, -2.3, 4.4, -1.9], hair, 0.85);
      if (stamina <= 20) {
        oval(g, 0.5, 3.8 + Math.max(0, breath) * 0.7, 1.9, 1.3 + Math.max(0, breath) * 0.6, "#82313b");
      } else {
        g.strokeStyle = shade;
        g.lineWidth = 0.9;
        g.stroke(getPath("M-1.2 3.8Q0.2 4.8 1.6 3.8"));
      }
    } else {
      oval(g, 0, -1.1, 7.8, 8.4, outline);
      oval(g, 0, -1.1, 6.9, 7.5, hair);
      shape(g, "M-6.4-5.2Q-3.4-11.2 3.6-8.2Q-1.2-8.8-5.6-3.2Z", "#ffffff28");
      shape(g, "M-7.0-1.2Q0 1.4 7.0-2.8L7.0-0.6Q0 3.6-7.0 1.0Z", teamCol);
      // Trailing headband ribbons flying in motion!
      g.save();
      g.translate(-6.5, -0.4);
      g.rotate(hairDrag * 0.1 + Math.sin(t) * 0.09);
      shape(g, "M0 0l-6.2 2.4 1.8 1.2-2.2 2.8 7.2-4.6Z", teamCol);
      g.restore();
    }

    // Sweat drops (<20% stamina)
    if (stamina <= 20) {
      const dropY = -3.8 + ((clock * 14) % 8);
      const dropScale = pant > 0.3 ? 1.3 : 1.0;
      oval(g, -8.2, dropY, 1.4 * dropScale, 2.2 * dropScale, "#8ee8ff");
      oval(g, 8.2, dropY - 2.0, 1.3 * dropScale, 2.0 * dropScale, "#8ee8ff");
    }

    // Panting breath puffs
    if (pant > 0.4 && breath > 0.08) {
      const puffR = 1.5 + breath * 2.0;
      oval(g, 4.5 * (front ? 1 : -1), 4 + breath * 2.6, puffR, puffR * 0.7, "#eef8ff88");
      oval(g, 8.2 * (front ? 1 : -1), 6 + breath * 3.5, puffR * 0.7, puffR * 0.5, "#eef8ff55");
    }
    g.restore();

    // Dynamic racket swing slash ribbon + shockwave impact ring
    if (swing > 0.04 && swing < 0.85) {
      g.save();
      const arcStart = backhandSwing ? -Math.PI * 0.96 : -Math.PI * 0.84;
      const arcSweep = swing * Math.PI * 0.82;
      g.strokeStyle = backhandSwing ? "#f4a4ebcc" : rkMeta.trail + "c4";
      g.lineWidth = (1 - swing * 0.5) * 3.2;
      g.lineCap = "round";
      g.beginPath();
      g.arc(0, -18, 25, arcStart + arcSweep * 0.32, arcStart + arcSweep + 0.32);
      g.stroke();

      if (swing < 0.28) {
        const ringAlpha = 1 - swing / 0.28;
        g.globalAlpha = ringAlpha * 0.7;
        g.strokeStyle = overheadSwing ? "#ffe28a" : "#ffffff";
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(rkArmIK.ex, rkArmIK.ey - 12, 6 + swing * 29, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }

    if (serving && hasRacket) oval(g, -13.5 * dir, -2, 2.8, 2.0, "#ffedb0");

    g.restore(); // End Pelvis transform
    g.restore(); // End Jump & Squash/Stretch lift
  }

  // Crisp Nameplate (stays level above athletic 5.5-head silhouette)
  const displayName = (profile.name || (own ? "Bạn" : "Newbie")).slice(0, 14);
  g.font = "bold 9px Arial, sans-serif";
  const nameTextW = getCachedTextWidth(g, displayName);
  const micPad = speaking ? 11 : 0;
  const pillW = Math.max(28, nameTextW + 12 + micPad);
  const pillY = stumbling ? -30 : -72 - jumpPx / s - bounce + crouch + pant * 2.5;
  g.fillStyle = own ? "#11261dee" : "#10161ce8";
  g.strokeStyle = teamCol;
  g.lineWidth = own ? 1.6 : 1.25;
  g.beginPath();
  g.roundRect(-pillW / 2, pillY, pillW, 13.5, 6);
  g.fill();
  g.stroke();
  g.fillStyle = own ? "#f2ffcf" : "#eef2f4";
  g.textAlign = "center";
  g.fillText(displayName, -micPad * 0.45, pillY + 9.8);

  if (speaking) {
    const waveR = 3.2 + Math.sin(clock * 14) * 1.2;
    const vx = pillW / 2 - 7;
    const vy = pillY + 6.7;
    oval(g, vx, vy, 2.4, 2.4, "#7df59e");
    g.strokeStyle = "#7df59ebb";
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(vx, vy, waveR, -0.7, 0.7);
    g.stroke();
  }

  const bubble = callout ?? (!hasRacket && own ? "NHẶT VỢT!" : undefined);
  if (bubble) {
    g.font = "bold 9px Arial";
    const bw = g.measureText(bubble).width + 12;
    const by = pillY - 18;
    g.fillStyle = !hasRacket ? "#ffe169" : "#eef7d8";
    g.beginPath();
    g.roundRect(-bw / 2, by, bw, 15, 6);
    g.fill();
    g.fillStyle = "#182920";
    g.textAlign = "center";
    g.fillText(bubble, 0, by + 11);
  }

  g.restore();
}

export function drawAthletePreview(
  g: G,
  w: number,
  h: number,
  profile: PlayerProfile,
  clock: number,
) {
  g.clearRect(0, 0, w, h);
  const bg = g.createRadialGradient(w * 0.5, h * 0.58, 12, w * 0.5, h * 0.58, w * 0.58);
  bg.addColorStop(0, "#24574e");
  bg.addColorStop(1, "#0f201d");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  oval(g, w * 0.5, h * 0.82, 46, 12, "#19433d");
  g.strokeStyle = "#b8f26b66";
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(w * 0.5, h * 0.82, 46, 12, 0, 0, Math.PI * 2);
  g.stroke();

  drawAthlete(
    g,
    0,
    { x: w * 0.5, y: h * 0.87, scale: 1.32 },
    0,
    true,
    clock,
    false,
    { x: 0, y: 0 },
    0,
    "clear",
    false,
    false,
    true,
    false,
    0,
    100,
    false,
    false,
    false,
    false,
    profile,
    undefined,
    false,
    undefined,
    false,
    true,
  );
}
