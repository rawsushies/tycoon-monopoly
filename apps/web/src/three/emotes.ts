import { CanvasTexture, SRGBColorSpace } from "three";
import { FONT_STACK, PALETTE } from "./palette";

export type EmoteGlyph = "star" | "heart" | "!" | "!!" | "?" | "z" | "drop" | "coin";

const cache = new Map<string, CanvasTexture>();

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.48 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function heart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.75);
  ctx.bezierCurveTo(cx - s * 1.3, cy - s * 0.1, cx - s * 0.6, cy - s * 1.05, cx, cy - s * 0.4);
  ctx.bezierCurveTo(cx + s * 0.6, cy - s * 1.05, cx + s * 1.3, cy - s * 0.1, cx, cy + s * 0.75);
  ctx.closePath();
}

/**
 * Speech-bubble emote textures, drawn procedurally once and shared by every token.
 * `bubble: false` draws the glyph alone (used for the floating "Z"s).
 */
export function emoteTexture(glyph: EmoteGlyph, bubble = true): CanvasTexture {
  const key = `${glyph}:${bubble}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 128;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    if (bubble) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(64, 58, 44, 0, Math.PI * 2);
      ctx.moveTo(52, 96);
      ctx.lineTo(64, 120);
      ctx.lineTo(76, 96);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(64, 58, 41, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineJoin = "round";
    const cy = bubble ? 58 : 64;
    switch (glyph) {
      case "star":
        star(ctx, 64, cy + 2, 30);
        ctx.fillStyle = PALETTE.gold;
        ctx.fill();
        ctx.strokeStyle = PALETTE.goldDeep;
        ctx.lineWidth = 4;
        ctx.stroke();
        break;
      case "heart":
        heart(ctx, 64, cy + 2, 26);
        ctx.fillStyle = "#ff5f8f";
        ctx.fill();
        break;
      case "coin":
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath();
        ctx.arc(64, cy, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PALETTE.goldDeep;
        ctx.lineWidth = 5;
        ctx.stroke();
        break;
      case "drop":
        ctx.fillStyle = "#6fc8ff";
        ctx.beginPath();
        ctx.moveTo(64, cy - 30);
        ctx.bezierCurveTo(84, cy - 2, 88, cy + 26, 64, cy + 26);
        ctx.bezierCurveTo(40, cy + 26, 44, cy - 2, 64, cy - 30);
        ctx.fill();
        break;
      default: {
        const text = glyph === "z" ? "Z" : glyph;
        ctx.font = `900 ${glyph === "!!" ? 62 : 70}px ${FONT_STACK}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const fill = glyph === "z" ? "#8f86ff" : glyph === "?" ? "#a76bff" : "#ff4f7b";
        if (!bubble) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 12;
          ctx.strokeText(text, 64, cy + 4);
        }
        ctx.fillStyle = fill;
        ctx.fillText(text, 64, cy + 4);
      }
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

let blob: CanvasTexture | null = null;
/** Soft round contact shadow, shared by every token. */
export function blobShadowTexture(): CanvasTexture {
  if (blob) return blob;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(60,40,90,0.55)");
    g.addColorStop(0.6, "rgba(60,40,90,0.25)");
    g.addColorStop(1, "rgba(60,40,90,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  blob = new CanvasTexture(c);
  return blob;
}
