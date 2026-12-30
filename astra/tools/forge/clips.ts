import type { Bone } from './rig';
import type { V3 } from './sdf';

/** How a fighter carries themselves. */
export interface ClipStyle {
  walkSpeed: number; runSpeed: number; walkPeriod: number; runPeriod: number;
  /** Fighting stance: half width, half length, crouch. */
  stance: [number, number, number];
  /** Guard hand positions in the chest's frame: lead (left) then rear (right). */
  guard: [V3, V3];
  bounce: number; breathe: number; idlePeriod: number; lean: number; armSwing: number; heavy: number;
}
export interface Clip { name: string; duration: number; loop: boolean; speed?: number; times: number[]; rotations: Record<Bone, number[]>; hips: number[] }
