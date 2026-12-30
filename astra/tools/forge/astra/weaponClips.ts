import { Quaternion, Vector3 } from 'three';
import { ACTION_TICKS as T, MOVES, moveLength, WEAPON_SPAN } from '../../../src/data/moves';
import type { MoveKey, MoveSpec, WeaponId } from '../../../src/data/types';
import type { Clip } from '../clips';
import { PARENT, type Bone, type Joints } from '../rig';
import { smoothstep, type V3 } from '../sdf';
import { bake, bakeLocal, FIST, mix, sample, solve, type Key, type Pose, type Step } from './pose';
import type { Motion } from './retarget';

const E_R: V3 = [-0.7, -0.8, -0.35], E_L: V3 = [0.7, -0.8, -0.35], UP_R: V3 = [-1, 0.1, 0.2], UP_L: V3 = [1, 0.1, 0.2];
const P = (base: Pose, o: Partial<Pose>): Pose => ({ ...base, ...o });

/** Resting guard for each weapon: footwork, line of the body and where the point threatens. */
const STANCE: Record<WeaponId, Pose> = {
  // Right side leads, blade across the centre line, rear hand open for balance.
  sword: {
    hips: [0, -0.13, 0], hipsRot: [5, 30, 0], spine: [6, 6, 0], head: [2, 0, 0], shrug: 3, right: [-0.2, 1.1, 0.44], left: [0.36, 1.12, -0.06], aimR: [14, 50], aimL: [40, 30],
    join: 0, along: 0, elbowR: E_R, elbowL: [0.6, -0.6, -0.8], feet: [[0.19, 0.02, -0.34, 14, 48], [-0.13, 0, 0.27, 0, -4]], turn: 0,
  },
  // Wrestler's base: wide, low, the gadha resting on the right shoulder in both hands.
  gadha: {
    hips: [0, -0.17, 0], hipsRot: [4, -24, 0], spine: [8, -4, 0], head: [2, 0, 0], shrug: 4, right: [-0.26, 1.28, 0.24], left: [-0.02, 1.08, 0.36], aimR: [-158, 34], aimL: [0, 45],
    join: 1, along: -0.24, elbowR: [-1, 0.1, -0.35], elbowL: [0.6, -0.9, 0.2], feet: [[0.24, 0, 0.27, 0, 12], [-0.24, 0.01, -0.27, 8, -46]], turn: 0,
  },
  // Archer's line: left shoulder to the target, bow low and ready.
  bow: {
    hips: [0, -0.07, 0], hipsRot: [2, -48, 0], spine: [3, -8, 0], head: [2, 0, 0], shrug: 2, right: [-0.05, 1.14, 0.2], left: [0.2, 1.2, 0.47], aimR: [0, 80], aimL: [-6, 76],
    join: 0, along: 0, elbowR: E_R, elbowL: [0.9, -0.5, 0], feet: [[0.1, 0, 0.27, 0, -30], [-0.16, 0.01, -0.27, 6, -78]], turn: 0,
  },
  // Silambam guard: point at the opponent's throat, rear hand at the hip.
  spear: {
    hips: [0, -0.14, 0], hipsRot: [5, -38, 0], spine: [6, -8, 0], head: [2, 0, 0], shrug: 3, right: [-0.27, 1.05, -0.05], left: [0.1, 1.2, 0.5], aimR: [9, 11], aimL: [0, 10],
    join: 1, along: 0.56, elbowR: [-1, -0.55, -0.1], elbowL: [0.8, -0.8, 0], feet: [[0.17, 0, 0.32, 0, 6], [-0.17, 0.02, -0.32, 12, -44]], turn: 0,
  },
};
/** How the weapon is carried while running, measured with a square chest. */
const CARRY: Record<WeaponId, { pose: Partial<Pose>; right: number; left: number }> = {
  sword: { pose: { right: [-0.4, 0.95, 0.12], aimR: [-150, -8] }, right: 0.72, left: 0.1 },
  gadha: { pose: { right: [-0.3, 1.3, 0.24], aimR: [-168, 16], join: 0, left: [0.3, 1.05, 0.2] }, right: 1, left: 0.15 },
  bow: { pose: { left: [0.4, 1.02, 0.14], aimL: [60, 40] }, right: 0.1, left: 0.75 },
  spear: { pose: { right: [-0.36, 0.98, -0.02], aimR: [30, 14], join: 1, along: 0.62, left: [0.2, 1.2, 0.4] }, right: 1, left: 1 },
};

const lunge = (z: number, w = 0.15): [Step, Step] => [[w, 0.02, -0.42, 26, 40], [-w, 0, z, 0, -6]];
const lungeL = (z: number, w = 0.17): [Step, Step] => [[w, 0, z, 0, 4], [-w, 0.03, -0.42, 28, -38]];
const plant = (w: number, z = 0.12): [Step, Step] => [[w, 0, z, 0, 16], [-w, 0, -z, 6, -24]];
const air = (a = 0.3, b = 0.1): [Step, Step] => [[0.12, a, 0.16, 34, 6], [-0.12, b, -0.18, 52, -10]];

/** Wind-up, middle and end of each blow. The middle keeps wide arcs in front of the body instead of through it. */
interface Blow { wind: Partial<Pose>; mid?: Partial<Pose>; end: Partial<Pose>; hold?: Partial<Pose>; turn?: number; slow?: boolean }
const BLOWS: Record<WeaponId, Partial<Record<MoveKey, Blow>>> = {
  sword: {
    l1: {
      wind: { hipsRot: [4, 2, 0], spine: [2, -34, 6], right: [-0.44, 1.52, -0.02], aimR: [-128, 52], left: [0.22, 1.3, 0.34], feet: lunge(0.24) },
      mid: { hipsRot: [8, 26, 0], spine: [10, 4, 0], right: [-0.12, 1.32, 0.64], aimR: [-14, 18], left: [0.4, 1.1, 0.02], feet: lunge(0.4) },
      end: { hipsRot: [10, 42, 0], spine: [14, 30, -4], right: [0.2, 1.02, 0.44], aimR: [84, -16], left: [0.42, 1.0, -0.24], feet: lunge(0.44) },
    },
    l2: {
      wind: { hipsRot: [6, 44, 0], spine: [8, 34, 0], right: [0.24, 1.2, 0.3], aimR: [128, 18], left: [0.36, 1.05, -0.1], feet: lunge(0.3) },
      mid: { hipsRot: [8, 24, 0], spine: [8, 0, 0], right: [-0.12, 1.26, 0.64], aimR: [16, 6], left: [0.4, 1.2, 0], feet: lunge(0.44) },
      end: { hipsRot: [6, 4, 0], spine: [6, -34, 0], right: [-0.54, 1.2, 0.26], aimR: [-98, 4], left: [0.36, 1.3, 0.24], feet: lunge(0.46) },
    },
    l3: {
      wind: { hips: [0, -0.3, -0.02], hipsRot: [14, 6, 0], spine: [20, -26, 0], right: [-0.42, 0.84, -0.06], aimR: [-96, -42], left: [0.24, 1.0, 0.34], feet: lunge(0.3) },
      mid: { hips: [0, -0.2, 0.08], hipsRot: [8, 24, 0], spine: [8, 0, 0], right: [-0.14, 1.08, 0.62], aimR: [-4, -4], left: [0.4, 0.95, 0], feet: lunge(0.46) },
      end: { hips: [0, -0.06, 0.12], hipsRot: [-2, 40, 0], spine: [-10, 26, 0], head: [-8, 0, 0], right: [0.12, 1.74, 0.36], aimR: [44, 66], left: [0.42, 0.98, -0.28], feet: lunge(0.44) },
    },
    l4: {
      turn: 360,
      wind: { hips: [0, -0.2, 0], hipsRot: [6, -14, 0], spine: [6, -38, 0], right: [-0.48, 1.24, -0.04], aimR: [-112, 10], left: [0.1, 1.24, 0.38], turn: 10, feet: plant(0.18) },
      mid: { hips: [0, -0.1, 0.02], hipsRot: [4, 10, 0], spine: [4, -10, 0], right: [-0.44, 1.26, 0.42], aimR: [-52, 4], left: [0.5, 1.25, 0], turn: 190, feet: [[0.08, 0.1, 0.06, 40, 0], [-0.08, 0.02, 0, 22, 0]] },
      end: { hips: [0, -0.16, 0.1], hipsRot: [8, 30, 0], spine: [8, 20, 0], right: [-0.08, 1.2, 0.62], aimR: [34, -2], left: [0.5, 1.1, -0.2], turn: 360, feet: lunge(0.46) },
      hold: { hips: [0, -0.18, 0.1], hipsRot: [8, 40, 0], spine: [8, 34, 0], right: [0.22, 1.12, 0.42], aimR: [92, -6], left: [0.5, 1.0, -0.3], turn: 360, feet: lunge(0.46) },
    },
    h1: {
      wind: { hips: [0, -0.04, -0.06], hipsRot: [-6, 8, 0], spine: [-18, -6, 0], head: [-4, 0, 0], right: [-0.06, 1.88, 0.0], aimR: [0, 138], join: 1, along: -0.1, elbowR: UP_R, elbowL: UP_L, feet: lunge(0.16) },
      mid: { hips: [0, -0.12, 0.08], hipsRot: [8, 16, 0], spine: [12, 0, 0], right: [-0.04, 1.6, 0.56], aimR: [0, 40], join: 1, along: -0.1, feet: lunge(0.42) },
      end: { hips: [0, -0.28, 0.16], hipsRot: [16, 18, 0], spine: [28, 0, 0], head: [8, 0, 0], right: [-0.02, 0.92, 0.6], aimR: [2, -38], join: 1, along: -0.1, feet: lunge(0.54) },
    },
    h2: {
      wind: { hips: [0, -0.38, 0], hipsRot: [18, 0, 0], spine: [26, -20, 0], right: [-0.36, 0.72, -0.08], aimR: [-150, -28], left: [0.2, 0.9, 0.36], feet: lunge(0.3) },
      mid: { hips: [0, -0.2, 0.1], hipsRot: [8, 20, 0], spine: [6, 0, 0], right: [-0.16, 1.02, 0.6], aimR: [-10, -18], left: [0.4, 0.9, 0], feet: lunge(0.44) },
      end: { hips: [0, 0.04, 0.12], hipsRot: [-10, 26, 0], spine: [-18, 8, 0], head: [-16, 0, 0], right: [-0.16, 2.02, 0.26], aimR: [4, 92], left: [0.46, 0.9, -0.26], elbowR: UP_R, feet: [[0.14, 0.05, -0.2, 46, 20], [-0.13, 0.01, 0.24, 14, -4]] },
    },
    air: {
      wind: { hips: [0, 0.02, 0], hipsRot: [-6, 6, 0], spine: [-12, -20, 0], right: [-0.3, 1.82, -0.06], aimR: [-30, 128], elbowR: UP_R, feet: air(0.42, 0.26) },
      mid: { hipsRot: [10, 14, 0], spine: [14, 0, 0], right: [-0.14, 1.55, 0.56], aimR: [-6, 30], feet: air(0.36, 0.2) },
      end: { hipsRot: [18, 24, 0], spine: [28, 14, 0], head: [14, 0, 0], right: [0.06, 1.0, 0.5], aimR: [28, -46], left: [0.5, 1.4, -0.3], feet: air(0.24, 0.1) },
    },
    dash: {
      wind: { hips: [0, -0.24, 0.06], hipsRot: [18, 40, 0], spine: [16, 34, 0], right: [0.26, 1.08, 0.26], aimR: [142, 8], left: [0.3, 0.9, -0.1], feet: lunge(0.34) },
      mid: { hips: [0, -0.3, 0.16], hipsRot: [18, 20, 0], spine: [16, 0, 0], right: [-0.1, 1.08, 0.72], aimR: [14, 0], feet: lunge(0.6) },
      end: { hips: [0, -0.3, 0.18], hipsRot: [14, 0, 0], spine: [12, -36, 0], right: [-0.56, 1.1, 0.34], aimR: [-104, 6], left: [0.34, 1.3, 0.26], feet: lunge(0.6) },
    },
    exec: {
      slow: true,
      wind: { hips: [0, 0, -0.06], hipsRot: [-6, 0, 0], spine: [-16, -26, 0], head: [6, 0, 0], right: [-0.24, 1.94, -0.04], aimR: [-40, 118], left: [0.14, 1.34, 0.46], elbowR: UP_R, feet: lunge(0.2) },
      mid: { hips: [0, -0.14, 0.08], hipsRot: [8, 24, 0], spine: [14, 6, 0], right: [-0.1, 1.45, 0.62], aimR: [-10, 26], left: [0.4, 1.1, 0], feet: lunge(0.42) },
      end: { hips: [0, -0.34, 0.14], hipsRot: [18, 44, 0], spine: [26, 34, 0], head: [10, -10, 0], right: [0.24, 0.78, 0.46], aimR: [96, -32], left: [0.46, 1.1, -0.36], feet: lunge(0.54) },
    },
    riposte: {
      wind: { hipsRot: [6, 46, 0], spine: [8, 38, 0], right: [0.26, 1.34, 0.26], aimR: [140, 34], feet: lunge(0.3) },
      mid: { hipsRot: [8, 24, 0], spine: [8, 0, 0], right: [-0.12, 1.34, 0.66], aimR: [12, 10], feet: lunge(0.5) },
      end: { hipsRot: [8, 0, 0], spine: [10, -42, 0], right: [-0.56, 1.08, 0.24], aimR: [-112, -14], left: [0.36, 1.36, 0.26], feet: lunge(0.54) },
    },
  },
  gadha: {
    l1: {
      wind: { hips: [0, -0.24, -0.06], hipsRot: [4, -56, 0], spine: [6, -34, 0], right: [-0.46, 1.3, -0.12], aimR: [-168, 22], feet: lungeL(0.2, 0.22) },
      mid: { hips: [0, -0.24, 0.08], hipsRot: [8, -10, 0], spine: [8, 0, 0], right: [-0.24, 1.2, 0.5], aimR: [-52, 6], feet: lungeL(0.36, 0.22) },
      end: { hips: [0, -0.22, 0.12], hipsRot: [8, 26, 0], spine: [10, 36, 0], right: [0.2, 1.2, 0.46], aimR: [92, 6], elbowL: [1, 0, -0.4], feet: lungeL(0.38, 0.22) },
    },
    l2: {
      wind: { hips: [0, -0.22, 0], hipsRot: [6, 34, 0], spine: [6, 38, 0], right: [0.26, 1.28, 0.26], aimR: [160, 20], elbowL: [1, 0, -0.4], feet: lungeL(0.26, 0.22) },
      mid: { hips: [0, -0.24, 0.1], hipsRot: [8, 4, 0], spine: [8, 0, 0], right: [-0.08, 1.2, 0.54], aimR: [34, 4], feet: lungeL(0.4, 0.22) },
      end: { hips: [0, -0.22, 0.1], hipsRot: [6, -36, 0], spine: [8, -34, 0], right: [-0.44, 1.26, 0.3], aimR: [-96, 8], feet: lungeL(0.4, 0.22) },
    },
    l3: {
      wind: { hips: [0, -0.02, -0.08], hipsRot: [-8, -10, 0], spine: [-18, -4, 0], right: [-0.08, 1.84, 0.02], aimR: [-10, 142], elbowR: UP_R, elbowL: UP_L, feet: lungeL(0.18, 0.2) },
      mid: { hips: [0, -0.12, 0.08], hipsRot: [8, -4, 0], spine: [10, 0, 0], right: [-0.05, 1.62, 0.5], aimR: [-4, 44], feet: lungeL(0.36, 0.22) },
      end: { hips: [0, -0.4, 0.16], hipsRot: [22, 0, 0], spine: [32, 0, 0], head: [4, 0, 0], right: [-0.04, 0.78, 0.56], aimR: [0, -30], feet: lungeL(0.46, 0.24) },
    },
    h1: {
      wind: { hips: [0, 0.0, -0.12], hipsRot: [-14, 0, 0], spine: [-26, 0, 0], head: [2, 0, 0], right: [-0.05, 1.92, -0.08], aimR: [0, 164], elbowR: UP_R, elbowL: UP_L, feet: [[0.17, 0.04, 0.2, 20, 6], [-0.22, 0.0, -0.3, 0, -40]] },
      mid: { hips: [0, -0.1, 0.08], hipsRot: [8, 0, 0], spine: [12, 0, 0], right: [-0.05, 1.7, 0.48], aimR: [0, 52], feet: lungeL(0.44, 0.24) },
      end: { hips: [0, -0.46, 0.2], hipsRot: [28, 0, 0], spine: [40, 0, 0], head: [6, 0, 0], right: [-0.03, 0.64, 0.6], aimR: [0, -26], feet: lungeL(0.56, 0.26) },
    },
    h2: {
      wind: { hips: [0, -0.4, -0.02], hipsRot: [16, -44, 0], spine: [26, -24, 0], right: [-0.4, 0.78, -0.04], aimR: [-158, -20], feet: lungeL(0.24, 0.26) },
      mid: { hips: [0, -0.28, 0.1], hipsRot: [10, -8, 0], spine: [12, 0, 0], right: [-0.16, 0.92, 0.5], aimR: [-16, -28], feet: lungeL(0.42, 0.24) },
      end: { hips: [0, 0.02, 0.14], hipsRot: [-12, 14, 0], spine: [-20, 12, 0], head: [-14, 0, 0], right: [0.06, 1.86, 0.3], aimR: [26, 86], elbowR: UP_R, elbowL: UP_L, feet: [[0.2, 0.02, 0.32, 16, 10], [-0.2, 0.06, -0.24, 46, -20]] },
    },
    air: {
      wind: { hips: [0, 0.02, -0.04], hipsRot: [-14, 0, 0], spine: [-24, 0, 0], right: [-0.05, 1.9, -0.06], aimR: [0, 160], elbowR: UP_R, elbowL: UP_L, feet: air(0.46, 0.36) },
      mid: { hipsRot: [10, 0, 0], spine: [16, 0, 0], right: [-0.05, 1.62, 0.5], aimR: [0, 46], feet: air(0.36, 0.22) },
      end: { hips: [0, -0.16, 0], hipsRot: [26, 0, 0], spine: [36, 0, 0], right: [-0.04, 0.84, 0.58], aimR: [0, -34], feet: plant(0.24, 0.16) },
    },
    dash: {
      wind: { hips: [0, -0.26, 0.06], hipsRot: [18, -40, 0], spine: [16, -26, 0], right: [-0.44, 1.12, -0.06], aimR: [-164, 4], feet: lungeL(0.36, 0.2) },
      mid: { hips: [0, -0.28, 0.16], hipsRot: [20, 0, 0], spine: [18, 0, 0], right: [-0.18, 1.14, 0.56], aimR: [-40, 4], feet: lungeL(0.54, 0.22) },
      end: { hips: [0, -0.24, 0.18], hipsRot: [14, 34, 0], spine: [12, 40, 0], right: [0.24, 1.34, 0.42], aimR: [104, 24], elbowL: [1, 0, -0.4], feet: lungeL(0.52, 0.22) },
    },
    exec: {
      slow: true,
      wind: { hips: [0, 0.02, -0.12], hipsRot: [-14, 0, 0], spine: [-28, 0, 0], head: [6, 0, 0], right: [-0.05, 1.95, -0.08], aimR: [0, 168], elbowR: UP_R, elbowL: UP_L, feet: [[0.17, 0.06, 0.2, 26, 6], [-0.22, 0.0, -0.3, 0, -40]] },
      mid: { hips: [0, -0.1, 0.08], spine: [12, 0, 0], right: [-0.05, 1.7, 0.48], aimR: [0, 52], feet: lungeL(0.4, 0.24) },
      end: { hips: [0, -0.48, 0.16], hipsRot: [28, 0, 0], spine: [44, 0, 0], right: [-0.03, 0.62, 0.6], aimR: [0, -24], feet: lungeL(0.48, 0.26) },
    },
    riposte: {
      wind: { hips: [0, -0.24, 0], hipsRot: [6, 30, 0], spine: [6, 34, 0], right: [0.22, 1.24, 0.3], aimR: [150, 10], elbowL: [1, 0, -0.4], feet: lungeL(0.3, 0.22) },
      mid: { hips: [0, -0.26, 0.12], hipsRot: [8, 0, 0], spine: [8, 0, 0], right: [-0.08, 1.24, 0.56], aimR: [30, 8], feet: lungeL(0.46, 0.22) },
      end: { hips: [0, -0.22, 0.12], hipsRot: [4, -40, 0], spine: [6, -38, 0], right: [-0.44, 1.4, 0.3], aimR: [-100, 26], feet: lungeL(0.46, 0.22) },
    },
  },
  bow: {
    l3: {
      wind: { hips: [0, -0.16, 0], hipsRot: [6, 34, 0], spine: [6, 34, 0], left: [0.42, 1.28, -0.02], aimL: [88, 62], right: [-0.2, 1.2, 0.3], feet: lungeL(0.24) },
      mid: { hips: [0, -0.18, 0.08], hipsRot: [8, 0, 0], spine: [8, 0, 0], left: [0.12, 1.24, 0.6], aimL: [16, 16], right: [-0.36, 1.1, 0.02], feet: lungeL(0.38) },
      end: { hips: [0, -0.16, 0.08], hipsRot: [6, -34, 0], spine: [6, -34, 0], left: [-0.3, 1.18, 0.46], aimL: [-86, -14], right: [-0.44, 1.0, -0.24], feet: lungeL(0.38) },
    },
    h2: {
      wind: { hips: [0, -0.36, 0], hipsRot: [14, 14, 0], spine: [24, 14, 0], left: [0.34, 0.8, 0.06], aimL: [110, -24], right: [-0.24, 1, 0.3], feet: lungeL(0.28) },
      mid: { hips: [0, -0.2, 0.08], hipsRot: [6, 0, 0], spine: [6, 0, 0], left: [0.14, 1.02, 0.6], aimL: [10, -10], right: [-0.36, 1.0, 0], feet: lungeL(0.4) },
      end: { hips: [0, 0, 0.1], hipsRot: [-8, -16, 0], spine: [-14, -8, 0], head: [-10, 0, 0], left: [0.12, 1.86, 0.34], aimL: [-6, 84], right: [-0.4, 0.96, -0.2], elbowL: UP_L, feet: lungeL(0.32) },
    },
  },
  spear: {
    l1: {
      wind: { hips: [0, -0.18, -0.06], hipsRot: [4, -56, 0], spine: [6, -22, 0], right: [-0.32, 1.12, -0.3], aimR: [7, 6], along: 0.62, feet: lungeL(0.28) },
      end: { hips: [0, -0.24, 0.14], hipsRot: [10, -8, 0], spine: [10, 14, 0], right: [-0.1, 1.26, 0.46], aimR: [2, 2], along: 0.26, feet: lungeL(0.5) },
    },
    l2: {
      wind: { hips: [0, -0.2, -0.04], hipsRot: [4, -52, 0], spine: [4, -24, 0], right: [-0.32, 1.26, -0.28], aimR: [8, -2], along: 0.62, feet: lungeL(0.32) },
      end: { hips: [0, -0.22, 0.16], hipsRot: [8, -4, 0], spine: [8, 18, 0], right: [-0.08, 1.36, 0.48], aimR: [0, 8], along: 0.24, feet: lungeL(0.52) },
    },
    l3: {
      wind: { hips: [0, -0.22, 0], hipsRot: [6, -52, 0], spine: [8, -36, 0], right: [-0.42, 1.08, 0.04], aimR: [-100, 2], along: 0.42, feet: lungeL(0.26, 0.2) },
      mid: { hips: [0, -0.24, 0.06], hipsRot: [8, -8, 0], spine: [8, 0, 0], right: [-0.2, 1.08, 0.36], aimR: [-6, -8], along: 0.36, feet: lungeL(0.36, 0.2) },
      end: { hips: [0, -0.22, 0.08], hipsRot: [8, 28, 0], spine: [10, 32, 0], right: [0.14, 1.08, 0.32], aimR: [88, -6], along: 0.34, elbowL: [1, -0.1, -0.5], feet: lungeL(0.36, 0.2) },
    },
    l4: {
      wind: { hips: [0, -0.26, -0.12], hipsRot: [2, -64, 0], spine: [4, -26, 0], right: [-0.34, 1.16, -0.38], aimR: [6, 0], along: 0.62, feet: lungeL(0.2) },
      end: { hips: [0, -0.36, 0.28], hipsRot: [18, 0, 0], spine: [16, 20, 0], right: [-0.06, 1.18, 0.6], aimR: [0, 0], along: 0.2, feet: lungeL(0.7) },
    },
    h1: {
      wind: { hips: [0, -0.02, -0.06], hipsRot: [-6, -20, 0], spine: [-16, 0, 0], right: [-0.1, 1.52, -0.02], aimR: [-6, 120], along: 0.4, elbowL: UP_L, feet: lungeL(0.18) },
      mid: { hips: [0, -0.12, 0.08], hipsRot: [6, -10, 0], spine: [10, 0, 0], right: [-0.1, 1.3, 0.24], aimR: [0, 42], along: 0.42, feet: lungeL(0.4) },
      end: { hips: [0, -0.34, 0.16], hipsRot: [16, -6, 0], spine: [26, 0, 0], right: [-0.08, 0.96, 0.36], aimR: [0, -16], along: 0.42, feet: lungeL(0.52) },
    },
    h2: {
      wind: { hips: [0, -0.34, 0], hipsRot: [14, -34, 0], spine: [24, -8, 0], right: [-0.22, 1.02, 0.02], aimR: [-10, -34], along: 0.5, feet: lungeL(0.34) },
      mid: { hips: [0, -0.24, 0.08], hipsRot: [6, -20, 0], spine: [10, 0, 0], right: [-0.16, 0.98, 0.22], aimR: [-2, 8], along: 0.48, feet: lungeL(0.42) },
      end: { hips: [0, 0, 0.12], hipsRot: [-8, -8, 0], spine: [-16, 0, 0], head: [-14, 0, 0], right: [-0.12, 1.18, 0.34], aimR: [4, 76], along: 0.5, elbowL: UP_L, feet: [[0.17, 0.01, 0.34, 14, 6], [-0.17, 0.06, -0.22, 46, -20]] },
    },
    air: {
      wind: { hipsRot: [-4, -20, 0], spine: [-14, -14, 0], right: [-0.24, 1.72, -0.08], aimR: [4, -20], along: 0.5, elbowR: UP_R, feet: air(0.44, 0.3) },
      end: { hipsRot: [22, 0, 0], spine: [30, 0, 0], head: [16, 0, 0], right: [-0.1, 1.12, 0.36], aimR: [0, -52], along: 0.36, feet: air(0.4, 0.14) },
    },
    dash: {
      wind: { hips: [0, -0.24, 0], hipsRot: [14, -44, 0], spine: [12, -18, 0], right: [-0.3, 1.12, -0.24], aimR: [5, 2], along: 0.62, feet: lungeL(0.34) },
      end: { hips: [0, -0.34, 0.26], hipsRot: [22, -4, 0], spine: [18, 14, 0], right: [-0.08, 1.14, 0.54], aimR: [0, 1], along: 0.22, feet: lungeL(0.68) },
    },
    exec: {
      slow: true,
      wind: { hips: [0, -0.08, -0.14], hipsRot: [-4, -60, 0], spine: [-4, -30, 0], right: [-0.34, 1.42, -0.36], aimR: [6, -8], along: 0.62, feet: lungeL(0.16) },
      end: { hips: [0, -0.32, 0.2], hipsRot: [18, 0, 0], spine: [20, 18, 0], right: [-0.06, 1.1, 0.54], aimR: [0, -10], along: 0.24, feet: lungeL(0.56) },
    },
    riposte: {
      wind: { hips: [0, -0.2, -0.04], hipsRot: [4, -52, 0], spine: [4, -24, 0], right: [-0.32, 1.2, -0.28], aimR: [7, 2], along: 0.62, feet: lungeL(0.3) },
      end: { hips: [0, -0.3, 0.2], hipsRot: [14, 0, 0], spine: [12, 18, 0], right: [-0.06, 1.24, 0.56], aimR: [0, 4], along: 0.22, feet: lungeL(0.6) },
    },
  },
};
/** Full draw: back straight, string hand at the jaw. `at` leans the shot up or down. */
const DRAWN: Partial<Pose> = { hips: [0, -0.05, 0], hipsRot: [0, -64, 0], spine: [0, -18, 0], left: [0.06, 1.52, 0.66], aimL: [0, 86], right: [-0.05, 1.53, -0.06], elbowR: [-1, 0.25, -0.4], elbowL: [1, -0.2, 0], shrug: 2, feet: [[0.1, 0, 0.3, 0, -34], [-0.14, 0, -0.3, 0, -82]] };
const NOCK: Partial<Pose> = { ...DRAWN, right: [0.03, 1.5, 0.44], left: [0.07, 1.48, 0.62] }, LOOSED: Partial<Pose> = { ...DRAWN, right: [-0.3, 1.52, -0.2], left: [0.07, 1.5, 0.68], aimL: [0, 76] };

function attack(j: Joints, w: WeaponId, m: MoveSpec): Clip {
  const base = STANCE[w], total = moveLength(m), hit = m.startup, end = hit + m.active;
  let keys: Key[];
  if (m.arrows) {
    const k = m.kind === 'air' ? { feet: air(0.34, 0.16), hipsRot: [14, -54, 0] as V3 } : m.kind === 'dash' ? { feet: lungeL(0.44), hips: [0, -0.2, 0.08] as V3 } : {};
    const shake = m.key === 'exec' ? { left: [0.06, 1.42, 0.68] as V3, spine: [6, -18, 0] as V3 } : {};
    keys = [{ at: 0, pose: base }, { at: hit * 0.36, pose: P(base, { ...NOCK, ...k }), ease: 'out' }, { at: hit * 0.86, pose: P(base, { ...DRAWN, ...k, ...shake }) }, { at: hit, pose: P(base, { ...DRAWN, ...k, ...shake }) }, { at: hit + 3, pose: P(base, { ...LOOSED, ...k }), ease: 'snap' }, { at: hit + 3 + m.recovery * 0.35, pose: P(base, { ...LOOSED, ...k }) }, { at: total, pose: base }];
  } else {
    const b = BLOWS[w][m.key]; if (!b) throw new Error(`No animation for ${w} ${m.key}`);
    const wind = P(base, b.wind), last = P(base, b.end), done = P(base, { turn: b.turn ?? 0 });
    keys = [{ at: 0, pose: base }, { at: hit * (b.slow ? 0.6 : 0.68), pose: wind, ease: 'out' }, { at: hit - 1, pose: mix(wind, P(base, b.mid ?? b.end), 0.06) }];
    if (b.mid) keys.push({ at: hit + m.active * 0.45, pose: P(base, b.mid), ease: 'flow' });
    keys.push({ at: end, pose: last, ease: b.mid ? 'flow' : 'out' }, { at: end + m.recovery * 0.3, pose: b.hold ? P(base, b.hold) : mix(last, done, 0.06), ease: 'out' }, { at: total, pose: done });
  }
  // One key per tick: a thrust crosses its whole reach in about four.
  return bake(j, m.clip, total, false, (t) => sample(keys, t), undefined, 1);
}

/** Blade positions for hit detection, in the fighter's own space: base xyz then tip xyz, one row per tick. */
export type WeaponPath = { from: number; rows: number[][] };
export function weaponPath(j: Joints, w: WeaponId, m: MoveSpec, clip: Clip): WeaponPath {
  // The bow sweeps are led by the left hand, so read the pose back from the baked clip instead of the solver.
  const span = WEAPON_SPAN[w], hand: Bone = w === 'bow' ? 'LeftHand' : 'RightHand', rows: number[][] = [], from = m.startup - 1;
  for (let t = from; t <= m.startup + m.active; t++) {
    const { fist, dir } = grip(j, clip, t / 60, hand), at = (d: number) => [fist[0] + dir[0] * d, fist[1] + dir[1] * d, fist[2] + dir[2] * d];
    rows.push([...at(span.from), ...at(span.to)].map((n) => Math.round(n * 1000) / 1000));
  }
  return { from, rows };
}
export function grip(j: Joints, clip: Clip, time: number, hand: Bone) {
  let i = 0; while (i < clip.times.length - 2 && clip.times[i + 1] < time) i++;
  const u = Math.min(1, Math.max(0, (time - clip.times[i]) / (clip.times[i + 1] - clip.times[i]))), q = (b: Bone) => new Quaternion().fromArray(clip.rotations[b], i * 4).slerp(new Quaternion().fromArray(clip.rotations[b], i * 4 + 4), u);
  const chain: Bone[] = []; for (let b: Bone | null = hand; b; b = PARENT[b]) chain.unshift(b);
  const pos = new Vector3().fromArray(clip.hips, i * 3).lerp(new Vector3().fromArray(clip.hips, i * 3 + 3), u), rot = q('Hips');
  for (const b of chain.slice(1)) { const p = PARENT[b]!; pos.add(new Vector3(...j[b]).sub(new Vector3(...j[p])).applyQuaternion(rot)); rot.multiply(q(b)); }
  const fore = hand.replace('Hand', 'ForeArm') as Bone, arm = new Vector3(...j[hand]).sub(new Vector3(...j[fore])).normalize().multiplyScalar(FIST).applyQuaternion(rot);
  return { fist: pos.add(arm).toArray(), dir: new Vector3(0, 0, 1).applyQuaternion(rot).toArray() };
}

export interface Motions { walk: Motion; run: Motion; sprint: Motion; roll: Motion; death: Motion }
export function weaponClips(j: Joints, w: WeaponId, motions: Motions): { clips: Clip[]; paths: Record<string, WeaponPath> } {
  const base = STANCE[w], TAU = Math.PI * 2, clips: Clip[] = [], paths: Record<string, WeaponPath> = {};
  const seq = (name: string, ticks: number, keys: Key[]) => bake(j, `${w}_${name}`, ticks, false, (t) => sample(keys, t));
  for (const m of Object.values(MOVES[w])) { const c = attack(j, w, m); clips.push(c); if (!m.arrows) paths[m.clip] = weaponPath(j, w, m, c); }

  clips.push(bake(j, `${w}_idle`, w === 'gadha' ? 168 : 144, true, (t) => {
    const n = (w === 'gadha' ? 168 : 144), a = (t / n) * TAU, b = Math.sin(a), c = Math.sin(a + 0.8);
    return P(base, {
      hips: [base.hips[0] + 0.012 * Math.sin(a + 2), base.hips[1] - 0.012 * b, base.hips[2]], spine: [base.spine[0] + 1.6 * b, base.spine[1] + 1.2 * c, 0], shrug: base.shrug + 1.6 * b,
      right: [base.right[0], base.right[1] + 0.014 * c, base.right[2] + 0.008 * b], left: [base.left[0], base.left[1] + 0.018 * c, base.left[2]],
      aimR: [base.aimR[0] + 2 * c, base.aimR[1] + 2.5 * b], aimL: [base.aimL[0], base.aimL[1] + 2 * b],
    });
  }));

  // Legs and spine come from motion data; the arms are pulled towards how this weapon is carried.
  const carry = CARRY[w], held = solve(j, P(base, { hips: [0, 0, 0], hipsRot: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0], ...carry.pose })).local;
  const arms = (side: string) => ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => (side + n) as Bone);
  const carried = (name: string, m: Motion, speed: number) => {
    const ticks = Math.round(m.duration * 60);
    clips.push(bakeLocal(`${w}_${name}`, ticks, true, (t) => {
      const s = m.at(Math.min(m.duration, t / 60));
      for (const [side, k] of [['Right', carry.right], ['Left', carry.left]] as const) for (const b of arms(side)) s.local.get(b)!.slerp(held.get(b)!, k);
      return s;
    }, speed));
  };
  carried('walk', motions.walk, strideSpeed(j, motions.walk)); carried('run', motions.run, strideSpeed(j, motions.run)); carried('sprint', motions.sprint, strideSpeed(j, motions.sprint));

  // Guarded steps in four directions, chest square to the opponent.
  const shuffle = (name: string, dx: number, dz: number) => {
    const ticks = 42, speed = 2.6, stance = 0.6, reach = (speed * (ticks / 60) * stance) / 2;
    const step = (p: number, f: Step): Step => {
      p -= Math.floor(p); const u = p < stance ? p / stance : (p - stance) / (1 - stance), c = p < stance ? 1 - 2 * u : -1 + 2 * smoothstep(0, 1, u), up = p < stance ? 0 : 0.075 * Math.sin(Math.PI * u);
      return [f[0] * (dx ? 0.8 : 1) + dx * reach * c, up, f[2] * (dz ? 0.35 : 0.8) + dz * reach * c, p < stance ? 20 * smoothstep(0.65, 1, u) : 20 * (1 - u), f[4]];
    };
    clips.push(bake(j, `${w}_${name}`, ticks, true, (t) => {
      const p = t / ticks, a = p * TAU;
      return P(base, { hips: [base.hips[0], base.hips[1] - 0.02 - 0.014 * Math.cos(a * 2), 0], hipsRot: [base.hipsRot[0] + dz * 4, base.hipsRot[1] * 0.7 + 4 * Math.sin(a), -dx * 4], feet: [step(p, base.feet[0]), step(p + 0.5, base.feet[1])] });
    }, speed));
  };
  shuffle('stepF', 0, 1); shuffle('stepB', 0, -1); shuffle('stepL', 1, 0); shuffle('stepR', -1, 0);

  const guard: Record<WeaponId, Partial<Pose>> = {
    sword: { hips: [0, -0.2, -0.03], hipsRot: [8, 24, 0], spine: [10, 4, 0], right: [-0.26, 1.24, 0.46], aimR: [74, 34], left: [0.16, 1.34, 0.5], aimL: [0, 80], join: 0 },
    gadha: { hips: [0, -0.24, -0.03], hipsRot: [8, -16, 0], spine: [12, 0, 0], right: [-0.24, 1.18, 0.44], aimR: [74, 32], along: 0.4, join: 1 },
    bow: { hips: [0, -0.2, -0.03], hipsRot: [8, -20, 0], spine: [10, 0, 0], left: [0.1, 1.36, 0.5], aimL: [-62, 40], right: [-0.24, 1.26, 0.4], aimR: [0, 80] },
    spear: { hips: [0, -0.2, -0.03], hipsRot: [8, -20, 0], spine: [10, 0, 0], right: [-0.3, 1.16, 0.4], aimR: [72, 34], along: 0.54, join: 1 },
  };
  const block = P(base, guard[w]), punch = P(block, { hips: [block.hips[0], block.hips[1] - 0.06, block.hips[2] - 0.14], spine: [block.spine[0] - 10, block.spine[1], 0], right: [block.right[0], block.right[1], block.right[2] - 0.12], left: [block.left[0], block.left[1], block.left[2] - 0.12] });
  const beat = P(block, { hips: [0, -0.14, 0.08], right: [block.right[0] - 0.1, block.right[1] + 0.16, block.right[2] + 0.12], aimR: [w === 'gadha' ? 20 : 4, 62], left: [block.left[0], block.left[1] + 0.14, block.left[2] + 0.08], aimL: [-10, 78] });
  clips.push(bake(j, `${w}_block`, 72, true, (t) => P(block, { spine: [block.spine[0] + Math.sin((t / 72) * TAU), block.spine[1], 0] })),
    seq('guardHit', T.guardHit, [{ at: 0, pose: block }, { at: 3, pose: punch, ease: 'snap' }, { at: T.guardHit, pose: block }]),
    seq('parry', T.parry, [{ at: 0, pose: block }, { at: 4, pose: beat, ease: 'snap' }, { at: 9, pose: beat }, { at: T.parry, pose: base }]));

  const bow = w === 'bow', hand = (p: Partial<Pose>): Partial<Pose> => (bow ? { ...p, right: p.left, left: p.right ? ([0.3, p.right[1], p.right[2]] as V3) : undefined, aimL: p.aimR } as Partial<Pose> : p);
  const clean = (p: Partial<Pose>) => P(base, Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as Partial<Pose>);
  // Power gestures. The free hand forms the gesture and the weapon follows it.
  const gather = clean(hand({ hips: [0, -0.2, -0.05], hipsRot: [4, -30, 0], spine: [6, -24, 0], right: [-0.42, 1.2, -0.06], aimR: [-60, 60], left: [-0.02, 1.3, 0.3], aimL: [0, 90], join: 0 }));
  const release = clean(hand({ hips: [0, -0.18, 0.12], hipsRot: [8, 24, 0], spine: [8, 22, 0], right: [-0.12, 1.36, 0.62], aimR: [0, 8], left: [0.34, 1.2, 0.1], join: 0, feet: lunge(0.44) }));
  const sky = clean(hand({ hips: [0, 0, 0], hipsRot: [-6, 0, 0], spine: [-12, 0, 0], head: [-20, 0, 0], right: [-0.2, 2.04, 0.16], aimR: [0, 88], left: [0.42, 1.5, 0.2], aimL: [0, 90], join: 0, elbowR: UP_R, feet: plant(0.2) }));
  const floor = clean(hand({ hips: [0, -0.46, 0.08], hipsRot: [24, 0, 0], spine: [34, 0, 0], head: [2, 0, 0], right: [-0.08, w === 'gadha' ? 0.72 : 0.86, 0.5], aimR: [0, w === 'gadha' ? -28 : -72], left: [0.36, 0.7, 0.34], join: 0, feet: plant(0.24, 0.22) }));
  const ward = P(base, { hips: [0, -0.16, 0], hipsRot: [4, 0, 0], spine: [4, 0, 0], join: 0, right: [-0.1, 1.24, 0.42], aimR: [0, 86], left: [0.1, 1.26, 0.42], aimL: [0, 86], feet: plant(0.2) });
  const open = P(base, { hips: [0, -0.04, 0.02], hipsRot: [-4, 0, 0], spine: [-10, 0, 0], head: [-8, 0, 0], join: 0, right: [-0.62, 1.4, 0.12], aimR: [-70, 60], left: [0.62, 1.4, 0.12], aimL: [70, 60], feet: plant(0.22) });
  const spin = (turn: number): Pose => clean(hand({ hips: [0, -0.18, 0], hipsRot: [6, 0, 0], spine: [6, -10, 0], right: [-0.46, 1.2, 0.36], aimR: [-60, 2], left: [0.5, 1.25, 0.05], join: 0, turn, feet: [[0.12, turn % 360 ? 0.05 : 0, 0.08, 20, 10], [-0.12, 0.01, -0.06, 14, -10]] }));
  clips.push(
    seq('cast', T.cast, [{ at: 0, pose: base }, { at: 9, pose: gather, ease: 'out' }, { at: 14, pose: release, ease: 'snap' }, { at: 20, pose: release }, { at: T.cast, pose: base }]),
    seq('throw', T.throw, [{ at: 0, pose: base }, { at: 11, pose: P(base, { hips: [0, -0.1, -0.14], hipsRot: [-4, -58, 0], spine: [-8, -28, 0], join: 0, right: [-0.36, 1.62, -0.36], aimR: [4, 8], left: [0.14, 1.5, 0.56], elbowR: UP_R, feet: lungeL(0.24) }), ease: 'out' }, { at: 15, pose: P(base, { hips: [0, -0.24, 0.18], hipsRot: [12, 26, 0], spine: [16, 26, 0], join: 0, right: [-0.02, 1.4, 0.66], aimR: [0, -6], left: [0.42, 1.0, -0.14], feet: lungeL(0.54) }), ease: 'snap' }, { at: 22, pose: P(base, { hips: [0, -0.26, 0.18], hipsRot: [14, 32, 0], spine: [20, 30, 0], join: 0, right: [0.1, 1.05, 0.5], aimR: [20, -40], left: [0.42, 1.0, -0.2], feet: lungeL(0.54) }) }, { at: T.throw, pose: base }]),
    seq('slamCast', T.slamCast, [{ at: 0, pose: base }, { at: 12, pose: sky, ease: 'out' }, { at: 17, pose: floor, ease: 'snap' }, { at: 27, pose: floor }, { at: T.slamCast, pose: base }]),
    seq('spinCast', T.spinCast, [{ at: 0, pose: base }, { at: 7, pose: spin(-30), ease: 'out' }, { at: 32, pose: spin(720), ease: 'flow' }, { at: T.spinCast, pose: P(base, { turn: 720 }) }]),
    seq('wardCast', T.wardCast, [{ at: 0, pose: base }, { at: 8, pose: ward, ease: 'out' }, { at: 12, pose: ward }, { at: 17, pose: open, ease: 'snap' }, { at: 21, pose: open }, { at: T.wardCast, pose: base }]),
    seq('dashCast', T.dashCast, [{ at: 0, pose: base }, { at: 5, pose: P(gather, { hips: [0, -0.32, 0.04], hipsRot: [22, -20, 0] }), ease: 'out' }, { at: 12, pose: P(release, { hips: [0, -0.3, 0.2], hipsRot: [22, 20, 0], feet: lunge(0.58) }), ease: 'snap' }, { at: 17, pose: P(release, { hips: [0, -0.3, 0.2], hipsRot: [22, 26, 0], feet: lunge(0.58) }) }, { at: T.dashCast, pose: base }]),
    seq('ultimate', T.ultimate, bow
      ? [{ at: 0, pose: base }, { at: 16, pose: ward, ease: 'out' }, { at: 30, pose: P(base, NOCK) }, { at: 56, pose: P(base, DRAWN) }, { at: 70, pose: P(base, { ...DRAWN, spine: [-3, -18, 0] }) }, { at: 74, pose: P(base, LOOSED), ease: 'snap' }, { at: 92, pose: P(base, LOOSED) }, { at: T.ultimate, pose: base }]
      : [{ at: 0, pose: base }, { at: 14, pose: P(floor, { hips: [0, -0.34, 0], right: [-0.3, 1.0, 0.2], aimR: [-30, 20] }), ease: 'out' }, { at: 32, pose: sky }, { at: 62, pose: P(sky, { hips: [0, 0.02, 0], spine: [-16, 0, 0] }) }, { at: 70, pose: floor, ease: 'snap' }, { at: 90, pose: floor }, { at: T.ultimate, pose: base }]),
    seq('victory', T.victory, [{ at: 0, pose: base }, { at: 40, pose: ward }, { at: 60, pose: ward }, { at: 78, pose: sky, ease: 'out' }, { at: T.victory, pose: P(sky, { spine: [-14, 0, 0] }) }]),
    seq('taunt', T.taunt, [{ at: 0, pose: base }, { at: 22, pose: gather }, { at: 40, pose: open, ease: 'out' }, { at: 70, pose: P(open, { head: [-14, 0, 0] }) }, { at: T.taunt, pose: base }]));
  return { clips, paths };
}

/** Ground speed a cycle was made for: how fast the planted foot travels backwards. */
export function strideSpeed(j: Joints, m: Motion) {
  const at = (t: number) => {
    const s = m.at(t), rot = s.local.get('Hips')!.clone(), pos = s.hips.clone();
    for (const [b, p] of [['LeftUpLeg', 'Hips'], ['LeftLeg', 'LeftUpLeg'], ['LeftFoot', 'LeftLeg'], ['LeftToeBase', 'LeftFoot']] as const) { pos.add(new Vector3(...j[b]).sub(new Vector3(...j[p])).applyQuaternion(rot)); rot.multiply(s.local.get(b)!); }
    return pos;
  };
  const n = 60, dt = m.duration / n, samples = Array.from({ length: n }, (_, i) => at(i * dt)), low = Math.min(...samples.map((s) => s.y));
  const v = samples.slice(1).map((s, i) => ({ y: s.y, v: -(s.z - samples[i].z) / dt })).filter((s) => s.y < low + 0.025 && s.v > 0).map((s) => s.v).sort((a, b) => a - b);
  return Math.round((v[Math.floor(v.length / 2)] ?? 1) * 100) / 100;
}

/** Clips every weapon shares: falling, being hit, rolling and dying. */
export function sharedClips(j: Joints, motions: Motions): Clip[] {
  const S = j.LeftArm[1], H = j.Hips[1];
  const stand: Pose = { hips: [0, -0.12, 0], hipsRot: [4, -10, 0], spine: [8, 0, 0], head: [2, 0, 0], shrug: 3, right: [-0.36, 1.06, 0.3], left: [0.36, 1.08, 0.28], aimR: [16, 24], aimL: [-16, 60], join: 0, along: 0, elbowR: E_R, elbowL: E_L, feet: [[0.16, 0, 0.2, 0, 8], [-0.16, 0.02, -0.2, 12, -34]], turn: 0 };
  const seq = (name: string, ticks: number, keys: Key[]) => bake(j, name, ticks, false, (t) => sample(keys, t));
  const fly = (tuck: number, spread: number): Pose => P(stand, { hips: [0, 0, 0], hipsRot: [8, -8, 0], spine: [8 + tuck * 8, 0, 0], right: [-0.44 - spread * 0.14, 1.12 + spread * 0.3, 0.2], left: [0.44 + spread * 0.14, 1.12 + spread * 0.34, 0.16], aimR: [-20, 30], feet: [[0.12, 0.12 + 0.34 * tuck, 0.18, 26, 6], [-0.12, 0.05 + 0.12 * tuck, -0.2, 50, -8]] });
  const crouch = P(stand, { hips: [0, -0.38, 0.02], hipsRot: [18, -6, 0], spine: [26, 0, 0], head: [4, 0, 0], right: [-0.42, 0.8, 0.3], left: [0.4, 0.78, 0.3] });
  const dash = (x: number, z: number): Pose => P(stand, { hips: [x * 0.1, -0.36, z * 0.1], hipsRot: [10 + z * 20, -10, -x * 24], spine: [14 + z * 8, 0, -x * 10], feet: [[0.17 + Math.max(x, 0) * 0.32, 0.02, 0.2 + z * 0.24, 10, 8], [-0.17 + Math.min(x, 0) * 0.32, 0.03, -0.2 + z * 0.24, 26, -30]] });
  const dodge = (d: string, x: number, z: number) => seq(`dodge${d}`, T.dodge, [{ at: 0, pose: stand }, { at: 5, pose: dash(x, z), ease: 'snap' }, { at: 15, pose: dash(x * 0.8, z * 0.8) }, { at: T.dodge, pose: stand }]);
  const jolt = (s: number): Pose => P(stand, { hips: [s * 0.04, -0.16, -0.1], hipsRot: [-6, -10 + s * 18, 0], spine: [-14, s * 18, s * 8], head: [-18, s * 24, s * 8], right: [-0.46, 1.12, 0.24], left: [0.44, 1.14, 0.2] });
  const fold = P(stand, { hips: [0, -0.24, -0.22], hipsRot: [26, -6, 0], spine: [38, 0, 0], head: [28, 0, 0], right: [-0.2, 0.92, 0.26], left: [0.16, 0.96, 0.22], feet: [[0.17, 0.01, 0.2, 4, 8], [-0.17, 0.04, -0.34, 30, -30]] });
  const flung = P(stand, { hips: [0, 0.04, -0.06], hipsRot: [-56, 0, 0], spine: [18, 0, 0], head: [-18, 0, 0], right: [-0.52, S - 0.1, 0.36], left: [0.54, S - 0.02, 0.4], feet: [[0.15, 0.62, 0.52, -10, 4], [-0.14, 0.4, 0.6, -4, -4]] });
  const lie = P(stand, { hips: [0, -H + 0.16, -0.1], hipsRot: [-86, 0, 0], spine: [-2, 0, 0], head: [-74, 10, 0], shrug: 0, right: [-0.6, 0.14, -0.4], left: [0.62, 0.14, -0.62], aimR: [-60, 0], aimL: [60, 0], elbowR: [-0.6, -0.2, 0.8], elbowL: [0.6, -0.2, 0.8], feet: [[0.2, 0.04, 0.76, -50, 20], [-0.18, 0.06, 0.52, 0, -12]] });
  const kneel = P(stand, { hips: [0, -0.46, 0], hipsRot: [14, 0, 0], spine: [34, 0, 0], head: [30, 0, 0], right: [-0.3, 0.62, 0.38], left: [0.3, 0.66, 0.36], aimR: [10, -30], feet: [[0.17, 0, 0.26, 0, 10], [-0.15, 0.07, -0.34, 62, -6]] });
  const motionClip = (name: string, ticks: number, m: Motion, from = 0, to = 1) => bakeLocal(name, ticks, false, (t) => {
    const s = m.at((from + (to - from) * (t / ticks)) * m.duration);
    // Root motion is the simulation's job, so clips stay in place.
    s.hips.x = 0; s.hips.z = 0; return s;
  });
  return [
    seq('jump', 20, [{ at: 0, pose: crouch }, { at: 6, pose: P(fly(0, 0.3), { hips: [0, 0.02, 0] }), ease: 'snap' }, { at: 20, pose: fly(1, 0.6) }]),
    bake(j, 'fall', 48, true, (t) => fly(0.35 + 0.06 * Math.sin((t / 48) * Math.PI * 2), 1 + 0.1 * Math.cos((t / 48) * Math.PI * 2))),
    seq('land', T.land, [{ at: 0, pose: fly(0.2, 0.6) }, { at: 4, pose: crouch, ease: 'snap' }, { at: T.land, pose: stand }]),
    dodge('F', 0, 1), dodge('B', 0, -1), dodge('L', 1, 0), dodge('R', -1, 0),
    motionClip('roll', T.roll, motions.roll, 0.05, 0.82), motionClip('death', T.death, motions.death),
    seq('hitA', T.hitLight, [{ at: 0, pose: stand }, { at: 3, pose: jolt(1), ease: 'snap' }, { at: T.hitLight, pose: stand }]),
    seq('hitB', T.hitLight, [{ at: 0, pose: stand }, { at: 3, pose: jolt(-1), ease: 'snap' }, { at: T.hitLight, pose: stand }]),
    seq('hitHeavy', T.hitHeavy, [{ at: 0, pose: stand }, { at: 4, pose: fold, ease: 'snap' }, { at: 14, pose: fold }, { at: T.hitHeavy, pose: stand }]),
    seq('stagger', T.stagger, [{ at: 0, pose: jolt(1) }, { at: 12, pose: kneel }, ...[24, 36, 48].map((at, i) => ({ at, pose: P(kneel, { spine: [34 + (i % 2 ? 4 : -4), 0, i % 2 ? 4 : -4], head: [30, i % 2 ? 8 : -8, 0] as V3 }) }) as Key), { at: 58, pose: kneel }, { at: T.stagger, pose: stand }]),
    seq('launched', 28, [{ at: 0, pose: jolt(0) }, { at: 8, pose: flung, ease: 'snap' }, { at: 28, pose: P(flung, { hipsRot: [-74, 0, 0] }) }]),
    seq('down', T.down, [{ at: 0, pose: P(flung, { hips: [0, -H + 0.32, -0.1], hipsRot: [-76, 0, 0] }) }, { at: 6, pose: lie, ease: 'snap' }, { at: T.down, pose: lie }]),
    seq('rise', T.rise, [{ at: 0, pose: lie }, { at: 16, pose: kneel }, { at: T.rise, pose: stand }]),
  ];
}
