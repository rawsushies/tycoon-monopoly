import { CanvasTexture, SRGBColorSpace } from "three";
import type { Zone } from "@dd/engine";
import { ZONE_GLYPH, ZONE_INFO } from "../game/city";
import { FONT_STACK, PALETTE, tint } from "./palette";

export interface TileFace {
  name: string;
  /** Group colour (cities) or accent colour for special tiles. */
  accent: string;
  /** Short caption under the name: "Buy 300K", "Toll 1.2M", "Draw a card". */
  caption: string;
  owner: string | null;
  corner: boolean;
  /** City mode: zoned parcels get a zone pattern on the lot and a glyph badge. */
  zone?: Zone;
  /** Where the building lot sits: back half (rows) or outer half (side columns). */
  lot?: LotSide;
}

export type LotSide = "back" | "left" | "right";

/** Zone ground pattern inside the lot (dots / stripes / hatching / leaves), so zones read without colour. */
function drawZonePattern(ctx: CanvasRenderingContext2D, zone: Zone, x: number, y: number, w: number, h: number) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 30);
  ctx.clip();
  const ink = ZONE_INFO[zone].color;
  ctx.fillStyle = tint(ink, 0.55);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = tint(ink, 0.25);
  ctx.fillStyle = tint(ink, 0.25);
  ctx.lineWidth = 5;
  if (zone === "residential") {
    for (let yy = y + 10; yy < y + h; yy += 22) for (let xx = x + ((yy / 22) % 2 ? 10 : 21); xx < x + w; xx += 22) {
      ctx.beginPath();
      ctx.arc(xx, yy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (zone === "commercial") {
    for (let k = -h; k < w; k += 22) {
      ctx.beginPath();
      ctx.moveTo(x + k, y + h);
      ctx.lineTo(x + k + h, y);
      ctx.stroke();
    }
  } else if (zone === "industrial") {
    for (let k = -h; k < w + h; k += 24) {
      ctx.beginPath();
      ctx.moveTo(x + k, y);
      ctx.lineTo(x + k + h, y + h);
      ctx.moveTo(x + k + h, y);
      ctx.lineTo(x + k, y + h);
      ctx.stroke();
    }
  } else {
    for (let yy = y + 14; yy < y + h; yy += 30) for (let xx = x + ((yy / 30) % 2 ? 14 : 29); xx < x + w; xx += 30) {
      ctx.beginPath();
      ctx.ellipse(xx, yy, 8, 4.5, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Round badge with the zone glyph, top-left of the lot. */
function drawZoneBadge(ctx: CanvasRenderingContext2D, zone: Zone, cx: number, cy: number, r: number) {
  const info = ZONE_INFO[zone];
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.white;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = info.color;
  ctx.stroke();
  if (typeof Path2D === "undefined") return;
  ctx.save();
  const k = (r * 1.4) / 24;
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  for (const g of ZONE_GLYPH[zone]) {
    ctx.globalAlpha = g.opacity ?? 1;
    ctx.fillStyle = g.white ? PALETTE.white : info.ink;
    ctx.fill(new Path2D(g.d));
  }
  ctx.restore();
}

const SIZE = 256;
/** Tile faces are drawn in SIZE units but rasterised at 2x, so names stay crisp on high-density phone screens. */
const TILE_TEX_SCALE = 2;
/** Width of the building strip on side-column tiles (texture px of 256). */
const SIDE_LOT_W = 84;

/** Caption pill ("1.2M", "Buy 300K") centred at (cx, cy), shrunk to fit `maxW`. */
function drawCaption(ctx: CanvasRenderingContext2D, caption: string, owner: string | null, cx: number, cy: number, maxW: number) {
  let size = 30;
  ctx.font = `800 ${size}px ${FONT_STACK}`;
  while (size > 16 && ctx.measureText(caption).width + 24 > maxW) {
    size -= 2;
    ctx.font = `800 ${size}px ${FONT_STACK}`;
  }
  const w = Math.min(maxW, ctx.measureText(caption).width + 30);
  const h = size + 8;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = owner ?? tint(PALETTE.ink, 0.86);
  ctx.fill();
  ctx.fillStyle = owner ? PALETTE.white : PALETTE.ink;
  ctx.fillText(caption, cx, cy + 1);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Split a name into at most two lines that fit `maxWidth`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  if (ctx.measureText(text).width <= maxWidth || words.length === 1) return [text];
  let best: [string, string] = [text, ""];
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    const score = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
    if (score < bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
}

function fitFont(ctx: CanvasRenderingContext2D, lines: string[], maxWidth: number, start: number): number {
  let size = start;
  for (; size > 14; size -= 2) {
    ctx.font = `800 ${size}px ${FONT_STACK}`;
    if (lines.every((l) => ctx.measureText(l).width <= maxWidth)) break;
  }
  return size;
}

/** Draws the top face of a tile: accent band (where props stand), name, caption. */
export function makeTileTexture(face: TileFace): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * TILE_TEX_SCALE;
  canvas.height = SIZE * TILE_TEX_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new CanvasTexture(canvas);
  ctx.scale(TILE_TEX_SCALE, TILE_TEX_SCALE);

  ctx.fillStyle = face.owner ? tint(face.owner, 0.82) : PALETTE.tile;
  ctx.fillRect(0, 0, SIZE, SIZE);

  const lot = face.lot ?? "back";
  if (lot === "back") {
    // The back ~45% is a soft "lot" in the accent colour where buildings / props stand.
    const lotH = 112;
    roundRect(ctx, 14, 14, SIZE - 28, lotH, 30);
    ctx.fillStyle = tint(face.accent, face.owner ? 0.35 : 0.5);
    ctx.fill();
    if (face.zone) drawZonePattern(ctx, face.zone, 14, 14, SIZE - 28, lotH);
    roundRect(ctx, 14, 14, SIZE - 28, 22, 11);
    ctx.fillStyle = face.accent;
    ctx.fill();
    if (face.zone) drawZoneBadge(ctx, face.zone, 44, 66, 22);
  } else {
    // Side columns: the lot is a strip along the outer edge; the name sits on the inner half.
    const lx = lot === "left" ? 14 : SIZE - 14 - SIDE_LOT_W;
    roundRect(ctx, lx, 14, SIDE_LOT_W, SIZE - 28, 30);
    ctx.fillStyle = tint(face.accent, face.owner ? 0.35 : 0.5);
    ctx.fill();
    if (face.zone) drawZonePattern(ctx, face.zone, lx, 14, SIDE_LOT_W, SIZE - 28);
    roundRect(ctx, lot === "left" ? 14 : SIZE - 36, 14, 22, SIZE - 28, 11);
    ctx.fillStyle = face.accent;
    ctx.fill();
  }

  if (face.owner) {
    ctx.lineWidth = 14;
    ctx.strokeStyle = face.owner;
    roundRect(ctx, 7, 7, SIZE - 14, SIZE - 14, 34);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 40px ${FONT_STACK}`;
  if (lot === "back") {
    const lotH = 112;
    const lines = wrap(ctx, face.name, SIZE - 36);
    const size = fitFont(ctx, lines, SIZE - 36, lines.length > 1 ? 36 : 42);
    ctx.fillStyle = PALETTE.ink;
    const nameTop = lotH + 14 + (lines.length > 1 ? size * 0.75 : size * 0.95);
    lines.forEach((line, i) => ctx.fillText(line, SIZE / 2, nameTop + i * size * 1.02));
    if (face.caption) drawCaption(ctx, face.caption, face.owner, SIZE / 2, SIZE - 44, SIZE - 32);
  } else {
    const textW = SIZE - 28 - SIDE_LOT_W - 6;
    const cx = lot === "left" ? SIZE - 14 - textW / 2 : 14 + textW / 2;
    const words = face.name.split(" ");
    const lines = words.length > 2 ? wrap(ctx, face.name, textW) : words;
    const size = fitFont(ctx, lines, textW, 46);
    ctx.fillStyle = PALETTE.ink;
    const top = 92 - ((lines.length - 1) * size * 1.02) / 2;
    lines.forEach((line, i) => ctx.fillText(line, cx, top + i * size * 1.02));
    if (face.zone) drawZoneBadge(ctx, face.zone, cx, 34, 18);
    if (face.caption) drawCaption(ctx, face.caption, face.owner, cx, SIZE - 44, textW + 6);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A single word stamped on a transparent canvas (used by the takeover stamp). */
export function makeStampTexture(text: string, color: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.translate(256, 128);
    ctx.rotate(-0.18);
    ctx.lineWidth = 18;
    ctx.strokeStyle = color;
    roundRect(ctx, -220, -80, 440, 160, 40);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `900 104px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 6);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** "Dice Dynasty" lettering painted on the park in the middle of the board. */
export function makeLogoTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const word = (text: string, y: number, size: number, fill: string, edge: string, tilt: number) => {
      ctx.save();
      ctx.translate(512, y);
      ctx.rotate(tilt);
      ctx.font = `900 ${size}px ${FONT_STACK}`;
      ctx.lineWidth = size * 0.22;
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = edge;
      ctx.fillText(text, 0, size * 0.07);
      ctx.fillStyle = fill;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    word("Dice", 98, 128, "#ff5f8f", "#c92a5e", -0.03);
    word("Dynasty", 228, 122, "#ffbf1f", "#d48a00", -0.05);
    word("CITY TYCOON", 334, 58, "#8a5cf6", "#5b34c4", -0.04);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Pill label for floating numbers ("+12K"): white text on a coloured pill. */
export function makeLabelTexture(text: string, color: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.font = `900 72px ${FONT_STACK}`;
    const w = Math.min(372, ctx.measureText(text).width + 56);
    roundRect(ctx, 192 - w / 2, 14, w, 100, 50);
    ctx.fillStyle = PALETTE.white;
    ctx.fill();
    roundRect(ctx, 192 - w / 2 + 6, 20, w - 12, 88, 44);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = PALETTE.white;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 192, 68);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const badgeCache = new Map<Zone, CanvasTexture>();
/** Cached round zone badge (white disc, zone ring, glyph) for sprites. */
export function zoneBadgeTexture(zone: Zone): CanvasTexture {
  let t = badgeCache.get(zone);
  if (t) return t;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) drawZoneBadge(ctx, zone, 64, 64, 56);
  t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  badgeCache.set(zone, t);
  return t;
}
