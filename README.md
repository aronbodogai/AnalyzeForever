# AnalyzeForever

Client-side Warcraft Logs analyzer (single-page app, Vite + React + TypeScript). Logs are read and analyzed in the
browser. The only server code is a small Worker that reads public reports, passes problem reports to Discord and reads
the messages there.

Live at https://analyzeforever.aroncreates.com

```
npm install
npm run dev        # http://localhost:5173
npm run build      # static files in dist/
npm run check      # types, Worker tests, build size, licence list, secret scan
```

## Pages

1. **Home** - paste a report link (`www.`, `forever.`, `classic.` ... hosts all work).
2. **Fight selection** - one section per boss; each lists its pulls. Kill = green, wipe = red with boss % left.
3. **Overview** - table, one row per player: combat potion, healing potion / healthstone, damage and hits from ticked abilities,
   damage taken, death time and killing blow. The side panel lists all damage the raid took by ability;
   tick an ability to count it in the table's ticked columns (saved per boss in the browser).
   Hover a potion, healthstone, ability or killing blow for its card.
4. **Preparation** - players grouped as tanks, melee, ranged and healers, in four sections:
   * **Consumables**: one row of item icons per player, in columns (flask, elixirs, food and drink, other
     buffs, weapon oil or stone, potions and runes used in the pull). A faded icon fell off before the end of the
     fight while the player was alive, or did nothing because another elixir already gave that stat. A buff
     removed because the player died is not counted against them. A gray dashed icon is something that
     player's role should use but did not. The role lists follow Wowhead's WoW: Forever consumables guide and
     live in `needsFor` in `src/analysis/preparation.ts`. Hover any icon for its card.
   * **Raid buffs**: icon grid plus a warning box (class missing from the raid, or a buff missing on some
     players).
   * **Enchants**: the permanent enchant in every slot. Hover one for the item it is on.
   * **Stats**: strength, agility, stamina, intellect, spirit, armor and crit as the game logged them at the
     pull, with values well below the role's median in red. The log does not include hit chance.

   Buffs at the pull and stats come from each player's `combatantinfo` event; gear, enchant names, role and spec
   come from `playerDetails`; buff removals and deaths come from the fight's events. Warcraft Logs' API does not
   say which auras are consumables, so `src/analysis/preparation.ts` matches them by name and spell ID.
5. **Gameplay** - each player's DPS or HPS, Warcraft Logs parse and item level, and the share of time alive they were not
   casting, channelling or on the global cooldown, with a timeline and the longest gaps. The log has no global cooldown or channel end, so
   `src/analysis/gameplay.ts` works them out; its `OFF_GCD` list names the abilities that never fill time.
   Click a player to compare casts, cooldowns and buffs with a simulated rotation. The numbers are from
   [SixtySim](https://sixtysim.com) (free to use with credit) and live in `src/analysis/rotationReference.ts`.
6. **Positioning replay** - rotatable Three.js view with class-colored player pucks, class icons, initials, boss facing, HP rings, trails, cast targets,
   logged hits, deaths, and a chaptered scrubber. Space toggles playback and arrows skip 5 seconds.
   Open **Compare pulls** to align a kill and wipe on a chosen mechanic or select a manual sync point.

Verify replay changes with a real Warcraft Logs report. Start with Chillhowl before moving to other bosses.
With **Follow raid and mechanics** on (the default, bottom left of the map) the camera glides after the raid and boss, and
opens up when a cast, its hits or new ground cover more room (`src/replay/follow.ts`). It frames what the camera sees from
its current angle. Rotating, moving or zooming by hand turns it off, and then nothing moves the camera but the buttons:
Fit raid frames the current positions and Whole room shows the room plus everywhere the raid went. With the system's
reduced motion setting the camera re-frames at once, and only when the raid leaves the view.
Cast cues illustrate the mechanic without changing player tracks. Coral impact rings and First impact jumps use recorded damage timestamps.
Each cast in the Mechanics list shows the players it hit and how much damage each took. Hovering one opens
a card with the spell's text and that cast's hits.
Ground a mechanic leaves behind is shaded on the floor for as long as it lasts. Snowdrift, Sonya's void zones,
Out With a Bang pools and Corrupted Tear fel puddles are placed by rules taken from the WoWF Guides walkthroughs.
Other ground is inferred where players kept taking the same enemy damage in one spot (three hits or more,
from a source that stood still).

### Boss rooms (WoWF Guides)

All nine Barrow Deeps bosses and Onyxia replay in their real room with 3D boss and add models and the guide's ability
pictures, from [WoWF Guides](https://wowfguides.com/), used with the author's permission. See
`public/wowf/CREDITS.md` for what is there and how to rebuild it (`scripts/wowf/`).

* Each room is centred on the guide's map pin for that boss. Log positions are world east/north, so a
  translation lines them up; markers stand on the room's floor height.
* Past the edge of the detailed room the surroundings come from the guide's whole-raid map, so raids that
  kite far (Amethrax, Chillhowl) still stand on real ground.
* Boss facing is hundredths of a radian, clockwise from east (checked against the tank direction on seven
  bosses). Models turn to it; bosses without a model show a facing wedge.
* Player markers draw over walls and models, so arches (Umbrinoth) and bosses never hide the raid.
  Fit raid frames the raid a little above centre, clear of the cast bar.
* `contextShade` in the room table brightens the surrounding map where its textures are greyer than the
  room's (Chillhowl's snow), so the seam between the two does not show.
* Bosses without a guide room fall back to an open floor with a grid.
* Onyxia (`src/analysis/onyxia.ts`): the log does not say when she flies. She takes off from one fixed spot at
  65% health and lands right before the first ground cast after her last Fireball, so the replay swaps to the
  flying model between those two moments. The Breath lane is the path she then flew, 25 yards to each side.
  A Fireball often lands during the next cast; its hits go to the cast that had finished.

### Local replay art

Class icons in `public/replay-assets/classes/` come from the installed WoW Forever 1.60.1.71542 client
(file data IDs 625998–626008, 1260827, 4574311). The directory is ignored by Git; without it pucks keep
their class colors and initials.

### Hover cards

Spells, consumables, raid buffs and gear share one card (`src/components/InfoCard.tsx`): Wowhead's WoW: Forever
tooltip text on top (`src/wcl/wowhead.ts`), what the log says below. The log records the spell a consumable cast,
not the item; `src/analysis/itemIds.ts` maps one to the other. If a consumable is missing, add its name to
`scripts/build-item-ids.py` and run it to rebuild that file.

### Add focus

`src/analysis/adds.ts` works for any boss with adds. It groups adds of one kind that appear within 8 seconds into a
wave and totals damage per player, with pets credited to their owner. Tanks and healers (by their role in that pull)
are left out of the ranking and shown as one total. "Focus" is the share of a player's own damage that went to the
wave while it was up. The lines on the map are an estimate, because the log does not record targets: they follow each
damage dealer's casts, then their damage, over the last 3 seconds.

## Checks

Use Node 24 (`.nvmrc`). `npm run check` runs every check, and CI runs the same command on each pull request.

* The secret scan needs [TruffleHog](https://github.com/trufflesecurity/trufflehog) 3.100.1 in `.tools/trufflehog/`, on the
  PATH, or named by `TRUFFLEHOG_PATH`. `.tools/` is ignored by Git.
* After changing packages, run `node scripts/third-party.mjs` to update `THIRD_PARTY.md`.
* Worker tests run in Cloudflare's own runtime with Turnstile, Discord and Warcraft Logs replaced, so they never reach the real services.
* The Discord bot tests (`npm run test:worker`) use a stand-in for Discord, but ask Cloudflare's real CAPTCHA service with its
  public test key, so they need the internet.
* Requirements are in `NON_FUNCTIONAL_REQUIREMENTS.md` and trade-offs in `DECISIONS.md`.

## Deploying

`npm run deploy` builds the site and publishes it to Cloudflare (`wrangler.jsonc`). The build bakes in
`VITE_WCL_CLIENT_ID` from `.env.production`, and that Warcraft Logs client must list the site's address, with the
final slash, as a redirect URL. The dev server uses the client in `.env.local`. Class icons (`public/replay-assets/`) are not in Git, so deploy from a folder that has them.

"Report a problem" posts to `/api/report` (`worker/index.ts`), which checks the CAPTCHA (Cloudflare Turnstile),
allows 5 reports a minute per address and posts to Discord. It needs two secrets, set with `npx wrangler secret put`:
`TURNSTILE_SECRET` and `DISCORD_WEBHOOK_URL`. The dev server sends reports through the local Worker (see below) and keeps
them in the browser when that is not running.

Public reports open without a sign-in: `/api/wcl` (`worker/wcl.ts`) reads them with the site's own Warcraft Logs
client. That client must have a secret ("Public Client" not ticked), set as `WCL_CLIENT_ID` and `WCL_CLIENT_SECRET`
with `npx wrangler secret put`. The endpoint runs only the queries in `src/wcl/queries.ts`. All visitors share that
client's hourly allowance, so answers are kept in Cloudflare's cache: a pull for a day, parses for an hour, the pull
list for a minute. Each address may pass on 60 questions a minute. Private reports, and any report when the allowance
runs out, need the visitor's own sign-in; signed-in visitors always use their own allowance. The dev server has no
such endpoint and always needs a sign-in.

## Discord bot

The same Worker is also a Discord bot. It stays connected to Discord (`worker/gateway.ts`), and a new message in the
reports channel triggers it at once, whether it came from the button or was typed by a person. The bot then starts one
Claude Code run in the cloud with that message (`worker/inbox.ts`). What follows is in `worker/runs.ts`:

1. Claude investigates in a copy of this repository as it is on GitHub and sends its findings to `/api/answer`. The bot
   posts them under the message. A message that is no report, such as "thanks", gets no answer.
2. If it is a bug, the bot's owner can react to **that answer** with ✅. Anyone else's ✅ does nothing.
3. That starts a second run, which fixes the bug and opens a pull request. The bot posts its address in the same place.
4. The owner reviews, merges and deploys. Nothing goes live by itself.

A run that has not answered after six hours, for example because the subscription ran out, is started again, up to three
times in all. A fix is not repeated, as it may have opened its pull request already. In both cases the bot says so when it
gives up. An answer nobody approves stops being watched after 30 days.

The bot remembers which messages it handled last and, until they are finished, its open runs. Every new connection starts
with a look at what is new since then, so messages sent while it was down are not lost. Messages from bots and other
webhooks, edits, and messages inside threads start nothing.

Discord calls a Worker's address only for slash commands and the like, not for channel messages. Those it announces over
a WebSocket that the bot has to open and keep alive, which is what the Durable Object `DiscordConnection` does. Being
connected all day uses about 11,000 of the 13,000 GB-s a day that Cloudflare's free plan includes for all Durable
Objects of the account together. Above that limit Cloudflare stops Durable Objects until midnight UTC, on other sites too.

### Setup

1. At https://discord.com/developers/applications choose **New Application**. On its **Bot** page turn on **Message Content
   Intent**, then **Reset Token** and copy the token.
2. Invite it: open `https://discord.com/oauth2/authorize?client_id=APPLICATION_ID&scope=bot&permissions=68608` with the
   Application ID from the **General Information** page. The permissions are View Channel, Read Message History and
   Send Messages. For a private channel, also add the bot under the channel's permissions.
3. Use the channel the report webhook posts to. In Discord turn on Settings > Advanced > Developer Mode, then right-click
   the channel > **Copy Channel ID**.
4. At https://claude.ai/code/routines create a new cloud task:
   * Prompt: the text of `worker/claude-task.md`.
   * Trigger: **API** only. Repository: this one.
   * Cloud environment: a new one with **Limited** network access and `analyzeforever.aroncreates.com` under **Allowed
     domains**. Without it Claude cannot send its answer.
   * Model: **Haiku**, with **Effort** on Low.
   * **Advanced settings > Connectors: remove all of them.** Every connected account is included by default, and what
     strangers write in a report must not reach a run that can use your mail or files.
   * Create it and copy the token, which is shown only once. The **Fire URL** is next to it, or under **Edit**.
5. For fixes, create a second task the same way, with the text of `worker/claude-fix-task.md` as its prompt and **Opus** as
   its model. Without it Claude only investigates.
6. Run `npx wrangler secret put` with each of these names and paste the value when asked: `DISCORD_BOT_TOKEN`,
   `DISCORD_CHANNEL_ID`, `CLAUDE_FIRE_URL` and `CLAUDE_FIRE_TOKEN` (first task), `CLAUDE_FIX_URL` and `CLAUDE_FIX_TOKEN`
   (second task).
7. `npm run deploy`. It ends with the bot's state, which should be `{"connected":true}`.

The bot starts with messages from the last five minutes and leaves older ones alone. Each run is listed under the task's
**History**.

https://analyzeforever.aroncreates.com/api/bot shows whether the bot is connected and the last problem it had, and starts
it if it is not running. From Discord, 401 or close code 4004 means a wrong token, 403 a channel the bot cannot see, and a
missing Message Content Intent is named. Connected without any runs means the bot lacks Read Message History. After a
drop it connects again by itself, but at most once in 100 seconds, because Discord resets the token of a bot that starts
over 1000 sessions a day.

Runs count against the Claude subscription's usage. A task takes 30 runs an hour; messages above that, or sent while the
task is paused, wait in the channel and are handled later. To stop everything, delete the task's token.

The two `worker/claude-*.md` files are only the master copies: after changing one, paste it into its task again. The first
tells Claude to change nothing and the second never to merge, but those are instructions, not locks. A run can push
branches named `claude/...`; a branch protection rule on `main` keeps it from changing more than that.

### Running it locally

Copy `.dev.vars.example` to `.dev.vars`, fill it in, then run `npm run build` once and `npm run dev:worker` next to
`npm run dev`. The report button then posts to Discord, and the live bot takes it from there. To run the bot itself
locally, fill in its values as well and open http://127.0.0.1:8787/api/bot once. While the live bot is running, every
message then starts two runs. `npm run test:worker` tests all of it against stand-ins for Discord and Claude.

## Warcraft Logs access

* API v2 (GraphQL), user endpoint `https://<host>.warcraftlogs.com/api/v2/user`.
* Sign-in uses OAuth Authorization Code + PKCE, so no client secret is needed in the browser.
  Create a **public** client at https://www.warcraftlogs.com/api/clients/ with this app's URL as redirect URL,
  then paste the client ID under "API setup" (or set `VITE_WCL_CLIENT_ID` in `.env.local`).
* Each flavor host (www, forever, classic, ...) has its own OAuth and API endpoints; the app signs in on the
  host from the pasted link and keeps one token per host. `forever` has OAuth but no `/api/v2` (404), so
  queries for forever reports go to the `www` API with the forever token (tested on 2026-12-21).
* Events are fetched with the default data type (All). In that mode `hostilityType` is ignored and the
  stream already holds friendly and enemy events, so it is fetched once (fetching both doubled every count).
* CORS: verified on 2026-12-21 that the API and token endpoints on `www` and `forever` answer browser
  preflights from `http://localhost:5173`, so no proxy is needed.

## Feasibility notes for the replay

* Positions come from `events(..., includeResources: true)`: events carry `x`, `y`, `facing`, `hitPoints` of the
  actor named by `resourceActor` (1 = source, 2 = target). Units are yards x 100.
* Samples only exist when the actor does something (casts, takes damage), so motion is interpolated between
  samples and held when there is a gap over 4 s. Players who do nothing for a while look frozen.
* Positions need **advanced combat logging** on in the logger's client. Without it the replay page says so.
* A logged hit is plotted when its event or track has a position sample at impact. The Chillhowl replay labels its
  supported footprints as estimates. Toss target and movement stay unknown when no target or usable sample is present.
* Snowlder Toss and Stalagmite Upheaval use separate cast and damage spell IDs in Forever logs. The replay groups
  those hits using the cast aliases and keeps the original event IDs in the analysis. Other bosses' hits are
  matched to a cast with the same ability name (same caster first, then any enemy). A hit belongs to the
  latest cast of its ability for up to 15 s, so delayed effects (Out With a Bang, Ruinous Blight pools) count.
* Snowlder Toss names no target in the log. The replay marks the player nearest Chillhowl's facing line at
  release as the likely target (labelled as a guess); in the test kill this named the player hit every time.
* Enemy damage that no cast explains (Crushing Waters, Shadow Sphere, Arcane Cascade) shows as amber rings.
  Raid-wide pulses that hit most of the raid every second (Blizzard, Deepening Shadows, Flame Nova) and auras
  show as small faint violet rings, with a "raid-wide" line in the corner, so they stay visible without
  hiding the red and amber rings.
* Enemies without a guide model (trash that joins the pull, such as Amethrax's Frost Elementals) keep a puck
  with their name and health always shown. Hits between two position samples under 4 s apart are placed on the line between them.
* In rooms from the guide the mechanics list only holds casts from bosses and the guide's adds, so trash
  that joins the pull (Fungal Brutes and their Curative Spores) stays out.
* Ticked abilities and potions: potions are matched by ability name; ticked abilities default to a
  per-boss list in `src/analysis/overview.ts` and can be ticked in the UI.

## Code map

* `worker/` - the site's server code: public reports, problem reports and the Discord bot.
* `src/wcl/` - PKCE auth and GraphQL loader (pagination, normalization into `src/types.ts`).
* `src/analysis/overview.ts` - overview rows, damage sources, boss cast timeline.
* `src/analysis/preparation.ts` - role groups, consumable and raid buff sorting, enchant checks.
* `src/components/Preparation.tsx` - the Preparation tab.
* `src/components/Replay.tsx` - playback, mechanic selection, and pull comparison.
* `src/analysis/replay.ts` - sample interpolation, cast pairing, and hit attribution.
* `src/replay/scene.ts` - 3D positioning, shared cameras, and local art.
* `src/replay/follow.ts` - what the follow camera keeps in view.
* `src/replay/rooms.ts` - boss room table (pins, models, ability art).
* `src/replay/wowf.ts` - packed mesh decoder, floor heights, room and model loading.
* `src/replay/effects.ts` - spell effects, weather and model poses after the WoWF Guides engine, placed at logged cast and hit times and positions.
