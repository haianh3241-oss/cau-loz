import { clamp, type Match } from "../match";
import { oval, type G } from "./shared";

/**
 * Broadcast BWF-style Mini Hawk-Eye Zoom PiP overlay triggered automatically
 * whenever a shuttle lands within ~22cm (0.036 norm) of a boundary line!
 */
export function drawHawkEyeOverlay(
  g: G,
  w: number,
  h: number,
  m: Match | null,
  now: number,
) {
  const cc = m?.closeCall;
  if (!cc || m?.phase !== "point" || now >= cc.until) return;

  const totalDur = 1600;
  const age = totalDur - (cc.until - now);
  const enter = clamp(age / 180, 0, 1);
  const exit = clamp((cc.until - now) / 220, 0, 1);
  const alpha = Math.min(enter, exit);
  if (alpha <= 0.02) return;

  const boxW = Math.min(210, Math.max(158, w * 0.34));
  const boxH = Math.round(boxW * 0.56);
  const x = Math.round((w - boxW) * 0.5);
  const y = Math.round(Math.max(58, h * 0.14) - (1 - enter) * 14);

  g.save();
  g.globalAlpha = alpha;

  // Panel shadow + BWF dark glass frame
  g.fillStyle = "#081210e8";
  g.strokeStyle = cc.inBounds ? "#55ef8b" : "#ff6b6b";
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x, y, boxW, boxH, 10);
  g.fill();
  g.stroke();

  // Clip inner court zoom view
  g.save();
  g.beginPath();
  g.roundRect(x + 2, y + 2, boxW - 4, boxH - 4, 8);
  g.clip();

  // Teal BWF mat background
  const mat = g.createLinearGradient(x, y, x, y + boxH);
  mat.addColorStop(0, "#1c635c");
  mat.addColorStop(1, "#12423d");
  g.fillStyle = mat;
  g.fillRect(x, y, boxW, boxH);

  // Perspective grid lines inside Hawk-Eye view
  g.strokeStyle = "#ffffff18";
  g.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const gy = y + (boxH * i) / 5;
    g.beginPath();
    g.moveTo(x, gy);
    g.lineTo(x + boxW, gy);
    g.stroke();
  }

  // Painted white court line right across the middle
  const cx = x + boxW * 0.5;
  const cy = y + boxH * 0.56;
  const isVerticalLine = cc.lineX !== null;
  const lineHalf = boxW * 0.42;
  const lineThickness = 8;

  if (isVerticalLine) {
    // Vertical sideline shown slightly tilted for 3D broadcast drama
    g.fillStyle = "#f2f8ea";
    g.beginPath();
    g.moveTo(cx - 8, y);
    g.lineTo(cx + 8, y);
    g.lineTo(cx + 18, y + boxH);
    g.lineTo(cx - 2, y + boxH);
    g.closePath();
    g.fill();
  } else {
    g.fillStyle = "#f2f8ea";
    g.fillRect(cx - lineHalf, cy - lineThickness * 0.5, lineHalf * 2, lineThickness);
  }

  // Compute signed pixel offset of shuttle cork mark relative to line
  const maxShowPx = isVerticalLine ? boxW * 0.28 : boxH * 0.22;
  const normOffset = clamp((cc.marginMm / 200) * maxShowPx, -maxShowPx, maxShowPx);
  const impactX = isVerticalLine ? cx + (cc.inBounds ? -Math.abs(normOffset) : Math.abs(normOffset)) : cx;
  const impactY = isVerticalLine ? cy : cy + (cc.inBounds ? -Math.abs(normOffset) : Math.abs(normOffset));

  // Replay animation of drop path (0..450ms) -> then pulsing contact mark
  const dropT = clamp((age - 120) / 380, 0, 1);
  if (dropT < 1) {
    const startX = impactX - 24;
    const startY = y + 8;
    const sx = startX + (impactX - startX) * dropT;
    const sy = startY + (impactY - startY) * (dropT * dropT);
    g.strokeStyle = "#fff8b8cc";
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(startX, startY);
    g.lineTo(sx, sy);
    g.stroke();
    oval(g, sx, sy, 4.5, 4.5, "#ffffff");
  } else {
    // Contact ellipse mark (glowing green if IN, crimson if OUT)
    const pulse = 1 + 0.14 * Math.sin(now * 0.018);
    const markColor = cc.inBounds ? "#4dff8b" : "#ff5a5f";
    oval(g, impactX, impactY, 13 * pulse, 6.5 * pulse, markColor + "44");
    g.strokeStyle = markColor;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(impactX, impactY, 11, 5.2, 0, 0, Math.PI * 2);
    g.stroke();
    oval(g, impactX, impactY, 6, 3, "#ffffff");
  }

  // Top header ribbon: HAWK-EYE
  g.fillStyle = "#060e0cdc";
  g.fillRect(x, y, boxW, 19);
  g.fillStyle = "#bfe8cc";
  g.font = "800 9px Arial, sans-serif";
  g.textAlign = "left";
  g.fillText("HAWK-EYE · ZOOM VẠCH", x + 8, y + 13);

  // Verdict badge bottom-center
  const verdict = cc.inBounds ? "IN · TRONG" : "OUT · NGOÀI";
  const mmText = `${cc.marginMm >= 0 ? "+" : ""}${cc.marginMm}mm`;
  g.fillStyle = cc.inBounds ? "#135229ee" : "#5e161cee";
  g.beginPath();
  g.roundRect(x + 8, y + boxH - 22, boxW - 16, 17, 5);
  g.fill();
  g.fillStyle = cc.inBounds ? "#88ffad" : "#ff9b9b";
  g.font = "900 10px Arial, sans-serif";
  g.textAlign = "left";
  g.fillText(verdict, x + 14, y + boxH - 10);
  g.fillStyle = "#f2f7f2";
  g.font = "700 9px monospace";
  g.textAlign = "right";
  g.fillText(mmText, x + boxW - 14, y + boxH - 10);

  g.restore();
  g.restore();
}
