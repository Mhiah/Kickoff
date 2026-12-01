// The groups this device plays in.
//
// There are two kinds, and the screens keep them apart: a group of friends lives on the Group tab,
// and a brand's group, with its own leaderboard and prize, lives on the Brand tab. A player can be
// in both kinds at once, so one of each is the one being looked at.
//
// The server holds the groups. This keeps a copy on the device so the screens can be drawn at
// once, and so a group can still be seen when the phone is offline. The copy is refreshed from the
// server whenever it can be reached.

const GROUPS_KEY = "kickoff-groups";
const NAME_KEY = "kickoff-name";

/**
 * Whether a seat in a group is this player's. A player who linked a wallet shares one seat between
 * their devices, and the seat lists all of them.
 */
export const sits = (member, player) => member.player === player || (member.players ?? []).includes(player);

/** Whether a group is a brand's. */
export const isBrand = (group) => typeof group?.brand === "string";

/**
 * @param store   from createStore() in picks.js
 * @param client  from createClient() in server.js
 * @param device  from createDevice()
 */
export function createGroups({ store, client, device }) {
  let offline = false;

  const kept = () => {
    try {
      const d = JSON.parse(store.read(GROUPS_KEY) ?? "null");
      if (d && Array.isArray(d.groups)) {
        return { groups: d.groups.filter((g) => g && typeof g.code === "string" && Array.isArray(g.members)), current: d.current ?? null, currentBrand: d.currentBrand ?? null, wallet: typeof d.wallet === "string" ? d.wallet : null };
      }
    } catch {
      // what was kept is damaged: start again
    }
    return { groups: [], current: null, currentBrand: null, wallet: null };
  };
  /**
   * Keep the groups, and which one of each kind is being looked at. A choice that is no longer
   * there falls back to the first of its kind. `look` is a code to look at now, of either kind.
   */
  const keep = (groups, look = null, wallet = kept().wallet) => {
    const was = kept();
    const pick = (list, ...wanted) => wanted.find((code) => list.some((g) => g.code === code)) ?? list[0]?.code ?? null;
    const friends = groups.filter((g) => !isBrand(g));
    const brands = groups.filter(isBrand);
    // What was kept before brands had a tab of their own could have a brand as the one being looked at.
    store.write(GROUPS_KEY, JSON.stringify({ groups, current: pick(friends, look, was.current), currentBrand: pick(brands, look, was.currentBrand, was.current), wallet }));
  };
  const put = (group) => {
    const { groups } = kept();
    keep([...groups.filter((g) => g.code !== group.code), group], group.code);
    return group;
  };
  const rememberName = (name) => store.write(NAME_KEY, String(name).trim().slice(0, 24));

  return {
    /**
     * What the screens are handed: this player and their groups.
     *   group   the group of friends being looked at, or null
     *   brand   the brand's group being looked at, or null
     *   friends, brands   every group of each kind, and `groups` is all of them
     */
    async view() {
      const { groups, current, currentBrand, wallet } = kept();
      const player = await device.player();
      const friends = groups.filter((g) => !isBrand(g));
      const brands = groups.filter(isBrand);
      const group = friends.find((g) => g.code === current) ?? friends[0] ?? null;
      const brand = brands.find((g) => g.code === currentBrand) ?? brands.find((g) => g.code === current) ?? brands[0] ?? null;
      const me = (group ?? brand)?.members.find((m) => sits(m, player)) ?? null;
      return { player, groups, friends, brands, group, brand, name: me?.name ?? store.read(NAME_KEY) ?? "", offline, wallet };
    },
    /** Ask the server which groups this device is in. Returns true if what is kept changed. */
    async refresh() {
      const before = store.read(GROUPS_KEY);
      const wasOffline = offline;
      try {
        const { groups, wallet } = await client.mine();
        keep(groups, null, wallet ?? null);
        offline = false;
      } catch (error) {
        if (!error.unreachable) throw error;
        offline = true;
      }
      return store.read(GROUPS_KEY) !== before || offline !== wasOffline;
    },
    async start({ name, playerName, plays, brand = null }) {
      const group = put(await client.startGroup({ name, playerName, plays, brand }));
      rememberName(playerName);
      return group;
    },
    async join({ code, playerName }) {
      const group = put(await client.joinGroup({ code, playerName }));
      rememberName(playerName);
      return group;
    },
    /** Choose this player's name with no group, for solo predictions. Refused if somebody else has it. */
    async name(name) {
      const answer = await client.setName({ name });
      store.write(NAME_KEY, answer.name);
      return answer.name;
    },
    /** Whoever started a brand's group says they paid a winner. Kickoff's robot reads the payment before it counts. */
    async paid({ code, place, tx }) {
      return put(await client.claimPaid({ code, place, tx }));
    },
    async setPlays({ code, plays }) {
      return put(await client.setPlays({ code, plays }));
    },
    /** Keep what the server said after a wallet was linked (lib/wallet.js): the wallet, and the groups it brought back. */
    linked({ wallet, groups }) {
      keep(groups, null, wallet);
    },
    /** Look at another of this device's groups: it becomes the one shown for its kind. */
    choose(code) {
      const { groups } = kept();
      keep(groups, code);
    },
  };
}
