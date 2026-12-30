import type { V3 } from '../sdf';
import type { Passage } from './captured';
import type { Pose, Step } from './pose';

/** Blows of Shaolin Long Fist and Muay Boran, first made for ASTRA. */
export type NewArt = 'fists' | 'muay';
/** Wind-up, middle and end of each blow. The middle keeps wide arcs in front of the body instead of through it. */
export interface Blow { wind: Partial<Pose>; mid?: Partial<Pose>; end: Partial<Pose>; hold?: Partial<Pose>; turn?: number; slow?: boolean }

export const E_R: V3 = [-0.7, -0.8, -0.35], E_L: V3 = [0.7, -0.8, -0.35], UP_R: V3 = [-1, 0.1, 0.2], UP_L: V3 = [1, 0.1, 0.2];
export const lunge = (z: number, w = 0.15): [Step, Step] => [[w, 0.02, -0.42, 26, 40], [-w, 0, z, 0, -6]];
export const lungeL = (z: number, w = 0.17): [Step, Step] => [[w, 0, z, 0, 4], [-w, 0.03, -0.42, 28, -38]];
export const plant = (w: number, z = 0.12): [Step, Step] => [[w, 0, z, 0, 16], [-w, 0, -z, 6, -24]];
export const air = (a = 0.3, b = 0.1): [Step, Step] => [[0.12, a, 0.16, 34, 6], [-0.12, b, -0.18, 52, -10]];

/** Blows taken from the performances of a real martial artist instead of being posed. */
export const CAPTURED: Partial<Record<string, Partial<Record<string, Passage>>>> = {
  fists: {
    l3: { take: '213', from: 126, hit: 137, to: 146, limb: 'RH' },
    l4: { take: '78', from: 222, hit: 238, to: 252, limb: 'RF', leap: 0.32 },
    h1: { take: '213', from: 150, hit: 162, to: 172, limb: 'RH' },
    dash: { take: '78', from: 390, hit: 403, to: 416, limb: 'LF', leap: 0.55 },
    exec: { take: '213', from: 232, hit: 247, to: 262, limb: 'RH' },
  },
};

export const STRIKES: Record<NewArt, Partial<Record<string, Blow>>> = {
  fists: {
    l1: {
      wind: { hipsRot: [4, -40, 0], spine: [4, -14, 0], left: [0.1, 1.24, 0.24], right: [-0.18, 1.12, 0.12], feet: lungeL(0.3) },
      end: { hips: [0, -0.2, 0.1], hipsRot: [6, -22, 0], spine: [6, -22, 0], left: [0, 1.42, 0.72], aimL: [-84, 10], right: [-0.22, 1.08, 0.04], feet: lungeL(0.44) },
    },
    l2: {
      wind: { hipsRot: [4, -44, 0], spine: [4, -20, 0], right: [-0.24, 1.12, 0], left: [0.06, 1.38, 0.5], feet: lungeL(0.36) },
      end: { hips: [0, -0.24, 0.14], hipsRot: [8, 14, 0], spine: [8, 26, 0], right: [0, 1.42, 0.74], aimR: [84, 10], left: [0.24, 1.12, 0.1], feet: lungeL(0.48) },
    },
    // Front kick that keeps rising past the chin.
    h2: {
      wind: { hips: [0, -0.26, 0], hipsRot: [8, -30, 0], spine: [12, 0, 0], right: [-0.26, 1.2, 0.3], left: [0.26, 1.2, 0.3], feet: [[0.12, 0, 0.2, 0, 10], [-0.16, 0.05, -0.28, 40, -20]] },
      mid: { hips: [0, -0.06, 0.08], hipsRot: [-6, 6, 0], spine: [0, 0, 0], right: [-0.44, 1.2, -0.02], left: [0.4, 1.3, 0.24], feet: [[0.08, 0, 0.06, 0, 26], [-0.08, 0.7, 0.62, -6, 0]] },
      end: { hips: [0, 0, 0.06], hipsRot: [-20, 10, 0], spine: [-6, 0, 0], head: [6, 0, 0], right: [-0.52, 1.26, -0.12], left: [0.46, 1.38, 0.2], feet: [[0.08, 0, 0.04, 6, 30], [-0.04, 1.42, 0.66, -40, 0]] },
    },
    air: {
      wind: { hips: [0, 0.04, 0], hipsRot: [-4, -20, 0], spine: [6, 0, 0], right: [-0.4, 1.4, 0.1], left: [0.36, 1.44, 0.22], feet: [[0.12, 0.4, 0.1, 50, 6], [-0.1, 0.62, 0.2, 10, 0]] },
      end: { hips: [0, 0.02, 0.04], hipsRot: [-10, 6, 0], spine: [16, 0, 0], right: [-0.48, 1.3, -0.16], left: [0.42, 1.44, 0.18], feet: [[0.12, 0.46, -0.02, 60, 6], [-0.05, 0.42, 0.78, -14, 0]] },
    },
    // Slips the blow, then answers with an open palm.
    riposte: {
      wind: { hips: [0, -0.24, -0.06], hipsRot: [4, 12, 0], spine: [6, 24, 0], left: [0.14, 1.26, 0.14], right: [0, 1.38, 0.4], feet: lungeL(0.28) },
      end: { hips: [0, -0.3, 0.18], hipsRot: [10, -30, 0], spine: [8, -30, 0], left: [0.02, 1.34, 0.78], aimL: [-84, 40], right: [-0.36, 1.2, -0.1], feet: lungeL(0.6) },
    },
  },
  muay: {
    l1: {
      wind: { hipsRot: [3, -30, 0], spine: [4, -10, 0], left: [0.17, 1.46, 0.28], feet: lungeL(0.24) },
      end: { hips: [0, -0.1, 0.1], hipsRot: [5, -40, 0], spine: [6, -20, 0], left: [0.02, 1.52, 0.74], aimL: [-84, 10], feet: lungeL(0.36) },
    },
    // A flat elbow that cuts across the brow.
    l2: {
      wind: { hipsRot: [4, -44, 0], spine: [4, -26, 0], right: [-0.24, 1.46, 0.14], elbowR: [-1, 0.2, -0.2], feet: lungeL(0.32) },
      mid: { hips: [0, -0.12, 0.16], hipsRot: [8, 0, 0], spine: [8, 6, 0], right: [0.02, 1.48, 0.24], elbowR: [-0.5, 0.25, 1], left: [0.17, 1.5, 0.26], feet: lungeL(0.46) },
      end: { hips: [0, -0.14, 0.2], hipsRot: [8, 26, 0], spine: [8, 40, 0], right: [0.18, 1.5, 0.12], elbowR: [-0.1, 0.1, 1], left: [0.2, 1.48, 0.12], feet: lungeL(0.48) },
    },
    l3: {
      wind: { hips: [0, -0.12, 0], hipsRot: [4, -20, 0], spine: [4, -20, 0], right: [-0.16, 1.5, 0.24], feet: [[0.12, 0, 0.18, 0, 30], [-0.24, 0.1, -0.3, 46, -30]] },
      mid: { hips: [0, -0.12, 0.08], hipsRot: [2, 34, 6], spine: [6, 10, 0], right: [-0.44, 1.16, -0.06], left: [0.14, 1.52, 0.34], feet: [[0.1, 0, 0.1, 4, 60], [-0.34, 0.32, 0.56, 20, 40]] },
      end: { hips: [0, -0.12, 0.08], hipsRot: [2, 66, 8], spine: [6, 14, 0], right: [-0.5, 1.12, -0.12], left: [0.14, 1.52, 0.34], feet: [[0.1, 0, 0.06, 6, 80], [0.18, 0.3, 0.7, 20, 80]] },
    },
    // Flying knee.
    l4: {
      wind: { hips: [0, -0.24, -0.02], hipsRot: [10, -20, 0], spine: [14, 0, 0], right: [-0.1, 1.6, 0.5], left: [0.12, 1.6, 0.52], feet: lungeL(0.3) },
      mid: { hips: [0, 0.14, 0.1], hipsRot: [-14, 6, 0], spine: [10, 0, 0], right: [-0.16, 1.44, 0.36], left: [0.18, 1.44, 0.36], feet: [[0.1, 0.12, -0.1, 50, 6], [-0.06, 0.86, 0.24, 50, 0]] },
      end: { hips: [0, 0.2, 0.18], hipsRot: [-24, 12, 0], spine: [6, 0, 0], right: [-0.22, 1.36, 0.26], left: [0.22, 1.36, 0.28], feet: [[0.1, 0.2, -0.2, 60, 6], [-0.03, 0.98, 0.36, 54, 0]] },
    },
    h1: {
      wind: { hips: [0, -0.12, -0.02], hipsRot: [2, -36, 0], spine: [2, -24, 0], right: [-0.16, 1.5, 0.22], feet: [[0.12, 0, 0.2, 0, 40], [-0.28, 0.12, -0.36, 50, -40]] },
      mid: { hips: [0, -0.02, 0.06], hipsRot: [-4, 40, 14], spine: [2, 4, -6], right: [-0.5, 1.14, -0.1], left: [0.12, 1.54, 0.34], feet: [[0.08, 0.02, 0.06, 16, 80], [-0.36, 1.06, 0.62, 10, 60]] },
      end: { hips: [0, 0, 0.06], hipsRot: [-6, 78, 18], spine: [2, 8, -8], right: [-0.54, 1.1, -0.2], left: [0.12, 1.54, 0.34], feet: [[0.08, 0.02, 0.02, 18, 110], [0.24, 1.16, 0.74, 10, 100]] },
    },
    h2: {
      wind: { hips: [0, -0.34, 0.02], hipsRot: [10, -36, 0], spine: [18, -10, 0], right: [-0.2, 1.1, 0.14], feet: lungeL(0.32) },
      mid: { hips: [0, -0.1, 0.14], hipsRot: [2, -4, 0], spine: [2, 6, 0], right: [-0.05, 1.5, 0.18], elbowR: [-0.25, 0.5, 1], feet: lungeL(0.42) },
      end: { hips: [0, 0.02, 0.16], hipsRot: [-6, 14, 0], spine: [-8, 16, 0], head: [-6, 0, 0], right: [-0.02, 1.68, 0], elbowR: [0, 1, 0.8], feet: lungeL(0.32) },
    },
    air: {
      wind: { hips: [0, 0.06, 0], hipsRot: [-10, 0, 0], spine: [-6, 0, 0], right: [-0.16, 1.8, 0.1], left: [0.16, 1.8, 0.12], elbowR: UP_R, elbowL: UP_L, feet: [[0.12, 0.34, -0.1, 50, 6], [-0.1, 0.6, 0.16, 40, 0]] },
      end: { hips: [0, 0, 0.08], hipsRot: [-14, 8, 0], spine: [20, 0, 0], right: [-0.12, 1.34, 0.42], left: [0.14, 1.34, 0.42], feet: [[0.12, 0.3, -0.24, 60, 6], [-0.05, 0.66, 0.34, 50, 0]] },
    },
    // Push kick with the lead leg.
    dash: {
      wind: { hips: [0, -0.1, 0], hipsRot: [0, -14, 0], spine: [4, 0, 0], feet: [[0.08, 0.72, 0.3, 10, 0], [-0.12, 0, -0.1, 0, -30]] },
      end: { hips: [0, -0.02, 0.12], hipsRot: [-22, -8, 0], spine: [8, 0, 0], right: [-0.34, 1.3, 0.12], left: [0.34, 1.3, 0.16], feet: [[0.03, 0.94, 0.92, -34, 0], [-0.1, 0.02, -0.14, 16, -40]] },
    },
    exec: {
      slow: true,
      wind: { hips: [0, -0.2, -0.04], hipsRot: [8, -16, 0], spine: [12, 0, 0], right: [-0.1, 1.62, 0.52], left: [0.12, 1.62, 0.52], feet: lungeL(0.24) },
      mid: { hips: [0, 0.06, 0.06], hipsRot: [-12, 4, 0], spine: [20, 0, 0], right: [-0.12, 1.24, 0.4], left: [0.14, 1.24, 0.4], feet: [[0.1, 0.06, -0.06, 34, 6], [-0.05, 0.86, 0.24, 46, 0]] },
      end: { hips: [0, 0.1, 0.12], hipsRot: [-20, 8, 0], spine: [22, 0, 0], right: [-0.14, 1.16, 0.34], left: [0.16, 1.16, 0.34], feet: [[0.1, 0.12, -0.12, 44, 6], [-0.03, 0.98, 0.34, 50, 0]] },
    },
    riposte: {
      turn: -360,
      wind: { hips: [0, -0.14, 0], hipsRot: [4, -20, 0], spine: [4, -20, 0], turn: -60, feet: plant(0.16) },
      mid: { hips: [0, -0.1, 0.1], hipsRot: [4, 0, 0], spine: [4, -10, 0], right: [-0.18, 1.52, 0.02], elbowR: [-1, 0.2, 0.2], turn: -300, feet: [[0.1, 0.04, 0.12, 20, 10], [-0.1, 0.03, 0, 20, -10]] },
      end: { hips: [0, -0.12, 0.18], hipsRot: [6, 10, 0], spine: [6, 10, 0], right: [0.02, 1.52, 0.16], elbowR: [-0.8, 0.2, 1], turn: -360, feet: lungeL(0.4) },
    },
  },
};
