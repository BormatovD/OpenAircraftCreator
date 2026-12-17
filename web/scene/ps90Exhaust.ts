import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { nacelleShell, type FleetEnginePackage, type Profile } from "./fleetEngine.ts";
import type { EnginePiece } from "./shapes.ts";

// The 18 lobes form one continuous thin wall separating bypass and core
// streams. Both faces and the lip use the same periodic stations.
function petals(length:number, scale:number) {
  const pos:number[]=[], indices:number[]=[];
  const samples=18*24, n=16;
  for(let face=0;face<2;face++)for(let j=0;j<=n;j++){
    const t=j/n, f=t*t*(3-2*t);
    for(let i=0;i<samples;i++){
      const a=i*2*Math.PI/samples;
      const wave=Math.tanh(1.38*Math.cos(18*a))/Math.tanh(1.38);
      const r=scale*(.483-.063*f+.104*f*wave-.0035*face);
      pos.push(length*(.94+.086*t-.003*f*wave),r*Math.cos(a),r*Math.sin(a));
    }
  }
  const stride=(n+1)*samples;
  for(let i=0;i<samples;i++){
    const next=(i+1)%samples;
    for(let j=0;j<=n;j++){
      const a=j*samples+i,b=j*samples+next,c=a+stride,d=b+stride;
      if(j<n)indices.push(a,b,a+samples,b,b+samples,a+samples,c,c+samples,d,d,c+samples,d+samples);
      if(!j)indices.push(a,c,b,b,c,d);
      if(j===n)indices.push(a,b,c,b,d,c);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Inozemtsev et al., figs. 7.27–7.28. The two acoustic panels end at the
// nozzle flange. Axial stations, lobe profiles and gauges are illustrative.
export const ps90Exhaust: FleetEnginePackage["exhaust"] = (length,rc,{radiusK:k}) => {
  const out:EnginePiece[]=[];
  const add=(g:THREE.BufferGeometry,name:string,finish:string,zone="mixer")=>{
    g.name="PS-90A-"+name;
    g.userData.apuFinish=finish;
    g.userData.ps90Exhaust=zone;
    out.push({geometry:g,label:g.name,spin:null,tone:finish==="hot"?"hot":"detailSteel",offset:new THREE.Vector3(.25,0,0)});
  };
  const shell=(p:Profile)=>nacelleShell(p,length,k,0,2*Math.PI,108);
  const pack=(meshes:THREE.BufferGeometry[])=>{
    const g=mergeGeometries(meshes)!;
    meshes.forEach(m=>m.dispose());
    return g;
  };
  const entry=Math.min(.52,rc*.995/k);
  add(shell([[.86,entry],[.879,.514],[.899,.51],[.931,.484],[.94,.483],
    [.94,.4795],[.931,.478],[.899,.503],[.879,.507],[.86,entry-.007],[.86,entry]]),"mixing-duct","iron");
  add(petals(length,k),"mixer","hot");
  add(shell([[.925,.485],[.925,.516],[.929,.516],[.929,.512],[.93,.516],[.934,.516],
    [.934,.485],[.925,.485]]),"mixer-flange","steel");
  const bolts=[], probes=[], fittings=[];
  for(let i=0;i<12;i++){
    const a=(i+.5)*Math.PI/6;
    probes.push(new THREE.CylinderGeometry(.006*k,.005*k,.151*k,10)
      .translate(.878*length,.442*k,0).rotateX(a));
    fittings.push(new THREE.CylinderGeometry(.016*k,.022*k,.04*k,6)
      .translate(.878*length,.528*k,0).rotateX(a));
  }
  for(let i=0;i<54;i++)bolts.push(new THREE.CylinderGeometry(.008*k,.008*k,.012*length,6)
    .rotateZ(Math.PI/2).translate(.9295*length,.503*k,0).rotateX(i*Math.PI/27));
  add(pack(bolts),"mixer-studs","iron");
  add(pack(probes),"thermocouples","steel");
  add(pack(fittings),"thermocouple-bosses","brass");
  add(shell([[.868,.251],[.881,.264],[.899,.261],[.905,.257],[.905,.25],[.908,.25],
    [.908,.257],[.945,.233],[.982,.192],[1.028,.116],[1.067,.048],[1.074,.039],
    [1.074,.033],[1.064,.042],[1.026,.108],[.98,.184],[.943,.225],[.897,.254],
    [.882,.257],[.868,.244],[.868,.251]]),"exhaust-plug","alloy");
  add(shell([[.9,.258],[.9,.268],[.904,.268],[.904,.258],[.9,.258]]),"cone-band","iron");

  // Split the liner at the edges of the inspection window. The surfaces
  // meet in the installed engine and are removed together in section view.
  function jacket(profile:Profile,name:string,finish:string){
    for(const [angle,span,zone] of [[.75,1.5,"back"],[.25,.5,"cover"]] as const){
      add(nacelleShell(profile,length,k,angle*Math.PI,span*Math.PI,128),
        name+(zone==="cover"?"-cover":""),finish,zone);
    }
  }
  jacket([[.89,.681],[.944,.623],[.944,.605],[.89,.663],[.89,.681]],"liner-front","soot");
  jacket([[.944,.623],[.98,.588],[1.02,.566],[1.02,.548],[.98,.57],[.944,.605],[.944,.623]],"liner-aft","soot");
  for(const [at,r,name] of [[.89,.681,"front"],[.944,.623,"middle"],[1.02,.566,"aft"]] as const){
    jacket([[at,r-.006],[at,r+.013],[at+.004,r+.013],[at+.004,r-.006],[at,r-.006]],
      "nozzle-flange-"+name,"steel");
  }
  jacket([[1.02,.566],[1.058,.56],[1.10,.551],[1.10,.54],[1.058,.544],[1.02,.548],[1.02,.566]],
    "common-nozzle","hot");
  return out;
};
