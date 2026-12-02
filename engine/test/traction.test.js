// Kickoff's traction, counted from the record on X Layer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  BASKETBALL, FOOTBALL, LOG_HEAD, toHex, TRACTION_END, TRACTION_START, dayInWords, dayLine, dayOf, fromHex, openingsPath, putBlock, putDay, tableFromXLayer,
  tractionBlock, tractionOf,
} from "../src/index.js";
import { CIRCUITS } from "./league.js";
import { FakeNode } from "./fake-node.js";
import { LEAGUE, honestSeason } from "./chain.js";

test("a season read back from a node is counted: players, points, and predictions by sport", async () => {
  // Three players each predict three matches: one football, one basketball, one tennis.
  const { inbox, files } = await honestSeason();
  const site = Object.fromEntries(Object.entries(files).map(([match, file]) => [openingsPath(fromHex(match)), file]));
  const node = new FakeNode({ league: LEAGUE, messages: inbox.messages, files: site });
  const got = await tableFromXLayer({ node: node.ask, league: LEAGUE, circuits: CIRCUITS });

  const counted = tractionOf(got);
  assert.equal(counted.players, 3);
  assert.equal(counted.points, 12, "7 + 4 + 1, as the leaderboard built from the same record has it");
  assert.equal(counted.scored, 9);
  assert.deepEqual(counted.predictions, { all: 9, football: 3, basketball: 3 });
  assert.deepEqual(counted.matches, { all: 3, football: 1, basketball: 1 });
  assert.equal(counted.block, got.block);
});

test("only predictions locked before kickoff are counted, and a match with none is not a match played", () => {
  const row = (points, scored) => ({ points, scored });
  const counted = tractionOf({
    matches: [
      { sport: FOOTBALL, lock: { count: 4 } },
      { sport: FOOTBALL, lock: { count: 2 } },
      { sport: BASKETBALL, lock: { count: 5 } },
      { sport: BASKETBALL, lock: null }, // nothing was locked in time
      { sport: FOOTBALL, lock: { count: 0 } }, // locked, with nobody in it
      { sport: FOOTBALL }, // announced, not yet locked
    ],
    table: [row(6, 3), row(3, 4), row(0, 2)],
    block: 77,
  });
  assert.deepEqual(counted, { players: 3, points: 9, scored: 9, predictions: { all: 11, football: 6, basketball: 5 }, matches: { all: 3, football: 2, basketball: 1 }, block: 77 });
  assert.deepEqual(tractionOf({}), { players: 0, points: 0, scored: 0, predictions: { all: 0, football: 0, basketball: 0 }, matches: { all: 0, football: 0, basketball: 0 }, block: null });
});

const chain = { players: 30, points: 212, scored: 350, predictions: { all: 1380, football: 250, basketball: 1130 }, matches: { all: 41, football: 12, basketball: 29 }, block: 5 };

test("the README's part leads with the three numbers, and says one name is one player", () => {
  const block = tractionBlock({ chain, site: { players: 41, points: 212 }, day: "2026-12-02" });
  assert.ok(block.startsWith(TRACTION_START) && block.endsWith(TRACTION_END));
  assert.match(block, /Counted on \*\*2 December 2026\*\* by a job that runs by itself once a day\./);
  assert.match(block, /\| \*\*Players\*\* \| \*\*41\*\* on the Leaderboard \|/);
  assert.match(block, /\| \*\*Total points\*\* \| \*\*212\*\*, every player's points added together \|/);
  assert.match(block, /\| \*\*Total games predicted\*\* \| \*\*1,380\*\*: 250 football and 1,130 basketball \|/);
  assert.match(block, /\*\*One name, one player\.\*\* A name can be taken only once on Kickoff, so no player is counted twice\./);
  assert.match(block, /\*\*41 real matches\*\*: 12 football and 29 basketball\. Every one was locked on X Layer before kickoff\./);
  assert.match(block, /\*\*30 players\*\* have predictions on X Layer so far\./);
  assert.match(block, /\*\*350 predictions\*\* have been opened by the robot and scored\. No player had to come back for it\./);
  // The wording the project keeps to.
  assert.doesNotMatch(block, /\bpicks?\b|\bbet|\btable\b/i);
  // When the website's points and X Layer's agree, nothing more is said about it.
  assert.ok(!block.includes("The Leaderboard on the website shows"));
});

test("if the website's points differ from X Layer's, the README says so and shows X Layer's", () => {
  const block = tractionBlock({ chain, site: { players: 41, points: 215 }, day: "2026-12-02" });
  assert.match(block, /\| \*\*Total points\*\* \| \*\*212\*\*/);
  assert.match(block, /The Leaderboard on the website shows 215 points in all\. The number above is the one counted from X Layer\./);
});

test("without the website, the players are the ones X Layer shows, and it says so", () => {
  const block = tractionBlock({ chain: { ...chain, players: 1, matches: { all: 1, football: 1, basketball: 0 } }, day: "2026-12-02" });
  assert.match(block, /\| \*\*Players\*\* \| \*\*1\*\* with predictions on X Layer \|/);
  assert.match(block, /\*\*1 real match\*\*: 1 football and 0 basketball\./);
  assert.ok(!block.includes("so far"));
});

test("only the part between the two markers of the README is rewritten", () => {
  const readme = `# Kickoff\n\n## Traction\n\n${TRACTION_START}\nold numbers\n${TRACTION_END}\n\n### Verify these numbers\n\nBy hand.\n`;
  const block = tractionBlock({ chain, site: { players: 41, points: 212 }, day: "2026-12-02" });
  const next = putBlock(readme, block);
  assert.ok(next.startsWith("# Kickoff\n\n## Traction\n\n" + TRACTION_START));
  assert.ok(next.endsWith(TRACTION_END + "\n\n### Verify these numbers\n\nBy hand.\n"));
  assert.ok(!next.includes("old numbers"));
  assert.equal(putBlock(next, block), next, "writing the same day twice changes nothing");
  assert.throws(() => putBlock("# Kickoff\n", block), /no traction part/);
});

test("the record gains one line a day, in order, and a day written twice is kept once", () => {
  const start = `# Day by day\n\nSome words.\n\n${LOG_HEAD}\n| --- | --- | --- | --- | --- | --- | --- | --- |\n\nMore words.\n`;
  const one = putDay(start, dayLine({ chain, site: { players: 41, points: 212 }, day: "2026-12-02" }));
  assert.match(one, /\| 2026-12-02 \| 41 \| 30 \| 212 \| 1,380 \| 250 \| 1,130 \| 41 \|\n\nMore words\.\n$/);
  const two = putDay(one, dayLine({ chain: { ...chain, points: 220 }, site: { players: 44, points: 220 }, day: "2026-12-03" }));
  const again = putDay(two, dayLine({ chain: { ...chain, points: 230 }, site: { players: 45, points: 230 }, day: "2026-12-03" }));
  const days = again.split("\n").filter((line) => /^\| 2026-/.test(line));
  assert.deepEqual(days.map((line) => line.split("|").slice(1, 5).map((cell) => cell.trim()).join(" ")), ["2026-12-02 41 30 212", "2026-12-03 45 30 230"]);
  assert.ok(again.startsWith("# Day by day\n\nSome words.\n\n") && again.endsWith("\n\nMore words.\n"));
  // The website did not answer that day: the line says so and does not pass off another number.
  assert.match(dayLine({ chain, day: "2026-12-04" }), /^\| 2026-12-04 \| not read \| 30 \|/);
  assert.throws(() => putDay("# Day by day\n", "| 2026-12-02 |"), /no table/);
});

test("days are written out in UTC", () => {
  assert.equal(dayOf(Date.UTC(2026, 11, 2, 23, 59) / 1000), "2026-12-02");
  assert.equal(dayInWords("2026-12-02"), "2 December 2026");
  assert.equal(dayInWords("2027-01-10"), "10 January 2027");
});

// ---- the command, from two nodes and the website to the two files

/** Something that answers on this computer until it is closed. */
async function listen(handler) {
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", async () => {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify(await handler(request, body)));
    });
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return { address: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => server.close(done)) };
}

/** An X Layer node holding a season, answering over the web. Honest nodes of one chain hold the same season. */
async function nodeOnTheWeb(season, change = (messages) => messages) {
  const site = Object.fromEntries(Object.entries(season.files).map(([match, file]) => [openingsPath(fromHex(match)), file]));
  const node = new FakeNode({ league: LEAGUE, messages: change(season.inbox.messages), files: site });
  return listen(async (request, body) => {
    const { id, method, params } = JSON.parse(body);
    try {
      return { jsonrpc: "2.0", id, result: await node.ask(method, params) };
    } catch (error) {
      return { jsonrpc: "2.0", id, error: { code: error.code ?? -32000, message: error.message } };
    }
  });
}

const COMMAND = fileURLToPath(new URL("../bin/traction.js", import.meta.url));
const run = (args) => new Promise((done) => execFile(process.execPath, [COMMAND, ...args], (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })));

async function twoFiles() {
  const dir = await mkdtemp(join(tmpdir(), "kickoff-traction-"));
  const readme = join(dir, "README.md");
  const record = join(dir, "TRACTION.md");
  await writeFile(readme, `# Kickoff\n\n## Traction\n\n${TRACTION_START}\nby hand\n${TRACTION_END}\n\nThe rest.\n`);
  await writeFile(record, `# Day by day\n\n${LOG_HEAD}\n| --- | --- | --- | --- | --- | --- | --- | --- |\n\nThe rest.\n`);
  return { readme, record };
}

test("the command reads two nodes and the website, prints the numbers, and writes both files", async () => {
  const season = await honestSeason();
  const [a, b] = [await nodeOnTheWeb(season), await nodeOnTheWeb(season)];
  const website = await listen(async (request) => (request.url === "/api/numbers" ? { players: 5, points: 12 } : { error: "no" }));
  const { readme, record } = await twoFiles();
  const from = ["--league", `0x${toHex(LEAGUE)}`, "--node", a.address, "--node", b.address, "--site", website.address, "--day", "2026-12-02", "--readme", readme, "--record", record];
  try {
    // A look writes nothing.
    const look = await run(from);
    assert.equal(look.code, 0, look.stderr);
    assert.match(look.stdout, /2 X Layer nodes asked, 2 answered and they agree\./);
    assert.match(look.stdout, /Players on the Leaderboard\s+5 /);
    assert.match(look.stdout, /Total points\s+12\n/);
    assert.match(look.stdout, /Total games predicted\s+9 +\(3 football, 3 basketball\)/);
    assert.match(await readFile(readme, "utf8"), /by hand/);

    const wrote = await run([...from, "--write"]);
    assert.equal(wrote.code, 0, wrote.stderr);
    const text = await readFile(readme, "utf8");
    assert.match(text, /Counted on \*\*2 December 2026\*\*/);
    assert.match(text, /\| \*\*Players\*\* \| \*\*5\*\* on the Leaderboard \|/);
    assert.match(text, /\| \*\*Total points\*\* \| \*\*12\*\*/);
    assert.match(text, /\| \*\*Total games predicted\*\* \| \*\*9\*\*: 3 football and 3 basketball, and 3 other \|/);
    assert.ok(text.startsWith("# Kickoff\n\n## Traction\n\n") && text.endsWith("\n\nThe rest.\n") && !text.includes("by hand"));
    assert.match(await readFile(record, "utf8"), /\| 2026-12-02 \| 5 \| 3 \| 12 \| 9 \| 3 \| 3 \| 3 \|\n\nThe rest\.\n$/);

    // The same day again leaves one line.
    assert.equal((await run([...from, "--write"])).code, 0);
    assert.equal((await readFile(record, "utf8")).split("\n").filter((line) => line.startsWith("| 2026-")).length, 1);
  } finally {
    await Promise.all([a.close(), b.close(), website.close()]);
  }
});

test("nothing is written when the nodes disagree, or when the website does not answer", async () => {
  const season = await honestSeason();
  const honest = await nodeOnTheWeb(season);
  const short = await nodeOnTheWeb(season, (messages) => messages.slice(0, -1)); // a node that leaves the last result out
  const website = await listen(async () => ({ players: 5, points: 12 }));
  const silent = await listen(async () => ({ sorry: true }));
  const { readme, record } = await twoFiles();
  const files = ["--league", `0x${toHex(LEAGUE)}`, "--day", "2026-12-02", "--readme", readme, "--record", record, "--write"];
  try {
    const split = await run([...files, "--node", honest.address, "--node", short.address, "--site", website.address]);
    assert.notEqual(split.code, 0);
    assert.match(split.stderr, /Could not count/);
    const unheard = await run([...files, "--node", honest.address, "--node", honest.address, "--site", silent.address]);
    assert.notEqual(unheard.code, 0);
    assert.match(unheard.stderr, /the website's numbers did not make sense/);
    assert.match(await readFile(readme, "utf8"), /by hand/);
    assert.ok(!(await readFile(record, "utf8")).includes("2026-12-02"));
  } finally {
    await Promise.all([honest.close(), short.close(), website.close(), silent.close()]);
  }
});
