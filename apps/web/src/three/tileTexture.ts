import { CanvasTexture, SRGBColorSpace } from "three";
import { FONT_STACK, PALETTE, tint } from "./palette";

export interface TileFace {
  name: string;
  /** Group colour (cities) or accent colour for special tiles. */
  accent: string;
  /** Short caption under the name: "Buy 300K", "Toll 1.2M", "Draw a card". */
  caption: string;
  owner: string | null;
  corner: boolean;
}

const SIZE = 256;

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
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new CanvasTexture(canvas);

  ctx.fillStyle = face.owner ? tint(face.owner, 0.82) : PALETTE.tile;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // The back ~45% is a soft "lot" in the accent colour where buildings / props stand.
  const lotH = 112;
  roundRect(ctx, 14, 14, SIZE - 28, lotH, 30);
  ctx.fillStyle = tint(face.accent, face.owner ? 0.35 : 0.5);
  ctx.fill();
  roundRect(ctx, 14, 14, SIZE - 28, 22, 11);
  ctx.fillStyle = face.accent;
  ctx.fill();

  if (face.owner) {
    ctx.lineWidth = 14;
    ctx.strokeStyle = face.owner;
    roundRect(ctx, 7, 7, SIZE - 14, SIZE - 14, 34);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 40px ${FONT_STACK}`;
  const lines = wrap(ctx, face.name, SIZE - 36);
  const size = fitFont(ctx, lines, SIZE - 36, lines.length > 1 ? 36 : 42);
  ctx.fillStyle = PALETTE.ink;
  const nameTop = lotH + 14 + (lines.length > 1 ? size * 0.75 : size * 0.95);
  lines.forEach((line, i) => ctx.fillText(line, SIZE / 2, nameTop + i * size * 1.02));

  if (face.caption) {
    const pillY = SIZE - 44;
    ctx.font = `800 30px ${FONT_STACK}`;
    const w = Math.min(SIZE - 32, ctx.measureText(face.caption).width + 30);
    roundRect(ctx, SIZE / 2 - w / 2, pillY - 19, w, 38, 19);
    ctx.fillStyle = face.owner ?? tint(PALETTE.ink, 0.86);
    ctx.fill();
    ctx.fillStyle = face.owner ? PALETTE.white : PALETTE.ink;
    ctx.fillText(face.caption, SIZE / 2, pillY + 1);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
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
    word("Dice", 120, 150, "#ff5f8f", "#c92a5e", -0.03);
    word("Dynasty", 270, 140, "#ffbf1f", "#d48a00", -0.05);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
