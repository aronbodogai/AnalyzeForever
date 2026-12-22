# Live logging (planned, not built)

Follow a report that is still being uploaded: new pulls appear on their own, without a page reload.

## What it should do (owner, 2026-12-22)

* A finished pull appears by itself in the pull buttons at the top right, and in fight selection.
* A toast says so, for example "New pull: Chillhowl, wipe 34%", with a link to it. The page never jumps there by itself.
* Pulls already open are not loaded or analyzed again.
* Ask for the pull list about every 5 seconds, within Warcraft Logs' limits.

## What it takes

* **A small question.** A new query with only `revision`, `endTime` and the fights' id, boss, result, times and `inProgress`,
  not the full `report` query with all actors and abilities. Compare it with the last answer.
* **Refresh the names when a pull is new.** It can bring players, enemies and spells the page has not seen, so load `masterData`
  again then. `loadReport` in `src/wcl/api.ts` keeps a report for the whole visit, so its copy must be replaced. Fights are
  kept separately and must stay as they are. Components that depend on the `report` object must not recompute an open pull.
* **Skip a pull that is still going** (`inProgress`) until it has ended.
* **Know when to ask.** Only while the tab is visible and the report is recent. Slow down when nothing has changed for some
  minutes, and stop after about half an hour.
* **Share answers between visitors.** `/api/wcl` keeps the pull list for 60 seconds (`KEEP` in `worker/wcl.ts`). The new query needs
  about 5 seconds, so everyone watching a log costs one question together (per Cloudflare location).

## Limits

* Warcraft Logs gave a signed-in account 1,000 points an hour (measured 2026-12-22). Five of the small questions cost
  about 1 point, so one log asked every 5 seconds is about 150 points an hour.
* Visitors without a sign-in share the site's own allowance, whose size has not been checked. Several live logs at once could use
  it up, and then nobody can open a report without signing in. Give live logs a fixed part of it, and slow down near the limit.
* The site allows an address 60 questions a minute. One tab asks 12; several raiders behind one address add up.

## To find out with a real live log

* How soon after a pull ends Warcraft Logs lists it. If that takes a minute, asking every 5 seconds gains nothing.
* Whether `inProgress` and `revision` behave as their names say.
