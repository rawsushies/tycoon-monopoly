import type { BotLevel } from "@dd/engine";

/** Token colours per seat: candy pastels with enough contrast on the cream board. */
export const SEAT_COLORS = ["#ff5f8f", "#3fa9ff", "#34c98a", "#a76bff"] as const;
export const SEAT_NAMES = ["You", "Mochi", "Bento", "Pudding"] as const;
export const BOT_LEVELS: BotLevel[] = ["easy", "normal", "hard"];

export function seatColor(seat: number): string {
  return SEAT_COLORS[seat % SEAT_COLORS.length] ?? "#ff5f8f";
}
