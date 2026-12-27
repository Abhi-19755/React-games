import type { MoveId, MoveSpec } from '@voltgrave/shared';
import { bake, blendPose, type Clip, type ClipStyle, type Foot, type Pose } from './clips';
import type { Joints } from './rig';
import { smoothstep, type V3 } from './sdf';

interface Kit {
  idle(t: number): Pose;
  foot(x: number, y: number, z: number, pitch?: number, yaw?: number): Foot;
  air(tuck: number, arms: number, open: number): Pose;
  elbows: [V3, V3];
}
/** Pose at a tick. `snap` accelerates into the key, which is what makes a strike look like one. */
interface Key { at: number; pose: Pose; snap?: boolean }

/**
 * Fight clips. Strikes are keyed to the startup and active ticks in shared/moves.ts,
 * so retuning a move there and re-forging keeps picture and rules together.
 */
export function combatClips(j: Joints, s: ClipStyle, moves: Record<MoveId, MoveSpec>, kit: Kit): Clip[] {
  const { foot } = kit, base = kit.idle(0), S = j.LeftArm[1], k = S / 1.45, hw = j.LeftToeBase[0], [sw, sl, cr] = s.stance, H = s.heavy;
  const guardAim: [V3, V3] = [[0.12, S - 0.04, 0.42], [-0.12, S - 0.06, 0.3]];
  const P = (o: Partial<Pose>): Pose => ({ ...base, aim: guardAim, ...o });
  const front = foot(sw, 0, sl, 0, 6), rear = foot(-sw, 0.028, -sl, 18, -38), out = 0.62 * k, kick = 0.98 * k;
  const bar = (f: Foot, pole: V3): Foot => ({ ...f, pole });

  const seq = (name: string, ticks: number, keys: Key[], loop = false): Clip => bake(j, name, ticks / 60, loop, (t) => {
    const at = t * ticks; let i = 0;
    while (i < keys.length - 2 && at > keys[i + 1].at) i++;
    const a = keys[i], b = keys[i + 1], u = Math.min(1, Math.max(0, (at - a.at) / Math.max(1e-3, b.at - a.at)));
    return blendPose(a.pose, b.pose, b.snap ? u * u * (1.6 - 0.6 * u) : smoothstep(0, 1, u));
  });

  // A strike is wind-up, contact, a moment held at full reach, and recovery.
  const strikes: Record<string, (m: MoveSpec) => {
  wind: Pose;
  hit: Pose;
  hold?: Pose;
  end?: Pose;
}> = {
  wingElbow: () => ({
  wind: P({
    hips: [0, -cr - 0.09, -0.03],
    hipsRot: [6, 12, 0],
    spine: [10, 16, -6],
    aim: [
      [0.24, S + 0.05, 0.18],
      guardAim[1]
    ],
    grip: [1, 0],
    elbows: [
      [1, 0.3, 0.3],
      kit.elbows[1]
    ]
  }),

  hit: P({
    hips: [0.03, -cr, 0.18],
    hipsRot: [8, -38, 0],
    spine: [6, -24, 5],
    aim: [
      [-0.12, S + 0.09, 0.39],
      [-0.19, S, 0.24]
    ],
    grip: [1, 0.85],
    shrug: 8,
    elbows: [
      [1, 0.16, 0.48],
      kit.elbows[1]
    ],
    feet: [
      foot(sw, 0, sl + 0.14, 0, -22),
      foot(-sw, 0.045, -sl, 28, -42)
    ]
  }),

  hold: P({
    hips: [0.02, -cr, 0.16],
    hipsRot: [7, -47, 0],
    spine: [7, -28, 6],
    aim: [
      [-0.21, S + 0.04, 0.35],
      guardAim[1]
    ],
    grip: [1, 0.85],
    elbows: [
      [1, 0.08, 0.22],
      kit.elbows[1]
    ],
    feet: [
      foot(sw, 0, sl + 0.14, 0, -28),
      foot(-sw, 0.045, -sl, 28, -42)
    ]
  })
}),
skyWheel: () => ({
  wind: P({
    turn: -180,
    hips: [0, -0.085, 0],
    hipsRot: [8, -14, 0],
    spine: [8, -18, 0],
    feet: [
      foot(0.03, 0.01, 0.03, 12),
      foot(-0.13, 0.57 * k, 0.13, 37)
    ]
  }),

  hit: P({
    turn: -354,
    hips: [0.02, 0.01, 0.07],
    hipsRot: [-18, 34, 22],
    spine: [5, 10, -16],
    aim: [
      [0.46, S - 0.18, -0.12],
      [-0.3, S - 0.34, -0.18]
    ],
    grip: [0.9, 1],
    feet: [
      foot(0.03, 0.02, 0.03, 14, 54),
      bar(
        foot(-0.06, 1.38 * k, kick - 0.14, -16, 38),
        [-1, 0.4, 0.3]
      )
    ]
  }),

  hold: P({
    turn: -378,
    hips: [0.03, -0.02, 0.06],
    hipsRot: [-12, 44, 14],
    spine: [4, 16, -12],
    aim: [
      [0.44, S - 0.16, -0.08],
      [-0.28, S - 0.32, -0.13]
    ],
    grip: [0.9, 1],
    feet: [
      foot(0.03, 0.02, 0.03, 14, 60),
      bar(
        foot(0.16, 1.12 * k, kick - 0.12, 4, 45),
        [-1, 0.35, 0.4]
      )
    ]
  }),

  end: {
    ...base,
    turn: -360
  }
}),
emberElbow: () => ({
  wind: P({
    hips: [0, -cr - 0.17, 0],
    hipsRot: [12, 14, 0],
    spine: [14, 10, 6],
    aim: [
      [0.23, S - 0.19, 0.28],
      guardAim[1]
    ],
    grip: [1, 0]
  }),

  hit: P({
    hips: [0.03, -0.02, 0.15],
    hipsRot: [2, -34, 0],
    spine: [-5, -18, 6],
    aim: [
      [0.04, S + 0.22, 0.36],
      guardAim[1]
    ],
    grip: [1, 0],
    elbows: [
      [1, 0.4, 0.65],
      kit.elbows[1]
    ],
    shrug: 12,
    feet: [
      foot(sw, 0, sl + 0.12, 0, -14),
      foot(-sw, 0.055, -sl, 32, -35)
    ]
  })
}),
stoneDrop: () => ({
  wind: P({
    hips: [0, 0, -0.06],
    hipsRot: [-8, 14, 0],
    spine: [-14, 10, 0],
    aim: [
      [0.21, S + 0.5, 0.04],
      [0.02, S + 0.52, 0.05]
    ],
    grip: [1, 1],
    elbows: [
      [1, 0.1, 0.6],
      [-1, 0.1, 0.6]
    ]
  }),

  hit: P({
    hips: [0, -cr - 0.21, 0.15],
    hipsRot: [18, -6, 0],
    spine: [24, -8, 0],
    aim: [
      [0.09, S - 0.36, 0.79],
      [-0.07, S - 0.34, 0.81]
    ],
    grip: [1, 1],
    feet: [
      foot(sw + 0.1, 0, sl + 0.15),
      rear
    ]
  }),

  hold: P({
    hips: [0, -cr - 0.27, 0.16],
    hipsRot: [22, -6, 0],
    spine: [28, -8, 0],
    aim: [
      [0.08, S - 0.63, 0.69],
      [-0.08, S - 0.64, 0.71]
    ],
    grip: [1, 1],
    feet: [
      foot(sw + 0.1, 0, sl + 0.15),
      rear
    ]
  })
}),
gravePalm: () => ({
  wind: P({
    hips: [0, -cr - 0.18, -0.06],
    hipsRot: [8, -40, 0],
    spine: [10, -12, 0],
    aim: [
      [0.06, S, 0.5],
      [-0.26, S - 0.4, 0.08]
    ],
    grip: [0.95, 1]
  }),

  hit: P({
    hips: [0, -cr, 0.19],
    hipsRot: [6, 28, 0],
    spine: [2, 25, 0],
    aim: [
      [0.26, S - 0.24, 0.13],
      [0, S + 0.08, out + 0.28]
    ],
    grip: [1, 1],
    shrug: 8,
    feet: [
      foot(sw + 0.04, 0, sl + 0.19, 0, 18),
      foot(-sw, 0.03, -sl, 23, -4)
    ]
  })
}),

    jab: () => ({
      wind: P({ hips: [0, -cr - 0.02, -0.02], hipsRot: [4, -18, 0], spine: [8, -4, 0] }),
      hit: P({ hips: [0, -cr - 0.02, 0.1], hipsRot: [8, -44, 0], spine: [8, -16, 0], aim: [[-0.02, S - 0.02, out + 0.16], guardAim[1]], grip: [1, 0], shrug: 9, feet: [foot(sw, 0, sl + 0.14, 0, 4), rear] }),
    }),
    cross: () => ({
      wind: P({ hips: [0, -cr - 0.03, 0], hipsRot: [5, -38, 0], spine: [8, -14, 0] }),
      hit: P({ hips: [0.02, -cr - 0.04, 0.14], hipsRot: [10, 22, 0], spine: [10, 26, 0], aim: [guardAim[0], [0.03, S, out + 0.22]], grip: [0, 1], shrug: 9, feet: [foot(sw, 0, sl + 0.14, 0, 10), foot(-sw, 0.04, -sl, 34, -8)] }),
    }),
    hook: () => ({
      wind: P({ hips: [0, -cr - 0.06, 0], hipsRot: [8, -54, 0], spine: [12, -24, -4], aim: [[0.42, S - 0.16, 0.1], guardAim[1]], grip: [0.9, 0] }),
      hit: P({ hips: [0, -cr - 0.02, 0.1], hipsRot: [6, 16, 0], spine: [6, 30, 4], aim: [[-0.06, S + 0.02, out + 0.02], guardAim[1]], grip: [1, 0], elbows: [[1, 0.25, -0.3], kit.elbows[1]], feet: [foot(sw, 0.02, sl + 0.1, 14, -30), rear] }),
      hold: P({ hips: [0, -cr - 0.02, 0.1], hipsRot: [6, 28, 0], spine: [6, 38, 4], aim: [[-0.38, S, out - 0.18], guardAim[1]], grip: [1, 0], elbows: [[1, 0.25, -0.3], kit.elbows[1]], feet: [foot(sw, 0.02, sl + 0.1, 14, -34), rear] }),
    }),
    uppercut: () => ({
      wind: P({ hips: [0, -cr - 0.24, 0.02], hipsRot: [16, -34, 0], spine: [26, -20, 0], aim: [guardAim[0], [-0.28, S - 0.62, 0.12]], grip: [0, 1] }),
      hit: P({ hips: [0, 0.0, 0.16], hipsRot: [-6, 28, 0], spine: [-10, 20, 0], head: [-14, 0, 0], aim: [[0.2, S - 0.2, 0.2], [0, S + 0.34, 0.46]], grip: [0.5, 1], elbows: [kit.elbows[0], [-0.4, -1, 0.2]], feet: [foot(sw, 0, sl + 0.1, 10, 8), foot(-sw * 0.8, 0.06, -sl * 0.5, 44, -6)] }),
      hold: P({ hips: [0, 0.03, 0.16], hipsRot: [-10, 36, 0], spine: [-14, 24, 0], head: [-18, 0, 0], aim: [[0.22, S - 0.24, 0.16], [0.08, S + 0.48, 0.3]], grip: [0.5, 1], elbows: [kit.elbows[0], [-0.4, -1, 0.2]], feet: [foot(sw, 0, sl + 0.1, 10, 8), foot(-sw * 0.8, 0.07, -sl * 0.5, 48, -6)] }),
    }),
    overhead: () => ({
      wind: P({ hips: [0, 0.0, -0.06], hipsRot: [-10, -8, 0], spine: [-24, 0, 0], head: [-8, 0, 0], aim: [[0.1, S + 0.5, -0.1], [-0.1, S + 0.5, -0.12]], grip: [1, 1], elbows: [[1, 0.5, 0.4], [-1, 0.5, 0.4]] }),
      hit: P({ hips: [0, -cr - 0.2, 0.14], hipsRot: [26, 0, 0], spine: [40, 0, 0], head: [12, 0, 0], aim: [[0.09, S - 0.72, 0.72], [-0.09, S - 0.72, 0.72]], grip: [1, 1], feet: [foot(sw, 0, sl + 0.16, 0, 8), foot(-sw, 0.03, -sl, 26, -20)] }),
    }),
    frontKick: () => ({
      wind: P({ hips: [0.06, -0.02, 0], hipsRot: [2, -4, 0], spine: [10, 4, 0], feet: [front, foot(-0.07, 0.52 * k, 0.22, 24)] }),
      hit: P({ hips: [0.05, -0.02, 0.12], hipsRot: [-16, 12, 0], spine: [10, 4, 0], feet: [foot(sw, 0.01, sl, 8, 24), foot(-0.03, 0.94 * k, kick - 0.06, -58)] }),
    }),
    sweep: () => ({
      wind: P({ turn: -60, hips: [0, -cr - 0.3, 0], hipsRot: [18, -20, 0], spine: [24, -10, 0], feet: [front, foot(-0.4, 0.05, -0.2, 10, -40)] }),
      hit: P({ turn: -300, hips: [0, -cr - 0.38, 0], hipsRot: [16, 10, 8], spine: [22, 4, 0], aim: [[0.45, S - 0.4, 0.1], [-0.4, S - 0.35, -0.1]], grip: [0.8, 0.8], feet: [foot(0.04, 0.01, 0.02, 10, 10), foot(-0.16, 0.05, kick - 0.1, -10, 40)] }),
      hold: P({ turn: -360, hips: [0, -cr - 0.36, 0], hipsRot: [16, 20, 8], spine: [22, 4, 0], aim: [[0.45, S - 0.4, 0.1], [-0.4, S - 0.35, -0.1]], grip: [0.6, 0.6], feet: [foot(0.04, 0, 0.04, 6, 10), foot(0.1, 0.05, kick - 0.16, -10, 40)] }),
      end: { ...base, turn: -360 },
    }),
    roundhouse: () => ({
      wind: P({ hips: [0.04, -0.03, 0], hipsRot: [4, 8, 10], spine: [8, 14, -8], feet: [foot(sw, 0.01, sl, 8, 40), bar(foot(-0.38, 0.62 * k, 0.04, 40), [-1, 0.3, 0.5])] }),
      hit: P({ hips: [0.04, -0.01, 0.06], hipsRot: [-6, 58, 24], spine: [4, 10, -20], aim: [[0.34, S - 0.3, -0.1], [-0.42, S - 0.36, -0.16]], grip: [0.7, 0.9], feet: [foot(sw * 0.6, 0.03, sl * 0.6, 20, 70), bar(foot(-0.04, 1.16 * k, kick - 0.12, 34, 50), [-0.9, 0.5, 0.3])] }),
      hold: P({ hips: [0.04, -0.02, 0.06], hipsRot: [-4, 76, 18], spine: [6, 10, -16], aim: [[0.34, S - 0.3, -0.1], [-0.42, S - 0.36, -0.16]], grip: [0.6, 0.8], feet: [foot(sw * 0.6, 0.03, sl * 0.6, 20, 78), bar(foot(0.34, 1.0 * k, kick - 0.34, 34, 70), [-0.4, 0.5, 0.8])] }),
    }),
    spinKick: () => ({
      wind: P({ turn: -190, hips: [0, -0.06, 0], hipsRot: [6, -10, 0], spine: [12, -18, 0], feet: [foot(0.04, 0.02, 0.06, 14), foot(-0.16, 0.34 * k, 0.1, 40)] }),
      hit: P({ turn: -352, hips: [0.02, -0.01, 0.02], hipsRot: [-14, 24, 16], spine: [6, 14, -12], aim: [[0.46, S - 0.2, 0], [-0.4, S - 0.4, -0.2]], grip: [0.8, 0.9], feet: [foot(0.05, 0.02, 0.06, 14, 40), bar(foot(-0.08, 1.12 * k, kick - 0.04, 10, 30), [-0.8, 0.5, 0.4])] }),
      hold: P({ turn: -372, hips: [0.02, -0.02, 0.02], hipsRot: [-12, 34, 12], spine: [6, 14, -10], aim: [[0.46, S - 0.2, 0], [-0.4, S - 0.4, -0.2]], grip: [0.7, 0.8], feet: [foot(0.05, 0.02, 0.06, 14, 50), bar(foot(-0.02, 1.02 * k, kick - 0.12, 10, 30), [-0.8, 0.5, 0.4])] }),
      end: { ...base, turn: -360 },
    }),
    axeKick: () => ({
      wind: P({ hips: [0.04, 0.0, 0.02], hipsRot: [-24, 10, 0], spine: [12, 0, 0], aim: [[0.4, S - 0.1, 0.1], [-0.4, S - 0.2, 0]], grip: [0.8, 0.8], feet: [foot(sw * 0.7, 0.04, sl * 0.6, 26, 10), foot(-0.03, 1.72 * k, 0.5, -40)] }),
      hit: P({ hips: [0.02, -cr - 0.06, 0.14], hipsRot: [12, 14, 0], spine: [22, 4, 0], aim: [[0.42, S - 0.3, 0.1], [-0.42, S - 0.3, 0]], grip: [0.8, 0.8], feet: [foot(sw * 0.7, 0.01, sl * 0.4, 10, 10), foot(-0.03, 0.5 * k, kick - 0.1, -24)] }),
      hold: P({ hips: [0, -cr - 0.12, 0.2], hipsRot: [18, 10, 0], spine: [26, 4, 0], aim: [[0.42, S - 0.4, 0.1], [-0.42, S - 0.4, 0]], grip: [0.7, 0.7], feet: [foot(sw * 0.7, 0.03, 0, 26, 10), foot(-0.05, 0, 0.62 * k, 0)] }),
    }),
    stomp: () => ({
      wind: P({ hips: [0.1, 0.0, -0.02], hipsRot: [-6, -6, 6], spine: [-4, 0, 0], aim: [[0.42, S + 0.16, 0.2], [-0.42, S + 0.2, 0.2]], grip: [1, 1], feet: [foot(sw, 0.01, sl * 0.4, 8, 10), foot(-0.2, 0.72 * k, 0.34, 4)] }),
      hit: P({ hips: [0, -cr - 0.22, 0.1], hipsRot: [18, 0, 0], spine: [24, 0, 0], head: [6, 0, 0], aim: [[0.42, S - 0.72, 0.3], [-0.42, S - 0.72, 0.34]], grip: [1, 1], feet: [foot(sw + 0.06, 0, -0.08, 10, 20), foot(-0.18, 0, 0.42 * k, 0, -8)] }),
    }),
    airKick: () => ({
      wind: { ...kit.air(1, 0.6, 0.1), aim: guardAim },
      hit: P({ hips: [0, 0, 0.06], hipsRot: [-18, 16, 0], spine: [26, 4, 0], aim: [[0.4, S, 0.2], [-0.42, S - 0.2, -0.1]], grip: [0.8, 0.8], feet: [foot(0.12, 0.44 * k, 0.02, 50), foot(-0.04, 0.4 * k, 0.72 * k, 12)] }),
      end: { ...kit.air(0.2, 0.4, 0.4), aim: guardAim },
    }),
    lowKick: () => ({
      wind: P({ hips: [0.04, -cr - 0.2, -0.02], hipsRot: [14, -14, 0], spine: [20, -6, 0], feet: [foot(sw, 0.01, sl * 0.5, 6, 16), foot(-0.12, 0.16, 0.1, 10)] }),
      hit: P({ hips: [0.06, -cr - 0.34, 0.02], hipsRot: [2, 26, 10], spine: [26, 8, -8], aim: [[0.34, S - 0.46, 0.22], [-0.42, S - 0.6, -0.12]], grip: [0.8, 0.9], feet: [foot(sw * 0.7, 0.02, 0.02, 16, 44), bar(foot(-0.04, 0.05, kick - 0.06, -14, 20), [-0.5, 0.8, 0.5])] }),
      hold: P({ hips: [0.06, -cr - 0.33, 0.02], hipsRot: [2, 40, 10], spine: [26, 10, -8], aim: [[0.34, S - 0.46, 0.22], [-0.42, S - 0.6, -0.12]], grip: [0.7, 0.8], feet: [foot(sw * 0.7, 0.02, 0.02, 16, 50), bar(foot(0.2, 0.06, kick - 0.14, -14, 34), [-0.3, 0.8, 0.6])] }),
    }),
    slide: () => {
      const along = P({ hips: [0, -j.Hips[1] + 0.3, -0.1], hipsRot: [-46, 18, 0], spine: [30, 0, 0], head: [-4, 0, 0], aim: [[0.4, S - 0.82, 0.16], [-0.34, 0.14, -0.5]], grip: [0.9, 1], elbows: [kit.elbows[0], [-0.5, 0.2, -1]], feet: [bar(foot(0.16, 0.06, 0.26, 10, 30), [0.6, 1, 0.3]), bar(foot(-0.04, 0.08, 0.78 * k, -48), [-0.2, 1, 0.2])] });
      return { wind: P({ hips: [0, -cr - 0.3, -0.04], hipsRot: [10, 0, 0], spine: [20, 0, 0], feet: [foot(sw, 0.02, 0.14, 10), foot(-0.08, 0.12, 0.3, -10)] }), hit: along, hold: along };
    },
    dive: () => {
      const drop = P({ hips: [0, 0.02, -0.04], hipsRot: [-8, 24, 0], spine: [14, 6, 0], head: [22, 0, 0], aim: [[0.5, S + 0.2, 0.06], [-0.46, S + 0.02, -0.24]], grip: [1, 1], feet: [bar(foot(0.12, 0.5 * k, 0.02, 56), [0.5, 0.4, 1]), bar(foot(-0.02, 0.06, 0.56 * k, 24), [-0.2, 0.6, 1])] });
      return { wind: { ...kit.air(1, 0.8, 0.1), aim: guardAim }, hit: drop, hold: drop };
    },
    grab: () => ({
      wind: P({ hips: [0, -cr - 0.08, 0], hipsRot: [10, -8, 0], spine: [12, -2, 0], aim: [[0.42, S - 0.04, 0.34], [-0.42, S - 0.04, 0.34]], grip: [1, 1] }),
      hit: P({ hips: [0, -cr - 0.08, 0.16], hipsRot: [14, 0, 0], spine: [12, 0, 0], aim: [[0.12, S - 0.02, out + 0.06], [-0.12, S - 0.02, out + 0.06]], grip: [1, 1], feet: [foot(sw, 0, sl + 0.12, 0, 6), rear] }),
    }),
    cast: () => ({
      wind: P({ hips: [0, -cr - 0.08, -0.04], hipsRot: [8, 24, 0], spine: [10, 34, 0], aim: [guardAim[0], [0.34, S - 0.12, 0.12]], grip: [0, 1], elbows: [kit.elbows[0], [-0.4, 0.2, 1]] }),
      hit: P({ hips: [0, -cr - 0.06, 0.14], hipsRot: [8, -34, 0], spine: [8, -22, 0], aim: [[0.3, S - 0.3, -0.06], [-0.42, S + 0.02, 0.46]], grip: [0.8, 1], feet: [foot(sw, 0, sl + 0.14, 0, 8), rear] }),
    }),
  };

  const strike = (m: MoveSpec): Clip | null => {
    const make = strikes[m.anim]; if (!make) return null;
    if (m.anim === 'dive') { const p = make(m); return seq(m.id, m.total, [{ at: 0, pose: p.wind }, { at: m.hits[0].from, pose: p.hit, snap: true }, { at: m.total * 0.5, pose: p.hit }, { at: m.total * 0.66, pose: landed, snap: true }, { at: m.total, pose: base }]); }
    if (m.anim === 'grab') {
      const p = make(m), at = m.hits[0].from, heave = P({ turn: 70, hips: [0, -cr - 0.04, 0.02], hipsRot: [4, 24, -6], spine: [6, 30, -6], aim: [[0.3, S + 0.06, out - 0.06], [0.02, S + 0.02, out]], grip: [1, 1], feet: [foot(sw, 0, sl * 0.4, 4, 20), foot(-sw, 0.04, -sl * 0.6, 30, -10)] });
      return seq(m.id, m.total, [{ at: 0, pose: base }, { at: at * 0.6, pose: p.wind }, { at, pose: p.hit, snap: true }, { at: at + 5, pose: p.hit }, { at: at + 14, pose: heave, snap: true }, { at: at + 20, pose: heave }, { at: m.total, pose: base }]);
    }
    const hit = m.hits[0]?.from ?? m.projectiles![0].at, held = (m.hits[0]?.to ?? hit + 4) + 1, p = make(m), end = p.end ?? base;
    if (m.anim === 'skyWheel') {
  const chamber = P({
    turn: -370,
    hips: [0, -cr - 0.05, 0],
    feet: [
      front,
      foot(-0.15, 0.52 * k, 0.16, 34)
    ]
  });

  return seq(m.id, m.total, [
    {
      at: 0,
      pose: base
    },
    {
      at: hit * 0.5,
      pose: p.wind
    },
    {
      at: hit,
      pose: p.hit
    },
    {
      at: held,
      pose: p.hold!
    },
    {
      at: held + (m.total - held) * 0.38,
      pose: chamber
    },
    {
      at: m.total,
      pose: end
    }
  ]);
}
    return seq(m.id, m.total, [{ at: 0, pose: base }, { at: hit * 0.62, pose: p.wind }, { at: hit, pose: p.hit, snap: true }, { at: held, pose: p.hold ?? p.hit }, { at: m.total, pose: end }]);
  };
  const wide = (y: number, z: number, g = 1): Partial<Pose> => ({ aim: [[0.62, S + y, z], [-0.62, S + y, z]], grip: [g, g] });
  const tuck = { ...kit.air(1, 0.8, 0.1), aim: guardAim };
  const landed = P({ hips: [0, -cr - 0.34 * H, 0.04], hipsRot: [24, 0, 0], spine: [30, 0, 0], head: [8, 0, 0], aim: [[0.42, S - 0.7, 0.2], [-0.1, S - 1.0 * k, 0.4]], grip: [1, 1], feet: [foot(sw + 0.1, 0, 0.2, 0, 20), foot(-sw - 0.06, 0.05, -0.2, 40, -10)] });

  const special: Record<string, (m: MoveSpec) => Clip> = {
    // A leaping side kick carried by the move's own forward drive.
    comet: (m) => {
      const fly = P({ hips: [0, 0.06, 0.06], hipsRot: [-30, 66, 10], spine: [18, 0, -14], aim: [[0.2, S - 0.1, 0.3], [-0.44, S - 0.1, -0.4]], grip: [0.8, 1], feet: [bar(foot(0.16, 0.52 * k, -0.06, 50, 30), [0.6, 0.2, 1]), bar(foot(-0.04, 0.96 * k, 0.94 * k, 6, 40), [-0.8, 0.5, 0.3])] });
      return seq(m.id, m.total, [{ at: 0, pose: base }, { at: 7, pose: P({ hips: [0, -cr - 0.24, -0.06], hipsRot: [22, -20, 0], spine: [24, -8, 0] }) }, { at: 12, pose: fly, snap: true }, { at: 27, pose: fly }, { at: 34, pose: landed }, { at: m.total, pose: base }]);
    },
    flurry: (m) => {
      const keys: Key[] = [{ at: 0, pose: base }, { at: 14, pose: P({ hips: [0, 0, 0], hipsRot: [-8, 0, 0], spine: [-10, 0, 0], head: [-14, 0, 0], ...wide(0.3, -0.05) }) }, { at: 22, pose: P({ hips: [0, -cr - 0.14, 0.05], hipsRot: [16, -34, 0], spine: [16, -10, 0] }) }];
      m.hits.slice(0, -1).forEach((h, i) => {
        const p = strikes[i % 2 ? 'jab' : 'cross'](m).hit; keys.push({ at: h.from, pose: p, snap: true }, { at: h.from + 3, pose: p });
      });
      const last = m.hits[m.hits.length - 1].from, up = strikes.uppercut(m);
      keys.push({ at: last - 6, pose: up.wind }, { at: last, pose: up.hit, snap: true }, { at: last + 10, pose: up.hold! }, { at: m.total, pose: base });
      return seq(m.id, m.total, keys);
    },
    // Both fists to the sky, then the deck.
    ninth: (m) => {
      const at = m.hits[0].from, raise = P({ hips: [0, 0.0, 0], hipsRot: [-10, 0, 0], spine: [-18, 0, 0], head: [-22, 0, 0], aim: [[0.3, S + 0.5, 0.1], [-0.3, S + 0.5, 0.1]], grip: [1, 1], elbows: [[1, 0.2, 0.3], [-1, 0.2, 0.3]], feet: [foot(sw, 0, 0.08, 0, 14), foot(-sw, 0, -0.06, 0, -14)] });
      const slam = P({ hips: [0, -cr - 0.36, 0.1], hipsRot: [34, 0, 0], spine: [44, 0, 0], head: [10, 0, 0], aim: [[0.22, 0.2, 0.62], [-0.22, 0.2, 0.62]], grip: [1, 1], feet: [foot(sw + 0.08, 0, 0.14, 0, 20), foot(-sw - 0.08, 0.03, -0.16, 30, -20)] });
      return seq(m.id, m.total, [{ at: 0, pose: base }, { at: 14, pose: P({ hips: [0, -cr - 0.22, 0], hipsRot: [18, 0, 0], spine: [22, 0, 0], ...wide(-0.5, 0.3) }) }, { at: 40, pose: raise }, { at: at - 8, pose: raise }, { at, pose: slam, snap: true }, { at: at + 24, pose: slam }, { at: m.total, pose: base }]);
    },
    skyfall: (m) => {
      const [up, down] = m.motion!, dive = P({ hips: [0, 0, 0], hipsRot: [-6, 10, 0], spine: [6, 0, 0], head: [20, 0, 0], ...wide(0.36, -0.2), feet: [foot(0.12, 0.42 * k, 0.12, 40), foot(-0.02, -0.04, 0.1, 30)] });
      return seq(m.id, m.total, [{ at: 0, pose: base }, { at: up.from - 2, pose: landed }, { at: up.from + 6, pose: P({ hips: [0, 0, 0], hipsRot: [0, 0, 0], spine: [-12, 0, 0], head: [-20, 0, 0], ...wide(0.2, 0.1), feet: [foot(0.1, -0.04, 0, 60), foot(-0.1, 0.1, -0.06, 60)] }), snap: true }, { at: up.to - 8, pose: { ...tuck, turn: -360 } }, { at: down.from + 2, pose: { ...dive, turn: -360 }, snap: true }, { at: m.hits[0].from + 1, pose: { ...dive, turn: -360 } }, { at: m.hits[0].from + 4, pose: { ...landed, turn: -360 }, snap: true }, { at: 88, pose: { ...landed, turn: -360 } }, { at: m.total, pose: { ...base, turn: -360 } }]);
    },
  };

  const cover = (t: number): Pose => { const b = Math.sin(t * Math.PI * 2) * 0.006; return P({ hips: [0, -cr - 0.07 + b, -0.03], hipsRot: [8, -14, 0], spine: [16, -4, 0], head: [12, 0, 0], shrug: 12, aim: [[0.1, S + 0.1 + b, 0.3], [-0.09, S + 0.08 + b, 0.27]], grip: [1, 1], elbows: [[0.35, -1, 0.1], [-0.35, -1, 0.1]] }); };
  const dash = (dx: number, dz: number): Pose => P({
    hips: [dx * 0.1, -cr - 0.24, dz * 0.1], hipsRot: [8 + dz * 18, -20, -dx * 20], spine: [14 + dz * 8, 0, -dx * 8],
    feet: [foot(sw + Math.max(dx, 0) * 0.26, 0.02, sl + Math.max(dz, 0) * 0.24, 12, 6), foot(-sw + Math.min(dx, 0) * 0.26, 0.04, -sl + Math.min(dz, 0) * 0.28, 30, -30)],
  });
  const dodge = (d: string, x: number, z: number) => seq(`dodge${d}`, 26, [{ at: 0, pose: base }, { at: 5, pose: dash(x, z), snap: true }, { at: 15, pose: dash(x * 0.8, z * 0.8) }, { at: 26, pose: base }]);

  /** One turn of a forward roll: the whole body tucked and rotated about its own middle. */
  const tumble = (deg: number): Pose => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), mid = 0.47 * k, spin = (y: number, z: number): [number, number] => [y * c - z * n, y * n + z * c];
    const at = (x: number, y: number, z: number): V3 => { const [p, q] = spin(y, z); return [x, Math.max(0.03, mid + p), q]; }, hip = spin(-0.1, -0.12), pole = (x: number): V3 => { const [p, q] = spin(0.5, 1); return [x, p, q]; };
    const ft = (x: number): Foot => { const b = at(x, -0.3, 0.12); return { ball: b, pitch: deg + 30, yaw: 0, pole: pole(x * 2) }; };
    return P({ hips: [0, mid + hip[0] - j.Hips[1], hip[1]], hipsRot: [deg + 30, 0, 0], spine: [78, 0, 0], head: [deg + 130, 0, 0], shrug: 14, aim: [at(0.17, -0.08, 0.34), at(-0.17, -0.08, 0.34)], grip: [1, 1], elbows: [[1, -0.2, 0], [-1, -0.2, 0]], feet: [ft(0.12), ft(-0.12)] });
  };
  const rollOut = { ...P({ hips: [0, -cr - 0.34, 0.02], hipsRot: [20, 0, 0], spine: [24, 0, 0], head: [8, 0, 0] }) };
  const unwind = (p: Pose): Pose => ({ ...p, hipsRot: [p.hipsRot[0] + 360, p.hipsRot[1], p.hipsRot[2]], head: [p.head[0] + 360, p.head[1], p.head[2]], feet: p.feet.map((f) => ({ ...f, pitch: f.pitch + 360 })) as [Foot, Foot] });
  const roll = seq('roll', 38, [{ at: 0, pose: rollOut }, { at: 4, pose: tumble(20) }, ...[70, 120, 170, 220, 270, 320].map((d, i) => ({ at: 7 + i * 3.2, pose: tumble(d) })), { at: 27, pose: unwind(rollOut) }, { at: 38, pose: unwind(base) }]);

  const lie = P({ hips: [0, -j.Hips[1] + 0.15 * (H > 1.1 ? 1.35 : 1), -0.1], hipsRot: [-84, 0, 0], spine: [-2, 0, 0], head: [-72, 8, 0], shrug: 0, aim: [[0.6, 0.12, -0.55], [-0.58, 0.12, -0.3]], grip: [1, 1], elbows: [[0.6, -0.2, 0.8], [-0.6, -0.2, 0.8]], feet: [bar(foot(0.2, 0.06, 0.74 * k, -50, 20), [0.3, 1, 0.1]), bar(foot(-0.16, 0.06, 0.5 * k, 0, -10), [-0.2, 1, 0.2])] });
  const flung = P({ hips: [0, 0.06, -0.06], hipsRot: [-52, 0, 0], spine: [18, 0, 0], head: [-18, 0, 0], aim: [[0.5, S - 0.02, 0.42], [-0.5, S + 0.06, 0.36]], grip: [1, 1], elbows: [[1, -0.3, 0.2], [-1, -0.3, 0.2]], feet: [foot(0.15, 0.66 * k, 0.52, -10), foot(-0.14, 0.42 * k, 0.6, -4)] });
  const squat = P({ hips: [0, -cr - 0.36, 0], hipsRot: [24, -10, 0], spine: [28, 0, 0], aim: [[0.3, S - 0.7, 0.3], [-0.24, 0.16, 0.2]], grip: [0.8, 1] });
  const jolt = (side: number, hard: number): Pose => P({ hips: [side * 0.03, -cr - 0.03 * hard, -0.08 * hard], hipsRot: [-6 * hard, -20 + side * 16, 0], spine: [-12 * hard, side * 16, side * 8], head: [-20 * hard, side * 26, side * 8], aim: [[0.36, S - 0.2, 0.24], [-0.36, S - 0.24, 0.1]], grip: [0.7 * hard, 0.7 * hard] });
  const fold = P({ hips: [0, -cr - 0.12, -0.2], hipsRot: [24, -10, 0], spine: [36, 0, 0], head: [26, 0, 0], aim: [[0.1, S - 0.42, 0.22], [-0.08, S - 0.46, 0.2]], grip: [1, 1], feet: [foot(sw, 0.01, sl, 4, 6), foot(-sw, 0.04, -sl - 0.1, 30, -30)] });

  // Guarded footwork: the same stepping in four directions, chest always square to the opponent.
  const shuffle = (name: string, dx: number, dz: number): Clip => {
    const T = s.walkPeriod * 0.92, speed = s.walkSpeed * (name === 'stepF' ? 1 : 0.82), stance = 0.6, reach = (speed * T * stance) / 2;
    const step = (p: number, x: number, z: number, yaw: number): Foot => {
      p -= Math.floor(p); const u = p < stance ? p / stance : (p - stance) / (1 - stance), c = p < stance ? 1 - 2 * u : -1 + 2 * smoothstep(0, 1, u), up = p < stance ? 0 : 0.07 * Math.sin(Math.PI * u);
      return foot(x + dx * reach * c, up, z + dz * reach * c, (p < stance ? 22 * smoothstep(0.6, 1, u) : 22 * (1 - u)) * (dz >= 0 ? 1 : 0.5), yaw);
    };
    return bake(j, name, T, true, (t) => ({
      ...kit.idle(0), hips: [0, -cr - 0.02 - 0.014 * H * Math.cos(t * Math.PI * 4), 0], hipsRot: [4 + dz * 4, -22 + 5 * Math.sin(t * Math.PI * 2), -dx * 4], spine: [8, -8 - 5 * Math.sin(t * Math.PI * 2), 0],
      // Staggered depth keeps the feet from crossing through each other on a side step.
      feet: [step(t, dx ? hw : sw * 0.9, dx ? 0.17 : 0.05, 6), step(t + 0.5, dx ? -hw : -sw * 0.9, dx ? -0.17 : -0.05, -30)],
    }), speed);
  };

  return [
    ...Object.values(moves).map((m) => { const c = strike(m) ?? special[m.anim]?.(m); if (!c) throw new Error(`No animation called "${m.anim}"`); return c; }),
    bake(j, 'block', 1.2, true, cover), dodge('F', 0, 1), dodge('B', 0, -1), dodge('L', 1, 0), dodge('R', -1, 0), roll,
    seq('hitA', 20, [{ at: 0, pose: base }, { at: 3, pose: jolt(1, 1), snap: true }, { at: 20, pose: base }]),
    seq('hitB', 20, [{ at: 0, pose: base }, { at: 3, pose: jolt(-1, 1), snap: true }, { at: 20, pose: base }]),
    seq('hitHeavy', 28, [{ at: 0, pose: base }, { at: 4, pose: fold, snap: true }, { at: 12, pose: fold }, { at: 28, pose: base }]),
    seq('launched', 24, [{ at: 0, pose: jolt(0, 1.2) }, { at: 8, pose: flung, snap: true }, { at: 24, pose: P({ ...flung, hipsRot: [-70, 0, 0] }) }]),
    seq('down', 12, [{ at: 0, pose: P({ ...flung, hips: [0, -j.Hips[1] + 0.3, -0.1], hipsRot: [-74, 0, 0] }) }, { at: 5, pose: lie, snap: true }, { at: 12, pose: lie }]),
    seq('rise', 26, [{ at: 0, pose: lie }, { at: 13, pose: squat }, { at: 26, pose: base }]),
    bake(j, 'stunned', 1.3, true, (t) => { const a = t * Math.PI * 2; return P({ hips: [0.05 * Math.sin(a), -cr - 0.07, 0.03 * Math.cos(a)], hipsRot: [12, -14, 4 * Math.sin(a)], spine: [24, 0, 6 * Math.sin(a + 0.5)], head: [22 + 5 * Math.cos(a), 0, 12 * Math.sin(a + 0.8)], aim: [[0.28, S - 0.56, 0.24], [-0.28, S - 0.6, 0.16]], grip: [1, 1] }); }),
    shuffle('stepF', 0, 1), shuffle('stepB', 0, -1), shuffle('stepL', 1, 0), shuffle('stepR', -1, 0),
  ];
}
