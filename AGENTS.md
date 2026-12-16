# Day 33: Feud

Fan Feud, a team quiz for video calls that started as Family Feud and now has four kinds of round, made for The Companion (a sci-fi fan community). A private game for about 20 friends.

- **Day:** 33, Wednesday 16 December 2026. A candy cane day: the site holds a few days back, and an extra build takes each one. There was no problem from the queue, no sponsor and no kickoff on the day.
- **Problem:** Who buzzed first? (see "The problem" below)
- **Owner:** The Companion
- **Form factor:** a web game with a shared big screen, a host remote and a buzzer on every phone.
- **Live at:** https://build40for40.com/feud/ (the landing page) and https://build40for40.com/feud/play/ (the game).
- **Licence:** MIT (`LICENSE`).

Shared 40 for 40 context, services and rules live in `../AGENTS.md`.

## Layout

A pnpm workspace, so the day can add artifacts without restructuring.

- `apps/landing`: the landing page. Plain HTML in `public/feud/`, served as static assets by a Cloudflare Worker named `feud`. The folder is named after the URL path so the files match it. It wears the same set as the big screen, so change its colours when the ones in `apps/game/src/styles/base.css` change. `preview.html` is the source of the link preview image, `public/feud/preview.png`, which the game's links use too.
- `apps/game`: the game, a Vue app plus a Worker named `feud-game` with one Durable Object per room.
  - `src/game/`: the rules as pure functions with tests. `engine.ts` has everything that isn't about one format: teams, points, the running order, the buzzer and undo. `formats/` has one file per format. `paste.ts` reads the sheet, `protocol.ts` decides what each page may see, `upgrade.ts` opens games saved by older versions and `styles.ts` has the team looks.
  - `src/formats/`: the big screen and host remote halves of each format. `cue.ts` works out the host's next step.
  - `worker/index.ts`: rooms over WebSockets. A room deletes itself a year after its last use. It keeps its own pictures too, at `/api/rooms/CODE/pictures`: the host key adds one, and its long random id fetches it. The id stays off other pages until the round is shown.
  - `src/`: one page per role, picked by the query string: `?screen=CODE`, `?host=CODE#KEY`, `?room=CODE` for players and `?backgrounds=CODE`.
- `branding/`: logos, one folder per brand. SVGs only: design masters stay out of this public repo.
- `apps/`, `workers/` and `packages/`: where the day's other apps, Workers and shared code go.

`pnpm-workspace.yaml` lists the packages, the only lockfile is the root `pnpm-lock.yaml`, and the pnpm version is pinned in the root `package.json`. Run `pnpm install` from the root and `pnpm --filter <package> add <dep>` to add a dependency. Never npm or yarn, and never a `package-lock.json`. A new dependency with an install script needs an entry under `allowBuilds` in `pnpm-workspace.yaml`.

## Commands

- `pnpm dev`: the landing page at http://localhost:8787/feud/.
- `pnpm dev:game`: the game at http://localhost:5173/feud/play/, with its Worker on port 8787.
- `pnpm test` and `pnpm build`: the game's tests and its type-checked build.
- `pnpm run deploy` and `pnpm deploy:game`: deploy as the `40for40` wrangler profile. CI does both on every push to `main`.
- Run wrangler as `pnpm --filter landing wrangler <args>`, never `npx wrangler`.

## CI and CD

`.github/workflows/ci.yml` runs on every PR and every push to `main`. PRs get a preview link in a comment once the Worker exists, which is after the first deploy. Pushes to `main` deploy the landing page and the game. The game has no preview link, because a Worker with a Durable Object can't have one. Deploys use the `CLOUDFLARE_API_TOKEN` organisation secret.

## The problem

The host surveys about 30 fans, then runs the quiz on Google Meet. With everyone remote, nobody can tell who buzzed first or who is on which team.

## How it works

- **Fair buzzer:** each phone matches its clock to the room's, opens at the same instant and times its own tap, so a slow connection doesn't lose a face-off. The room waits 0.7 seconds after the first buzz for a faster one still on its way. Tapping early costs half a second.
- **The host is the referee:** the app is the host's props, so it never enforces turns, penalties or who wins. Points, the buzzer, the bell and the big X work at any moment, any round can be left at any point, and undo goes back 25 steps.
- **One next step:** the bar at the bottom of the host remote says what's happening and offers the obvious next button, so the host never has to remember the rules. It only suggests. Everything else stays reachable, folded away above it.
- **One set:** every round plays on the same stage, a framed board with the round's points over it and a podium per team. Only the board changes. Words on a board shrink until they fit their box (`src/parts/fit.ts`). It should feel like a TV game show on a spaceship without copying any real show's logo or look.
- **Players' pages match:** the join page, the phones and the backgrounds page wear the set too, through the `show` class in `src/styles/base.css`. A phone changes to its team's backdrop once it has a team. The host remote stays plain so it's quick to read.
- **Running order:** any number of rounds in any order, plus a "final starts here" marker that shows a title and the scores. The host can jump, skip, reorder and replay.
- **Feud:** 1 to 10 answers with whatever points the host wrote, three strikes, then a steal. Points are never scaled. The app suggests the next strike, but the host can pick any of X, XX and XXX. The host decides what counts and who gets the points.
- **Danger board:** up to 10 names with hidden numbers. The lowest is the trap. With the trap off it's the climb. The names are mixed up when the round starts, unless the host drags them into their own order. Each name can have a square picture, cropped in the host remote (`src/parts/PicturePicker.vue`). One picture switches the big screen to a grid of them. Feud has none, because a picture would give a hidden answer away.
- **Team average:** everyone guesses a number on their phone and the closest team average is lit up. The host gives the points.
- **Freestyle:** puts any words on the screen. Like a team average, it can have one picture, which keeps its own shape and fills the board.
- **Secrets:** unrevealed answers, numbers and guesses only go to pages with the host key. The key sits after the `#` in the host link, so it never reaches a server log.
- **Getting rounds in:** typed in the host remote, or pasted from a private sheet with the columns format, question, answer and number. Never commit real ones.
- **Monthly games:** "Start a new night" clears the scores and played rounds, and keeps the teams, players and running order.
- **Sound:** made in the browser with Web Audio (`src/sounds.ts`), only on the big screen. Share that screen in Meet as a tab, with tab audio.

## Adding a format

1. Write its rules in `src/game/formats/<name>.ts` as a `Format`, and add it to `src/game/formats/index.ts`. Its `view` must leave out anything still secret, and needs a test for that.
2. Add its big screen to `src/formats/boards.ts` and its remote to `src/formats/remotes.ts`.
3. Add its next steps to `src/formats/cue.ts`, with a test that plays a round by following them.
4. Teach `src/game/paste.ts` its name and `src/parts/ItemEditor.vue` its fields.

If the shape of a saved game changes, raise `version` and handle the old one in `upgrade.ts`, because rooms from last month are still out there. If an open page couldn't follow the new messages, raise `PROTOCOL` too.

## Decided

- The host names the teams and puts players in them. Their order matters: teams go left to right on the big screen, and the higher of two players with equal turns is suggested for the buzzer first.
- Team looks are sci-fi powers with colour backdrops, not AI images. On the big screen they stay on the team's podium. Only team names get their own lettering, and everything else is in Bricolage Grotesque.
- No player accounts, automatic answer checking or Google Sheets connection.
- Left out on purpose: fast money, automatic last team standing, lowest score wins, name that many and the big bet.
