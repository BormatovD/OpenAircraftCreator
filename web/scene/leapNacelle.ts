import * as THREE from "three";
import { nacellePart, nacelleShell, type Profile } from "./fleetEngine.ts";
import type { NacelleSegment } from "./shapes.ts";

// Local dimensions are in metres from the intake plane. Only the envelope
// and fan diameter are nominal. Section curvature and strakes are visual fits.
export const leapCowl: Profile = [
  [1.10,1.35],[1.30,1.35],[1.48,1.347],[1.66,1.342],
  [1.86,1.332],[2.05,1.315],[2.20,1.296],[2.32,1.28],
];

export function leapInlet(kx: number, kr: number): NacelleSegment[] {
  const section = (id: "inlet" | "lip", name: string, profile: Profile, finish?: string) => {
    const g = nacelleShell(profile, kx, kr, 0, Math.PI * 2, 128);
    if (finish) g.userData.leapFinish = finish;
    return nacellePart(id, g, "leap1a-" + name, finish ? "detailSteel" : undefined);
  };
  const lip: [number, number][] = [];
  // Two arcs with a common vertical tangent at the stagnation point.
  const arc = (x0: number, r0: number, x1: number, r1: number, x2: number, r2: number, x3: number, r3: number) => {
    for (let i = lip.length ? 1 : 0; i <= 12; i++) {
      const t = i / 12, u = 1 - t;
      lip.push([u**3*x0 + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*x3,
        u**3*r0 + 3*u*u*t*r1 + 3*u*t*t*r2 + t**3*r3]);
    }
  };
  arc(.185,.99, .064,.988, 0,1.016, 0,1.078);
  arc(0,1.078, 0,1.145, .099,1.201, .205,1.237);
  return [
    section("inlet","inlet",[[.205,1.237],[.284,1.261],[.38,1.285],[.50,1.31],
      [.64,1.33],[.78,1.342],[.93,1.348],[1.10,1.35]]),
    section("lip","lip",lip,"lip"),
    section("inlet","inlet-acoustic",[[.60,1.01],[.50,1.007],[.39,1],[.28,.993],[.185,.99]],"acoustic"),
    section("inlet","inlet-abradable",[[1.21,1.01],[.78,1.01],[.60,1.01]],"track"),
  ];
}

// Texture coordinates stay in the local reference frame when the two
// thrust reverser sleeves translate, panels separate or the aircraft scales.
export function setLeapSurface(g: THREE.BufferGeometry, finish: string, kx: number, kr: number) {
  g.userData.leapFinish = finish;
  const p = g.getAttribute("position");
  const coord = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) coord.setXYZ(i, p.getX(i) / kx, p.getY(i) / kr, p.getZ(i) / kr);
  g.setAttribute("leapCoord", coord);
}

export function leapStrakes(kx: number, kr: number) {
  const make = (sign: number) => {
    const positions: number[] = [], indices: number[] = [];
    // The thin section is rounded at the leading edge and flared into
    // the cowl. Each root station follows the same generatrix as its door.
    const stations = [[1.38,.006],[1.48,.028],[1.66,.081],[1.86,.152],[2.02,.205],
      [2.05,.21],[2.085,.211],[2.11,.202],[2.17,.102],[2.20,.05],[2.232,.008]];
    const section = [[-1,-.006],[-.96,.002],[-.52,.007],[-.33,.012],[-.27,.022],
      [-.17,.82],[-.12,.976],[0,1],[.12,.976],[.17,.82],[.27,.022],[.33,.012],[.52,.007],[.96,.002],[1,-.006]];
    const n = section.length;
    for (const [j, [x, h]] of stations.entries()) {
      const end = leapCowl.findIndex(([u]) => u >= x);
      const [x0,r0] = leapCowl[end-1], [x1,r1] = leapCowl[end];
      const r = THREE.MathUtils.lerp(r0, r1, (x-x0)/(x1-x0));
      const a = sign * (.824 + .05*(x-1.38));
      for (const [i,[w,d]] of section.entries()) {
        const height = d > .1 ? d*h : Math.min(d, h*.65);
        const t = w * .031 * Math.min(1, .6 + h*12);
        positions.push(x*kx, ((r+height)*Math.cos(a)-t*Math.sin(a))*kr,
          ((r+height)*Math.sin(a)+t*Math.cos(a))*kr);
        if (j && i) {
          const q = j*n+i;
          indices.push(q-n-1,q-n,q, q-n-1,q,q-1);
        }
      }
    }
    for (const start of [0,(stations.length-1)*n]) {
      for (let i=1;i<n-1;i++) {
        if (start) indices.push(start,start+i,start+i+1);
        else indices.push(0,i+1,i);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.name = "leap1a-strake-" + (sign > 0 ? "left" : "right");
    g.userData.installationRole = "skin";
    g.userData.offset = new THREE.Vector3(-.4,0,0);
    return g;
  };
  return [make(1),make(-1)];
}
