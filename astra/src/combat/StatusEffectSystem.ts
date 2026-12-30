import type { Element } from '../data/types';

export type StatusId =
  | 'burn' | 'poison' | 'shock' | 'chill' | 'freeze' | 'stun' | 'root'
  | 'armor' | 'ironBody' | 'immovable' | 'immune' | 'haste' | 'regen' | 'reflectNext' | 'thunderCounter' | 'counterStance' | 'spearGuard' | 'deflect' | 'windCloak' | 'enrage';
export interface StatusSpec { id: StatusId; /** Ticks. */ duration: number; /** Damage or healing per second, or a multiplier, depending on the status. */ power?: number; source?: number }
export interface ActiveStatus extends Required<StatusSpec> { age: number }

export const STATUS_INFO: Record<StatusId, { name: string; good: boolean; icon: string; element?: Element }> = {
  burn: { name: 'Burning', good: false, icon: '🜂', element: 'fire' }, poison: { name: 'Poisoned', good: false, icon: '☠', element: 'poison' }, shock: { name: 'Shocked', good: false, icon: 'ϟ', element: 'lightning' },
  chill: { name: 'Chilled', good: false, icon: '❄', element: 'ice' }, freeze: { name: 'Frozen', good: false, icon: '❅', element: 'ice' }, stun: { name: 'Stunned', good: false, icon: '✶' }, root: { name: 'Rooted', good: false, icon: '⚶', element: 'earth' },
  armor: { name: 'Fire Armor', good: true, icon: '⛨' }, ironBody: { name: 'Iron Body', good: true, icon: '⛊' }, immovable: { name: 'Immovable', good: true, icon: '⛰' }, immune: { name: 'Divine Protection', good: true, icon: '✦' },
  haste: { name: 'Swift', good: true, icon: '»' }, regen: { name: 'Renewal', good: true, icon: '✚' }, reflectNext: { name: 'Divine Parry', good: true, icon: '⟲' }, thunderCounter: { name: 'Thunder Counter', good: true, icon: 'ϟ' },
  counterStance: { name: 'Counter Thrust', good: true, icon: '⤧' },
  spearGuard: { name: 'Spear Guard', good: true, icon: '⛨' }, deflect: { name: 'Wind Barrier', good: true, icon: '≋' }, windCloak: { name: 'Wind Cloak', good: true, icon: '〰' }, enrage: { name: 'Enraged', good: true, icon: '✹' },
};
/** These stop the target from acting at all. */
const DISABLING: readonly StatusId[] = ['freeze', 'stun'];

export class StatusEffects {
  private readonly active = new Map<StatusId, ActiveStatus>();
  /** Bosses shake off control quickly, and each repeat works for less time. */
  private controlled = 0;
  private calm = 0;
  constructor(private readonly resist = 0) {}

  get list(): readonly ActiveStatus[] { return [...this.active.values()]; }
  has(id: StatusId) { return this.active.has(id); }
  get(id: StatusId) { return this.active.get(id); }
  remaining(id: StatusId) { const s = this.active.get(id); return s ? s.duration - s.age : 0; }

  /** Refreshing keeps the stronger power and the longer time left. Returns false when it was resisted. */
  add(spec: StatusSpec): boolean {
    if (!STATUS_INFO[spec.id].good && this.has('immune')) return false;
    let duration = spec.duration;
    if (DISABLING.includes(spec.id) || spec.id === 'root') { duration = Math.round(duration * (1 - this.resist) * 0.65 ** this.controlled); if (duration < 6) return false; this.controlled++; }
    const old = this.active.get(spec.id), left = old ? old.duration - old.age : 0;
    this.active.set(spec.id, { id: spec.id, duration: Math.max(left, duration), power: Math.max(old?.power ?? 0, spec.power ?? 1), source: spec.source ?? old?.source ?? -1, age: 0 });
    return true;
  }
  remove(id: StatusId) { return this.active.delete(id); }
  cleanse() { for (const id of this.active.keys()) if (!STATUS_INFO[id].good) this.active.delete(id); }
  clear() { this.active.clear(); this.controlled = 0; }

  /** Ages everything by one tick. Damage over time is paid out twice a second, so numbers stay readable. */
  tick(apply: { damage(amount: number, element: Element, source: number): void; heal(amount: number): void }) {
    for (const s of [...this.active.values()]) {
      s.age++;
      if (s.age % 30 === 0) {
        if (s.id === 'burn' || s.id === 'poison') apply.damage(s.power / 2, STATUS_INFO[s.id].element!, s.source);
        if (s.id === 'regen') apply.heal(s.power / 2);
      }
      if (s.age >= s.duration) this.active.delete(s.id);
    }
    // Eight seconds without being controlled, and the first freeze works at full strength again.
    this.calm = this.disabled ? 0 : this.calm + 1; if (this.calm > 480) this.controlled = 0;
  }

  get disabled() { return DISABLING.some((s) => this.active.has(s)); }
  get speed() { return (this.has('chill') ? 0.6 : 1) * (this.has('haste') ? 1.25 : 1) * (this.has('windCloak') ? 1.4 : 1) * (this.has('root') ? 0 : 1); }
  get attackSpeed() { return (this.has('chill') ? 0.75 : 1) * (this.has('haste') ? 1.15 : 1) * (this.has('enrage') ? 1.12 : 1); }
  /** Share of incoming damage that gets through. */
  get taken() { return (this.has('armor') ? 0.5 : 1) * (this.has('ironBody') ? 0.6 : 1) * (this.has('immovable') ? 0.55 : 1) * (this.has('shock') ? 1.15 : 1); }
  get unstoppable() { return this.has('ironBody') || this.has('immovable') || this.has('immune'); }
}
