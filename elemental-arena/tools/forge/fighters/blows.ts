import type { WarriorId } from '../../../packages/game-config/src/types';
import type { V3 } from '../sdf';
import { CAPTURED, lunge, lungeL, plant, STRIKES, UP_L, UP_R, type Blow } from './arts';
import type { Passage } from './captured';
import type { Pose } from './pose';

const { fists, muay } = STRIKES;
const known = (b: Blow | undefined): Blow => { if (!b) throw new Error('Missing source blow'); return b; };

/** Blows taken from the performances of a real martial artist (KungFuAthleteBot). */
export const PERFORMED: Record<string, Passage> = {
  capBowPunch: CAPTURED.fists!.l3!, capWhirlKick: CAPTURED.fists!.l4!, capMountainPush: CAPTURED.fists!.h1!, capFlyingKick: CAPTURED.fists!.dash!,
};
/** Posed blows. Hands are fist positions and feet are ball positions in the fighter's own space, in metres. */
export const BLOWS: Record<string, Blow> = {
  palmLead: known(fists.l1), crossRear: known(fists.l2), airKick: known(fists.air), palmStep: known(fists.riposte),
  elbow: known(muay.l2), roundLow: known(muay.l3), knee: known(muay.l4), roundHigh: known(muay.h1), risingElbow: known(muay.h2), airKnee: known(muay.air), frontSnap: known(muay.dash), spinElbow: known(muay.riposte),
  // Drops, then drives up through the legs.
  uppercut: {
    wind: { hips: [0, -0.4, 0], hipsRot: [16, -34, 0], spine: [20, -20, 0], right: [-0.24, 0.86, 0.1], left: [0.12, 1.24, 0.36], feet: lungeL(0.3) },
    mid: { hips: [0, -0.16, 0.12], hipsRot: [2, 4, 0], spine: [0, 6, 0], right: [-0.08, 1.24, 0.5], left: [0.2, 1.2, 0.2], feet: lungeL(0.4) },
    end: { hips: [0, 0.03, 0.12], hipsRot: [-10, 24, 0], spine: [-14, 20, 0], head: [-12, 0, 0], right: [-0.02, 1.92, 0.34], elbowR: [-0.6, -0.4, 0.9], left: [0.28, 1.1, 0.06], feet: lungeL(0.3) },
  },
  // One leg folds, the other scythes round at ankle height.
  sweep: {
    turn: 360,
    wind: { hips: [0, -0.5, -0.02], hipsRot: [18, -50, 0], spine: [26, -30, 0], right: [-0.3, 0.7, 0.24], left: [0.24, 0.74, 0.34], feet: [[0.1, 0, 0.12, 12, 20], [-0.3, 0.02, -0.24, 10, -40]] },
    mid: { hips: [0, -0.58, 0], hipsRot: [16, 0, 10], spine: [24, 0, 0], right: [-0.44, 0.52, 0.06], left: [0.34, 0.6, 0.24], turn: 170, feet: [[0.05, 0.02, -0.06, 30, 10], [-0.66, 0.05, 0.36, -4, 20]] },
    end: { hips: [0, -0.56, 0.02], hipsRot: [14, 20, 8], spine: [20, 10, 0], right: [-0.46, 0.6, -0.04], left: [0.34, 0.76, 0.2], turn: 348, feet: [[0.05, 0.02, -0.06, 30, 30], [0.08, 0.05, 0.92, -4, 50]] },
    hold: { hips: [0, -0.4, 0], hipsRot: [12, -20, 0], spine: [16, 0, 0], right: [-0.32, 0.92, 0.2], left: [0.26, 1, 0.34], turn: 360, feet: lungeL(0.34) },
  },
  // Full turn on the lead leg, heel arriving last.
  hookSpin: {
    turn: 360,
    wind: { hips: [0, -0.2, 0], hipsRot: [6, 40, 0], spine: [8, 40, 0], right: [-0.1, 1.3, 0.3], left: [0.34, 1.24, 0.06], turn: 20, feet: plant(0.16, 0.16) },
    mid: { hips: [0, -0.04, 0.02], hipsRot: [-4, 0, 16], spine: [10, 0, -10], right: [-0.46, 1.24, 0], left: [0.4, 1.36, 0.16], turn: 220, feet: [[0.06, 0.02, 0, 22, 20], [-0.66, 0.96, 0.24, 10, 0]] },
    end: { hips: [0, -0.02, 0.05], hipsRot: [-6, 20, 18], spine: [8, 10, -12], right: [-0.5, 1.2, -0.12], left: [0.36, 1.4, 0.2], turn: 340, feet: [[0.06, 0.02, 0, 22, 40], [0.1, 1.36, 0.84, 0, 40]] },
    hold: { hips: [0, -0.16, 0.05], hipsRot: [4, 10, 0], spine: [8, 6, 0], right: [-0.36, 1.2, 0.1], left: [0.26, 1.3, 0.34], turn: 360, feet: lungeL(0.34) },
  },
  // Both hands overhead, then straight through the floor.
  airHammer: {
    wind: { hips: [0, 0.06, 0], hipsRot: [-14, -10, 0], spine: [-22, -10, 0], head: [6, 0, 0], right: [-0.12, 2, -0.02], left: [0.1, 1.94, 0.06], elbowR: UP_R, elbowL: UP_L, feet: [[0.14, 0.52, -0.02, 60, 8], [-0.14, 0.5, -0.12, 66, -10]] },
    mid: { hips: [0, 0, 0.06], hipsRot: [14, 0, 0], spine: [22, 0, 0], right: [-0.08, 1.4, 0.6], left: [0.12, 1.2, 0.4], feet: [[0.16, 0.36, 0.12, 40, 8], [-0.16, 0.22, -0.2, 50, -10]] },
    end: { hips: [0, -0.3, 0.1], hipsRot: [26, 6, 0], spine: [36, 8, 0], head: [2, 0, 0], right: [-0.06, 0.4, 0.56], left: [0.3, 0.92, 0.2], feet: [[0.2, 0.02, 0.26, 4, 10], [-0.2, 0.04, -0.24, 34, -20]] },
  },
  airStomp: {
    wind: { hips: [0, 0.1, 0], hipsRot: [-4, 0, 0], spine: [16, 0, 0], right: [-0.52, 1.66, 0.04], left: [0.52, 1.66, 0.04], feet: [[0.1, 0.64, 0.12, 40, 6], [-0.08, 0.86, 0.22, 20, 0]] },
    mid: { hips: [0, 0.06, 0], hipsRot: [-8, 0, 0], spine: [12, 0, 0], right: [-0.62, 1.5, -0.12], left: [0.62, 1.5, -0.12], feet: [[0.12, 0.52, -0.04, 60, 6], [-0.04, 0.1, 0.3, -6, 0]] },
    end: { hips: [0, -0.24, 0.04], hipsRot: [14, 0, 0], spine: [22, 0, 0], right: [-0.6, 1.1, -0.16], left: [0.6, 1.1, -0.16], feet: [[0.14, 0.06, -0.2, 40, 6], [-0.05, 0, 0.26, 0, 0]] },
  },
  // Soft hand: the arm travels in a half circle and the body follows it.
  flowPalmL: {
    wind: { hips: [0, -0.14, -0.02], hipsRot: [2, -30, 0], spine: [2, -26, 4], left: [-0.1, 1.2, 0.3], right: [-0.34, 1.02, 0.12], feet: lungeL(0.28) },
    mid: { hips: [0, -0.18, 0.08], hipsRot: [4, -14, 0], spine: [4, -6, 0], left: [0.02, 1.5, 0.52], right: [-0.3, 1.08, 0.1], feet: lungeL(0.38) },
    end: { hips: [0, -0.2, 0.12], hipsRot: [4, 0, -2], spine: [6, 4, 0], left: [0.12, 1.36, 0.76], aimL: [-84, 60], right: [-0.4, 1.06, -0.04], feet: lungeL(0.46) },
  },
  flowPalmR: {
    wind: { hips: [0, -0.16, 0], hipsRot: [2, -40, 0], spine: [2, -10, -4], right: [-0.44, 1.02, 0.02], left: [0.18, 1.42, 0.42], feet: lungeL(0.36) },
    mid: { hips: [0, -0.2, 0.1], hipsRot: [4, -4, 0], spine: [6, 12, 0], right: [-0.32, 1.44, 0.5], left: [0.22, 1.24, 0.26], feet: lungeL(0.44) },
    end: { hips: [0, -0.24, 0.14], hipsRot: [6, 20, 2], spine: [8, 26, 0], right: [0.02, 1.36, 0.76], aimR: [84, 60], left: [0.36, 1.06, 0.02], feet: lungeL(0.5) },
  },
  backfistTurn: {
    turn: 360,
    wind: { hips: [0, -0.2, 0], hipsRot: [4, 30, 0], spine: [6, 30, 0], right: [0.16, 1.26, 0.26], left: [0.3, 1.2, 0.1], turn: 30, feet: plant(0.16) },
    mid: { hips: [0, -0.16, 0.06], hipsRot: [4, 0, 0], spine: [6, -10, 0], right: [-0.4, 1.42, 0.4], left: [0.36, 1.16, -0.06], turn: 250, feet: [[0.12, 0.06, 0.06, 24, 0], [-0.1, 0.02, 0, 20, 0]] },
    end: { hips: [0, -0.22, 0.12], hipsRot: [6, -20, 0], spine: [6, -26, 0], right: [-0.16, 1.44, 0.74], left: [0.3, 1.14, 0], turn: 370, feet: lunge(0.42) },
    hold: { hips: [0, -0.22, 0.1], hipsRot: [6, -34, 0], spine: [6, -34, 0], right: [-0.46, 1.36, 0.42], left: [0.2, 1.2, 0.2], turn: 360, feet: lunge(0.42) },
  },
  // Weight sinks back, then everything arrives at once.
  doublePalm: {
    wind: { hips: [0, -0.26, -0.14], hipsRot: [-2, -10, 0], spine: [6, -4, 0], right: [-0.2, 1.04, 0.1], left: [0.2, 1.08, 0.14], elbowR: [-0.8, -0.6, -0.6], elbowL: [0.8, -0.6, -0.6], feet: lungeL(0.24) },
    mid: { hips: [0, -0.26, 0.06], hipsRot: [6, -4, 0], spine: [8, 0, 0], right: [-0.16, 1.24, 0.46], left: [0.16, 1.28, 0.48], feet: lungeL(0.44) },
    end: { hips: [0, -0.28, 0.2], hipsRot: [12, 0, 0], spine: [10, 0, 0], right: [-0.1, 1.38, 0.8], aimR: [84, 70], left: [0.12, 1.32, 0.78], aimL: [-84, 70], feet: lungeL(0.6) },
  },
  // Straight leg, inside to outside, past the chin.
  crescentUp: {
    wind: { hips: [0, -0.24, 0], hipsRot: [10, -26, 0], spine: [14, -6, 0], right: [-0.3, 1.16, 0.26], left: [0.3, 1.2, 0.3], feet: [[0.12, 0, 0.18, 0, 14], [-0.16, 0.05, -0.28, 40, -20]] },
    mid: { hips: [0, -0.04, 0.06], hipsRot: [-6, 10, 0], spine: [6, 0, 0], right: [-0.5, 1.26, 0], left: [0.44, 1.34, 0.16], feet: [[0.08, 0, 0.04, 6, 30], [0.12, 0.76, 0.66, -10, 10]] },
    end: { hips: [0, 0.02, 0.04], hipsRot: [-16, 0, 8], spine: [2, 0, -4], head: [4, 0, 0], right: [-0.56, 1.3, -0.12], left: [0.5, 1.42, 0.1], feet: [[0.08, 0.01, 0.02, 12, 40], [-0.16, 1.5, 0.66, -40, -10]] },
  },
  spearStep: {
    wind: { hips: [0, -0.28, -0.04], hipsRot: [10, -56, 0], spine: [6, -24, 0], right: [-0.34, 1.16, -0.18], left: [0.06, 1.36, 0.46], feet: lungeL(0.28) },
    mid: { hips: [0, -0.32, 0.14], hipsRot: [14, -10, 0], spine: [8, 10, 0], right: [-0.14, 1.3, 0.5], left: [0.2, 1.2, 0.2], feet: lungeL(0.52) },
    end: { hips: [0, -0.36, 0.24], hipsRot: [16, 22, 0], spine: [10, 34, 0], right: [0.02, 1.36, 0.86], aimR: [84, 0], left: [0.44, 1.04, -0.24], feet: lungeL(0.66) },
  },
  // Takes the wrist, turns, and lets the blow go past.
  flowThrow: {
    wind: { hips: [0, -0.18, -0.08], hipsRot: [2, 26, 0], spine: [2, 30, 0], right: [0.14, 1.42, 0.36], left: [0.34, 1.3, 0.3], feet: lungeL(0.24) },
    mid: { hips: [0, -0.26, 0.06], hipsRot: [6, -6, 0], spine: [8, -4, 0], right: [-0.14, 1.3, 0.62], left: [0.2, 1.14, 0.44], feet: lungeL(0.42) },
    end: { hips: [0, -0.34, 0.14], hipsRot: [12, -40, 0], spine: [14, -34, 0], right: [-0.5, 1.02, 0.52], left: [-0.1, 0.94, 0.52], feet: lungeL(0.56) },
  },
  heavyCross: {
    wind: { hips: [0, -0.22, -0.06], hipsRot: [6, -52, 0], spine: [4, -28, 0], right: [-0.42, 1.24, -0.18], left: [0.12, 1.36, 0.44], elbowR: [-1, 0, -0.4], feet: lungeL(0.26) },
    mid: { hips: [0, -0.26, 0.08], hipsRot: [10, -10, 0], spine: [10, 6, 0], right: [-0.26, 1.38, 0.44], elbowR: [-1, 0.1, 0], left: [0.24, 1.24, 0.24], feet: lungeL(0.42) },
    end: { hips: [0, -0.28, 0.16], hipsRot: [12, 26, 0], spine: [12, 36, 0], right: [0.08, 1.4, 0.68], left: [0.36, 1.12, 0], feet: lungeL(0.5) },
  },
  hammerDown: {
    wind: { hips: [0, 0, -0.08], hipsRot: [-10, -16, 0], spine: [-18, -14, 0], head: [2, 0, 0], right: [-0.14, 2, -0.04], left: [0.06, 1.94, 0.02], elbowR: UP_R, elbowL: UP_L, feet: plant(0.24, 0.16) },
    mid: { hips: [0, -0.2, 0.08], hipsRot: [12, 0, 0], spine: [16, 0, 0], right: [-0.06, 1.44, 0.64], left: [0.1, 1.36, 0.58], feet: lungeL(0.4) },
    end: { hips: [0, -0.46, 0.16], hipsRot: [26, 4, 0], spine: [34, 6, 0], head: [-4, 0, 0], right: [-0.03, 0.5, 0.66], left: [0.12, 0.56, 0.58], feet: lungeL(0.5) },
  },
  heavyStraight: {
    slow: true,
    wind: { hips: [0, -0.3, -0.14], hipsRot: [0, -66, 0], spine: [-2, -34, 0], right: [-0.46, 1.14, -0.32], left: [0.02, 1.34, 0.5], elbowR: [-1, -0.2, -0.6], feet: lungeL(0.24) },
    mid: { hips: [0, -0.32, 0.1], hipsRot: [12, -8, 0], spine: [10, 8, 0], right: [-0.2, 1.26, 0.5], left: [0.26, 1.18, 0.2], feet: lungeL(0.5) },
    end: { hips: [0, -0.36, 0.24], hipsRot: [18, 30, 0], spine: [14, 38, 0], right: [0.04, 1.32, 0.82], left: [0.46, 1.04, -0.18], feet: lungeL(0.62) },
  },
  stomp: {
    wind: { hips: [0, -0.02, -0.04], hipsRot: [-6, -8, 0], spine: [6, 0, 0], right: [-0.5, 1.4, 0.16], left: [0.5, 1.44, 0.2], feet: [[0.16, 0, 0.02, 0, 16], [-0.12, 0.76, 0.24, 10, 0]] },
    mid: { hips: [0, -0.14, 0.06], hipsRot: [6, 0, 0], spine: [12, 0, 0], right: [-0.48, 1.1, 0.2], left: [0.48, 1.14, 0.2], feet: [[0.17, 0, -0.04, 6, 20], [-0.12, 0.26, 0.44, -8, 0]] },
    end: { hips: [0, -0.42, 0.08], hipsRot: [16, 0, 0], spine: [20, 0, 0], right: [-0.46, 0.84, 0.22], left: [0.46, 0.88, 0.22], feet: [[0.2, 0.01, -0.16, 16, 26], [-0.14, 0, 0.46, 0, -4]] },
  },
  shoulder: {
    wind: { hips: [0, -0.34, 0], hipsRot: [18, -20, 0], spine: [20, -14, 0], right: [-0.18, 1.02, 0.16], left: [0.14, 1.2, 0.3], feet: lungeL(0.34) },
    mid: { hips: [0, -0.36, 0.16], hipsRot: [22, 40, 0], spine: [14, 30, 0], right: [-0.02, 1.06, 0.2], elbowR: [-0.5, -0.2, 1], left: [0.3, 1.06, 0.06], feet: lunge(0.5) },
    end: { hips: [0, -0.34, 0.24], hipsRot: [20, 58, 0], spine: [10, 36, 0], right: [0.1, 1.08, 0.16], elbowR: [-0.3, 0, 1], left: [0.36, 1.02, -0.06], feet: lunge(0.62) },
  },
  // The heel goes over the top and comes down like an axe.
  axeKick: {
    wind: { hips: [0, 0, 0.04], hipsRot: [-14, -8, 0], spine: [2, 0, 0], right: [-0.5, 1.3, -0.06], left: [0.46, 1.36, 0.14], feet: [[0.08, 0, 0.02, 8, 30], [-0.06, 1.62, 0.56, -46, 0]] },
    mid: { hips: [0, -0.04, 0.1], hipsRot: [-6, 0, 0], spine: [12, 0, 0], right: [-0.5, 1.2, -0.12], left: [0.46, 1.26, 0.06], feet: [[0.08, 0, 0.02, 12, 30], [-0.04, 1.02, 0.86, -20, 0]] },
    end: { hips: [0, -0.24, 0.18], hipsRot: [12, 6, 0], spine: [18, 0, 0], right: [-0.46, 1.06, 0.02], left: [0.42, 1.14, 0.1], feet: [[0.1, 0.03, -0.1, 28, 30], [-0.05, 0.16, 0.62, -8, 0]] },
  },
  spearHandL: {
    wind: { hipsRot: [4, -36, 0], spine: [4, -10, 0], left: [0.2, 1.32, 0.22], right: [-0.26, 1.18, 0.1], feet: lungeL(0.28) },
    end: { hips: [0, -0.2, 0.12], hipsRot: [8, -34, 0], spine: [6, -26, 0], left: [0.01, 1.46, 0.78], aimL: [-84, 0], right: [-0.34, 1.16, -0.02], feet: lungeL(0.46) },
  },
  spearHandR: {
    wind: { hipsRot: [4, -46, 0], spine: [4, -18, 0], right: [-0.3, 1.26, 0.02], left: [0.1, 1.42, 0.5], feet: lungeL(0.36) },
    end: { hips: [0, -0.24, 0.16], hipsRot: [10, 16, 0], spine: [8, 30, 0], right: [0.01, 1.44, 0.8], aimR: [84, 0], left: [0.32, 1.2, 0.02], feet: lungeL(0.52) },
  },
  knifeHand: {
    wind: { hips: [0, -0.1, 0], hipsRot: [0, -30, 0], spine: [-6, -30, 0], right: [-0.34, 1.76, 0], left: [0.1, 1.36, 0.46], elbowR: UP_R, feet: lungeL(0.34) },
    mid: { hips: [0, -0.2, 0.1], hipsRot: [8, 0, 0], spine: [10, 6, 0], right: [-0.1, 1.5, 0.62], left: [0.24, 1.24, 0.24], feet: lungeL(0.44) },
    end: { hips: [0, -0.28, 0.14], hipsRot: [12, 24, 0], spine: [18, 30, 0], right: [0.26, 1.04, 0.52], left: [0.36, 1.12, 0], feet: lungeL(0.5) },
  },
};

/** How each warrior stands ready, holds their arms when moving, and guards. */
export interface Bearing { stance: Pose; carry: { pose: Partial<Pose>; right: number; left: number }; guard: Partial<Pose>; idleTicks: number; sway: number }
const E_R: V3 = [-0.7, -0.8, -0.35], E_L: V3 = [0.7, -0.8, -0.35];
const POSE = (o: Partial<Pose>): Pose => ({ hips: [0, -0.12, 0], hipsRot: [4, -28, 0], spine: [4, -6, 0], head: [2, 0, 0], shrug: 2, right: [-0.2, 1.2, 0.26], left: [0.1, 1.38, 0.5], aimR: [70, 40], aimL: [-60, 60], join: 0, along: 0, elbowR: E_R, elbowL: E_L, feet: [[0.15, 0, 0.3, 0, 4], [-0.17, 0.01, -0.3, 8, -46]], turn: 0, straight: true, ...o });
export const BEARING: Record<WarriorId, Bearing> = {
  // Fists high and close, weight on the front foot.
  agni: { stance: POSE({ hips: [0, -0.13, 0.04], hipsRot: [6, -26, 0], spine: [8, -6, 0], right: [-0.13, 1.36, 0.3], left: [0.12, 1.42, 0.48], elbowR: [-0.6, -1, 0], elbowL: [0.6, -1, 0], shrug: 5, feet: [[0.14, 0, 0.3, 0, 4], [-0.17, 0.035, -0.26, 20, -36]] }), carry: { pose: { right: [-0.24, 1.2, 0.26], left: [0.24, 1.2, 0.26] }, right: 0.2, left: 0.2 }, guard: { hips: [0, -0.18, -0.04], hipsRot: [8, -14, 0], spine: [14, 0, 0], shrug: 10, right: [-0.1, 1.5, 0.3], left: [0.1, 1.5, 0.32], elbowR: [-0.3, -1, 0.3], elbowL: [0.3, -1, 0.3] }, idleTicks: 104, sway: 1.5 },
  // Open palms, one asking and one answering; the body never quite stops moving.
  varuna: { stance: POSE({ hips: [0, -0.16, -0.05], hipsRot: [0, -40, 0], spine: [0, -4, 0], right: [-0.22, 1.06, 0.24], left: [0.1, 1.34, 0.62], aimL: [-70, 70], feet: [[0.1, 0, 0.32, -6, 0], [-0.17, 0, -0.26, 0, -56]] }), carry: { pose: { right: [-0.34, 1.1, 0.12], left: [0.32, 1.16, 0.16] }, right: 0.3, left: 0.3 }, guard: { hips: [0, -0.2, -0.06], hipsRot: [4, -24, 0], spine: [6, 0, 0], right: [-0.06, 1.22, 0.46], left: [0.1, 1.46, 0.48], aimR: [80, 70], aimL: [-80, 70] }, idleTicks: 176, sway: 2.4 },
  // Low and wide, hands open and ready to take hold.
  prithvi: { stance: POSE({ hips: [0, -0.24, 0], hipsRot: [8, -14, 0], spine: [12, -2, 0], shrug: 6, right: [-0.34, 1.1, 0.38], left: [0.3, 1.16, 0.46], elbowR: [-1, -0.3, 0], elbowL: [1, -0.3, 0], feet: [[0.28, 0, 0.2, 0, 26], [-0.3, 0, -0.16, 0, -36]] }), carry: { pose: { right: [-0.42, 1.0, 0.14], left: [0.42, 1.0, 0.14] }, right: 0.45, left: 0.45 }, guard: { hips: [0, -0.28, -0.04], hipsRot: [10, 0, 0], spine: [16, 0, 0], shrug: 12, right: [-0.08, 1.42, 0.36], left: [0.08, 1.36, 0.42], elbowR: [-0.8, -0.4, 0.3], elbowL: [0.8, -0.4, 0.3] }, idleTicks: 188, sway: 0.9 },
  // Tall on one leg, arms wide like wings.
  vayu: { stance: POSE({ hips: [0, -0.05, -0.04], hipsRot: [-2, -34, 0], spine: [2, 0, 0], right: [-0.4, 1.44, 0.02], left: [0.2, 1.3, 0.56], aimL: [-60, 70], elbowR: [-0.8, -0.6, -0.2], feet: [[0.08, 0.09, 0.3, 34, 0], [-0.13, 0, -0.1, 0, -40]] }), carry: { pose: { right: [-0.42, 1.06, -0.12], left: [0.42, 1.06, -0.12] }, right: 0.4, left: 0.4 }, guard: { hips: [0, -0.12, -0.06], hipsRot: [2, -20, 0], spine: [6, 0, 0], right: [-0.12, 1.3, 0.44], left: [0.14, 1.48, 0.44], aimR: [70, 60], aimL: [-70, 60], feet: [[0.1, 0.34, 0.26, 20, 6], [-0.12, 0, -0.08, 0, -34]] }, idleTicks: 120, sway: 2.2 },
  // Almost sideways, hands low, nothing given away.
  vidyut: { stance: POSE({ hips: [0, -0.18, 0.02], hipsRot: [6, -58, 0], spine: [4, -4, 0], right: [-0.24, 1.16, 0.06], left: [0.1, 1.24, 0.56], aimL: [-80, 0], aimR: [70, 0], feet: [[0.07, 0, 0.36, 0, 0], [-0.15, 0.03, -0.32, 18, -70]] }), carry: { pose: { right: [-0.3, 0.98, -0.2], left: [0.3, 0.98, -0.2] }, right: 0.75, left: 0.75 }, guard: { hips: [0, -0.2, -0.06], hipsRot: [6, -34, 0], spine: [8, 0, 0], right: [-0.06, 1.38, 0.4], left: [0.12, 1.34, 0.5], aimR: [80, 30], aimL: [-80, 30] }, idleTicks: 132, sway: 1.2 },
};

export interface CastKey { /** Fraction of the action, or 'release' plus ticks. */ at: number | `r${string}`; pose: Partial<Pose>; ease?: 'snap' | 'out' | 'flow' }
const SKY: Partial<Pose> = { hips: [0, 0, 0], hipsRot: [-6, 0, 0], spine: [-14, 0, 0], head: [-22, 0, 0], right: [-0.3, 2.04, 0.12], left: [0.3, 2.04, 0.12], elbowR: UP_R, elbowL: UP_L, feet: plant(0.2) };
const FLOOR: Partial<Pose> = { hips: [0, -0.48, 0.1], hipsRot: [26, 0, 0], spine: [34, 0, 0], head: [0, 0, 0], right: [-0.1, 0.36, 0.5], left: [0.32, 0.78, 0.3], feet: plant(0.26, 0.22) };
const GATHER: Partial<Pose> = { hips: [0, -0.24, -0.08], hipsRot: [4, -44, 0], spine: [6, -24, 0], right: [-0.34, 1.12, -0.04], left: [-0.2, 1.26, 0.16], feet: lungeL(0.24) };
const spin = (turn: number, o: Partial<Pose> = {}): Partial<Pose> => ({ hips: [0, 0.06, 0], hipsRot: [0, 0, 10], spine: [6, 0, -6], right: [-0.62, 1.44, 0], left: [0.62, 1.44, 0], turn, feet: [[0.08, 0.34, 0, 50, 10], [-0.72, 0.74, 0.3, 6, 10]], ...o });
/** One gesture for every ability. Keys marked `r` count ticks from the moment of release, so effect and body agree. */
export const CASTS: Record<string, CastKey[]> = {
  throw: [{ at: 'r-5', pose: { hips: [0, -0.14, -0.12], hipsRot: [-2, -56, 0], spine: [-6, -28, 0], right: [-0.4, 1.5, -0.32], left: [0.12, 1.46, 0.54], elbowR: UP_R, feet: lungeL(0.24) }, ease: 'out' }, { at: 'r0', pose: { hips: [0, -0.26, 0.18], hipsRot: [12, 26, 0], spine: [16, 30, 0], right: [0, 1.44, 0.74], left: [0.42, 1.04, -0.14], feet: lungeL(0.54) }, ease: 'snap' }, { at: 'r7', pose: { hips: [0, -0.28, 0.18], hipsRot: [14, 32, 0], spine: [20, 32, 0], right: [0.12, 1.16, 0.62], left: [0.42, 1.02, -0.2], feet: lungeL(0.54) } }],
  throwBoth: [{ at: 'r-5', pose: GATHER, ease: 'out' }, { at: 'r0', pose: { ...BLOWS.doublePalm.end }, ease: 'snap' }, { at: 'r9', pose: { ...BLOWS.doublePalm.end } }],
  dashCast: [{ at: 'r-1', pose: { hips: [0, -0.4, 0.02], hipsRot: [26, -20, 0], spine: [18, -10, 0], right: [-0.4, 0.92, -0.2], left: [0.3, 1.0, 0.24], feet: lungeL(0.3) }, ease: 'out' }, { at: 'r4', pose: { hips: [0, -0.4, 0.22], hipsRot: [32, 10, 0], spine: [14, 10, 0], right: [-0.44, 0.96, -0.4], left: [0.44, 0.98, -0.36], feet: lunge(0.6) }, ease: 'snap' }, { at: 'r14', pose: { hips: [0, -0.4, 0.22], hipsRot: [32, 14, 0], spine: [14, 10, 0], right: [-0.46, 0.94, -0.42], left: [0.46, 0.96, -0.4], feet: lunge(0.62) } }],
  palmBlast: [{ at: 'r-6', pose: { hips: [0, -0.32, -0.12], hipsRot: [2, -64, 0], spine: [0, -32, 0], right: [-0.4, 1.06, -0.3], left: [0.04, 1.32, 0.5], feet: lungeL(0.26) }, ease: 'out' }, { at: 'r0', pose: { ...BLOWS.heavyStraight.end }, ease: 'snap' }, { at: 'r12', pose: { ...BLOWS.heavyStraight.end, spine: [10, 34, 0] } }],
  raiseWall: [{ at: 'r-6', pose: { ...FLOOR, left: [0.24, 0.5, 0.46], right: [-0.24, 0.5, 0.46] }, ease: 'out' }, { at: 'r2', pose: { hips: [0, -0.1, 0.04], hipsRot: [-4, 0, 0], spine: [-10, 0, 0], right: [-0.42, 1.72, 0.44], left: [0.42, 1.72, 0.44], feet: plant(0.24, 0.2) }, ease: 'snap' }, { at: 'r11', pose: { hips: [0, -0.1, 0.04], hipsRot: [-4, 0, 0], spine: [-12, 0, 0], right: [-0.46, 1.78, 0.4], left: [0.46, 1.78, 0.4], feet: plant(0.24, 0.2) } }],
  waterArc: [{ at: 'r-5', pose: { hips: [0, -0.24, -0.04], hipsRot: [4, -46, 0], spine: [4, -34, 0], right: [-0.5, 1.3, -0.14], left: [-0.1, 1.12, 0.36], feet: lungeL(0.28) }, ease: 'out' }, { at: 'r1', pose: { hips: [0, -0.24, 0.12], hipsRot: [6, 6, 0], spine: [6, 18, 0], right: [-0.1, 1.36, 0.76], left: [0.4, 1.2, 0.1], feet: lungeL(0.46) }, ease: 'snap' }, { at: 'r9', pose: { hips: [0, -0.24, 0.12], hipsRot: [6, 34, 0], spine: [6, 36, 0], right: [0.42, 1.4, 0.46], left: [0.46, 1.16, -0.16], feet: lungeL(0.46) }, ease: 'out' }],
  shieldTurn: [{ at: 'r-3', pose: { hips: [0, -0.2, 0], hipsRot: [2, 0, 0], spine: [4, 0, 0], right: [-0.12, 1.1, 0.34], left: [0.12, 1.5, 0.34], turn: -20, feet: plant(0.2) }, ease: 'out' }, { at: 'r6', pose: { hips: [0, -0.14, 0], hipsRot: [0, 0, 0], spine: [-4, 0, 0], right: [-0.56, 1.44, 0.2], left: [0.56, 1.3, 0.2], turn: 360, feet: plant(0.18) }, ease: 'flow' }, { at: 0.99, pose: { turn: 360 } }],
  whip: [{ at: 'r-6', pose: { hips: [0, -0.14, -0.08], hipsRot: [-4, -50, 0], spine: [-8, -30, 0], right: [-0.46, 1.8, -0.24], left: [0.14, 1.34, 0.44], elbowR: UP_R, feet: lungeL(0.24) }, ease: 'out' }, { at: 'r0', pose: { hips: [0, -0.26, 0.18], hipsRot: [12, 18, 0], spine: [14, 22, 0], right: [-0.02, 1.4, 0.78], left: [0.4, 1.1, 0], feet: lungeL(0.54) }, ease: 'snap' }, { at: 'r4', pose: { hips: [0, -0.26, 0.18], hipsRot: [12, 18, 0], spine: [14, 22, 0], right: [0, 1.38, 0.78], left: [0.4, 1.1, 0], feet: lungeL(0.54) } }, { at: 'r14', pose: { hips: [0, -0.28, -0.12], hipsRot: [-6, -50, 0], spine: [-6, -28, 0], right: [-0.4, 1.12, -0.24], left: [0.2, 1.2, 0.3], feet: lungeL(0.4) }, ease: 'out' }],
  freezePalm: [{ at: 'r-7', pose: { ...SKY, right: [-0.3, 1.8, 0.2], left: [0.3, 1.8, 0.2] }, ease: 'out' }, { at: 'r0', pose: { ...FLOOR, right: [-0.16, 0.34, 0.52], left: [0.16, 0.34, 0.52] }, ease: 'snap' }, { at: 'r11', pose: { ...FLOOR, right: [-0.2, 0.32, 0.52], left: [0.2, 0.32, 0.52] } }],
  liftThrow: [{ at: 'r-15', pose: { ...FLOOR, right: [-0.26, 0.42, 0.44], left: [0.26, 0.42, 0.44] }, ease: 'out' }, { at: 'r-5', pose: { hips: [0, -0.06, -0.12], hipsRot: [-10, -6, 0], spine: [-18, -4, 0], right: [-0.24, 1.98, -0.06], left: [0.24, 1.98, -0.06], elbowR: UP_R, elbowL: UP_L, feet: plant(0.26, 0.2) } }, { at: 'r1', pose: { hips: [0, -0.28, 0.2], hipsRot: [16, 0, 0], spine: [24, 0, 0], right: [-0.18, 1.4, 0.76], left: [0.18, 1.4, 0.76], feet: lungeL(0.52) }, ease: 'snap' }, { at: 'r11', pose: { hips: [0, -0.32, 0.2], hipsRot: [20, 0, 0], spine: [30, 0, 0], right: [-0.2, 1.06, 0.7], left: [0.2, 1.06, 0.7], feet: lungeL(0.52) } }],
  stoneRaise: [{ at: 'r-4', pose: { ...FLOOR, right: [-0.24, 0.46, 0.5], left: [0.24, 0.46, 0.5] }, ease: 'out' }, { at: 'r4', pose: { hips: [0, -0.22, 0.02], hipsRot: [0, 0, 0], spine: [-4, 0, 0], right: [-0.24, 1.56, 0.56], left: [0.24, 1.56, 0.56], feet: plant(0.28, 0.2) }, ease: 'snap' }, { at: 'r11', pose: { hips: [0, -0.24, 0.02], hipsRot: [0, 0, 0], spine: [-4, 0, 0], right: [-0.26, 1.58, 0.54], left: [0.26, 1.58, 0.54], feet: plant(0.28, 0.2) } }],
  groundPunch: [{ at: 'r-7', pose: { hips: [0, 0.02, -0.04], hipsRot: [-12, -24, 0], spine: [-20, -16, 0], right: [-0.22, 2.02, -0.08], left: [0.24, 1.3, 0.5], elbowR: UP_R, feet: plant(0.26, 0.18) }, ease: 'out' }, { at: 'r0', pose: { ...FLOOR, hips: [0, -0.56, 0.12], right: [-0.06, 0.12, 0.56] }, ease: 'snap' }, { at: 'r16', pose: { ...FLOOR, hips: [0, -0.56, 0.12], right: [-0.06, 0.12, 0.56] } }],
  armorFlex: [{ at: 'r-4', pose: { hips: [0, -0.3, 0], hipsRot: [12, 0, 0], spine: [22, 0, 0], right: [-0.1, 1.1, 0.34], left: [0.1, 1.06, 0.38], elbowR: [-1, -0.2, 0.2], elbowL: [1, -0.2, 0.2], feet: plant(0.3, 0.1) }, ease: 'out' }, { at: 'r3', pose: { hips: [0, -0.2, 0], hipsRot: [-4, 0, 0], spine: [-10, 0, 0], head: [-8, 0, 0], right: [-0.52, 1.2, 0.16], left: [0.52, 1.2, 0.16], elbowR: [-1, 0, -0.4], elbowL: [1, 0, -0.4], shrug: 8, feet: plant(0.32, 0.1) }, ease: 'snap' }, { at: 'r11', pose: { hips: [0, -0.2, 0], hipsRot: [-4, 0, 0], spine: [-12, 0, 0], head: [-10, 0, 0], right: [-0.54, 1.18, 0.14], left: [0.54, 1.18, 0.14], elbowR: [-1, 0, -0.4], elbowL: [1, 0, -0.4], shrug: 9, feet: plant(0.32, 0.1) } }],
  slash: [{ at: 'r-4', pose: { hips: [0, -0.14, 0], hipsRot: [2, 34, 0], spine: [0, 34, 0], right: [0.34, 1.5, 0.2], left: [0.36, 1.2, 0.2], feet: lungeL(0.3) }, ease: 'out' }, { at: 'r1', pose: { hips: [0, -0.18, 0.1], hipsRot: [4, -6, 0], spine: [4, -4, 0], right: [-0.14, 1.42, 0.78], left: [0.42, 1.24, 0], feet: lungeL(0.44) }, ease: 'snap' }, { at: 'r7', pose: { hips: [0, -0.18, 0.1], hipsRot: [4, -34, 0], spine: [4, -34, 0], right: [-0.66, 1.5, 0.24], left: [0.34, 1.3, 0.2], feet: lungeL(0.44) }, ease: 'out' }],
  airDash: [{ at: 'r3', pose: { hips: [0, -0.06, 0.1], hipsRot: [38, 0, 0], spine: [10, 0, 0], head: [-20, 0, 0], right: [-0.5, 1.04, -0.42], left: [0.5, 1.04, -0.42], feet: [[0.1, 0.3, -0.3, 60, 6], [-0.1, 0.16, -0.5, 66, -6]] }, ease: 'snap' }, { at: 'r10', pose: { hips: [0, -0.06, 0.1], hipsRot: [36, 0, 0], spine: [10, 0, 0], head: [-20, 0, 0], right: [-0.52, 1.06, -0.4], left: [0.52, 1.06, -0.4], feet: [[0.1, 0.3, -0.3, 60, 6], [-0.1, 0.16, -0.5, 66, -6]] } }],
  pullIn: [{ at: 'r-5', pose: { hips: [0, -0.16, 0.1], hipsRot: [6, 0, 0], spine: [8, 0, 0], right: [-0.36, 1.44, 0.7], left: [0.36, 1.44, 0.7], feet: lungeL(0.44) }, ease: 'out' }, { at: 'r5', pose: { hips: [0, -0.24, -0.1], hipsRot: [-4, 0, 0], spine: [-6, 0, 0], right: [-0.14, 1.2, 0.24], left: [0.14, 1.24, 0.26], elbowR: [-1, -0.2, -0.4], elbowL: [1, -0.2, -0.4], feet: lungeL(0.3) }, ease: 'out' }, { at: 'r14', pose: { hips: [0, -0.24, -0.1], hipsRot: [-4, 0, 0], spine: [-8, 0, 0], right: [-0.14, 1.18, 0.22], left: [0.14, 1.22, 0.24], elbowR: [-1, -0.2, -0.4], elbowL: [1, -0.2, -0.4], feet: lungeL(0.3) } }],
  cyclone: [{ at: 'r-1', pose: spin(0, { hips: [0, -0.24, 0], feet: plant(0.14) }), ease: 'out' }, { at: 'r4', pose: spin(150) }, { at: 'r32', pose: spin(1750), ease: 'flow' }, { at: 'r37', pose: { hips: [0, -0.2, 0], hipsRot: [8, 0, 0], spine: [12, 0, 0], right: [-0.4, 1.1, 0.1], left: [0.4, 1.1, 0.1], turn: 1800, feet: plant(0.22) }, ease: 'out' }, { at: 0.99, pose: { turn: 1800 } }],
  javelin: [{ at: 'r-7', pose: { hips: [0, -0.1, -0.18], hipsRot: [-8, -66, 0], spine: [-12, -30, 0], right: [-0.42, 1.68, -0.42], left: [0.1, 1.56, 0.6], elbowR: UP_R, feet: [[0.1, 0.1, 0.42, -16, 0], [-0.16, 0, -0.3, 0, -60]] }, ease: 'out' }, { at: 'r0', pose: { hips: [0, -0.3, 0.22], hipsRot: [16, 30, 0], spine: [18, 34, 0], right: [0, 1.5, 0.82], left: [0.46, 1.0, -0.22], feet: lungeL(0.6) }, ease: 'snap' }, { at: 'r9', pose: { hips: [0, -0.32, 0.22], hipsRot: [20, 38, 0], spine: [24, 36, 0], right: [0.18, 1.1, 0.64], left: [0.46, 1.0, -0.26], feet: lungeL(0.6) } }],
  blink: [{ at: 'r-1', pose: { hips: [0, -0.4, 0.06], hipsRot: [30, -30, 0], spine: [20, -10, 0], right: [-0.3, 0.9, -0.2], left: [0.26, 1.02, 0.2], feet: lungeL(0.3) }, ease: 'snap' }, { at: 'r3', pose: { hips: [0, -0.36, 0.1], hipsRot: [22, -40, 0], spine: [12, -10, 0], right: [-0.36, 0.94, -0.24], left: [0.2, 1.1, 0.3], feet: lungeL(0.44) } }],
  chain: [{ at: 'r-6', pose: { hips: [0, -0.2, -0.06], hipsRot: [2, -20, 0], spine: [-4, -10, 0], right: [-0.34, 1.62, 0.02], left: [0.34, 1.62, 0.02], elbowR: UP_R, elbowL: UP_L, feet: lungeL(0.26) }, ease: 'out' }, { at: 'r0', pose: { hips: [0, -0.26, 0.16], hipsRot: [8, 0, 0], spine: [10, 0, 0], right: [-0.12, 1.44, 0.78], left: [0.12, 1.36, 0.78], feet: lungeL(0.52) }, ease: 'snap' }, { at: 'r11', pose: { hips: [0, -0.26, 0.14], hipsRot: [6, 0, 0], spine: [6, 0, 0], right: [-0.2, 1.48, 0.74], left: [0.2, 1.36, 0.74], feet: lungeL(0.52) } }],
  counter: [{ at: 'r0', pose: { hips: [0, -0.26, -0.08], hipsRot: [4, -70, 0], spine: [4, -10, 0], head: [6, 0, 0], right: [-0.04, 1.12, 0.12], left: [0.16, 1.32, 0.36], aimL: [-84, 0], feet: [[0.06, 0, 0.28, 0, 0], [-0.14, 0, -0.34, 0, -80]] }, ease: 'snap' }, { at: 'r26', pose: { hips: [0, -0.28, -0.08], hipsRot: [4, -72, 0], spine: [4, -10, 0], head: [6, 0, 0], right: [-0.04, 1.1, 0.12], left: [0.16, 1.32, 0.36], feet: [[0.06, 0, 0.28, 0, 0], [-0.14, 0, -0.34, 0, -80]] } }],
  counterStrike: [{ at: 0.16, pose: { ...BLOWS.knifeHand.wind }, ease: 'out' }, { at: 0.36, pose: { ...BLOWS.knifeHand.end }, ease: 'snap' }, { at: 0.62, pose: { ...BLOWS.knifeHand.end } }],
  ultSky: [{ at: 'r-22', pose: { ...FLOOR, right: [-0.3, 0.66, 0.2], left: [0.3, 0.66, 0.2] }, ease: 'out' }, { at: 'r-4', pose: SKY }, { at: 'r14', pose: { ...SKY, spine: [-18, 0, 0], right: [-0.56, 1.98, 0], left: [0.56, 1.98, 0] } }, { at: 'r20', pose: { hips: [0, -0.26, 0.16], hipsRot: [10, 0, 0], spine: [18, 0, 0], right: [-0.24, 1.2, 0.74], left: [0.24, 1.2, 0.74], feet: lungeL(0.5) }, ease: 'snap' }, { at: 'r30', pose: { hips: [0, -0.26, 0.16], hipsRot: [10, 0, 0], spine: [18, 0, 0], right: [-0.24, 1.2, 0.74], left: [0.24, 1.2, 0.74], feet: lungeL(0.5) } }],
  ultSphere: [{ at: 'r-16', pose: { hips: [0, -0.24, 0], hipsRot: [4, -30, 0], spine: [4, -30, 0], right: [-0.46, 1, 0.2], left: [-0.1, 1.5, 0.4], feet: plant(0.26, 0.2) }, ease: 'out' }, { at: 'r-2', pose: { hips: [0, -0.24, 0], hipsRot: [4, 30, 0], spine: [4, 30, 0], right: [0.1, 1.5, 0.4], left: [0.46, 1, 0.2], feet: plant(0.26, 0.2) } }, { at: 'r10', pose: { hips: [0, -0.2, 0.06], hipsRot: [2, 0, 0], spine: [4, 0, 0], right: [-0.36, 1.36, 0.6], left: [0.36, 1.36, 0.6], feet: lungeL(0.4) }, ease: 'out' }, { at: 'r28', pose: { hips: [0, -0.24, 0.06], hipsRot: [2, 0, 0], spine: [6, 0, 0], right: [-0.14, 1.34, 0.62], left: [0.14, 1.34, 0.62], feet: lungeL(0.4) } }],
  ultQuake: [{ at: 'r-20', pose: { ...FLOOR, right: [-0.36, 0.7, 0.3], left: [0.36, 0.7, 0.3] }, ease: 'out' }, { at: 'r-7', pose: { ...SKY, right: [-0.18, 2.04, 0.02], left: [0.18, 2.04, 0.02] } }, { at: 'r0', pose: { ...FLOOR, hips: [0, -0.58, 0.14], right: [-0.12, 0.12, 0.56], left: [0.12, 0.12, 0.56] }, ease: 'snap' }, { at: 'r38', pose: { ...FLOOR, hips: [0, -0.56, 0.14], right: [-0.12, 0.13, 0.56], left: [0.12, 0.13, 0.56] } }],
  ultWhirl: [{ at: 'r-20', pose: spin(-40, { hips: [0, -0.26, 0], feet: plant(0.2) }), ease: 'out' }, { at: 'r0', pose: spin(1080, { hips: [0, 0.22, 0], hipsRot: [0, 0, 0], right: [-0.5, 1.8, 0], left: [0.5, 1.8, 0], feet: [[0.1, 0.4, 0.04, 50, 8], [-0.1, 0.32, -0.08, 56, -8]] }), ease: 'flow' }, { at: 'r9', pose: { hips: [0, -0.24, 0.16], hipsRot: [8, 0, 0], spine: [8, 0, 0], right: [-0.3, 1.42, 0.74], left: [0.3, 1.42, 0.74], turn: 1080, feet: lungeL(0.5) }, ease: 'snap' }, { at: 'r26', pose: { hips: [0, -0.24, 0.16], hipsRot: [8, 0, 0], spine: [6, 0, 0], right: [-0.4, 1.5, 0.68], left: [0.4, 1.5, 0.68], turn: 1080, feet: lungeL(0.5) } }, { at: 0.99, pose: { turn: 1080 } }],
  ultStorm: [{ at: 'r-20', pose: { hips: [0, -0.34, 0], hipsRot: [10, -30, 0], spine: [16, -10, 0], right: [-0.14, 0.96, 0.24], left: [0.12, 1.0, 0.28], feet: lungeL(0.3) }, ease: 'out' }, { at: 'r0', pose: { ...SKY, right: [-0.12, 2.1, 0.1], left: [0.4, 1.2, 0.1], elbowL: E_L }, ease: 'snap' }, { at: 'r30', pose: { ...SKY, spine: [-18, 0, 0], right: [-0.12, 2.1, 0.06], left: [0.44, 1.2, 0.04], elbowL: E_L } }],
};
