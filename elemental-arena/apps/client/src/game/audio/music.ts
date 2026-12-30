import type { ArenaScene } from '../world/types';
import { audio } from './engine';

/**
 * The sound of an arena: wind, water and fire beds, and music built live from its raga.
 * A tanpura drone runs underneath; a plucked or blown melody wanders over it; drums join when there is fighting.
 */
export class ArenaAudio {
  private readonly nodes: AudioNode[] = []; private readonly sources: AudioScheduledSourceNode[] = []; private timer = 0; private next = 0; private beat = 0; private heat = 0; private target = 0; private degree = 4; private dead = false;
  constructor(private readonly realm: ArenaScene) { audio.ready(() => { if (!this.dead) this.build(); }); }
  private build() {
    const c = audio.ctx!, bed = (kind: 'white' | 'brown', type: BiquadFilterType, f: number, gain: number) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = audio.noise(kind); s.loop = true; fl.type = type; fl.frequency.value = f; g.gain.value = gain; s.connect(fl).connect(g).connect(audio.ambience); s.start(0, Math.random() * 2); this.sources.push(s); this.nodes.push(fl, g); return { gain: g, filter: fl }; };
    bed('brown', 'bandpass', 240 + 150 * this.realm.wind, 0.14 + 0.13 * this.realm.wind); if (this.realm.falls?.some((f) => !f.frozen)) bed('white', 'lowpass', 900, 0.03); if (this.realm.id === 'forest') this.birds(); if (this.realm.water?.kind === 'lava') bed('brown', 'lowpass', 130, 0.55); else if (this.realm.water) bed('white', 'bandpass', 900, 0.018);
    this.next = c.currentTime + 0.2; this.timer = window.setInterval(() => this.compose(), 90);
  }
  private birds() { this.chirp = window.setInterval(() => { const o = audio.place({ x: audio.ear.x + (Math.random() - 0.5) * 24, z: audio.ear.z + (Math.random() - 0.5) * 24 }, 0.07, 0.8, 0.6); if (!o || Math.random() < 0.5) return; const c = audio.ctx!, f = 2200 + Math.random() * 1900; for (let i = 0; i < 2 + Math.random() * 4; i++) { const t = c.currentTime + i * 0.11, s = c.createOscillator(), g = c.createGain(); s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(f * (1.1 + Math.random() * 0.4), t + 0.06); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); s.connect(g).connect(o); s.start(t); s.stop(t + 0.1); } }, 1700); }
  private chirp = 0;
  /** 0 for the menu, 1 for the last seconds of a close round. */
  setIntensity(v: number) { this.target = v; }
  private pluck(freq: number, at: number, gain: number, time: number, soft: boolean) {
    const c = audio.ctx!, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq * (soft ? 5 : 9), at); f.frequency.exponentialRampToValueAtTime(freq * 1.6, at + time * 0.8); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + (soft ? 0.09 : 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, at + time); f.connect(g); g.connect(audio.music); const s = c.createGain(); s.gain.value = 0.7; g.connect(s).connect(audio.hall);
    for (const [k, d] of soft ? [[1, 0], [2, 3]] : [[1, 0], [1.002, 0], [2.001, 4]]) { const o = c.createOscillator(); o.type = soft ? 'sine' : 'sawtooth'; o.frequency.setValueAtTime(freq * k * (soft ? 0.985 : 1), at); if (soft) o.frequency.exponentialRampToValueAtTime(freq * k, at + 0.12); o.detune.value = d; o.connect(f); o.start(at); o.stop(at + time + 0.05); } setTimeout(() => { g.disconnect(); f.disconnect(); s.disconnect(); }, (at - c.currentTime + time) * 1000 + 300);
  }
  private drum(at: number, low: boolean, gain: number) { const c = audio.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(low ? 105 : 290, at); o.frequency.exponentialRampToValueAtTime(low ? 46 : 205, at + (low ? 0.16 : 0.05)); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + (low ? 0.42 : 0.13)); o.connect(g).connect(audio.music); o.start(at); o.stop(at + 0.5); }
  /** Writes the next moment of music a little ahead of time. */
  private compose() {
    const c = audio.ctx; if (!c || c.state !== 'running') return; if (this.next < c.currentTime) this.next = c.currentTime + 0.05; const { root, scale, pace } = this.realm.music, note = (d: number, oct = 0) => root * 2 ** (oct + Math.floor(d / scale.length)) * 2 ** (scale[((d % scale.length) + scale.length) % scale.length] / 12);
    while (this.next < c.currentTime + 0.35) {
      this.heat += (this.target - this.heat) * 0.05; const len = 0.36 / pace / (1 + this.heat * 0.42), b = this.beat++, bar = b % 16, h = this.heat, t = this.next; if (bar % 4 === 0) this.pluck([root * 0.75, root, root, root / 2][(bar / 4) % 4], t, 0.085, 3.4, false);
      if (h > 0.2) { if ([0, 6, 10].includes(bar) || (h > 0.7 && bar === 14)) this.drum(t, true, 0.42 * h + 0.1); if ([3, 4, 7, 12, 13].includes(bar) || (h > 0.6 && bar % 2 === 1)) this.drum(t, false, 0.13 * h + 0.03); if (h > 0.65 && bar % 8 === 0) this.pluck(root / 2, t, 0.13, 1.6, false); }
      if (Math.random() < (bar % 4 === 0 ? 0.42 : 0.14) + h * 0.14) { this.degree = Math.max(0, Math.min(scale.length * 2, this.degree + [-2, -1, -1, 1, 1, 2, 3][Math.floor(Math.random() * 7)])); if (bar === 0 && Math.random() < 0.5) this.degree = scale.length; this.pluck(note(this.degree, 1), t + Math.random() * 0.012, h > 0.4 ? 0.065 : 0.085, h > 0.4 ? 0.8 : 2.2, h <= 0.4 || Math.random() < 0.25); } this.next += len;
    }
  }
  dispose() { this.dead = true; clearInterval(this.timer); clearInterval(this.chirp); this.sources.forEach((s) => { try { s.stop(); } catch { /* Already stopped. */ } s.disconnect(); }); this.nodes.forEach((n) => n.disconnect()); }
}
