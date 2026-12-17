import * as THREE from "three";

// Pivot-local coordinates. Negative X is forward. The axle stays at its
// published station on the ground, then unloads along the raked leg.
const v = (x:number,y:number,z=0) => new THREE.Vector3(x,y,z);
const Z = v(0,0,1);
export const rake = THREE.MathUtils.degToRad(9);
export const retreat = {axis:"z" as const, angle: -THREE.MathUtils.degToRad(92)};
export const fullLength = 1.95703;
export const stroke = .430;
export const compression = .55 * stroke;
export const parkedLength = fullLength - compression;
export const legPoint = (s:number, x=0, z=0) => v(x,-s,z).applyAxisAngle(Z,-rake);

// The attachment stations below are fit points on the model, not OEM rigging data.
export const anchor = v(-1.12,.53);
export const dragPin = legPoint(.83,-.14);
export const elbow = anchor.clone().lerp(dragPin,.59)
  .addScaledVector(v(anchor.y-dragPin.y,dragPin.x-anchor.x).normalize(),.025);
const lockPin = legPoint(.15,-.05);
export const jackTop = v(.065,.68,-.325);
export const jackFoot = legPoint(.45,-.04,-.325);
export const upperScissor = legPoint(1.215,.090);
export const lowerScissor = legPoint(parkedLength-.068,.082);
const dogLength = .358;

// Intersection of two circles in the plane normal to the hinge pins.
// The orientation is chosen explicitly so the links stay on one continuous branch.
function joint(a:THREE.Vector3,b:THREE.Vector3,l:number,r:number,side:number) {
  const d = a.distanceTo(b);
  const x = (l*l-r*r+d*d)/(2*d);
  const h = Math.sqrt(Math.max(0,l*l-x*x))*side;
  const dx = (b.x-a.x)/d, dy = (b.y-a.y)/d;
  return v(a.x+dx*x-dy*h,a.y+dy*x+dx*h,a.z);
}

export function noseStations(travel:number,extension:number) {
  const angle = retreat.angle*travel;
  const turn = (p:THREE.Vector3) => p.clone().applyAxisAngle(Z,angle);
  const slide = turn(legPoint(extension));
  const pin = turn(dragPin);
  const knee = joint(anchor,pin,anchor.distanceTo(elbow),dragPin.distanceTo(elbow),1);
  const top = turn(lockPin);
  const lockLength = lockPin.distanceTo(elbow)/2+.00012;
  const lock = joint(top,knee,lockLength,lockLength,-1);
  const upper = turn(upperScissor), lower = turn(lowerScissor).add(slide);
  return {slide, knee, lock, top, upper, lower, pin,
    scissor:joint(upper,lower,dogLength,dogLength,1),
    jackFoot:turn(jackFoot), jackTop,
    springTop:turn(legPoint(.28,-.109)), springBase:knee.clone().lerp(pin,.11),
  };
}
export type Station = Exclude<keyof ReturnType<typeof noseStations>,"slide">;
export type Link = { a:Station; b:Station; stretch?:boolean };
export const rest = noseStations(0,0);

let previousTravel = -1, previousExtension = -1, points = rest;
const axis = v(0,1);
const old = new THREE.Vector3(), now = new THREE.Vector3();
export function applyNoseMotion(o:THREE.Mesh, travel:number, up:number, unloaded:number) {
  const data = o.geometry.userData;
  // Weight is taken off the tyres before the trunnion starts to turn.
  const extension = compression * Math.max(THREE.MathUtils.clamp(unloaded,0,1),THREE.MathUtils.smoothstep(up,0,.17));
  if (travel !== previousTravel || extension !== previousExtension) {
    points = noseStations(travel,extension);
    previousTravel=travel;
    previousExtension=extension;
  }
  if (data.noseSlide) o.position.add(points.slide);
  const link = data.noseLink as Link | undefined;
  if (!link) return;
  const {a,b} = link;
  old.subVectors(rest[b],rest[a]);
  now.subVectors(points[b],points[a]);
  o.position.add(points[a]);
  if (link.stretch) {
    // A coil is modelled on +Y with both ends tied to separate pins.
    o.scale.y = now.length()/old.length();
    o.quaternion.setFromUnitVectors(axis,now.normalize());
  } else {
    o.quaternion.setFromUnitVectors(old.normalize(),now.normalize());
    o.position.sub(old.copy(rest[a]).applyQuaternion(o.quaternion));
  }
}
