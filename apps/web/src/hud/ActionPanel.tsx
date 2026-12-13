import type { Action, GameState, PlayerState } from "@dd/engine";
import { Avatar } from "../components/Avatar";
import { turnInfo } from "../game/selectors";
import { selectIdle, useGameStore } from "../game/store";
import { BuildPanel } from "./panels/BuildPanel";
import { LiquidationPanel } from "./panels/LiquidationPanel";
import { PickPanel } from "./panels/PickPanel";
import { RollPanel } from "./panels/RollPanel";
import { TakeoverPanel } from "./panels/TakeoverPanel";

export interface PanelProps {
  game: GameState;
  me: PlayerState;
  legal: Action[];
  act: (action: Action) => void;
}

function Waiting({ player, label }: { player: PlayerState; label: string }) {
  return (
    <div className="action-panel action-panel--waiting" data-testid="waiting-panel">
      <Avatar color={player.color} size={30} />
      <span>{label}</span>
      <span className="dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

/** Renders the controls for whatever the engine's current Phase asks of the human. */
export function ActionPanel() {
  const game = useGameStore((s) => s.game);
  const idle = useGameStore(selectIdle);
  const dispatch = useGameStore((s) => s.dispatch);
  if (!game || game.phase.type === "gameOver") return null;
  const info = turnInfo(game);
  const actor = info.actor;
  if (!actor) return null;
  if (!info.humanTurn) return <Waiting player={actor} label={idle ? `${actor.name} is thinking` : `${actor.name}'s turn`} />;
  if (!idle) return <Waiting player={actor} label="Watch the board" />;

  const props: PanelProps = { game, me: actor, legal: info.legal, act: (a) => void dispatch(a) };
  const phase = game.phase;
  switch (phase.type) {
    case "awaitRoll":
      return <RollPanel {...props} />;
    case "awaitBuild":
      return <BuildPanel {...props} phase={phase} />;
    case "awaitTakeover":
      return <TakeoverPanel {...props} phase={phase} />;
    case "awaitJetTarget":
      return <PickPanel {...props} mode="jet" />;
    case "awaitGalaTarget":
      return <PickPanel {...props} mode="gala" />;
    case "awaitLiquidation":
      return <LiquidationPanel {...props} phase={phase} />;
  }
}
