import type { Cue } from "./cues";
import { coinCount, hopPitch } from "./cues";
import { jitter, midiToHz, noise, tone } from "./synth";

/** Each sound is short, bright and slightly randomised so repeats don't fatigue. */

const j = (a = 0.03): number => jitter(a);

function dice(c: Cue, d: number): void {
  // shake: a few rattly clicks, then a roll, then the land thud + tick.
  for (let i = 0; i < 7; i++) {
    noise({ dur: 0.04, gain: 0.07, filter: "bandpass", freq: 3200 * j(0.15), q: 4, delay: d + i * 0.055 + Math.random() * 0.015 });
  }
  for (let i = 0; i < 4; i++) {
    const t = d + 0.42 + i * (0.07 + i * 0.03);
    tone({ freq: 520 * j(0.1) * (1 - i * 0.08), to: 300, dur: 0.05, type: "triangle", gain: 0.11 / (1 + i * 0.5), delay: t });
  }
  tone({ freq: 190, to: 90, dur: 0.14, type: "sine", gain: 0.2, delay: d + 0.8 });
  noise({ dur: 0.05, gain: 0.08, filter: "highpass", freq: 2500, delay: d + 0.8 });
  if (c.doubles) {
    [72, 76, 79].forEach((m, i) => tone({ freq: midiToHz(m + 12), dur: 0.22, type: "triangle", gain: 0.08, delay: d + 0.88 + i * 0.06 }));
  }
}

function hop(c: Cue, d: number): void {
  const f = 392 * hopPitch(c.step ?? 0) * j(0.01);
  tone({ freq: f * 0.85, to: f * 1.1, dur: 0.11, type: "sine", gain: 0.17, delay: d });
  tone({ freq: f * 2, dur: 0.05, type: "triangle", gain: 0.04, delay: d });
}

function coinPing(freq: number, d: number, g = 0.1): void {
  tone({ freq, dur: 0.13, type: "square", gain: g * 0.45, delay: d });
  tone({ freq: freq * 1.5, dur: 0.18, type: "sine", gain: g, delay: d + 0.012 });
}

function coinGain(c: Cue, d: number): void {
  const n = coinCount(c.amount ?? 0);
  for (let i = 0; i < n; i++) {
    coinPing((1500 + (i % 3) * 140) * j(0.04), d + i * (0.05 + 0.012 * Math.random()), 0.08);
  }
  // final cha-ching
  coinPing(1976 * j(0.01), d + n * 0.055 + 0.03, 0.12);
  coinPing(2637 * j(0.01), d + n * 0.055 + 0.1, 0.12);
}

function coinPay(c: Cue, d: number): void {
  const n = Math.max(2, Math.ceil(coinCount(c.amount ?? 0) * 0.7));
  for (let i = 0; i < n; i++) {
    coinPing((1900 - i * 90) * j(0.04), d + i * 0.055, 0.07);
  }
  tone({ freq: 330 * j(0.02), to: 220, dur: 0.18, type: "triangle", gain: 0.1, delay: d + n * 0.055 });
}

function buy(_c: Cue, d: number): void {
  tone({ freq: 523 * j(0.01), dur: 0.1, type: "triangle", gain: 0.16, delay: d });
  tone({ freq: 784 * j(0.01), dur: 0.2, type: "triangle", gain: 0.16, delay: d + 0.08 });
  tone({ freq: 1568, dur: 0.25, type: "sine", gain: 0.05, delay: d + 0.08 });
  noise({ dur: 0.05, gain: 0.07, filter: "highpass", freq: 3000, delay: d });
}

function build(c: Cue, d: number): void {
  const level = Math.max(1, Math.min(4, c.level ?? 1));
  const scale = [60, 64, 67, 72, 76, 79, 84];
  const notes = Math.min(scale.length, 2 + level);
  for (let i = 0; i < notes; i++) {
    const m = scale[i] ?? 60;
    tone({ freq: midiToHz(m + 7) * j(0.005), dur: 0.16 + (i === notes - 1 ? 0.25 : 0), type: "triangle", gain: 0.13, delay: d + i * 0.07 });
  }
  // thunk of placement
  tone({ freq: 160, to: 70, dur: 0.12, type: "sine", gain: 0.2, delay: d });
  if (level >= 4) {
    // landmark: sparkly chord + shimmer
    [72, 76, 79, 84, 88].forEach((m, i) => tone({ freq: midiToHz(m + 12), dur: 0.7, type: "sine", gain: 0.06, delay: d + notes * 0.07 + i * 0.03 }));
    noise({ dur: 0.5, gain: 0.05, filter: "highpass", freq: 6000, delay: d + notes * 0.07 });
  }
}

function takeover(_c: Cue, d: number): void {
  // ka-CHUNK stamp
  tone({ freq: 140, to: 50, dur: 0.22, type: "sawtooth", gain: 0.18, delay: d });
  noise({ dur: 0.12, gain: 0.2, filter: "lowpass", freq: 1200, freqTo: 200, delay: d });
  tone({ freq: 880, dur: 0.15, type: "square", gain: 0.06, delay: d + 0.05 });
  tone({ freq: 659, dur: 0.1, type: "triangle", gain: 0.1, delay: d + 0.24 });
  tone({ freq: 988, dur: 0.3, type: "triangle", gain: 0.1, delay: d + 0.31 });
}

function fortune(_c: Cue, d: number): void {
  // card flip swish + magical glissando + bell
  noise({ dur: 0.18, gain: 0.08, filter: "bandpass", freq: 1500, freqTo: 5000, q: 2, delay: d });
  [76, 79, 83, 88, 91].forEach((m, i) => tone({ freq: midiToHz(m), dur: 0.35, type: "sine", gain: 0.09, delay: d + 0.12 + i * 0.07 }));
  tone({ freq: midiToHz(100), dur: 0.5, type: "sine", gain: 0.04, delay: d + 0.5 });
}

function snore(_c: Cue, d: number): void {
  for (let i = 0; i < 2; i++) {
    const t = d + i * 0.55;
    tone({ freq: 110, to: 85, dur: 0.38, type: "sawtooth", gain: 0.07, attack: 0.12, delay: t });
    noise({ dur: 0.35, gain: 0.06, filter: "lowpass", freq: 500, q: 2, attack: 0.15, delay: t });
    tone({ freq: 78, to: 60, dur: 0.3, type: "triangle", gain: 0.09, attack: 0.1, delay: t + 0.4 });
  }
  // little "z z z" blips
  [0, 1, 2].forEach((i) => tone({ freq: 700 + i * 120, dur: 0.12, type: "sine", gain: 0.05, delay: d + 0.2 + i * 0.18 }));
}

function jet(_c: Cue, d: number): void {
  noise({ dur: 0.65, gain: 0.16, filter: "bandpass", freq: 400, freqTo: 4200, q: 1.5, attack: 0.25, delay: d });
  tone({ freq: 220, to: 1100, dur: 0.6, type: "sawtooth", gain: 0.05, attack: 0.3, delay: d });
  tone({ freq: 1400, to: 300, dur: 0.25, type: "sine", gain: 0.06, delay: d + 0.5 });
}

function gala(_c: Cue, d: number): void {
  // brassy fanfare: G C E G(high) hold
  const seq: Array<[number, number, number]> = [[67, 0, 0.12], [72, 0.12, 0.12], [76, 0.24, 0.12], [79, 0.36, 0.5]];
  for (const [m, t, len] of seq) {
    tone({ freq: midiToHz(m), dur: len + 0.08, type: "sawtooth", gain: 0.06, delay: d + t });
    tone({ freq: midiToHz(m + 12), dur: len + 0.08, type: "square", gain: 0.03, delay: d + t });
  }
  [84, 88, 91].forEach((m, i) => tone({ freq: midiToHz(m), dur: 0.5, type: "sine", gain: 0.05, delay: d + 0.45 + i * 0.05 }));
  noise({ dur: 0.4, gain: 0.04, filter: "highpass", freq: 7000, delay: d + 0.4 });
}

function luck(_c: Cue, d: number): void {
  [88, 91, 95, 100].forEach((m, i) => tone({ freq: midiToHz(m) * j(0.003), dur: 0.22, type: "sine", gain: 0.08, delay: d + i * 0.055 }));
  tone({ freq: midiToHz(107), dur: 0.35, type: "triangle", gain: 0.04, delay: d + 0.22 });
}

function bankrupt(_c: Cue, d: number): void {
  // sad trombone: four descending wah notes
  const notes: Array<[number, number, number]> = [[58, 0, 0.32], [57, 0.34, 0.32], [56, 0.68, 0.32], [53, 1.02, 0.8]];
  for (const [m, t, len] of notes) {
    const f = midiToHz(m);
    tone({ freq: f * 1.04, to: f, dur: len, type: "sawtooth", gain: 0.07, attack: 0.04, delay: d + t });
    tone({ freq: f * 2, to: f * 1.9, dur: len, type: "square", gain: 0.015, delay: d + t });
  }
  // final wobble
  tone({ freq: midiToHz(53), to: midiToHz(50), dur: 0.5, type: "sawtooth", gain: 0.05, delay: d + 1.5 });
}

function victory(_c: Cue, d: number): void {
  const melody: Array<[number, number, number]> = [
    [72, 0, 0.14], [72, 0.15, 0.14], [72, 0.3, 0.14], [76, 0.45, 0.3],
    [74, 0.78, 0.14], [77, 0.93, 0.14], [79, 1.08, 0.7],
  ];
  for (const [m, t, len] of melody) {
    tone({ freq: midiToHz(m + 12), dur: len + 0.1, type: "triangle", gain: 0.12, delay: d + t });
    tone({ freq: midiToHz(m), dur: len + 0.1, type: "square", gain: 0.035, delay: d + t });
  }
  [60, 64, 67, 72].forEach((m, i) => tone({ freq: midiToHz(m), dur: 1.1, type: "sine", gain: 0.06, delay: d + 1.08 + i * 0.02 }));
  for (let i = 0; i < 8; i++) {
    tone({ freq: 2200 * j(0.1), dur: 0.1, type: "sine", gain: 0.04, delay: d + 1.2 + i * 0.09 });
  }
}

function release(_c: Cue, d: number): void {
  [72, 76, 79].forEach((m, i) => tone({ freq: midiToHz(m + 12), dur: 0.14, type: "triangle", gain: 0.1, delay: d + i * 0.06 }));
}

const VOICES: Record<Cue["name"], (c: Cue, delay: number) => void> = {
  dice,
  hop,
  coinGain,
  coinPay,
  buy,
  build,
  takeover,
  fortune,
  snore,
  jet,
  gala,
  luck,
  bankrupt,
  victory,
  release,
};

/** Play a game cue after `delay` seconds. Safe no-op if audio isn't unlocked. */
export function playCue(cue: Cue, delay = 0): void {
  VOICES[cue.name](cue, delay);
}

// ── UI sounds ──

export type UiSound = "click" | "hover" | "toggle";

export function playUi(kind: UiSound, on = true): void {
  switch (kind) {
    case "click":
      tone({ freq: 660 * j(0.02), to: 880, dur: 0.07, type: "triangle", gain: 0.12 });
      break;
    case "hover":
      tone({ freq: 1180 * j(0.03), dur: 0.035, type: "sine", gain: 0.035 });
      break;
    case "toggle":
      tone({ freq: on ? 700 : 520, to: on ? 1000 : 380, dur: 0.1, type: "triangle", gain: 0.12 });
      break;
  }
}
