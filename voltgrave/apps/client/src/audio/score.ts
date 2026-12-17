/** Original themes written for this game, as scale degrees on a sixteenth-note grid. `-` rests. */
export type ThemeId = 'menu' | 'stormdeck' | 'cinderway' | 'lanternwell' | 'boss';
export interface Theme {
  bpm: number; /** MIDI note of degree 0. */ root: number; scale: number[];
  /** Chord root, in scale degrees, for each bar of the loop. */
  bars: number[];
  bass: string; arp: string; lead: string[]; kick: string; snare: string; hat: string;
  voice: { bass: OscillatorType; arp: OscillatorType; lead: OscillatorType }; swing: number; drone: number;
}
const DORIAN = [0, 2, 3, 5, 7, 9, 10], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], MINOR = [0, 2, 3, 5, 7, 8, 10], HIRA = [0, 2, 3, 7, 8, 12, 14];
export const THEMES: Record<ThemeId, Theme> = {
  menu: { bpm: 84, root: 38, scale: DORIAN, bars: [0, 0, 5, 3, 0, 0, 2, 4], bass: '0-------0---4---', arp: '0-2-4-7-4-2-4-2-', lead: ['----------------', '7-----6---4-----', '5-------4-------', '----------------', '----------------', '9-----7---6-----', '6---5---4-------', '----------------'], kick: 'x-------x-------', snare: '--------o-------', hat: '--x---x---x---x-', voice: { bass: 'triangle', arp: 'sine', lead: 'triangle' }, swing: 0.1, drone: 0.5 },
  stormdeck: { bpm: 128, root: 36, scale: MINOR, bars: [0, 0, 5, 6, 0, 0, 3, 4], bass: '0-00-0-00-00-0-7', arp: '0-4-7-4-9-7-4-2-', lead: ['7---7-8-7---4---', '----------------', '9---8---7---5---', '6-------4-------', '7---7-8-7---9---', '----------------', 'a---9---7---9---', '8-------6-------'], kick: 'x---x---x---x-x-', snare: '----X-------X--o', hat: 'x-xxx-xxx-xxx-xx', voice: { bass: 'sawtooth', arp: 'square', lead: 'sawtooth' }, swing: 0, drone: 0.35 },
  cinderway: { bpm: 104, root: 33, scale: PHRYGIAN, bars: [0, 1, 0, 6, 0, 1, 3, 1], bass: '0--0--0---0-1---', arp: '----7---8---7---', lead: ['4-------5---4---', '3---------------', '4-------7-----8-', '7---------------', '4-------5---4---', '3-------1-------', '0---------------', '----------------'], kick: 'x--x--x---x-x---', snare: '----X--o----X---', hat: 'x---x---x---x-x-', voice: { bass: 'sawtooth', arp: 'triangle', lead: 'sawtooth' }, swing: 0.05, drone: 0.7 },
  lanternwell: { bpm: 112, root: 38, scale: HIRA, bars: [0, 0, 3, 4, 0, 0, 1, 3], bass: '0-----0---0-----', arp: '0-2-3-4-5-4-3-2-', lead: ['5---4---3---4---', '--------2-------', '3---4---5---6---', '5---------------', '5---4---3---2---', '--------0-------', '2---3---4---3---', '2---------------'], kick: 'x-----x---x-----', snare: '----o-------X-o-', hat: '--x-x---x-x---x-', voice: { bass: 'triangle', arp: 'sine', lead: 'sine' }, swing: 0.12, drone: 0.55 },
  boss: { bpm: 142, root: 33, scale: PHRYGIAN, bars: [0, 0, 1, 0, 0, 0, 5, 1], bass: '00-00-00-00-0-1-', arp: '7-8-7-4-7-8-a-8-', lead: ['b---a---8---a---', '7---------------', '8---7---5---4---', '7---------------', 'b---a---c---b---', 'a---------------', '9---8---7---5---', '4---5-------1---'], kick: 'x-x-x--xx-x-x-x-', snare: '----X--o----X-oo', hat: 'xxxxxxxxxxxxxxxx', voice: { bass: 'sawtooth', arp: 'sawtooth', lead: 'square' }, swing: 0, drone: 0.5 },
};
/** One hex digit per step, so degrees above nine still fit a column. */
export const step = (s: string, i: number): number | null => { const c = s[i % 16]; return c === '-' ? null : parseInt(c, 16); };
export const hertz = (t: Theme, degree: number, octave = 0) => { const n = t.scale.length, o = Math.floor(degree / n); return 440 * 2 ** ((t.root + t.scale[((degree % n) + n) % n] + (o + octave) * 12 - 69) / 12); };
