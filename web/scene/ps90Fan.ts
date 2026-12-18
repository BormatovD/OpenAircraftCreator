import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { nacelleShell } from "./fleetEngine.ts";
import type { EnginePiece } from "./shapes.ts";

// Ruled sections around the shaft. Wrapping the chord onto a cylinder keeps
// the tip sweep inside the intake, even at the high-bypass design extremes.
function row(count: number, spans: number, samples: number,
  section: (t: number, phi: number) => [number, number, number]) {
  const pos: number[] = [], indices: number[] = [];
  for (let k = 0; k < count; k++) {
    const base = pos.length / 3;
    for (let i = 0; i <= spans; i++) {
      for (let j = 0; j < samples; j++) {
        const [x, r, angle] = section(i / spans, 2 * Math.PI * j / samples);
        const a = angle + 2 * Math.PI * k / count;
        pos.push(x, r * Math.cos(a), r * Math.sin(a));
        if (i === spans) continue;
        const p = base + i * samples + j, q = base + i * samples + (j + 1) % samples;
        indices.push(p, q, p + samples, q, q + samples, p + samples);
      }
    }
    const tip = base + spans * samples;
    for (let j = 1; j < samples - 1; j++)
      indices.push(base, base + j + 1, base + j, tip, tip + j, tip + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.userData.componentCount = count;
  return g;
}

export function ps90Fan(R: number, L: number, blades: number, core: number): EnginePiece[] {
  const parts: EnginePiece[] = [];
  const face = .14 * L, scale = L / (4.964 / 1.1), radial = R / .95;
  const hub = .31 * R, tip = .992 * R;
  function add(g: THREE.BufferGeometry, name: string, tone: EnginePiece["tone"], finish: string, x: number) {
    g.name = "PS-90A-" + name;
    g.userData.apuFinish = finish;
    g.userData.ps90Fan = true;
    parts.push({geometry:g, label:g.name, tone, spin:x === 0 ? null : "lp", offset:new THREE.Vector3(x,0,0)});
  }
  const spinner = nacelleShell([[0,0],[.002,.021],[.008,.043],[.024,.075],[.061,.112],
    [.121,.152],[.209,.195],[.317,.235],[.409,.264],[.482,.282],[.491,.282],
    [.494,.279],[.498,.284],[.527,.291],[.532,.286],[.532,0]],scale,radial,0,2*Math.PI,96);
  add(spinner,"spinner","fanSpinner","iron",-1.6);
  const screws = Array.from({length:11},(_,i)=>new THREE.CylinderGeometry(.008*radial,.009*radial,.004*radial,8)
    .rotateZ(.235).translate(.514*scale,.288*radial,0).rotateX(i*2*Math.PI/11));
  const screwRing = mergeGeometries(screws)!;
  screws.forEach(g=>g.dispose());
  screwRing.userData.componentCount = screws.length;
  add(screwRing,"spinner-fasteners","detailSteel","steel",-1.6);
  add(nacelleShell([[.528,.061],[.528,.289],[.537,.295],[.716,.295],[.738,.29],
    [.776,.231],[.791,.122],[.791,.061],[.528,.061]],scale,radial),"fan-disk","lp","alloy",-1.2);

  const foil = (t: number, phi: number): [number,number,number] => {
    const radius = hub + t * (tip-hub);
    const chord = (.14 + .106*t - .016*t*t);
    const twist = (.10 + .255*t - .026*t*t)*Math.PI;
    const u = (1-Math.cos(phi))/2;
    const normal = chord * (.068*Math.sin(Math.PI*u) + (.059-.034*t)*Math.sin(phi)*(1.25-.65*u));
    const dx = chord*(u-.5)*Math.cos(twist) - normal*Math.sin(twist);
    const arc = .046*t*t + chord*(u-.5)*Math.sin(twist) + normal*Math.cos(twist);
    return [face + dx*scale, radius, arc*radial/radius];
  };
  add(row(blades,12,22,foil),"fan-rotor","fanBlade","steel",-1.2);

  // Inozemtsev et al., pp. 46–47: 66% span, 9.5 mm at the contact,
  // thicker at the blade. Offset toward the trailing edge.
  const [x0,r0,a0] = foil(.66, Math.acos(-.38));
  const pitch = 2*Math.PI/blades;
  const pads: THREE.BufferGeometry[] = [];
  for (let k=0;k<blades;k++) {
    const pad = new THREE.BoxGeometry(.044*scale,.0095*radial,1,1,1,8);
    const pos = pad.getAttribute("position");
    for (let i=0;i<pos.count;i++) {
      const t=pos.getZ(i), x=pos.getX(i);
      const a=a0+(k+.996*t)*pitch + x/scale*Math.tan(35*Math.PI/180)*radial/r0;
      const r=r0+pos.getY(i)*(1+.72*Math.exp(-55*t*t));
      pos.setXYZ(i,x0+x,r*Math.cos(a),r*Math.sin(a));
    }
    pad.computeVertexNormals();
    pads.push(pad);
  }
  const shrouds = mergeGeometries(pads)!;
  pads.forEach(g=>g.dispose());
  shrouds.userData.componentCount=blades;
  add(shrouds,"fan-snubber","detailSteel","alloy",-1.2);

  // Downstream flow splitter and swept, stationary bypass guide vanes.
  const inner = Math.max(.57*radial,core*1.065);
  const stator = row(2*blades,6,14,(t,phi)=>{
    const u=(1-Math.cos(phi))/2;
    const r=inner+(.967*radial-inner)*t;
    return [face+scale*(.258+.128*t+.208*u),r,
      radial*(.075*(1-u)**2+.006*Math.sin(phi)-.038*t)/r];
  });
  add(stator,"fan-guide","stator","alloy",0);
  add(nacelleShell([[face+.15*scale,inner-.034*radial],[face+.174*scale,inner-.016*radial],
    [face+.225*scale,inner],[face+.607*scale,inner],[face+.694*scale,.62*radial],
    [face+.694*scale,.60*radial],[face+.607*scale,inner-.019*radial],
    [face+.23*scale,inner-.018*radial],[face+.15*scale,inner-.034*radial]],1,1),
    "fan-splitter","detailSteel","iron",0);
  // Butt joint with inlet (1.15 m) and the cut fan case (1.23 m).
  const datum = face - 1.15*scale;
  const ring = (profile: [number,number][]) => nacelleShell(profile,scale,radial,0,2*Math.PI,96).translate(datum,0,0);
  add(ring([[1.15,.96],[1.15,1.012],[1.166,1.012],[1.166,.977],[1.23,.975],
    [1.23,.96],[1.15,.96]]),"fan-front-flange","detailSteel","alloy",0);
  add(nacelleShell([[1.37,.953],[1.45,.966],[1.78,.966],[1.79,.971],[1.45,.972],
    [1.37,.96],[1.37,.953]],scale,radial,.72*Math.PI,1.36*Math.PI).translate(datum,0,0),"guide-outer-platform","detailSteel","iron",0);
  return parts;
}
