import { hertz, step, THEMES, type Theme, type ThemeId } from './score';

export type SoundName = 'whoosh' | 'whooshHeavy' | 'hitLight' | 'hitMedium' | 'hitHeavy' | 'hitUltimate' | 'block' | 'parry' | 'guardbreak' | 'evade' | 'dodge' | 'roll' | 'jump' | 'land' | 'fall' | 'step' | 'shard' | 'wave' | 'arc' | 'charge' | 'quake' | 'bolt' | 'enrage' | 'ko' | 'bell' | 'round' | 'win' | 'lose' | 'click' | 'ready' | 'thunder';
interface Play { at?: number; gain?: number; pan?: number; pitch?: number }

/** Makes every sound in the game from oscillators and noise. Works on a live or an offline context, so it can be tested. */
export class Synth {
  readonly music: GainNode; readonly effects: GainNode; readonly ambience: GainNode;
  private readonly noise: AudioBuffer; private readonly room: ConvolverNode;

  constructor(readonly ctx: BaseAudioContext) {
    const squeeze = ctx.createDynamicsCompressor(); squeeze.threshold.value = -14; squeeze.ratio.value = 5; squeeze.attack.value = 0.004; squeeze.release.value = 0.16;
    // Louder overall, with a soft ceiling: a pile-up of big sounds saturates instead of clipping.
    const out = ctx.createGain(), ceiling = ctx.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 3; curve[i] = Math.tanh(x) * 0.94; }
    ceiling.curve = curve; out.gain.value = 1.9 / 3; squeeze.connect(out).connect(ceiling).connect(ctx.destination);
    const bus = () => { const g = ctx.createGain(); g.connect(squeeze); return g; }; this.music = bus(); this.effects = bus(); this.ambience = bus();
    const n = ctx.sampleRate * 2; this.noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // A short, dark room for everything that should feel like it happened somewhere.
    const len = Math.floor(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); let low = 0; for (let i = 0; i < len; i++) { low += ((Math.random() * 2 - 1) - low) * 0.35; a[i] = low * (1 - i / len) ** 3.2; } }
    this.room = ctx.createConvolver(); this.room.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.34; this.room.connect(wet).connect(squeeze);
  }

  private channel(bus: GainNode, gain: number, pan: number, wet: number) {
    const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); g.gain.value = gain; p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(bus);
    if (wet) { const s = this.ctx.createGain(); s.gain.value = wet; p.connect(s); const gate = this.ctx.createGain(); gate.gain.value = bus.gain.value; s.connect(gate).connect(this.room); } return g;
  }
  tone(to: AudioNode, at: number, type: OscillatorType, from: number, end: number, dur: number, gain: number, attack = 0.003, cutoff = 0) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(Math.max(20, from), at); o.frequency.exponentialRampToValueAtTime(Math.max(20, end), at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    if (cutoff) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, at); f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * 0.35), at + dur); f.Q.value = 4; o.connect(f).connect(g); } else o.connect(g);
    g.connect(to); o.start(at); o.stop(at + dur + 0.02);
  }
  hiss(to: AudioNode, at: number, type: BiquadFilterType, from: number, end: number, dur: number, gain: number, q = 1, attack = 0.002) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(f).connect(g).connect(to); s.start(at, Math.random() * 1.5); s.stop(at + dur + 0.02);
  }

  play(name: SoundName, { at = this.ctx.currentTime + 0.003, gain = 1, pan = 0, pitch = 1 }: Play = {}) {
    const p = pitch * (0.96 + Math.random() * 0.08), wet = ['step', 'click', 'whoosh'].includes(name) ? 0 : 0.5, c = this.channel(this.effects, gain, pan, wet);
    const T = (type: OscillatorType, a: number, b: number, d: number, g: number, delay = 0, attack?: number, cut?: number) => this.tone(c, at + delay, type, a * p, b * p, d, g, attack, cut), H = (type: BiquadFilterType, a: number, b: number, d: number, g: number, q = 1, delay = 0, attack?: number) => this.hiss(c, at + delay, type, a * p, b * p, d, g, q, attack);
    switch (name) {
      case 'whoosh': H('bandpass', 500, 2100, 0.15, 0.3, 1.6, 0, 0.05); break;
      case 'whooshHeavy': H('bandpass', 240, 1300, 0.3, 0.5, 1.4, 0, 0.12); T('sine', 90, 55, 0.25, 0.12, 0, 0.08); break;
      case 'hitLight': T('sine', 210, 70, 0.11, 0.7); H('lowpass', 2600, 500, 0.07, 0.7); H('highpass', 2500, 4000, 0.03, 0.22); break;
      case 'hitMedium': T('sine', 170, 50, 0.18, 0.95); H('lowpass', 2200, 300, 0.12, 0.85); H('bandpass', 1400, 700, 0.05, 0.5, 2); break;
      case 'hitHeavy': T('sine', 150, 34, 0.36, 1.1); T('triangle', 90, 40, 0.22, 0.4); H('lowpass', 1900, 160, 0.26, 1); H('highpass', 1800, 3500, 0.06, 0.3); break;
      case 'hitUltimate': T('sine', 130, 28, 0.6, 1.1); H('lowpass', 2600, 120, 0.5, 1); T('sawtooth', 320, 60, 0.25, 0.2, 0, 0.003, 1800); break;
      case 'block': T('triangle', 420, 300, 0.12, 0.4); T('square', 830, 700, 0.06, 0.1); H('bandpass', 1800, 900, 0.09, 0.6, 3); break;
      case 'parry': [1240, 1870, 2790].forEach((f, i) => T('sine', f, f * 0.995, 0.6 - i * 0.1, 0.24 / (i + 1))); H('highpass', 4000, 7000, 0.09, 0.3); break;
      case 'guardbreak': T('sawtooth', 300, 45, 0.5, 0.4, 0, 0.003, 2400); for (let i = 0; i < 5; i++) H('bandpass', 2600 - i * 300, 900, 0.1, 0.4, 5, i * 0.035); break;
      case 'evade': H('bandpass', 1400, 3600, 0.22, 0.2, 3, 0, 0.08); break;
      case 'dodge': H('bandpass', 380, 1100, 0.2, 0.35, 1, 0, 0.06); break;
      case 'roll': H('bandpass', 300, 700, 0.34, 0.4, 0.8, 0, 0.08); [0.1, 0.2, 0.31].forEach((d) => T('sine', 95, 60, 0.07, 0.35, d)); break;
      case 'jump': T('sine', 160, 320, 0.14, 0.16); H('lowpass', 900, 400, 0.1, 0.25); break;
      case 'land': T('sine', 100, 45, 0.13, 0.5); H('lowpass', 900, 200, 0.1, 0.4); break;
      case 'fall': T('sine', 85, 32, 0.3, 0.9); H('lowpass', 1100, 140, 0.26, 0.7); break;
      case 'step': H('lowpass', 750, 260, 0.055, 0.3); T('sine', 85, 55, 0.05, 0.16); break;
      case 'shard': [0, 0.03, 0.06].forEach((d, i) => { T('sine', 1700 + i * 520, 900, 0.22, 0.14, d); }); H('highpass', 3000, 6000, 0.2, 0.16, 1, 0, 0.05); break;
      case 'wave': T('sine', 70, 38, 0.8, 0.9); for (let i = 0; i < 6; i++) H('lowpass', 900 - i * 90, 180, 0.16, 0.55, 1, i * 0.08); break;
      case 'arc': T('sawtooth', 900, 220, 0.24, 0.16, 0, 0.003, 3600); for (let i = 0; i < 5; i++) H('highpass', 2400, 5200, 0.035, 0.3, 1, Math.random() * 0.2); break;
      case 'charge': T('sawtooth', 70, 420, 0.75, 0.22, 0, 0.5, 2600); T('sine', 140, 840, 0.75, 0.2, 0, 0.5); H('bandpass', 400, 3800, 0.75, 0.2, 2, 0, 0.6); break;
      case 'quake': T('sine', 62, 24, 1.3, 1.1); H('lowpass', 800, 70, 1.1, 0.95); for (let i = 0; i < 7; i++) H('lowpass', 1500, 300, 0.12, 0.35, 1, 0.08 + Math.random() * 0.6); break;
      case 'bolt': H('highpass', 1200, 4200, 0.07, 0.8); H('lowpass', 3000, 120, 0.7, 0.8, 1, 0.02); T('sawtooth', 1500, 90, 0.16, 0.25, 0, 0.003, 5000); break;
      case 'enrage': T('sawtooth', 55, 110, 0.9, 0.4, 0, 0.3, 900); T('sawtooth', 58, 116, 0.9, 0.35, 0, 0.3, 900); H('lowpass', 300, 2600, 0.6, 0.6, 1, 0, 0.4); break;
      case 'ko': T('sine', 190, 26, 1.5, 1.1); T('sawtooth', 220, 55, 0.9, 0.24, 0, 0.003, 1500); H('lowpass', 3400, 90, 1.1, 0.85); break;
      case 'bell': [523, 1046, 1410, 2093].forEach((f, i) => T('sine', f, f, 1.1 - i * 0.2, 0.24 / (i + 1))); break;
      case 'round': T('sine', 98, 98, 0.9, 0.4, 0, 0.02); T('triangle', 196, 196, 0.6, 0.22, 0, 0.02); break;
      case 'win': [0, 3, 7, 12].forEach((n, i) => T('triangle', 220 * 2 ** (n / 12), 220 * 2 ** (n / 12), 0.9, 0.26, i * 0.13, 0.01)); break;
      case 'lose': [7, 3, 2, 0].forEach((n, i) => T('triangle', 147 * 2 ** (n / 12), 146 * 2 ** (n / 12), 0.9, 0.24, i * 0.2, 0.02)); break;
      case 'click': T('sine', 900, 620, 0.05, 0.14); break;
      case 'ready': [660, 880, 1320].forEach((f, i) => T('sine', f, f, 0.4, 0.15, i * 0.06)); break;
      case 'thunder': H('lowpass', 420, 60, 3.2, 0.9, 1, 0, 0.12); H('lowpass', 900, 120, 0.9, 0.5, 1, 0.1, 0.05); T('sine', 48, 28, 2.4, 0.5, 0.05, 0.2); break;
    }
  }

  /** One sixteenth of a theme. `heat` adds layers: 0 calm, 1 fighting, 2 someone is nearly finished. */
  beat(id: ThemeId, n: number, at: number, heat: number, to: AudioNode = this.music) {
    const t = THEMES[id], bar = Math.floor(n / 16) % t.bars.length, i = n % 16, root = t.bars[bar], six = 60 / t.bpm / 4, when = at + (i % 2 ? t.swing * six : 0);
    if (i === 0) this.pad(t, root, when, six * 16, to);
    const b = step(t.bass, i); if (b !== null) this.tone(to, when, t.voice.bass, hertz(t, root + b), hertz(t, root + b) * 0.998, six * 1.7, t.voice.bass === 'triangle' ? 0.34 : 0.19, 0.006, t.voice.bass === 'triangle' ? 0 : 520 + heat * 260);
    const a = step(t.arp, i); if (a !== null && (heat > 0 || id === 'menu')) this.tone(to, when, t.voice.arp, hertz(t, root + a, 2), hertz(t, root + a, 2), six * 1.5, t.voice.arp === 'sine' ? 0.085 : 0.03, 0.004, t.voice.arp === 'sine' ? 0 : 2200);
    const l = step(t.lead[bar], i); if (l !== null && (heat > 1 || id === 'menu' || Math.floor(n / 128) % 2 === 1)) this.tone(to, when, t.voice.lead, hertz(t, l, 2) * 1.003, hertz(t, l, 2), six * 4.2, t.voice.lead === 'sawtooth' || t.voice.lead === 'square' ? 0.055 : 0.13, 0.02, t.voice.lead === 'sine' ? 0 : 1900);
    const hit = (s: string) => s[i]; if (heat > 0 || id === 'menu') {
      const soft = id === 'menu' ? 0.45 : 1; if (hit(t.kick) === 'x') { this.tone(to, when, 'sine', 135, 42, 0.2, 0.55 * soft, 0.002); }
      const sn = hit(t.snare); if (sn !== '-') { this.hiss(to, when, 'bandpass', 1900, 1200, 0.14, (sn === 'X' ? 0.36 : 0.13) * soft, 0.8); if (sn === 'X') this.tone(to, when, 'triangle', 200, 130, 0.09, 0.2 * soft); }
      if (hit(t.hat) === 'x') this.hiss(to, when, 'highpass', 7500, 8500, i % 4 === 2 ? 0.06 : 0.028, 0.07 * soft);
    }
  }
  private pad(t: Theme, root: number, at: number, dur: number, to: AudioNode) {
    for (const d of [0, 2, 4]) for (const detune of [-5, 6]) {
      const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = hertz(t, root + d, 1); o.detune.value = detune; f.type = 'lowpass'; f.frequency.setValueAtTime(320, at); f.frequency.linearRampToValueAtTime(760, at + dur * 0.5); f.frequency.linearRampToValueAtTime(320, at + dur);
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.034 * t.drone * 2, at + dur * 0.25); g.gain.setValueAtTime(0.034 * t.drone * 2, at + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, at + dur * 1.12); o.connect(f).connect(g).connect(to); o.start(at); o.stop(at + dur * 1.15);
    }
  }

  /** A steady bed of weather. Returns a function that fades it out. */
  weather(kind: 'rain' | 'embers' | 'water'): () => void {
    const g = this.ctx.createGain(), now = this.ctx.currentTime, parts = kind === 'rain' ? [['highpass', 1800, 0.05], ['bandpass', 520, 0.06]] as const : kind === 'embers' ? [['lowpass', 240, 0.16], ['bandpass', 900, 0.014]] as const : [['bandpass', 700, 0.07], ['highpass', 3200, 0.016]] as const, nodes: AudioBufferSourceNode[] = [];
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(1, now + 2); g.connect(this.ambience);
    for (const [type, freq, vol] of parts) { const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), v = this.ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; v.gain.value = vol; s.connect(f).connect(v).connect(g); s.start(); nodes.push(s); }
    return () => { const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.5); nodes.forEach((s) => s.stop(t + 3)); };
  }
}
