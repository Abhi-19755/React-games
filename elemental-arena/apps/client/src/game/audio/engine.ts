/** Owns the audio graph. Starts only after a click or key press, as browsers require. */
export class AudioManager {
  ctx: AudioContext | null = null; private master!: GainNode; effects!: GainNode; music!: GainNode; ambience!: GainNode; hall!: ConvolverNode; private readonly buffers = new Map<string, AudioBuffer>(); private levels = { master: 0.8, music: 0.6, effects: 0.9, ambient: 0.7, muted: false }; private readonly waiting: (() => void)[] = []; private voices = 0;
  /** Listener position and facing, so sounds come from where they happen. */
  readonly ear = { x: 0, z: 0, yaw: 0 };

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined); return; } const AC = window.AudioContext; if (!AC) return; let c: AudioContext; try { c = new AC(); } catch { return; } this.ctx = c; const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 8; limit.release.value = 0.18; limit.connect(c.destination); this.master = c.createGain(); this.master.connect(limit);
    const bus = () => { const g = c.createGain(); g.connect(this.master); return g; }; this.effects = bus(); this.music = bus(); this.ambience = bus(); this.hall = c.createConvolver(); this.hall.buffer = this.impulse(2.6); const wet = c.createGain(); wet.gain.value = 0.34; this.hall.connect(wet).connect(this.master); this.setLevels(this.levels); this.waiting.splice(0).forEach((f) => f());
  }
  /** Runs once sound is available: now, or on the first click. */
  ready(run: () => void) { if (this.ctx) run(); else this.waiting.push(run); }
  setLevels(l: { master: number; music: number; effects: number; ambient: number; muted: boolean }) { this.levels = { ...l }; if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(l.muted ? 0 : l.master, t, 0.05); this.music.gain.setTargetAtTime(l.music * 0.6, t, 0.05); this.effects.gain.setTargetAtTime(l.effects, t, 0.05); this.ambience.gain.setTargetAtTime(l.ambient, t, 0.05); }
  private impulse(seconds: number) { const c = this.ctx!, n = Math.floor(c.sampleRate * seconds), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let last = 0; for (let i = 0; i < n; i++) { const w = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); last += (w - last) * (0.65 - 0.5 * (i / n)); d[i] = last; } } return b; }
  noise(kind: 'white' | 'brown' = 'white'): AudioBuffer { let b = this.buffers.get(kind); if (!b) { const c = this.ctx!, n = c.sampleRate * 3; b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.4; } else d[i] = w; } this.buffers.set(kind, b); } return b; }
  /** A mixer strip for one sound placed in the world. Null when it is too far away, or too much is already playing. */
  place(at: { x: number; z: number } | null, gain: number, seconds: number, reverb = 0.2): GainNode | null {
    const c = this.ctx; if (!c || c.state !== 'running' || this.voices > 44) return null; let vol = gain, pan = 0; if (at) { const dx = at.x - this.ear.x, dz = at.z - this.ear.z, d = Math.hypot(dx, dz); vol *= 1 / (1 + (d / 9) ** 1.6); if (vol < 0.012) return null; if (d > 1) pan = Math.max(-0.8, Math.min(0.8, (-Math.cos(this.ear.yaw) * dx + Math.sin(this.ear.yaw) * dz) / d)) * Math.min(1, d / 6); }
    const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = vol; p.pan.value = pan; g.connect(p); p.connect(this.effects); if (reverb) { const s = c.createGain(); s.gain.value = reverb; p.connect(s).connect(this.hall); } this.voices++; setTimeout(() => { this.voices--; g.disconnect(); p.disconnect(); }, seconds * 1000 + 250); return g;
  }
  suspend(on: boolean) { if (!this.ctx) return; void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => undefined); }
}
export const audio = new AudioManager();
