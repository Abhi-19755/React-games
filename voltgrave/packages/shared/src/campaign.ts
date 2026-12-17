import type { Difficulty } from './EnemyAI';
import { FIGHTERS, FIGHTER_ORDER } from './fighters';
import type { MatchRules } from './MatchDirector';
import { seeded } from './random';
import type { ArenaId, FighterDefinition, FighterId, HitShape, MoveId, MoveSpec } from './types';

export type GameMode = 'story' | 'survival' | 'boss' | 'training';
export type BossId = 'landfall' | 'unmended' | 'perihelion' | 'undertaker';

/** One fight, fully described. The client draws it; nothing here depends on the client. */
export interface Encounter {
  mode: GameMode;
  foe: FighterDefinition;
  difficulty: Difficulty;
  rules: MatchRules;
  title: string; subtitle: string;
  seed: number;
  lines: Line[];
  /** Where it must happen. Left out, the player's choice stands. */
  arena?: ArenaId;
}
export interface Line { who: 'you' | 'foe' | 'narrator'; text: string }

/** Opponents hit a little softer on lower settings. The player's own numbers never change. */
const FOE_POWER: Record<Difficulty, number> = { easy: 0.7, normal: 0.85, hard: 1 };
const tuned = (f: FighterDefinition, o: { health?: number; power?: number }): FighterDefinition =>
  ({ ...f, combat: { ...f.combat, health: Math.round(f.combat.health * (o.health ?? 1)), power: f.combat.power * (o.power ?? 1) } });

const longer = (s: HitShape, k: number): HitShape => (s.kind === 'front' ? { ...s, reach: s.reach * k, high: s.high * k } : { ...s, radius: s.radius * k });
const enlarge = (moves: Record<MoveId, MoveSpec>, k: number) =>
  Object.fromEntries(Object.entries(moves).map(([id, m]) => [id, { ...m, hits: m.hits.map((h) => ({ ...h, shape: longer(h.shape, k) })) }])) as Record<MoveId, MoveSpec>;

interface BossSpec { base: FighterId; name: string; epithet: string; blurb: string; accent: string; scale: number; health: number; power: number; at: number; rage: number; cooldown: number }
const BOSS: Record<BossId, BossSpec> = {
  landfall: { base: 'dolmen', name: 'Dolmen, Landfall', epithet: 'The hill comes down', blurb: 'Breaks at half health, then nothing light can stop his swing.', accent: '#7dffb0', scale: 1.16, health: 1.18, power: 0.74, at: 0.5, rage: 1.08, cooldown: 0.7 },
  unmended: { base: 'kiln', name: 'Kiln, Unmended', epithet: 'Every crack reopened', blurb: 'Throws shards almost without pause once she breaks.', accent: '#ff7a4a', scale: 1.1, health: 1.35, power: 0.84, at: 0.55, rage: 1.1, cooldown: 0.6 },
  perihelion: { base: 'quillon', name: 'Quillon, Perihelion', epithet: 'The comet at its closest', blurb: 'Fast already. Faster when she is losing.', accent: '#ff4f9a', scale: 1.08, health: 1.35, power: 0.84, at: 0.5, rage: 1.1, cooldown: 0.6 },
  undertaker: { base: 'voltgrave', name: 'Voltgrave', epithet: "The Storm's Undertaker", blurb: 'Keeps you at arm’s length and fills the space with lightning.', accent: '#b79bff', scale: 1.1, health: 1.3, power: 0.82, at: 0.5, rage: 1.1, cooldown: 0.65 },
};
export const BOSS_ORDER: BossId[] = ['landfall', 'unmended', 'perihelion', 'undertaker'];
export const bossInfo = (id: BossId) => BOSS[id];
const boss = (id: BossId): FighterDefinition => {
  const b = BOSS[id], f = FIGHTERS[b.base];
  return { ...tuned(f, b), name: b.name, epithet: b.epithet, accent: b.accent, scale: b.scale, moves: enlarge(f.moves, 1 + (b.scale - 1) / 2),
    body: { radius: f.body.radius * b.scale, height: f.body.height * b.scale }, boss: { at: b.at, power: b.rage, cooldown: b.cooldown } };
};

const seedOf = (...n: number[]) => n.reduce((a, b) => Math.imul(a ^ b, 16777619) >>> 0, 2166136261) % 100000;

export const bossEncounter = (id: BossId, difficulty: Difficulty, attempt = 0): Encounter => {
  const foe = tuned(boss(id), { power: FOE_POWER[difficulty] });
  return { mode: 'boss', foe, difficulty, rules: { roundsToWin: 1, clock: null }, title: foe.name, subtitle: foe.epithet, seed: seedOf(BOSS_ORDER.indexOf(id), attempt, 31), lines: [] };
};

/** Health given back between survival waves, as a share of the maximum. */
export const SURVIVAL_HEAL = 0.35;
export const isBossWave = (wave: number) => wave % 5 === 0;
/** Waves count from 1 and never end. Every fifth is a boss. */
export function survivalEncounter(wave: number, run: number, difficulty: Difficulty): Encounter {
  const arena = (['stormdeck', 'cinderway', 'lanternwell'] as const)[Math.floor((wave - 1) / 5) % 3], r = seeded(seedOf(run, wave, 77)), growth = Math.min(2, 0.42 + (wave - 1) * 0.055);
  if (isBossWave(wave)) {
    const id = BOSS_ORDER[(wave / 5 - 1) % BOSS_ORDER.length], foe = tuned(boss(id), { health: Math.min(1, 0.5 + wave * 0.02), power: FOE_POWER[difficulty] });
    return { mode: 'survival', foe, difficulty, rules: { roundsToWin: 1, clock: null }, title: `Wave ${wave}`, subtitle: foe.name, seed: seedOf(run, wave), lines: [], arena };
  }
  const foe = tuned(FIGHTERS[FIGHTER_ORDER[Math.floor(r() * FIGHTER_ORDER.length)]], { health: growth, power: FOE_POWER[difficulty] * Math.min(1.3, 0.85 + wave * 0.02) });
  return { mode: 'survival', foe, difficulty, rules: { roundsToWin: 1, clock: null }, title: `Wave ${wave}`, subtitle: foe.name, seed: seedOf(run, wave), lines: [], arena };
}

const N = (text: string): Line => ({ who: 'narrator', text }), Y = (text: string): Line => ({ who: 'you', text }), F = (text: string): Line => ({ who: 'foe', text });
type PlayableId = FighterId;
interface Chapter { title: string; foe: FighterId | 'echo' | BossId; lines: Line[] }
const STORM = N('The storm over the Aldous Spire has not moved in forty days. Someone on the roof is keeping it there.');
const ECHO: Pick<Chapter, 'title' | 'foe'> = { title: 'Static', foe: 'echo' };
const STORY: Record<PlayableId, Chapter[]> = {
  kiln: [
    { title: 'A Door Made of Stone', foe: 'dolmen', lines: [STORM, F('Roof is shut, little cup. Lightning has been landing on it all month.'), Y('It landed on me once. I would like a word with whoever is aiming it.')] },
    { title: 'Right of Way', foe: 'quillon', lines: [F('I have a parcel for the top floor. No name on it, and it hums.'), Y('Put it down, courier.'), F('Make me late and you can pay the fine.')] },
    { ...ECHO, lines: [N('The rain holds still. In it, a figure with her face and none of the gold.'), Y('So that is how I looked before anyone thought I was worth fixing.')] },
    { title: 'The Hill Comes Down', foe: 'landfall', lines: [F('The ground is calling me back. I cannot hear anything else.'), Y('Then listen to this.')] },
    { title: 'Last Rites', foe: 'undertaker', lines: [F('Forty storms I have buried. Each one claws at the lid. This roof is the lid.'), Y('You broke me to see if I would hold a charge.'), F('And you did not. Shall we try again?'), Y('I am mostly gold now. Try.')] },
  ],
  dolmen: [
    { title: 'Moved', foe: 'kiln', lines: [STORM, N('Nine stones ringed the old hill. Eight still do.'), F('You are standing on my evidence.'), Y('I stand on things. It is most of what I do.')] },
    { title: 'Special Delivery', foe: 'quillon', lines: [F('Signature, please. It is heavy and it bites.'), Y('That is my brother in that box. A piece of him.'), F('Then we have a problem, because I have been paid.')] },
    { ...ECHO, lines: [N('Lightning strikes the same stone twice, and the second one steps out of the first.'), Y('You have no moss. You have not been anywhere.')] },
    { title: 'Every Crack Reopened', foe: 'unmended', lines: [F('He touched the gold and it ran out of me like water.'), Y('Hold still. I am good at holding still. I will show you.')] },
    { title: 'Last Rites', foe: 'undertaker', lines: [F('Good stone. Deep stone. Eight of you went under without a sound.'), Y('They were waiting.'), F('For what?'), Y('For me to get up here. I am slow.')] },
  ],
  quillon: [
    { title: 'Undeliverable', foe: 'dolmen', lines: [STORM, Y('Top floor, no name, pays double. Easiest job of the week.'), F('Nobody goes up.'), Y('I go everywhere. It is on the card.')] },
    { title: 'Fragile', foe: 'kiln', lines: [F('Do you know what is in that parcel?'), Y('Rule one is I do not ask.'), F('It is lightning. He has you carrying his coffins.')] },
    { ...ECHO, lines: [N('Something keeps pace with her in the rain, feather for feather.'), Y('All right, handsome. First one to blink loses the route.')] },
    { title: 'The Hill Comes Down', foe: 'landfall', lines: [F('Run, small bird. I am falling and I cannot stop.'), Y('Funny. Neither can I.')] },
    { title: 'Last Rites', foe: 'undertaker', lines: [F('Forty parcels, never late. You were the best hand I had.'), Y('I quit.'), F('One does not resign from a burial.'), Y('Then here is your last delivery. Signature required.')] },
  ],
  voltgrave: [
    { title: 'Trespass', foe: 'quillon', lines: [N('The storm has ended. Its undertaker has not been told what to do next.'), F('You have got some nerve coming back up here.'), Y('I left a shovel.')] },
    { title: 'Grave Goods', foe: 'kiln', lines: [F('Stay down this time.'), Y('That is what I used to say.')] },
    { ...ECHO, lines: [N('The last storm stands up out of its grave. It has had years to learn his shape.'), Y('Ah. So you were listening.')] },
    { title: 'The Ninth Stone', foe: 'landfall', lines: [F('Eight brothers.'), Y('Yes.'), F('Eight.'), Y('I know. I counted them in.')] },
    { title: 'Last Rites', foe: 'undertaker', lines: [N('One grave left on the roof, and it is the right length.'), F('You know how this goes. You wrote the words.'), Y('Then let me read them properly, for once.')] },
  ],
};
const ENDING: Record<PlayableId, string> = {
  kiln: 'The storm lets go of the Spire a little after dawn. Where his lightning went through her there is one new seam, and she leaves it bright. She does not have it polished. She likes to know where things happened.',
  dolmen: 'It takes him eleven days to walk home with eight stones on his back. He sets them in the old ring, steps into the gap, and is still. In spring something small builds a nest on his shoulder, and he is careful about the wind.',
  quillon: 'She takes the parcel to the edge of the roof and opens it, which is against every rule she has. Forty storms go up at once, very politely, like birds. Then she checks the time. She can still make her four o’clock.',
  voltgrave: 'He fills in the last grave with nobody in it. The rain, with nothing to hold it here, wanders off towards the sea. He stands about for a while, and then, since there is no one to ask, he goes with it.',
};
const STORY_SEQUENCE: Difficulty[][] = [['easy', 'easy', 'normal'], ['easy', 'normal', 'normal'], ['easy', 'normal', 'hard'], ['easy', 'normal', 'hard'], ['easy', 'normal', 'hard']];
export const CHAPTERS = 5;
export const ending = (id: FighterId) => ENDING[id];
export const chapterTitle = (id: FighterId, chapter: number) => STORY[id][chapter].title;

/** Chapters count from 0. The first two ease you in on Normal and Hard. */
export function storyEncounter(you: FighterId, chapter: number, chosen: Difficulty, attempt = 0): Encounter {
  const c = STORY[you][chapter], difficulty = STORY_SEQUENCE[chapter][['easy', 'normal', 'hard'].indexOf(chosen)], power = FOE_POWER[chosen];
  const last = c.foe in BOSS, base = c.foe === 'echo' ? { ...FIGHTERS[you], name: `${FIGHTERS[you].name}’s Echo`, epithet: 'What the lightning remembers', accent: '#dfe9ff', spectral: true } : last ? tuned(boss(c.foe as BossId), { health: 0.92 }) : FIGHTERS[c.foe as FighterId];
  return { mode: 'story', foe: tuned(base, { power }), difficulty, rules: last ? { roundsToWin: 1, clock: null } : { roundsToWin: 2, clock: 90 }, title: c.title, subtitle: `Chapter ${chapter + 1} of ${CHAPTERS}`, seed: seedOf(chapter, attempt, 13), lines: c.lines, arena: (['stormdeck', 'cinderway', 'lanternwell', 'cinderway', 'stormdeck'] as const)[chapter] };
}
