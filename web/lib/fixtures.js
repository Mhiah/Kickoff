// The matches to pick.
//
// Real matches come from Kickoff's server, which gets them from live sports data. A copy is kept
// on the device so the screens can be drawn at once and offline. Until real matches are on the
// server's list, the made-up ones in data/sample.js are shown instead, and the screens say so.
//
// A match from the server is only used if this device works out the same id for it from its facts
// (the competition, the two sides and the start time). So a pick is always sealed for the match
// the screen shows, whatever a server says.

import { BASKETBALL, FOOTBALL, FOOTBALL_MARKETS } from "../engine/picks.js";
import { matchIdOf } from "./picks.js";

const FIXTURES_KEY = "kickoff-fixtures";
const SPORT = { football: FOOTBALL, basketball: BASKETBALL };
const HOUR = 3600;
const REPLACED = "now three predictions";

/**
 * A football match is three predictions, and so three matches on the list, with the same teams
 * and the same kickoff. This ties them together: each is told its `group` (their ids, in the
 * order result, goal goal, exact score), and the first is the `lead`, the one a list of matches
 * shows. Every other match is a group of one and its own lead.
 */
export function together(fixtures) {
  const groups = new Map();
  for (const [id, f] of Object.entries(fixtures)) {
    if (!FOOTBALL_MARKETS.includes(f.sport)) {
      f.group = [id];
      f.lead = true;
      continue;
    }
    const key = `${f.comp}|${f.home}|${f.away}|${f.kickoff}`;
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  for (const ids of groups.values()) {
    ids.sort((a, b) => FOOTBALL_MARKETS.indexOf(fixtures[a].sport) - FOOTBALL_MARKETS.indexOf(fixtures[b].sport));
    ids.forEach((id, i) => {
      fixtures[id].group = ids;
      fixtures[id].lead = i === 0;
    });
  }
  return fixtures;
}

/**
 * @param store         from createStore() in picks.js
 * @param client        from createClient() in server.js
 * @param competitions  the competitions Kickoff covers
 * @param sample        { league, fixtures(now) }: the made-up matches, shown only until Kickoff's list first has real ones
 */
export function createFixtures({ store, client, competitions, sample }) {
  const kept = () => {
    try {
      const d = JSON.parse(store.read(FIXTURES_KEY) ?? "null");
      if (d && typeof d.league === "string" && Array.isArray(d.fixtures)) return d;
    } catch {
      // what was kept is damaged: treat it as nothing
    }
    return null;
  };

  return {
    /**
     * What the screens are handed: { real, league, fixtures, matchIds }.
     * `fixtures` is by id. For a real match the id is its match id.
     * `member` is whether this player is in a real group. The made-up matches are only for a
     * phone whose player is in no group, while Kickoff's list has never had a real match on it.
     */
    async view(now, { member = false } = {}) {
      const d = kept();
      const fixtures = {};
      const matchIds = {};
      for (const f of d?.fixtures ?? []) {
        const competition = competitions[f?.comp];
        if (!competition || !Number.isSafeInteger(f.kickoff)) continue;
        const market = competition.sport === "football" && FOOTBALL_MARKETS.includes(f.sport);
        if (SPORT[competition.sport] !== f.sport && !market) continue;
        // A football match first listed as one prediction, whose place the three have taken.
        if (f.state === "void" && f.note === REPLACED) continue;
        if (typeof f.home !== "string" || typeof f.away !== "string" || typeof f.id !== "string") continue;
        // A match stays within reach while it is being played, however long that takes, so the list
        // can keep it until its result is in. One that is over is kept a little while for the
        // screens that still need it (the list itself drops it at once), and one whose result never
        // arrives is let go after half a day.
        const over = f.state === "final" || f.state === "void";
        if (f.kickoff < now - (over ? 3 : 12) * HOUR || f.kickoff > now + 8 * 24 * HOUR) continue;
        const fixture = { comp: f.comp, home: f.home, away: f.away, kickoff: f.kickoff, state: f.state, real: true, sport: f.sport };
        // The teams' full names, where the list has them: shown on the list of matches only.
        if (typeof f.homeFull === "string" && f.homeFull) fixture.homeFull = f.homeFull;
        if (typeof f.awayFull === "string" && f.awayFull) fixture.awayFull = f.awayFull;
        // How locking this match's picks on X Layer went, once Kickoff's robot has said.
        if (f.lock === "locked" || f.lock === "missed") fixture.lock = f.lock;
        let id;
        try {
          id = await matchIdOf(d.league, fixture, competitions);
        } catch {
          continue;
        }
        if (id !== f.id) continue; // the facts do not make the id the server gave: not shown
        fixtures[id] = fixture;
        matchIds[id] = id;
      }
      together(fixtures);
      if (Object.keys(fixtures).length > 0) return { real: true, league: d.league, fixtures, matchIds };
      // No real match is on the list right now. Once Kickoff's list has had real matches on it,
      // or this player is in a real group, nothing made up is shown in their place: the screens
      // say that no matches are on the list. `league` is null if the list has never arrived.
      if (member || d?.fixtures.length > 0) return { real: true, league: d?.league ?? null, fixtures: {}, matchIds: {} };

      // Made-up matches, shown until a real one has been on the list. A football one is three
      // predictions here too: the first keeps the match's own key, so its link stays the same.
      const made = {};
      for (const [id, fixture] of Object.entries(sample.fixtures(now))) {
        if (competitions[fixture.comp]?.sport !== "football") {
          made[id] = fixture;
          continue;
        }
        FOOTBALL_MARKETS.forEach((sport, i) => {
          made[i === 0 ? id : `${id}.${sport}`] = { ...fixture, sport };
        });
      }
      for (const [id, fixture] of Object.entries(made)) matchIds[id] = await matchIdOf(sample.league, fixture, competitions);
      return { real: false, league: sample.league, fixtures: together(made), matchIds };
    },
    /** Ask the server for its list. Returns true if what is kept changed. Offline, nothing changes. */
    async refresh() {
      const before = store.read(FIXTURES_KEY);
      try {
        const { league, fixtures } = await client.fixtures();
        store.write(FIXTURES_KEY, JSON.stringify({ league, fixtures }));
      } catch {
        return false;
      }
      return store.read(FIXTURES_KEY) !== before;
    },
  };
}
