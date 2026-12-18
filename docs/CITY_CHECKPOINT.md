# City Tycoon mission checkpoint
Deadline: 2026-12-19 04:00 WIB (2026-12-18 21:00 UTC). Branch: claude/dazzling-albattani-n51cg6. Mission text: user message 2026-12-18 (City Tycoon). Keep the game 3D-dominant.
Spec: docs/RULES.md "City Tycoon rules". Contract: types.ts (Zone, CityConfig, CityStats).

Status 08:25 WIB: agents A (engine, opus), B (bots/sim, sonnet), C (web, opus) launched in background. Scheduled task wakes every 2h (trig_01BvszKGEt3siAdyUNQHTiow; delete at end).

## Queue (top = next)
- [ ] A engine: city economy + zoning + metropolis win + cityStatsOf export + tests; defaultBalance.city
- [~] B bots/sim: code+tests done (bots/src/city.ts). TODO after A: real sims 2/3/4p, tune defaultBalance.city (bot hint: metropolis ~1% at 400 pop; industrial ~never chosen)
- [ ] C web: zone picker, zone buildings 3D, city HUD, income FX
- [ ] D integrate, full CI set, e2e, push, PR, deploy Pages, artifact
- [ ] E polish loop: balance, bots, visuals, city events (fortune), tutorial tips
