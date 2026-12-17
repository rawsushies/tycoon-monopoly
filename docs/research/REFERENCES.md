# Dice Dynasty — Research references and recommendations

> Compiled 2026-12-13 by the research agent. This is the only file the research task wrote. Nothing in code,
> `docs/RULES.md`, `docs/PLAN.md` or `packages/content/src/balance.ts` was changed; every change below is a proposal.
>
> Repo state analysed: `main` at `5f2f85f` ("Rebalance: higher tolls, seat cash bonus, pricier resorts"), plus
> the uncommitted `apps/web` work in progress at the time of writing.

**Evidence tags used below**

- **[Primary]**: official documentation, statute or regulator text, peer-reviewed paper, store page, or the repo itself.
- **[Secondary]**: press, blogs, law-firm notes, fan knowledge bases.
- **[Own sim]**: experiments I ran on this repo's real engine and bots. Method in §3.3 and Appendix B.
- **[Own model]**: my own movement-only Monte Carlo or arithmetic (§3.1–3.2).
- **[Unverified]**: I could not confirm it. Treat it as a lead, not a fact.

**Limitations, stated up front**

- **Reddit was unreachable.** It was blocked at the network level from this environment, both directly and through mirrors. Player sentiment therefore comes from App Store and Steam reviews, fan wikis, blogs and press, not from Reddit threads.
- **Some pages wouldn't load.** A few returned 403 (LINE press pages, some Medium posts, poly.pizza) or didn't render (Google Play listings). Those claims are marked.
- **GitHub star counts are approximate.** They were read from rendered repo pages on 2026-12-13 because the GitHub API was blocked.
- **The bots are not humans.** The simulations measure the rules under consistent heuristic play. Humans will take over more, misjudge risk and collude. Read the numbers as properties of the rules, not as predictions of live behaviour.

---

## TL;DR: the 15 highest-impact recommendations, ranked

Each item is tagged `[package or doc · phase]`. Phases follow `docs/PLAN.md`: 2 is balance, 3 is the 3D client, 4 is collectibles and economy, 5 is online.

1. **Make landmarks and takeovers actually happen. Right now they barely do.** [Own sim] (4,000 games, 4 normal bots) shows 0.43 landmarks and 0.39 takeovers per 4-player game. 65% of 4-player games and 89% of 2-player games never see a single landmark.
   - The cause is arithmetic. A property gets about 1.1 owner visits per 30 rounds (≈3.6% per turn), but a landmark needs three visits: buy, then level 3, then the landmark.
   - Letting players build to level 3 on purchase (`maxLevelOnPurchase: 3`) gives 1.12 landmarks per game and a landmark in 70% of games. The bankruptcy share goes from 42% to 56% and the turn-limit share from 36% to 28%.
   - `[content/balance.ts + RULES.md · Phase 2]`
2. **Tune by player count. One set of constants can't fit both 2 and 4 players.** Investment payback scales with the number of opponents: a villa repays in ~7.6 rounds at 4 players and ~23 rounds at 2 [Own model].
   - At 2 players, bankruptcy decides 60.5% of games and group monopoly only 3.5% [Own sim].
   - `groupMonopolyCount: 2` for 2 players only raises group monopolies to 24.7% and cuts the median game from 22 to 18 rounds.
   - Add a per-player-count override to `BalanceConfig`. `[engine/types.ts + content · Phase 2]`
3. **Line monopoly is a dead win condition: 1.5–2.0% of games at every player count.** Every side contains one resort, and resorts can't be taken over, so a rival who owns that resort blocks the side for good. With `groupMonopolyCount: 2`, line monopoly is fully subsumed and drops to 0%.
   - PLAN's target is "no win condition <10% or >50%". Today it is missed by line monopoly (all player counts), group monopoly (2p and 3p), resort monopoly (2p) and bankruptcy (2p, 60.7%).
   - The `balance.ts` header hides this by lumping the three as "monopolies 23%".
   - `[RULES.md, engine/win.ts, sim · Phase 2]`
4. **The "≤10-minute match" pillar holds only against bots with quick animations.** The 4-player median is 77 turns (p90: 99) [Own sim]. At an assumed 12 s per human turn, a 4-human online match takes about 15 minutes, and about 20 at p90.
   - Cutting `turnLimit` on its own backfires. At 20 rounds, 73% of 4-player games end on the turn limit, with a median 48% net-worth gap between first and second.
   - Instead, combine a per-turn time budget (timer plus auto-action), fast-forwarded bot turns and a simulated late-game toll escalation. `[web, server, balance · Phase 2/5]`
5. **Measure comebacks, then design for them.** Whoever leads after round 10 wins 71% of 4-player games, against a 25% base rate. Games decided on the turn limit end with a median 55% net-worth gap [Own sim].
   - Add lead-change, leader-at-round-k and final-margin metrics to `packages/sim`, then test rubber-band rules against them. `[sim, balance · Phase 2]`
6. **Make "luck you can steer" real, scarce and server-verifiable.** `rollBiasStrength` is `0`, so the pillar has no mechanism today. Unlimited bias at 0.5 doesn't help either [Own sim]:
   - Players simply dodge tolls: bankruptcies fall from 42% to 30% and turn-limit endings rise from 36% to 40%.
   - It rewards no extra skill (the hard bot goes from 33.6% to 32.9% against normal bots) and only punishes not using it (the easy bot drops from 10.2% to 7.0%).
   - Make it a limited number of charges, spent as an action the server can validate. Never use a timing gauge: it can't be verified online, and it was the genre's biggest pay-to-win lever (§1). `[engine, bots, web · Phase 2/5]`
7. **Differentiate from LINE Let's Get Rich and Modoo Marble in everything expressive.** Our rules map almost 1:1 onto LINE Let's Get Rich: 30-turn cap, triple/line/tourist monopolies, festival tile, world-tour tile, desert island, landmark immunity (§1.5).
   - Game rules aren't protected by copyright (US Copyright Office Circular 33). Korea's Supreme Court let stand the rulings that Modoo Marble didn't infringe Blue Marble (2018).
   - Expressive look and feel *is* protected: *Tetris v. Xio* (2012), *Spry Fox v. Lolapps* (2012).
   - Own the board geometry, names, icons, card text and characters, and add at least one signature mechanic of our own. `[content, web, PLAN · Phases 2–4]`
8. **Characters must be sidegrades, and ranked play must normalise them.** The LGR fan community called dice control "the most important stat on every card" and described a meta where "the winner is most likely the player who brought a Shield". Business Tour sold dice re-rolls. Thai App Store reviews of LGR (2.4/5) complain that free players get matched against paying ones (§1.3). `[content, server · Phase 4]`
9. **Keep every random reward earn-only, and never let purchasable Gems buy a roll.**
   - The EU Digital Fairness Act proposal (11 Nov 2026) puts currency that can only be earned by playing outside its paid-random-reward rules.
   - PEGI rates paid random items at PEGI 16 minimum and time-limited offers at PEGI 12 minimum (from June 2026).
   - Belgium treats paid loot boxes as gambling. Brazil has banned them for minors since March 2026. Korea added up to 3× damages for odds misdisclosure (Aug 2025).
   - Apple guideline 3.1.1 and Google Play both require odds before purchase.
   - PLAN currently says Gems are "earned slowly or bought". Decouple Gems from gacha entirely (§5.6). `[PLAN · Phase 4]`
10. **Strip `seed` and `rng` from anything a client sees.** `GameState` carries the mulberry32 state, so any client holding it can predict every roll and fortune card.
    - Send per-player views or events instead, and add a codec test asserting that no secret field leaks.
    - boardgame.io's docs: "The RNG and its state must stay on the server".
    - Publish a hash of the seed at match start and reveal the seed at the end, so replays can be verified. That is a cheap answer to the genre's chronic "it's rigged" complaint (§1.3). `[engine view layer, server · Phase 5]`
11. **Multiplayer: wrap the pure engine in a Colyseus 0.18 room, and use OpenSkill for 2–4-player ratings.**
    - Colyseus is MIT-licensed and provides reconnection windows (`allowReconnection`), zod-validated messages and room clocks for turn timers.
    - Ruled out: boardgame.io's last npm release was 0.50.2 on 2022-11-10, and Supabase Realtime has no story for authoritative game logic.
    - On ratings: TrueSkill is patented and trademarked, and Glicko-2 is pairwise. OpenSkill (Weng–Lin, MIT) ranks free-for-all directly. `[server · Phase 5]`
12. **Cut draw calls before adding juice.** The board's source has 27 `<RoundedBox>` call sites, several inside per-tile and per-building loops. Each creates its own geometry and mesh, most cast or receive shadows, and the canvas renders every frame at DPR up to 2.
    - Instance or merge static props.
    - Switch to `frameloop="demand"` and call `invalidate()` on engine events.
    - Add `PerformanceMonitor` and `AdaptiveDpr`, with DPR capped at 1.5 on mobile.
    - Use `ContactShadows frames={1}` for static shadows.
    - Get the chibi look from a toon material plus drei `Outlines` on tokens only. `[apps/web/src/three · Phase 3]`
13. **Dice: the engine stays the only source of the result, and the client animates to it.** Use scripted dice, as `Dice.tsx` already does, or a pre-simulated physics clip re-oriented by symmetry (the Castle Engine technique). Never let live physics decide the outcome.
    - Avoid the deprecated `framer-motion-3d`; use `@react-spring/three` or `maath` easing.
    - Use ZzFX (MIT) for SFX, and honour `prefers-reduced-motion`. `[apps/web · Phase 3]`
14. **Turn the simulator into a CI-gated balance contract.** At n=1,000, seat win rates are only good to ±2.7 pp. Use at least 4,000 games per player count and report 95% confidence intervals and per-condition shares.
    - Add a skill-gap KPI: hard beats easy 66.7% and normal 54.4% in 2-player games.
    - Add restricted-play agents (Jaffe et al. 2012) to price each mechanic. `[sim, CI · Phase 2]`
15. **Agents: a short CLAUDE.md, deterministic gates, verifier-first parallelism.**
    - Keep CLAUDE.md under 200 lines, with exact commands and invariants (Anthropic docs).
    - Enforce "never" rules with ESLint, hooks and CI, not with emphasis.
    - Give parallel agents disjoint folders and worktrees; this research run watched `balance.ts` and `RULES.md` change underneath it.
    - Use a separate, skeptical evaluator agent with Playwright for UI work: "agents reliably skew positive when grading their own work". The playbook is §6 and the draft CLAUDE.md is §9. `[repo · all phases]`

---

## 1. Genre deep-dive

### 1.1 What was examined

| Game | Maker, year | Model | Signals (accessed 2026-12-13) |
|---|---|---|---|
| LINE Let's Get Rich (LGR) | LINE; fan posts discuss "Netmarble's response" to the meta | Mobile, free-to-play, gacha cards, Premium Pass | TH App Store: 2.4/5 from 96 ratings; v6.0.0 added a "Mythic" tier [Primary] |
| LINE Get Rich (JP) | LINE, 2014–15 | Mobile, free-to-play | 30-turn cap; bankruptcy or most assets wins; triple, line and sightseeing monopolies; festival squares; odd/even dice items [Secondary: AppBank 2015-01-06] |
| Modoo Marble / Meta World | Netmarble, 2013– | Mobile, free-to-play | 200M players (2023) [Secondary]; dev statement on dice randomness (2013) [Secondary] |
| Monopoly GO | Scopely, 2023– | Mobile, free-to-play, asynchronous | US App Store 4.8 from 3.9M ratings [Primary]; $8B lifetime player spending confirmed by Scopely by summer 2026 [Secondary] |
| Business Tour | 8Floor, 2017-07-27 | Steam, free-to-play | Mixed, 55% of 18,042 reviews; recent: 39% of 214 [Primary] |
| Rento Fortune | LAN Games, 2017-07-14 | Steam, $4.99 + DLC | Mixed overall, ~50% of 3,051 (SteamDB); English reviews 78% of 372 [Primary] |
| Richup.io | Indie, browser | Web, free + store | itch.io 4.8 from 11 ratings; private rooms, custom rules [Primary] |
| Monopoly (tabletop) | Hasbro | — | Slate (2026-07-26): official rules, with auctions and no Free Parking jackpot, run "two hours tops"; trailing players can barely recover [Secondary] |

### 1.2 What players love (evidence)

- **Landmarks and hostile takeovers are the dramatic core.**
  - The LGR fan knowledge base calls landmarks "a vital part of every match", and describes characters built around acquiring rivals' areas or defending against acquisition (rurucchikoi.wordpress.com, 2019–20) [Secondary].
  - Modoo Marble's Meta World board mode allows buyouts of level-1 structures for an extra fee (Inven Global, 2023-05-31) [Secondary].
- **Several readable ways to win.**
  - LINE Get Rich: bankruptcy, or the most assets after 30 turns, plus triple, line and sightseeing monopolies; a monopolised sightseeing set can no longer be bought out (AppBank, 2015-01-06) [Secondary].
  - Business Tour's Steam achievements include triple-monopoly and full-side wins [Primary].
- **Chaos with friends.** Business Tour's positive reviews are about sessions with friends ("10/10 - destroys all friendships") [Primary].
- **Steerable dice.** Modoo Marble's power gauge: full aims near 12, low aims near 2, and the chance that control activates depends on character and dice level (MoneyToday, 2013-08-03) [Secondary]. It is loved, and it is also the pay-to-win vector (§1.3).
- **Short sessions.** A 2015 review describes LGR matches as lasting "under 15 minutes" (itweethowto.blogspot.com, Feb 2015) [Secondary].

### 1.3 What players hate (evidence)

- **Pay-to-win.**
  - LGR Thai App Store reviews: free players are matched against paying players; "extremely pay to win" [Primary].
  - A fan-KB rant (2019-10-16): power creep made matches "extremely one-sided and very RNG based"; "the winner is most likely the player who brought a Shield"; "almost literally zero game sense required"; the "completion meta in High Bet DL is definitely warding off F2P players completely" [Secondary].
  - The same KB calls dice control "the most important stat on every card" [Secondary].
  - Business Tour reviews complain about premium currency spent to "re-roll your dice if you roll a number you don't want" (2018) and a subscription paywall on private games with friends [Primary].
- **"It's rigged."**
  - Modoo Marble players in 2013 suspected rigging. The developer answered that rolls are pure 2d6 random, 7 is the most likely total, and people remember bad luck (MoneyToday, 2013-08-03) [Secondary].
  - Monopoly GO reviews mention perceived rigged landings [Primary]. Rento Fortune reviewers claim the AI "cheats" on doubles [Primary].
  - Every game in the genre gets this complaint. Transparency is a feature (TL;DR #10).
- **Snowballing and one-sided games.** See the fan-KB rant above. On tabletop Monopoly, Slate notes trailing players have little way to recover [Secondary].
- **Collusion and kingmaking in free-for-all.** A Rento Fortune reviewer: "When people start loosing they trade all they have to another opponent" [Primary]. Our rules have no trading, which avoids this channel; keep it that way, or make any future trading very constrained.
- **Timers vs AFK players.** Rento Fortune: "you can't disable the timer" [Primary]. Online play needs timers against AFK players, and private rooms need them to be configurable.
- **Pressure monetisation.** Monopoly GO: dice scarcity and slow regeneration, purchase pop-ups, sticker-trading limits that push players into Facebook groups, partner-event pressure [Primary].
- **Instability.** Business Tour and Rento Fortune reviews report crashes, disconnects and lost saves [Primary].

### 1.4 Expected match length

| Reference | Length / cap | Source |
|---|---|---|
| LINE Get Rich | 30-turn cap, then most assets wins | AppBank, 2015 [Secondary] |
| LGR | "under 15 minutes" | itweethowto, 2015 [Secondary] |
| Monopoly, official rules | "two hours tops" | Slate, 2026 [Secondary] |
| Dice Dynasty today | 4p median 77 turns (p90: 99); 3p 63; 2p 42 | §3.3 [Own sim] |
| PLAN target | ≤10 min per match (pillar); median 8–12 min (Phase 2) | `docs/PLAN.md` |

Converting turns to minutes needs an assumption. I assumed about 5 s per bot turn (roll, hop and resolve with current-style animations) and 12 s per human turn (decide plus animate).

| Table | Median | p90 |
|---|---|---|
| 1 human + 3 bots | ≈ 8.6 min | ≈ 11.2 min |
| 4 humans online | ≈ 15.4 min | ≈ 19.8 min |
| 2 humans | ≈ 8.4 min | ≈ 11.8 min |

The pillar holds against bots, but not for full human tables.

### 1.5 Our rules vs LINE Let's Get Rich: similarity check

| Dice Dynasty (RULES.md) | LINE Get Rich / Modoo Marble family | Risk |
|---|---|---|
| `turnLimit: 30`, then highest net worth | 30 turns, then most assets | Mechanic (not protectable), but the identical number signals a clone |
| `groupMonopoly` with 3 groups | "Triple monopoly" | Same |
| `lineMonopoly` (a full side) | "Line monopoly" | Same |
| `resortMonopoly` | Sightseeing / tourist monopoly | Same |
| Gala tile doubles one city's toll | Festival squares raise tolls | Same |
| Jetport: fly anywhere next turn | World-tour / travel square | Same |
| Island with bail, doubles exit, 3 turns | Desert island | The Korean courts held that some *expression* of the desert island could be protectable [Secondary] |
| Takeover at 2× value; landmarks immune | Acquisition; landmark immunity | Same |

**What the law says** (details in §7 and §5.6):

- US: copyright excludes "any idea, procedure, process, system, method of operation…" (USCO Circular 33) [Primary].
- Korea: in *iPeoples v. Netmarble* (Blue Marble vs Modoo Marble), both instances held that dice-rolling and land-trading rules, names like "landmark", and the arrangement and functions of squares are ideas. The Supreme Court dismissed the appeal in Sept 2018. The appeal court did note that place-name arrangements and the desert-island expression could be protectable (MTN 2018-09-19; eToday; Gamemeca) [Secondary].
- US: *Tetris Holding v. Xio* (D.N.J. 2012) found infringement through the copying of specific expressive elements: board dimensions, piece look, the ghost piece and so on [Secondary, Wikipedia summary].
- US: *Spry Fox v. Lolapps* survived a motion to dismiss on expressive similarity and settled with the clone transferred to Spry Fox [Secondary].

**Conclusion:** we are legally fine on rules, but strategically weak on identity. We should own the presentation and add at least one mechanic that isn't in LGR (see P-6 and P-11 in §8).

### 1.6 Design takeaways (critical)

1. **Compete on fairness, pace and presentation, not on rules novelty.** The genre's incumbents lose goodwill to pay-to-win, perceived rigging and monetisation pressure, and those are exactly the axes where a no-pay-to-win, bots-first browser game can win.
2. **Every advertised win path must actually happen.** Ours currently don't: line monopoly appears in 2% of games, landmarks in 35% (§3.3). Show progress towards each win condition on the HUD so threats are readable, which also gives the trailing players something to do.
3. **Steering luck is the genre's signature *and* its pay-to-win lever.** Keep steering symmetric: the same charges for everyone, no stat scaling from characters in ranked play.
4. **Design against kingmaking.** No trading. Gala and takeover can target the leader. Consider making attacks on the leader cheaper than attacks on the last-placed player (to be tested, §8 P-5).
5. **AFK and timers.** Auto-play the seat with the normal bot after a timeout, and make timers configurable in private rooms.
6. **Don't ship anything like Monopoly GO's dice-energy loop.** It is a different genre (an asynchronous solo board plus a slot-machine loop). Learn from its juice and social presentation, not its monetisation (§5.6: PEGI flags play-by-appointment and time-limited offers).

---

## 2. Open-source references on GitHub

Stars were read from rendered pages on 2026-12-13 and are approximate. Licence means the licence shown on the repo; "none" means none was visible, so the code is all rights reserved: read it, don't copy it.

| Project | Activity | Licence | What to learn | Reuse? |
|---|---|---|---|---|
| [boardgame.io](https://github.com/boardgameio/boardgame.io) | 12.5k★; last npm release 0.50.2 on **2022-11-10** | MIT | `playerView` with `PlayerView.STRIP_SECRETS`; `client: false` moves that run server-only; "The RNG and its state must stay on the server"; built-in MCTS bot (tutorial: "default uses 1000 iterations per move"); logs and time travel | **Ideas only.** Stale for 4 years; don't adopt as a framework |
| [Colyseus](https://github.com/colyseus/colyseus) | 7.6k★; `colyseus` 0.18.12 (2026-11-07); `@colyseus/schema` 5.0.53 (2026-12-09) | MIT | Authoritative rooms, `StateView` with `@view()` per-client visibility, `allowReconnection(client, seconds \| "manual")`, zod `validate()` on messages, `this.clock` timers, Redis presence/driver for scaling | **Adopt for Phase 5** (§5) |
| [Nakama](https://github.com/heroiclabs/nakama) | 13.9k★ | Apache-2.0 | Authoritative match handler (TS/Lua/Go runtime), matchmaker, seasonal leaderboards, storage | Alternative if we want accounts, leaderboards and matchmaking in one server; heavier to operate; `nakama-js` 2.8.0 dates from 2024-06 |
| [OpenSpiel](https://github.com/google-deepmind/open_spiel) | 5.7k★ | Apache-2.0 | Reference MCTS, IS-MCTS, CFR and RL implementations behind a common game API | Learn the algorithms (Python/C++) |
| [openskill.js](https://github.com/philihp/openskill.js) | 263★; npm `openskill` 5.0.1 (2026-06-08) | MIT | Weng–Lin Bayesian rating for teams and free-for-all; `rate(teams, {rank})`; ordinal = μ − 3σ | **Adopt** for ratings (§5.4) |
| [pmndrs/racing-game](https://github.com/pmndrs/racing-game) | 2.2k★ | MIT code, CC0 assets | Production R3F project structure, gltfjsx components, performance patterns | Learn |
| [coldi/r3f-game-demo](https://github.com/coldi/r3f-game-demo) | — | MIT | Tile-based game loop and entity components in R3F | Learn |
| [3d-dice/dice-box-threejs](https://github.com/3d-dice/dice-box-threejs) | 77★ | MIT | **Forced results**: `roll("6d6@4,4,4,4,4,4")` makes physics dice land on predetermined faces | Optional. It uses cannon-es, whose last release was 0.20.0 in 2022 |
| [castle-engine/castle-dice-throwing](https://github.com/castle-engine/castle-dice-throwing) + [forum write-up, 2025-04-11](https://forum.castle-engine.io/t/dice-throwing-demo-recording-physics-simulation/1861) | — | Not stated in the post | Simulate the throw headless, then rotate the die 90° or 180° around its axis so the wanted face is up (cube symmetry), and replay the recording | **Re-implement the idea**; don't copy the code |
| [brainfkt/3dice](https://github.com/brainfkt/3dice) | 0★ | none visible | Rapier dice; top face found from local normals vs world up; the result is accepted after 450 ms still; seeded 1,000-throw chi-squared fairness test; physics runs only while active; DPR cap 1.5 | Ideas only |
| [Aymenjdily/Monopoly-a-richup-clone](https://github.com/Aymenjdily/Monopoly-a-richup-clone) | 0★ | none visible | Pure engine `(state, action, rng) → state`; server-seeded RNG; per-player views without deck order or RNG; a "codec test checks no secrets leak"; LLM bots with a 1.5 s timeout and a rule-based fallback | Ideas only. Also uses Monopoly terms: **do not copy** |
| [Rahul-07-code/MyMonopoly](https://github.com/Rahul-07-code/MyMonopoly) | 0★ | MIT | mulberry32 deterministic engine, host-authoritative WebSocket, reconnect tokens in localStorage, easy/medium/hard heuristic bots plus a headless simulator, several maps | Learn. Its naming follows Monopoly |
| [itaylayzer/Monopoly](https://github.com/itaylayzer/Monopoly) | 23★ | MIT | PeerJS peer-to-peer play | **Do not copy data.** Its board data comes from a Monopoly JSON (Hasbro IP) |
| Bonjour et al., "Decision Making in Monopoly using a Hybrid Deep RL Approach" ([arXiv 2103.00683](https://arxiv.org/pdf/2103.00683)) | Paper; the authors open-sourced a 4-player simulator | — | A hybrid PPO agent won 91% against fixed-policy agents | Inspiration for a future RL bot. Not needed now |

**What the open-source landscape says about our architecture**

- Our pure reducer with a seeded RNG is the right core. Every serious reference (boardgame.io, the Richup clone, MyMonopoly) converges on it.
- The two details those references add, and we lack, are **(a)** per-player views that strip secrets, with a test that proves it, and **(b)** server-only randomness.

---

## 3. Board-game AI and balance

### 3.1 Landing probabilities on our 32-tile board [Own model]

**Method.**

- A movement-only Monte Carlo of `docs/RULES.md`, 1M player-turns per policy, seed 42. It models: 2d6, doubles giving an extra roll, 3 doubles sending the player to the island, the island (3 turns, either pay bail or try to roll out), jetport targets, and fortune movement cards drawn uniformly with replacement.
- Two policy pairs: "pay bail / jet to start" and "stay on the island / jet uniformly".
- Because the island and jetport choices are player decisions, the process isn't strictly Markov. Ian Stewart makes the same point about Monopoly's jail in *Scientific American*, Oct 1996.

**Results.**

| Quantity | Pay bail / jet to start | Stay / jet uniform |
|---|---|---|
| Mean landing rate per property tile, per player-turn | 3.78% | 3.43% |
| Range across property tiles | 3.40% (tile 31) to 4.19% (tile 14) | similar shape |
| Start tile (0) | up to 7.8% (jetting to start doubles it) | 3.8% |
| Jetport (24) | 4.1–4.6% | 4.1–4.6% |
| Side traffic: sum of tile rates, sides 0–3 | 25.2 / 26.7 / 26.2 / **22.9**% | 23.4 / 24.2 / 24.7 / **22.7**% |
| Landings per player-turn, including doubles | 1.21 | 1.10 |

**Comparison with Monopoly.** Stewart's steady state has Jail at 5.89% (about twice any other square) and Illinois Ave at 3.18%. Our island is a corner you reach by landing on it or by triple doubles; there is no "go to island" square except the fortune card. So our distribution is much flatter than Monopoly's, and **tile identity matters less than group size and price**.

**The one structural skew.** Side 3 (tiles 25–31: the most expensive groups, cocoa and royal, plus a resort) comes right after the jetport, and gets ~10–15% less traffic when players fly to start. That works against **Weiblen's fairness principle**, which Stewart quotes: "if the rewards for landing on low-probability squares were out of proportion to that lowered probability, there would be a problem". Either price side 3 slightly lower or accept it as the high-risk side.

**Implementable formula** (for `packages/bots/src/analysis.ts`):

- Build the transition matrix over states `(tile, doublesInRow ∈ {0,1,2}, islandTurns ∈ {0..3})`.
  - Each 2d6 outcome carries probability 1/36. A doubles outcome moves the player and stays in the same turn (an extra roll); a third doubles goes to the island.
  - Fortune movement cards are exact: probability 1/12 each, with replacement.
  - The jetport needs a policy. Use "best target by EV" for bots and "uniform" for the analysis.
- Get the stationary distribution π by power iteration (`π ← πM` until ‖Δ‖ < 1e-9). That's about 32×3×4 = 384 states, so it is trivial to precompute per map at build time.
- The hard bot's current one-roll lookahead is consistent with this; π adds long-run values for buy and build decisions.

### 3.2 Economics: formulas we should keep in the analysis package [Own model]

With `p` ≈ 3.5% landings per tile per player-turn, `k` opponents, `P` = land price and `C(L)` = cumulative cost multiplier up to level L (`[1, 1.5, 2.5, 4, 6]` from `buildCostMultipliers`):

```
payback_rounds(L) = C(L) · P / (tollMult[L] · P · p · k) = C(L) / (tollMult[L] · p · k)
```

| Level | Toll multiplier (current) | Payback with 3 opponents | Payback with 1 opponent |
|---|---|---|---|
| 0 (land) | 0.45 | 21 rounds | 64 rounds |
| 1 | 1.35 | 10.6 | 31.7 |
| 2 (villa) | 3.15 | 7.6 | 22.7 |
| 3 | 5.85 | 6.5 | 19.5 |
| 4 (landmark) | 9.0 | 6.3 | 19.0 |

The previous toll table (`[0.2, 0.6, 1.4, 2.6, 4.0]`) gave a villa a 17-round payback at 4 players and 51 at 2 players, which explains the pre-rebalance stalemates ("~77% turn limit"). **ROI is linear in the number of opponents**, so the same toll table makes 2-player games three times slower to pay off. That is the core argument for per-player-count balance (TL;DR #2).

**Why landmarks are rare.** Own visits to a given tile arrive at roughly Poisson(λ) with λ ≈ R · 3.6%, where R is the number of rounds left.

- A tile bought around round 5 (R = 25, λ ≈ 0.9) has a P(≥2 more visits) of `1 − e^−0.9 (1 + 0.9)` ≈ **23%**. Under current rules that is the chance of ever making it a landmark without help from the jetport or a fortune card.
- With build-to-3 on purchase, only one more visit is needed: `1 − e^−0.9` ≈ **59%**.
- §3.3 confirms the jump: 0.43 → 1.12 landmarks per game.

**Takeover economics under the turn-limit scoring.**

- Net worth counts property at cost (`value`), and a takeover costs `2 × value`. So a takeover moves the taker's net worth by −V and the victim's by +V.
- A takeover is therefore rational only to complete a monopoly, deny tolls, or reach a landmark later.
- Combined with landmark immunity and the cash it ties up, the rarity in §3.3 follows: 0.39 takeovers per 4-player game.

### 3.3 Simulation study on the real engine and bots [Own sim]

**Method.**

- Ran on `main` at 5f2f85f with the `@dd/bots` policies. Easy = random among non-suicidal actions; normal = greedy with a cash reserve; hard = EV lookahead over the next roll plus awareness of distance to a monopoly.
- Seeds 1…N, with the bot line-up rotated by one seat per game when levels are mixed.
- Two harnesses:
  - The repo CLI (`pnpm sim -- --games 10000 …`).
  - My instrumented script (Appendix B), which imports the engine and bots and adds: turns (counted as `turnStarted` events), landmarks (`built` at level 4), takeovers, leader at the end of each round (highest `netWorth` among players still in), and the final net-worth margin.
- 95% CI half-widths: ±0.85 pp for seats at n=10,000, 4 players; about ±1.3 pp at n=4,000.

**Table A. Baseline (current balance, normal bots).** The win-reason and seat columns use n=10,000 per row (CLI); the remaining columns come from the instrumented runs, n=4,000 per row.

| Players | Rounds (median) | Turns (median / p90) | Bankruptcy | Turn limit | Resort monopoly | Group monopoly | Line monopoly | Seat win % (CI ±) | Landmarks per game (games with ≥1) | Takeovers per game |
|---|---|---|---|---|---|---|---|---|---|---|
| 4 | 26 | 77 / 99 | 42.8% | 35.1% | 10.5% | 9.7% | **2.0%** | 26.2 / 24.8 / 24.5 / 24.5 (±0.85) | 0.43 (34.8%) | 0.39 |
| 3 | 25 | 63 / 82 | 47.7% | 33.7% | 10.1% | **6.9%** | **1.7%** | 33.6 / 32.7 / 33.7 (±0.93) | 0.24 (22.0%) | 0.20 |
| 2 | 22 | 42 / 59 | **60.7%** | 27.6% | **6.9%** | **3.4%** | **1.5%** | 49.7 / 50.3 (±0.98) | 0.12 (11.0%) | 0.08 |

Bold marks a miss of PLAN's "10–50% per win condition" target. Seat 0 in 4-player games is still about 1.2–1.4 pp above parity, which is significant at about 2.7σ but small. Other agents' n=1,000 runs couldn't see this.

**Table B. Drama and comebacks (instrumented, n=4,000).**

| Players | Lead changes per game (median / mean) | Winner was the leader after round 5 / 10 / 15 / 20 | Turn-limit games: median margin, 1st vs 2nd | Turn-limit games within 10% | Winner changes if property were valued at liquidation (0.5×) |
|---|---|---|---|---|---|
| 4 | 2 / 2.96 | 56.7% / **70.8%** / 78.2% / 82.6% | **54.7%** of the winner's net worth | 8.1% | 6.2% |
| 3 | 2 / 2.47 | 60.3% / 72.3% / 77.8% / 82.5% | 55.1% | 7.9% | 6.7% |
| 2 | 1 / 1.84 | 66.4% / 73.9% / 79.1% / 82.9% | 52.8% | 7.7% | 7.3% |

**How to read it.** Base rates are 25%, 33% and 50%. The early leader keeps winning, and turn-limit endings are blowouts, not photo finishes. Browne's measures of game quality (lead changes, drama, uncertainty; see his 2008 thesis) are the right dashboard for this. My earlier worry that valuing property at cost distorts the result turns out to be minor: it flips about 6% of turn-limit games, about 2% of all games.

**Table C. One-variable experiments (instrumented, n=4,000 each, normal bots unless stated).**

| Variant | Turns (median) | Bankruptcy | Turn limit | Resort | Group | Line | Landmarks per game (games with ≥1) | Seat spread | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 4p baseline | 77 | 41.8% | 35.9% | 10.7% | 9.7% | 2.0% | 0.43 (34.8%) | 26.4 / 24.0 / 23.9 / 25.7 | — |
| 4p `turnLimit: 20` | 64 | 17.7% | **72.9%** | 5.6% | 3.5% | 0.5% | 0.23 (20.9%) | 26.2 / 23.9 / 24.0 / 25.9 | Shorter, but most games time out with a median 48% margin |
| 4p `turnLimit: 22` | 68 | 22.9% | 64.9% | 6.9% | 4.6% | 0.8% | 0.27 | — | Same problem |
| 4p `maxLevelOnPurchase: 3` | **71** | **55.5%** | 28.4% | 9.1% | 6.1% | 1.0% | **1.12 (70.1%)** | 27.2 / 24.8 / 24.6 / 23.4 | Landmarks become common; first-seat edge grows, so retune `seatCashBonus` |
| 4p `takeoverMultiplier: 1.5` | 77 | 42.0% | 35.4% | 10.6% | 10.1% | 2.1% | 0.43 | — | Takeovers only go from 0.39 to 0.52: bot policy, not price, is the limit |
| 4p mlop 3 + takeover 1.5 | 71 | 55.5% | 28.5% | 8.9% | 6.1% | 1.1% | 1.12 (70.0%) | 27.4 / 24.9 / 24.4 / 23.3 | — |
| 2p `groupMonopolyCount: 2` | **35** (18 rounds) | 55.2% | 15.8% | 4.3% | **24.7%** | 0% | 0.09 | 50.2 / 49.8 | Group monopoly becomes a real 2-player path; line monopoly becomes impossible (subsumed) |
| 3p `groupMonopolyCount: 2` | 53 | 37.6% | 18.6% | 6.8% | **37.0%** | 0% | 0.19 | 34.3 / 32.7 / 33.0 | Probably too dominant for 3 players |
| 2p mlop 3 + takeover 1.5 | 39 | 65.0% | 25.5% | 6.1% | 2.2% | 1.2% | 0.36 (31.6%) | 51.1 / 48.9 | 2-player games still need the monopoly fix |

**Table D. Skill and steerable luck.**

| Matchup | Win rate of the odd bot out | Reading |
|---|---|---|
| 2p hard vs easy (n=10,000, CLI) | hard **66.7%** (±0.9) | About +120 Elo. Decisions matter, but luck carries a random player to a third of the wins |
| 2p hard vs normal (n=10,000) | hard 54.4% (±1.0) | About +31 Elo. The hard bot's lookahead adds little over greedy play |
| 4p hard + 3 normal (n=10,000) | hard 33.3% (25% is parity) | — |
| 4p easy + 3 normal (n=10,000) | easy 10.2% | — |
| 4p hard + 3 normal, `rollBiasStrength: 0.5` (n=4,000) | hard 32.9% | Dice steering adds **no** skill edge for the hard bot (EV-best bias is obvious) |
| 4p easy + 3 normal, bias 0.5 (n=4,000) | easy **7.0%** | Steering mainly punishes players who don't use it |
| 4p all normal, bias 0.5 (n=4,000) | bankruptcy 30.4%, turn limit 40.3%, group 14.7%, turns 81 | Players dodge rival tolls, so games get longer and end with fewer knockouts |

**Conclusions from the simulations.**

- **(1)** The current balance passes seat fairness and median length (in rounds), but fails the per-condition target and has near-absent landmarks and takeovers.
- **(2)** Pacing has to come from the economy: tolls that escalate late, and reachable landmarks. A shorter cap doesn't work.
- **(3)** Steerable luck should be a scarce, timed decision, not a free always-on aim.

### 3.4 Bot AI: what to build next (`packages/bots`)

**Where the bots are now.** Easy, normal and hard are already a sensible ladder. Hard's one-roll expected-value lookahead is *expectimax at depth 1*. Table D shows it beats normal by only about 31 Elo in 2-player games, so there is headroom.

**Next steps, in order:**

1. **Depth-2 expectimax** over our own roll and then the opponents' rolls. Chance nodes are the 11 totals (21 ordered-outcome classes with doubles). Prune with the π-based tile values from §3.1. That is cheap enough for the main thread at the hard level.
2. **Determinized or information-set MCTS (IS-MCTS) for an "expert" tier.**
   - The fortune deck and future dice are hidden or random, which is the setting IS-MCTS was designed for (Cowling, Powley & Whitehouse, *IEEE TCIAIG* 2012).
   - Szita, Chaslot & Spronck applied MCTS to *Settlers of Catan*, a dice-driven multi-player economic game (ACG 2009, LNCS 6048). Chaslot et al. (AIIDE 2008) frame MCTS as a general game-AI framework.
   - boardgame.io's MCTS bot defaults to 1,000 iterations per move.
   - Run it in a Web Worker with a 50–150 ms budget, using the normal bot as the rollout policy. Determinism holds as long as the bot's RNG stream stays separate, as `packages/sim` already does.
3. **Bots as balance instruments, not just opponents.**
   - Jaffe et al.'s *restricted play* (AIIDE 2012) pits agents that are forbidden a strategy against unrestricted agents; the win-rate delta prices that strategy or mechanic.
   - Proposed restricted agents: never take over, never build a landmark, never buy resorts, always bias odd, never pay bail. A mechanic whose removal changes nothing is dead weight (takeovers today?). One whose removal collapses win rates is dominant.
   - de Mesentier Silva et al. used agents to find unbalanced or inconsequential rewards in *The Sims Mobile* (AIIDE 2018) and rule loopholes in *Ticket to Ride* (FDG 2017).
4. **Bots must never look like cheaters.** Rento reviewers accuse its AI of cheating on doubles. Keep bots rolling through the same engine path. Never let `chooseAction` read `state.rng` for prediction: today it only seeds the bot's own randomness from it, which is fine. Expose a post-game log of rolls.

### 3.5 Balance methodology

- **Sample size.** The 95% CI half-width is `1.96·√(p(1−p)/n)`. For ±1 pp at p=0.25 you need n≈7,200; ±1.3 pp needs 4,000. Report CIs next to every rate.
- **Seat effects.** Rotate seats, and always quote per-seat rates; never just the pooled level rate. First-player advantage is well documented for Monopoly-likes: SumProduct's VBA simulation had the first player winning about 50% more often than the last in 4-player games; Datascope measured about 5% less relative property share per later seat. Netmarble's own Meta World guide says "the first player has a higher win chance". Our `seatCashBonus` mostly fixes this. Recheck after any change to buying or building.
- **Per-condition dashboards.** Never lump win reasons. Track: knockout share, turn-limit share, each monopoly type, lead changes, P(win | leader at round k), the turn-limit margin, landmarks and takeovers per game, and the skill gap (hard vs easy).
- **CI-gated guardrails.** Add a fast (n≈400) seeded sim job that asserts broad bounds, for example "4p: no condition >55%, turn limit <45%, landmark-game share >25%". Then balance regressions fail the PR instead of being discovered later.

---

## 4. Cute chibi 3D in the browser

### 4.1 Library matrix (npm registry, queried 2026-12-13)

| Package | Version (date) | Licence | Use it for | Notes |
|---|---|---|---|---|
| `three` | 0.187.0 (2026-10-30) | MIT | Renderer | The repo pins ^0.187.0 |
| `@react-three/fiber` | 9.8.2 (2026-10-14) | MIT | React renderer | Peer `react >=19 <19.4`: watch React upgrades |
| `@react-three/drei` | 10.7.9 (2026-09-25) | MIT | `RoundedBox`, `Outlines`, `ContactShadows`, `Instances`/`Merged`, `PerformanceMonitor`, `AdaptiveDpr`, `Lightformer`/`Environment` | Already used |
| `@react-spring/three` | 10.1.2 (2026-06-24) | MIT | Spring-based hops, pops, camera moves | Preferred over Framer for 3D |
| `framer-motion-3d` | 12.4.13 | MIT | — | **Deprecated** on npm ("no longer supported"); peers R3F 8. Don't add it |
| `maath` | 0.10.8 (2024-07) | MIT | `easing.damp`, damped interpolation inside `useFrame` | Small and stable |
| `@react-three/postprocessing` / `postprocessing` | 3.2.2 / 6.39.6 | MIT / Zlib | Bloom or outline passes, if ever | `postprocessing` peers `three <0.188`, so it pins our three upgrades. Avoid on mobile |
| `@react-three/rapier` / `@dimforge/rapier3d-compat` | 2.2.0 / 0.21.0 | MIT / Apache-2.0 | Physics, only if needed | Fixed 60 Hz timestep; `timeStep="vary"` breaks determinism; cross-platform determinism needs the deterministic build |
| `cannon-es`, `@react-three/cannon` | 0.20.0 (2022) / 6.6.0 (2023) | MIT | — | Stale |
| `troika-three-text` | 0.54.0 (2026-11-25) | MIT | Crisp 3D number pop-ups | — |
| `zzfx` | 1.4.0 (2026-10-01) | MIT | Procedural sound effects in under 1 KB | — |
| `howler` | 2.2.4 (2023-09) | MIT | Music and sprite playback | Stable, but no release since 2023 |
| `r3f-perf` | 7.2.3 (2024-11) | MIT | Draw-call and GPU meter in dev builds | — |
| `@gltf-transform/cli`, `gltfjsx` | 4.5.1 / 6.5.3 | MIT | Compress GLBs (meshopt/draco) and generate JSX | For any external assets |
| `gsap` | 3.15.1 | "Standard 'no charge' licence" | — | Not OSI-licensed. Avoid in core |
| `@react-three/a11y` | 3.0.0 (2022) | MIT | — | Stale. Build the accessible layer in the DOM HUD instead |

### 4.2 The look: toon, pastel, outlines, rounded

- **Cel shading.**
  - `MeshToonMaterial` with a 3- to 4-step `gradientMap`. The texture must use `NearestFilter` for both `minFilter` and `magFilter`, or the bands blur (three.js docs).
  - One shared material per palette colour. The repo's `palette.ts` already centralises colours; extend it so materials are created once and reused.
- **Outlines.**
  - drei `<Outlines>` is an inverted-hull outline. It works on meshes, skinned meshes and instanced meshes, with `thickness` (0.05 by default), `screenspace`, `angle` and `color`.
  - It adds a mesh per object, so use it on **tokens, the hovered tile and active buildings only**, not on every prop.
  - Avoid post-processing outline passes on mobile.
- **Pastel lighting.**
  - Keep the current hemisphere light, low ambient and one key directional light, which is already a good toon base.
  - Add an `<Environment>` made of a few `<Lightformer>`s for soft speculars without an HDR download.
  - The canvas uses `flat` (no tone mapping), so colours render as authored. Keep it, and tune the palette for that.
- **Rounded procedural geometry.** `RoundedBox` (`radius`, `smoothness`) gives the toy look the repo already uses. The catch is performance (§4.5): each instance gets its own geometry.
- **Grounding.** Use `ContactShadows` with `frames={1}` for static objects (rendered once), and the directional-light shadow only for moving tokens and dice.

### 4.3 Motion: squash-and-stretch hops driven by events

This is a standard animation recipe; tune it by eye.

```ts
// t in [0,1] over one hop (~180–240 ms per tile; ~90 ms in fast-forward)
y      = 4 * h * t * (1 - t);                 // parabola, h ≈ 0.35 tile
squash = t < 0.12 ? 1 - 0.25 * (t / 0.12)     // anticipation: squash before take-off
       : t > 0.88 ? 1 - 0.30 * ((t - 0.88) / 0.12) // impact squash on landing
       : 1 + 0.10 * Math.sin(Math.PI * t);    // stretch in the air
scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)); // keep the volume roughly constant
```

- Then spring back to 1 with `@react-spring/three` or `maath/easing.damp`.
- Mutate refs inside `useFrame` using `delta`. Never call `setState` from `useFrame` (R3F docs, "pitfalls").
- **Architecture.** `engine events → animation queue → per-event tween (hop, coin burst, number pop, camera nudge) → invalidate()`. The engine already emits `moved`, `tollPaid`, `built`, `takenOver` and the rest, so the client never needs to infer outcomes.

### 4.4 Dice: scripted vs physics

| Approach | Pros | Cons | Verdict |
|---|---|---|---|
| **Scripted** (current `Dice.tsx`: tumble, then ease to `upRotation(value)`) | Deterministic and cheap; the outcome always comes from the engine; trivially in sync online | Can feel canned | **Keep as the default.** Add randomised tumble axes and a bounce |
| **Pre-simulated physics clip** (Castle Engine: simulate offline or headless, then rotate the die 90° or 180° so the wanted face is up and replay) | Real-looking motion with a guaranteed outcome | Needs a small library of recorded throws | **Best upgrade path.** Record about 20 throws at build time; no physics engine at runtime |
| **Forced-result physics** (dice-box-threejs `@` notation) | Real physics | Ships cannon-es (stale); behaves differently across devices | Optional |
| **Live physics decides the outcome** (e.g., 3dice) | "Honest" physics | Can't be authoritative online; device-dependent; needs face detection and settle timeouts | **No**: it contradicts engine authority |

### 4.5 Mobile performance, applied to the current code

What the code does today (`apps/web/src/three` at the time of reading):

- 27 `<RoundedBox>` JSX sites (13 in `Building.tsx`, 7 in `TileProps.tsx`, 3 in `Tile.tsx` and so on). Several sit inside per-tile or per-building loops, and each instance builds its own geometry.
- 39 `castShadow`/`receiveShadow` props, one 1024² shadow map, `shadows="percentage"`, `dpr={[1, 2]}`, and the default continuous frame loop.

This is fine on desktop, but likely several hundred draw calls once a board fills with buildings. I didn't measure it; use `r3f-perf`.

1. **Share geometry and material.** Create each rounded-box geometry once per size, with `useMemo` at module level or drei `<Merged>`, and use `<Instances>` for repeated props such as windows, trees and tile bases.
2. **`frameloop="demand"`.** Call `invalidate()` while animations run and on engine events. This idles the GPU between turns, which matters for battery life and laptop fans (R3F docs, "scaling performance").
3. **`PerformanceMonitor` + `AdaptiveDpr`.** Use bounds/flip-flops with `onFallback`. Cap DPR at 1.5 on mobile (3dice uses 1.5 too). Drop shadows to `ContactShadows` only on fallback.
4. **Shadow-casting.** Only tokens, dice and the tallest buildings cast shadows. Tile bases just receive them, or rely on contact shadows. Keep the shadow camera's frustum tight around the board.
5. **Loading.** Lazy-load the 3D scene (it is already code-split as `BoardScene`). Keep the first paint DOM-only to meet the "opens in under 5 s" pillar.

### 4.6 Juice and audio

- **Doctrine.** Jonasson & Purho's "Juice it or lose it" (2012) and Jan Willem Nijman's "The Art of Screenshake" (2013) are the canonical talks on game feel (Wikipedia, "Game feel").
- **Camera shake.** Squirrel Eiserloh's GDC 2016 "Math for Game Programmers: Juicing Your Cameras With Math" covers camera shake. Secondary summaries describe a *trauma* value that is added on impact, decays over time, and drives shake via trauma² or trauma³; one recap notes that 3D should use rotational shake only [Secondary].
  - Scale the trauma to the stakes, e.g. `trauma += clamp(toll / startingCash, 0.1, 0.6)`, and skip shake entirely under reduced motion.
- **Pay-offs.**
  - Coins: an instanced burst of 20–40 quads plus a `troika-three-text` or DOM number pop.
  - Landmarks: a 600 ms "ta-da" with scale overshoot.
  - Takeovers: an ownership-colour wipe across the tile.
  - Keep each under 1 s so bot turns stay fast (§1.4).
- **Audio.** ZzFX for procedural SFX: coins, hops, dice clacks, stingers. Howler or plain WebAudio for music. Unlock the audio context on the first user gesture.
- **Restraint.** Juice proportional to stakes keeps the 40th toll from feeling like the 1st.

### 4.7 Assets and licences

- **Kenney**: CC0, commercial use OK, no attribution needed; just don't use the Kenney logo (kenney.nl/support).
- **Quaternius: not CC0.** It uses the Quaternius Asset License v1.0: commercial use OK and no attribution, but no resale or redistribution as assets, and no implied endorsement (quaternius.com/license.html). Several third-party lists mislabel it as CC0.
- **KayKit City Builder Bits**: CC0, with "don't resell unmodified copies" (itch.io). Other KayKit packs (Board Game Bits, Character Pack: Adventurers, Character Animations) set their licences per pack, so check each one.
- **Poly Haven**: CC0 (HDRIs, textures, models).
- **Poly Pizza**: a per-model mix of CC-BY and CC0. The site returned 403 to me, so treat any model from it as needing a licence check.
- **AI-generated assets.**
  - The US Copyright Office's Part 2 report (2025-01-29) says purely prompt-generated material isn't copyrightable, while human selection, arrangement and modification can be. *Thaler v. Perlmutter* (D.C. Cir., 2025-03-18) affirmed that line.
  - So AI-made mascots can't be our protected brand unless humans substantially author them.
  - Steam requires disclosure of player-facing AI content (form introduced Jan 2024, rewritten Jan 2026).
  - Tencent's Hunyuan3D licence excludes the EU, UK and South Korea from its licensed territory.
- **Record keeping.** Keep a `docs/CREDITS.md` manifest listing source, licence, author and URL for every external file.

### 4.8 Accessibility

- Honour `prefers-reduced-motion`: shorter hops, no shake, cross-fades instead of camera swoops.
- Never encode ownership by colour alone. Add per-player patterns, emblems or flags; four pastel colours are hard to tell apart for colour-blind players.
- Keep the authoritative game state readable in the DOM HUD (screen readers, keyboard play). The 3D board is a view.

---

## 5. Multiplayer, live-ops, ratings, and monetisation law

### 5.1 Server options

| Option | Model | Strengths | Weaknesses for us | Verdict |
|---|---|---|---|---|
| **Colyseus 0.18** (MIT) | Node rooms, authoritative, binary delta state sync | TypeScript end to end, and our engine runs as-is inside a room. `StateView`/`@view()` for per-client data; `onDrop` + `allowReconnection(client, seconds \| "manual")`; zod `validate()` per message (invalid input disconnects); `this.clock` timers; Redis presence and driver for horizontal scale | Needs a host (PLAN chose Fly.io); scaling needs Redis | **Adopt** |
| **Cloudflare Durable Objects + `partyserver`** | One object per room at the edge; WebSocket Hibernation | Pay-per-use, no servers to run. No duration charges while hibernating; the constructor re-runs on wake; per-socket attachments ≤16,384 bytes | "Events such as alarms, incoming requests, and scheduled callbacks prevent hibernation… This includes `setTimeout` and `setInterval`." Turn timers keep rooms awake. PartyKit was acquired by Cloudflare (2024-04-05); the `partykit` CLI is stale (0.0.115, 2025-05), while `partyserver` 0.5.10 is maintained | Viable alternative |
| **Nakama** (Apache-2.0) | Go server with a TypeScript runtime for authoritative matches | Matchmaker, seasonal leaderboards, accounts, storage | Heavier to operate (server plus database); `nakama-js` 2.8.0 is from 2024-06 | Consider if accounts and leaderboards are needed fast |
| **boardgame.io** (MIT) | Turn framework with an optional server | Great concepts (§2) | No release since 2022-11-10 | No |
| **Supabase Realtime** | Broadcast, Presence, Postgres Changes | Easy lobby, presence and chat | No story for authoritative game logic: clients would be trusted with rules | Lobby and presence only |

### 5.2 Proposed Phase 5 architecture

```
client ──intent {type,…}──▶ Room (Colyseus)
                             1. zod-validate shape; reject if sender ≠ actor
                             2. legal = getLegalActions(state); reject if intent ∉ legal
                             3. {state, events} = applyAction(state, intent)   ← @dd/engine, unchanged
                             4. append intent to action log (replay/audit)
                             5. broadcast events + per-player view (NO seed/rng)
client ◀── events ─────────  6. clock: turn timer → on timeout apply chooseAction(state, legal, {level:"normal"})
```

- **Engine-version handshake.** Put the engine's package version or build hash in the room metadata, and refuse clients built against a different one. The client-side engine is there for prediction and animation only.
- **Provably-fair seed.**
  - At match start, broadcast `sha256(seed ‖ salt)`. At game over, reveal `seed` and `salt`.
  - Anyone can replay the public action log through the same engine version and check every roll.
  - It is cheap, and it speaks to the genre's chronic rigging suspicion (§1.3).
- **Timers and AFK.**
  - Give each decision a budget (e.g. 15 s; longer for liquidation).
  - On timeout, the normal bot acts for the player. After two consecutive timeouts the seat is marked AFK, and the bot keeps playing until the player returns.
  - Private rooms can change the timer or switch it off (Rento's complaint).
- **Reconnection.** `allowReconnection(client, 60)` keeps the seat while the timer keeps running. On rejoin, send the full per-player view plus the last N events.
- **Dice control.** Bias is a field of the `roll` intent and consumes a charge server-side. Any client-side "gauge" is cosmetic only.

### 5.3 Anti-cheat with a deterministic engine

All game information is public except the RNG, which shrinks the attack surface to five cases:

1. **RNG prediction.** Strip `seed`/`rng` from every view. Add a test that serialises the client payload and asserts those keys are absent; the Richup clone's "codec test" is the pattern.
2. **Illegal or out-of-turn actions.** Server-side validation against `getLegalActions`.
3. **Rating abuse.**
   - Count disconnects and forfeits as last place.
   - For win-trading or soft-play in free-for-all, flag account pairs that co-occur often with abnormal toll flows, and avoid matching the same party repeatedly.
4. **Automation.** Low priority in a turn-based game. Rate-limit messages.
5. **Client tampering with animations.** Irrelevant: the outcome is server-side.

### 5.4 Ratings for 2–4-player free-for-all

- **OpenSkill (Weng–Lin, *JMLR* 2011; `openskill` 5.0.1, MIT).**
  - Takes full rank orders: elimination order, then net worth at the turn limit.
  - Display a friendlier ladder (league points) derived from the ordinal μ − 3σ.
  - Start provisional players with a high σ. Keep bots out of rated play.
- **Glicko-2 (Glickman).** Built for pairwise outcomes and rating periods with "at least 10–15 games per player" on average, with τ between 0.3 and 1.2. Free-for-all would have to be decomposed into pairwise results.
- **TrueSkill** is patented and trademarked (Microsoft Research). Avoid it. Also avoid the GPL-3.0 `glicko2.ts` in a closed client.

### 5.5 Live-ops that fit the pillars

- **Rotating content.** Maps and rule modifiers, which are just data in `packages/content`.
- **Seeded "Daily Board".** Everyone plays the same seed against bots, with a leaderboard of final net worth. It comes for free from determinism.
- **Shareable replays** built from action logs.
- **Seasonal cosmetic tracks** earned by play.
- **Non-punishing dailies.** PEGI flags "play by appointment" (PEGI 7 descriptor) and punishing missed days (PEGI 12 minimum).

### 5.6 Monetisation ethics and loot-box law (as of 2026-12-13)

| Jurisdiction / platform | Status | Implication for Dice Dynasty |
|---|---|---|
| **EU Digital Fairness Act**: proposal COM(2026) 1100, tabled 2026-11-11 | *Proposal only.* It would apply 12 months after entry into force. Paid "variable reward systems" (Art. 15) must disclose items and odds, let players switch them off, and not be offered to minors where the game is directed at minors or the player is known to be a minor; Recital 62 treats an age rating below 18 as an indicator, which industry disputes. For items bought with paid virtual currency, the real-money price must be shown, and paid currency is off by default for minors (Art. 14). Pay-to-win items may not be offered to minors (Art. 16). Fines start at 4% of turnover in the member state, and the Commission can fine up to 6% of worldwide turnover. **Currency a player can only earn by playing is outside these rules.** National gambling law still applies | An earn-only gacha is the safe design. Never let a purchasable currency touch randomness |
| **EU CPC Network** | Key Principles on in-game virtual currencies (2025-03-21). Coordinated actions against Star Stable (2025), Microsoft/Activision (early 2026) and nine companies including King, Supercell and Riot. Joint Statement on stronger consumer protection in video games (2026-09-30) | Show the real-money equivalent for any paid currency; no hidden costs; respect children's vulnerabilities |
| **PEGI**, for new submissions from June 2026 | Paid random items: **PEGI 16 minimum**. Time- or quantity-limited purchase offers: PEGI 12 minimum. Play-by-appointment: PEGI 7 plus a descriptor; punishing missed returns: PEGI 12. Unrestricted communication without block/report: PEGI 18. NFT/blockchain: PEGI 18 | A cute game aiming at PEGI 3–7 must have no paid randomness, no FOMO offers, no streak punishment, and preset emotes (or block/report) instead of free chat |
| **Belgium** | Gaming Commission (2018): paid loot boxes, bought with real money or bought currency but not gameplay-earned currency, are games of chance; up to 5 years' prison and €800k. Xiao (*Collabra*, 2023): 82.0% of the top-100 grossing iPhone games in Belgium still had paid random monetisation, so enforcement is weak | Earn-only randomness is outside the ruling. Don't rely on non-enforcement |
| **Netherlands** | Raad van State, 2022-03-09: annulled the gaming authority's penalty order against EA (FIFA packs are not a separate game of chance) | Lower national risk; the DFA would harmonise |
| **Brazil** | Law 15.211/2025 (ECA Digital), in force March 2026: no loot boxes in games aimed at, or likely accessed by, children and adolescents; age verification | Paid randomness is effectively adults-only in Brazil |
| **South Korea** | Mandatory probability disclosure since March 2024. An amendment in force since 2025-08-01 shifts the burden of proof to the provider and allows up to 3× damages for intentional violations. KFTC fines for misrepresented odds (Nexon's MapleStory record fine, Jan 2024; Gravity and Wemade, 2025) | Publish exact per-item odds even for earn-only gacha. Keep audit logs of draws |
| **China** | Since 2017-05-01: publish the probabilities of all items plus recent results. Compliance is measurably poor (Xiao et al., *Behavioural Public Policy*, 2024). The status of the Dec 2023 NPPA draft spending rules is [Unverified] | Not a launch market, but the disclosure pattern is good practice |
| **USA**: FTC v. Cognosphere (Genshin Impact), Jan 2025 | $20M. No loot boxes for under-16s without parental consent; disclose odds and costs; loot boxes sold for virtual currency must also be directly buyable with real money; COPPA | US enforcement runs through deception and children's privacy, not gambling law |
| **Apple App Store 3.1.1** | "Apps offering 'loot boxes' or other mechanisms that provide randomized virtual items for purchase must disclose the odds of receiving each type of item to customers prior to purchase." Purchased currencies may not expire | Applies if we ever wrap for iOS |
| **Google Play** (Payments policy) | Randomised items from a purchase must "clearly disclose the odds of receiving those items in advance of, and in close and timely proximity to, that purchase" | Applies if we ever wrap for Android |

**Recommended guardrails.** Add these to PLAN Phase 4.

1. **Two currencies, hard-separated.** Coins are earned only, and they are the only thing that buys random rewards. Gems, if they are ever sold, buy only directly-chosen cosmetics, with the real-money price shown. PLAN's "Gems earned slowly or bought" must not flow into gacha.
2. **Publish the odds** of every item, with pity counters and duplicate protection, even though earn-only gacha is outside most paid-loot-box rules.
3. **No gameplay power from collectibles in ranked play.** It's fairness (§1.3), and DFA Art. 16 would ban pay-to-win for minors anyway.
4. **No time-limited purchase offers, no streak punishment, no energy or dice scarcity**: the PEGI 12 triggers and the Monopoly GO pattern.
5. **Communication**: preset emotes by default. Free chat only with block/report and age gating.

---

## 6. AI-assisted development: how we prompt and orchestrate agents on Dice Dynasty

### 6.1 What the frontier evidence says (2025–2026)

**Anthropic's current Claude Code docs** ("Best practices", "How Claude remembers your project") [Primary]:

- **Write down only what the repo can't tell the model.** "Only write down what Claude can't find by reading the repo, or what it would otherwise spend time rediscovering every session." Don't describe the architecture or file layout; Claude reads the repo itself.
- **Keep CLAUDE.md under 200 lines**, and make the instructions verifiable ("Run `npm test` before committing", not "Test your changes"). Imports (`@path`, up to four hops) organise a file but "don't reduce its context cost". Put rules that only matter for some paths in `.claude/rules/*.md` with `paths:` frontmatter. HTML comments are stripped before injection.
- **Emphasis is not a fix.** "If Claude keeps ignoring a line that *is* in `CLAUDE.md`, adding IMPORTANT probably won't fix it." Either the file is too long, or the rule can't have exceptions and belongs in a hook or deny rule: "`CLAUDE.md` is for guidelines, and Claude is allowed to decide a guideline doesn't apply."
- **Give the model a pass/fail check, and ask for evidence.** "Give Claude something it can run that comes back pass or fail." Ask for "the command it ran and its output, or the screenshot". A `Stop` hook that exits 2 sends Claude back to work, for example `pnpm tsc --noEmit 1>&2 || exit 2`.
- **Spec first, in a fresh session.** "Interview me until you could write the spec, then write it to SPEC.md", then start a fresh session to build from it. Review against the spec with "skip style", because "a reviewer that's asked to find problems will always find *something*".
- **Effort is the main thinking control.**
  - Opus 5.5, Sonnet 5.5, Haiku 5.5 and Fable 5.2 default to `medium`.
  - Raise to `high`/`xhigh` for "a bug in code you didn't write, a flaky test, or a schema change where Claude has to find every reader of the old shape".
  - Use `low` for quick back-and-forth, and keep `max` for hard unattended problems such as security hunting.
  - "think hard" is ordinary prompt text; `ultrathink` deepens a single turn.
- **Subagents** buy parallelism, noise isolation and an independent reviewer, but not "a smarter answer", and they cost tokens. Give reviewers `tools: Read, Grep, Glob`. Use `model: haiku` for simple jobs.
- **Steering.** After two failed corrections, `/clear` and write a better prompt. For unattended runs, settle five things first: what done looks like, how it checks itself, what it may touch, what stops it, and who signs off.

**Nicholas Carlini, "Building a C compiler with a team of parallel Claudes"** (Anthropic Engineering, 2026-02-05) [Primary]:

- Scale: 16 agents, about 2,000 sessions over two weeks, about 2B input and 140M output tokens for "just under $20,000", producing a roughly 100k-line Rust compiler that builds Linux 6.9.
- Coordination ran through git with lock files in `current_tasks/`.
- Verification came first: "the task verifier is nearly perfect, otherwise Claude will solve the wrong problem". CI stopped regressions.
- Test output was kept terse, with details in log files, greppable error markers and a `--fast` sampled mode, because the model "can't tell time".
- When all agents got stuck on the same monolithic task, a known-good oracle (GCC) split it into parallel pieces.
- Agents took specialised roles: dedup, performance, docs, design critique.
- An agent's `pkill -9 bash` killed its own loop.
- Caution: "it is easy to see tests pass and assume the job is done, when this is rarely the case."

**Prithvi Rajasekaran, "Harness design for long-running application development"** (2026-03-24) [Primary]:

- The harness splits work between a planner, a generator and an evaluator, because "agents reliably skew positive when grading their own work", and "tuning a standalone evaluator to be skeptical turns out to be far more tractable".
- The evaluator drives the running app through Playwright. Generator and evaluator agree a "sprint contract" with hard thresholds per criterion.
- In the game example, a solo run cost $9 over 20 minutes and its core feature didn't work; the full harness cost $200 over 6 hours and produced a functional game.
- "Every component in a harness encodes an assumption about what the model can't do on its own." Re-test and remove components as models improve.

**Justin Young, "Effective harnesses for long-running agents"** (2025-11-26) [Primary]:

- An initializer agent writes a JSON feature list, every item initially failing with a `passes` flag. Coding agents may only flip that flag, never edit or remove tests. JSON was chosen because models change JSON less freely than Markdown.
- Each session works on one feature, and agents keep a `claude-progress.txt`, descriptive commits and an `init.sh`.
- End-to-end checks run through browser automation.
- Named failure modes: "declares victory on the entire project too early", and marking features done prematurely.

**Anthropic, "How we built our multi-agent research system"** (2025-06-13) [Primary]:

- Multi-agent runs use about 15× the tokens of chat.
- Domains with shared context and many dependencies, coding included, are poorer fits: "most coding tasks involve fewer truly parallelizable tasks than research".
- Each delegated task needs an objective, an output format, tool guidance and boundaries.

**Simon Willison, "Embracing the parallel coding agent lifestyle"** (2025-10-05) [Secondary, practitioner]:

- Review is the bottleneck.
- Delegate research, low-stakes maintenance and carefully specified work: "Code that started from your own specification is a lot less effort to review."
- Run without approvals only where no untrusted content can inject instructions.

**Process frameworks:**

- **GitHub Spec Kit** (MIT; ~155k★ as rendered): constitution, then specify, plan, tasks, implement, converge.
- **obra/superpowers** (MIT; ~337k★ as rendered): brainstorm, then plan, then a worktree, then a fresh subagent per task with TDD, review and finish. Its motto: "Evidence over claims — Verify before declaring success".

Both are heavier than we need. We take the spec-first, TDD and evidence parts.

**Image prompting.** Google's Gemini image-prompting guide (2025-08-28): "Describe the scene, don't just list keywords". For assets, a sticker template ending "The background must be white". For consistency drift, restart with a detailed description [Primary].

### 6.2 What is weak in how this repo is run today

1. **No ownership map.** `balance.ts` and `RULES.md` were rewritten by other agents *while this research ran*, and `apps/web` carries a large uncommitted tree. Parallel agents without disjoint write scopes risk silent overwrites.
2. **A metric that hides failures.** The committed tuning note reports "monopolies 23%" and n=1,000, which hides that line monopoly is 2% and group monopoly 3.4% at 2 players (§3.3). The agent optimised what it measured.
3. **Doc drift.**
   - PLAN §5 still names "React + CSS 3D transforms + Framer Motion" and Immer, while the code uses R3F and drei.
   - PLAN says one level per visit after the first; RULES allows jumping to level 3.
   - PLAN's start-tile "free upgrade" doesn't exist in RULES.
   - Agents follow whichever document they read first.
4. **No CLAUDE.md, no `.claude/` config, no determinism lint.** The invariants ("no `Math.random`/`Date` in engine") live only in RULES.md prose and tests.

### 6.3 Playbook

**A. Principles**

1. **Verifier first.** No task starts without its pass/fail command, whether a test, a sim bound or a Playwright check (Carlini).
2. **Write down only what the code can't say.** CLAUDE.md holds commands, invariants and decisions (Anthropic docs).
3. **"Never" rules are enforced, not emphasised.** Use ESLint, hooks, deny rules and CI.
4. **Separate the maker from the judge.** A skeptical evaluator or reviewer with read-only tools (Rajasekaran).
5. **Parallelise only disjoint work.** Contracts (`engine/src/types.ts`, `balance.ts`, `RULES.md`) change serially (multi-agent research post; Carlini's locks).
6. **Spec before code.** Rule changes start as a RULES.md diff; features start as a spec with acceptance criteria (Willison; Spec Kit).
7. **Evidence in every hand-off.** Commands run, key output, numbers with confidence intervals.
8. **Effort, not adjectives.** Pick the effort level per task (table C).

**B. Roles and write ownership**

| Role | May write | Verifier it must run | Default effort |
|---|---|---|---|
| Orchestrator (lead session) | `docs/PLAN.md`, task list, merges | CI green, acceptance criteria met | medium; high for planning |
| Rules engineer | `packages/engine/**`, `docs/RULES.md` | `pnpm test`, `pnpm typecheck`; determinism tests; `pnpm sim -- --games 400` with `maxStepsHit: 0` | high |
| Balance designer | `packages/content/src/{balance,maps,fortune}.ts` | Before/after sims at 4,000 games × {2,3,4} players with fixed seeds | medium |
| Bot engineer | `packages/bots/**` | Bot tests + skill-gap KPI (hard vs easy, hard vs normal) | high |
| Sim engineer | `packages/sim/**` | Sim tests; metrics reproducible by seed | medium |
| 3D client | `apps/web/src/three/**` | `pnpm e2e`; r3f-perf draw-call numbers on a full board; screenshots | medium |
| HUD/UX | `apps/web/src/{hud,components,styles}/**` | `pnpm e2e` + keyboard and reduced-motion checks | medium |
| Evaluator / QA (read-only) | Reports only | Playwright session against the spec, with screenshots | high |
| Research | `docs/research/**` | Every claim cited | high |

**Shared contracts** need the orchestrator's go-ahead and land one at a time: `packages/engine/src/types.ts`, `packages/content/src/balance.ts`, `docs/RULES.md`, root configs (`package.json`, `eslint.config.js`, `tsconfig.base.json`, `vitest.config.ts`, `.github/workflows/ci.yml`).

**C. Effort and model by task** (from the Claude Code docs)

| Task | Setting |
|---|---|
| Renames, copy changes, quick UI iterations you review step by step | `low` |
| Features with a clear spec | `medium` (default) |
| Engine rule changes, determinism bugs, flaky e2e, contract changes, multiplayer sync | `high` or `xhigh` |
| Security review of the multiplayer and anti-cheat surface | `max`, sparingly |
| One hard question in an otherwise routine session | `ultrathink` in that prompt |
| Mechanical subagents (collect importers, check links, summarise logs) | `model: haiku` |

**D. Workflows**

- **Rules change.**
  1. Write the RULES.md diff plus the affected behaviours.
  2. Write failing engine tests from the spec, not from the implementation.
  3. Implement.
  4. Run `pnpm test`, `pnpm typecheck`, and `pnpm sim -- --games 400 --players 4` (it must finish with `maxStepsHit: 0`).
  5. Have the reviewer subagent check the diff against the RULES.md diff ("skip style").
  6. Hand off with the evidence.
- **Balance change.**
  1. Write down the hypothesis and target metric.
  2. Run baseline sims at 4,000 games × {2,3,4} players, `--seed 1 --json`.
  3. Change one variable.
  4. Re-run with identical seeds.
  5. Produce a table of every win reason separately, seats ±CI, turns, landmarks and takeovers.
  6. Accept only if the target is met and nothing else regresses beyond its CI.
  7. Update the `balance.ts` header.
- **UI feature.**
  1. Write a spec with acceptance criteria, including the screenshot states.
  2. Build it event-driven: no outcome is decided client-side.
  3. Add a Playwright test for the flow.
  4. The evaluator agent plays a match and grades it with screenshots.
  5. Report draw calls before and after.
- **Long or unattended runs.**
  - Keep a JSON feature list with `passes` flags (agents only flip flags), a progress file and an init command (`pnpm install && pnpm test`).
  - One feature per session.
  - Set `--max-turns` or a budget, and end in a PR that a human merges.
- **Parallel runs.**
  - One worktree per agent (`claude -w <task>`), and a claim file per task (`tasks/claimed/<task>.md`) or an issue assignee.
  - Merge order for cross-cutting work: types → engine → content → bots → sim → web.
  - Never reformat or revert files you don't own.

**E. Prompt templates**

Task brief (use for every delegated task):

```text
Goal: <one user-visible outcome>
Read first: <files / RULES.md sections / spec>
You may edit: <folders>. Do not touch: <shared contracts, other agents' folders>
Constraints: <invariants that apply, e.g. engine purity, no new dependencies>
Done when:
  - <command> passes (paste the command and the last lines of output)
  - <observable behaviour, e.g. Playwright test "takeover flow" passes; screenshot of state X>
Out of scope: <list>
Report: ≤10-line summary, evidence, files changed, open questions.
```

Balance experiment:

```text
Hypothesis: <one change> moves <metric> from <a> to <b> while every win condition stays within 10–50% for 2, 3 and 4 players.
Run `pnpm sim -- --games 4000 --players N --seed 1 --json` for N = 2,3,4 before and after changing ONLY <field> in packages/content/src/balance.ts.
Report per player count: each win reason separately, seat win % ±95% CI, median rounds/turns, verdict. Don't tune a second variable in this run.
```

Spec interview (from the Claude Code docs):

```text
I want <feature>. Interview me until you could write the spec, then write it to docs/specs/<feature>.md with acceptance criteria and test cases. Prefer multiple-choice questions. Don't write code.
```

Reviewer (read-only subagent):

```text
Review this branch's diff against docs/specs/<feature>.md and docs/RULES.md. Check that every requirement is implemented and every listed edge case has a test. Report only gaps that affect correctness, determinism or fairness; skip style.
```

UI evaluator (skeptical, with Playwright):

```text
You are QA for a game you didn't build. Start `pnpm dev`, play one full match against bots with Playwright, and grade each criterion below as PASS only with a screenshot or log line that proves it. Probe edge cases (liquidation, takeover, island, jetport, game over). List bugs with reproduction steps. Criteria: <list>.
```

**F. Game-design prompting patterns that work**

- **Ground every design question in data.** Paste the latest sim table and ask for N candidate rule changes. For each candidate, require: the RULES.md diff; the expected effect on each metric and why; exploits, kingmaking and pay-to-win risks; and the cheapest sim test. Then run the tests. Never accept numbers the model didn't simulate.
- **Constrain originality explicitly.** "Must be original; don't name or word anything after Monopoly, LINE Let's Get Rich, Modoo Marble, Business Tour or Rento."
- **Run an adversarial pass.** "Find the dominant strategy or degenerate loop this rule creates." This is restricted play done in prose; then confirm it with a restricted bot in `packages/sim`.
- **Use the pillars as acceptance criteria.** ≤10 minutes, comebacks possible, luck you can steer, opens in under 5 s. Ask the model to score each proposal against each pillar, using sim numbers.

**G. Art prompts for chibi 3D concepts and icons**

Write prose, not keyword lists (Google guide); state subject, setting, composition, lighting and style; end with hard exclusions.

```text
A 3D-rendered chibi mascot for a cozy board game: a round-cheeked raccoon tycoon about two and a half heads tall,
wearing a mint-green vest with a tiny gold coin pin and a soft felt top hat, hugging a pair of oversized dice.
Smooth matte vinyl-toy material, rounded simplified forms with no sharp edges.
Full body, three-quarter view, centered on a plain white background with a soft contact shadow.
Soft pastel studio lighting: large diffused key light from upper left, warm fill, faint rim light.
Original character design. No text, no logos, no watermark. Square 1:1.
```

- **Turnaround sheet.** "…the same character as a turnaround sheet: front, three-quarter, side and back views in one row, identical proportions and colours, orthographic camera, even lighting, plain white background." Keep an *anchor* image plus a locked trait list (palette hex codes, proportions, outfit) and restate both on every generation; drift is the default.
- **Icons and props.** "A 3D-rendered game icon of a tiny pastel lemon-yellow toy villa with a rounded roof, centered, plain white background, soft shadow, no text, 1:1." Remove the background downstream.
- **Legal and process.**
  - No "in the style of <living artist / brand / game>".
  - Treat generated images as **reference** for procedural or human-modelled assets: purely AI output isn't copyrightable (USCO 2025), and Steam requires disclosure of player-facing AI content.
  - Log prompt, model and date in `docs/CREDITS.md`.

**H. Enforcement proposals**

These are drafts; do not commit them without review.

`.claude/settings.json`:

```json
{
  "permissions": { "deny": ["Read(./.env)", "Read(./.env.*)"] },
  "hooks": {
    "Stop": [{ "hooks": [{ "type": "command", "command": "pnpm -s typecheck 1>&2 || exit 2" }] }]
  }
}
```

ESLint, so that "no `Math.random`/`Date` in the engine" becomes a CI failure instead of a guideline:

```js
// eslint.config.js (addition)
{
  files: ["packages/engine/src/**/*.ts"],
  ignores: ["**/*.test.ts"],
  rules: {
    "no-restricted-properties": ["error", { object: "Math", property: "random", message: "Use state.rng" }],
    "no-restricted-globals": ["error", "Date", "performance", "setTimeout", "setInterval", "crypto"],
  },
}
```

`.claude/agents/reviewer.md`: frontmatter `tools: Read, Grep, Glob`, with the reviewer prompt above as its body.

`.claude/rules/engine.md`: `paths: ["packages/engine/**"]`, holding the engine invariants, so they load only when the engine is touched.

`.claude/skills/balance-experiment/SKILL.md`: the balance workflow from D, as a procedure that loads on demand.

**I. Pitfalls checklist**

- [ ] Two agents editing the same shared file. Check the ownership table before editing.
- [ ] A lumped or small-n metric. Each win reason separately, n ≥ 4,000, with CIs.
- [ ] Tests written from the implementation. Write them from RULES.md first. Add property tests with `fast-check` (MIT, 4.11.0) for: determinism; no negative cash outside liquidation; legal actions never empty before game over; total cash change equals the sum of event deltas.
- [ ] Stale library APIs (R3F 8→9, drei 9→10, Colyseus 0.15→0.18, deprecated `framer-motion-3d`). Check official docs or Context7 before using an API.
- [ ] "All tests pass" with no output pasted. Ask for the evidence.
- [ ] Self-grading of UI. Use the evaluator with screenshots.
- [ ] Broad process kills or destructive commands in shared environments (Carlini's `pkill`). Name exact PIDs.
- [ ] Instructions found in fetched web pages or assets. Treat them as data (Willison).

---

## 7. Steal-this-pattern vs do-not-copy

### 7.1 Steal this pattern

| Pattern | From | Where it goes |
|---|---|---|
| Pure reducer + seeded RNG + **per-player views that strip secrets**, with a test proving nothing leaks | boardgame.io docs (`playerView`, "RNG… must stay on the server"); Richup-clone "codec test" | engine view layer, server (Phase 5) |
| Server validates intents against `getLegalActions`; zod message schemas; `allowReconnection`; room clock timers | Colyseus 0.18 docs | server |
| **Bot takes over on timeout or AFK** | Genre complaints (Rento timer, AFK) + our existing bots | server |
| **Seed commitment (hash at start, reveal at end) + public action log = verifiable replays** | Own proposal; addresses "it's rigged" complaints across Modoo Marble, Monopoly GO and Rento | server, web |
| Seeded **Daily Board** challenge | Determinism gives it for free | live-ops |
| **Restricted-play agents** to price mechanics | Jaffe et al., AIIDE 2012 | sim, bots |
| Lead-change / drama / uncertainty metrics | Browne (2008 thesis) | sim |
| Per-condition and per-seat dashboards with CIs | Standard statistics; first-player studies (SumProduct, Datascope) | sim, CI |
| IS-MCTS with a heuristic rollout policy for an expert bot | Cowling, Powley & Whitehouse 2012; Szita et al. 2009 | bots |
| Pre-simulated dice re-oriented by symmetry | Castle Engine forum, 2025 | web |
| Forced-result dice notation (concept) | dice-box-threejs | web |
| Chi-squared dice fairness test on fixed seeds | 3dice (idea) | engine tests |
| Inverted-hull outlines, toon gradient with NearestFilter, `ContactShadows frames={1}`, `PerformanceMonitor`/`AdaptiveDpr` | drei and three.js docs | web |
| `frameloop="demand"` + `invalidate()`; mutate refs in `useFrame` | R3F docs | web |
| Trauma-based camera shake scaled by stakes | Eiserloh, GDC 2016 (via summaries) | web |
| ZzFX procedural sound | ZzFX (MIT) | web |
| Multiple **visible** win paths with progress indicators | Genre (LINE Get Rich; Business Tour achievements) | web HUD |
| Developer transparency about randomness (publish the dice distribution) | Modoo Marble's developer answering rigging claims (2013) | web, docs |
| JSON feature list with `passes` flags + progress file for long agent runs | Young (Anthropic), 2025 | repo process |
| Planner / generator / **skeptical evaluator** with Playwright | Rajasekaran (Anthropic), 2026 | repo process |
| Lock-file task claims + near-perfect verifier for parallel agents | Carlini (Anthropic), 2026 | repo process |
| OpenSkill free-for-all ratings | Weng & Lin 2011; openskill.js (MIT) | server |

### 7.2 Do not copy (IP, licences, ethics)

| Don't copy | Why |
|---|---|
| Names and terms: *Monopoly*, *GO*, *Chance*, *Community Chest*, *Free Parking*, *Boardwalk*; *Let's Get Rich*, *Get Rich*, *Modoo Marble*, *Blue Marble/부루마불*, *Business Tour*, *Rento*, *Richup*; LGR-specific labels such as *World Tour*, *Olympics*, *Tourist spot*, *Triple monopoly* (as UI text) | Trademarks and distinctive branding. Names aren't copyrightable but can be trademarks (USCO Circular 33) |
| Board layouts, square sequences, price ladders or city lists from those games | The Korean appeal court flagged place-name arrangement as potentially protectable expression; copying the layout also signals a clone |
| Card text, character designs, UI layouts, icons, colour schemes, sounds | Protectable expression (*Tetris v. Xio*, 2012; *Spry Fox v. Lolapps*, 2012) |
| Our current rules' *packaging*: 30 turns + triple/line/tourist monopoly + festival + world tour + desert island, all presented the LGR way | Legal for mechanics, weak for identity (§1.5). Rename, re-number and re-present, and add our own signature mechanic |
| `itaylayzer/Monopoly` board data (a Monopoly JSON) | Hasbro IP |
| Code from repos without a licence (Richup clone, 3dice) or with unclear terms (castle-dice code) | All rights reserved by default. Re-implement ideas only |
| Monopoly GO's dice-energy scarcity, partner-event pressure, sticker-trading friction | Ethics; PEGI 12 triggers; the genre's top complaint |
| Business Tour's paid dice re-roll and paywalled private rooms | Pay-to-win and an anti-social paywall |
| LGR's paid dice-control stat and shields | Pay-to-win; the community's main complaint |
| TrueSkill | Patented and trademarked. Use OpenSkill |
| GPL-3.0 `glicko2.ts` in the closed client | Licence incompatibility. Use MIT `glicko2` or OpenSkill |
| Quaternius assets labelled as CC0 | They are under the Quaternius licence: no resale or redistribution as assets |
| Hunyuan3D outputs for EU/UK/KR distribution | Outside the licence's territory |
| Unedited AI images as brand assets | Not copyrightable without human authorship (USCO 2025) |

---

## 8. Proposed changes to `docs/RULES.md` and `balance.ts`

These are proposals only, not edits. Each gives the evidence and how to validate it. Validate everything with 4,000 games × {2,3,4} players, fixed seeds, and per-condition and per-seat CIs.

**P-1. Make landmarks reachable** (highest impact).

- *Current:* `maxLevelOnPurchase: 2`. Level 3 on the second visit, landmark on the third.
- *Proposal A (balance only, tested):* `maxLevelOnPurchase: 3`.
  - 4p results [Own sim]: landmarks per game 0.43 → **1.12**; games with a landmark 34.8% → **70.1%**; bankruptcy 41.8% → 55.5%; turn limit 35.9% → 28.4%; median turns 77 → 71.
  - Side effects: group monopoly 9.7% → 6.1%; seat 0 27.2% vs seat 3 23.4%. Retune `seatCashBonus` (try 250k) and re-sim.
- *Proposal B (rules, untested):* implement PLAN's own idea, "landing exactly on Start grants a free upgrade of one of your cities". That raises landmark access without making the first purchase heavier.
- *Accept if:* ≥60% of 4-player games feature a landmark, ≥1 landmark per game, and seat spread ≤2 pp.

**P-2. Per-player-count balance overrides.**

- *Engine contract (proposal):* `BalanceConfig.byPlayerCount?: Partial<Record<2 | 3 | 4, Partial<BalanceConfig>>>`, merged at `createGame`.
- *Start with* `2: { groupMonopolyCount: 2 }`.
  - 2p results [Own sim]: group monopoly 3.5% → **24.7%**; turn limit 27.5% → 15.8%; bankruptcy 60.5% → 55.2%; median 22 → 18 rounds.
- *Don't* use 2 for 3 players: group monopoly rises to 37.0% there, and line monopoly disappears.
- *Also test:* 2p toll multipliers ×1.5. ROI is linear in the number of opponents (§3.2).

**P-3. Redefine or drop line monopoly.**

- *Current:* own every city *and* the resort on one side. It decides 1.5–2.0% of games, and is subsumed by group monopoly whenever `groupMonopolyCount ≤ 2`.
- *Options:*
  - **(a)** "All five cities of one side". This excludes the resort, so a rival resort no longer blocks the side.
  - **(b)** Allow taking over resorts at a higher multiplier (e.g. 3× value).
  - **(c)** Replace it with a distinct, visible objective of our own design. This is also where we can differentiate from LGR (P-11).
- *Accept if:* the condition lands at 8–15% at each player count and doesn't cannibalise group monopoly.

**P-4. Pacing without "time-out" endings.**

- *Evidence:* `turnLimit` 20 or 22 alone makes 65–73% of 4-player games end on the cap, with median margins near 50% [Own sim].
- *Proposal (untested):* toll escalation in the late game, e.g. `tollMultiplier × (1 + 0.05 × max(0, round − 15))` (new field `lateTollEscalation`), or a one-off "festival season" at round 20 that doubles every toll.
- *Goal:* move games from turn-limit endings to knockouts and push the median below about 70 turns in 4-player games.
- *Pair it with:* the client and server time budgets in §5.2 and bot fast-forward.
- *Accept if:* 4p turn-limit share is 20–35%, the median is ≤70 turns, and the round-10 leader wins ≤65% of games.

**P-5. Comeback levers** (each must move the Table B metrics, untested).

- **(a) Underdog salary.** The player with the lowest net worth gets +50% salary.
- **(b) Leader tax.** `taxRate` scales with rank; the leader pays more on the tax tile.
- **(c) Targeted gala.** A gala placed on a *rival's* city lowers that city's toll for one round (to be designed).
- **Measure:** lead changes, P(win | leader at round 10) and final margin. Reject any lever that raises the share of games decided by fortune cards alone.

**P-6. Steerable luck as charges.**

- *Engine (proposal):* `PlayerState.luckCharges` (e.g. 3 per match, +1 from a new fortune card). `roll{bias}` consumes a charge. `rollBiasStrength` around 0.5.
- *Evidence:* unlimited bias at 0.5 lengthens games (77 → 81 turns), cuts knockouts (42% → 30%), and adds no edge for the strongest bot [Own sim].
- *Why charges:* they turn steering into a timing decision, which the hard and expert bots can learn to value. They are server-verifiable and symmetric, so characters may not raise them in ranked play.

**P-7. Resorts.**

- Resort monopoly is healthy at 3 and 4 players (10–11%) but low at 2 players (6.9%).
- If P-3(b) is adopted (resort takeovers), re-check that resort monopoly stays at 8–15%.
- Otherwise keep the resorts as they are.

**P-8. Net-worth valuation: no change, document it instead.** Valuing property at liquidation value would flip only about 6% of turn-limit games (about 2% of all games) [Own sim]. Keep the cost basis, which is simpler to explain, and show the net-worth breakdown in the HUD.

**P-9. Seat compensation.** At n=10,000, seat 0 in 4-player games wins 26.2% ±0.86 against 24.5–24.8% for the others: a small first-seat edge remains. Re-tune only after P-1 and P-2, because P-1 widens it to 27.2% vs 23.4%.

**P-10. Resolve the document conflicts before Phase 2 ends.**

1. PLAN says "one level per visit after the first", but RULES allows `min(3, affordable)`. Pick one; P-1 favours RULES.
2. PLAN's start-tile "bonus and a free upgrade" vs RULES' cash-only bonus. Adopt B from P-1, or delete it from PLAN.
3. PLAN §5's "CSS 3D + Framer Motion + Immer" vs the real R3F/drei/zustand stack.
4. PLAN's "Gems earned slowly or bought" vs the earn-only gacha guardrail (§5.6).

**P-11. Differentiate the rules' surface.** Keep the engine's flexibility, but ship a default ruleset that isn't LGR's numbers:

- a turn cap that isn't 30 (P-4);
- line monopoly redefined (P-3);
- at least one new signature mechanic, e.g. luck charges (P-6) or a visible, contested objective tile.

Rename UI terms away from the genre's stock labels.

**P-12. Add to RULES.md for Phase 5.**

- A "Fairness & transparency" section: seed commitment and reveal, and a public action log.
- "Timeouts": the normal-bot action on expiry, and the AFK rule.
- "Views": which fields each client may see. `seed` and `rng` are never visible.

---

## 9. Draft `CLAUDE.md` (ready to commit after review; not created by this task)

It is kept deliberately short (under 100 lines), per Anthropic's guidance: commands, invariants, decisions and gotchas, and no architecture tour. Path-specific detail can later move to `.claude/rules/` (§6.3 H).

````markdown
# Dice Dynasty

Browser board-game tycoon: 2–4 players, bots first, online later. pnpm monorepo, TypeScript, Node ≥ 20.
Roadmap and pillars: docs/PLAN.md. Game rules (source of truth for the engine): docs/RULES.md.

## Commands
- Install: `corepack enable && pnpm install`
- Dev server: `pnpm dev` (http://localhost:5173)
- Unit tests: `pnpm test` · one file: `pnpm vitest run packages/engine/src/win.test.ts`
- Typecheck: `pnpm typecheck` · Lint: `pnpm lint` · Build: `pnpm build`
- E2E: `pnpm e2e` (first run: `pnpm --filter @dd/web exec playwright install chromium`)
- Balance sim: `pnpm sim -- --games 4000 --players 4 --seed 1 --json` (the `--` is required; ~12 s for 4,000 4-player normal-bot games)
- CI runs typecheck, lint, test, build, then e2e. Run the same set before calling work done, and paste the results.

## Ownership and shared contracts
- packages/engine: pure rules reducer. Public contract: `packages/engine/src/types.ts`.
- packages/content: data only. Every tunable number lives in `src/balance.ts`; never hard-code numbers in engine, bots or UI.
- packages/bots: `chooseAction` must return one of `getLegalActions(state)`.
- packages/sim: headless bot-vs-bot runner; all balance claims come from it.
- apps/web: R3F + drei + zustand. `src/three` = 3D scene, `src/hud` + `src/components` = DOM UI, `src/game` = store/adapters.
- Shared contracts (types.ts, balance.ts, docs/RULES.md, root configs, CI) change one at a time and only when the task says so. Mention any change to them in your summary.

## Engine invariants
- No `Math.random`, `Date`, timers, network or file I/O in packages/engine. Randomness only through `state.rng`.
- Never mutate inputs (tests deep-freeze state). Same seed + same actions ⇒ identical states and events.
- A rules change updates docs/RULES.md and the engine tests in the same change: spec diff, then a failing test, then code.
- After engine changes also run `pnpm sim -- --games 400 --players 4` and check `maxStepsHit` is 0.

## Balance changes
- One variable per experiment. Sim before and after with identical seeds, ≥ 4,000 games for each of 2, 3 and 4 players.
- Report every win reason separately (never lump "monopolies"), seat win rates with 95% CI (≈ ±1.3 pp at n = 4,000), median rounds and turns.
- Targets come from docs/PLAN.md (Phase 2). Update the tuning comment at the top of balance.ts with the new numbers.

## Web client
- The client never decides outcomes. Dice faces, tolls and winners come from engine events; animate to the event.
- No React state updates inside `useFrame`: mutate refs and use `delta`.
- Reuse geometries and materials; instance repeated props. Check draw calls with r3f-perf before adding effects.
- Respect `prefers-reduced-motion`. Don't encode ownership by colour alone.
- Library APIs changed a lot (R3F 9, drei 10, three r187). Check the docs before using an API you haven't seen in this repo. `framer-motion-3d` is deprecated; don't add it.

## Online play (Phase 5)
- Server-authoritative: validate every intent against `getLegalActions`.
- Never send `seed`, `rng` or any hidden state to clients.

## IP, assets and money
- Original names, board layouts, card text and characters only. Nothing named, worded or laid out after Monopoly, LINE Let's Get Rich, Modoo Marble, Business Tour, Rento or Richup.
- External assets: CC0 or explicitly permissive only. Record source, author, licence and URL in docs/CREDITS.md. Quaternius is not CC0.
- No paid random rewards. Random rewards use earn-only currency. Ask before touching anything payment-related.
- Image-generation prompts never say "in the style of" a living artist, brand or game.

## Working next to other agents
- Several agents edit this repo in parallel. Only edit the folders your task names, and don't revert or reformat changes you didn't make.
- If a shared contract must change, stop and say so first.
- Commit only when asked. Never commit `.env*`, credentials or generated reports.

## Gotchas
- Seat i starts with `startingCash + i × seatCashBonus` (first-mover compensation). Tests assuming equal cash will fail.
- Vitest only collects `packages/*/src/**/*.test.ts` and `apps/web/src/**/*.test.{ts,tsx}`.
- `@playwright/test` is pinned in apps/web; install the matching browsers.
````

---

## 10. Sources

All URLs were accessed on **2026-12-13**. Where a page couldn't be read, it says so. "via search summary" means the claim came from a search-result digest rather than a full read of the page.

### 10.1 Genre, players, market
- LGR fan knowledge base (rurucchikoi): https://rurucchikoi.wordpress.com/ · https://rurucchikoi.wordpress.com/about/ · https://rurucchikoi.wordpress.com/2019/10/16/a-personal-rant-about-the-new-competitive-meta/ · https://rurucchikoi.wordpress.com/2019/09/28/lets-find-out-netmarbles-response-to-the-current-metagame/ (accessed 2026-12-13)
- LINE Let's Get Rich, Thai App Store page and reviews: https://apps.apple.com/th/app/line-lets-get-rich/id870365423 (accessed 2026-12-13)
- AppBank, LINE Get Rich review (2015-01-06): https://www.appbank.net/2015/01/06/iphone-application/952680.php (accessed 2026-12-13)
- Let's Get Rich review and tips (2015-02): https://itweethowto.blogspot.com/2015/02/lets-get-rich-review-tips.html (accessed 2026-12-13)
- MoneyToday on Modoo Marble randomness (2013-08-03): https://www.mt.co.kr/tech/2013/08/03/2013080215080801082 (accessed 2026-12-13)
- Inven Global, Meta World strategy (2023-04-26): https://www.invenglobal.com/articles/18344/meta-world-new-strategy-starting-from-expert-intermediate-tricks-for-the-board-game (accessed 2026-12-13)
- Inven Global, Meta World rule guide (2023-05-31): https://www.invenglobal.com/articles/18393/meta-world-landmarks-everywhere-twice-did-you-know-board-game-rule-guide (accessed 2026-12-13)
- Asia Economy, Modoo Marble at 200M players (2023-03-21): https://www.asiae.co.kr/en/article/2023032109454883790 (accessed 2026-12-13)
- Monopoly GO, US App Store reviews: https://apps.apple.com/us/app/monopoly-go/id1621328561?see-all=reviews (accessed 2026-12-13)
- Pocketgamer.biz, Monopoly GO at $6B: https://www.pocketgamer.biz/scopelys-monopoly-go-fastest-mobile-game-to-hit-6-billion (accessed 2026-12-13)
- Pocketgamer.biz, Monopoly GO passes $8B (2026-11-23): https://www.pocketgamer.biz/monopoly-go-surpasses-8-billion-in-lifetime-player-spending/ (accessed 2026-12-13)
- Business Tour on Steam: https://store.steampowered.com/app/397900/ · SteamDB https://steamdb.info/app/397900/charts (accessed 2026-12-13)
- Rento Fortune on Steam: https://store.steampowered.com/app/663390 · SteamDB https://steamdb.info/app/663390/graphs (accessed 2026-12-13)
- Richup.io: https://richup.io/ · https://richup.itch.io/richupio (accessed 2026-12-13)
- Slate, Luke Winkie on Monopoly rules (2026-07-26): https://slate.com/life/2026/07/monopoly-go-rules-board-games.html (accessed 2026-12-13)
- TV Tropes, Monopoly (YMMV): https://www.tvtropes.org/pmwiki/pmwiki.php/YMMV/Monopoly (accessed 2026-12-13)
- Google Play listing for LGR: [Unverified]; the page didn't render. Reddit: not accessible from this environment.

### 10.2 IP and copyright
- US Copyright Office, Circular 33, "Works Not Protected by Copyright": https://www.copyright.gov/circs/circ33.pdf (accessed 2026-12-13)
- MTN, Supreme Court ends the Blue Marble vs Modoo Marble case (2018-09-19): https://news.mtn.co.kr/news-detail/2018091913574246160 (accessed 2026-12-13, via search summary)
- eToday, appeal ruling: https://www.etoday.co.kr/news/view/1618440 (accessed 2026-12-13, via search summary)
- Gamemeca, game copyright case law: https://www.gamemeca.com/view.php?gid=1697159 (accessed 2026-12-13, via search summary)
- Tetris Holding v. Xio Interactive (D.N.J. 2012): https://en.wikipedia.org/wiki/Tetris_Holding,_LLC_v._Xio_Interactive,_Inc. (accessed 2026-12-13)
- Spry Fox v. Lolapps: https://en.wikipedia.org/wiki/Spry_Fox,_LLC_v._Lolapps,_Inc. (accessed 2026-12-13)
- USCO, Copyright and AI Part 2 (2025-01-29): https://copyright.gov/newsnet/2025/1060.html (accessed 2026-12-13)
- Thaler v. Perlmutter, No. 23-5233 (D.C. Cir. 2025-03-18): https://law.justia.com/cases/federal/appellate-courts/cadc/23-5233/23-5233-2025-03-18.html (accessed 2026-12-13); cert. denied 2026-03-02 (via search summary)
- Steam AI disclosure update: https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/ · https://www.videogameschronicle.com/news/valve-has-significantly-rewritten-steams-rules-for-how-developers-much-disclose-ai-use (accessed 2026-12-13)

### 10.3 Open source
- https://github.com/boardgameio/boardgame.io · docs: https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/random.md · https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/secret-state.md · https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/tutorial.md (accessed 2026-12-13)
- https://github.com/colyseus/colyseus (accessed 2026-12-13)
- https://github.com/heroiclabs/nakama (accessed 2026-12-13)
- https://github.com/google-deepmind/open_spiel (accessed 2026-12-13)
- https://github.com/philihp/openskill.js (accessed 2026-12-13)
- https://github.com/pmndrs/racing-game (accessed 2026-12-13)
- https://github.com/coldi/r3f-game-demo (accessed 2026-12-13)
- https://github.com/3d-dice/dice-box-threejs (accessed 2026-12-13)
- https://forum.castle-engine.io/t/dice-throwing-demo-recording-physics-simulation/1861 · https://github.com/castle-engine/castle-dice-throwing (accessed 2026-12-13)
- https://github.com/brainfkt/3dice (accessed 2026-12-13)
- https://github.com/Aymenjdily/Monopoly-a-richup-clone (accessed 2026-12-13)
- https://github.com/Rahul-07-code/MyMonopoly (accessed 2026-12-13)
- https://github.com/itaylayzer/Monopoly (accessed 2026-12-13)
- Codrops, physics dice tutorial: https://tympanus.net/codrops/?p=69521 (accessed 2026-12-13)
- npm registry metadata for every package version cited in §4.1 and §5: `https://registry.npmjs.org/<package>` (accessed 2026-12-13)

### 10.4 AI and balance
- Stewart, "Monopoly Revisited", *Scientific American*, Oct 1996: https://abel.math.harvard.edu/archive/21b_fall_05/Articles/monopolyrevisited.pdf (accessed 2026-12-13)
- Stewart, "How fair is Monopoly?", Apr 1996: https://legacy-www.math.harvard.edu/archive/21b_fall_05/Articles/howfairismonopoly.pdf (accessed 2026-12-13)
- SumProduct VBA simulation: https://www.sumproduct.com/blog/article/excel-at-monopoly-5-vba-simulation-and-review (accessed 2026-12-13)
- Datascope, first-mover advantage: https://www.datascopeanalytics.com/blog/first-mover-advantage/ (accessed 2026-12-13)
- Jaffe et al., "Evaluating Competitive Game Balance with Restricted Play", AIIDE 2012: https://ojs.aaai.org/index.php/AIIDE/article/view/12513 (accessed 2026-12-13)
- de Mesentier Silva et al., The Sims Mobile, AIIDE 2018: https://arxiv.org/abs/1811.06962 (accessed 2026-12-13)
- de Mesentier Silva et al., Ticket to Ride, FDG 2017: https://doi.org/10.1145/3102071.3102105 (accessed 2026-12-13, metadata only)
- Browne, *Automatic generation and evaluation of recombination games* (PhD thesis, 2008): https://gpbib.pmacs.upenn.edu/gp-html/CameronBrowne_thesis.html (accessed 2026-12-13)
- Cowling, Powley & Whitehouse, IS-MCTS (2012): https://eprints.whiterose.ac.uk/75048/1/CowlingPowleyWhitehouse2012.pdf (accessed 2026-12-13)
- Szita, Chaslot & Spronck, MCTS in Settlers of Catan (ACG 2009): https://link.springer.com/doi/10.1007/978-3-642-12993-3_3 (accessed 2026-12-13)
- Chaslot et al., MCTS framework (AIIDE 2008): https://cdn.aaai.org/AIIDE/2008/AIIDE08-036.pdf (accessed 2026-12-13)
- Bonjour et al., hybrid deep RL for Monopoly: https://arxiv.org/pdf/2103.00683 (accessed 2026-12-13)
- Ash & Bishop, "Monopoly as a Markov Process", *Mathematics Magazine* 45(1), 1972: not accessed (cited by Stewart)

### 10.5 Chibi 3D, performance, juice, assets
- drei v10.7.9 docs: https://github.com/pmndrs/drei/blob/v10.7.9/docs/abstractions/outlines.mdx · https://github.com/pmndrs/drei/blob/v10.7.9/docs/shapes/rounded-box.mdx · https://github.com/pmndrs/drei/blob/v10.7.9/docs/staging/contact-shadows.mdx · https://github.com/pmndrs/drei/blob/v10.7.9/docs/performances/performance-monitor.mdx · https://github.com/pmndrs/drei/blob/v10.7.9/docs/staging/lightformer.mdx (accessed 2026-12-13)
- R3F v9.8.2 docs: https://github.com/pmndrs/react-three-fiber/blob/v9.8.2/docs/advanced/scaling-performance.mdx · https://github.com/pmndrs/react-three-fiber/blob/v9.8.2/docs/advanced/pitfalls.mdx (accessed 2026-12-13)
- three.js MeshToonMaterial: https://threejs.org/docs/pages/MeshToonMaterial.html (accessed 2026-12-13)
- react-three-rapier: https://github.com/pmndrs/react-three-rapier · Rapier determinism: https://rapier.rs/docs/user_guides/javascript/determinism (accessed 2026-12-13)
- Game feel (Jonasson & Purho; Nijman): https://en.wikipedia.org/wiki/Game_feel (accessed 2026-12-13)
- Eiserloh, GDC 2016, "Juicing Your Cameras With Math": https://gdcvault.com/play/1023146/Math-for-Game-Programmers-Juicing (accessed 2026-12-13) · secondary summaries: https://wikidocs.net/461506 · https://blogs.jccc.edu/dpatter/2016/03 (accessed 2026-12-13)
- ZzFX: https://github.com/KilledByAPixel/ZzFX (accessed 2026-12-13)
- Kenney licence: https://kenney.nl/support (accessed 2026-12-13)
- Quaternius licence: https://quaternius.com/license.html (accessed 2026-12-13)
- KayKit: https://kaylousberg.itch.io/city-builder-bits · https://kaylousberg.itch.io/ (accessed 2026-12-13)
- Poly Haven licence: https://polyhaven.com/license (accessed 2026-12-13)
- Poly Pizza licensing (third-party guide; poly.pizza itself returned 403): https://app.cinevva.com/guides/free-3d-model-sites (accessed 2026-12-13)
- Hunyuan3D-2 licence: https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE (accessed 2026-12-13)

### 10.6 Multiplayer and ratings
- Colyseus docs: https://github.com/colyseus/docs/blob/master/pages/room/reconnection.mdx · https://github.com/colyseus/docs/blob/master/pages/room.mdx · https://github.com/colyseus/docs/blob/master/pages/room/timing-events.mdx · https://github.com/colyseus/docs/blob/master/pages/migrating/0.16.mdx · https://github.com/colyseus/docs/blob/master/pages/scalability.mdx (accessed 2026-12-13)
- Cloudflare Durable Objects WebSockets: https://developers.cloudflare.com/durable-objects/best-practices/websockets/ (accessed 2026-12-13)
- Cloudflare acquires PartyKit (2024-04-05): https://blog.cloudflare.com/cloudflare-acquires-partykit/ (accessed 2026-12-13)
- Supabase Realtime: https://supabase.com/docs/guides/realtime (accessed 2026-12-13)
- Nakama authoritative multiplayer: https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/ (accessed 2026-12-13)
- Glickman, Glicko-2: http://www.glicko.net/glicko/glicko2.pdf (accessed 2026-12-13)
- TrueSkill: https://en.wikipedia.org/wiki/TrueSkill · https://www.microsoft.com/en-us/research/project/trueskill/ (accessed 2026-12-13)

### 10.7 Monetisation law and platform policy
- Liaise Advocaten, the DFA and video games (2026-11-20): https://www.liaiseadvocaten.nl/en/digital-fairness-act-video-games/ (accessed 2026-12-13)
- Digital Fairness Act: https://en.wikipedia.org/wiki/Digital_Fairness_Act · https://www.nintendolife.com/news/2026/11/eu-digital-fairness-act-could-have-a-huge-impact-on-loot-boxes-and-virtual-currency · https://igamingbusiness.com/legal-compliance/eu-digital-fairness-act-tighten-rules-loot-boxes-gambling-influencer-marketing/ (accessed 2026-12-13)
- European Commission, CPC coordinated actions: https://commission.europa.eu/topics/consumers/consumer-rights-and-complaints/enforcement-consumer-protection/coordinated-actions/social-media-online-games-and-search-engines_en (accessed 2026-12-13)
- PEGI 2026 criteria: https://www.reedsmith.com/articles/pegi-launches-interactive-risk-categories-overhauls-age-ratings-for-loot-boxes-in-game-spending-and-communication-features/ · https://www.pocketgamer.biz/pegi-expands-age-ratings-to-cover-loot-boxes-and-in-game-spending/ · https://www.osborneclarke.com/insights/games-loot-boxes-get-16-plus-age-rating-europe-under-pegi-overhaul (accessed 2026-12-13)
- Belgium: https://www.pcgamer.com/au/belgiums-gambling-commission-rules-against-loot-boxes-in-overwatch-fifa-18-and-csgo/ · Xiao, "Breaking Ban": https://www.gamedeveloper.com/business/researcher-claims-belgium-s-loot-box-ban-is-ineffective- (accessed 2026-12-13)
- Netherlands, Raad van State (2022-03-09): https://www.raadvanstate.nl/actueel/nieuws/@130206/dwangsom-onterecht-opgelegd-loot-boxes/ (accessed 2026-12-13, via search summary)
- Brazil, Law 15.211/2025: https://www.pcgamer.com/gaming-industry/brazils-president-has-signed-a-ban-on-selling-loot-boxes-to-minors-as-part-of-a-larger-online-child-safety-law · https://www.pocketgamer.biz/brazil-bans-loot-boxes-for-under-18s-in-online-child-safety-measure · https://www.bakermckenzie.com/en/insight/publications/alerts/2025/09/brazil-digital-eca-sets-new-protections (accessed 2026-12-13, via search summary)
- South Korea: https://www.asiae.co.kr/en/article/2025012111373991578 · https://www.asiae.co.kr/en/article/2025042109525092860 · https://www.legal500.com/developments/thought-leadership/punitive-damages-and-other-special-legal-provisions-for-litigation-concerning-probability-based-game-items/ · https://labs.invenglobal.com/articles/20244/loot-box-crackdown-south-korea-eyes-revenue-penalties-for-probability-disclosure-breaches · https://www.inverse.com/gaming/nexon-maplestory-gacha-record-fine · https://automaton-media.com/en/news/rare-pull-probability-was-zero-until-the-51th-draw-korean-developer-fined-by-antitrust-watchdog-over-deceptive-gacha-practices/ (accessed 2026-12-13, via search summary)
- China: https://www.engadget.com/2016/12/12/china-forces-game-producers-to-reveal-loot-box-odds/ · Xiao et al., "Gaming the system" (*Behavioural Public Policy*, 2024): https://durham-repository.worktribe.com/output/1238986/gaming-the-system-suboptimal-compliance-with-loot-box-probability-disclosure-regulations-in-china (accessed 2026-12-13, via search summary)
- FTC, Genshin Impact settlement (Jan 2025): https://ftc.gov/business-guidance/blog/2025/01/level-tips-businesses-ftcs-settlement-genshin-impact-developer-hoyoverse (accessed 2026-12-13, via search summary)
- Apple App Review Guidelines 3.1.1: https://developer.apple.com/app-store/review/guidelines/ (accessed 2026-12-13)
- Google Play Payments policy: https://support.google.com/googleplay/android-developer/answer/9858738 (accessed 2026-12-13)

### 10.8 AI-assisted development
- Claude Code, "Best practices": https://code.claude.com/docs/en/best-practices (accessed 2026-12-13)
- Claude Code, "How Claude remembers your project": https://code.claude.com/docs/en/memory (accessed 2026-12-13)
- Anthropic Engineering index: https://www.anthropic.com/engineering (accessed 2026-12-13)
- Carlini, "Building a C compiler with a team of parallel Claudes" (2026-02-05): https://www.anthropic.com/engineering/building-c-compiler (accessed 2026-12-13)
- Rajasekaran, "Harness design for long-running application development" (2026-03-24): https://www.anthropic.com/engineering/harness-design-long-running-apps (accessed 2026-12-13)
- Young, "Effective harnesses for long-running agents" (2025-11-26): https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents (accessed 2026-12-13)
- "How we built our multi-agent research system" (2025-06-13): https://www.anthropic.com/engineering/multi-agent-research-system (accessed 2026-12-13)
- Willison, "Embracing the parallel coding agent lifestyle" (2025-10-05): https://simonwillison.net/2025/Oct/5/parallel-coding-agents/ (accessed 2026-12-13)
- GitHub Spec Kit: https://github.com/github/spec-kit (accessed 2026-12-13)
- obra/superpowers: https://github.com/obra/superpowers (accessed 2026-12-13)
- Google, "How to prompt Gemini 2.5 Flash Image Generation for the best results" (2025-08-28): https://developers.googleblog.com/en/how-to-prompt-gemini-2-5-flash-image-generation-for-the-best-results/ (accessed 2026-12-13)

---

## Appendix A: how to reproduce the numbers

```bash
# Tables A and D, CLI part (repo's own simulator; about 3 minutes in total)
pnpm sim -- --games 10000 --players 4 --seed 1 --json
pnpm sim -- --games 10000 --players 3 --seed 1 --json
pnpm sim -- --games 10000 --players 2 --seed 1 --json
pnpm sim -- --games 10000 --players 4 --levels hard,normal,normal,normal --seed 1 --json
pnpm sim -- --games 10000 --players 4 --levels easy,normal,normal,normal --seed 1 --json
pnpm sim -- --games 10000 --players 2 --levels hard,easy --seed 1 --json
pnpm sim -- --games 10000 --players 2 --levels hard,normal --seed 1 --json
# Tables A (instrumented columns), B, C and D (bias rows): the Appendix B script, run from the repo root
./node_modules/.bin/tsx path/to/exp.ts base 4000   # also: tl | gm2 | mech | bias
```

**Movement-only model (§3.1).** A Python Monte Carlo of RULES.md movement: 1M player-turns per policy, seed 42. It wasn't committed. Rebuild it from the description in §3.1, or better, implement the exact Markov chain proposed there in `packages/bots/src/analysis.ts`.

## Appendix B: instrumented experiment script (my own code; it only reads the repo)

It reuses the engine, bots and content exactly as `packages/sim` does, and adds the metrics proposed for `packages/sim` in §3.5. The imports use this checkout's absolute paths; adjust them if you move the file.

```ts
import { createGame, applyAction, getLegalActions, netWorth } from "/home/user/tycoon-monopoly/packages/engine/src/index.ts";
import type { BalanceConfig, BotLevel, GameState, PlayerSetup } from "/home/user/tycoon-monopoly/packages/engine/src/index.ts";
import { chooseAction, makeRng } from "/home/user/tycoon-monopoly/packages/bots/src/index.ts";
import { defaultBalance, fortuneDeck, sunnyMetro } from "/home/user/tycoon-monopoly/packages/content/src/index.ts";

const liq = (s: GameState, id: string) => {                       // liquidation-value net worth
  let t = s.players.find((p) => p.id === id)!.cash;
  for (const pr of Object.values(s.properties)) if (pr.owner === id) t += s.balance.sellBackRatio * pr.value;
  return t;
};
const leader = (s: GameState) => {
  let best = -1, bv = -Infinity;
  s.players.forEach((p, i) => { if (!p.bankrupt) { const v = netWorth(s, p.id); if (v > bv) { bv = v; best = i; } } });
  return best;
};

function play(seed: number, levels: BotLevel[], balance: BalanceConfig) {
  const players: PlayerSetup[] = levels.map((l, i) => ({ id: `p${i}`, name: `b${i}`, color: "#fff", isBot: true, botLevel: l }));
  let s = createGame({ seed, map: sunnyMetro, balance, fortuneDeck, players });
  const rng = makeRng((seed * 2654435761) ^ 0x5bd1e995);            // same bot RNG stream as packages/sim
  let steps = 0, turns = 0, landmarks = 0, takeovers = 0, leadChanges = 0, prev = -1;
  const leaderAt: Record<number, number> = {};
  while (!s.winner && steps < 20000) {
    const legal = getLegalActions(s);
    const a = chooseAction(s, legal, { level: levels[s.current] ?? "normal", rng });
    const round = s.round;
    const res = applyAction(s, a);
    if (!res.ok) throw new Error(res.error);
    for (const e of res.events) {
      if (e.type === "turnStarted") turns++;
      if (e.type === "built" && e.level === 4) landmarks++;
      if (e.type === "takenOver") takeovers++;
    }
    s = res.state; steps++;
    if (s.round !== round) {                                        // end of a round: record the leader
      const l = leader(s);
      if (prev !== -1 && l !== prev) leadChanges++;
      prev = l; leaderAt[round] = l;
    }
  }
  const winnerSeat = s.winner ? s.players.findIndex((p) => p.id === s.winner!.playerId) : -1;
  let marginPct: number | null = null, altWinnerDiffers: boolean | null = null;
  if (s.winner?.reason === "turnLimit") {
    const nw = s.players.map((p, i) => ({ i, p })).filter((x) => !x.p.bankrupt)
      .map((x) => ({ i: x.i, v: netWorth(s, x.p.id), alt: liq(s, x.p.id) })).sort((a, b) => b.v - a.v);
    marginPct = nw.length > 1 ? ((nw[0]!.v - nw[1]!.v) / nw[0]!.v) * 100 : null;
    altWinnerDiffers = [...nw].sort((a, b) => b.alt - a.alt || a.i - b.i)[0]!.i !== winnerSeat;
  }
  return { reason: s.winner?.reason ?? "maxSteps", winnerSeat, rounds: s.round, turns, landmarks, takeovers,
           leadChanges, leaderAt, marginPct, altWinnerDiffers };
}
// Driver: for g in 0..N-1, play(1 + g, rotate(levels, g) when mixed, { ...defaultBalance, ...override }) and aggregate
// medians/p90 of rounds and turns, win-reason shares, per-seat and per-level win %, landmarks/takeovers per game,
// P(winner == leaderAt[k]) for k = 5, 10, 15, 20, and margin and valuation stats for turn-limit games.
```
