import type { GameState, PlayerId, TileIndex } from "@dd/engine";
import { tollFor } from "../../game/engineAdapter";

export interface UpcomingTile {
  index: TileIndex;
  /** Steps from the player's current tile (1 = the very next tile). */
  steps: number;
  name: string;
  kind: GameState["map"]["tiles"][number]["kind"];
  /** Colour-group stripe colour, if any. */
  accent: string | null;
  ownerId: PlayerId | null;
  ownerColor: string | null;
  ownerInitial: string | null;
  /** "mine" = viewer owns it, "rival" = you would pay a toll, "free" = for sale, "none" = not a property. */
  relation: "mine" | "rival" | "free" | "none";
  /** Toll the viewer would pay on landing (rival-owned only). */
  toll: number | null;
  /** Land price (unowned property only). */
  price: number | null;
  level: number;
}

/** The next `count` tiles ahead of `from`, annotated so a player can plan their move. */
export function upcomingTiles(state: GameState, from: TileIndex, viewer: PlayerId, count = 6): UpcomingTile[] {
  const total = state.map.tiles.length;
  const out: UpcomingTile[] = [];
  for (let steps = 1; steps <= count; steps++) {
    const index = (from + steps) % total;
    const def = state.map.tiles[index];
    if (!def) continue;
    const prop = state.properties[index];
    const owner = prop ? state.players.find((p) => p.id === prop.owner) : undefined;
    const isProperty = def.kind === "city" || def.kind === "resort";
    const group = def.kind === "city" ? state.map.groups.find((g) => g.id === def.group) : undefined;
    let relation: UpcomingTile["relation"] = "none";
    if (isProperty) relation = !prop ? "free" : prop.owner === viewer ? "mine" : "rival";
    out.push({
      index,
      steps,
      name: def.name,
      kind: def.kind,
      accent: group?.color ?? null,
      ownerId: owner?.id ?? null,
      ownerColor: owner?.color ?? null,
      ownerInitial: owner ? owner.name.trim().charAt(0).toUpperCase() : null,
      relation,
      toll: relation === "rival" ? tollFor(state, index) : null,
      price: relation === "free" && isProperty ? def.price : null,
      level: prop?.level ?? 0,
    });
  }
  return out;
}
