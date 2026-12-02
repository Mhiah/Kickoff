// Kickoff's traction in numbers, counted from the record on X Layer.
//
// Three numbers are the headline: how many players, all their points added together, and how
// many predictions they have made, split into football and basketball. The points and the
// predictions are counted here from what X Layer holds and nothing else. The number of players on
// the Leaderboard is the website's own (a name is kept by the server, not on chain), so it is
// handed in from outside and shown beside what X Layer says.
//
// Everything in this file only counts and writes text. Nothing is fetched and nothing is sent.

import { BASKETBALL, isFootball } from "./picks.js";

/**
 * Count a league from what tableFromXLayer() returned.
 *
 * A prediction is counted once it is in a bundle locked on X Layer before kickoff. A match is
 * counted once it has such a bundle with at least one prediction in it.
 *
 * @returns {
 *   players      how many players have a prediction on X Layer
 *   points       all their points added together
 *   scored       how many predictions have been opened and scored
 *   predictions  { all, football, basketball }
 *   matches      { all, football, basketball }
 *   block        the X Layer block it was read at
 * }
 */
export function tractionOf(got) {
  const predictions = { all: 0, football: 0, basketball: 0 };
  const matches = { all: 0, football: 0, basketball: 0 };
  for (const match of got.matches ?? []) {
    const count = match.lock?.count ?? 0;
    if (count <= 0) continue;
    const sport = isFootball(match.sport) ? "football" : match.sport === BASKETBALL ? "basketball" : null;
    predictions.all += count;
    matches.all += 1;
    if (sport) {
      predictions[sport] += count;
      matches[sport] += 1;
    }
  }
  const table = got.table ?? [];
  return {
    players: table.length,
    points: table.reduce((sum, row) => sum + row.points, 0),
    scored: table.reduce((sum, row) => sum + row.scored, 0),
    predictions,
    matches,
    block: got.block ?? null,
  };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-02" for a time in seconds, in UTC. */
export const dayOf = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);

/** "2 December 2026" for "2026-12-02". */
export function dayInWords(day) {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const n = (value) => Number(value).toLocaleString("en-GB");
const s = (count, one, many = `${one}s`) => (count === 1 ? one : many);
/** "250 football and 130 basketball", and anything that is neither, if there is any. */
const bySport = (of) => {
  const other = of.all - of.football - of.basketball;
  return `${n(of.football)} football and ${n(of.basketball)} basketball${other > 0 ? `, and ${n(other)} other` : ""}`;
};

export const TRACTION_START = "<!-- traction:start -->";
export const TRACTION_END = "<!-- traction:end -->";

/**
 * The part of the README that is rewritten every day.
 *
 * @param chain  from tractionOf()
 * @param site   { players, points } from the website's /api/numbers, or null if it did not answer
 * @param day    "2026-12-02"
 */
export function tractionBlock({ chain, site = null, day }) {
  const players = site ? site.players : chain.players;
  const lines = [
    TRACTION_START,
    `Counted on **${dayInWords(day)}** by a job that runs by itself once a day. The record of every day is in [docs/TRACTION.md](docs/TRACTION.md).`,
    "",
    "| | |",
    "| --- | --- |",
    `| **Players** | **${n(players)}** ${site ? "on the Leaderboard" : "with predictions on X Layer"} |`,
    `| **Total points** | **${n(chain.points)}**, every player's points added together |`,
    `| **Total games predicted** | **${n(chain.predictions.all)}**: ${bySport(chain.predictions)} |`,
    "",
    `- **One name, one player.** A name can be taken only once on Kickoff, so no player is counted twice.`,
    `- The predictions were made on **${n(chain.matches.all)} real ${s(chain.matches.all, "match", "matches")}**: ${bySport(chain.matches)}. Every one was locked on X Layer before kickoff.`,
  ];
  if (site) lines.push(`- **${n(chain.players)} ${s(chain.players, "player")}** ${s(chain.players, "has", "have")} predictions on X Layer so far. The rest have joined and not had a prediction locked yet.`);
  lines.push(`- **${n(chain.scored)} ${s(chain.scored, "prediction")}** ${s(chain.scored, "has", "have")} been opened by the robot and scored. No player had to come back for it.`);
  if (site && site.points !== chain.points) lines.push(`- The Leaderboard on the website shows ${n(site.points)} points in all. The number above is the one counted from X Layer.`);
  lines.push(TRACTION_END);
  return lines.join("\n");
}

/** Put the block into the README in place of the one that is there. */
export function putBlock(readme, block) {
  const from = readme.indexOf(TRACTION_START);
  const to = readme.indexOf(TRACTION_END);
  if (from === -1 || to === -1 || to < from) throw new Error("the README has no traction part to rewrite (the two markers are missing)");
  return readme.slice(0, from) + block + readme.slice(to + TRACTION_END.length);
}

export const LOG_HEAD = "| Day | Players on the Leaderboard | Players on X Layer | Total points | Games predicted | Football | Basketball | Matches |";
const LOG_RULE = "| --- | --- | --- | --- | --- | --- | --- | --- |";

/** One day's line of the record. */
export function dayLine({ chain, site = null, day }) {
  return `| ${day} | ${site ? n(site.players) : "not read"} | ${n(chain.players)} | ${n(chain.points)} | ${n(chain.predictions.all)} | ${n(chain.predictions.football)} | ${n(chain.predictions.basketball)} | ${n(chain.matches.all)} |`;
}

/**
 * Add a day's line to the record, newest at the bottom. A day that is already there is replaced,
 * so running twice in a day leaves one line.
 */
export function putDay(log, line) {
  const day = line.split("|")[1].trim();
  const rows = log.split("\n");
  const head = rows.indexOf(LOG_HEAD);
  if (head === -1) throw new Error("the record has no table to add a day to");
  let end = head + 2;
  while (end < rows.length && rows[end].startsWith("|")) end++;
  const days = rows.slice(head + 2, end).filter((row) => row.split("|")[1].trim() !== day);
  days.push(line);
  days.sort();
  return [...rows.slice(0, head), LOG_HEAD, LOG_RULE, ...days, ...rows.slice(end)].join("\n");
}
