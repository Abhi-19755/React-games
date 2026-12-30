import { Group, type Object3D, Vector3 } from 'three';
import type { WeaponId } from '../data/types';
import type { WeaponModel } from './WeaponModels';

/** Rest pose forearm direction, 52 degrees below horizontal, mirrored for the right side. Must match the forge's rig. */
const ARM = new Vector3(Math.cos(0.908), -Math.sin(0.908), 0), FIST = 0.078;
export const handBone = (w: WeaponId, model: Object3D) => {
  const name = w === 'bow' ? 'LeftHand' : 'RightHand', bone = model.getObjectByName(`mixamorig${name}`) ?? model.getObjectByName(`mixamorig:${name}`);
  if (!bone) throw new Error(`Character has no ${name} bone to hold a weapon`); return bone;
};
/** Seats a weapon in the closed fist. The shaft follows the hand's +Z axis, as the clips and hit paths expect. */
export function attachWeapon(model: Object3D, w: WeaponId, weapon: WeaponModel): Group {
  const socket = new Group(), side = w === 'bow' ? 1 : -1; socket.name = 'weapon-socket';
  socket.position.set(ARM.x * side * FIST, ARM.y * FIST, 0);
  // Knuckles, and with them the cutting edge and the face of the bow, point down the forearm.
  socket.rotation.z = Math.atan2(ARM.y, ARM.x * side) - (w === 'bow' ? Math.PI / 2 : 0);
  socket.add(weapon.root); handBone(w, model).add(socket); return socket;
}
