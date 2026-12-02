"use client";
import { useRef } from "react";
import {
  Check,
  Flame,
  Footprints,
  Gamepad2,
  Mic,
  MicOff,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wind,
  Zap,
} from "lucide-react";
import { clamp, type Point, type Technique } from "./match";

export type HudOffset = { x: number; y: number };
export type HudSettings = {
  scale: number;
  opacity: number;
  leftHanded: boolean;
  ptt: boolean;
  graphics: "smooth" | "sharp";
  joy: HudOffset;
  dash: HudOffset;
  actions: HudOffset;
};

export const DEFAULT_HUD: HudSettings = {
  scale: 1,
  opacity: 0.96,
  leftHanded: false,
  ptt: false,
  graphics: "smooth",
  joy: { x: 0, y: 0 },
  dash: { x: 0, y: 0 },
  actions: { x: 0, y: 0 },
};

type Props = {
  active: boolean;
  editing: boolean;
  hud: HudSettings;
  isServe: boolean;
  rage: number;
  rageActive: boolean;
  stamina: number;
  canJumpSmash: boolean;
  backhandHot: boolean;
  incomingSmash: boolean;
  hasNoRacket: boolean;
  stumbling: boolean;
  dashCooldownRatio: number;
  gamepadConnected: boolean;
  hideTouchControls: boolean;
  isOnline: boolean;
  micMuted: boolean;
  speaking: boolean;
  pingMs?: number | null;
  onToggleMic?: () => void;
  onPttChange?: (held: boolean) => void;
  onMoveChange: (dir: Point) => void;
  onDash: () => void;
  onTechnique: (t: Technique) => void;
  onCallout?: (text: string) => void;
  onUpdateHud: (next: HudSettings) => void;
  onResetHud: () => void;
  onFinishEditHud: () => void;
};

export default function Controls({
  active,
  editing,
  hud,
  isServe,
  rage,
  rageActive,
  stamina,
  canJumpSmash,
  backhandHot,
  incomingSmash,
  hasNoRacket,
  stumbling,
  dashCooldownRatio,
  gamepadConnected,
  hideTouchControls,
  isOnline,
  micMuted,
  speaking,
  pingMs,
  onToggleMic,
  onPttChange,
  onMoveChange,
  onDash,
  onTechnique,
  onCallout,
  onUpdateHud,
  onResetHud,
  onFinishEditHud,
}: Props) {
  const joyRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const joyBox = useRef<{ cx: number; cy: number; maxR: number } | null>(null);
  const pointerId = useRef<number | null>(null);
  const dragState = useRef<{
    target: "joy" | "dash" | "actions";
    pid: number;
    startX: number;
    startY: number;
    orig: HudOffset;
  } | null>(null);

  if (!active && !editing) return null;

  const setKnobDom = (kx: number, ky: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${kx}px, ${ky}px, 0)`;
    }
  };

  const measureJoy = () => {
    const el = joyRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const box = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      maxR: rect.width * 0.38,
    };
    joyBox.current = box;
    return box;
  };

  const updateJoy = (clientX: number, clientY: number) => {
    const box = joyBox.current ?? measureJoy();
    if (!box) return;
    const dx = clientX - box.cx;
    const dy = clientY - box.cy;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(d, box.maxR);
    const ang = Math.atan2(dy, dx);
    const kx = d > 1 ? Math.cos(ang) * clamped : 0;
    const ky = d > 1 ? Math.sin(ang) * clamped : 0;
    setKnobDom(kx, ky);
    const nx = box.maxR > 0 ? kx / box.maxR : 0;
    const ny = box.maxR > 0 ? ky / box.maxR : 0;
    onMoveChange(Math.hypot(nx, ny) < 0.14 ? { x: 0, y: 0 } : { x: nx, y: ny });
  };

  const resetJoy = () => {
    pointerId.current = null;
    joyBox.current = null;
    setKnobDom(0, 0);
    onMoveChange({ x: 0, y: 0 });
  };

  const startDrag = (target: "joy" | "dash" | "actions", e: React.PointerEvent) => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      target,
      pid: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...hud[target] },
    };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const d = dragState.current;
    if (!editing || !d || d.pid !== e.pointerId) return;
    e.preventDefault();
    const nx = clamp(Math.round(d.orig.x + (e.clientX - d.startX)), -180, 180);
    const ny = clamp(Math.round(d.orig.y + (e.clientY - d.startY)), -240, 80);
    onUpdateHud({ ...hud, [d.target]: { x: nx, y: ny } });
  };

  const endDrag = (e: React.PointerEvent) => {
    if (dragState.current?.pid === e.pointerId) dragState.current = null;
  };

  const ragePct = rageActive ? 100 : Math.round(Math.max(0, Math.min(100, rage)));
  const stamPct = rageActive ? 100 : Math.round(Math.max(0, Math.min(100, stamina)));
  const tired = !rageActive && stamPct <= 10;
  const dashReady = dashCooldownRatio <= 0.01 && !stumbling;

  const clusterStyle = (off: HudOffset): React.CSSProperties => ({
    transform: `translate(${off.x}px, ${off.y}px) scale(${hud.scale})`,
    opacity: editing ? 1 : hud.opacity,
  });

  return (
    <div
      className={"arcadecontrols" + (editing ? " editing" : "")}
      onContextMenu={(e) => e.preventDefault()}
      onTouchMove={(e) => e.preventDefault()}
    >
      {editing ? (
        <div className="hudeditbar">
          <span>Kéo các cụm nút để đặt lại vị trí</span>
          <div>
            <button type="button" className="editbtn" onClick={onResetHud}>
              <RotateCcw size={13} />
              Mặc định
            </button>
            <button type="button" className="editbtn save" onClick={onFinishEditHud}>
              <Check size={13} />
              Xong
            </button>
          </div>
        </div>
      ) : (
        <div className="hudtop">
          <div className="hudmeters">
            <div
              className={"staminapill" + (rageActive ? " infinite" : tired ? " low" : "")}
              aria-label={`Thể lực ${stamPct}%`}
            >
              <Zap size={13} />
              <div className="staminatrack">
                <div className="staminafill" style={{ width: `${stamPct}%` }} />
              </div>
              <b>{rageActive ? "VÔ HẠN" : tired ? "MỆT!" : `${stamPct}%`}</b>
            </div>

            <div
              className={"ragepill" + (rageActive ? " full" : "")}
              aria-label={`Thanh Nộ ${ragePct}%`}
            >
              <Flame size={13} />
              <div className="ragetrack">
                <div className="ragefill" style={{ width: `${ragePct}%` }} />
              </div>
              <b>{rageActive ? (canJumpSmash ? "NỘ SMASH!" : "ĐANG NỘ") : `${ragePct}%`}</b>
            </div>
          </div>

          <div className="hudrighttools">
            {isOnline && typeof pingMs === "number" && (
              <span
                className={
                  "pingbadge" + (pingMs > 140 ? " bad" : pingMs > 80 ? " mid" : "")
                }
                title="Độ trễ mạng"
              >
                <i />
                {pingMs}ms
              </span>
            )}
            {isOnline && (
              <button
                type="button"
                className={"micpill" + (!micMuted ? " on" : "") + (speaking ? " speaking" : "")}
                aria-label={hud.ptt ? "Giữ để nói" : micMuted ? "Bật Micro" : "Tắt Micro"}
                onPointerDown={(e) => {
                  e.preventDefault();
                  if (hud.ptt) onPttChange?.(true);
                  else onToggleMic?.();
                }}
                onPointerUp={(e) => {
                  if (hud.ptt) {
                    e.preventDefault();
                    onPttChange?.(false);
                  }
                }}
                onPointerCancel={() => {
                  if (hud.ptt) onPttChange?.(false);
                }}
              >
                {micMuted ? <MicOff size={13} /> : <Mic size={13} />}
                <span>{hud.ptt ? (micMuted ? "Giữ nói" : "Đang nói") : micMuted ? "Tắt mic" : "Mic bật"}</span>
              </button>
            )}
            {gamepadConnected && (
              <span className="padbadge" title="Đã kết nối tay cầm">
                <Gamepad2 size={13} />
                Tay cầm
              </span>
            )}
            {onCallout && (
              <div className="quickchats">
                {["Để tôi!", "Ép lưới!", "Quá đỉnh!"].map((msg) => (
                  <button
                    key={msg}
                    type="button"
                    className="chipbtn"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onCallout(msg);
                    }}
                  >
                    {msg}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!editing && hasNoRacket && (
        <div className="racketalert">RỚT VỢT! Chạy tới nhặt lại cây vợt!</div>
      )}

      {(!hideTouchControls || editing) && (
        <div className={"touchpadrow" + (hud.leftHanded ? " flipped" : "")}>
          <div className="leftcluster">
            <div
              ref={joyRef}
              className={"joystick" + (editing ? " draggable" : "")}
              style={clusterStyle(hud.joy)}
              aria-label="Cần điều khiển di chuyển"
              onPointerDown={(e) => {
                if (editing) {
                  startDrag("joy", e);
                  return;
                }
                if (pointerId.current !== null) return;
                e.preventDefault();
                pointerId.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                measureJoy();
                updateJoy(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (editing) {
                  moveDrag(e);
                  return;
                }
                if (pointerId.current !== e.pointerId) return;
                e.preventDefault();
                updateJoy(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (editing) {
                  endDrag(e);
                  return;
                }
                if (pointerId.current !== e.pointerId) return;
                e.preventDefault();
                resetJoy();
              }}
              onPointerCancel={(e) => {
                if (editing) endDrag(e);
                else resetJoy();
              }}
              onLostPointerCapture={resetJoy}
            >
              <div className="joyring" />
              <div ref={knobRef} className="joyknob" />
            </div>

            <button
              type="button"
              className={
                "dashbtn" +
                (dashReady ? " ready" : " cooling") +
                (tired ? " danger" : "") +
                (editing ? " draggable" : "")
              }
              style={clusterStyle(hud.dash)}
              disabled={!editing && (isServe || stumbling)}
              aria-label="Lướt cứu cầu"
              onPointerDown={(e) => {
                if (editing) {
                  startDrag("dash", e);
                  return;
                }
                e.preventDefault();
                onDash();
              }}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <Footprints size={16} />
              <span>{tired ? "Cố lướt" : "Lướt"}</span>
              {!dashReady && !editing && (
                <i
                  className="coolfill"
                  style={{ height: `${Math.round(dashCooldownRatio * 100)}%` }}
                />
              )}
            </button>
          </div>

          <div
            className={"rightcluster" + (editing ? " draggable" : "")}
            style={clusterStyle(hud.actions)}
            onPointerDown={(e) => {
              if (editing) startDrag("actions", e);
            }}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <button
              type="button"
              className={
                "actbtn smash unlocked" +
                (rageActive ? " charged" : "") +
                (canJumpSmash ? " hot" : "")
              }
              style={{ "--rage": `${ragePct}%` } as React.CSSProperties}
              disabled={editing || isServe || hasNoRacket || stumbling}
              aria-label={rageActive ? "Nộ Jump Smash" : "Đập cầu"}
              onPointerDown={(e) => {
                if (editing) return;
                e.preventDefault();
                onTechnique("smash");
              }}
            >
              <span className="smashinner">
                <Flame size={16} />
                <b>{rageActive ? "NỘ SMASH" : "ĐẬP"}</b>
              </span>
            </button>

            <button
              type="button"
              className="actbtn clear"
              disabled={editing || hasNoRacket || stumbling}
              aria-label={isServe ? "Giao cầu sâu" : "Phông cầu"}
              onPointerDown={(e) => {
                if (editing) return;
                e.preventDefault();
                onTechnique("clear");
              }}
            >
              <Wind size={15} />
              <span>{isServe ? "Giao sâu" : "Phông"}</span>
            </button>

            <button
              type="button"
              className={"actbtn drop" + (incomingSmash ? " blockhint" : "")}
              disabled={editing || hasNoRacket || stumbling}
              aria-label={isServe ? "Giao ngắn" : "Bỏ nhỏ"}
              onPointerDown={(e) => {
                if (editing) return;
                e.preventDefault();
                onTechnique("drop");
              }}
            >
              <Sparkles size={15} />
              <span>{isServe ? "Giao ngắn" : "Bỏ nhỏ"}</span>
            </button>

            <button
              type="button"
              className={
                "actbtn backhand" +
                (backhandHot ? " hot" : "") +
                (incomingSmash ? " blockhint" : "")
              }
              disabled={editing || hasNoRacket || stumbling}
              aria-label={incomingSmash ? "Kê vợt phản đập" : "Ve trái"}
              onPointerDown={(e) => {
                if (editing) return;
                e.preventDefault();
                onTechnique("backhand");
              }}
            >
              {incomingSmash ? <ShieldAlert size={15} /> : <Wind size={15} />}
              <span>{incomingSmash ? "Phản đập" : "Ve trái"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
