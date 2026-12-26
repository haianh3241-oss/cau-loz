import {
  activeSeats,
  clamp,
  local,
  playerJumpZ,
  team,
  type CourtTheme,
  type Match,
  type MatchFormat,
  type Point,
} from "./match";
import { defaultProfileForSeat, type PlayerProfile } from "./profile";
import { createCamera, depthScale, project, type Camera25D } from "./projection";
import { drawAthlete, drawAthletePreview } from "./render/athlete";
import {
  drawAmbientScenery,
  drawCat,
  drawDog,
  drawLayer0Static,
  drawLayer1Static,
  drawLayer2Dynamic,
  drawLayer2Static,
  drawLayer4Net,
  drawLeafCluster,
  drawLiveLedScoreboard,
  drawRooftopDynamic,
  drawRooftopFlags,
  drawStaticAtmosphere,
} from "./render/courts";
import { drawHawkEyeOverlay } from "./render/hawkeye";
import { ANIM_STATES, drawDroppedRacket, type G } from "./render/shared";
import { drawLayer6Shuttle } from "./render/shuttle";

export { drawAthletePreview };

let lastAnimClock = 0;

function drawDynamicForeground(
  g: G,
  cam: Camera25D,
  m: Match | null,
  seat: number,
  now: number,
  clock: number,
  theme: CourtTheme,
  renderPositions?: Point[],
  lowFx = false,
) {
  const { w, h } = cam;
  if (theme === "garden" && !lowFx) {
    const sway = Math.sin(clock * 1.1) * 4 + Math.sin(clock * 2.6) * 1.4;
    drawLeafCluster(g, 14, 18, 28, sway);
    drawLeafCluster(g, w - 16, 22, 26, -sway * 0.8);
    drawLeafCluster(g, 10, h - 18, 22, sway * 0.6);
    drawLeafCluster(g, w - 12, h - 14, 24, -sway * 0.6);
  }

  if (m?.lastQuality && now < m.lastQuality.until) {
    const q = m.lastQuality;
    const qp = renderPositions?.[q.seat] ?? m.players[q.seat].pos;
    const progress = clamp((q.until - now) / 900, 0, 1);
    const p = project({ ...local(qp, seat), z: 0.24 }, cam);
    g.save();
    g.globalAlpha = Math.min(1, progress * 1.6);
    g.font = `italic 900 ${Math.round(14 * depthScale(local(qp, seat).y))}px Arial, sans-serif`;
    g.textAlign = "center";
    g.fillStyle = "#16241d";
    g.fillText(q.label, p.x + 1, p.y - (1 - progress) * 18 + 1);
    g.fillStyle =
      q.label.includes("SMASH") || q.label.includes("ĐẬP") || q.label.includes("LƯỚI")
        ? "#ffd66b"
        : q.label.includes("VẤP") || q.label.includes("HỤT")
          ? "#ff9aa2"
          : q.label.includes("PHẢN") || q.label.includes("MỚI")
            ? "#9ce8ff"
            : "#d4f993";
    g.fillText(q.label, p.x, p.y - (1 - progress) * 18);
    g.restore();
  }

  // Broadcast Mini Hawk-Eye Zoom PiP on close line calls (<= 22cm from boundary!)
  drawHawkEyeOverlay(g, w, h, m, now);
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
  profilesOverride?: PlayerProfile[],
  lowFx = false,
  ultraFx = false,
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
  const excitedFlash =
    m?.phase === "point" ||
    (!!f && (f.shot === "jump_smash" || f.shot === "smash"));

  // Blit pre-cached static world in 1 drawImage call!
  const cachedBg = getStaticLayer(w, h, dpr, theme, format);
  if (cachedBg) {
    if (shakeX !== 0 || shakeY !== 0) {
      g.fillStyle = theme === "rooftop" ? "#2f272e" : theme === "arena" ? "#090f0e" : "#1c4738";
      g.fillRect(0, 0, w, h);
    }
    g.drawImage(cachedBg, shakeX, shakeY, w, h);
  } else {
    drawLayer0Static(g, cam, theme);
    drawLayer1Static(g, cam, theme);
    drawLayer2Static(g, cam, theme, format);
    drawStaticAtmosphere(g, cam, theme);
  }

  // Live electronic LED scoreboard in BWF Arena
  if (theme === "arena" && m) {
    drawLiveLedScoreboard(g, cam, m);
  }

  // Smooth ambient scenery (strictly skipped under lowFx to guarantee 60FPS on mobile!)
  if (!lowFx) {
    drawAmbientScenery(g, cam, theme, clock, excitedFlash);
  }

  // Rooftop living props (fixed: now ALSO strictly gated by lowFx so old phones stay silky smooth!)
  let dogPos: { x: number; y: number; walking: boolean; dir: 1 | -1 } | null = null;
  let catSidePos: { x: number; y: number; dir: 1 | -1 } | null = null;
  let catOnLineX: number | null = null;
  let catOnLineDir: 1 | -1 = -1;

  if (theme === "rooftop" && !lowFx) {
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

  drawLayer2Dynamic(g, cam, m, seat, now, theme);

  const visibleSeats = m ? activeSeats(m) : format === "1v1" ? [0, 2] : [0, 1, 2, 3];
  if (m) {
    for (const i of visibleSeats) {
      if (m.players[i].droppedRacket) drawDroppedRacket(g, cam, m.players[i], seat, now);
    }
  }

  if (theme === "rooftop" && !lowFx && catSidePos) {
    const cp = project({ x: catSidePos.x, y: catSidePos.y, z: 0 }, cam);
    drawCat(g, cp.x, cp.y, cp.scale, clock, "sleep", catSidePos.dir);
  }
  if (theme === "rooftop" && !lowFx && dogPos && !dogPos.walking) {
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

  const dtAnim = lastAnimClock > 0 ? clamp(clock - lastAnimClock, 0.001, 0.05) : 0.016;
  lastAnimClock = clock;

  const floorReflect = theme === "arena" || ultraFx;

  const athletes = visibleSeats
    .map((i) => {
      const pState = m?.players[i];
      const worldPos = pState
        ? (smoothPositions?.[i] ?? pState.pos)
        : {
            x: previewHome[i].x + 0.028 * Math.sin(clock * 1.5 + i * 2),
            y: previewHome[i].y + 0.02 * Math.cos(clock + i),
          };
      const rawVel = pState
        ? pState.vel
        : {
            x: 0.042 * Math.cos(clock * 1.5 + i * 2),
            y: -0.02 * Math.sin(clock + i),
          };
      const velLocal = team(seat) === 0 ? rawVel : { x: -rawVel.x, y: -rawVel.y };
      const locPos = local(worldPos, seat);
      const jumpZ = pState ? playerJumpZ(pState, now) : 0;
      const gp = project({ ...locPos, z: 0 }, cam);
      const jp = project({ ...locPos, z: jumpZ }, cam);
      const jumpPx = gp.y - jp.y;
      const running = pState ? Math.hypot(pState.vel.x, pState.vel.y) > 0.035 : true;
      const swing = pState
        ? clamp((now - pState.swingAt) / 280, 0, 1)
        : (Math.floor(clock * 0.44) % 2 ? (format === "1v1" ? 2 : 3) : 0) === i
          ? clamp(((clock * 0.44) % 1) * 3, 0, 1)
          : 0;
      const swingClean = swing === 1 ? 0 : swing;
      const dashing = pState ? now < pState.dashUntil : false;
      const stumbling = pState ? now < pState.stumbleUntil : false;
      const stamina = pState?.stamina ?? 100;

      const st = ANIM_STATES[i % 4];
      const velBlend = 1 - Math.exp(-15 * dtAnim);
      st.smoothVx += (velLocal.x - st.smoothVx) * velBlend;
      st.smoothVy += (velLocal.y - st.smoothVy) * velBlend;
      const smSpd = Math.hypot(st.smoothVx, st.smoothVy);
      const targetLean = clamp(st.smoothVx * 0.24, -0.24, 0.24);
      st.smoothLean += (targetLean - st.smoothLean) * velBlend;
      const freq = dashing ? 16 : smSpd > 0.035 ? clamp(10 + smSpd * 10, 11, 15.5) : 2.1;
      st.stridePhase = (st.stridePhase + dtAnim * freq) % (Math.PI * 200);
      const inAir = jumpPx > 4;
      if ((!st.prevJump && inAir) || (!st.prevDash && dashing)) st.squash = 0.14;
      else if (st.prevJump && !inAir) st.squash = -0.12;
      st.squash *= Math.exp(-11 * dtAnim);
      st.prevJump = inAir;
      st.prevDash = dashing;
      const pantingNow =
        stamina < 20 && (!running || smSpd <= 0.035) && !dashing && swingClean === 0 && !stumbling && jumpPx <= 2;
      st.pantBlend += ((pantingNow ? 1 : 0) - st.pantBlend) * clamp(dtAnim * 8, 0, 1);

      const callout =
        pState?.callout && now < pState.callout.until ? pState.callout.text : undefined;
      const profile =
        m?.profiles?.[i] ?? profilesOverride?.[i] ?? defaultProfileForSeat(i, !!m ? false : i > 0);
      return {
        i,
        locY: locPos.y,
        gp,
        jumpPx,
        running,
        velLocal,
        swing: swingClean,
        swingType: pState?.swingType ?? "clear",
        dashing,
        stumbling,
        hasRacket: pState ? !pState.droppedRacket : true,
        rageActive: pState?.rageActive ?? false,
        rage: pState?.rage ?? 0,
        stamina,
        speaking: !!speakingSeats?.[i],
        profile,
        callout,
        anim: st,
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
      v.velLocal,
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
      v.profile,
      v.callout,
      cam.landscapeShort,
      v.anim,
      lowFx,
      floorReflect,
    );

  athletes.filter((v) => v.locY < 0.5).forEach(drawOne);

  if (theme === "rooftop" && !lowFx && dogPos && dogPos.walking) {
    const dp = project({ x: dogPos.x, y: dogPos.y, z: 0 }, cam);
    drawDog(g, dp.x, dp.y, dp.scale, clock, true, dogPos.dir);
  }

  drawLayer4Net(g, cam, theme, m?.netRippleUntil ?? 0, now, clock, catOnLineX, catOnLineDir);

  athletes.filter((v) => v.locY >= 0.5).forEach(drawOne);

  drawLayer6Shuttle(g, cam, m, seat, now, clock, lowFx);
  drawDynamicForeground(g, cam, m, seat, now, clock, theme, smoothPositions, lowFx);
}
