# web

The Kickoff website.

> [!NOTE]
> **Live** at <https://kick0ff.com>, with real matches, and kept as a copy on X Layer at
> <https://5-2-409.tapekit.org>. Every screen works in light and dark, on a phone and on a
> computer. A prediction is sealed on the player's own device, sent to Kickoff's server with a
> locked copy that only Kickoff's robot can open after kickoff, locked on X Layer before the match
> starts, and opened and scored afterwards without the player coming back.
> A copy of the site that has never had a real match on its list shows made-up ones, and says so at
> the foot of each of those screens.

## The screens

| Screen | Address | What it shows |
| --- | --- | --- |
| First page | `#/` for someone new | One box for a name. If the name already plays, the box changes to ask for the code from their other device |
| Home | `#/` | Three ways to play: Solo prediction, Join with a code, Start a group |
| League | `#/league` | The player's own numbers, this week's matches, the Leaderboard of everyone and of their group, and the matches already played |
| Make a prediction | `#/pick/<match>` | Football: the result, Goal Goal and the exact score. Basketball: the winner and by how much. Opened from a brand, it stays on the Brand tab |
| Match | `#/match/<match>` | What everyone said, the result, and the points |
| My record | `#/record` | One player's predictions and points, and the way to another device |
| Check | `#/check` | What X Layer holds, read by the browser itself: each lock, each result, and the Leaderboard rebuilt from them |
| Group | `#/group` | A group of friends. Start one or join one with a code. Then: the invite code, the competitions the group plays, the players |
| Brand | `#/brand` | A brand's group, apart from everything else. Join one with its code or start one. Then: its prize and when it closes, its own matches, its own Leaderboard, and the code to copy |

## The look

- **Georgia** for all the text. Android phones do not have Georgia, so
  [Gelasio](https://github.com/SorkinType/Gelasio), a free typeface drawn to the same measurements,
  ships with the site as the stand-in. Its licence is in [`fonts/OFL.txt`](fonts/OFL.txt).
- **Glass panels** on one plain background colour. There are no gradients anywhere, and a test
  fails if one is added.
- **Light and dark.** A visitor first sees whichever their own device is set to. The small switch
  at the end of the top row changes it, and the choice is remembered on that device.
- **A colour for each competition**, shown as a dot beside its name: pink for the Premier League,
  blue for the Champions League, purple for La Liga, green for Serie A, yellow for the NBA, orange for the WNBA. Red is used only for
  things that were refused.

## Making a prediction

1. The first time someone plays, their device makes its own key. The player id comes from that key.
   There is no sign-up. A wallet is optional: a player can link one, and in a brand's group they
   link their OKX wallet so a prize can be paid into it on X Layer.
2. Pressing "Seal my predictions" works out each prediction's fingerprint with the engine, using a
   fresh 32-byte secret. The fingerprint covers the match, the player and the prediction, as
   [engine/README.md](../engine/README.md) sets out.
3. The prediction, the secret and the fingerprint are kept in that browser's own storage. The
   fingerprint goes to Kickoff's server, with a copy of the prediction locked so that only
   Kickoff's robot can open it, and only after kickoff. The server signs a short note saying it
   took the prediction, and the phone keeps that note.
4. The screen then shows the player their own prediction. Nobody else can see it before kickoff.
   The match is marked as sealed on the list.

A prediction can be changed until predictions close, ten minutes before the start. Changing it
seals it again with a new secret, so the same prediction sealed twice does not look the same from
outside.

**What to know:**

- **The prediction lives in the browser's storage.** If that is cleared, this phone can no longer
  open it. A prediction that reached Kickoff is still opened by Kickoff's robot after kickoff, and
  a player who moved to another device with a one-time code has the prediction there too.
- **Private browsing may keep nothing.** The prediction then lasts for the visit only, and the
  screen says so.
- **A match's id is made from its facts,** kickoff time included. If a match moves, it is a
  different match, and a prediction sealed for the old one does not count for the new one.

## How it is built

Plain files that a browser runs as they are: no framework, no build step, nothing to install, and
nothing loaded from anywhere else. That keeps the site small enough to publish on chain through
TapeOut's site store, where every file has to stand on its own. It is published there.

Each screen is a plain function that returns HTML as text, so the screens can be drawn and checked
without a browser.

The site carries its own copy of the sealing code in `engine/`, because every file it uses has to
be inside this folder. The copy is made by `node web/scripts/sync-engine.js` and never edited by
hand. A test fails if it differs from the engine by a single byte.

| File | What it is |
| --- | --- |
| `index.html` | The one page. Everything else is drawn into it. |
| `styles.css` | The whole look, light and dark |
| `theme.js` | Light or dark, decided before the page is drawn so there is no flash |
| `app.js` | Which screen to show, and what the buttons do |
| `screens.js` | The screens |
| `lib/picks.js` | Sealing a prediction on the device and keeping it there |
| `lib/device.js` | This device's own key, and the player id made from it |
| `lib/server.js` | Talking to Kickoff's server, with everything signed by the device's key |
| `lib/fixtures.js` | The matches to predict: real ones from the server. Made-up ones only until the list first has a real match, and never for a player in a real group |
| `lib/sync.js` | Carrying a sealed prediction through: sent, receipt checked, opened after kickoff |
| `lib/move.js` | Moving a player to another device with a one-time code |
| `lib/moved.js` | Carrying a player from Kickoff's first address to kick0ff.com |
| `lib/wallet.js` | Linking a wallet to a player. Nobody has to |
| `lib/prize.js` | A brand's group and its prize, checked on the phone before it is sent |
| `lib/chain.js` | What X Layer holds about Kickoff, read by the browser for the Check tab |
| `lib/table.js` | The Leaderboards, as Kickoff's server last worked them out |
| `lib/card.js` | The card of a finished match, drawn in the browser and saved as a picture |
| `lib/groups.js` | The groups this device plays in, kept on the device so they show at once and offline |
| `config.js` | Where Kickoff's server is |
| `lib/time.js` | Times as the screens show them, and when predictions close |
| `lib/html.js` | Small pieces every screen uses: the mark, the switch, the time stamp |
| `lib/standings.js` | Turning predictions into a Leaderboard, with shared places |
| `engine/` | The copy of the engine's code for sealing, for a device's key, for checking a receipt, and for reading X Layer |
| `scripts/sync-engine.js` | Makes that copy |
| `data/sample.js` | The made-up data |
| `fonts/` | Gelasio and its licence |
| `test/` | The checks |

## See it on your own computer

You need Node 22 or newer. This runs the website together with Kickoff's server, kept in memory, so
groups work:

```
node server/bin/dev.js --matches
```

Then open `http://localhost:8787` in a browser. `--matches` puts a few made-up matches on the
server's list, the first closing in five minutes, so a prediction can be followed all the way:
sent, closed, and (after the robot's part is done by hand) locked.

## No sign-up, and a wallet is optional

The first time someone plays, their phone makes its own key and keeps the private half in the
browser. That key is the player. Everything the phone sends to Kickoff is signed with it.

If the browser's saved data is cleared on the only phone holding the key, Kickoff no longer knows
who the player is. A one-time code carries the key to another device (`lib/move.js`): the first
locks a copy with the code and leaves it with the server, and the other, given the code, collects
it and unlocks it. The server is never given the code. From then on both are the same player. This
is also how a player carries on inside a wallet app's own browser.

## Run the checks

You need Node 22 or newer. Nothing to install.

```
node --test "web/test/*.test.js"
```

There are 149 of them. They confirm every screen draws with nothing missing, the made-up data
agrees with itself, names are made safe before they go on a page, the Leaderboard's shared places
are right, the styles contain no gradient, and every screen carries the light and dark switch.

For groups, they run the website's code against the real server's code, in memory: a group is
started on one phone and joined from another, a refused join shows the server's own words, only
whoever started a group can change what it plays, a group plays at least one competition, the
private half of the key is never sent, and a phone that is offline shows what it last saw and
says so.

For a prediction's journey, they follow one from a phone through the server: only the fingerprint
and the locked copy are sent before kickoff, a changed prediction is the one that gets locked, an
offline phone waits and says so, a prediction that never got through is marked as not counting,
and if a changed prediction never gets through, the earlier one that did is kept so it can still
be opened. Three of them have the server cheat: it leaves a prediction out, or hands back a
receipt that does not prove it. The phone notices each time and says so. Four more have it take a
prediction without properly signing for it, and one leaves a prediction out after signing: the
phone is left holding Kickoff's signature. A match is only shown if the phone works out the same
id for it that the server gave.

For sealing, they confirm the fingerprint is exactly the one the engine works out from the same
facts, a prediction that cannot happen is refused, predictions close ten minutes before the start
to the second, changing a prediction gives it a new secret, predictions survive the browser being
reopened, damaged or refused storage does not crash anything, and the secret is never put on a
page.
