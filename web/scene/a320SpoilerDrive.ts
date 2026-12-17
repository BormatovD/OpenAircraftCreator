import { MathUtils, Mesh, type Object3D, Vector3 } from "three";
import type { HighLiftHinge } from "./highLiftHinge.ts";

export interface SpoilerDrive {
  hinge: HighLiftHinge;
  gland: Vector3;
  eye: Vector3;
}

const eye = new Vector3();
const direction = new Vector3();
const stowedDirection = new Vector3();
const rotatedEye = new Vector3();

/** Pose the constant-length rod after the caller sets the mesh's base/exploded translation. */
export function applySpoilerDrive(mesh: Object3D, extension: number): void {
  if (!(mesh instanceof Mesh)) return;
  const drive = mesh.geometry.userData.spoilerDrive as SpoilerDrive | undefined;
  if (!drive) return;
  const { hinge, gland } = drive;
  const angle = hinge.angle * MathUtils.clamp(extension, 0, 1);
  eye.copy(drive.eye).sub(hinge.pivot).applyAxisAngle(hinge.axis, angle).add(hinge.pivot);
  direction.subVectors(eye, gland).normalize();
  stowedDirection.subVectors(drive.eye, gland).normalize();
  mesh.quaternion.setFromUnitVectors(stowedDirection, direction);
  mesh.position.add(eye).sub(rotatedEye.copy(drive.eye).applyQuaternion(mesh.quaternion));
}
