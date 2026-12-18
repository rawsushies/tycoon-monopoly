import { useMemo, useState, type KeyboardEvent } from "react";
import type { Action, GameState, Phase, PlayerId, TileIndex, Zone } from "@dd/engine";
import { ZoneIcon } from "../../components/ZoneIcon";
import { adjacentParcels, cityStatsOf, parcelIncome, ZONE_INFO, ZONES, zoneForecasts } from "../../game/city";
import { buildCost, rezoneCost, tollFor } from "../../game/engineAdapter";
import { formatDelta, formatMoney } from "../../game/format";
import { levelName } from "../../game/labels";
import { findLegal } from "../../game/selectors";
import type { PanelProps } from "../ActionPanel";

type BuildPhase = Extract<Phase, { type: "awaitBuild" }>;

/** A friendly default zone for an unzoned parcel; the player can always pick another. */
export function suggestZone(game: GameState, me: PlayerId, tile: TileIndex): Zone {
  const near = adjacentParcels(game, tile).map((i) => game.properties[i]);
  if (near.some((p) => p?.owner === me && p.zone === "industrial")) return "industrial";
  const stats = cityStatsOf(game, me);
  const city = game.balance.city;
  if (stats && city) {
    if (stats.population > 0 && stats.happiness < city.baseHappiness * 0.8 && stats.zones.civic === 0) return "civic";
    if (stats.population > stats.jobs * 1.3) return "commercial";
  }
  return "residential";
}

/** The parcel as it would be after `build` to `level` (in `zone`), for engine-side previews. */
function preview(game: GameState, me: PlayerId, tile: TileIndex, level: number, cost: number, zone: Zone | undefined): GameState {
  const prop = game.properties[tile];
  const next = { owner: me, level, value: (prop?.value ?? 0) + cost, ...(zone ? { zone } : {}) };
  return { ...game, properties: { ...game.properties, [tile]: next } };
}

export function BuildPanel({ game, me, legal, act, phase }: PanelProps & { phase: BuildPhase }) {
  const tile = game.map.tiles[phase.tile];
  const prop = game.properties[phase.tile];
  const fromLevel = prop ? prop.level : -1;
  const needsZone = !!phase.needsZone;
  const suggested = useMemo(() => (needsZone ? suggestZone(game, me.id, phase.tile) : null), [needsZone, game, me.id, phase.tile]);
  const [picked, setPicked] = useState<Zone | null>(null);
  // Preview only: engine-applied copies of each zone's cheapest legal build.
  const forecasts = useMemo(() => (needsZone ? zoneForecasts(game, me.id, legal) : {}), [needsZone, game, me.id, legal]);
  const zone: Zone | undefined = needsZone ? (picked ?? suggested ?? undefined) : prop?.zone;
  const skip = findLegal(legal, "skip");
  const rezones = legal.filter((a): a is Extract<Action, { type: "rezone" }> => a.type === "rezone");
  const rezoneFee = rezones.length > 0 ? rezoneCost(game, phase.tile) : null;
  // A rezone-only visit opens the zone list straight away: it is the only choice on offer.
  const [rezoneOpen, setRezoneOpen] = useState(phase.minLevel > phase.maxLevel);

  const zoneAvailable = (z: Zone) => legal.some((a) => a.type === "build" && a.zone === z);
  /** Radio-group keys: arrows (wrapping) and Home/End move and select among available zones. */
  const onZoneKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const avail = ZONES.filter(zoneAvailable);
    if (avail.length === 0) return;
    const at = zone ? avail.indexOf(zone) : -1;
    let next: Zone | undefined;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = avail[(at + 1) % avail.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = avail[(at - 1 + avail.length) % avail.length];
    else if (e.key === "Home") next = avail[0];
    else if (e.key === "End") next = avail[avail.length - 1];
    if (!next) return;
    e.preventDefault();
    setPicked(next);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-testid="zone-${next}"]`)?.focus();
  };

  const options = [];
  for (let level = phase.minLevel; level <= phase.maxLevel; level++) {
    const action = findLegal(legal, "build", (a) => a.level === level && (!needsZone || a.zone === zone));
    const cost = buildCost(game, phase.tile, fromLevel, level);
    const after = preview(game, me.id, phase.tile, level, cost, zone);
    options.push({ level, action, cost, toll: tollFor(after, phase.tile), income: parcelIncome(after, phase.tile) });
  }
  const verb = prop ? "Upgrade" : "Buy";
  // Rezone-only visit: the engine opens the phase with no build levels (maxed, landmark locked, or short of cash).
  const rezoneOnly = options.length === 0;
  const noBuildWhy =
    prop && prop.level >= game.balance.landmarkLevel
      ? "Fully built — a landmark can't grow further."
      : prop && prop.level >= game.balance.landmarkLevel - 1
        ? "A landmark needs more parcels of this district first."
        : "Not enough cash to build here right now.";
  return (
    <div className={`action-panel${needsZone ? " action-panel--zone" : ""}`} data-testid="build-panel">
      <p className="action-panel__title">
        {rezoneOnly ? "Rezone " : `${verb} `}
        <strong>{tile?.name}</strong>
        {!needsZone && zone ? (
          <span className={`zone-chip zone-chip--${zone}`}>
            <ZoneIcon zone={zone} size={14} /> {ZONE_INFO[zone].label}
          </span>
        ) : null}
        ?
      </p>
      {needsZone && (
        <div className="zone-picker" role="radiogroup" aria-label="Choose a zone" onKeyDown={onZoneKey}>
          {ZONES.map((z) => {
            const info = ZONE_INFO[z];
            const available = zoneAvailable(z);
            // Roving tab stop: Tab lands on the checked zone, arrows move within the group.
            const tabStop = zone ? zone === z : z === ZONES.find(zoneAvailable);
            return (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={zone === z}
                aria-describedby={suggested === z ? "zone-tip" : undefined}
                tabIndex={tabStop ? 0 : -1}
                disabled={!available}
                className={`zone-card zone-card--${z}${zone === z ? " is-on" : ""}`}
                style={{ ["--zc" as string]: info.color, ["--zi" as string]: info.ink }}
                onClick={() => setPicked(z)}
                data-testid={`zone-${z}`}
              >
                <ZoneIcon zone={z} size={26} />
                <span className="zone-card__name">{info.label}</span>
                <span className="zone-card__effect">{info.effect}</span>
                {forecasts[z] && (
                  <span className="zone-card__fc" data-testid={`zone-fc-${z}`}>
                    <span className={forecasts[z].income >= 0 ? "is-up" : "is-down"}>
                      {formatDelta(forecasts[z].income)}
                      <span className="sr-only"> city income</span>/turn
                    </span>
                    {forecasts[z].population !== 0 && (
                      <span className="zone-card__pop">
                        {forecasts[z].population > 0 ? "+" : ""}
                        {forecasts[z].population} pop
                      </span>
                    )}
                  </span>
                )}
                {suggested === z && (
                  <span className="zone-card__tag" id="zone-tip">
                    Tip<span className="sr-only">: suggested for this parcel</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {rezones.length > 0 && rezoneFee !== null && (
        <div className={`rezone${rezoneOpen ? " is-open" : ""}`}>
          <button
            type="button"
            className="rezone__toggle"
            aria-expanded={rezoneOpen}
            onClick={() => setRezoneOpen(!rezoneOpen)}
            data-testid="rezone-toggle"
          >
            Rezone <span className="rezone__cost">{formatMoney(rezoneFee)}</span>
            <span aria-hidden="true">{rezoneOpen ? "▴" : "▾"}</span>
          </button>
          {rezoneOpen && (
            <div className="rezone__zones" role="group" aria-label={`Rezone ${tile?.name ?? "parcel"} for ${formatMoney(rezoneFee)}`}>
              {rezones.map((a) => {
                const info = ZONE_INFO[a.zone];
                return (
                  <button
                    key={a.zone}
                    type="button"
                    className={`zone-card zone-card--mini zone-card--${a.zone}`}
                    style={{ ["--zc" as string]: info.color, ["--zi" as string]: info.ink }}
                    onClick={() => act(a)}
                    title={`${info.label}: ${info.effect}`}
                    data-testid={`rezone-${a.zone}`}
                  >
                    <ZoneIcon zone={a.zone} size={18} />
                    <span className="zone-card__name">{info.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      {needsZone && zone && <p className="zone-picker__hint">{ZONE_INFO[zone].label}: {ZONE_INFO[zone].effect}</p>}
      {rezoneOnly && (
        <p className="build-panel__why" data-testid="build-none">
          {noBuildWhy}
        </p>
      )}
      <div className="build-options">
        {options.map((o) => (
          <button
            key={o.level}
            type="button"
            className="build-opt"
            disabled={!o.action}
            onClick={() => o.action && act(o.action)}
            data-testid={`build-level-${o.level}`}
          >
            <span className="build-opt__name">{levelName(o.level)}</span>
            <span className="build-opt__cost">{formatMoney(o.cost)}</span>
            <span className="build-opt__toll">
              toll {formatMoney(o.toll)}
              {o.income !== null && <span className="build-opt__income"> · +{formatMoney(o.income)}/turn</span>}
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn--ghost btn--small" disabled={!skip} onClick={() => skip && act(skip)} data-testid="skip-button">
        {rezoneOnly ? "Keep it" : "Not now"}
      </button>
    </div>
  );
}
