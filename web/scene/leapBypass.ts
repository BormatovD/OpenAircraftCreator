import * as THREE from "three";
import { nacellePart, nacelleShell, type Profile } from "./fleetEngine.ts";
import type { NacelleSegment } from "./shapes.ts";

// CFM 613-2-722400-07-01-A: 41 OGVs and three structural OGVs. Viewed
// from aft, the broader struts are at 12, 6 and approximately 8 o'clock.
// The common section, camber and axial stations are visual approximations.
function guideRow(kx: number, kr: number, structural: boolean) {
  const pos: number[] = [], indices: number[] = [];
  const count = 44, perimeter = 20;
  const struts = [0,22,15];
  for (let i=0; i<count; i++) {
    if (struts.includes(i) !== structural) continue;
    const theta = i * 2 * Math.PI / count;
    const start = pos.length / 3;
    for (let j=0; j<=4; j++) {
      const t = j/4;
      for (let k=0; k<perimeter; k++) {
        const a = 2*Math.PI*k/perimeter;
        const u = (1-Math.cos(a))/2;
        const x = 1.24 + .104*t + (structural ? .395 : .273)*u;
        // Seat both ends in the walls over the full axial chord.
        const r = THREE.MathUtils.lerp(.543 + (structural ? .048 : .034)*u,1.023 + (structural ? .060 : .044)*u,t);
        const h = Math.sin(a)*(1-.55*u)*(structural ? .026 : .008);
        const b = theta + (.061*(1-u)**2 + .039*t + h)/r;
        pos.push(x*kx, kr*r*Math.cos(b), kr*r*Math.sin(b));
        if (j === 0) continue;
        const first = start + j*perimeter, p = first+k, q = first+(k+1)%perimeter;
        indices.push(p-perimeter,q-perimeter,p, p,q-perimeter,q);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.userData.leapFinish = "guide";
  return nacellePart("bypassLiner",g,structural ? "leap1a-ogv-struts" : "leap1a-ogv","detailDark");
}

// Both skins end at open annuli. Keep the centre duct accessible in the
// engine cutaway and the translating reverser window completely unobstructed.
export function leapBypass(kx: number, kr: number): NacelleSegment[] {
  const wall = (name:string, section:Profile) => {
    const g = nacelleShell(section,kx,kr,0,Math.PI*2,96);
    g.userData.leapFinish = "duct";
    return nacellePart("bypassLiner",g,"leap1a-"+name,"detailDark");
  };
  return [
    wall("fan-case",[[2.32,1.19],[2.12,1.149],[1.84,1.096],[1.62,1.058],[1.38,1.022],[1.21,1.01]]),
    wall("splitter",[[1.13,.436],[1.015,.445],[.975,.459],[.967,.475],[.978,.49],[1.06,.512],
      [1.22,.55],[1.56,.593],[1.96,.644],[2.32,.68],[2.79,.698],[3.16,.692],[3.42,.68]]),
    guideRow(kx,kr,false),guideRow(kx,kr,true),
  ];
}
