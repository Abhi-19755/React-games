import { CharacterController } from '../characters/CharacterController';
import type { Combatant } from '../characters/Combatant';
import type { Stats } from '../characters/CharacterStats';
import { CombatEngine } from '../combat/CombatEngine';
import { ABILITY_ORDER } from '../data/abilities';
import type { CharacterId } from '../data/assets';
import { BOSSES, ENEMIES, SKILL, type BossId, type EnemyId } from '../data/enemies';
import { STORY, survivalWave } from '../data/levels';
import type { Difficulty, RealmId, Vec3, WarriorId, WeaponId } from '../data/types';
import { EnemyController } from '../enemies/EnemyController';
import { buildPhysics, registerBreakables, type RealmLand } from '../realms';
import type { Mode } from '../store/gameStore';
import type { InputState } from './InputManager';
import { GameLoop, TICK } from './GameLoop';

export interface SessionConfig { mode: Mode; land: RealmLand; warrior: WarriorId; weapon: WeaponId; stats: Stats; weaponPower: (w: WeaponId) => number; unlocked: (slot: number) => boolean; difficulty: Difficulty; friendlyFire: boolean; chapter?: number; boss?: BossId; seed?: number; onReward(xp: number, essence: number): number; onWave?(n: number): void; onClear?(boss: BossId): void }
export type Phase = 'intro' | 'fight' | 'lull' | 'bossIntro' | 'won' | 'lost';
export type DummyMode = 'stand' | 'block' | 'attack';
export interface Toast { id: number; title: string; text: string; kind: 'wave' | 'boss' | 'level' | 'phase' | 'info' }
/** Ticks each scene lasts. */
export const SCENE = { intro: 260, bossIntro: 300, lull: 150, end: 200 };

/** One visit to a realm: the fight, who is in it, and what happens next. Knows nothing about rendering. */
export class GameEngine {
  readonly combat: CombatEngine; readonly player: Combatant; readonly control: CharacterController; readonly enemies: EnemyController; readonly loop: GameLoop; readonly breakables: Map<number, number>;
  phase: Phase = 'intro'; phaseTicks = 0; wave = 0; waves = 0; objective = ''; earned = { xp: 0, essence: 0, kills: 0 }; dummyMode: DummyMode = 'stand'; toasts: Toast[] = []; cameraYaw = 0; cameraPitch = 0;
  /** The boss on stage, from its entrance until it falls. */
  bossId: BossId | null = null;
  /** Called after every tick, so the renderer can remember where everyone was. */
  onTick: () => void = () => undefined;
  private toastId = 1; private input: InputState | null = null; private consume: () => void = () => undefined; private swapCooldown = 0;

  constructor(readonly config: SessionConfig) {
    const { land, mode } = config, r = land.realm, skill = SKILL[config.difficulty];
    this.combat = new CombatEngine(buildPhysics(land, TICK), { friendlyFire: config.friendlyFire, enemyDamage: skill.damage, seed: config.seed ?? 1, killY: -60 });
    this.breakables = registerBreakables(land, this.combat.solids);
    this.player = this.combat.add({ name: 'You', role: 'player', team: 1, model: config.warrior, weapon: config.weapon, stats: config.stats, weaponPower: config.weaponPower(config.weapon), position: { ...r.spawn, y: this.combat.ground(r.spawn.x, r.spawn.z, r.spawn.y) + 0.05 }, yaw: r.spawnYaw, abilities: ABILITY_ORDER[config.weapon] });
    this.control = new CharacterController(this.combat, this.player); this.enemies = new EnemyController(this.combat, this.player, config.difficulty); this.loop = new GameLoop(() => this.step());
    this.combat.abilities.locked = (a, slot) => a.role === 'player' && mode !== 'training' && !config.unlocked(slot);
    this.combat.bus.on('slowmo', (e) => this.loop.slow(e.scale, e.ticks)); this.combat.bus.on('death', (e) => this.onDeath(e.actor));
    this.combat.bus.on('boss', (e) => { if (e.kind === 'phase') this.toast('phase', e.name, 'The fight changes'); });
    this.waves = mode === 'story' ? STORY[config.chapter ?? 0].waves.length : 0; this.objective = mode === 'training' ? 'Practise freely. All powers are open.' : mode === 'survival' ? 'Survive' : mode === 'boss' ? BOSSES[config.boss ?? 'shilaraja'].name : STORY[config.chapter ?? 0].objective;
    this.cameraYaw = r.spawnYaw; if (mode === 'training') { this.player.infinite = true; this.enter('fight'); this.dummy(); }
  }
  /** Files this session will need, so they can be loaded before it starts. */
  static cast(mode: Mode, warrior: WarriorId, chapter = 0, boss: BossId = 'shilaraja'): { models: CharacterId[]; weapons: WeaponId[] } {
    const list: { model: CharacterId; weapon: WeaponId }[] = []; const add = (ids: readonly EnemyId[]) => ids.forEach((i) => list.push(ENEMIES[i]));
    if (mode === 'training') add(['soldier']);
    if (mode === 'story') { add(STORY[chapter].waves.flat()); const b = BOSSES[STORY[chapter].boss]; list.push(b); add('summons' in b ? b.summons : []); }
    if (mode === 'boss') { const b = BOSSES[boss]; list.push(b); add('summons' in b ? b.summons : []); }
    if (mode === 'survival') { add(Object.keys(ENEMIES) as EnemyId[]); list.push(...Object.values(BOSSES)); }
    return { models: [...new Set<CharacterId>([warrior, ...list.map((e) => e.model)])], weapons: ['sword', 'gadha', 'bow', 'spear'] };
  }

  /** Advances by a frame's worth of time. */
  update(dt: number, input: InputState, cameraYaw: number, cameraPitch: number, consume: () => void) { this.input = input; this.cameraYaw = cameraYaw; this.cameraPitch = cameraPitch; this.consume = consume; this.loop.advance(dt); }
  private step() {
    const i = this.input, p = this.player; this.phaseTicks++; if (this.swapCooldown > 0) this.swapCooldown--;
    if (this.playable && i) { this.control.apply(i, this.cameraYaw, this.cameraPitch); if (i.swapPressed) this.swap(); } else { Object.assign(p.intent, { moveX: 0, moveZ: 0, block: false, aim: false, sprint: false, heavyHeld: false }); p.buffer.clear(); }
    this.consume(); if (this.config.mode === 'training') this.drill(); else if (this.phase === 'fight' || this.phase === 'lull') this.enemies.step(); else { this.enemies.step(); this.enemies.hush(); }
    this.combat.step(); this.direct(); this.onTick();
  }
  get playable() { return this.phase === 'fight' || this.phase === 'lull'; }
  private enter(phase: Phase) { this.phase = phase; this.phaseTicks = 0; }
  toast(kind: Toast['kind'], title: string, text: string) { this.toasts = [...this.toasts.slice(-2), { id: this.toastId++, title, text, kind }]; }

  /** Decides when scenes and waves follow one another. */
  private direct() {
    const { mode } = this.config; if (mode === 'training') return;
    if (this.phase === 'intro' && this.phaseTicks > SCENE.intro) this.nextWave();
    else if (this.phase === 'bossIntro' && this.phaseTicks > SCENE.bossIntro) { this.enter('fight'); const b = this.enemies.boss; if (b) this.control.lock = b.actor.id; }
    else if (this.phase === 'fight' && this.enemies.alive === 0) { this.combat.solids.clearWalls(); if (this.bossId && mode !== 'survival') this.win(); else { if (mode === 'survival') { this.config.onWave?.(this.wave); this.player.heal(this.player.stats.health * 0.25); } else this.player.heal(this.player.stats.health * 0.3); this.bossId = null; this.enter('lull'); } }
    else if (this.phase === 'lull' && this.phaseTicks > SCENE.lull) this.nextWave();
  }
  skipScene() { if (this.phase === 'intro' || this.phase === 'bossIntro') this.phaseTicks = 9999; }
  private nextWave() {
    const { mode } = this.config; this.wave++;
    if (mode === 'boss') return this.bringBoss(this.config.boss ?? 'shilaraja', Math.max(1, STORY.findIndex((c) => c.boss === this.config.boss) * 4 + 2));
    if (mode === 'story') { const c = STORY[this.config.chapter ?? 0]; if (this.wave > c.waves.length) { this.objective = c.bossObjective; return this.bringBoss(c.boss, c.level + 1); } this.objective = c.objective; this.bring(c.waves[this.wave - 1], c.level + Math.floor((this.wave - 1) / 2), this.wave === 1); this.toast('wave', `Wave ${this.wave} of ${c.waves.length}`, c.objective); return this.enter('fight'); }
    const w = survivalWave(this.wave, () => this.combat.random()); this.objective = `Survive wave ${this.wave}`; if (w.enemies.length) this.bring(w.enemies, w.level, false); if (w.boss) return this.bringBoss(w.boss, w.level); this.toast('wave', `Wave ${this.wave}`, `${w.enemies.length} enemies`); this.enter('fight');
  }
  private place(angle: number, r: number): Vec3 { const x = Math.sin(angle) * r, z = Math.cos(angle) * r; return { x, y: this.combat.ground(x, z, this.config.land.realm.platforms[0].y + 4) + 0.1, z }; }
  private bring(ids: readonly EnemyId[], level: number, unaware: boolean) {
    // They arrive across the stage from the player. The first wave of a chapter is on patrol and can be surprised.
    const p = this.player.position, base = Math.atan2(-p.x, -p.z); ids.forEach((id, i) => this.enemies.spawn(id, this.place(base + (i - (ids.length - 1) / 2) * 0.55, 15 + (ENEMIES[id].weapon === 'bow' ? 6 : 0)), level, !unaware));
  }
  private bringBoss(id: BossId, level: number) {
    this.bossId = id; const p = this.player, r = this.config.land.realm; p.act = p.alive && p.act?.kind !== 'dead' ? null : p.act; p.teleport({ x: r.spawn.x * 0.6, y: this.combat.ground(r.spawn.x * 0.6, r.spawn.z * 0.6, r.spawn.y) + 0.05, z: r.spawn.z * 0.6 }); p.yaw = r.spawnYaw;
    const f = this.enemies.spawnBoss(id, this.place(Math.PI, 13), level); f.actor.begin('pose', `${f.actor.weapon}_taunt`, SCENE.bossIntro - 40, { rate: 0.38, armor: true, invulnerable: [0, 999] }); this.enter('bossIntro'); this.toast('boss', BOSSES[id].name, BOSSES[id].title); this.combat.bus.emit('boss', { actor: f.actor.id, kind: 'intro', phase: 0, name: BOSSES[id].name });
  }
  private onDeath(id: number) {
    const f = this.enemies.foes.find((x) => x.actor.id === id);
    if (f) { const s = SKILL[this.config.difficulty], k = (1 + 0.08 * (f.actor.level - 1)) * s.xp, xp = Math.round(f.info.xp * k), essence = Math.round(f.info.essence * k); this.earned.kills++; this.earned.xp += xp; this.earned.essence += essence; const ups = this.config.onReward(xp, essence); if (ups > 0) { this.toast('level', 'Level up', 'You are stronger. New powers may be open.'); this.player.heal(this.player.stats.health); } }
    // Whatever the boss called up falls with it.
    if (f?.boss) for (const x of this.enemies.foes) if (x !== f && x.actor.alive) { x.actor.die(); this.combat.bus.emit('death', { actor: x.actor.id, at: { ...x.actor.position }, byPlayer: false }); }
    if (id === this.player.id) { if (this.config.mode === 'training') { this.combat.after(90, () => this.player.revive({ ...this.player.spawn })); return; } if (this.config.mode === 'survival') this.config.onWave?.(this.wave - 1); this.enter('lost'); }
  }
  private win() { if (this.bossId) this.config.onClear?.(this.bossId); this.enter('won'); this.player.begin('pose', `${this.player.weapon}_victory`, 150, {}); this.objective = ''; }

  // ---- weapons ----
  /** Cycles through the four weapons. Training only allows it freely; elsewhere it has a pause so it is a choice. */
  swap(to?: WeaponId) { const order: WeaponId[] = ['sword', 'gadha', 'bow', 'spear'], next = to ?? order[(order.indexOf(this.player.weapon) + 1) % 4]; if (this.swapCooldown > 0 || next === this.player.weapon) return false; if (!this.player.equip(next, this.config.weaponPower(next))) return false; this.swapCooldown = this.config.mode === 'training' ? 20 : 240; return true; }

  // ---- training ----
  private dummy() { this.combat.add({ name: 'Training Partner', role: 'dummy', team: 2, model: 'soldier', weapon: 'sword', stats: { health: 400, stamina: 100, energy: 100, strength: 0.4, agility: 1, defense: 8, attackSpeed: 0.8, critChance: 0, critDamage: 1.5, moveSpeed: 4, posture: 160 }, position: this.place(0, 13), yaw: 0 }); }
  private drill() {
    for (const d of this.combat.actors) { if (d.role !== 'dummy') continue; const i = d.intent; i.target = this.player.id; i.locked = true; i.block = this.dummyMode === 'block'; i.moveX = i.moveZ = 0;
      if (d.alive && d.punished === 0 && this.combat.now % 120 === 0) d.heal(d.stats.health); if (!d.alive && d.act && d.act.t >= d.act.length && this.combat.now % 60 === 0) d.revive(this.place(0, 13));
      if (this.dummyMode === 'attack' && d.free) { const gap = d.distanceTo(this.player); if (gap > 2.2) { i.moveX = this.player.position.x - d.position.x; i.moveZ = this.player.position.z - d.position.z; } else if (this.combat.now % 110 === 0) d.press(this.combat.now % 330 === 0 ? 'heavy' : 'light'); } }
  }
  dispose() { this.enemies.dispose(); this.combat.dispose(); }
}
export type { RealmId };
