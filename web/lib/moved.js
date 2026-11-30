// Kickoff's address changed. It began at kickoff-two-xi.vercel.app and is now kick0ff.com.
//
// A browser keeps a player's key under the address the player used, and never lets another
// address read it. So the old address carries the player across itself, the moment it is opened:
//
//   at the old address   if this browser holds a key, it is locked with a one-time code and left
//                        with Kickoff's server, exactly as "Move to another phone" does (move.js),
//                        and the browser is sent to the new address with the code. With no key
//                        there is nobody to carry, and the browser is simply sent there.
//   at the new address   the code is used at once: this browser becomes that player, the code is
//                        taken out of the address, and the page opens on the screen asked for.
//
// A code is only taken from the address when the browser has just come from the old address.
// A link somebody made up, with a code of their own in it, does nothing. Kickoff's pages send no
// referrer at all, so the old address sends the browser on through a link that names its own
// site and nothing else (app.js).
//
// If the copy cannot be left (no connection), the old address stays open and works as it did.
// Adding ?stay to the old address also keeps it open, for the rare browser that needs a hand.

export const HOME = "https://kick0ff.com";
export const OLD_HOSTS = Object.freeze(["kickoff-two-xi.vercel.app"]);

const DEVICE_KEY = "kickoff-device";
/** A screen's address inside Kickoff, like #/league or #/pick/ab12. Anything else is dropped. */
const SCREEN = /^#\/[A-Za-z0-9/_-]+$/;
const ARRIVE = /^#\/arrive\/([A-Za-z0-9]{8})(?:\?to=([^?#]*))?$/;

/** Where the old address sends a browser: the same screen at the new address, with the code if there is one. */
export function wayOut({ hash = "", code = null }) {
  const to = SCREEN.test(hash) ? hash : "";
  if (!code) return `${HOME}/${to}`;
  return `${HOME}/#/arrive/${code}${to ? `?to=${encodeURIComponent(to)}` : ""}`;
}

/** What an arriving address carries: { code, to }, or null if it is not one. */
export function arriving(hash = "") {
  const found = ARRIVE.exec(hash);
  if (!found) return null;
  let to = "";
  try {
    to = decodeURIComponent(found[2] ?? "");
  } catch {
    // Not something that can be read: open the first screen.
  }
  return { code: found[1], to: SCREEN.test(to) ? to : "" };
}

/** Whether a page was reached straight from one of Kickoff's old addresses. */
function fromOldAddress(cameFrom) {
  try {
    return OLD_HOSTS.includes(new URL(cameFrom).hostname);
  } catch {
    return false;
  }
}

/**
 * Called once as the page opens, before anything is drawn.
 *
 * @param host       this page's host name
 * @param search     this page's query, like "?stay"
 * @param hash       this page's hash
 * @param cameFrom   the address the browser came from (document.referrer)
 * @param store      from createStore() in picks.js
 * @param startMove  leaves this browser's locked copy with the server; gives { code }
 * @param finishMove takes a code and makes this browser that player
 * @param go         sends the browser to another address
 * @param tidy       puts a clean hash in the address, with nothing kept in the browser's history
 * @param reload     opens the page again from the start
 * @returns "gone" if the browser is leaving this page or opening it again, otherwise "here"
 */
export async function onOpening({ host, search = "", hash = "", cameFrom = "", store, startMove, finishMove, go, tidy, reload }) {
  if (OLD_HOSTS.includes(host)) {
    if (/[?&]stay\b/.test(search)) return "here";
    if (!store.read(DEVICE_KEY)) {
      go(wayOut({ hash }));
      return "gone";
    }
    try {
      const { code } = await startMove();
      go(wayOut({ hash, code }));
      return "gone";
    } catch {
      return "here";
    }
  }
  const carried = arriving(hash);
  if (!carried) return "here";
  // The code never stays in the address, whatever happens next.
  tidy(carried.to || "#/");
  if (!fromOldAddress(cameFrom)) return "here";
  try {
    await finishMove(carried.code);
  } catch {
    // The copy had run out, or there is no connection. This browser stays as it was, and the old
    // address will carry the player again the next time it is opened.
    return "here";
  }
  reload();
  return "gone";
}
