# Feud

Fan Feud, a Family Feud style quiz for teams on a video call, made for The Companion (a sci-fi fan community). A private game for about 20 friends. The day is TBC.

- **Form factor:** a web game with a shared big screen, a host remote and a buzzer on every phone.
- **Live at:** https://build40for40.com/feud/ (the landing page) and https://build40for40.com/feud/play/ (the game).
- **Licence:** MIT (`LICENSE`).

Shared 40 for 40 context, services and rules live in `../AGENTS.md`.

## Layout

A pnpm workspace, so the day can add artifacts without restructuring.

- `apps/landing`: the landing page. Plain HTML in `public/feud/`, served as static assets by a Cloudflare Worker named `feud`. The folder is named after the URL path so the files match it.
- `apps/game`: the game, a Vue app plus a Worker named `feud-game` with one Durable Object per room.
  - `src/game/`: the rules as pure functions with tests (`engine.ts`), the sheet paste parser (`questions.ts`), the team looks (`styles.ts`) and what each page may see (`protocol.ts`).
  - `worker/index.ts`: rooms over WebSockets. A room deletes itself 30 days after its last use.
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
- **Rounds:** one team or two, 1 to 10 answers worth 100 in total, three strikes, then a steal. The host decides what counts and who gets the points. Undo goes back 25 steps.
- **Secrets:** unrevealed answers only go to pages with the host key. The key sits after the `#` in the host link, so it never reaches a server log.
- **Questions:** pasted from a private sheet into the host remote. Never commit real ones.
- **Sound:** made in the browser with Web Audio (`src/sounds.ts`), only on the big screen. Share that screen in Meet as a tab, with tab audio.

## Decided

- The host names the teams and puts players in them.
- Team looks are sci-fi powers with colour backdrops, not AI images.
- No player accounts, automatic answer checking or Google Sheets connection.
