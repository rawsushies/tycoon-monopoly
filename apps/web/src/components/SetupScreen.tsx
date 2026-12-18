import { prefetchBoard } from "../game/boardLoad";
import { useEffect, useMemo, useState } from "react";
import type { BotLevel } from "@dd/engine";
import { BOT_LEVELS, SEAT_NAMES, seatColor } from "../game/constants";
import type { MapDef } from "@dd/engine";
import { tilePlacement } from "../game/boardLayout";
import { botPerk, botPersonality, mapById, MAPS, perkInfo, PERKS, PERSONALITY_INFO } from "../game/engineAdapter";
import { playersFromSetup, resolveSeed, type MatchSetup } from "../game/setup";
import { useGameStore } from "../game/store";
import { Avatar } from "./Avatar";

/** Flat top-down thumbnail of a map: the tile ring coloured by district, specials in neutral tones. */
export function MapPreview({ map, size = 92 }: { map: MapDef; size?: number }) {
  const n = map.sideLength;
  const cell = size / (n + 1);
  const colorOf = new Map(map.groups.map((g) => [g.id, g.color]));
  const half = (n / 2) * 1.1;
  return (
    <svg className="map-preview" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <rect x={cell} y={cell} width={size - cell * 2} height={size - cell * 2} rx={4} fill="#bfeec4" />
      {map.tiles.map((t, i) => {
        const p = tilePlacement(i, n);
        const cx = ((p.x + half) / 1.1) * cell;
        const cy = ((p.z + half) / 1.1) * cell;
        const fill = t.kind === "city" ? (colorOf.get(t.group) ?? "#ddd") : t.kind === "resort" ? "#8fd3ff" : p.corner ? "#ffcc3d" : "#f1e8dc";
        return <rect key={i} x={cx + 1} y={cy + 1} width={cell - 2} height={cell - 2} rx={2} fill={fill} />;
      })}
    </svg>
  );
}

const LEVEL_LABEL: Record<BotLevel, string> = { easy: "Easy", normal: "Normal", hard: "Hard" };

export function SetupScreen() {
  const saved = useGameStore((s) => s.setup);
  const startMatch = useGameStore((s) => s.startMatch);
  const goTo = useGameStore((s) => s.goTo);
  const [setup, setSetup] = useState<MatchSetup>(saved);
  // Warm the 3D board chunk while the player picks options.
  useEffect(() => void prefetchBoard(), []);
  // A blank seed is rolled now (not at start) so the personalities shown are the ones you'll face.
  const [randomSeed] = useState(() => resolveSeed(""));
  const seed = setup.seed.trim() ? resolveSeed(setup.seed) : randomSeed;
  const personalities = useMemo(() => {
    const ids = playersFromSetup(setup).map((p) => p.id);
    return ids.slice(1).map((id, i) => ({ ...PERSONALITY_INFO[botPersonality(seed, ids, id)], perk: perkInfo(botPerk(seed, i + 1)) }));
  }, [seed, setup]);

  const setBotCount = (count: number) => {
    const bots = Array.from({ length: count }, (_, i) => setup.bots[i] ?? "normal");
    setSetup({ ...setup, bots });
  };
  const setBotLevel = (seat: number, level: BotLevel) => {
    setSetup({ ...setup, bots: setup.bots.map((l, i) => (i === seat ? level : l)) });
  };

  return (
    <main className="screen setup-screen">
      <form
        className="card setup-card"
        onSubmit={(e) => {
          e.preventDefault();
          startMatch(setup, randomSeed);
        }}
      >
        <p className="setup-kicker">Dice Dynasty: City Tycoon</p>
        <h2 className="setup-title">New match</h2>

        <div className="field">
          <label htmlFor="player-name">Your name</label>
          <div className="name-row">
            <Avatar color={seatColor(0)} size={44} />
            <input
              id="player-name"
              data-testid="player-name"
              value={setup.playerName}
              maxLength={16}
              autoComplete="off"
              onChange={(e) => setSetup({ ...setup, playerName: e.target.value })}
            />
          </div>
        </div>

        <fieldset className="field">
          <legend>Your mayor perk</legend>
          <div className="perk-picks" role="radiogroup" aria-label="Mayor perk">
            {PERKS.map((p) => {
              const on = setup.perk === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={on ? "perk-pick is-on" : "perk-pick"}
                  data-testid={`perk-${p.id}`}
                  onClick={() => setSetup({ ...setup, perk: p.id })}
                >
                  <span className="perk-pick__icon" aria-hidden="true">
                    {p.icon}
                  </span>
                  <span className="perk-pick__name">{p.name}</span>
                  <span className="perk-pick__text">{p.effect}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>City map</legend>
          <div className="map-picks" role="radiogroup" aria-label="City map">
            {MAPS.map((m) => {
              const on = mapById(setup.mapId).id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={on ? "map-pick is-on" : "map-pick"}
                  data-testid={`map-${m.id}`}
                  onClick={() => setSetup({ ...setup, mapId: m.id })}
                >
                  <MapPreview map={m} />
                  <span className="map-pick__name">{m.name}</span>
                  <span className="map-pick__meta">{m.groups.length} districts</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Rival mayors</legend>
          <div className="segmented" role="radiogroup" aria-label="Number of bots">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={setup.bots.length === n}
                className={setup.bots.length === n ? "segmented__opt is-on" : "segmented__opt"}
                data-testid={`bot-count-${n}`}
                onClick={() => setBotCount(n)}
              >
                {n} bot{n > 1 ? "s" : ""}
              </button>
            ))}
          </div>
        </fieldset>

        <ul className="seat-list">
          {setup.bots.map((level, seat) => (
            <li key={seat} className="seat">
              <Avatar color={seatColor(seat + 1)} size={40} />
              <span className="seat__who">
                <span className="seat__name">{SEAT_NAMES[seat + 1]}</span>
                {personalities[seat] && (
                  <span className="seat__style" data-testid={`bot-style-${seat + 1}`}>
                    <b>{personalities[seat].label}</b> · {personalities[seat].blurb}
                    {personalities[seat].perk && (
                      <span className="seat__perk" title={`${personalities[seat].perk.name}: ${personalities[seat].perk.effect}`}>
                        {" "}
                        · <span aria-hidden="true">{personalities[seat].perk.icon}</span> {personalities[seat].perk.name}
                      </span>
                    )}
                  </span>
                )}
              </span>
              <div className="chips" role="radiogroup" aria-label={`${SEAT_NAMES[seat + 1]} difficulty`}>
                {BOT_LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="radio"
                    aria-checked={level === l}
                    className={level === l ? `chip chip--${l} is-on` : "chip"}
                    onClick={() => setBotLevel(seat, l)}
                  >
                    {LEVEL_LABEL[l]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>

        <div className="field">
          <label htmlFor="seed">
            Seed <span className="hint">(optional, replays the same dice)</span>
          </label>
          <input
            id="seed"
            data-testid="seed"
            value={setup.seed}
            placeholder="e.g. 42"
            maxLength={12}
            autoComplete="off"
            onChange={(e) => setSetup({ ...setup, seed: e.target.value })}
          />
        </div>

        <div className="setup-actions">
          <button type="button" className="btn btn--ghost" onClick={() => goTo("title")}>
            Back
          </button>
          <button type="submit" className="btn btn--gold btn--big" data-testid="start-match">
            Start match
          </button>
        </div>
      </form>
    </main>
  );
}
