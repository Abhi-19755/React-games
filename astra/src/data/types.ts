/** Plain data shared by the simulation, the renderer and the asset forge. Nothing here touches the DOM or Three.js. */
export interface Vec3 { x: number; y: number; z: number }
export type WeaponId = 'sword' | 'gadha' | 'bow' | 'spear';
export const WEAPON_IDS: readonly WeaponId[] = ['sword', 'gadha', 'bow', 'spear'];
export type WarriorId = 'swordsman' | 'gadhaWarrior' | 'archer' | 'spearman';
export type RealmId = 'temple' | 'kingdom' | 'arena' | 'forest' | 'destruction';
export type Difficulty = 'beginner' | 'warrior' | 'master' | 'legendary' | 'divine';
export type Element = 'fire' | 'earth' | 'thunder' | 'wind' | 'celestial' | 'poison' | 'ice' | 'lightning' | 'physical' | 'spirit';

export type MoveKind = 'light' | 'heavy' | 'air' | 'dash' | 'execution' | 'riposte';
export type MoveKey = 'l1' | 'l2' | 'l3' | 'l4' | 'h1' | 'h2' | 'air' | 'dash' | 'exec' | 'riposte';

/** One attack. All times are ticks of 1/60 s. The forge keys the animation to the same numbers. */
export interface MoveSpec {
  key: MoveKey;
  name: string;
  kind: MoveKind;
  /** Animation clip, always `<weapon>_<key>`. */
  clip: string;
  startup: number;
  active: number;
  recovery: number;
  /** Earliest tick at which another attack or a dodge may interrupt the recovery. */
  cancel: number;
  damage: number;
  /** Farthest distance at which the attack can connect, in metres. Used by the AI and by aim assist. */
  range: number;
  stamina: number;
  /** Posture damage. Posture breaks into a stagger at zero. */
  guard: number;
  knockback: number;
  /** Upward speed. Above zero the target leaves the ground. */
  lift: number;
  /** Ticks before the same move can be used again. */
  cooldown: number;
  /** Thickness of the swept weapon, in metres. */
  radius: number;
  /** Forward drive while attacking. */
  step?: { from: number; to: number; speed: number };
  next?: { light?: MoveKey; heavy?: MoveKey };
  /** Holding the button at this tick keeps charging, up to `max` extra ticks, for `bonus` extra damage. */
  charge?: { at: number; max: number; bonus: number };
  /** Bow attacks release arrows instead of sweeping the weapon. */
  arrows?: { at: number; count: number; spread: number; speed: number };
  /** Heavy hitters shrug off light hits during these ticks. */
  armor?: [number, number];
  /** A ground impact at the end of the swing. */
  slam?: { radius: number; damage: number };
  vfx: 'slash' | 'thrust' | 'smash' | 'shot' | 'spin';
  sfx: 'swing' | 'heavySwing' | 'thrust' | 'draw';
}
