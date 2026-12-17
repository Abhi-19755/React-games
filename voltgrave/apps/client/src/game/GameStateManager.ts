import { create } from 'zustand';
import {
  ARENA_ORDER, bossEncounter, BOSS_ORDER, CHAPTERS, DIFFICULTIES, FIGHTER_ORDER, FIGHTERS, ONLINE_RULES, storyEncounter, survivalEncounter,
  type ArenaId, type BossId, type Difficulty, type DummyMode, type Encounter, type FighterId, type GameMode, type SideStats,
} from '@voltgrave/shared';

/** Single player modes, plus playing a person. */
export type MenuMode = GameMode | 'online';
export type Screen = 'menu' | 'lobby' | 'story' | 'playing' | 'paused' | 'result';
export type Quality = 'low' | 'medium' | 'high';
export interface Settings { quality: Quality; sensitivity: number; steadyCamera: boolean; music: number; effects: number }
/** The sparring partner and the rules of the session. */
export interface Training { opponent: FighterId; mode: DummyMode; endlessEnergy: boolean }
export interface Progress {
  /** Chapters finished, per fighter. */
  story: Partial<Record<FighterId, number>>;
  bestWave: Partial<Record<Difficulty, number>>;
  bosses: BossId[];
  /** Voltgrave becomes playable once anyone's story is finished. */
  unlocked: boolean;
}
export interface Result { won: boolean; seconds: number; stats: SideStats; wave?: number; record?: boolean; unlocked?: boolean; ending?: boolean; forfeit?: boolean }

const KEY = 'voltgrave.settings.v1', MODES: MenuMode[] = ['story', 'survival', 'boss', 'training', 'online'];
interface Saved { settings: Settings; fighter: FighterId; training: Training; progress: Progress; mode: MenuMode; playerName: string; arenaPick: ArenaId; difficulty: Difficulty; bossPick: BossId }

/** Saved data can be missing, blocked or from an old build, so every field is checked. */
function load(): Saved {
  const out: Saved = {
    settings: { quality: 'medium', sensitivity: 1, steadyCamera: matchMedia('(prefers-reduced-motion: reduce)').matches, music: 0.55, effects: 0.8 },
    fighter: 'kiln', training: { opponent: 'dolmen', mode: 'stand', endlessEnergy: false }, progress: { story: {}, bestWave: {}, bosses: [], unlocked: false }, mode: 'story', difficulty: 'normal', bossPick: 'landfall', playerName: '', arenaPick: 'stormdeck',
  };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}'), p = raw.progress ?? {}, whole = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
    if (['low', 'medium', 'high'].includes(raw.quality)) out.settings.quality = raw.quality;
    if (typeof raw.sensitivity === 'number' && raw.sensitivity >= 0.3 && raw.sensitivity <= 2.5) out.settings.sensitivity = raw.sensitivity;
    if (typeof raw.steadyCamera === 'boolean') out.settings.steadyCamera = raw.steadyCamera;
    for (const k of ['music', 'effects'] as const) if (typeof raw[k] === 'number' && raw[k] >= 0 && raw[k] <= 1) out.settings[k] = raw[k];
    if (ARENA_ORDER.includes(raw.arenaPick)) out.arenaPick = raw.arenaPick;
    for (const id of Object.keys(FIGHTERS) as FighterId[]) if (whole(p.story?.[id], CHAPTERS)) out.progress.story[id] = p.story[id];
    for (const d of DIFFICULTIES) if (whole(p.bestWave?.[d], 9999)) out.progress.bestWave[d] = p.bestWave[d];
    if (Array.isArray(p.bosses)) out.progress.bosses = BOSS_ORDER.filter((b) => p.bosses.includes(b));
    out.progress.unlocked = p.unlocked === true;
    const allowed = (id: string) => (FIGHTER_ORDER as string[]).includes(id) || (id === 'voltgrave' && out.progress.unlocked);
    if (allowed(raw.fighter)) out.fighter = raw.fighter;
    if (allowed(raw.training?.opponent)) out.training.opponent = raw.training.opponent;
    if (['stand', 'guard', 'attack'].includes(raw.training?.mode)) out.training.mode = raw.training.mode;
    out.training.endlessEnergy = raw.training?.endlessEnergy === true;
    if (MODES.includes(raw.mode)) out.mode = raw.mode;
    if (typeof raw.playerName === 'string') out.playerName = raw.playerName.slice(0, 16);
    if (DIFFICULTIES.includes(raw.difficulty)) out.difficulty = raw.difficulty;
    if (BOSS_ORDER.includes(raw.bossPick)) out.bossPick = raw.bossPick;
  } catch { /* storage unavailable: defaults are fine */ }
  return out;
}

const sparring = (t: Training): Encounter => ({ mode: 'training', foe: FIGHTERS[t.opponent], difficulty: 'normal', rules: { roundsToWin: 1, clock: null }, title: 'Training', subtitle: '', seed: 1, lines: [] });

interface GameState extends Saved {
  screen: Screen; arena: ArenaId;
  /** The fight on the roof right now. On the menu it is a stand-in, kept out of sight. */
  encounter: Encounter;
  wave: number; run: number; attempt: number;
  /** Health and energy carried into the next survival wave. */
  carry: { health: number; energy: number } | null;
  result: Result | null;
  /** Bumped to ask the running match for a reset. */
  respawns: number;
  begin(): void; startFight(): void; finish(r: Pick<Result, 'won' | 'seconds' | 'stats'>): void; nextWave(carry: { health: number; energy: number }): void;
  advance(): void; retry(): void; pause(): void; resume(): void; quit(): void; respawn(): void;
  selectFighter(id: FighterId): void; selectMode(m: MenuMode): void; setPlayerName(n: string): void;
  /** The server drives these three. */
  openLobby(): void; onlineFight(foe: FighterId, arena: ArenaId): void; onlineResult(r: Result): void; selectDifficulty(d: Difficulty): void; selectBoss(b: BossId): void; selectArena(a: ArenaId): void; restartStory(): void;
  configure(patch: Partial<Settings>): void; train(patch: Partial<Training>): void;
}

/** Which chapter comes next for this fighter. A finished story starts again from the top. */
export const nextChapter = (p: Progress, id: FighterId) => (p.story[id] ?? 0) % CHAPTERS;

/** The single source of truth for which screen is up. Transitions that make no sense are ignored. */
export const useGame = create<GameState>((set, get) => {
  const saved = load();
  const save = () => { const { settings, fighter, training, progress, mode, difficulty, bossPick, playerName, arenaPick } = get(); try { localStorage.setItem(KEY, JSON.stringify({ ...settings, fighter, training, progress, mode, difficulty, bossPick, playerName, arenaPick })); } catch { /* ignore */ } };
  const build = (): Encounter => {
    const { mode, fighter, difficulty, bossPick, training, progress, wave, run, attempt } = get();
    return mode === 'story' ? storyEncounter(fighter, nextChapter(progress, fighter), difficulty, attempt) : mode === 'survival' ? survivalEncounter(wave, run, difficulty) : mode === 'boss' ? bossEncounter(bossPick, difficulty, attempt) : sparring(training);
  };
  /** A fight and the place it happens always change together. */
  const stage = (encounter: Encounter) => ({ encounter, arena: encounter.arena ?? get().arenaPick });
  const enter = () => { const encounter = build(); set({ ...stage(encounter), result: null, screen: encounter.lines.length ? 'story' : 'playing' }); };
  const onMenu = (patch: Partial<Saved>) => { if (get().screen === 'menu') { set(patch); save(); } };
  return {
    ...saved, screen: 'menu', arena: saved.arenaPick, respawns: 0, encounter: sparring(saved.training), wave: 1, run: 1, attempt: 0, carry: null, result: null,
    begin: () => { if (get().screen !== 'menu' || get().mode === 'online') return; set({ wave: 1, run: Math.floor(Math.random() * 1e5), attempt: Math.floor(Math.random() * 1e4), carry: null }); enter(); },
    startFight: () => { if (get().screen === 'story') set({ screen: 'playing' }); },
    finish: (r) => {
      const s = get(), { mode, fighter, difficulty, bossPick, wave } = s; if (s.screen !== 'playing' || mode === 'training' || mode === 'online') return;
      const progress: Progress = { ...s.progress, story: { ...s.progress.story }, bestWave: { ...s.progress.bestWave }, bosses: [...s.progress.bosses] }, result: Result = { ...r };
      if (mode === 'story' && r.won) {
        const done = nextChapter(progress, fighter) + 1; progress.story[fighter] = done; result.ending = done === CHAPTERS;
        if (result.ending && !progress.unlocked) progress.unlocked = result.unlocked = true;
      }
      if (mode === 'boss' && r.won && !progress.bosses.includes(bossPick)) progress.bosses.push(bossPick);
      if (mode === 'survival') { result.wave = wave; result.record = wave > (progress.bestWave[difficulty] ?? 0); if (result.record) progress.bestWave[difficulty] = wave; }
      set({ progress, result, screen: 'result' }); save();
    },
    nextWave: (carry) => { if (get().screen === 'playing' && get().mode === 'survival') { set((s) => ({ wave: s.wave + 1, carry })); set(stage(build())); } },
    advance: () => {
      const { screen, mode, result } = get(); if (screen !== 'result' || !result?.won) return;
      if (mode === 'story' && !result.ending) return enter();
      if (mode === 'boss') { set((s) => ({ bossPick: BOSS_ORDER[(BOSS_ORDER.indexOf(s.bossPick) + 1) % BOSS_ORDER.length] })); save(); return enter(); }
      get().quit();
    },
    // A new attempt reshuffles the opponent's choices, so a lost fight is never an exact replay. Scenes are not shown twice.
    retry: () => { if (get().screen === 'menu') return; set((s) => ({ attempt: s.attempt + 1, wave: 1, run: s.run + 1, carry: null, result: null })); set({ ...stage(build()), screen: 'playing' }); },
    openLobby: () => { if (get().screen !== 'lobby') set({ screen: 'lobby', mode: 'online', result: null, ...stage(sparring(get().training)) }); },
    onlineFight: (foe, arena) => set({ arena, screen: 'playing', mode: 'online', result: null, encounter: { mode: 'training', foe: FIGHTERS[foe], difficulty: 'normal', rules: ONLINE_RULES, title: 'Online match', subtitle: '', seed: 1, lines: [] } }),
    onlineResult: (result) => set({ result, screen: 'result' }),
    setPlayerName: (playerName) => { set({ playerName }); save(); },
    pause: () => { if (get().screen === 'playing') set({ screen: 'paused' }); },
    resume: () => { if (get().screen === 'paused') set({ screen: 'playing' }); },
    quit: () => { if (get().screen !== 'menu') set({ screen: 'menu', result: null, carry: null, ...stage(sparring(get().training)) }); },
    respawn: () => { if (get().mode === 'training' && get().screen !== 'menu') set((s) => ({ respawns: s.respawns + 1, screen: 'playing' })); },
    selectFighter: (fighter) => { if (get().screen === 'lobby') { set({ fighter }); save(); } else onMenu({ fighter }); }, selectMode: (mode) => onMenu({ mode }), selectDifficulty: (difficulty) => onMenu({ difficulty }), selectBoss: (bossPick) => onMenu({ bossPick }), selectArena: (arenaPick) => { if (get().screen === 'menu') { set({ arenaPick, arena: arenaPick }); save(); } },
    restartStory: () => { const { progress, fighter } = get(); onMenu({ progress: { ...progress, story: { ...progress.story, [fighter]: 0 } } }); },
    train: (patch) => { const training = { ...get().training, ...patch }; set({ training }); if (patch.opponent && (get().mode === 'training' || get().screen === 'menu')) set(stage(sparring(training))); save(); },
    configure: (patch) => { set((s) => ({ settings: { ...s.settings, ...patch } })); save(); },
  };
});
