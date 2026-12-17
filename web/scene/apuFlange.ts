import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Schematic split case. Keep the hardware in a single draw call per flange.
// The fastener pitch is visual, not an overhaul specification.
export function apuFlange(x:number,y:number,r:number,thickness:number){
  const ring=(radius:number,depth:number,n:number)=>
    new THREE.CylinderGeometry(radius,radius,depth,n).rotateZ(Math.PI/2);
  const parts:THREE.BufferGeometry[]=[ring(r,thickness,48).translate(x,y,0)];
  const count=2*Math.ceil(Math.PI*r/.077);
  for(let i=0;i<count;i++){
    const a=2*Math.PI*i/count;
    const dy=(r-.011)*Math.cos(a),z=(r-.011)*Math.sin(a);
    parts.push(ring(.0085,thickness+.014,6).translate(x,y+dy,z));
  }
  for(const sign of [-1,1])parts.push(new THREE.TorusGeometry(r-.002,.003,6,48)
    .rotateY(Math.PI/2).translate(x+sign*(thickness/2-.003),y,0));
  return mergeGeometries(parts)!;
}
