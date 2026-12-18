import { create } from "zustand";

/** Real loading stages of the 3D board: code chunk fetched, canvas created, first frame painted. */
export type BoardStage = "idle" | "code" | "canvas" | "painted";
export const useBoardLoad = create<{ stage: BoardStage }>()(() => ({ stage: "idle" }));

const ORDER: BoardStage[] = ["idle", "code", "canvas", "painted"];
export function advanceBoard(stage: BoardStage): void {
  if (ORDER.indexOf(stage) > ORDER.indexOf(useBoardLoad.getState().stage)) useBoardLoad.setState({ stage });
}
export const boardProgress = (stage: BoardStage): number => ORDER.indexOf(stage) / (ORDER.length - 1);

let pending: Promise<typeof import("../three/BoardScene")> | null = null;
/** Starts (once) downloading the board chunk; safe to call from hover/setup/idle. */
export function prefetchBoard(): Promise<typeof import("../three/BoardScene")> {
  pending ??= import("../three/BoardScene").then((m) => {
    advanceBoard("code");
    return m;
  });
  return pending;
}
