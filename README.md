# Feud, Day 33

A Family Feud style quiz for teams on a video call: a shared big screen, a host remote, and a fair buzzer on every phone. Made for The Companion. Day 33 of [40 for 40](https://build40for40.com), 40 apps in 40 days from London.

## Develop

```sh
pnpm install
pnpm dev        # the landing page, at http://localhost:8787/feud/
pnpm dev:game   # the game, at http://localhost:5173/feud/play/
pnpm test       # the rules
```

## Deploy

Live at https://build40for40.com/feud/, with the game at https://build40for40.com/feud/play/. Merging to `main` deploys it, and every pull request gets a preview link in a comment.

## Licence

[MIT](LICENSE). Use it, fork it, ship it. The logos in `branding/` belong to their owners and aren't included.
