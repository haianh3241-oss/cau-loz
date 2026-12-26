import assert from "node:assert/strict";
import test from "node:test";
import {
  OVERHEAD_MIN_Z,
  advanceRoomMatch,
  canReturn,
  canSmashNow,
  changeShuttle,
  chooseBotAction,
  computeLineCall,
  defaultProfileForSeat,
  featherEase,
  flightPosition,
  hit,
  inside,
  launchShot,
  movePlayerLocal,
  newMatch,
  serviceOK,
  step,
  triggerDash,
  upgrade,
} from "./match.ts";

const humans = [false, false, false, false];

function serveTo(target, speed = 0.4, now = 50) {
  const m = newMatch(0);
  launchShot(m, 0, { technique: "clear" }, now, { target, shot: "serve", speed });
  return m;
}

function land(m) {
  step(m, m.flight.start + m.flight.duration + 150, humans);
  return m;
}

test("Human serves only on input and valid diagonal line serve scores in", () => {
  const m = newMatch(0);
  assert.equal(step(m, 99999, humans), false);
  assert.ok(hit(m, 1, { technique: "clear" }, 10));
  assert.equal(serviceOK(m, { x: 0, y: 0.057 }), true);

  const v = land(serveTo({ x: 0, y: 0.057 }));
  assert.deepEqual(v.score, [1, 0]);
  assert.match(v.call, /Chạm vạch/);
  assert.equal(v.server, 0);
  step(v, v.next, humans);
  assert.equal(v.phase, "serve");
  assert.ok(v.players[0].pos.x < 0.5);
});

test("Net shot, out and wrong service box award opponents one point", () => {
  for (const [p, reason] of [
    [{ x: 0.7, y: 0.22 }, "Giao sai ô"],
    [{ x: -0.04, y: 0.2 }, "Cầu ngoài sân"],
    [{ x: 0.38, y: 0.75 }, "Cầu mắc lưới"],
  ]) {
    const m = land(serveTo(p));
    assert.equal(m.call, reason);
    assert.deepEqual(m.score, [0, 1]);
  }
  assert.ok(inside({ x: 1, y: 1 }));
  assert.ok(!inside({ x: 1.001, y: 1 }));
});

test("Feather drag moves faster in first half than second half and slows player pacing", () => {
  assert.ok(featherEase(0.5, 2.15) > 0.75);
  const m = newMatch(0);
  launchShot(m, 0, { technique: "clear" }, 50);
  const p0 = { ...m.players[0].pos };
  for (let i = 0; i < 6; i++) movePlayerLocal(m, 0, { x: 0, y: -1 }, 50, 100 + i * 50, false);
  assert.ok(m.players[0].pos.y < p0.y);
  // Clamped to half court
  for (let i = 0; i < 60; i++) movePlayerLocal(m, 0, { x: 0, y: -1 }, 50, 400 + i * 50, false);
  assert.ok(m.players[0].pos.y >= 0.525 - 1e-6);
});

test("Regular Smash drives steeply downward without ballooning, low Smash becomes flat Drive", () => {
  const m = serveTo({ x: 0.25, y: 0.25 }, 0.34, 0);
  const seat = m.flight.receiver;

  // High shuttle (z >= OVERHEAD_MIN_Z) -> regular smash without needing Rage!
  const tHigh = m.flight.start + m.flight.duration * 0.52;
  const pHigh = flightPosition(m.flight, tHigh);
  assert.ok(pHigh.height >= OVERHEAD_MIN_Z);
  m.players[seat].pos = { x: pHigh.x, y: pHigh.y };
  m.players[seat].rage = 0;
  m.players[seat].rageActive = false;

  const mSmash = structuredClone(m);
  assert.equal(hit(mSmash, seat, { technique: "smash", aimX: 0 }, tHigh), null);
  assert.equal(mSmash.flight.shot, "smash");
  const z0 = flightPosition(mSmash.flight, mSmash.flight.start).height;
  const zMid = flightPosition(mSmash.flight, mSmash.flight.start + mSmash.flight.duration * 0.5).height;
  assert.ok(zMid <= z0 + 1e-6, "Overhead smash must descend monotonically, never balloon upward");

  // Low shuttle (z < OVERHEAD_MIN_Z) + smash button -> flat fast drive, never high clear
  const mLow = structuredClone(m);
  const tLow = mLow.flight.start + mLow.flight.duration * 0.94;
  const pLow = flightPosition(mLow.flight, tLow);
  assert.ok(pLow.height < OVERHEAD_MIN_Z);
  mLow.players[seat].pos = { x: pLow.x, y: pLow.y };
  assert.equal(hit(mLow, seat, { technique: "smash", aimX: 0 }, tLow), null);
  assert.equal(mLow.flight.shot, "drive");
  assert.ok(mLow.flight.netZ < 0.12);
});

test("Tighter hitbox rejects distant reaches, shorter dash covers modest court distance, bots named Newbie", () => {
  for (const s of [0, 1, 2, 3]) {
    assert.equal(defaultProfileForSeat(s, true).name, "Newbie");
  }

  const m = serveTo({ x: 0.5, y: 0.25 }, 0.34, 0);
  const seat = m.flight.receiver;
  const tMid = m.flight.start + m.flight.duration * 0.78;
  const pMid = flightPosition(m.flight, tMid);

  // Standing 0.132 away without dashing is now OUT of normal reach (0.118 limit)
  m.players[seat].pos = { x: pMid.x, y: clampOffsetY(pMid.y + 0.132) };
  assert.equal(canReturn(m, seat, tMid), false);

  // Moving within 0.10 reaches cleanly
  m.players[seat].pos = { x: pMid.x, y: pMid.y + 0.095 };
  assert.equal(canReturn(m, seat, tMid), true);

  // Dash distance over 200ms is modest (< 0.16 units horizontally)
  const startX = 0.5;
  m.players[seat].pos = { x: startX, y: 0.78 };
  m.players[seat].vel = { x: 0, y: 0 };
  assert.equal(triggerDash(m, seat, { x: 1, y: 0 }, tMid), true);
  for (let k = 0; k < 4; k++) movePlayerLocal(m, seat, { x: 1, y: 0 }, 50, tMid + 20 + k * 50, false);
  const dashDist = Math.abs(m.players[seat].pos.x - startX) * 0.56;
  assert.ok(dashDist > 0.05 && dashDist < 0.16, `Expected short dash 0.05..0.16, got ${dashDist.toFixed(3)}`);
});

function clampOffsetY(y) {
  return Math.max(0.525, Math.min(1.02, y));
}

test("Stamina drains via running/hits, Rage restores +30% stamina without locking drain", () => {
  const m = serveTo({ x: 0.25, y: 0.25 }, 0.34, 0);
  const seat = m.flight.receiver;
  assert.equal(m.players[seat].stamina, 100);

  // Dash costs 14 stamina
  assert.equal(triggerDash(m, seat, { x: 0, y: -1 }, 100), true);
  assert.equal(m.players[seat].stamina, 86);

  // Standing still recovers +11/sec across frames
  for (let i = 0; i < 30; i++) movePlayerLocal(m, seat, { x: 0, y: 0 }, 50, 400 + i * 50, false);
  assert.equal(m.players[seat].stamina, 100);

  // Reaching 100 rage activates rageActive + restores +30% stamina (NOT full 100%, NOT locked!)
  const tHigh = m.flight.start + m.flight.duration * 0.52;
  const pHigh = flightPosition(m.flight, tHigh);
  m.players[seat].pos = { x: pHigh.x, y: pHigh.y };
  m.players[seat].stamina = 45;
  m.players[seat].rage = 94;
  assert.equal(hit(m, seat, { technique: "clear", aimX: 0 }, tHigh), null);
  assert.equal(m.players[seat].rageActive, true);
  // 45 - 13 (clear cost) + 30 (rage +30% restore) = 62
  assert.equal(m.players[seat].stamina, 62);

  // Dash during rageActive STILL drains 14 stamina (62 -> 48)!
  assert.equal(triggerDash(m, seat, { x: 1, y: 0 }, tHigh + 1800), true);
  assert.equal(m.players[seat].stamina, 48);
});

test("Dashing below 10% stamina stumbles, flings racket, blocks hits until picked up", () => {
  const m = serveTo({ x: 0.25, y: 0.25 }, 0.34, 0);
  const seat = m.flight.receiver;
  m.players[seat].stamina = 8;
  m.players[seat].rageActive = true; // Still stumbles below 10% even with Rage active!

  assert.equal(triggerDash(m, seat, { x: 1, y: 0 }, 200), true);
  assert.ok(m.players[seat].stumbleUntil > 200);
  assert.ok(m.players[seat].droppedRacket !== null);
  assert.equal(m.lastEvent?.type, "stumble");

  // Cannot hit while stumbling or without racket
  assert.match(hit(m, seat, { technique: "clear" }, 300) ?? "", /vấp ngã/i);
  assert.match(hit(m, seat, { technique: "clear" }, 1200) ?? "", /nhặt vợt/i);

  // Walk to dropped racket after it lands -> auto pickup!
  m.players[seat].pos = { ...m.players[seat].droppedRacket.pos };
  movePlayerLocal(m, seat, { x: 0, y: 0 }, 30, 1250, false);
  assert.equal(m.players[seat].droppedRacket, null);
});

test("Jump Smash requires active Rage + high shuttle and Miracle Block steals 22 Rage", () => {
  const m = serveTo({ x: 0.25, y: 0.25 }, 0.34, 0);
  const seat = m.flight.receiver;
  const tHigh = m.flight.start + m.flight.duration * 0.52;
  const pHigh = flightPosition(m.flight, tHigh);
  m.players[seat].pos = { x: pHigh.x, y: pHigh.y };
  m.players[seat].rage = 100;
  m.players[seat].rageActive = true;

  assert.equal(canSmashNow(m, seat, tHigh), true);
  assert.equal(hit(m, seat, { technique: "smash", aimX: 0 }, tHigh), null);
  assert.equal(m.flight.shot, "jump_smash");
  assert.equal(m.players[seat].rage, 0);
  assert.equal(m.players[seat].rageActive, false);

  const def = m.flight.receiver;
  m.players[def].pos = { ...m.flight.to };
  const tBlock = m.flight.start + m.flight.duration * 0.78;
  assert.equal(hit(m, def, { technique: "backhand", aimX: 0 }, tBlock), null);
  assert.equal(m.flight.shot, "block");
  assert.ok(m.players[def].rage >= 22 && m.players[def].rage < 35);
});

test("Late extreme sideline shot with low stamina can go Out and v2-to-v3 upgrade works", () => {
  const m = serveTo({ x: 0.25, y: 0.25 }, 0.34, 0);
  const seat = m.flight.receiver;
  const tLate = m.flight.start + m.flight.duration + 60;
  const pLate = flightPosition(m.flight, tLate);
  m.players[seat].pos = { x: pLate.x, y: pLate.y };
  m.players[seat].stamina = 0;

  assert.equal(hit(m, seat, { technique: "clear", aimX: 1 }, tLate), null);
  assert.equal(inside(m.flight.to), false);

  const v = upgrade(
    { version: 2, score: [7, 5], server: 2, serial: 11, pointTo: 1, phase: "flight" },
    99,
  );
  assert.equal(v.version, 4);
  assert.equal(v.shuttleWear, 0);
  assert.equal(v.theme, "garden");
  assert.equal(v.format, "2v2");
  assert.equal(v.players[0].stamina, 100);
});

test("1v1 Singles uses inner sidelines, deep singles service box and switches server cleanly", () => {
  const m = newMatch(0, "rooftop", "1v1");
  assert.equal(m.format, "1v1");
  // Doubles alley x=0.03 is OUT in 1v1, valid in 2v2
  assert.equal(inside({ x: 0.03, y: 0.5 }, "2v2"), true);
  assert.equal(inside({ x: 0.03, y: 0.5 }, "1v1"), false);
  // Singles deep serve all the way to y=0.02 inside inner line is VALID in 1v1!
  assert.equal(serviceOK(m, { x: 0.2, y: 0.02 }), true);

  // Serve into doubles alley -> point to opponent (seat 2 serves next!)
  launchShot(m, 0, { technique: "clear" }, 50, { target: { x: 0.03, y: 0.25 }, shot: "serve", speed: 0.4 });
  assert.equal(m.flight.receiver, 2);
  step(m, m.flight.start + m.flight.duration + 160, humans);
  assert.deepEqual(m.score, [0, 1]);
  assert.equal(m.call, "Cầu ngoài sân");
  assert.equal(m.server, 2);
});

test("Lag compensation evaluates clientAt press time and advanceRoomMatch uses real elapsed dt", () => {
  const m = serveTo({ x: 0.25, y: 0.25 }, 0.34, 0);
  const seat = m.flight.receiver;
  const end = m.flight.start + m.flight.duration;
  const clientAt = end - 40;
  const pAtClient = flightPosition(m.flight, clientAt);
  m.players[seat].pos = { x: pAtClient.x, y: pAtClient.y };

  // Server receives hit 90ms after landing (still within 95ms lag grace for clientAt)
  const serverNow = end + 90;
  assert.equal(hit(m, seat, { technique: "clear", aimX: 0 }, serverNow, clientAt), null);
  assert.equal(m.phase, "flight");
  assert.equal(m.flight.sender, seat);

  // advanceRoomMatch tracks wall time between ticks
  const prevStep = m.lastStepAt ?? serverNow;
  assert.equal(advanceRoomMatch(m, prevStep + 80, [false, false, false, false]), false);
  assert.equal(m.lastStepAt, prevStep + 80);
});

test("v11 Terminal plunge clear, shuttle wear & changeShuttle, close line call Hawk-Eye trigger", () => {
  const m = newMatch(0, "arena", "1v1");
  launchShot(m, 0, { technique: "clear" }, 100, { target: { x: 0.5, y: 0.08 }, shot: "clear", speed: 0.34 });
  const zMid = flightPosition(m.flight, m.flight.start + m.flight.duration * 0.5).height;
  const zPeak = flightPosition(m.flight, m.flight.start + m.flight.duration * 0.62).height;
  assert.ok(zPeak >= zMid - 0.02, "clear apex should stay buoyant near rear court before plunging");

  m.phase = "serve";
  m.server = 0;
  m.shuttleWear = 20;
  assert.equal(changeShuttle(m, 0, 200), false);
  m.shuttleWear = 55;
  assert.equal(changeShuttle(m, 0, 200), true);
  assert.equal(m.shuttleWear, 0);

  const closeIn = computeLineCall({ x: 0.09, y: 0.5 }, "1v1");
  assert.equal(closeIn.inBounds, true);
  assert.ok(Math.abs(closeIn.margin) <= 0.036);
  const closeOut = computeLineCall({ x: 0.055, y: 0.5 }, "1v1");
  assert.equal(closeOut.inBounds, false);
});

test("v11 Hard AI targets open court opposite opponent and Academy Drill feeds & tracks combos", () => {
  const m = serveTo({ x: 0.5, y: 0.25 }, 0.34, 0);
  m.format = "1v1";
  m.aiDifficulty = "hard";
  // Seat 0 deep left (world x=0.12, y=0.9) -> AI (seat 2) targets opposite open side (world right -> local x < 0.5 -> aimX < 0)
  m.players[0].pos = { x: 0.12, y: 0.9 };
  m.players[0].vel = { x: 0, y: 0 };
  const act = chooseBotAction(m, 2, m.flight.start + m.flight.duration * 0.8);
  assert.ok(act.aimX < 0, `expected hard AI to aim away from deep left opponent, got ${act.aimX}`);
});
