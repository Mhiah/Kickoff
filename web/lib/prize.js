// A brand's group and its prize: what the "Start a group" form sends, checked on the phone first so
// a slip is said in plain words before anything is sent. Kickoff's server checks it all again.

/** What a prize can be paid in. The server holds each token's real address on X Layer. */
export const PAID_IN = ["USDT", "USDC"];
export const MAX_WINNERS = 10;
export const MAX_PRIZE = 1_000_000;

/**
 * The times a brand's group can close at, for the form: each hour of the day, then the end of the
 * day, which is the one chosen to begin with. [what is sent, what is shown].
 */
export const CLOSING_TIMES = [...Array.from({ length: 24 }, (_, h) => [`${String(h).padStart(2, "0")}:00`, `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`]), ["23:59", "11:59 pm"]];

/** The months, as the form shows them. */
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A whole number someone typed, allowing spaces and commas: "1,000" is 1000. Null if it is not one. */
function whole(typed) {
  const digits = String(typed ?? "").replace(/[\s,]/g, "");
  return /^\d{1,9}$/.test(digits) ? Number(digits) : null;
}

/** An amount of a token with six places, in its smallest unit, as people write it. */
function inWords(raw) {
  const whole = (raw / 1_000_000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const rest = (raw % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return rest ? `${whole}.${rest}` : whole;
}

/** What each winner gets, in words: "100 USDT". Empty if the prize or the winners are not filled in yet. */
export function shareWords({ amount, winners, token }) {
  const prize = whole(amount);
  const people = whole(winners);
  if (!prize || !people || people > MAX_WINNERS || !PAID_IN.includes(token)) return "";
  return `${inWords((BigInt(prize) * 1_000_000n) / BigInt(people))} ${token}`;
}

/**
 * The last day, as "2026-12-06". The form asks for it as a day, a month and a year, in that order,
 * so it reads the same on every phone and computer. "" if one is missing, "none" if there is no
 * such day (31 November).
 */
function lastDayOf(typed) {
  if (typed.lastDay !== undefined) return String(typed.lastDay);
  const [d, m, y] = [whole(typed.day), whole(typed.month), whole(typed.year)];
  if (!d || !m || !y) return "";
  const real = new Date(y, m - 1, d);
  if (real.getFullYear() !== y || real.getMonth() !== m - 1 || real.getDate() !== d) return "none";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * What the form's brand boxes come to: { name, amount, winners, token, ends }.
 * `ends` is the last day at the time chosen, by this phone's own clock, in seconds. With no time
 * chosen it is midnight after the last day.
 * Throws, in plain words, at the first thing that is missing or wrong.
 * @param typed  the form's boxes: brand, amount, winners, token, day, month, year (or lastDay,
 *               "2026-12-06") and lastTime ("21:00")
 * @param now    the time, in seconds
 */
export function brandFrom(typed, now) {
  const name = String(typed.brand ?? "").trim();
  if (!name) throw new Error("Type the brand's name.");
  const amount = whole(typed.amount);
  if (!amount || amount > MAX_PRIZE) throw new Error("Type the prize as a whole number, like 300.");
  if (!PAID_IN.includes(typed.token)) throw new Error("Choose USDT or USDC.");
  const winners = whole(typed.winners);
  if (!winners || winners > MAX_WINNERS) throw new Error(`Type how many winners share the prize: 1 to ${MAX_WINNERS}.`);
  const last = lastDayOf(typed);
  if (last === "none") throw new Error("That day does not exist. Choose another.");
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(last);
  if (!day) throw new Error("Choose the group's last day.");
  const chosen = typed.lastTime === undefined || typed.lastTime === "" ? null : /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(typed.lastTime));
  if (chosen === null && typed.lastTime) throw new Error("Choose the time the group closes.");
  const [y, m, d] = [Number(day[1]), Number(day[2]) - 1, Number(day[3])];
  const ends = Math.floor((chosen ? new Date(y, m, d, Number(chosen[1]), Number(chosen[2])) : new Date(y, m, d + 1)).getTime() / 1000);
  if (!(ends > now)) throw new Error(chosen && new Date(y, m, d + 1).getTime() / 1000 > now ? "That time has already passed. Choose a later one." : "The last day has to be today or later.");
  return { name, amount, winners, token: typed.token, ends };
}
