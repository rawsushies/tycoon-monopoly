# Dice Dynasty (formerly "Tycoon Monopoly"): Audit & Build Plan

_Last updated: 2026-12-13_

Research and sources behind this plan: [docs/research/REFERENCES.md](docs/research/REFERENCES.md).

## 0. Decisions (2026-12-13)

| Question | Decision |
|---|---|
| Bots or online first? | **Bots first.** Online multiplayer stays in Phase 5. |
| Art direction | **Cute chibi 3D**, procedural for now (react-three-fiber primitives); commissioned/generated models later. |
| Monetization | **None for now.** The economy is designed so cosmetic-only purchases can be added later. No paid random rewards. |
| Name | **Dice Dynasty** (avoids the "Monopoly" trademark; run a trademark search before public launch). |
| Hosting | **Vercel** for the web app (free tier, preview deploy on every PR, works with private repos). **Fly.io** for the Colyseus server in Phase 5. |

## 1. Repo audit

| Item | Finding |
|---|---|
| Commits | 1 (`Initial commit`) |
| Branches | `main` only (plus this working branch) |
| Files | `README.md`: the stock Google AI Studio banner, nothing project-specific |
| Source code, assets, config, tests, CI | **None** |
| Deploy target | None configured |

**Verdict:** this is a fresh build, not a rework. Nothing has to be migrated or kept. The "revamp" below is a full plan from zero to launch.

**Housekeeping to do first:**
- Replace the AI Studio README with a real one (pitch, how to run, how to deploy).
- Add `LICENSE`, `.gitignore`, `.editorconfig`, and a CI workflow.
- Protect `main` (PRs only, CI must pass).

## 2. Vision

An **original** online board-game tycoon for the browser, in the same genre as mobile hits like *Let's Get Rich*: fast dice turns, buying and upgrading land, high tolls, hostile takeovers, and several ways to win, with collectible characters and progression on top.

> **IP guardrail:** we borrow the *genre and mechanics*, not the game. All names, characters, maps, art, music, and card text are our own. No assets, logos, character likenesses, or exact tile layouts from *Let's Get Rich*, *Monopoly*, or any other existing game. The working title "Tycoon Monopoly" also needs a rename before public launch, because "Monopoly" is a Hasbro trademark. See §9.

**Design pillars**
1. **Matches of 10 minutes or less.** Several win conditions keep matches from dragging on like classic Monopoly.
2. **Comebacks are possible.** Takeovers, cards, and skills mean the leader is never safe.
3. **Luck you can steer.** A dice-control gauge and skills reward skill without removing the gamble.
4. **Opens in the browser and plays.** No install, works on phones, a game against bots in under 5 seconds.

## 3. Core game design (MVP rules)

### Board
- 32-tile square loop (8 per side). Maps are data-driven JSON, so new boards need no new code.
- **Tile types:**
  | Tile | Effect |
  |---|---|
  | **Start / Payday** | Collect salary when passing; landing gives a salary bonus; optional free upgrade (balance flag `startLandingFreeUpgrade`) on one of your properties |
  | **City** (color group of 2–3) | Buy, build, collect tolls |
  | **Resort** | Can't be built on; the toll grows with how many resorts you own |
  | **Fortune** (card) | Draw a fortune card (instant or kept) |
  | **Customs / Tax** | Pay a % of total assets |
  | **Detention Island** | Skip up to 3 turns; roll doubles or pay bail to leave |
  | **Jet Port** | Next turn, fly to any tile you choose |
  | **Gala** | Pick one of your cities: its toll is doubled until another Gala moves the effect |

### Turn loop
1. **Roll** 2 dice. Doubles = roll again (3 doubles in a row = sent to Detention Island).
   - **Control gauge:** hold-and-release timing gives a bias toward an *odd/even* or *low/high* total. It fills between turns and can't be spammed.
2. **Move**, then resolve the tile.
3. **On an empty city:** buy the land, then optionally build in the same action: Outpost → Villa → Tower (build limits: see docs/RULES.md).
4. **On an opponent's city:** pay the toll. If you can afford it, you may then **take over** the property for a multiple of its value (default 2×). A **Landmark** (the 4th level, which needs a Tower first) cannot be taken over.
5. **Can't pay?** Sell buildings or land to the bank at 50%. If still short, you're bankrupt.

### Win conditions (first to trigger wins)
- **Bankrupt everyone else.**
- **Triple Monopoly:** own 3 complete color groups.
- **Side Monopoly:** own every buyable tile on one side of the board.
- **Resort Monopoly:** own every resort.
- **Turn limit** (`turnLimit` rounds, currently 27 — see docs/RULES.md): the player with the highest net worth wins.

### Economy constants
Every number (prices, toll multipliers, salary, takeover multiplier) lives in one `balance.json`, so tuning needs no code changes. A headless simulation harness (§5) runs thousands of bot matches to tune it.

## 4. The "expanded" layer (beyond the MVP)

| System | Description | Phase |
|---|---|---|
| **Characters** | Collectible tycoons, each with 1 passive + 1 active skill (e.g. "Tolls on your cities +15%", "Once per match: reroll"). Rarity tiers. | 3 |
| **Fortune cards** | ~30 cards: instant (earthquake: downgrade a building), kept (Shield: block one takeover), targeted (Swap: trade a city with a rival). | 2 |
| **Dice skins & board themes** | Cosmetic only; the core of fair monetization. | 4 |
| **Multiple maps** | City World, Island Archipelago, Space Station: each with a map-specific tile type. | 3 |
| **Bots** | Easy / Normal / Hard. Hard uses expected-value lookahead and knows the win conditions. | 1–2 |
| **Progression** | Account XP, character levels, daily/weekly quests, achievements. | 4 |
| **Currencies** | Coins and Gems are earned only. Gems can never buy a random roll; Gems buy cosmetics only. **No paid random loot boxes**; character gacha is earned-currency only, with published odds (see §9). | 4 |
| **Online multiplayer** | 2–4 players, private room codes, quick match, ranked ladder (Elo/Glicko) with seasons. | 5 |
| **Social** | Friends, invite links, emotes during matches, spectating. | 5–6 |
| **Live events** | Rotating rule modifiers ("Double Tolls Weekend"), limited maps, season pass (cosmetic). | 6 |

## 5. Technical architecture

The repo came from AI Studio, so the plan stays on the stack that template uses and builds from there:

```
apps/
  web/            Vite + React + TypeScript (UI)
  server/         Node + Colyseus (authoritative multiplayer, Phase 5)
packages/
  engine/         Pure TS rules engine. No DOM, no network. 100% unit-tested.
  content/        Maps, cards, characters, balance.json (data only)
  bots/           AI players (consume engine, emit actions)
  sim/            Headless CLI: run N bot matches → balance stats
```

**Key decisions**
- **The engine is a pure reducer:** `(state, action, rng) → { state, events[] }`. The same code runs in the browser (single-player), on the server (multiplayer authority), and in the sim. This is the most important call in the plan: it makes the game testable, cheat-resistant, and replayable.
- **Seeded RNG** (e.g. a mulberry32/xoshiro wrapper) so any match can be replayed from `seed + action log`. This drives bug reports, replays, and anti-cheat.
- **Events drive animation:** the engine emits `DiceRolled`, `Moved`, `TollPaid`, `TakenOver`… and the UI queues and animates them. Game logic never waits on animations.
- **State management:** Zustand for UI state; the engine state is immutable via structural copies (no Immer).
- **Rendering:** React 19 + react-three-fiber + drei for the board, pieces, and dice. The engine's event queue drives all animation.
- **Monorepo:** pnpm workspaces + Turborepo.
- **Quality:** Vitest (engine and bots), Playwright (smoke tests: start a game, finish it against bots), ESLint + Prettier, `tsc --noEmit` in CI.
- **Persistence:** localStorage first (Phases 1–3). Then Supabase (Postgres, auth, realtime presence) or Firebase for accounts, inventory, and ranked data (Phase 4+).
- **Hosting:** Vercel or Cloudflare Pages for `web`; Fly.io or Railway for the Colyseus server.
- **Optional Gemini hook:** since this started in AI Studio, a *flavor-only* AI layer could fit: a bot "trash-talk" commentator or generated match recaps. Never in game logic. This is a nice-to-have.

## 6. Phased roadmap

Each phase ends with something playable and deployed.

### Phase 0: Foundation (≈2–3 days)
- [ ] Monorepo scaffold, TS strict, lint/format, Vitest, Playwright
- [ ] GitHub Actions: typecheck, lint, test, build; preview deploys on each PR
- [ ] New README, LICENSE, branch protection
- **Exit:** an empty app deploys to a public URL from `main`.

### Phase 1: Core engine + hot-seat play (≈1.5–2 weeks)
**Phase 1 — done (2026-12-13).**
- [ ] Engine: board, movement, doubles, buy/build/toll, takeover, Landmark, sell/bankrupt, Detention Island, Jet Port, Gala, Tax, Payday
- [ ] All 5 win conditions
- [ ] Seeded RNG, action log, replay from log
- [ ] Easy bot (random legal moves) and Normal bot (greedy heuristics)
- [ ] Basic UI: board, pieces, dice, buy/build modal, player HUD, event log
- [ ] `sim` CLI: 10k bot games, reporting average match length, win-condition split, and first-player advantage
- **Exit:** a full match vs 1–3 bots, start to finish, in the browser. Engine coverage ≥ 90%.

### Phase 2: Juice & depth (≈2 weeks)
**Phase 2 — in progress.**
- [ ] Dice control gauge
- [ ] Fortune card deck (~30 cards)
- [ ] Animation pass: dice tumble, piece hops, coin bursts, takeover "stamp", building rise
- [ ] Sound effects and music, with mute and volume controls
- [ ] Hard bot (EV lookahead)
- [ ] Mobile-first responsive layout, touch controls
- [ ] Balance tuning via sim (target: median match 8–12 min; no win condition < 10% or > 50%)
- **Exit:** a game that feels good to play; playtest with 5+ people.

### Phase C: City Tycoon (2026-12-18) — done
- [x] Zoning (R/C/I/civic), per-turn city income & upkeep, population/demand/happiness/pollution, adjacency
- [x] Districts → hub/landmark gating, rezoning, city fortune events, metropolis win, council-grant comeback
- [x] Bot personalities with simulated zone choice; hard > normal > easy; exploit sims (`--force-zone`)
- [x] 3D city: zoned skyline, district banners, growing Metro centre, traffic, construction FX, day cycle
- [x] HUD: zone picker + advisor, city panel, income FX, map select (Sunny Metro, Harbor Bay), save & resume
- Open: 4p round-10-leader wins 69.7% (target ≤ 65%); see `packages/content/src/balance.ts` header.

### Phase 3: Content (≈2 weeks)
- [ ] Character system: 12 launch characters, skills wired into the engine through hooks
- [ ] 2 more maps, each with a unique tile type
- [ ] Match setup screen: pick map, bots, character, turn limit, house rules
- **Exit:** enough variety for repeat play.

### Phase 4: Meta & accounts (≈2–3 weeks)
- [ ] Auth (guest → linked account), cloud save
- [ ] Coins and Gems, shop (cosmetics), character unlocks and levels
- [ ] Daily/weekly quests, achievements, profile and stats page
- **Exit:** a reason to come back tomorrow.

### Phase 5: Online multiplayer (≈3–4 weeks)
- [ ] Colyseus server running the same `engine` as the authority
- [ ] Private rooms (share code/link), quick match, turn timers, AFK → bot takeover
- [ ] Reconnect and resume, server-side action validation
- [ ] Ranked mode + seasonal ladder
- **Exit:** 4 strangers can finish a fair match online.

### Phase 6: Launch & live ops (ongoing)
- [ ] PWA (install to home screen), offline vs-bot play
- [ ] Analytics (privacy-respecting) and error monitoring
- [ ] Events framework, season pass (cosmetic), friends and spectating
- [ ] Accessibility pass: color-blind-safe groups, keyboard play, reduced motion

**Rough total to an online launch:** ~3–4 months for one dedicated developer; less with help, and a good share of the engine and UI work can be parallelized.

## 7. Definition of done (every PR)
- Typecheck, lint, and tests green; new engine rules come with unit tests
- Any balance-affecting change includes a before/after `sim` report
- UI changes include a screenshot or short clip in the PR

## 8. Immediate next steps
1. Approve this plan (or adjust the open questions below).
2. Phase 0 scaffold PR.
3. Phase 1 engine PR(s), built test-first: rules spec → tests → implementation.

## 9. Risks & open questions

**Risks**
- **Trademark / IP:** "Monopoly" is trademarked; rename before going public (some candidates: *Dice Tycoon*, *Rich Roll*, *Landlord Rush*). Keep all art and characters original.
- **Monetization law:** paid random rewards (loot boxes) are restricted or require odds disclosure in several regions (e.g. Belgium, the Netherlands, China, South Korea). Default to cosmetic-only purchases and earned-only gacha.
- **Scope creep:** multiplayer and meta systems are the most expensive parts. Phases 1–3 alone are a complete, shippable single-player game.
- **Balance:** takeover-heavy games can snowball. The sim harness exists to catch this early.

**Open questions for you**
1. **Single-player first, or is online multiplayer a must-have at launch?** (The plan assumes bots first, online in Phase 5.)
2. **Art direction:** cute/chibi (genre default), clean flat/minimal, or something else? Will you provide art, or should we start with generated/placeholder art?
3. **Monetization:** none (portfolio/hobby), cosmetics only, or more?
4. **Final name?**
5. **Hosting preference** (Vercel / Cloudflare / Firebase)? A Firebase connector is available in this environment if you want to use it.
