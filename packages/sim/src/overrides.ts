/** `--set key=value` balance overrides for experiments (values are JSON; bare words are strings). */
import type { BalanceConfig } from "@dd/engine";

function parseValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Apply `key=value` overrides to a balance (never mutates it). `key` is a BalanceConfig field, or
 * `<2|3|4>.<field>` to set a per-player-count override inside `byPlayerCount`.
 * Examples: `maxLevelOnPurchase=3`, `lateTollEscalation={"startRound":18,"perRound":0.1}`,
 * `2.groupMonopolyCount=2`, `city.civicDistrictBonus=0.5`, `city.zones.civic.happiness=8`.
 */
export function applyOverrides(balance: BalanceConfig, sets: readonly string[]): BalanceConfig {
  const out: BalanceConfig = { ...balance, byPlayerCount: { ...balance.byPlayerCount } };
  for (const set of sets) {
    const eq = set.indexOf("=");
    if (eq <= 0) throw new Error(`--set expects key=value (got "${set}")`);
    const key = set.slice(0, eq).trim();
    const value = parseValue(set.slice(eq + 1).trim());
    const m = /^([234])\.(\w+)$/.exec(key);
    if (m) {
      const n = Number(m[1]) as 2 | 3 | 4;
      out.byPlayerCount![n] = { ...out.byPlayerCount![n], [m[2]!]: value };
    } else if (/^city(\.\w+)+$/.test(key) && out.city) {
      // Nested city fields, e.g. `city.civicDistrictBonus=0.5`, `city.zones.civic.happiness=8`.
      // Also applied to per-player-count city overrides, which would otherwise shadow it.
      const path = key.split(".").slice(1);
      const setIn = (city: NonNullable<BalanceConfig["city"]>) => {
        const root = structuredClone(city) as unknown as Record<string, unknown>;
        let node = root;
        for (const k of path.slice(0, -1)) {
          if (typeof node[k] !== "object" || node[k] === null) throw new Error(`--set: bad key "${key}"`);
          node = node[k] as Record<string, unknown>;
        }
        node[path.at(-1)!] = value;
        return root as unknown as NonNullable<BalanceConfig["city"]>;
      };
      out.city = setIn(out.city);
      for (const n of [2, 3, 4] as const) {
        const o = out.byPlayerCount![n];
        if (o?.city) out.byPlayerCount![n] = { ...o, city: setIn(o.city) };
      }
    } else if (/^\w+$/.test(key)) {
      (out as unknown as Record<string, unknown>)[key] = value;
    } else {
      throw new Error(`--set: bad key "${key}"`);
    }
  }
  return out;
}
