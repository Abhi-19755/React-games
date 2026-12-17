// Dev-only. Renders every sound and theme offline and reports loudness, so a silent or clipping one is caught by numbers.
import { THEMES, type ThemeId } from '../src/audio/score';
import { Synth, type SoundName } from '../src/audio/Synth';

const NAMES: SoundName[] = ['whoosh', 'whooshHeavy', 'hitLight', 'hitMedium', 'hitHeavy', 'hitUltimate', 'block', 'parry', 'guardbreak', 'evade', 'dodge', 'roll', 'jump', 'land', 'fall', 'step', 'shard', 'wave', 'arc', 'charge', 'quake', 'bolt', 'enrage', 'ko', 'bell', 'round', 'win', 'lose', 'click', 'ready', 'thunder'];
const measure = (b: AudioBuffer) => { let peak = 0, sum = 0, bad = 0; const d = b.getChannelData(0); for (const v of d) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), bad }; };
const render = async (s: number, f: (y: Synth) => void) => { const c = new OfflineAudioContext(2, 44100 * s, 44100); f(new Synth(c)); return measure(await c.startRendering()); };
const out: Record<string, unknown> = {};
for (const n of NAMES) out[n] = await render(2, (s) => s.play(n, { at: 0.02 }));
for (const id of Object.keys(THEMES) as ThemeId[]) for (const heat of [0, 1, 2]) { const t = THEMES[id], six = 60 / t.bpm / 4; out[`${id} ${heat}`] = await render(16, (s) => { s.music.gain.value = 0.55 ** 1.6 * 0.8; for (let i = 0; i * six < 15; i++) s.beat(id, i, 0.05 + i * six, heat); }); }
out['worst case'] = await render(3, (s) => { s.music.gain.value = 0.8; for (let i = 0; i < 24; i++) s.beat('boss', i, 0.05 + i * 0.1, 2); for (const n of ['ko', 'quake', 'bolt', 'hitUltimate', 'enrage', 'guardbreak'] as const) s.play(n, { at: 0.3 }); });
for (const k of ['rain', 'embers', 'water'] as const) out[k] = await render(5, (s) => { s.weather(k); });
(window as unknown as { report: unknown }).report = out; document.title = 'ready';
