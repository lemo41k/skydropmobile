// Minimal WebAudio synth for reactor feedback (no assets required)
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freqFrom: number, freqTo: number, duration: number, type: OscillatorType, gain = 0.05, delay = 0) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t0 + duration);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sfx = {
  select: () => tone(880, 1200, 0.07, 'triangle', 0.025),
  charge: (seconds: number) => tone(90, 420, Math.max(0.6, seconds), 'sawtooth', 0.018),
  win: () => {
    tone(520, 780, 0.18, 'triangle', 0.06);
    tone(780, 1170, 0.32, 'triangle', 0.06, 0.14);
  },
  tick: () => tone(1400, 1000, 0.04, 'triangle', 0.02),
  fail: () => {
    tone(220, 90, 0.45, 'square', 0.035);
  },
};
