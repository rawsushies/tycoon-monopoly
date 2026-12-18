import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { defaultBalance, PERK_IDS, perkEffect, perks } from "@dd/content";
import { mergeBalance, type BalanceConfig, type Zone } from "@dd/engine";
import { ZONE_INFO, ZONES } from "../game/city";
import { formatMoney } from "../game/format";
import { LEVEL_NAMES, winReasonTitle } from "../game/labels";
import { ZoneIcon } from "./ZoneIcon";

const pct = (x: number) => `${+(x * 100).toFixed(1)}%`;
const times = (x: number) => `×${+x.toFixed(2)}`;

/** Effective balance for the "How to play" sheet: the running match's, else the default 4-player one. */
export function howToBalance(balance?: BalanceConfig): BalanceConfig {
  return balance ?? mergeBalance(defaultBalance, 4);
}

/** Metropolis targets per player count from the shipped balance (they differ by table size). */
function metropolisByCount(): string {
  const parts: string[] = [];
  for (const n of [2, 3, 4]) {
    const t = mergeBalance(defaultBalance, n).city?.metropolisPopulation;
    if (t) parts.push(`${t} (${n}p)`);
  }
  return parts.join(" · ");
}

function zoneLine(z: Zone, b: BalanceConfig): string {
  const d = b.city?.zones[z];
  if (!d) return ZONE_INFO[z].hint;
  const bits: string[] = [];
  if (d.population) bits.push(`+${d.population} residents per floor`);
  if (d.jobs) bits.push(`+${d.jobs} jobs per floor`);
  if (d.pollution) bits.push(`${d.pollution} smoke per floor`);
  if (d.happiness) bits.push(`+${d.happiness} happiness per floor`);
  bits.push(`toll ${times(d.tollMultiplier)}`);
  bits.push(`earns ${pct(d.incomeRate)} of land price per floor`);
  bits.push(`upkeep ${pct(d.upkeepRate)} of value`);
  return bits.join(" · ");
}

function Section({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <section className="howto__sec">
      <h3 className="howto__h">
        <span className="howto__ico" aria-hidden="true">
          {icon}
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

export function HowToPlay({ balance, onClose }: { balance?: BalanceConfig; onClose: () => void }) {
  const b = howToBalance(balance);
  const c = b.city;
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => before?.focus?.();
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !ref.current) return;
    const items = ref.current.querySelectorAll<HTMLElement>("button, [tabindex='0']");
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const landmark = b.landmarkLevel ?? 4;
  return (
    <div className="howto" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="howto__card card" role="dialog" aria-modal="true" aria-labelledby="howto-title" ref={ref} onKeyDown={onKey} data-testid="howto">
        <header className="howto__head">
          <h2 id="howto-title">How to play</h2>
          <button type="button" className="icon-btn" aria-label="Close how to play" onClick={onClose} ref={closeRef} data-testid="howto-close">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="howto__body" tabIndex={0} aria-label="How to play, scrollable">
          <Section title="Your turn" icon="🎲">
            <p>
              Roll two dice and hop around the board. Land on an empty parcel to buy it, then give it a zone. Every lap past Start pays{" "}
              <strong>{formatMoney(b.salary)}</strong>. You start with <strong>{formatMoney(b.startingCash)}</strong> (later seats get a little extra to make up for going last).
            </p>
          </Section>

          {c && (
            <Section title="Zones" icon="🏙️">
              <ul className="howto__zones">
                {ZONES.map((z) => (
                  <li key={z} className={`howto__zone howto__zone--${z}`} style={{ ["--zc" as string]: ZONE_INFO[z].color, ["--zi" as string]: ZONE_INFO[z].ink }}>
                    <ZoneIcon zone={z} size={26} />
                    <div>
                      <strong>{ZONE_INFO[z].label}</strong> <span className="howto__muted">{ZONE_INFO[z].effect}</span>
                      <p>{zoneLine(z, b)}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="howto__muted">
                Buildings grow {LEVEL_NAMES.slice(0, landmark + 1).join(" → ")}. Each step counts as one more floor.
              </p>
            </Section>
          )}

          {c && (
            <Section title="Neighbours matter" icon="🏡">
              <ul className="howto__list">
                <li>A park next to homes: +{c.adjacencyCivicHappiness} happiness per park floor.</li>
                <li>Factory smoke next to homes: −{c.adjacencyPollutionHappiness} happiness per smoke point.</li>
                <li>
                  Shops next to homes: +{pct(c.commercialNearResidentialBonus)} income per home lot. Factories side by side: +{pct(c.industrialClusterBonus)} each.
                </li>
                <li>
                  Homes earn {times(c.happinessFactorMin)}–{times(c.happinessFactorMax)} with happiness (it starts at {c.baseHappiness}). Shops and offices earn{" "}
                  {times(c.demandFactorMin)}–{times(c.demandFactorMax)} with demand: residents per job.
                </li>
                <li>Neighbours count whoever owns them. A non-parcel tile in between breaks the link.</li>
              </ul>
            </Section>
          )}

          {c && (
            <Section title="Districts & hubs" icon="🏛️">
              <ul className="howto__list">
                <li>Same-colour parcels form a district. Own all of it: tolls and income {times(c.districtMultiplier)}.</li>
                <li>Give the whole district one zone to make a hub: another {times(c.hubMultiplier)} on top.</li>
                {c.civicDistrictBonus ? <li>Each civic parcel you own in a district lifts your other parcels there by +{pct(c.civicDistrictBonus)} income.</li> : null}
                {c.landmarkMinDistrictParcels ? (
                  <li>
                    A {LEVEL_NAMES[landmark] ?? "landmark"} needs at least {c.landmarkMinDistrictParcels} parcels of its district built up (by anyone).
                  </li>
                ) : null}
              </ul>
            </Section>
          )}

          {c?.rezoneCostRate ? (
            <Section title="Rezoning" icon="🔁">
              <p>
                Changed your mind? When you land on your own zoned parcel you can switch it to another zone for {pct(c.rezoneCostRate)} of what you have put into it. Its
                buildings stay.
              </p>
            </Section>
          ) : null}

          {c?.perks ? (
            <Section title="Mayor perks" icon="🎖️">
              <p>Pick one perk before the match. Each rival mayor brings the perk that suits their style. The Daily City is played without perks.</p>
              <ul>
                {PERK_IDS.map((id) => (
                  <li key={id}>
                    <span aria-hidden="true">{perks[id].icon}</span> <strong>{perks[id].name}:</strong> {perkEffect(id, c.perks?.[id])}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {c && (
            <Section title="City income & upkeep" icon="💰">
              <p>
                At the start of each of your turns your city pays out: every zoned parcel earns income, minus upkeep on what you have built. A bad turn never puts you in
                debt: upkeep stops at your cash.
              </p>
              {c.councilGrantPerRound ? (
                <p>
                  <strong>Council grant:</strong> if you are the poorest mayor, the council sends you {formatMoney(c.councilGrantPerRound)} × the round number each turn.
                </p>
              ) : null}
              {c.leaderLevyRate ? (
                <p>
                  <strong>Leader levy:</strong> the richest mayor hands {Math.round(c.leaderLevyRate * 100)}% of their city income back to the council each turn.
                </p>
              ) : null}
              {b.underdogSalaryMultiplier ? (
                <p>The poorest mayor also collects {times(b.underdogSalaryMultiplier)} the lap salary. Comebacks are real.</p>
              ) : null}
            </Section>
          )}

          <Section title="Six ways to win" icon="🏆">
            <ul className="howto__wins">
              <li>
                <strong>{winReasonTitle("metropolis")}</strong> reach {c?.metropolisPopulation ?? "the target"} residents
                {c ? <span className="howto__muted"> ({metropolisByCount()})</span> : null}.
              </li>
              <li>
                <strong>{winReasonTitle("groupMonopoly")}</strong> own {b.groupMonopolyCount} whole districts
                {b.groupMonopolyMinCities ? `, or whole districts with ${b.groupMonopolyMinCities}+ parcels in total` : ""}.
              </li>
              <li>
                <strong>{winReasonTitle("lineMonopoly")}</strong> own {b.lineMonopolyMinTiles ?? "every"} lots on one side of the board.
              </li>
              <li>
                <strong>{winReasonTitle("resortMonopoly")}</strong> own every resort.
              </li>
              <li>
                <strong>{winReasonTitle("bankruptcy")}</strong> be the last mayor with money.
              </li>
              <li>
                <strong>{winReasonTitle("turnLimit")}</strong> be the richest after round {b.turnLimit ?? "the last"}.
              </li>
            </ul>
          </Section>

          {b.luckCharges ? (
            <Section title="Dice luck" icon="🍀">
              <p>
                You get {b.luckCharges} luck charges per match. Spend one to nudge a roll toward odd, even, low or high. Save them for the moment that matters.
              </p>
            </Section>
          ) : null}
        </div>
        <footer className="howto__foot">
          <button type="button" className="btn btn--gold" onClick={onClose} data-testid="howto-done">
            Got it
          </button>
        </footer>
      </div>
    </div>
  );
}
