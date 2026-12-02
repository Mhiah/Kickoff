#!/usr/bin/env node
// Count Kickoff's traction from X Layer: players, total points, and games predicted.
//
//   node engine/bin/traction.js              print the numbers
//   node engine/bin/traction.js --write      also rewrite the Traction part of README.md and add
//                                            today's line to docs/TRACTION.md
//
// Options:
//   --league <id>       another league's id (default: Kickoff's own)
//   --site <address>    the website to ask for the number of players on the Leaderboard
//                       (default: https://www.kick0ff.com)
//   --no-site           do not ask the website: X Layer's numbers only
//   --node <address>    an X Layer node to ask. Give it more than once to ask several, which
//                       then have to agree. Default: two nodes run by different people
//   --day <YYYY-MM-DD>  the day to write (default: today, UTC)
//   --readme <file>     the README to rewrite (default: this repository's)
//   --record <file>     the day-by-day record to add to (default: docs/TRACTION.md)
//   --json              print the numbers as JSON
//
// The points and the predictions come from X Layer and nothing else. Nothing is sent and no wallet
// is needed: it only reads. The number of players on the Leaderboard is the website's own, because
// names are kept by Kickoff's server and not on chain.

import { readFile, writeFile } from "node:fs/promises";

import { XLAYER, dayInWords, dayLine, dayOf, loadCircuits, putBlock, putDay, tableFromXLayer, tractionBlock, tractionOf } from "../src/index.js";

/** Kickoff's league on X Layer. The same id the README gives for rebuilding the leaderboard. */
const KICKOFF_LEAGUE = "0x0000000000000000000000c424ad6fe8a46a34fa9b0610959beaba8a2c6b6982";
const KICKOFF_SITE = "https://www.kick0ff.com";

function options(argv) {
  const out = { nodes: [], league: KICKOFF_LEAGUE, site: KICKOFF_SITE, json: false, write: false, day: null, readme: null, record: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") out.json = true;
    else if (a === "--write") out.write = true;
    else if (a === "--no-site") out.site = null;
    else if (a === "--node") out.nodes.push(argv[++i]);
    else if (["--league", "--site", "--day", "--readme", "--record"].includes(a)) out[a.slice(2)] = argv[++i];
    else throw new Error(`there is no option ${a}`);
  }
  if (out.day !== null && !/^\d{4}-\d{2}-\d{2}$/.test(out.day ?? "")) throw new Error("--day is a date like 2026-12-02");
  return out;
}

/** The website's own two numbers, or null if it was not asked. */
async function siteNumbers(site) {
  if (!site) return null;
  const answer = await fetch(`${site.replace(/\/$/, "")}/api/numbers`, { headers: { accept: "application/json" } });
  if (!answer.ok) throw new Error(`the website answered ${answer.status} when asked for its numbers`);
  const body = await answer.json();
  if (!Number.isSafeInteger(body?.players) || !Number.isSafeInteger(body?.points)) throw new Error("the website's numbers did not make sense");
  return { players: body.players, points: body.points };
}

async function main() {
  const opt = options(process.argv.slice(2));
  if (opt.nodes.length === 0) opt.nodes = [...XLAYER.nodes];

  const dir = new URL("../../circuits/out/", import.meta.url);
  const hex = (name) => readFile(new URL(`${name}.hex`, dir), "utf8");
  const circuits = loadCircuits({
    football: await hex("football"),
    basketball: await hex("basketball"),
    tennis: await hex("tennis"),
    result: await hex("result"),
    goalgoal: await hex("goalgoal"),
    score: await hex("score"),
  });
  const got = await tableFromXLayer({ nodes: opt.nodes, league: opt.league, circuits });
  // With more than one node asked, at least two have to have answered and agreed. A count that
  // is going to be published is not taken on one node's word.
  if (opt.write && opt.nodes.length > 1 && got.nodes.agreed < 2) throw new Error("only one X Layer node answered, so nothing was checked against another. Nothing is written");

  const chain = tractionOf(got);
  const site = await siteNumbers(opt.site);
  const day = opt.day ?? dayOf(Math.floor(Date.now() / 1000));

  if (opt.json) {
    console.log(JSON.stringify({ day, league: opt.league, chain, site }, null, 2));
  } else {
    console.log(`Kickoff on ${dayInWords(day)}, read from X Layer at block ${chain.block}.`);
    console.log(`${got.nodes.asked} X Layer ${got.nodes.asked === 1 ? "node" : "nodes"} asked, ${got.nodes.agreed} answered${got.nodes.agreed > 1 ? " and they agree" : ""}.`);
    console.log("");
    if (site) console.log(`Players on the Leaderboard     ${site.players}   (the website's own count)`);
    console.log(`Players with predictions       ${chain.players}   (on X Layer)`);
    console.log(`Total points                   ${chain.points}${site && site.points !== chain.points ? `   (the website shows ${site.points})` : ""}`);
    console.log(`Total games predicted          ${chain.predictions.all}   (${chain.predictions.football} football, ${chain.predictions.basketball} basketball)`);
    console.log(`Matches with predictions       ${chain.matches.all}   (${chain.matches.football} football, ${chain.matches.basketball} basketball)`);
    console.log(`Predictions opened and scored  ${chain.scored}`);
  }

  if (!opt.write) return;
  const root = new URL("../../", import.meta.url);
  const readme = opt.readme ?? new URL("README.md", root);
  const log = opt.record ?? new URL("docs/TRACTION.md", root);
  await writeFile(readme, putBlock(await readFile(readme, "utf8"), tractionBlock({ chain, site, day })));
  await writeFile(log, putDay(await readFile(log, "utf8"), dayLine({ chain, site, day })));
  if (!opt.json) console.log("\nREADME.md and docs/TRACTION.md now carry these numbers.");
}

main().catch((error) => {
  console.error(`Could not count: ${error.message}`);
  process.exit(1);
});
