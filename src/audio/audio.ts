/**
 * OVERCLOCK audio engine. Every sound is synthesized at runtime with WebAudio
 * (oscillators, a cached noise buffer, filters and envelopes). No audio files.
 * Importing this module touches nothing global; without an AudioContext every
 * call is a no-op.
 */

export type Cue =
  | "click" | "hover" | "place" | "remove" | "apply" | "reject"
  | "taskAccept" | "taskComplete" | "researchComplete" | "phaseComplete"
  | "warning" | "critical" | "shutdown"
  | "benchmarkStart" | "benchmarkPass" | "benchmarkFail"
  | "achievement" | "pulse" | "relay" | "boost" | "typewriter"
  | "transistorReveal" | "yearChange" | "cash";

export interface AudioVolumes {
  master: number;
  music: number;
  ui: number;
  machinery: number;
  alerts: number;
}

type Bus = "music" | "ui" | "machinery" | "alerts";

const CUE_BUS: Record<Cue, Bus> = {
  click: "ui", hover: "ui", place: "ui", remove: "ui", apply: "ui", reject: "ui",
  taskAccept: "ui", taskComplete: "ui", researchComplete: "ui", phaseComplete: "ui",
  warning: "alerts", critical: "alerts", shutdown: "alerts",
  benchmarkStart: "ui", benchmarkPass: "ui", benchmarkFail: "ui",
  achievement: "ui", pulse: "ui", relay: "ui", boost: "ui", typewriter: "ui",
  transistorReveal: "ui", yearChange: "ui", cash: "ui",
};

const THROTTLE_MS: Partial<Record<Cue, number>> = { hover: 40, typewriter: 35 };
const DEFAULT_THROTTLE_MS = 60;

const DEFAULT_VOLUMES: AudioVolumes = { master: 0.8, music: 0.35, ui: 0.7, machinery: 0.4, alerts: 0.8 };
const BUS_NAMES: Bus[] = ["music", "ui", "machinery", "alerts"];
const RAMP_TC = 0.02; // setTargetAtTime time constant, roughly 50ms to settle

const CHORD_LEN = 8;        // seconds per chord
const RELEASE = 3;          // pad release tail in seconds
const SCHEDULE_AHEAD = 1.0; // seconds of audio scheduled beyond "now"
const LOOKAHEAD_MS = 200;

// MIDI note sets. Tube era is minor/modal; transistor era is major-ish.
const CHORDS_TUBE: number[][] = [
  [50, 57, 62, 65], // Dm
  [46, 53, 58, 62], // Bb
  [43, 50, 55, 58], // Gm
  [45, 52, 57, 61], // A (C#)
];
const CHORDS_TRANSISTOR: number[][] = [
  [50, 57, 62, 66], // D
  [46, 53, 58, 62], // Bb
  [43, 50, 55, 59], // G
  [45, 52, 57, 61], // A
];

type AudioCtor = new () => AudioContext;

function audioContextCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** Shared synthesis context. */
interface Env {
  ctx: AudioContext;
  noise: AudioBuffer;
  fx: AudioNode; // echo/reverb send input
}

type Player = (env: Env, out: AudioNode, t: number) => void;

/** Fast attack, exponential decay ending at t + dur. */
function envelope(param: AudioParam, t: number, peak: number, attack: number, dur: number): void {
  const a = Math.max(attack, 0.002);
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
  param.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.005));
}

/** Disconnect a one-shot source's nodes once it has finished. */
function cleanupOnEnd(src: AudioScheduledSourceNode, nodes: AudioNode[]): void {
  src.onended = () => {
    for (const n of nodes) n.disconnect();
  };
}

interface ToneOpts {
  wave?: OscillatorType;
  freq: number;
  freqEnd?: number;
  detune?: number;
  peak: number;
  dur: number;
  attack?: number;
  lp?: number;
  lpEnd?: number;
  wet?: number;
}

function tone(env: Env, out: AudioNode, t: number, o: ToneOpts): void {
  const { ctx } = env;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const nodes: AudioNode[] = [osc, amp];

  osc.type = o.wave ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);
  osc.detune.value = o.detune ?? 0;

  if (o.lp !== undefined) {
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(o.lp, t);
    if (o.lpEnd !== undefined) lp.frequency.exponentialRampToValueAtTime(o.lpEnd, t + o.dur);
    osc.connect(lp);
    lp.connect(amp);
    nodes.push(lp);
  } else {
    osc.connect(amp);
  }

  envelope(amp.gain, t, o.peak, o.attack ?? 0.005, o.dur);
  amp.connect(out);
  if (o.wet) {
    const send = ctx.createGain();
    send.gain.value = o.wet;
    amp.connect(send);
    send.connect(env.fx);
    nodes.push(send);
  }

  osc.start(t);
  osc.stop(t + o.dur + 0.05);
  cleanupOnEnd(osc, nodes);
}

interface HissOpts {
  filter: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  peak: number;
  dur: number;
  attack?: number;
}

/** Filtered noise burst from the cached noise buffer. */
function hiss(env: Env, out: AudioNode, t: number, o: HissOpts): void {
  const { ctx } = env;
  const src = ctx.createBufferSource();
  src.buffer = env.noise;
  src.loop = true;

  const f = ctx.createBiquadFilter();
  f.type = o.filter;
  f.Q.value = o.q ?? 0.7;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);

  const amp = ctx.createGain();
  src.connect(f);
  f.connect(amp);
  amp.connect(out);
  envelope(amp.gain, t, o.peak, o.attack ?? 0.002, o.dur);

  src.start(t, Math.random() * 0.9);
  src.stop(t + o.dur + 0.05);
  cleanupOnEnd(src, [src, f, amp]);
}

/** Short bakelite-style relay contact clack. */
function relayClick(env: Env, out: AudioNode, t: number, amp: number): void {
  hiss(env, out, t, { filter: "bandpass", freq: 3000, q: 2.5, peak: 0.18 * amp, dur: 0.012, attack: 0.001 });
  tone(env, out, t, { wave: "square", freq: 1300, peak: 0.05 * amp, dur: 0.015, attack: 0.001, lp: 2500 });
}

function clickSound(env: Env, out: AudioNode, t: number, scale: number): void {
  hiss(env, out, t, { filter: "bandpass", freq: 2200, q: 1.4, peak: 0.22 * scale, dur: 0.015, attack: 0.001 });
  tone(env, out, t, { freq: 1800, peak: 0.06 * scale, dur: 0.012, attack: 0.001 });
}

/** Inharmonic bell: fundamental plus the partials of a struck bar. */
function bell(env: Env, out: AudioNode, t: number, freq: number, peak: number, dur: number): void {
  tone(env, out, t, { freq, peak, dur, attack: 0.002, wet: 0.35 });
  tone(env, out, t, { freq: freq * 2.76, peak: peak * 0.25, dur: dur * 0.45, attack: 0.002 });
  tone(env, out, t, { freq: freq * 5.4, peak: peak * 0.08, dur: dur * 0.2, attack: 0.002 });
}

/** Warm sine plus slightly detuned triangle, with a little echo. */
function chime(env: Env, out: AudioNode, t: number, freq: number, peak: number, dur: number): void {
  tone(env, out, t, { freq, peak, dur, attack: 0.012, wet: 0.45 });
  tone(env, out, t, { wave: "triangle", freq, detune: 4, peak: peak * 0.5, dur: dur * 0.8, attack: 0.02, wet: 0.3 });
}

/** Mysterious detuned pair used by the research cue. */
function shimmer(env: Env, out: AudioNode, t: number, freq: number, peak: number, dur: number): void {
  tone(env, out, t, { freq, detune: -7, peak, dur, attack: 0.03, wet: 0.6 });
  tone(env, out, t, { wave: "triangle", freq, detune: 7, peak: peak * 0.7, dur: dur * 0.9, attack: 0.04, wet: 0.6 });
}

const CUE_PLAYERS: Record<Cue, Player> = {
  click: (e, o, t) => clickSound(e, o, t, 1),

  hover: (e, o, t) => {
    hiss(e, o, t, { filter: "highpass", freq: 7000, peak: 0.035, dur: 0.006, attack: 0.001 });
    tone(e, o, t, { freq: 3400, peak: 0.02, dur: 0.012, attack: 0.001 });
  },

  place: (e, o, t) => {
    tone(e, o, t, { freq: 90, freqEnd: 45, peak: 0.25, dur: 0.2, attack: 0.002 });
    hiss(e, o, t, { filter: "lowpass", freq: 1400, peak: 0.12, dur: 0.03, attack: 0.001 });
  },

  remove: (e, o, t) => {
    // Slow onset then a fast cut, so it reads as the "reversed" clunk.
    tone(e, o, t, { freq: 70, freqEnd: 110, peak: 0.14, dur: 0.18, attack: 0.06 });
    hiss(e, o, t, { filter: "bandpass", freq: 900, peak: 0.06, dur: 0.1, attack: 0.05 });
  },

  apply: (e, o, t) => {
    for (const d of [0, 0.05, 0.1, 0.16]) relayClick(e, o, t + d, 0.9);
    tone(e, o, t + 0.2, { wave: "sawtooth", freq: 110, freqEnd: 220, peak: 0.09, dur: 1.2, attack: 0.6, lp: 500, lpEnd: 900 });
  },

  reject: (e, o, t) => {
    for (const d of [0, 0.18]) {
      tone(e, o, t + d, { wave: "square", freq: 110, peak: 0.13, dur: 0.14, attack: 0.006, lp: 500 });
    }
  },

  relay: (e, o, t) => relayClick(e, o, t, 1.2),

  taskAccept: (e, o, t) => {
    for (let i = 0; i < 3; i++) {
      hiss(e, o, t + i * 0.06, { filter: "bandpass", freq: 1800, q: 3, peak: 0.12, dur: 0.012, attack: 0.002 });
    }
    bell(e, o, t + 0.2, 1046.5, 0.14, 0.9);
  },

  taskComplete: (e, o, t) => {
    [523.25, 659.25, 783.99].forEach((f, i) => chime(e, o, t + i * 0.11, f, 0.14, 1.0));
  },

  phaseComplete: (e, o, t) => {
    chime(e, o, t, 659.25, 0.14, 0.8);
    chime(e, o, t + 0.13, 987.77, 0.15, 1.0);
  },

  researchComplete: (e, o, t) => {
    [220, 329.63, 440, 659.25].forEach((f, i) => {
      const s = t + i * 0.13;
      shimmer(e, o, s, f, 0.12, 1.6);
      tone(e, o, s, { freq: f * 1.5, peak: 0.04, dur: 1.4, attack: 0.05, wet: 0.5 });
    });
  },

  cash: (e, o, t) => {
    hiss(e, o, t, { filter: "bandpass", freq: 3000, q: 1.2, peak: 0.1, dur: 0.02, attack: 0.002 });
    bell(e, o, t + 0.04, 2637, 0.1, 0.6);
    bell(e, o, t + 0.1, 3136, 0.06, 0.5);
  },

  warning: (e, o, t) => {
    tone(e, o, t, { wave: "triangle", freq: 660, peak: 0.16, dur: 0.18, attack: 0.01 });
    tone(e, o, t + 0.22, { wave: "triangle", freq: 550, peak: 0.16, dur: 0.26, attack: 0.01 });
  },

  critical: (e, o, t) => {
    for (let i = 0; i < 3; i++) {
      tone(e, o, t + i * 0.24, { wave: "square", freq: 880, freqEnd: 660, peak: 0.1, dur: 0.18, attack: 0.005, lp: 2000 });
    }
  },

  shutdown: (e, o, t) => {
    tone(e, o, t, { wave: "sawtooth", freq: 400, freqEnd: 40, peak: 0.2, dur: 0.8, attack: 0.01, lp: 2000, lpEnd: 200 });
    for (let i = 0; i < 14; i++) {
      hiss(e, o, t + 0.15 + Math.random() * 0.6, { filter: "highpass", freq: 1500, peak: 0.07, dur: 0.008, attack: 0.002 });
    }
  },

  benchmarkStart: (e, o, t) => {
    tone(e, o, t, { freq: 200, freqEnd: 1000, peak: 0.14, dur: 0.5, attack: 0.05, wet: 0.3 });
    clickSound(e, o, t + 0.5, 0.8);
  },

  benchmarkPass: (e, o, t) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chime(e, o, t + i * 0.1, f, 0.14, i === 3 ? 1.4 : 0.5));
  },

  benchmarkFail: (e, o, t) => {
    [440, 349.23, 293.66].forEach((f, i) => {
      tone(e, o, t + i * 0.18, { wave: "triangle", freq: f, peak: 0.14, dur: 0.4, attack: 0.01, lp: 1200, wet: 0.2 });
    });
  },

  achievement: (e, o, t) => {
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => bell(e, o, t + i * 0.07, f, 0.11, 0.9));
  },

  pulse: (e, o, t) => {
    tone(e, o, t, { freq: 1200, freqEnd: 900, peak: 0.2, dur: 0.35, attack: 0.003, wet: 0.8 });
    tone(e, o, t + 0.32, { freq: 1200, freqEnd: 900, peak: 0.08, dur: 0.3, attack: 0.003 });
    tone(e, o, t + 0.64, { freq: 1200, freqEnd: 900, peak: 0.04, dur: 0.3, attack: 0.003 });
  },

  boost: (e, o, t) => {
    hiss(e, o, t, { filter: "bandpass", freq: 300, freqEnd: 3000, q: 1.2, peak: 0.2, dur: 1.3, attack: 1.0 });
    tone(e, o, t, { wave: "sawtooth", freq: 150, freqEnd: 450, peak: 0.05, dur: 1.2, attack: 0.9, lp: 900, lpEnd: 2500 });
  },

  typewriter: (e, o, t) => {
    hiss(e, o, t, { filter: "bandpass", freq: 2400, q: 2, peak: 0.09, dur: 0.014, attack: 0.002 });
    tone(e, o, t, { freq: 1100 * (0.95 + Math.random() * 0.1), peak: 0.03, dur: 0.012, attack: 0.002 });
  },

  yearChange: (e, o, t) => {
    const base = 80;
    // [frequency ratio, peak, duration]: inharmonic gong partials.
    const partials: [number, number, number][] = [
      [1, 0.2, 3.2],
      [2.76, 0.12, 2.4],
      [5.4, 0.06, 1.6],
      [8.93, 0.03, 0.9],
    ];
    for (const [ratio, peak, dur] of partials) {
      tone(e, o, t, { freq: base * ratio, peak, dur, attack: 0.008, wet: 0.4 });
    }
    hiss(e, o, t, { filter: "bandpass", freq: 400, peak: 0.06, dur: 0.05, attack: 0.002 });
  },

  transistorReveal: (e, o, t) => {
    // Rising drone and noise over ~4.5s, then a crystalline chord.
    tone(e, o, t, { wave: "sawtooth", freq: 55, peak: 0.1, dur: 6, attack: 3, lp: 200, lpEnd: 900 });
    tone(e, o, t, { wave: "sine", freq: 110, peak: 0.12, dur: 6, attack: 3.5 });
    tone(e, o, t, { wave: "triangle", freq: 82.4, peak: 0.08, dur: 6, attack: 3, lp: 150, lpEnd: 700 });
    hiss(e, o, t, { filter: "bandpass", freq: 400, freqEnd: 4000, q: 0.9, peak: 0.09, dur: 4.8, attack: 4 });
    const c = t + 4.6;
    [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((f) => bell(e, o, c, f, 0.07, 2.6));
    hiss(e, o, c, { filter: "highpass", freq: 6000, peak: 0.04, dur: 0.4, attack: 0.005 });
  },
};

/** Sustained pad/bass note with a per-note lowpass; nodes are released when it ends. */
function padNote(
  env: Env, out: AudioNode, t: number, freq: number, dur: number,
  peak: number, attack: number, lp: number, wave: OscillatorType, detunes: number[],
): void {
  const { ctx } = env;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lp;
  filter.Q.value = 0.4;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(peak, t + attack);
  amp.gain.setValueAtTime(peak, t + dur - RELEASE);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  filter.connect(amp);
  amp.connect(out);

  const nodes: AudioNode[] = [filter, amp];
  let alive = detunes.length;
  for (const det of detunes) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = freq;
    osc.detune.value = det;
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + dur + 0.05);
    osc.onended = () => {
      alive -= 1;
      if (alive === 0) for (const n of nodes) n.disconnect();
    };
    nodes.push(osc);
  }
}

/** Sparse music-box / vibraphone note. */
function vibe(env: Env, out: AudioNode, t: number, freq: number, peak: number): void {
  tone(env, out, t, { freq, peak, dur: 2.8, attack: 0.006 });
  tone(env, out, t, { freq: freq * 4, peak: peak * 0.12, dur: 0.9, attack: 0.006 });
}

/** What a hall sounds like: its chords, the pad they are played on, and what happens on top of them. */
export type AudioEra = "tube" | "transistor" | "personal" | "datacentre" | "training" | "quantum";
interface Score {
  chords: number[][];
  len: number; // seconds per chord
  pad: { wave: OscillatorType; lp: number; peak: number; attack: number; detunes: number[] };
  bass: number; // peak of the low note under the chord
  top: number; // peak of the high one above it
  /** Notes laid over one chord; without it the sparse vibraphone of the first hall plays. */
  over?: (env: Env, out: AudioNode, t: number, chord: number[], len: number, turn: number) => void;
  bed: { hum: number; buzz: number; fan: number; air: number }; // machinery, relative to the tube hall; `air` shifts the pitch of the fans
}
const TUBE_BED = { hum: 1, buzz: 1, fan: 1, air: 1 };

const SCORES: Record<AudioEra, Score> = {
  tube: { chords: CHORDS_TUBE, len: CHORD_LEN, pad: { wave: "triangle", lp: 900, peak: 0.035, attack: 2.5, detunes: [-6, 6] }, bass: 0.12, top: 0, bed: TUBE_BED },
  transistor: { chords: CHORDS_TRANSISTOR, len: CHORD_LEN, pad: { wave: "triangle", lp: 2600, peak: 0.035, attack: 2.5, detunes: [-6, 6] }, bass: 0.12, top: 0.02, bed: TUBE_BED },
  // 1975: one oscillator, one filter, and a sequencer that somebody soldered together last night
  personal: {
    chords: [[52, 59, 62, 67], [48, 55, 60, 64], [43, 55, 59, 62], [50, 57, 62, 66]], len: 7.68,
    pad: { wave: "sawtooth", lp: 620, peak: 0.021, attack: 2, detunes: [-8, 5] }, bass: 0.1, top: 0, bed: { hum: 0.25, buzz: 0.2, fan: 0.7, air: 1.6 },
    over: (env, out, t, chord, len, turn) => {
      const steps = 32, dt = len / steps, up = [0, 1, 2, 3, 2, 1], open = 700 + 900 * (0.5 - 0.5 * Math.cos((turn / 8) * Math.PI * 2));
      for (let i = 0; i < steps; i++) {
        if (i % 8 === 7 || (turn % 4 === 3 && i > 23)) continue; // room to breathe
        const note = chord[up[i % up.length]] + (i % 16 > 7 ? 24 : 12);
        tone(env, out, t + i * dt, { wave: "square", freq: mtof(note), peak: i % 4 ? 0.016 : 0.024, dur: 0.24, attack: 0.004, lp: open, lpEnd: 320 });
      }
    },
  },
  // 1996: a hall full of air, and somewhere in it one light that answers
  datacentre: {
    chords: [[42, 54, 57, 61], [38, 50, 57, 61], [45, 52, 57, 64], [40, 52, 56, 59]], len: 9,
    pad: { wave: "sine", lp: 1500, peak: 0.036, attack: 3.4, detunes: [-4, 4] }, bass: 0.12, top: 0.012, bed: { hum: 0.4, buzz: 0.15, fan: 1.9, air: 2 },
    over: (env, out, t, chord, len, turn) => {
      for (let i = 0; i < 6; i++) {
        const at = t + (i * len) / 6, note = chord[(i * 2 + turn) % chord.length] + 24;
        [1, 0.42, 0.17].forEach((k, echo) => tone(env, out, at + echo * 0.375, { freq: mtof(note), peak: 0.036 * k, dur: 0.7, attack: 0.012 }));
        tone(env, out, at, { freq: mtof(chord[0]), peak: 0.05, dur: 0.5, attack: 0.02, lp: 160 });
      }
    },
  },
  // 2018: four voices, each with its own pace, and nobody starts the next bar before the last one is there
  training: {
    chords: [[43, 55, 62, 66], [47, 54, 62, 69], [40, 55, 59, 66], [45, 57, 61, 64]], len: 8,
    pad: { wave: "triangle", lp: 2100, peak: 0.024, attack: 2.2, detunes: [-7, 0, 7] }, bass: 0.11, top: 0.014, bed: { hum: 0.7, buzz: 0.15, fan: 0.55, air: 0.7 },
    over: (env, out, t, chord, len, turn) => {
      const bar = len / 2, runs = [7, 5, 6, 4];
      for (let b = 0; b < 2; b++) {
        const at = t + b * bar;
        runs.forEach((n, v) => { const span = bar * (0.62 + 0.09 * ((v + turn + b) % 4)); for (let i = 0; i < n; i++) tone(env, out, at + (i * span) / n, { wave: "triangle", freq: mtof(chord[v] + 12 + (i % 3 === 2 ? 12 : 0)), peak: i ? 0.015 : 0.02, dur: 0.42, attack: 0.005, lp: 2600 }); });
        for (const m of chord) tone(env, out, at, { freq: mtof(m + 24), peak: 0.011, dur: 1.6, attack: 0.004 });
      }
    },
  },
  // 2048: tones that start together, drift apart by a hair, and are gone before you can be sure
  quantum: {
    chords: [[45, 52, 59, 64], [41, 52, 57, 64], [38, 50, 57, 64], [40, 47, 57, 62]], len: 11,
    pad: { wave: "sine", lp: 1100, peak: 0.034, attack: 4.4, detunes: [-3, 3] }, bass: 0.1, top: 0.008, bed: { hum: 0.12, buzz: 0, fan: 0.12, air: 0.6 },
    over: (env, out, t, chord, len, turn) => {
      for (let i = 0; i < 5; i++) {
        const at = t + ((i + ((turn * 0.37) % 1) * 0.6) * len) / 5, f = mtof(chord[(i * 3 + turn) % chord.length] + 24), dur = 3.4 - (i % 3) * 0.7;
        tone(env, out, at, { freq: f, peak: 0.026, dur, attack: 0.02 }); tone(env, out, at, { freq: f * 1.0035, peak: 0.022, dur, attack: 0.02 });
        if (i % 2) tone(env, out, at + 0.02, { freq: f * 2.76, peak: 0.005, dur: dur * 0.5, attack: 0.01 });
      }
    },
  },
};

/** One chord of a score with everything that belongs to it. */
function playChord(env: Env, out: AudioNode, t: number, score: Score, turn: number): number[] {
  const chord = score.chords[turn % score.chords.length], dur = score.len + RELEASE;
  for (const m of chord) padNote(env, out, t, mtof(m), dur, score.pad.peak, score.pad.attack, score.pad.lp, score.pad.wave, score.pad.detunes);
  padNote(env, out, t, mtof(chord[0] - 12), dur, score.bass, 1.2, 400, "sine", [0]);
  if (score.top) padNote(env, out, t, mtof(chord[chord.length - 1] + 12), dur, score.top, 3, 4000, "sine", [0]);
  score.over?.(env, out, t, chord, score.len, turn);
  return chord;
}

/** A stretch of an era's music as samples, for tools/music.mjs. */
export async function renderTheme(era: AudioEra, seconds: number): Promise<Float32Array> {
  const rate = 22050, ctx = new OfflineAudioContext(1, seconds * rate, rate), env: Env = { ctx: ctx as unknown as AudioContext, noise: makeNoise(ctx as unknown as AudioContext), fx: ctx.createGain() }, score = SCORES[era];
  for (let t = 0.05, turn = 0; t < seconds; t += score.len, turn++) playChord(env, ctx.destination, t, score, turn);
  return (await ctx.startRendering()).getChannelData(0);
}

interface Bed {
  hum: GainNode;
  buzz: GainNode;
  buzzNoise: GainNode;
  fan: GainNode;
  fanFilter: BiquadFilterNode;
}

/** Persistent machinery ambience: mains hum, tube buzz, fan air. */
function buildBed(env: Env, out: AudioNode): Bed {
  const { ctx } = env;

  const hum = ctx.createGain();
  hum.gain.value = 0;
  hum.connect(out);
  [1, 0.5, 0.25, 0.12].forEach((amp, i) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 60 * (i + 1);
    const g = ctx.createGain();
    g.gain.value = amp;
    osc.connect(g);
    g.connect(hum);
    osc.start();
  });

  const buzzOsc = ctx.createOscillator();
  buzzOsc.type = "sawtooth";
  buzzOsc.frequency.value = 120;
  const buzzLp = ctx.createBiquadFilter();
  buzzLp.type = "lowpass";
  buzzLp.frequency.value = 450;
  const buzz = ctx.createGain();
  buzz.gain.value = 0;
  buzzOsc.connect(buzzLp);
  buzzLp.connect(buzz);
  buzz.connect(out);
  buzzOsc.start();

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = env.noise;
  noiseSrc.loop = true;

  const buzzBp = ctx.createBiquadFilter();
  buzzBp.type = "bandpass";
  buzzBp.frequency.value = 1400;
  buzzBp.Q.value = 2;
  const buzzNoise = ctx.createGain();
  buzzNoise.gain.value = 0;
  noiseSrc.connect(buzzBp);
  buzzBp.connect(buzzNoise);
  buzzNoise.connect(out);

  const fanFilter = ctx.createBiquadFilter();
  fanFilter.type = "bandpass";
  fanFilter.frequency.value = 300;
  fanFilter.Q.value = 0.8;
  const fan = ctx.createGain();
  fan.gain.value = 0;
  noiseSrc.connect(fanFilter);
  fanFilter.connect(fan);
  fan.connect(out);
  noiseSrc.start();

  return { hum, buzz, buzzNoise, fan, fanFilter };
}

export class AudioService {
  private env: Env | null = null;
  private mix: { master: GainNode; buses: Record<Bus, GainNode> } | null = null;
  private bed: Bed | null = null;
  private volumes: AudioVolumes = { ...DEFAULT_VOLUMES };
  private machState = { load: 0, heat: 0, modules: 0 };
  private lastPlayed: Partial<Record<Cue, number>> = {};

  private era: AudioEra = "tube";
  private musicWanted = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextChordTime = 0;
  private nextVibeTime = 0;
  private chordIndex = 0;
  private lastChord: number[] = CHORDS_TUBE[0];

  get ready(): boolean {
    return this.env !== null;
  }

  init(): void {
    if (this.env) return;
    const Ctor = audioContextCtor();
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      const noise = makeNoise(ctx);

      const master = ctx.createGain();
      master.gain.value = this.volumes.master;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 10;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;
      master.connect(comp);
      comp.connect(ctx.destination);

      const mk = (vol: number): GainNode => {
        const g = ctx.createGain();
        g.gain.value = vol;
        g.connect(master);
        return g;
      };
      const buses: Record<Bus, GainNode> = {
        music: mk(this.volumes.music),
        ui: mk(this.volumes.ui),
        machinery: mk(this.volumes.machinery),
        alerts: mk(this.volumes.alerts),
      };

      // Echo send shared by ui cues: delay with damped feedback.
      const fxIn = ctx.createGain();
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.23;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.35;
      const damp = ctx.createBiquadFilter();
      damp.type = "lowpass";
      damp.frequency.value = 2800;
      const fxOut = ctx.createGain();
      fxOut.gain.value = 0.6;
      fxIn.connect(delay);
      delay.connect(damp);
      damp.connect(feedback);
      feedback.connect(delay);
      damp.connect(fxOut);
      fxOut.connect(buses.ui);

      const env: Env = { ctx, noise, fx: fxIn };
      this.bed = buildBed(env, buses.machinery);
      this.mix = { master, buses };
      this.env = env;
      this.applyMachinery();

      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      if (this.musicWanted) this.startMusic();
    } catch {
      this.env = null;
      this.mix = null;
      this.bed = null;
    }
  }

  setVolumes(v: AudioVolumes): void {
    this.volumes = {
      master: clamp01(v.master),
      music: clamp01(v.music),
      ui: clamp01(v.ui),
      machinery: clamp01(v.machinery),
      alerts: clamp01(v.alerts),
    };
    if (!this.env || !this.mix) return;
    const now = this.env.ctx.currentTime;
    this.mix.master.gain.setTargetAtTime(this.volumes.master, now, RAMP_TC);
    for (const name of BUS_NAMES) {
      this.mix.buses[name].gain.setTargetAtTime(this.volumes[name], now, RAMP_TC);
    }
  }

  play(cue: Cue): void {
    if (!this.env || !this.mix) return;
    const now = Date.now();
    const last = this.lastPlayed[cue];
    if (last !== undefined && now - last < (THROTTLE_MS[cue] ?? DEFAULT_THROTTLE_MS)) return;
    this.lastPlayed[cue] = now;
    try {
      const { env, mix } = this;
      CUE_PLAYERS[cue](env, mix.buses[CUE_BUS[cue]], env.ctx.currentTime + 0.005);
    } catch {
      // Audio must never break the game.
    }
  }

  setMachinery(load: number, heat: number, moduleCount: number): void {
    this.machState = {
      load: clamp01(load),
      heat: clamp01(heat),
      modules: Number.isFinite(moduleCount) ? Math.max(0, moduleCount) : 0,
    };
    this.applyMachinery();
  }

  private applyMachinery(): void {
    if (!this.env || !this.bed) return;
    const now = this.env.ctx.currentTime;
    const { load, heat, modules } = this.machState;
    const mod = modules <= 0 ? 0 : Math.min(modules, 20) / 20;
    const b = this.bed, hall = SCORES[this.era].bed;
    b.hum.gain.setTargetAtTime(0.04 * mod * hall.hum, now, 0.3);
    b.buzz.gain.setTargetAtTime((0.004 + 0.03 * load) * mod * hall.buzz, now, 0.3);
    b.buzzNoise.gain.setTargetAtTime(0.02 * load * mod * hall.buzz, now, 0.3);
    b.fan.gain.setTargetAtTime((0.01 + 0.05 * heat) * mod * hall.fan, now, 0.5);
    b.fanFilter.frequency.setTargetAtTime((300 + 700 * heat) * hall.air, now, 0.5);
  }

  startMusic(): void {
    this.musicWanted = true;
    if (!this.env || this.musicTimer !== null) return;
    this.nextChordTime = this.env.ctx.currentTime + 0.1;
    this.nextVibeTime = this.nextChordTime + 1.0;
    this.musicTimer = setInterval(() => this.tick(), LOOKAHEAD_MS);
    this.tick();
  }

  stopMusic(): void {
    this.musicWanted = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  setEra(era: AudioEra): void {
    this.era = era;
    this.applyMachinery();
  }

  suspend(): void {
    try {
      void this.env?.ctx.suspend().catch(() => undefined);
    } catch {
      // ignore
    }
  }

  resume(): void {
    try {
      void this.env?.ctx.resume().catch(() => undefined);
    } catch {
      // ignore
    }
  }

  private tick(): void {
    if (!this.env || !this.mix) return;
    const { env } = this;
    const out = this.mix.buses.music;
    const now = env.ctx.currentTime;
    const horizon = now + SCHEDULE_AHEAD;

    if (this.nextChordTime < now) this.nextChordTime = now + 0.05;
    while (this.nextChordTime < horizon) {
      const score = SCORES[this.era];
      this.lastChord = playChord(env, out, this.nextChordTime, score, this.chordIndex++);
      this.nextChordTime += score.len;
    }

    if (this.nextVibeTime < now) this.nextVibeTime = now + 0.5;
    while (this.nextVibeTime < horizon) {
      if (!SCORES[this.era].over && Math.random() < 0.5) {
        const c = this.lastChord;
        const pool = [...c.map((m) => m + 12), c[0] + 26];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        vibe(env, out, this.nextVibeTime, mtof(pick), 0.05);
      }
      this.nextVibeTime += 0.8 + Math.random() * 1.6;
    }
  }
}

export const audio = new AudioService();
