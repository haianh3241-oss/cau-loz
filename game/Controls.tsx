"use client";
import { memo, useEffect, useRef } from "react";
import {
  Check,
  Flame,
  Footprints,
  Gamepad2,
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
  graphics: "smooth" | "sharp" | "ultra";
  joy: HudOffset;
  dash: HudOffset;
  actions: HudOffset;
};

export const DEFAULT_HUD: HudSettings = {
  scale: 1,
  opacity: 0.96,
  leftHanded: false,
  ptt: false,
  graphics: "sharp",
  joy: { x: 0, y: 0 },
  dash: { x: 0, y: 0 },
  actions: { x: 0, y: 0 },
};

type Props = {
  active: boolean;
  editing: boolean;
  hud: HudSettings;
  isServe: boolean;
  rageActive: boolean;
  staminaTier: 0 | 1 | 2;
  dashReady: boolean;
  hudLiveRef: React.RefObject<{ stamina: number; rage: number; dashCoolRatio: number; fps: number }>;
  canJumpSmash: boolean;
  backhandHot: boolean;
  incomingSmash: boolean;
  hasNoRacket: boolean;
  stumbling: boolean;
  gamepadConnected: boolean;
  hideTouchControls: boolean;
  isOnline: boolean;
  pingMs?: number | null;
  pingMode?: "p2p" | "turn" | "ws" | "http";
  shuttleWear?: number;
  canChangeShuttle?: boolean;
  onChangeShuttle?: () => void;
  onMoveChange: (dir: Point) => void;
  onDash: () => void;
  onTechnique: (t: Technique) => void;
  onCallout?: (text: string) => void;
  onUpdateHud: (next: HudSettings) => void;
  onResetHud: () => void;
  onFinishEditHud: () => void;
};

function Controls({
  active,
  editing,
  hud,
  isServe,
  rageActive,
  staminaTier,
  dashReady: dashReadyProp,
  hudLiveRef,
  canJumpSmash,
  backhandHot,
  incomingSmash,
  hasNoRacket,
  stumbling,
  gamepadConnected,
  hideTouchControls,
  isOnline,
  pingMs,
  pingMode = "ws",
  shuttleWear = 0,
  canChangeShuttle = false,
  onChangeShuttle,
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
  const stamFillRef = useRef<HTMLDivElement>(null);
  const stamTextRef = useRef<HTMLElement>(null);
  const rageFillRef = useRef<HTMLDivElement>(null);
  const rageTextRef = useRef<HTMLElement>(null);
  const smashBtnRef = useRef<HTMLButtonElement>(null);
  const dashCoolRef = useRef<HTMLElement>(null);
  const fpsSpanRef = useRef<HTMLElement>(null);
  const joyBox = useRef<{ cx: number; cy: number; maxR: number } | null>(null);
  const pointerId = useRef<number | null>(null);
  const dragState = useRef<{
    target: "joy" | "dash" | "actions";
    pid: number;
    startX: number;
    startY: number;
    orig: HudOffset;
  } | null>(null);

  // Zero-rerender DOM-only sync for stamina, rage & dash cooldown bars
  useEffect(() => {
    if (!active && !editing) return;
    const syncDom = () => {
      const live = hudLiveRef.current;
      const stamPct = Math.round(Math.max(0, Math.min(100, live.stamina)));
      const ragePct = rageActive ? 100 : Math.round(Math.max(0, Math.min(100, live.rage)));
      if (stamFillRef.current) stamFillRef.current.style.width = `${stamPct}%`;
      if (stamTextRef.current) {
        stamTextRef.current.textContent =
          stamPct < 10 ? `NGÃ ${stamPct}%` : stamPct <= 20 ? `MỆT ${stamPct}%` : `${stamPct}%`;
      }
      if (rageFillRef.current) rageFillRef.current.style.width = `${ragePct}%`;
      if (rageTextRef.current) {
        rageTextRef.current.textContent = rageActive
          ? canJumpSmash
            ? "NỘ SMASH!"
            : "ĐANG NỘ"
          : `${ragePct}%`;
      }
      if (smashBtnRef.current) smashBtnRef.current.style.setProperty("--rage", `${ragePct}%`);
      if (dashCoolRef.current) {
        dashCoolRef.current.style.height = `${Math.round(live.dashCoolRatio * 100)}%`;
      }
      if (fpsSpanRef.current) {
        fpsSpanRef.current.textContent = `· ${live.fps}fps`;
      }
    };
    syncDom();
    const id = setInterval(syncDom, 75);
    return () => clearInterval(id);
  }, [active, editing, hudLiveRef, rageActive, canJumpSmash]);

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

  const tired = staminaTier <= 1;
  const critical = staminaTier === 0;
  const dashReady = dashReadyProp && !stumbling;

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
              className={"staminapill" + (tired ? " low" : "")}
              aria-label="Thể lực"
            >
              <Zap size={13} />
              <div className="staminatrack">
                <div ref={stamFillRef} className="staminafill" style={{ width: "100%" }} />
              </div>
              <b ref={stamTextRef}>{critical ? "NGÃ" : tired ? "MỆT" : "100%"}</b>
            </div>

            <div
              className={"ragepill" + (rageActive ? " full" : "")}
              aria-label="Thanh Nộ"
            >
              <Flame size={13} />
              <div className="ragetrack">
                <div ref={rageFillRef} className="ragefill" style={{ width: "0%" }} />
              </div>
              <b ref={rageTextRef}>{rageActive ? (canJumpSmash ? "NỘ SMASH!" : "ĐANG NỘ") : "0%"}</b>
            </div>
          </div>

          <div className={"hudrighttools" + (isOnline ? " online" : "")}>
            {!editing && (
              <button
                type="button"
                className={"shuttlepill" + (canChangeShuttle ? " worn" : "")}
                disabled={!canChangeShuttle}
                title={canChangeShuttle ? "Bấm để đổi quả cầu mới (phím R)" : "Độ bền quả cầu hiện tại"}
                onPointerDown={(e) => {
                  if (!canChangeShuttle) return;
                  e.preventDefault();
                  onChangeShuttle?.();
                }}
              >
                <span>🏸 {Math.max(0, Math.round(100 - shuttleWear))}%</span>
                {canChangeShuttle && <b>Đổi cầu</b>}
              </button>
            )}
            {isOnline && typeof pingMs === "number" && (
              <span
                className={
                  "pingbadge " +
                  pingMode +
                  (pingMode !== "http" && pingMs > 140 ? " bad" : pingMode !== "http" && pingMs > 80 ? " mid" : "")
                }
                title={
                  pingMode === "p2p"
                    ? "Kết nối trực tiếp P2P UDP"
                    : pingMode === "turn"
                      ? "Kết nối P2P qua máy chủ tiếp sức TURN"
                      : pingMode === "http"
                        ? "HTTP dự phòng — đang thử nối lại WebSocket"
                        : "Độ trễ qua máy chủ WebSocket"
                }
              >
                <i />
                {pingMode === "p2p"
                  ? `P2P ${pingMs}ms`
                  : pingMode === "turn"
                    ? `TURN ${pingMs}ms`
                    : pingMode === "http"
                      ? `HTTP ${pingMs}ms`
                      : `WS ${pingMs}ms`}
                <b ref={fpsSpanRef} className="fpsval">· 60fps</b>
              </span>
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
                  ref={dashCoolRef}
                  className="coolfill"
                  style={{ height: "100%" }}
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
              ref={smashBtnRef}
              type="button"
              className={
                "actbtn smash unlocked" +
                (rageActive ? " charged" : "") +
                (canJumpSmash ? " hot" : "")
              }
              style={{ "--rage": "0%" } as React.CSSProperties}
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
              aria-label={incomingSmash ? "Kê vợt phản đập" : "Ve cầu"}
              onPointerDown={(e) => {
                if (editing) return;
                e.preventDefault();
                onTechnique("backhand");
              }}
            >
              {incomingSmash ? <ShieldAlert size={15} /> : <Wind size={15} />}
              <span>{incomingSmash ? "Phản đập" : "Ve cầu"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(Controls);
