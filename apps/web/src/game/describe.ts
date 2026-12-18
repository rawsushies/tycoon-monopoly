import type { GameEvent, GameState, PlayerId } from "@dd/engine";
import { formatMoney } from "./format";
import { ZONE_INFO } from "./city";
import { levelName, winReasonTitle } from "./labels";

export interface LogEntry {
  id: number;
  text: string;
  color: string;
  round: number;
}

/** Human-friendly one-liner for the event log; null for noise we don't show. */
export function describeEvent(event: GameEvent, state: GameState): string | null {
  const name = (id: PlayerId | null) =>
    id === null ? "the bank" : (state.players.find((p) => p.id === id)?.name ?? id);
  const tile = (i: number) => state.map.tiles[i]?.name ?? `tile ${i}`;
  switch (event.type) {
    case "gameStarted":
      return "Let the dice roll! Good luck, tycoons.";
    case "turnStarted":
      return null;
    case "diceRolled":
      return `${name(event.playerId)} rolled ${event.dice[0]} + ${event.dice[1]}${event.doubles ? " — doubles!" : ""}`;
    case "moved":
      return event.teleport ? `${name(event.playerId)} zipped to ${tile(event.to)}` : null;
    case "salaryPaid":
      return `${name(event.playerId)} collected ${formatMoney(event.amount)} salary`;
    case "propertyBought":
      return `${name(event.playerId)} bought ${tile(event.tile)} for ${formatMoney(event.cost)}`;
    case "built":
      return `${name(event.playerId)} built a ${levelName(event.level)} on ${tile(event.tile)}`;
    case "tollPaid":
      return `${name(event.from)} paid ${formatMoney(event.amount)} toll to ${name(event.to)}`;
    case "takenOver":
      return `${name(event.playerId)} took over ${tile(event.tile)} from ${name(event.from)}!`;
    case "taxPaid":
      return `${name(event.playerId)} paid ${formatMoney(event.amount)} tax`;
    case "fortuneDrawn":
      return `${name(event.playerId)} drew "${event.card.title}"`;
    case "cashChanged":
      return `${name(event.playerId)} ${event.delta >= 0 ? "got" : "paid"} ${formatMoney(Math.abs(event.delta))}${event.reason ? ` (${event.reason})` : ""}`;
    case "sentToIsland":
      return `${name(event.playerId)} is napping on the island`;
    case "leftIsland":
      return `${name(event.playerId)} left the island${event.how === "bail" ? " (paid bail)" : event.how === "doubles" ? " with doubles" : ""}`;
    case "galaMoved":
      return `${name(event.playerId)} threw a gala at ${tile(event.tile)}!`;
    case "propertySold":
      return `${name(event.playerId)} sold ${tile(event.tile)} for ${formatMoney(event.amount)}`;
    case "playerBankrupt":
      return `${name(event.playerId)} went bankrupt`;
    case "turnEnded":
      return null;
    case "luckUsed":
      return `${name(event.playerId)} used a luck charge (${event.bias}) — ${event.remaining} left`;
    case "rezoned":
      return `${name(event.playerId)} rezoned ${tile(event.tile)} to ${ZONE_INFO[event.to].label} for ${formatMoney(event.cost)}`;
    case "zoned":
      return `${name(event.playerId)} zoned ${tile(event.tile)} ${ZONE_INFO[event.zone].label}`;
    case "cityIncome":
      if (event.grant && event.net === 0) return `Council grant for ${name(event.playerId)}: +${formatMoney(event.grant)}`;
      return event.net === 0
        ? null
        : `${event.grant ? `Council grant +${formatMoney(event.grant)} · ` : ""}City ${event.net > 0 ? "income" : "upkeep"} for ${name(event.playerId)}: ${event.net > 0 ? "+" : "−"}${formatMoney(Math.abs(event.net))} (pop ${event.population}, mood ${Math.round(event.happiness)}${event.levy ? `, leader levy −${formatMoney(event.levy)}` : ""})`;
    case "gameOver":
      return `${name(event.winner)} wins — ${winReasonTitle(event.reason)}!`;
  }
}
