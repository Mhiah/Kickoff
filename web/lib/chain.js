// What X Layer itself holds about Kickoff, read by this browser.
//
// This does not ask Kickoff's server anything. It asks an X Layer node for the league's records
// (which matches were announced, when each was locked, what results were given, which picks were
// opened) and works out the points from them with the published scoring circuits. That is what
// lets a player check Kickoff instead of trusting it.
//
// The last answer is kept on the device so a screen can be drawn at once.

import { toHex } from "../engine/bytes.js";
import { PUBLISHED } from "../engine/published.js";
import { loadCircuits } from "../engine/score.js";
import { XLAYER, tableFromXLayer } from "../engine/xlayer.js";

const CHAIN_KEY = "kickoff-chain";
const hex = (x) => (typeof x === "string" ? x.toLowerCase().replace(/^0x/, "") : toHex(x));

/**
 * @param store  from createStore() in picks.js
 * @param node   the X Layer node to ask
 * @param read   what does the reading. Only tests give another.
 * @param now    a function giving the time in seconds
 */
export function createChain({ store, node = null, nodes = XLAYER.nodes, read = tableFromXLayer, now = () => Math.floor(Date.now() / 1000) }) {
  let circuits = null;
  const kept = () => {
    try {
      const d = JSON.parse(store.read(CHAIN_KEY) ?? "null");
      if (d && typeof d.league === "string" && d.matches && d.points) return d;
    } catch {
      // what was kept is damaged: start again
    }
    return null;
  };
  const self = {
    /** True if the last try got nothing it could trust from X Layer. What is kept is then from an earlier read. */
    unreachable: false,
    /** The two nodes that gave different answers about the record on the last read, or null. */
    disagree: null,
    /**
     * What X Layer held when last read, or null if it has not been read for this league.
     * @returns {
     *   at, block   when it was read (seconds), and X Layer's block number then
     *   matches     { "<match id>": { kickoff, state, label, lock: { at, count, root, tx } or null } }
     *               `lock` is the lock in force: the last one stamped before kickoff. `label`
     *               is the match as it was announced: "Premier League: Arsenal v Chelsea"
     *   points      { "<player id>": { points, threes, ones } }, from opened picks and results
     *   scored      { "<player id>": [["<match id>", points], ...] } for the players asked about:
     *               each match that gave them points. A brand's leaderboard counts only its own
     *               matches, so its points are added up from these. Missing in what an older
     *               version kept, until X Layer is read again
     *   joined      { "<player id>": when they joined Kickoff, in seconds }, as the league published
     *               it with the opened picks. Players level on points are ordered by it.
     * }
     */
    view(league) {
      const d = kept();
      return d && d.league === league ? { ...d, joined: d.joined ?? {} } : null;
    },
    /**
     * Read X Layer again.
     * @param league   Kickoff's id, 64 hex digits
     * @param players  player ids to work out points for, even if they have none
     * @returns true if what is kept changed
     */
    async refresh({ league, players = [] }) {
      const before = store.read(CHAIN_KEY);
      try {
        circuits ??= loadCircuits(PUBLISHED);
        // Several nodes, run by different people, which have to agree. A single `node` is for tests.
        const built = await read({ ...(node ? { node } : { nodes }), league, circuits, players });
        const txOf = new Map(built.messages.map((m) => [m.index, m.tx ?? null]));
        const matches = {};
        for (const m of built.matches) {
          const inForce = m.locks.filter((l) => l.inTime).at(-1);
          matches[hex(m.id)] = {
            kickoff: m.kickoff,
            state: m.state,
            label: m.label ?? "",
            lock: inForce ? { at: inForce.lockedAt, count: inForce.count, root: hex(inForce.root), tx: txOf.get(inForce.index) ?? null } : null,
          };
        }
        const points = {};
        const joined = {};
        for (const row of built.table) {
          points[hex(row.player)] = { points: row.points, threes: row.threes, ones: row.ones };
          if (Number.isSafeInteger(row.joined)) joined[hex(row.player)] = row.joined;
        }
        const scored = {};
        for (const player of players) {
          const id = hex(player);
          scored[id] = (built.records?.[id] ?? []).filter((line) => line.state === "scored" && line.points > 0).map((line) => [hex(line.match), line.points]);
        }
        store.write(CHAIN_KEY, JSON.stringify({ league, at: now(), block: built.block, nodes: built.nodes ?? null, matches, points, joined, scored }));
        self.unreachable = false;
        self.disagree = null;
      } catch (error) {
        // Nothing new is taken, whether no node answered or two of them disagreed. The screen says
        // the same short thing for both; which two disagreed is kept here for anyone looking closer.
        self.disagree = error?.nodesDisagree ?? null;
        self.unreachable = true;
      }
      return store.read(CHAIN_KEY) !== before;
    },
  };
  return self;
}
