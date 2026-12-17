import * as THREE from "three";
import type { DoorMotion } from "./gearDoors.ts";

type V = THREE.Vector3;
type Side = -1 | 1;
const v = (x:number,y:number,z=0) => new THREE.Vector3(x,y,z);
const X = v(1,0), Y = v(0,1);
const { smoothstep, clamp } = THREE.MathUtils;

// AC A320 §2-9-0 fig. 011, twin-wheel installation, dimensions in metres.
// The loaded length is derived from the aircraft's pavement and trunnion.
export const mainFreeLength = 2.86870;
export const mainAxleGap = .92710;
export interface MainFit {
  side: Side;
  parked: number;
  angle: number;
  doorOrigin: V;
  doorPin: V;
  door: DoorMotion;
}

// For equal links the elbow lies on the perpendicular bisector. Project the
// folding direction onto that plane to retain the selected assembly branch.
function elbow(a:V, b:V, arm:number, toward:V) {
  const d = b.clone().sub(a);
  const height = Math.sqrt(Math.max(0, arm*arm - d.lengthSq()*.25));
  d.normalize();
  const normal = toward.clone().addScaledVector(d, -d.dot(toward)).normalize();
  return a.clone().lerp(b,.5).addScaledVector(normal,height);
}

export function mainStations(fit:MainFit, travel:number, up:number, unloaded:number, doorFraction:number) {
  const { side, parked, angle } = fit;
  const neutral = (x:number,y:number,z=0) => v(x,y,z*side);
  const onLeg = (p:V) => p.clone().applyAxisAngle(X,angle*travel);
  const extension = Math.max(smoothstep(up,0,.17),clamp(unloaded,0,1)) * (mainFreeLength-parked);
  const length = parked + extension;
  const slide = onLeg(v(0,-extension));
  const axle = onLeg(v(0,-length));

  // Lock links and the sidestay keep their lengths. The attachment stations
  // are fitted to the wing pocket and do not represent rigging dimensions.
  const spar = neutral(-.015,-.10,-1.47);
  const foot = neutral(-.015,-1.24,-.14);
  const hip = neutral(-.34,-1.01,-.125);
  const half = Math.hypot(spar.distanceTo(foot)*.5,.034);
  const pin = onLeg(foot);
  const knee = elbow(spar,pin,half,v(-1,0));
  const downKnee = elbow(spar,foot,half,v(-1,0));
  const lockBase = onLeg(hip);
  const lockHalf = Math.hypot(hip.distanceTo(downKnee)*.5,.014);
  const lock = elbow(lockBase,knee,lockHalf,v(-1,0));
  const springBase = knee.clone().lerp(pin,.80);
  const lockRam = spar.clone().lerp(knee,.55);

  // The forward torque links and the lighter rear slave links fold in the
  // strut's own plane, independently of the retraction angle.
  const upper = v(-.149,-1.775), lower = v(-.113,-length+.111);
  const aftTop = v(.144,-1.77), aftBase = v(.108,-length+.138);
  const doorEye = fit.doorPin.clone().applyAxisAngle(fit.door.axis,fit.door.angle*doorFraction).add(fit.doorOrigin);
  return {
    slide, axle, spar, pin, knee, lockBase, lock, springBase, lockRam,
    jackTop:neutral(.302,-.090,.142), jackRod:onLeg(neutral(.222,-.746,.012)),
    upper:onLeg(upper), lower:onLeg(lower), apex:onLeg(elbow(upper,lower,.526,v(-1,0))),
    aftTop:onLeg(aftTop), aftBase:onLeg(aftBase), aftApex:onLeg(elbow(aftTop,aftBase,.505,X)),
    doorEye, doorTop:neutral(-.935,-.265,-3.18),
  };
}
export type MainStations = ReturnType<typeof mainStations>;
type Key = keyof MainStations;
export type MainLink = { a:Key; b:Key; flexible?:boolean; onStrut?:boolean };
export function mainRig(fit:MainFit) {
  const rest = mainStations(fit,0,0,0,0);
  return { fit, rest, points:rest, up:-1, unloaded:-1 };
}
export type MainRig = ReturnType<typeof mainRig>;
const turn = new THREE.Quaternion();
const from = v(0,0), to = v(0,0);

/** Apply after restoring basePos and the ordinary trunnion rotation. Each
 * gear owns its cache, so simultaneous aircraft previews cannot share poses. */
export function applyMainMotion(mesh:THREE.Mesh, travel:number, up:number, unloaded:number, doorFraction:number) {
  const { mainRig:rig, mainLink:link, mainSlide } = mesh.geometry.userData as
    { mainRig:MainRig; mainLink?:MainLink; mainSlide?:boolean };
  if (rig.up!==up || rig.unloaded!==unloaded) {
    rig.points = mainStations(rig.fit,travel,up,unloaded,doorFraction);
    rig.up=up;
    rig.unloaded=unloaded;
  }
  if (mainSlide) mesh.position.add(rig.points.slide);
  if (!link) return;
  const { a, b } = link;
  const { rest, points } = rig;
  from.subVectors(rest[b],rest[a]);
  to.subVectors(points[b],points[a]);
  mesh.position.add(points[a]);
  if (link.flexible) {
    mesh.scale.y = to.length()/from.length();
    mesh.quaternion.setFromUnitVectors(Y,to.normalize());
  } else {
    // Preserve the transverse hinge axis of both pairs of scissors.
    if (link.onStrut) to.applyAxisAngle(X,-rig.fit.angle*travel);
    mesh.quaternion.setFromUnitVectors(from.normalize(),to.normalize());
    if (link.onStrut) mesh.quaternion.premultiply(turn.setFromAxisAngle(X,rig.fit.angle*travel));
    mesh.position.sub(from.copy(rest[a]).applyQuaternion(mesh.quaternion));
  }
}
