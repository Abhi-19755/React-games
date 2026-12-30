import type { Warrior, WarriorId } from './types';

const S = 60;
export const WARRIORS: Record<WarriorId, Warrior> = {
  agni: {
    id: 'agni', name: 'Agni', native: 'अग्नि', title: 'Keeper of the First Flame', element: 'fire', colors: { main: '#ff5522', glow: '#ffb066', dark: '#3a0d08' },
    style: 'Fast punches, spinning kicks and explosive close-range attacks.', art: 'Long Fist', temper: 'Aggressive, fearless, destructive',
    story: 'She was sent to put the temple fire out. She has carried it ever since.',
    stats: { health: 186, energy: 100, energyRegen: 6, stamina: 100, staminaRegen: 27, speed: 5.6, sprint: 8.4, jump: 8, defence: 0, poise: 100, ultGain: 1 },
    passive: { id: 'burningSpirit', name: 'Burning Spirit', text: 'Hits build heat. At full heat your next Fireball or Inferno Punch is empowered.', n: { max: 5, decay: 5 * S, bonus: 0.45 } },
    abilities: [
      { id: 'fireball', name: 'Fireball', native: 'अग्निगोल', text: 'A fast flame that bursts on impact and leaves the ground burning.', energy: 22, cooldown: 4 * S, release: 15, length: 32, cancel: 24, clip: 'throw', range: 16, n: { speed: 24, radius: 0.42, damage: 11, splash: 5, splashRadius: 2.2, burn: 2.5 * S, flame: 1.4, flameLife: 2.2 * S, life: 70 } },
      { id: 'flameDash', name: 'Flame Dash', native: 'ज्वाला धाव', text: 'Burst forward and leave a burning trail.', energy: 20, cooldown: 6 * S, release: 5, length: 26, cancel: 20, clip: 'dashCast', range: 6, n: { speed: 24, until: 19, damage: 8, trailEvery: 3, trailRadius: 0.95, trailLife: 3 * S } },
      { id: 'infernoPunch', name: 'Inferno Punch', native: 'दावानल मुष्टि', text: 'A blast at arm\'s length. Breaks a guard and throws the target back.', energy: 28, cooldown: 8 * S, release: 19, length: 44, cancel: 34, clip: 'palmBlast', range: 2.6, n: { range: 2.5, arc: 0.8, damage: 17, knockback: 13, armorFrom: 5, armorTo: 22, step: 5 } },
      { id: 'fireWall', name: 'Fire Wall', native: 'अग्नि प्राकार', text: 'Raise a line of flame that burns whoever crosses it.', energy: 30, cooldown: 12 * S, release: 18, length: 38, cancel: 28, clip: 'raiseWall', range: 7, n: { ahead: 3.6, half: 3.6, thick: 0.75, life: 5 * S, every: 20, damage: 4 } },
    ],
    ultimate: { id: 'phoenixInferno', name: 'Phoenix Inferno', native: 'गरुडाग्नि', text: 'Call a firebird out of the sky. Its landing point is marked: leave it, or burn.', energy: 0, cooldown: 0, release: 34, length: 76, cancel: 60, clip: 'ultSky', range: 16, n: { reach: 16, delay: 72, radius: 5.2, damage: 38, knockback: 10, flameLife: 3 * S } },
    rating: { power: 4, speed: 4, defence: 2, range: 3, technique: 2 },
  },
  varuna: {
    id: 'varuna', name: 'Varuna', native: 'वरुण', title: 'Voice of the Deep', element: 'water', colors: { main: '#00bfff', glow: '#9fe8ff', dark: '#06203a' },
    style: 'Fluid movement, redirection, counters and defensive attacks.', art: 'Soft Hand', temper: 'Patient, exact, unhurried',
    story: 'He judges oaths. The river tells him which ones were kept.',
    stats: { health: 212, energy: 110, energyRegen: 8, stamina: 105, staminaRegen: 29, speed: 5.3, sprint: 7.9, jump: 7.8, defence: 0.04, poise: 100, ultGain: 1 },
    passive: { id: 'flowState', name: 'Flow State', text: 'A perfect dodge restores 25 energy and quickens you for a moment.', n: { energy: 25, haste: 2 * S } },
    abilities: [
      { id: 'waterBlade', name: 'Water Blade', native: 'जलधार', text: 'A curved, high-pressure cut that soaks the target.', energy: 20, cooldown: 3.5 * S, release: 14, length: 31, cancel: 23, clip: 'waterArc', range: 14, n: { speed: 22, radius: 0.6, damage: 14, curve: 1.5, wet: 5 * S, pool: 1.7, poolLife: 5 * S, life: 60 } },
      { id: 'tidalShield', name: 'Tidal Shield', native: 'तरंग कवच', text: 'Turning water soaks up damage. Lasts until it breaks or runs dry.', energy: 26, cooldown: 13 * S, release: 10, length: 26, cancel: 14, clip: 'shieldTurn', range: 0, n: { absorb: 34, life: 4 * S } },
      { id: 'aquaWhip', name: 'Aqua Whip', native: 'जल चाबुक', text: 'Catch an enemy and drag them to you.', energy: 24, cooldown: 8 * S, release: 17, length: 40, cancel: 30, clip: 'whip', range: 8.5, n: { range: 8.8, width: 0.8, damage: 10, pull: 1.7, stun: 30, wet: 4 * S } },
      { id: 'frozenGround', name: 'Frozen Ground', native: 'हिमभूमि', text: 'Freeze the ground. Enemies slow and slide; the soaked are held fast.', energy: 30, cooldown: 12 * S, release: 20, length: 40, cancel: 30, clip: 'freezePalm', range: 10, n: { reach: 10, radius: 3.6, life: 5 * S, damage: 7, slow: 0.45, root: 48 } },
    ],
    ultimate: { id: 'tidalPrison', name: 'Tidal Prison', native: 'सागर बन्धन', text: 'A sphere of water closes, holds what it catches, then bursts outward.', energy: 0, cooldown: 0, release: 30, length: 72, cancel: 58, clip: 'ultSphere', range: 13, n: { reach: 13, delay: 46, radius: 4.8, hold: 84, damage: 14, burst: 30, waveRadius: 7.5, knockback: 13 } },
    rating: { power: 2, speed: 3, defence: 4, range: 4, technique: 4 },
  },
  prithvi: {
    id: 'prithvi', name: 'Prithvi', native: 'पृथ्वी', title: 'The Unmoved', element: 'earth', colors: { main: '#59a66c', glow: '#a8f0b4', dark: '#14241a' },
    style: 'Powerful punches, grounded stances and heavy stomps.', art: 'Stone Wrestling', temper: 'Calm, stubborn, enormous',
    story: 'An army once marched around him rather than ask him to step aside.',
    stats: { health: 234, energy: 95, energyRegen: 6.5, stamina: 110, staminaRegen: 24, speed: 4.7, sprint: 7, jump: 7.2, defence: 0.07, poise: 140, ultGain: 0.95 },
    passive: { id: 'unbreakable', name: 'Unbreakable', text: 'With both feet on the ground, knockback is halved and poise returns faster.', n: { knockback: 0.5, poise: 1.8 } },
    abilities: [
      { id: 'rockLaunch', name: 'Rock Launch', native: 'शिलाक्षेप', text: 'Tear a boulder from the ground and hurl it.', energy: 24, cooldown: 5 * S, release: 24, length: 46, cancel: 36, clip: 'liftThrow', range: 14, n: { speed: 18, radius: 0.62, damage: 20, gravity: 7, loft: 3, knockback: 8, rubble: 1.6, rubbleLife: 4 * S, life: 110 } },
      { id: 'stoneWall', name: 'Stone Wall', native: 'शिला प्राकार', text: 'Raise a barrier that stops bodies and attacks. It swallows lightning.', energy: 24, cooldown: 11 * S, release: 12, length: 30, cancel: 20, clip: 'stoneRaise', range: 3, n: { ahead: 2.4, half: 2.3, thick: 0.38, height: 2.5, health: 60, life: 7 * S } },
      { id: 'seismicSlam', name: 'Seismic Slam', native: 'भूकम्प प्रहार', text: 'A ring runs out through the ground. Jump over it.', energy: 28, cooldown: 9 * S, release: 21, length: 48, cancel: 36, clip: 'groundPunch', range: 6, n: { radius: 6.6, speed: 14, damage: 15, lift: 5, armorFrom: 4, armorTo: 24, rubble: 2, rubbleLife: 4 * S } },
      { id: 'stoneArmor', name: 'Stone Armor', native: 'शिला कवच', text: 'Take less damage and shrug off light blows.', energy: 28, cooldown: 16 * S, release: 12, length: 30, cancel: 18, clip: 'armorFlex', range: 0, n: { resist: 0.38, life: 6 * S } },
    ],
    ultimate: { id: 'mountainBreaker', name: 'Mountain Breaker', native: 'गिरिभंग', text: 'Pillars march toward the enemy, then the whole ground heaves.', energy: 0, cooldown: 0, release: 32, length: 84, cancel: 70, clip: 'ultQuake', range: 14, n: { count: 7, gap: 2.1, every: 8, first: 14, radius: 1.75, damage: 9, lift: 6.5, quakeDelay: 34, quakeRadius: 8, quakeDamage: 25 } },
    rating: { power: 5, speed: 1, defence: 5, range: 3, technique: 2 },
  },
  vayu: {
    id: 'vayu', name: 'Vayu', native: 'वायु', title: 'The Open Hand of the Sky', element: 'wind', colors: { main: '#72e6d1', glow: '#d8fff6', dark: '#12322f' },
    style: 'Acrobatic kicks, aerial attacks and high mobility.', art: 'Crane Kicking', temper: 'Playful, restless, hard to hold',
    story: 'Nobody taught her to fall, so she never has.',
    stats: { health: 212, energy: 105, energyRegen: 7.5, stamina: 115, staminaRegen: 31, speed: 6.1, sprint: 9.2, jump: 9.2, defence: 0.03, poise: 100, ultGain: 1.05 },
    passive: { id: 'featherStep', name: 'Feather Step', text: 'Jumps and blows in the air cost half the stamina, and you jump twice.', n: { stamina: 0.5, jumps: 2 } },
    abilities: [
      { id: 'windSlash', name: 'Wind Slash', native: 'वायु खड्ग', text: 'A wide blade of pressed air. Very fast.', energy: 18, cooldown: 3 * S, release: 12, length: 28, cancel: 20, clip: 'slash', air: true, range: 15, n: { speed: 32, radius: 0.85, damage: 13, knockback: 5, life: 34 } },
      { id: 'airStep', name: 'Air Step', native: 'पवन पद', text: 'Dash in any direction, on the ground or in the air.', energy: 14, cooldown: 3.5 * S, release: 2, length: 16, cancel: 10, clip: 'airDash', air: true, range: 5, n: { speed: 23, until: 14, safeFrom: 1, safeTo: 10 } },
      { id: 'vacuumPull', name: 'Vacuum Pull', native: 'वात कर्षण', text: 'The air rushes to one point and takes your enemies with it.', energy: 28, cooldown: 11 * S, release: 18, length: 38, cancel: 28, clip: 'pullIn', range: 9, n: { reach: 9, radius: 5, life: 50, pull: 7.5, pop: 9, popRadius: 2 } },
      { id: 'cycloneKick', name: 'Cyclone Kick', native: 'चक्रवात पाद', text: 'Rise spinning and strike again and again.', energy: 26, cooldown: 8 * S, release: 8, length: 52, cancel: 46, clip: 'cyclone', air: true, range: 2.4, n: { until: 40, every: 7, radius: 1.8, damage: 5.5, speed: 6.4, lift: 2.6, last: 9 } },
    ],
    ultimate: { id: 'celestialTornado', name: 'Celestial Tornado', native: 'स्वर्ग चक्रवात', text: 'A tornado walks after the enemy, lifts them, and bursts.', energy: 0, cooldown: 0, release: 32, length: 74, cancel: 60, clip: 'ultWhirl', range: 12, n: { speed: 4.2, radius: 2.9, life: 4.2 * S, every: 14, damage: 4.2, lift: 5.2, burst: 28, burstRadius: 5 } },
    rating: { power: 2, speed: 5, defence: 1, range: 3, technique: 5 },
  },
  vidyut: {
    id: 'vidyut', name: 'Vidyut', native: 'विद्युत्', title: 'The Space Between', element: 'lightning', colors: { main: '#a855f7', glow: '#d9b8ff', dark: '#1a0d2e' },
    style: 'Precision strikes, rapid movement and short-range teleportation.', art: 'Point Striking', temper: 'Cold, quick, precise',
    story: 'He was struck once as a child. He has been trying to return it.',
    stats: { health: 202, energy: 105, energyRegen: 7.5, stamina: 100, staminaRegen: 28, speed: 5.9, sprint: 8.9, jump: 8.2, defence: 0, poise: 90, ultGain: 1.05 },
    passive: { id: 'staticCharge', name: 'Static Charge', text: 'Moving and hitting build charge. At full charge your next hit shocks.', n: { max: 100, perMetre: 2.2, perHit: 14, damage: 7, stun: 24 } },
    abilities: [
      { id: 'lightningSpear', name: 'Lightning Spear', native: 'विद्युत् शूल', text: 'A thin, nearly instant spear of electricity.', energy: 24, cooldown: 4.5 * S, release: 18, length: 34, cancel: 26, clip: 'javelin', range: 20, n: { speed: 48, radius: 0.3, damage: 18, shock: 2 * S, life: 32 } },
      { id: 'flashStep', name: 'Flash Step', native: 'क्षण पद', text: 'Vanish and reappear a few metres away.', energy: 18, cooldown: 5 * S, release: 4, length: 14, cancel: 8, clip: 'blink', air: true, range: 6, n: { distance: 6 } },
      { id: 'chainLightning', name: 'Chain Lightning', native: 'विद्युत् शृंखला', text: 'Leaps from enemy to enemy, weaker each time.', energy: 28, cooldown: 8 * S, release: 16, length: 36, cancel: 28, clip: 'chain', range: 8.5, n: { range: 9, arc: 1.1, jump: 6, links: 3, damage: 17, falloff: 0.7, stun: 20 } },
      { id: 'thunderCounter', name: 'Thunder Counter', native: 'वज्र प्रत्युत्तर', text: 'Wait for the blow. If it comes, you are already behind it.', energy: 22, cooldown: 10 * S, release: 4, length: 44, cancel: 40, clip: 'counter', range: 3, n: { until: 30, damage: 26, stun: 44, knockback: 5 } },
    ],
    ultimate: { id: 'thunderJudgement', name: 'Thunder Judgement', native: 'वज्र न्याय', text: 'Marked bolts hunt the enemy, and one last bolt ends the storm.', energy: 0, cooldown: 0, release: 34, length: 78, cancel: 62, clip: 'ultStorm', range: 14, n: { reach: 14, count: 7, every: 13, delay: 34, radius: 1.9, damage: 11, lastDelay: 58, lastRadius: 5.2, lastDamage: 36 } },
    rating: { power: 3, speed: 5, defence: 1, range: 4, technique: 4 },
  },
};
export const abilityOf = (w: WarriorId, slot: number) => (slot === 4 ? WARRIORS[w].ultimate : WARRIORS[w].abilities[slot]);
