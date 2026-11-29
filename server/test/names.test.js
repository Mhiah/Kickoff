// A match can gain its teams' full names without becoming a different match.
import { test } from "node:test";
import assert from "node:assert/strict";

import { sealPick, toHex } from "../../engine/src/index.js";
import { device, serverWithFixtures } from "./helpers.js";

test("a listed game gains its full names, keeps its id and short names, and keeps every prediction sealed on it", async () => {
  const s = await serverWithFixtures();
  const who = await device();
  const game = s.f.basketball;
  const p = await sealPick({ league: s.kickoff.league, match: game.id, sport: game.sport, pick: { winner: "home", band: "B" }, player: who.player });
  assert.equal((await s.post(who, "/api/picks", { match: game.id, fingerprint: toHex(p.fingerprint) })).status, 200);

  const full = { ...game, homeFull: "Cleveland Cavaliers", awayFull: "Miami Heat" };
  assert.equal((await s.robot("/api/admin/fixtures", { fixtures: [full] })).status, 200);
  const seen = (await s.get(`/api/matches/${game.id}`)).body;
  assert.deepEqual([seen.fixture.home, seen.fixture.away, seen.fixture.homeFull, seen.fixture.awayFull, seen.fixture.label, seen.sealedCount], [game.home, game.away, "Cleveland Cavaliers", "Miami Heat", game.label, 1]);
  const listed = (await s.get("/api/fixtures")).body.fixtures.filter((f) => f.id === game.id);
  assert.deepEqual(listed.map((f) => [f.home, f.homeFull]), [[game.home, "Cleveland Cavaliers"]]);
});

test("CHEAT: the label, which the id is made from, still cannot be changed", async () => {
  const s = await serverWithFixtures();
  const game = s.f.basketball;
  const r = await s.robot("/api/admin/fixtures", { fixtures: [{ ...game, label: "NBA: Cleveland Cavaliers v Miami Heat" }] });
  assert.equal(r.status, 409);
});
