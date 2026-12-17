/** Payments, liquidation and bankruptcy. */
import { addCash, cur, emit, ownedTiles, playerById, type Ctx } from "./state";
import { continueTurn, endTurn } from "./turn";
import type { DebtReason, PlayerId, TileIndex } from "./types";
import { checkWin } from "./win";

export interface Debt {
  reason: DebtReason;
  tile?: TileIndex;
  recipients?: PlayerId[];
}

/**
 * Charge the current player. Returns true if paid on the spot (caller continues resolving).
 * Returns false if the player entered liquidation or went bankrupt (caller must stop).
 */
export function charge(ctx: Ctx, amount: number, creditor: PlayerId | null, debt: Debt): boolean {
  const p = cur(ctx);
  if (p.cash >= amount) {
    settle(ctx, amount, creditor, debt);
    return true;
  }
  if (ownedTiles(ctx.s, p.id).length === 0) {
    bankrupt(ctx, creditor);
    return false;
  }
  ctx.s.phase = {
    type: "awaitLiquidation",
    amount,
    creditor,
    reason: debt.reason,
    ...(debt.tile !== undefined ? { tile: debt.tile } : {}),
    ...(debt.recipients ? { recipients: [...debt.recipients] } : {}),
  };
  return false;
}

/** Move `amount` from the current player (who can afford it) and emit the matching event(s). */
function settle(ctx: Ctx, amount: number, creditorId: PlayerId | null, debt: Partial<Debt>): void {
  const s = ctx.s;
  const p = cur(ctx);
  const creditor = creditorId === null ? undefined : playerById(s, creditorId);
  switch (debt.reason) {
    case "toll":
      p.cash -= amount;
      if (creditor) creditor.cash += amount;
      emit(ctx, { type: "tollPaid", from: p.id, to: creditorId ?? "", tile: debt.tile ?? p.position, amount });
      return;
    case "tax":
      p.cash -= amount;
      emit(ctx, { type: "taxPaid", playerId: p.id, amount });
      return;
    case "payEach": {
      const recipients = (debt.recipients ?? []).map((id) => playerById(s, id)).filter((x) => x !== undefined);
      addCash(ctx, p, -amount, "fortune");
      // Equal shares; any rounding remainder goes to the bank.
      const share = recipients.length ? Math.floor(amount / recipients.length) : 0;
      for (const r of recipients) addCash(ctx, r, share, "fortune");
      return;
    }
    default:
      addCash(ctx, p, -amount, debt.reason ?? "debt");
      if (creditor) addCash(ctx, creditor, amount, debt.reason ?? "debt");
  }
}

/** `sell` during awaitLiquidation. */
export function sellProperty(ctx: Ctx, tile: TileIndex): void {
  const s = ctx.s;
  const p = cur(ctx);
  const phase = s.phase;
  const prop = s.properties[tile]!;
  const amount = Math.round(s.balance.sellBackRatio * prop.value);
  delete s.properties[tile];
  if (s.galaTile === tile) s.galaTile = null;
  p.cash += amount;
  emit(ctx, { type: "propertySold", playerId: p.id, tile, amount });
  if (phase.type !== "awaitLiquidation") return;
  if (p.cash >= phase.amount) {
    // Debt paid automatically; the turn continues (no takeover offer after liquidation).
    settle(ctx, phase.amount, phase.creditor, phase);
    continueTurn(ctx);
  } else if (ownedTiles(s, p.id).length === 0) {
    bankrupt(ctx, phase.creditor);
  }
}

/** The current player goes bankrupt: cash to creditor (or bank), properties to the bank, turn ends. */
export function bankrupt(ctx: Ctx, creditorId: PlayerId | null): void {
  const s = ctx.s;
  const p = cur(ctx);
  const creditor = creditorId === null ? undefined : playerById(s, creditorId);
  if (p.cash > 0 && creditor && !creditor.bankrupt) {
    addCash(ctx, creditor, p.cash, "bankruptcy");
  }
  if (p.cash !== 0) addCash(ctx, p, -p.cash, "bankruptcy");
  for (const t of ownedTiles(s, p.id)) {
    delete s.properties[t];
    if (s.galaTile === t) s.galaTile = null;
  }
  p.bankrupt = true;
  p.islandTurns = 0;
  s.extraRoll = false;
  emit(ctx, { type: "playerBankrupt", playerId: p.id, creditor: creditorId });
  if (checkWin(ctx)) return;
  endTurn(ctx);
}
