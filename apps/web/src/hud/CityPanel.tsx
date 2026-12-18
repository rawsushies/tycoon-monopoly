import { useEffect, useMemo, useRef, useState } from "react";
import type { GameState } from "@dd/engine";
import { MoodIcon, PopIcon, ZoneIcon } from "../components/ZoneIcon";
import { cityStatsOf, metropolisTarget, ZONE_INFO, ZONES } from "../game/city";
import { formatDelta, formatMoney } from "../game/format";
import { onBeatShown } from "../game/fx";
import { useGameStore } from "../game/store";
import { PHONE_QUERY, useMediaQuery } from "./lib/useMediaQuery";

function demandText(population: number, jobs: number): string {
  if (population === 0 && jobs === 0) return "Zone a parcel to start your city";
  if (jobs === 0) return "Residents want shops and jobs";
  const ratio = population / jobs;
  if (ratio < 0.8) return "Shops need more residents";
  if (ratio > 1.25) return "Residents want more jobs";
  return "Jobs and homes in balance";
}

/** Screen readers hear the city-income summary at most this often (every turn would be noisy). */
export const INCOME_ANNOUNCE_GAP_MS = 12_000;

/** Short spoken summary of a city-income settlement. Pure: exported for tests. */
export function incomeAnnouncement(e: {
  net: number;
  population: number;
  happiness: number;
  grant?: number;
  levy?: number;
}): string {
  const grant = (e.grant ?? 0) > 0 ? `, council grant ${formatMoney(e.grant ?? 0)}` : "";
  const levy = (e.levy ?? 0) > 0 ? `, leader levy ${formatMoney(e.levy ?? 0)}` : "";
  return `Your city earned ${formatDelta(e.net)} this turn. Population ${e.population}, happiness ${Math.round(e.happiness)}${grant}${levy}.`;
}

/** Polite, throttled live region for the human's own city income. */
function IncomeAnnouncer({ playerId }: { playerId: string }) {
  const [text, setText] = useState("");
  const last = useRef(-Infinity);
  useEffect(
    () =>
      onBeatShown((e) => {
        if (e.type !== "cityIncome" || e.playerId !== playerId) return;
        const now = performance.now();
        if (now - last.current < INCOME_ANNOUNCE_GAP_MS) return;
        last.current = now;
        setText(incomeAnnouncement(e));
      }),
    [playerId],
  );
  return (
    <p className="sr-only" role="status" aria-live="polite" data-testid="city-income-live">
      {text}
    </p>
  );
}

/** The human's city at a glance: metropolis progress, mood, demand, zones and districts. */
export function CityPanel() {
  const game = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  const phone = useMediaQuery(PHONE_QUERY);
  // Short screens (1280×720, 1366×768) start folded so the left column never runs off the bottom.
  const short = useMediaQuery("(max-height: 800px)");
  const [open, setOpen] = useState<boolean | null>(null);
  const me = game?.players.find((p) => !p.isBot);
  const stats = useMemo(() => {
    if (!game || !view || !me) return null;
    const shown: GameState = { ...game, properties: view.properties };
    return cityStatsOf(shown, me.id);
  }, [game, view, me]);
  if (!game || !me || !stats || me.bankrupt) return null;
  const target = metropolisTarget(game);
  const base = game.balance.city?.baseHappiness ?? 50;
  const expanded = open ?? !(phone || short);
  const pct = target ? Math.min(100, Math.round((stats.population / target) * 100)) : 0;
  const districts = stats.districts.map((id) => game.map.groups.find((g) => g.id === id)).filter((g) => !!g);

  return (
    <section className={`city-panel${expanded ? " is-open" : ""}`} aria-label="Your city" data-testid="city-panel">
      <IncomeAnnouncer playerId={me.id} />
      <button type="button" className="city-panel__head" onClick={() => setOpen(!expanded)} aria-expanded={expanded} data-testid="city-panel-toggle">
        <span className="city-panel__title">Your city</span>
        <span className="city-panel__pop">
          <PopIcon size={13} /> {stats.population}
          {target ? <span className="city-panel__target">/{target}</span> : null}
        </span>
        <span className={`city-panel__net ${stats.net >= 0 ? "is-up" : "is-down"}`}>{formatDelta(stats.net)}/turn</span>
        <span className="city-panel__chev" aria-hidden="true">
          {expanded ? "▴" : "▾"}
        </span>
      </button>
      {target && (
        <div
          className="city-panel__bar"
          role="progressbar"
          aria-label="Metropolis progress"
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={stats.population}
          title={`Metropolis: ${stats.population} of ${target} residents`}
        >
          <i style={{ width: `${pct}%` }} />
          <span>Metropolis {pct}%</span>
        </div>
      )}
      {expanded && (
        <div className="city-panel__body">
          <dl className="city-stats">
            <div>
              <dt>Happiness</dt>
              <dd className={stats.happiness >= base ? "is-up" : "is-down"}>
                <MoodIcon size={13} happy={stats.happiness >= base} /> {Math.round(stats.happiness)}
              </dd>
            </div>
            <div>
              <dt>Jobs</dt>
              <dd>{stats.jobs}</dd>
            </div>
            <div>
              <dt>Pollution</dt>
              <dd className={stats.pollution > 0 ? "is-down" : undefined}>{stats.pollution}</dd>
            </div>
            <div>
              <dt>Income</dt>
              <dd title={`Earned ${formatMoney(stats.gross)}, upkeep ${formatMoney(stats.upkeep)}`}>
                {formatMoney(stats.gross)}
                <small>−{formatMoney(stats.upkeep)} upkeep</small>
              </dd>
            </div>
          </dl>
          <p className="city-panel__demand">
            Demand ×{stats.demand.toFixed(2)} · {demandText(stats.population, stats.jobs)}
          </p>
          <ul className="city-zones" aria-label="Zoned parcels">
            {ZONES.map((z) => (
              <li key={z} className={`zone-chip zone-chip--${z}`} title={ZONE_INFO[z].hint}>
                <ZoneIcon zone={z} size={14} /> {stats.zones[z]} <span className="sr-only">{ZONE_INFO[z].label}</span>
              </li>
            ))}
          </ul>
          <p className="city-panel__districts">
            Districts {districts.length}
            {districts.map((g) => (
              <span key={g.id} className="district-chip" style={{ ["--dc" as string]: g.color }}>
                {g.name}
              </span>
            ))}
          </p>
        </div>
      )}
    </section>
  );
}
