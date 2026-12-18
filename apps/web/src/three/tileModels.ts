import type { GameState, TileDef } from "@dd/engine";
import { tilePlacement } from "../game/boardLayout";
import { tollFor } from "../game/engineAdapter";
import { formatMoney } from "../game/format";
import type { BoardView } from "../game/view";
import type { TileModel } from "./Tile";
import type { LotSide } from "./tileTexture";

const SPECIAL_ACCENT: Record<Exclude<TileDef["kind"], "city">, string> = {
  start: "#ffcc3d",
  resort: "#4fd0e6",
  fortune: "#b78cff",
  tax: "#ff8fb1",
  island: "#5fd4b0",
  jetport: "#5cc2ff",
  gala: "#ff7b9c",
};

function specialCaption(def: TileDef, game: GameState): string {
  switch (def.kind) {
    case "start":
      return `+${formatMoney(game.balance.salary)}`;
    case "fortune":
      return "Draw!";
    case "tax":
      return `Tax ${Math.round(game.balance.taxRate * 100)}%`;
    case "island":
      return "Nap time";
    case "jetport":
      return "Fly!";
    case "gala":
      return `Toll x${game.balance.galaMultiplier}`;
    default:
      return "";
  }
}

/**
 * Where a parcel's building stands on its tile. Bottom and top rows build on the back half;
 * the side columns build on the outer half, so tall towers never hide the names of the
 * tiles behind them from the default camera.
 */
export function lotSideFor(kind: TileDef["kind"], side: number, corner: boolean): LotSide {
  if (kind !== "city" || corner) return "back";
  return side === 1 ? "left" : side === 3 ? "right" : "back";
}

/** Derive everything the 3D board needs per tile from the engine state + animated view. */
export function buildTileModels(
  game: GameState,
  view: BoardView,
  pickable: Set<number> | null,
  selected: number | null,
): TileModel[] {
  const shown: GameState = { ...game, properties: view.properties, galaTile: view.galaTile };
  const colorOf = (id: string) => game.players.find((p) => p.id === id)?.color ?? "#999999";
  const groupColor = (group: string) => game.map.groups.find((g) => g.id === group)?.color ?? "#cccccc";

  return game.map.tiles.map((def, index): TileModel => {
    const place = tilePlacement(index, game.map.sideLength);
    const prop = view.properties[index];
    const owner = prop ? colorOf(prop.owner) : null;
    let caption: string;
    if (def.kind === "city" || def.kind === "resort") {
      caption = prop ? formatMoney(tollFor(shown, index)) : `Buy ${formatMoney(def.price)}`;
    } else {
      caption = specialCaption(def, game);
    }
    const accent = def.kind === "city" ? groupColor(def.group) : SPECIAL_ACCENT[def.kind];
    const lot = lotSideFor(def.kind, place.side, place.corner);
    return {
      index,
      kind: def.kind,
      x: place.x,
      z: place.z,
      lot,
      face: { name: def.name, accent, caption, owner, corner: place.corner, zone: prop?.zone, lot },
      building: prop && owner ? { level: prop.level, color: owner, zone: prop.zone, landmark: prop.level >= game.balance.landmarkLevel } : null,
      gala: view.galaTile === index,
      pickable: pickable?.has(index) ?? false,
      selected: selected === index,
    };
  });
}
