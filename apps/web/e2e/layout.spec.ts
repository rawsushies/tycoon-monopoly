import { expect, test, type Page } from "@playwright/test";

/** Persistent HUD boxes that must never sit on top of each other (transient chips/bubbles/toasts excluded). */
const HUD_BOXES = [
  ".round-badge",
  ".topbar__right",
  ".pcard",
  ".city-panel",
  ".threat",
  ".threat-badge",
  ".ticker",
  ".action-panel",
  ".upnext",
  ".upnext-toggle",
  ".tip",
  ".tip-toggle",
  ".out-banner",
].join(", ");

const CONTROLS = ["roll-button", "build-level-0", "pick-confirm", "pass-button", "skip-button", "bankrupt-button"];

/** Picks a speed with the segmented control (desktop) or the cycling button (phones). */
async function setSpeed(page: Page, label: "1x" | "Skip") {
  const seg = page.getByTestId(label === "Skip" ? "speed-skip" : "speed-1x");
  if (await seg.isVisible()) return seg.click();
  const cycle = page.getByTestId("speed-cycle");
  for (let i = 0; i < 3 && (await cycle.textContent())?.trim() !== label; i++) await cycle.click();
}

/** Plays (human + bots, Skip speed) until `round`, then drops to 1x and lets the HUD settle. */
async function playTo(page: Page, round: number) {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("dice-dynasty:tips:v3", "done"));
  await page.getByTestId("play-button").click();
  await page.getByTestId("bot-count-3").click();
  await page.getByTestId("seed").fill("21");
  await page.getByTestId("start-match").click();
  await expect(page.locator("[data-testid=board-canvas] canvas")).toBeVisible({ timeout: 30_000 });
  await setSpeed(page, "Skip");
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const snap = await page.evaluate(() => window.__dd?.() ?? null);
    if (!snap || snap.winner || snap.round >= round) break;
    if (!snap.human || !snap.idle) {
      await page.waitForTimeout(25);
      continue;
    }
    const id = await page.evaluate((ids) => {
      const usable = (x: string) => {
        const el = document.querySelector<HTMLButtonElement>(`[data-testid="${x}"]`);
        return !!el && !el.disabled && el.offsetParent !== null;
      };
      if (usable("build-level-0") && usable("zone-residential")) return "zone-residential";
      return ids.find(usable) ?? null;
    }, CONTROLS);
    if (id === "zone-residential") {
      await page.getByTestId(id).click();
      await page.getByTestId("build-level-0").click();
    } else if (id) await page.getByTestId(id).click({ timeout: 5_000 });
    else await page.waitForTimeout(50);
  }
  await setSpeed(page, "1x");
  await page.waitForTimeout(1_500);
}

async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate((selector) => {
    const boxes = [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((el) => el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden")
      .map((el) => ({ name: `${el.className.split(" ")[0]}${el.dataset.testid ? `#${el.dataset.testid}` : ""}`, el, r: el.getBoundingClientRect() }))
      .filter((b) => b.r.width > 0 && b.r.height > 0);
    const out: string[] = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        // A couple of pixels of shadow/scale bleed is fine; real overlap is not.
        if (w > 4 && h > 4) out.push(`${a.name} × ${b.name} (${Math.round(w)}×${Math.round(h)})`);
      }
    }
    // Nothing may hang off the bottom of the screen either.
    for (const b of boxes) if (b.r.bottom > window.innerHeight + 1) out.push(`${b.name} below the fold (${Math.round(b.r.bottom)})`);
    return out;
  }, HUD_BOXES);
}

// CI checks the smallest desktop and a phone held both ways; LAYOUT_ALL=1 adds the other common desktop sizes.
const SIZES: [number, number][] = [
  [1280, 720],
  [390, 844],
  [844, 390],
  ...(process.env.LAYOUT_ALL ? ([[1366, 768], [1440, 900], [1920, 1080]] as [number, number][]) : []),
];

for (const [w, h] of SIZES) {
  test(`HUD boxes do not overlap at ${w}×${h} mid-game`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await playTo(page, 5);
    // Let the rank FLIP and card transitions finish before measuring.
    await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).forEach((a) => a.finish()));
    await page.waitForTimeout(300);
    expect(await page.locator(".pcard").count()).toBeGreaterThanOrEqual(2);
    expect(await overlaps(page)).toEqual([]);
    // Settled: every player card fully on-screen and evenly stacked (a stacked FLIP once flung cards away).
    const tops = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".pcard")].map((e) => e.getBoundingClientRect()).map((r) => ({ t: r.top, b: r.bottom, l: r.left, r: r.right })));
    for (const r of tops) expect(r.t >= -1 && r.l >= -1 && r.b <= h + 1 && r.r <= w + 1).toBe(true);
    // Cards laid in one column or row must not drift apart: gaps between neighbours stay small.
    for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) expect(Math.abs(tops[i]!.t - tops[j]!.t) < h / 2 || h < 500).toBe(true);
  });
}

for (const [w, h] of [
  [1280, 720],
  [844, 390],
] as [number, number][]) {
  test(`title buttons and How to play fit at ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    for (const id of ["play-button", "howto-button"]) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box && box.y + box.height <= h).toBe(true);
    }
    await page.getByTestId("howto-button").click();
    const dialog = page.getByRole("dialog", { name: "How to play" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Six ways to win");
    await expect(page.getByTestId("howto-close")).toBeFocused();
    const card = await page.locator(".howto__card").boundingBox();
    expect(card && card.y >= 0 && card.y + card.height <= h).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("howto-button")).toBeFocused();
  });
}
