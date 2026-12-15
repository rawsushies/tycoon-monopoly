# Dice Dynasty

Browser board-game tycoon: 2–4 players, bots first, online later. pnpm monorepo, TypeScript, Node ≥ 20 (CI uses Node 22).
Roadmap and pillars: docs/PLAN.md. Game rules (source of truth for the engine): docs/RULES.md.

## Commands
Root `package.json` scripts; run from the repo root.
- Install: `corepack enable && pnpm install` (pnpm version is pinned by the `packageManager` field)
- Dev server: `pnpm dev` (Vite, http://localhost:5173)
- Unit tests: `pnpm test` (Vitest) · watch: `pnpm test:watch` · one file: `pnpm vitest run packages/engine/src/win.test.ts`
- Coverage: `pnpm coverage` (v8, covers `packages/*/src`)
- Typecheck: `pnpm typecheck` · Lint: `pnpm lint` (ESLint) · Format: `pnpm format` (Prettier, writes files)
- Build: `pnpm build`
- E2E: `pnpm e2e` (Playwright). First run: `pnpm --filter @dd/web exec playwright install chromium`
- Balance sim: `pnpm sim -- --games 4000 --players 4 --seed 1 --json` (flags go after `--`; `--players` is 2–4)
- CI (`.github/workflows/ci.yml`) runs typecheck, lint, test, build, then e2e. Run the same set before calling work done, and paste the results.

## Ownership and shared contracts
- `packages/engine`: pure rules reducer. Public contract: `packages/engine/src/types.ts`.
- `packages/content`: data only. Tunable numbers live in `packages/content/src/balance.ts` (`defaultBalance`); never hard-code numbers in engine, bots or UI. Maps: `src/maps.ts`; fortune cards: `src/fortune.ts`.
- `packages/bots`: `chooseAction` must return one of `getLegalActions(state)`.
- `packages/sim`: headless bot-vs-bot runner (`src/cli.ts`); all balance claims come from it.
- `apps/web`: React 19 + react-three-fiber + drei (board, `src/three`), zustand (`src/game/store.ts`), DOM HUD in `src/hud` and `src/components`, engine adapters in `src/game`.
- Shared contracts (`types.ts`, `balance.ts`, `docs/RULES.md`, root configs, `.github/`) change one at a time and only when the task says so. Mention any change to them in your summary.

## Engine invariants
- No `Math.random`, `Date`, timers, network or file I/O in `packages/engine`. Randomness only through `state.rng`.
- Never mutate inputs. Engine tests deep-freeze state with `deepFreeze` from `packages/engine/src/testkit.ts`.
- Same seed + same actions ⇒ identical states and events.
- A rules change updates docs/RULES.md and the engine tests in the same change: spec diff, then a failing test, then code.
- After engine changes also run `pnpm sim -- --games 400 --players 4` and check that `games hitting maxSteps` is 0.

## Test fixtures
- `packages/content/src/testing.ts` exports `testBalance` and `testMap`. They are FROZEN: never tune them. Rule and bot tests import them so exact-number assertions don't drift when `defaultBalance` is rebalanced.

## Balance changes
- One variable per experiment. Sim before and after with identical seeds, ≥ 4,000 games for each of 2, 3 and 4 players.
- Report every win reason separately (never lump "monopolies"), seat win rates with 95% CI (≈ ±1.3 pp at n = 4,000), median rounds and turns.
- Targets come from docs/PLAN.md (Phase 2). Update the tuning comment at the top of `packages/content/src/balance.ts` with the new numbers.

## Web client
- The client never decides outcomes. Dice faces, tolls and winners come from engine events; animate to the event.
- No React state updates inside `useFrame`: mutate refs and use `delta`.
- Reuse geometries and materials; instance repeated props. Check draw calls (`gl.info.render.calls`) before adding effects.
- Low-cost rendering: `LOW_FX` in `apps/web/src/three/BoardScene.tsx` turns off shadows, drops DPR to 1 and disables MSAA. It is on when `navigator.webdriver` is set (Playwright does this) or when the URL has `?lowfx`. Use `?lowfx` for quick manual checks and screenshots; keep the flag working for e2e.
- Respect `prefers-reduced-motion`. Don't encode ownership by colour alone.
- Library APIs changed a lot (R3F 9, drei 10, three r187). Check the docs before using an API you haven't seen in this repo. `framer-motion-3d` is deprecated; don't add it.

## Online play (Phase 5)
- Server-authoritative: validate every intent against `getLegalActions`.
- Never send `seed`, `rng` or any hidden state to clients.

## IP, assets and money
- Original names, board layouts, card text and characters only. Nothing named, worded or laid out after Monopoly, LINE Let's Get Rich, Modoo Marble, Business Tour, Rento or Richup.
- External assets: CC0 or explicitly permissive only. Record source, author, licence and URL in `docs/CREDITS.md` (not created yet; create it with the first external asset). Quaternius is not CC0.
- No paid random rewards. Random rewards use earn-only currency. Gems can never buy a random roll; cosmetic purchases only. Ask before touching anything payment-related.
- Image-generation prompts never say "in the style of" a living artist, brand or game.

## Working next to other agents
- Several agents edit this repo in parallel. Only edit the folders your task names, and don't revert or reformat changes you didn't make.
- If a shared contract must change, stop and say so first.
- Commit only when asked. Never commit `.env*`, credentials or generated reports (`coverage/`, `apps/web/test-results/`, `apps/web/dist/`).

## Gotchas
- Seat i starts with `startingCash + i × seatCashBonus` (first-mover compensation; `engine.ts`). Tests assuming equal cash will fail.
- Vitest only collects `packages/*/src/**/*.test.ts` and `apps/web/src/**/*.test.{ts,tsx}` (`vitest.config.ts`). `packages/content` has no tests yet.
- `@playwright/test` is pinned in `apps/web/package.json`; install the matching browsers.
