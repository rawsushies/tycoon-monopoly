import type { Cue } from "./cues";
import { chimeNotes, coinCount, hopPitch } from "./cues";
import type { Zone } from "@dd/engine";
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
  // thunk of placement + a dusty "pop" as the scaffold comes off
  tone({ freq: 160, to: 70, dur: 0.12, type: "sine", gain: 0.2, delay: d });
  noise({ dur: 0.08, gain: 0.09, filter: "lowpass", freq: 900, freqTo: 250, delay: d });
  tone({ freq: 420, to: 900, dur: 0.06, type: "sine", gain: 0.1, delay: d + notes * 0.07 + 0.05 });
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

// ── City Tycoon cues ──

/** Each zone has its own little motif (instrument + interval) so zoning is recognisable by ear. */
const ZONE_MOTIF: Record<Zone, { notes: number[]; type: OscillatorType }> = {
  residential: { notes: [67, 71, 74], type: "sine" }, // soft major arpeggio: home
  commercial: { notes: [72, 76, 79, 84], type: "triangle" }, // bright shop bell
  industrial: { notes: [48, 55], type: "square" }, // low clank
  civic: { notes: [65, 69, 72, 77], type: "triangle" }, // stately fourths
};

function zone(c: Cue, d: number): void {
  const m = ZONE_MOTIF[c.zone ?? "residential"];
  m.notes.forEach((n, i) => tone({ freq: midiToHz(n) * j(0.004), dur: 0.14, type: m.type, gain: m.type === "square" ? 0.05 : 0.12, delay: d + i * 0.06 }));
  if (c.zone === "industrial") noise({ dur: 0.06, gain: 0.08, filter: "bandpass", freq: 1800, q: 3, delay: d + 0.06 });
  // stamp of the zoning permit
  noise({ dur: 0.04, gain: 0.06, filter: "lowpass", freq: 700, delay: d });
}

function rezone(c: Cue, d: number): void {
  // a quick downward sweep (old zone out) then the new zone's motif
  tone({ freq: 900, to: 400, dur: 0.12, type: "triangle", gain: 0.08, delay: d });
  zone(c, d + 0.12);
}

function cityIncome(c: Cue, d: number): void {
  const n = chimeNotes(c.amount ?? 0);
  const scale = [76, 79, 83, 84, 88];
  for (let i = 0; i < n; i++) {
    const m = scale[i] ?? 84;
    tone({ freq: midiToHz(m) * j(0.004), dur: 0.22, type: "sine", gain: 0.09, delay: d + i * 0.05 });
    tone({ freq: midiToHz(m + 12), dur: 0.12, type: "triangle", gain: 0.025, delay: d + i * 0.05 });
  }
}

function grant(_c: Cue, d: number): void {
  // official two-note "ding-dong" then a cheerful coin
  tone({ freq: midiToHz(76), dur: 0.35, type: "sine", gain: 0.12, delay: d });
  tone({ freq: midiToHz(72), dur: 0.5, type: "sine", gain: 0.12, delay: d + 0.22 });
  coinPing(2093, d + 0.55, 0.1);
}

function smog(_c: Cue, d: number): void {
  // wheezy cough of a smokestack + a low sour buzz
  noise({ dur: 0.5, gain: 0.1, filter: "lowpass", freq: 600, freqTo: 180, attack: 0.08, delay: d + 0.3 });
  tone({ freq: midiToHz(46), dur: 0.45, type: "sawtooth", gain: 0.05, delay: d + 0.35 });
  tone({ freq: midiToHz(47), dur: 0.45, type: "sawtooth", gain: 0.04, delay: d + 0.35 });
}

function festival(_c: Cue, d: number): void {
  // party horn + confetti sparkle
  tone({ freq: 520, to: 780, dur: 0.18, type: "sawtooth", gain: 0.05, delay: d + 0.3 });
  [72, 76, 79, 76, 84].forEach((m, i) => tone({ freq: midiToHz(m), dur: 0.12, type: "triangle", gain: 0.1, delay: d + 0.45 + i * 0.08 }));
  for (let i = 0; i < 6; i++) tone({ freq: 2400 * j(0.15), dur: 0.06, type: "sine", gain: 0.03, delay: d + 0.5 + i * 0.07 });
}

function boom(_c: Cue, d: number): void {
  tone({ freq: 200, to: 900, dur: 0.35, type: "triangle", gain: 0.08, delay: d + 0.3 });
  cityIncome({ name: "cityIncome", amount: 1e7 }, d + 0.6);
}

function district(_c: Cue, d: number): void {
  [60, 67, 72, 76].forEach((m, i) => tone({ freq: midiToHz(m + 12), dur: 0.3, type: "triangle", gain: 0.11, delay: d + i * 0.09 }));
  tone({ freq: midiToHz(48), dur: 0.6, type: "sine", gain: 0.12, delay: d + 0.27 });
}

function hub(_c: Cue, d: number): void {
  district({ name: "district" }, d);
  [79, 84, 88].forEach((m, i) => tone({ freq: midiToHz(m + 12), dur: 0.4, type: "sine", gain: 0.07, delay: d + 0.45 + i * 0.07 }));
  noise({ dur: 0.3, gain: 0.03, filter: "highpass", freq: 6000, delay: d + 0.45 });
}

function metroNear(_c: Cue, d: number): void {
  // rising tension: a swelling fifth and a ticking clock
  tone({ freq: midiToHz(55), to: midiToHz(62), dur: 0.9, type: "sawtooth", gain: 0.04, attack: 0.4, delay: d });
  tone({ freq: midiToHz(62), to: midiToHz(67), dur: 0.9, type: "triangle", gain: 0.07, attack: 0.4, delay: d });
  for (let i = 0; i < 4; i++) tone({ freq: 1800, dur: 0.03, type: "square", gain: 0.03, delay: d + 0.2 + i * 0.2 });
}

function metroWin(c: Cue, d: number): void {
  // skyline arpeggio up into the regular victory fanfare
  [48, 55, 60, 64, 67, 72].forEach((m, i) => tone({ freq: midiToHz(m), dur: 0.25, type: "triangle", gain: 0.09, delay: d + i * 0.06 }));
  victory(c, d + 0.4);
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
  zone,
  rezone,
  cityIncome,
  grant,
  smog,
  festival,
  boom,
  district,
  hub,
  metroNear,
  metroWin,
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
