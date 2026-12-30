/** Rules every warrior shares. Times in ticks, 60 to a second; distances in metres; speeds in metres a second. */
export const TICK = 60;
export const DT = 1 / TICK;
export const RULES = {
  gravity: 21, bodyRadius: 0.38, bodyHeight: 1.72, accel: 46, airAccel: 14, friction: 38,
  /** How long an action pressed early is remembered. */
  buffer: 11,
  sprintCost: 13, staminaPause: 42, jumpCost: 8,
  dodge: { ticks: 26, speed: 9.4, until: 15, invulnerable: [2, 14] as const, cost: 20, cancel: 20 },
  block: { arc: 1.9, parryWindow: 9, parryAgain: 26, moveSpeed: 0.42, chip: 0.12, regen: 0.35 },
  parry: { ticks: 18, attackerStagger: 46, energy: 14, ult: 6, counterWindow: 40 },
  perfectDodge: { ult: 6, energy: 6 },
  guardBreak: 58, stagger: 52, knockdown: 42, rise: 30, riseInvulnerable: 40, land: 7,
  poiseRegen: 9, poisePause: 150,
  /** Each further hit of a combo does this much less, down to the floor. */
  comboScaling: 0.09, comboFloor: 0.38, comboReset: 50,
  /** Stun gets shorter the longer a combo runs, so none can last for ever. */
  stunDecay: 0.075, stunFloor: 0.42, comboMax: 12,
  juggle: { max: 4, lift: 0.78 },
  /** Repeated crowd control inside the window lasts this share of its time. */
  control: { window: 600, share: [1, 0.6, 0.3, 0] as const },
  ult: { max: 100, dealt: 0.62, taken: 0.42 },
  hitStop: { light: 4, heavy: 8, blocked: 3, parry: 10 },
  counterBonus: 1.2,
} as const;
export const MATCH = {
  rounds: 2, seconds: 90, intro: 150, roundEnd: 210, matchEnd: 150,
  suddenDeath: { seconds: 20, health: 0.2, drain: 0.02 },
} as const;
