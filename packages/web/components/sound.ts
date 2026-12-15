/** Every sound is synthesised here, so there are no audio files to license or load. */
import type { Cue } from '../lib/cues.ts';

let context: AudioContext | null = null;

/** Browsers only let audio start after the person interacts with the page. */
export function unlockAudio() {
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
}

function envelope(ctx: AudioContext, at: number, length: number, volume: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  gain.connect(ctx.destination);
  return gain;
}

function tone(ctx: AudioContext, at: number, from: number, to: number, length: number, volume: number, type: OscillatorType = 'sine') {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  osc.connect(envelope(ctx, at, length, volume));
  osc.start(at);
  osc.stop(at + length);
}

function noise(ctx: AudioContext, at: number, frequency: number, length: number, volume: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 1.4;
  source.connect(filter).connect(envelope(ctx, at, length, volume));
  source.start(at);
}

const SOUNDS: Record<Cue, (ctx: AudioContext, at: number) => void> = {
  dice: (ctx, at) => {
    [0, 0.07, 0.13, 0.22, 0.29, 0.41, 0.56].forEach((t, i) => {
      noise(ctx, at + t, 1800 + ((i * 577) % 1400), 0.05, 0.5 - i * 0.04);
      tone(ctx, at + t, 320, 160, 0.04, 0.12, 'triangle');
    });
  },
  road: (ctx, at) => {
    noise(ctx, at, 900, 0.06, 0.6);
    tone(ctx, at, 190, 90, 0.12, 0.35);
  },
  build: (ctx, at) => {
    [0, 0.16].forEach((t) => {
      noise(ctx, at + t, 700, 0.08, 0.6);
      tone(ctx, at + t, 150, 60, 0.18, 0.4);
    });
  },
  card: (ctx, at) => noise(ctx, at, 3200, 0.18, 0.35),
  gain: (ctx, at) => {
    tone(ctx, at, 880, 880, 0.12, 0.08);
    tone(ctx, at + 0.08, 1320, 1320, 0.16, 0.08);
  },
  bandit: (ctx, at) => {
    tone(ctx, at, 130, 55, 0.5, 0.25, 'sawtooth');
    noise(ctx, at, 250, 0.3, 0.4);
  },
  trade: (ctx, at) => [660, 990].forEach((f, i) => tone(ctx, at + i * 0.11, f, f, 0.22, 0.12, 'triangle')),
  turn: (ctx, at) => tone(ctx, at, 520, 420, 0.07, 0.05),
  win: (ctx, at) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(ctx, at + i * 0.13, f, f, 0.5, 0.15, 'triangle')),
};

export function play(cues: Cue[]) {
  if (!context || context.state !== 'running') return;
  // The roll is heard first; what it produces comes once the dice settle.
  const rolled = cues.includes('dice');
  cues.forEach((cue) => SOUNDS[cue](context!, context!.currentTime + (rolled && cue !== 'dice' ? 0.7 : 0)));
}
