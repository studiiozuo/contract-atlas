import { getPrefs, onPrefs } from './prefs';

/**
 * Procedural ambient score (Web Audio): a low detuned drone with a slow filter
 * sweep and occasional glass shimmer. No audio files, nothing to license.
 * Starts muted; only plays after a user gesture and an explicit unmute.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let started = false;

function build(): void {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.Q.value = 6;
  filter.connect(master);
  master.connect(ctx.destination);

  [55, 82.41, 110.3, 164.8].forEach((f, i) => {
    const o = ctx!.createOscillator();
    o.type = i % 2 ? 'sawtooth' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (i - 1.5) * 6;
    const g = ctx!.createGain();
    g.gain.value = 0.06 / (i + 1);
    o.connect(g).connect(filter);
    o.start();
  });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.05;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 260;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();
  started = true;
}

export function chime(): void {
  if (!ctx || !master || getPrefs().muted) return;
  const t = ctx.currentTime;
  [880, 1318.5, 1760].forEach((f, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 / (i + 1), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(master!);
    o.start(t);
    o.stop(t + 1.7);
  });
}

function apply(muted: boolean): void {
  if (!muted && !started) build();
  if (!ctx || !master) return;
  if (!muted && ctx.state === 'suspended') void ctx.resume();
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.linearRampToValueAtTime(muted ? 0 : 0.5, ctx.currentTime + 0.8);
}

export function initAudio(): void {
  onPrefs((p) => apply(p.muted));
  // Respect a persisted "unmuted" choice, but browsers require a gesture first.
  if (!getPrefs().muted) {
    const once = () => {
      apply(getPrefs().muted);
      window.removeEventListener('pointerdown', once);
      window.removeEventListener('keydown', once);
    };
    window.addEventListener('pointerdown', once);
    window.addEventListener('keydown', once);
  }
}
