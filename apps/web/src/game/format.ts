/** Compact money formatting: 1_250_000 -> "1.25M", 300_000 -> "300K", 950 -> "950". */
export function formatMoney(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(Math.round(amount));
  if (abs >= 1_000_000) return `${sign}${trimDecimals(abs / 1_000_000, 2)}M`;
  if (abs >= 1_000) return `${sign}${trimDecimals(abs / 1_000, 1)}K`;
  return `${sign}${abs}`;
}

/** Money with an explicit sign for deltas: "+300K", "-1.2M". */
export function formatDelta(amount: number): string {
  return amount >= 0 ? `+${formatMoney(amount)}` : formatMoney(amount);
}

function trimDecimals(value: number, decimals: number): string {
  // Floor (not round) so 999_999 never shows as "1000K".
  const factor = 10 ** decimals;
  const floored = Math.floor(value * factor + 1e-9) / factor;
  return floored.toFixed(decimals).replace(/\.?0+$/, "");
}
