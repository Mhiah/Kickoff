// How often one place may ask: new players, and wrong group codes, are counted by where they come from.
import { test } from "node:test";
import assert from "node:assert/strict";

import { sealPick, toHex } from "../../engine/src/index.js";
import { NEWCOMERS_FULL, NEWCOMERS_LASTS, NEWCOMERS_MOST, WRONG_CODES_LASTS, WRONG_CODES_MOST } from "../src/kickoff.js";
import { device, serverWithFixtures } from "./helpers.js";

/** Send as a device at an internet address, the way the host hands a request over. */
const from = (s, address) => ({
  post: async (who, path, payload = {}) => s.handle({ method: "POST", path, headers: { "x-forwarded-for": address }, body: await who.sign("POST", path, payload, s.clock.now) }),
  get: (path) => s.handle({ method: "GET", path, headers: { "x-forwarded-for": address }, body: null }),
});
const players = async (s) => (await s.get("/api/numbers")).body.players;

test("CHEAT: a script cannot make up players without end from one place, by name or by a first prediction", async () => {
  const s = await serverWithFixtures();
  const here = from(s, "203.0.113.7");
  for (let i = 0; i < NEWCOMERS_MOST; i++) {
    const made = await here.post(await device(), "/api/me/name", { name: `Made up ${i}` });
    assert.equal(made.status, 200, `player ${i}: ${made.body.error ?? ""}`);
  }
  assert.equal(await players(s), NEWCOMERS_MOST);

  // One more, by name.
  const more = await here.post(await device(), "/api/me/name", { name: "One too many" });
  assert.deepEqual([more.status, more.body.error], [429, NEWCOMERS_FULL]);
  // And by the other way onto the Leaderboard: a first prediction with no name.
  const quiet = await device();
  const p = await sealPick({ league: s.kickoff.league, match: s.f.basketball.id, sport: s.f.basketball.sport, pick: { winner: "home", band: "B" }, player: quiet.player });
  const sealed = await here.post(quiet, "/api/picks", { match: s.f.basketball.id, fingerprint: toHex(p.fingerprint) });
  assert.deepEqual([sealed.status, sealed.body.error], [429, NEWCOMERS_FULL]);
  // And by starting or joining a group.
  const started = await here.post(await device(), "/api/groups", { name: "Fakes", playerName: "Faker" });
  assert.equal(started.status, 429);
  assert.equal(await players(s), NEWCOMERS_MOST, "nobody was added past the limit");
});

test("the limit on new players is for one place and one hour, and never touches someone who already plays", async () => {
  const s = await serverWithFixtures();
  const here = from(s, "203.0.113.7");
  const first = await device();
  assert.equal((await here.post(first, "/api/me/name", { name: "Ada" })).status, 200);
  for (let i = 1; i < NEWCOMERS_MOST; i++) await here.post(await device(), "/api/me/name", { name: `Fill ${i}` });
  assert.equal((await here.post(await device(), "/api/me/name", { name: "Late" })).status, 429);

  // Someone who already plays, at the same place: changing a name, starting a group and predicting all go on.
  assert.equal((await here.post(first, "/api/me/name", { name: "Ada B" })).status, 200);
  assert.equal((await here.post(first, "/api/groups", { name: "Sunday", playerName: "Ada B" })).status, 200);
  const p = await sealPick({ league: s.kickoff.league, match: s.f.basketball.id, sport: s.f.basketball.sport, pick: { winner: "home", band: "B" }, player: first.player });
  assert.equal((await here.post(first, "/api/picks", { match: s.f.basketball.id, fingerprint: toHex(p.fingerprint) })).status, 200);

  // Someone new at another place is not held up by this one.
  assert.equal((await from(s, "198.51.100.20").post(await device(), "/api/me/name", { name: "Elsewhere" })).status, 200);
  // After the hour, this place is open again.
  s.clock.now += NEWCOMERS_LASTS;
  assert.equal((await here.post(await device(), "/api/me/name", { name: "Next hour" })).status, 200);
});

test("a name that is taken does not count against the place it was asked from", async () => {
  const s = await serverWithFixtures();
  const here = from(s, "203.0.113.7");
  assert.equal((await here.post(await device(), "/api/me/name", { name: "Ada" })).status, 200);
  for (let i = 0; i < NEWCOMERS_MOST + 5; i++) assert.equal((await here.post(await device(), "/api/me/name", { name: "ada" })).status, 409);
  // Only Ada was counted, so there is still room for everyone but one.
  for (let i = 1; i < NEWCOMERS_MOST; i++) assert.equal((await here.post(await device(), "/api/me/name", { name: `Real ${i}` })).status, 200);
  assert.equal((await here.post(await device(), "/api/me/name", { name: "Over" })).status, 429);
});

test("CHEAT: group codes cannot be guessed at: a place gets a few wrong ones, then is told nothing for ten minutes", async () => {
  const s = await serverWithFixtures();
  const host = await device();
  const made = await s.post(host, "/api/groups", { name: "Ballers", playerName: "Bola" });
  const code = made.body.code;
  const here = from(s, "203.0.113.7");

  // A right code is never counted, however often it is asked for.
  for (let i = 0; i < WRONG_CODES_MOST + 5; i++) assert.equal((await here.get(`/api/groups/${code}`)).status, 200);
  // Wrong ones are.
  for (let i = 0; i < WRONG_CODES_MOST; i++) {
    const miss = await here.get(`/api/groups/BALLERS-${String(i).padStart(4, "0")}`);
    assert.deepEqual([miss.status, miss.body.error], [404, "There is no group with that code."]);
  }
  // Now this place is told nothing, whether the code is wrong or right, by looking or by joining.
  const shut = "Too many wrong codes from this connection. Wait ten minutes, then try again.";
  assert.deepEqual([(await here.get("/api/groups/BALLERS-9999")).status, (await here.get("/api/groups/BALLERS-9999")).body.error], [429, shut]);
  assert.equal((await here.get(`/api/groups/${code}`)).status, 429);
  assert.equal((await here.post(await device(), `/api/groups/${code}/join`, { playerName: "Guesser" })).status, 429);
  assert.equal((await s.get(`/api/groups/${code}`)).body.members.length, 1, "the guesser did not get in");

  // Another place is not held up, and a code that is not even a code is not counted as a guess.
  const there = from(s, "198.51.100.20");
  assert.equal((await there.get(`/api/groups/${code}`)).status, 200);
  for (let i = 0; i < WRONG_CODES_MOST + 5; i++) assert.equal((await there.get("/api/groups/not-a-code")).status, 400);
  assert.equal((await there.get(`/api/groups/${code}`)).status, 200);

  // After ten minutes the first place may ask again.
  s.clock.now += WRONG_CODES_LASTS;
  assert.equal((await here.get(`/api/groups/${code}`)).status, 200);
});

test("no internet address is kept: what is counted is a scrambled form of it", async () => {
  const s = await serverWithFixtures();
  const here = from(s, "203.0.113.7");
  await here.post(await device(), "/api/me/name", { name: "Ada" });
  await here.get("/api/groups/BALLERS-0000");
  const kept = JSON.stringify([...s.store.values.entries()]);
  assert.ok(!kept.includes("203.0.113.7"), "the address itself is nowhere in what the server keeps");
  assert.match(kept, /"newcomers:[0-9a-f]{32}"/);
  assert.match(kept, /"wrong-codes:[0-9a-f]{32}"/);
});

test("with nothing saying where a request came from, as on a laptop, nothing is counted", async () => {
  const s = await serverWithFixtures();
  for (let i = 0; i < NEWCOMERS_MOST + 3; i++) assert.equal((await s.post(await device(), "/api/me/name", { name: `Local ${i}` })).status, 200);
  for (let i = 0; i < WRONG_CODES_MOST + 3; i++) assert.equal((await s.get("/api/groups/BALLERS-0001")).status, 404);
});

test("an address with a code that cannot be read is told it is not a code", async () => {
  const s = await serverWithFixtures();
  const odd = await s.get("/api/groups/%E0%A4%A");
  assert.deepEqual([odd.status, odd.body.error], [400, "That is not a group code. A code looks like BALLERS-4821."]);
});
