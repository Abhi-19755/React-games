import type { ArenaId, CombatEvent, FighterId, HitWeight } from '@voltgrave/shared';
import { THEMES, type ThemeId } from './score';
import { Synth, type SoundName } from './Synth';

const HIT: Record<HitWeight, SoundName> = { light: 'hitLight', medium: 'hitMedium', heavy: 'hitHeavy', special: 'hitHeavy', ultimate: 'hitUltimate' };
/** Bigger fighters sound lower. */
const VOICE: Record<FighterId, number> = { kiln: 1, dolmen: 0.72, quillon: 1.22, voltgrave: 0.86 };
const WEATHER = { stormdeck: 'rain', cinderway: 'embers', lanternwell: 'water' } as const;

/** Decides what is heard and when. Synth decides how it sounds. Silent until the first click or key, as browsers require. */
class AudioManager {
  private synth: Synth | null = null;
  private levels = { music: 0.55, effects: 0.8 };
  private want: { theme: ThemeId; arena: ArenaId } = { theme: 'menu', arena: 'stormdeck' };
  private playing: ThemeId | null = null; private place: ArenaId | null = null; private endWeather: (() => void) | null = null;
  private lane: GainNode | null = null; private next = 0; private beat = 0; private timer = 0;
  private lastStep = [0, 0]; heat = 0;

  constructor() {
    const unlock = () => this.unlock(); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { passive: true });
    addEventListener('click', (e) => { if ((e.target as HTMLElement).closest?.('button, label, input')) this.play('click', { gain: 0.7 }); });
    document.addEventListener('visibilitychange', () => { const c = this.synth?.ctx as AudioContext | undefined; if (!c) return; if (document.hidden) void c.suspend(); else { void c.resume(); this.next = 0; } });
  }
  unlock() {
    if (this.synth) { const c = this.synth.ctx as AudioContext; if (c.state === 'suspended' && !document.hidden) void c.resume(); return; }
    try { this.synth = new Synth(new AudioContext({ latencyHint: 'interactive' })); } catch { return; }
    this.apply(); this.settle(); this.timer ||= window.setInterval(() => this.schedule(), 40);
  }
  setLevels(music: number, effects: number) { this.levels = { music, effects }; this.apply(); }
  private apply() { const s = this.synth; if (!s) return; const t = s.ctx.currentTime; s.music.gain.setTargetAtTime(this.levels.music ** 1.6 * 0.8, t, 0.05); s.effects.gain.setTargetAtTime(this.levels.effects ** 1.6, t, 0.05); s.ambience.gain.setTargetAtTime(this.levels.effects ** 1.6 * 0.8, t, 0.05); }

  /** Where we are and what should be playing there. Safe to call every time anything changes. */
  scene(theme: ThemeId, arena: ArenaId) { this.want = { theme, arena }; this.settle(); }
  private settle() {
    const s = this.synth; if (!s) return;
    if (this.want.arena !== this.place) { this.endWeather?.(); this.endWeather = s.weather(WEATHER[this.want.arena]); this.place = this.want.arena; }
    if (this.want.theme !== this.playing) {
      const t = s.ctx.currentTime; this.lane?.gain.setTargetAtTime(0, t, 0.35); const old = this.lane; if (old) setTimeout(() => old.disconnect(), 3000);
      this.lane = s.ctx.createGain(); this.lane.gain.value = 1; this.lane.connect(s.music); this.playing = this.want.theme; this.beat = 0; this.next = t + 0.5;
    }
  }
  /** Books notes slightly ahead on the audio clock, so a slow frame never makes the music stumble. */
  private schedule() {
    const s = this.synth; if (!s || !this.playing || !this.lane || s.ctx.state !== 'running') return;
    const six = 60 / THEMES[this.playing].bpm / 4, now = s.ctx.currentTime; if (this.next < now - 0.3) this.next = now + 0.05;
    while (this.next < now + 0.18) { s.beat(this.playing, this.beat++, this.next, this.heat, this.lane); this.next += six; }
  }

  play(name: SoundName, o: { gain?: number; pan?: number; pitch?: number } = {}) { if (this.synth && this.levels.effects > 0 && this.synth.ctx.state === 'running') this.synth.play(name, o); }

  handle(e: CombatEvent, fighters: readonly FighterId[], pan: (i: number) => number) {
    switch (e.type) {
      case 'hit': this.play(HIT[e.weight], { pan: pan(e.target), pitch: VOICE[fighters[e.attacker]] }); if (e.counter) this.play('block', { gain: 0.5, pan: pan(e.target), pitch: 1.4 }); break;
      case 'block': this.play('block', { pan: pan(e.target) }); break;
      case 'parry': this.play('parry', { pan: pan(e.target) }); break;
      case 'guardbreak': this.play('guardbreak', { pan: pan(e.target) }); break;
      case 'move': {
        const o = { pan: pan(e.fighter), pitch: VOICE[fighters[e.fighter]] }; if (e.move === 'ultimate') this.play('charge', o); else if (e.move === 'special') { if (fighters[e.fighter] === 'quillon') this.play('whooshHeavy', { ...o, pitch: 1.5 }); }
        else this.play(['hp', 'hk', 'k2', 'p3', 'slide', 'dive'].includes(e.move) ? 'whooshHeavy' : 'whoosh', o); break;
      }
      case 'shoot': this.play(e.kind, { pan: pan(e.fighter) }); break;
      case 'fizzle': if (e.kind !== 'wave') this.play('evade', { gain: 0.6 }); break;
      case 'dodge': this.play('dodge', { pan: pan(e.fighter), pitch: VOICE[fighters[e.fighter]] }); break;
      case 'evade': this.play('evade', { pan: pan(e.fighter) }); break;
      case 'land': this.play('fall', { pan: pan(e.fighter), pitch: VOICE[fighters[e.fighter]] }); break;
      case 'enrage': this.play('enrage'); this.play('bolt', { gain: 0.6 }); break;
      case 'ko': this.play('ko'); break;
    }
  }
  ultimateLands(id: FighterId) { this.play(id === 'voltgrave' ? 'bolt' : id === 'kiln' ? 'hitUltimate' : 'quake'); }
  step(i: number, id: FighterId, pan: number, loud: number) { const now = performance.now(); if (now - this.lastStep[i] < 110) return; this.lastStep[i] = now; this.play('step', { gain: 0.35 + loud * 0.5, pan, pitch: VOICE[id] }); }
}
export const audio = new AudioManager();
