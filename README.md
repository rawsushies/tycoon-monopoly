# 🎲 Dice Dynasty

**City Tycoon** — a cute, chibi-3D dice-and-city-building strategy game for the browser. Roll around the
board, buy parcels and zone them residential, commercial, industrial or civic, grow districts into hubs and
landmarks, earn city income every turn, charge rent, take over rivals' lots — and win by bankruptcy, district or
street control, resorts, a 300-resident metropolis, or net worth at the round limit. Play against
personality-driven bots (Mayor, Merchant, Industrialist, Shark) on two original maps.

> Status: **City Tycoon (Phase C)** — single-player vs bots, save & resume. See [`docs/PLAN.md`](docs/PLAN.md) for the roadmap and
> [`docs/RULES.md`](docs/RULES.md) for the exact rules.

## Quick start

```bash
corepack enable          # provides pnpm
pnpm install
pnpm dev                 # http://localhost:5173
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run the web game locally |
| `pnpm build` | Production build of the web app (`apps/web/dist`) |
| `pnpm test` / `pnpm coverage` | Unit tests (Vitest) |
| `pnpm typecheck` / `pnpm lint` | Static checks |
| `pnpm e2e` | Playwright smoke test |
| `pnpm sim -- --games 1000 --players 4` | Headless bot-vs-bot balance report |

## Layout

```
apps/web          React + react-three-fiber client (chibi 3D board, HUD)
packages/engine   Pure, deterministic TypeScript rules engine (the source of truth)
packages/content  Maps, balance numbers, fortune cards (data only)
packages/bots     AI players: easy / normal / hard
packages/sim      Headless match runner for balance tuning
```

The engine is a pure reducer — `applyAction(state, action) → { state, events }` — with a seeded RNG, so
the same code powers the browser, the bots, the simulator, and (Phase 5) the multiplayer server.

## Deploying

**Live:** https://rawsushies.github.io/tycoon-monopoly/

Every push to `main` builds the web app and publishes it to GitHub Pages
(`.github/workflows/pages.yml`). One-time setup: repo **Settings → Pages → Build and deployment →
Source: GitHub Actions**. The build uses relative asset paths, so it works under the `/tycoon-monopoly/`
sub-path. `vercel.json` is kept for anyone who prefers Vercel previews.
