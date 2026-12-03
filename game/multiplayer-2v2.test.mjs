import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceRoomMatch,
  flightPosition,
  hit,
  newMatch,
  stepRemotePlayer,
  team,
  triggerDash,
} from "./match.ts";

const humans2v2 = [false, false, false, false];

test("2v2 Client prediction, P2P replica, and Server authoritative hit/dash match 100% deterministically", () => {
  const srv = newMatch(1000, "garden", "2v2");
  const cliA = structuredClone(srv);
  const cliB = structuredClone(srv);
  const cliP2P = structuredClone(srv);

  // Serve from seat 0
  assert.equal(hit(cliA, 0, { technique: "clear", aimX: 0.4 }, 1050), null);
  assert.equal(hit(srv, 0, { technique: "clear", aimX: 0.4 }, 1080, 1050), null);
  assert.equal(hit(cliB, 0, { technique: "clear", aimX: 0.4 }, 1075, 1050), null);
  assert.equal(hit(cliP2P, 0, { technique: "clear", aimX: 0.4 }, 1070, 1050), null);
  assert.deepEqual(cliA.flight, srv.flight);
  assert.deepEqual(cliP2P.flight, srv.flight);

  const techs = ["clear", "drop", "backhand", "smash"];
  let now = 1080;

  for (let turn = 0; turn < 200; turn++) {
    const f = srv.flight;
    const recv = team(f.sender) === 0 ? 2 + (turn % 2) : turn % 2;
    const contactT = Math.round(f.start + f.duration * 0.72);
    const pt = flightPosition(f, contactT);

    // Move receiver to shuttle on all replicas identically
    const pos = { x: pt.x, y: pt.y };
    srv.players[recv].pos = { ...pos };
    cliA.players[recv].pos = { ...pos };
    cliB.players[recv].pos = { ...pos };
    cliP2P.players[recv].pos = { ...pos };

    // Alternate Rage active + high shuttle + exhausted dash tests
    if (turn % 7 === 0) {
      for (const m of [srv, cliA, cliB, cliP2P]) {
        m.players[recv].rage = 100;
        m.players[recv].rageActive = true;
      }
    }
    if (turn % 13 === 0) {
      for (const m of [srv, cliA, cliB, cliP2P]) {
        m.players[recv].stamina = 0;
        m.players[recv].rageActive = false;
      }
      assert.equal(triggerDash(cliA, recv, { x: 0.8, y: -0.4 }, contactT - 50), true);
      assert.equal(triggerDash(srv, recv, { x: 0.8, y: -0.4 }, contactT - 50), true);
      assert.deepEqual(cliA.players[recv].droppedRacket, srv.players[recv].droppedRacket);
      for (const m of [srv, cliA, cliB, cliP2P]) {
        m.players[recv].droppedRacket = null;
        m.players[recv].stumbleUntil = 0;
        m.players[recv].stamina = 80;
      }
    }

    const tech = techs[turn % techs.length];
    const aimX = ((turn % 5) - 2) * 0.4;

    const eSrv = hit(srv, recv, { technique: tech, aimX, pos }, contactT + 25, contactT);
    const eA = hit(cliA, recv, { technique: tech, aimX, pos }, contactT, contactT);
    const eB = hit(cliB, recv, { technique: tech, aimX, pos }, contactT + 18, contactT);
    const eP = hit(cliP2P, recv, { technique: tech, aimX, pos }, contactT + 30, contactT);

    assert.equal(eSrv, null);
    assert.equal(eA, null);
    assert.equal(eB, null);
    assert.equal(eP, null);
    assert.equal(cliA.serial, srv.serial);
    assert.deepEqual(cliA.flight, srv.flight);
    assert.deepEqual(cliB.flight, srv.flight);
    assert.deepEqual(cliP2P.flight, srv.flight);

    now = contactT + 30;
  }
  assert.ok(now > 1080);
});

test("2v2 teammate collision: simultaneous returns within 15ms produce single clean serial increment", () => {
  const m = newMatch(0, "rooftop", "2v2");
  // Seat 0 serves to Team 1 (seats 2 & 3)
  assert.equal(hit(m, 0, { technique: "clear", aimX: 0 }, 40), null);
  const f = m.flight;
  const t = Math.round(f.start + f.duration * 0.78);
  const pt = flightPosition(f, t);

  // Move seat 2 and seat 3 into range
  m.players[2].pos = { ...pt };
  m.players[3].pos = { x: pt.x + 0.02, y: pt.y };
  const serialBefore = m.serial;

  // Serve must go to designated receiver first; test open rally bounce back from team 1 to team 0
  assert.equal(hit(m, f.receiver, { technique: "clear", aimX: 0 }, t, t), null);
  assert.equal(m.serial, serialBefore + 1);

  const f2 = m.flight;
  const t2 = Math.round(f2.start + f2.duration * 0.75);
  const pt2 = flightPosition(f2, t2);
  m.players[0].pos = { ...pt2 };
  m.players[1].pos = { x: pt2.x - 0.02, y: pt2.y };
  const rallySerial = m.serial;

  // Seat 0 and Seat 1 both hit 15ms apart
  assert.equal(hit(m, 0, { technique: "smash", aimX: 0.3 }, t2, t2), null);
  const secondErr = hit(m, 1, { technique: "drop", aimX: -0.2 }, t2 + 15, t2 + 15);
  assert.equal(secondErr, "Chờ đối thủ trả cầu.");
  assert.equal(m.serial, rallySerial + 1);
  assert.equal(m.flight.sender, 0);
});

test("stepRemotePlayer advances smoothly within half-court and damps stale velocity", () => {
  const m = newMatch(0, "garden", "2v2");
  hit(m, 0, { technique: "clear" }, 50);
  m.players[2].pos = { x: 0.5, y: 0.25 };
  m.players[2].vel = { x: 0.5, y: -0.8 }; // driving toward far baseline y=0 (clamped at 0.475)

  for (let i = 0; i < 30; i++) {
    stepRemotePlayer(m, 2, 16, 100 + i * 16, 16);
  }
  assert.ok(m.players[2].pos.y <= 0.475);
  assert.ok(m.players[2].pos.x > 0.5);

  const speedFresh = Math.hypot(m.players[2].vel.x, m.players[2].vel.y);
  for (let i = 0; i < 15; i++) {
    stepRemotePlayer(m, 2, 16, 600 + i * 16, 140);
  }
  const speedStale = Math.hypot(m.players[2].vel.x, m.players[2].vel.y);
  assert.ok(speedStale < speedFresh * 0.4);
});

test("60Hz server tick advances 4-player 2v2 queued actions quickly and cheaply", () => {
  const rooms = Array.from({ length: 10 }, (_, idx) => {
    const m = newMatch(1000 + idx, "arena", "2v2");
    hit(m, 0, { technique: "clear" }, 1050);
    return m;
  });

  const t0 = performance.now();
  for (let tick = 0; tick < 60; tick++) {
    const now = 1066 + tick * 16;
    for (const m of rooms) {
      advanceRoomMatch(m, now, humans2v2);
    }
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 80, `Expected 600 ticks at 60Hz across 10 2v2 rooms < 80ms, got ${elapsedMs.toFixed(2)}ms`);
});
