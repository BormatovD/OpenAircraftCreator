import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { nacelleShell } from "./fleetEngine.ts";
import type { EnginePiece, EngineSpec } from "./shapes.ts";

type Module = "lpc" | "hpc" | "hpt" | "lpt";

// Loft a closed airfoil in cylindrical coordinates. Pitch limits the
// circumferential thickness even where the root radius is small.
function blades(count:number, center:number, chord:number, root:number, tip:number,
  turbine:boolean, stationary:boolean) {
  const pos:number[]=[], indices:number[]=[];
  const samples=14, spans=5;
  for(let k=0;k<count;k++){
    const start=pos.length/3;
    for(let i=0;i<=spans;i++){
      const t=i/spans, r=root+t*(tip-root);
      const spacing=2*Math.PI*r/count;
      const twist=turbine ? .34+.34*t : .42+.52*t;
      for(let j=0;j<samples;j++){
        const a=2*Math.PI*j/samples, u=(1-Math.cos(a))/2;
        const arc=(turbine ? .49:.15)*4*u*(1-u)+twist*(u-.5);
        const thickness=(turbine ? .132:.071)*Math.sin(a)*(1.36-.98*u);
        const angle=(k+(stationary ? .5:0))*2*Math.PI/count+
          ((stationary?-arc:arc)+thickness)*Math.min(spacing,chord*1.25)/r;
        pos.push(center+chord*((u-.5)*(1-.13*t)+.046*t*t),r*Math.cos(angle),r*Math.sin(angle));
        if(i===spans)continue;
        const p=start+i*samples+j, q=start+i*samples+(j+1)%samples;
        indices.push(p,q,p+samples,q,q+samples,p+samples);
      }
    }
    const end=start+samples*spans;
    for(let i=1;i<samples-1;i++)indices.push(start,start+i+1,start+i,end,end+i,end+i+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function ps90Stages(e:EngineSpec,rc:number,key:Module):EnginePiece[]{
  const turbine=key.endsWith("t"), hp=key.startsWith("h"), spool=hp?"hp":"lp";
  const n=turbine?(hp?e.hptStages:e.lptStages??4):(hp?e.hpcStages:e.boosterStages);
  // Fractional stations relative to the spinner. Leave the separator frame
  // between the booster exit and the inlet guide vanes of the HP compressor.
  const [begin,end,first,last]={
    lpc:[.188,.264,.978,.846],hpc:[.334,.517,.827,.644],
    hpt:[.600,.675,.606,.681],lpt:[.682,.851,.724,.958],
  }[key];
  const pitch=(end-begin)*e.lengthM/n;
  const offset=new THREE.Vector3(turbine?(hp ? .6:1.05):(hp?-.15:-.6),0,0);
  const out:EnginePiece[]=[];
  const rotors:THREE.BufferGeometry[]=[], guides:THREE.BufferGeometry[]=[];
  const disks:THREE.BufferGeometry[]=[], platforms:THREE.BufferGeometry[]=[], seals:THREE.BufferGeometry[]=[];
  const variable:THREE.BufferGeometry[]=[];
  const working:number[]=[], fixed:number[]=[];
  const bore=rc*(hp ? .15:.07);
  function add(parts:THREE.BufferGeometry[],name:string,spin:boolean,finish:string,counts?:number[]){
    if(!parts.length)return;
    const geometry=mergeGeometries(parts)!;
    parts.forEach(g=>g.dispose());
    geometry.name=name;
    geometry.userData={ps90Stage:key,apuFinish:finish,bladeCounts:counts};
    out.push({geometry,label:name,tone:spin?spool:"stator",spin:spin?spool:null,offset});
  }
  function band(at:number,width:number,inner:number,outer:number,cut=false){
    const a=at-width/2,b=at+width/2;
    return nacelleShell([[a,inner],[a,outer],[b,outer],[b,inner],[a,inner]],1,1,
      cut ? .72*Math.PI:0,(cut?1.36:2)*Math.PI,96);
  }
  function variableRing(at:number,r:number,count:number){
    variable.push(band(at,.14*pitch,r+.024*rc,r+.047*rc));
    for(let i=0;i<count;i++){
      variable.push(new THREE.CylinderGeometry(.009*rc,.013*rc,.061*rc,6)
        .translate(at,r+.03*rc,0).rotateX((i+.5)*Math.PI*2/count));
    }
  }
  let previousHub=0;
  for(let i=0;i<n;i++){
    const x=begin*e.lengthM+pitch*i;
    const t=i/Math.max(1,n-1);
    const tip=rc*(first+t*(last-first));
    const hub=turbine?rc*(hp ? .438:.468):(hp?rc*(.51+.009*t):rc*(.544+.008*t));
    const rotor=x+pitch*(turbine ? .73:.245), guide=x+pitch*(turbine ? .245:.745);
    // Compressor counts are illustrative, unlike the documented turbine rows.
    const counts=e.turbineBlading?.[spool]?.[i];
    const nr=turbine?counts?.rotor??48:e.compressorBlading?.[spool]?.[i]??(hp?42+2*i:36+4*i);
    const ng=turbine?counts?.vanes??36:nr+5;
    working.push(nr);fixed.push(ng);
    rotors.push(blades(nr,rotor,.433*pitch,hub,tip,turbine,false));
    guides.push(blades(ng,guide,.414*pitch,hub+.012*rc,tip,turbine,true));
    const profile:[number,number][]=[
      [-.205,bore],[-.205,.43*hub],[-.087,.55*hub],[-.066,.79*hub],
      [-.194,.916*hub],[-.22,hub],[.22,hub],[.194,.916*hub],
      [.066,.79*hub],[.087,.55*hub],[.205,.43*hub],[.205,bore],[-.205,bore],
    ];
    disks.push(nacelleShell(profile.map(([dx,r])=>[rotor+dx*pitch,r]),1,1));
    // The spacer follows the changing hub radius and sits below the
    // stationary inner platform. Its shoulders engage both disk rims.
    if(i>0){
      const a=rotor-pitch, b=rotor;
      disks.push(nacelleShell([[a,.94*previousHub],[a,.976*previousHub],
        [a+.24*pitch,.976*previousHub],[b-.24*pitch,.976*hub],[b,.976*hub],
        [b,.94*hub],[a,.94*previousHub]],1,1));
      const sealRadius=.976*(previousHub+hub)/2;
      for(const d of [-.045,.045]){
        disks.push(band(a+(.5+d)*pitch,.024*pitch,sealRadius-.009*rc,sealRadius+.006*rc));
      }
    }
    previousHub=hub;
    platforms.push(band(guide,.424*pitch,tip-.002*rc,tip+.013*rc,true),
      band(guide,.424*pitch,hub+.004*rc,hub+.014*rc));
    if(!turbine && hp && i<2)variableRing(guide,tip+.013*rc,ng);
    // HPT I is unshrouded. HPT II carries three sealing ridges.
    if(turbine && (!hp||i===1)){
      seals.push(band(rotor,.372*pitch,tip-.004*rc,tip+.008*rc));
      if(hp)for(const d of [-.12,0,.12])
        seals.push(band(rotor+d*pitch,.023*pitch,tip+.008*rc,tip+.019*rc));
    }
  }
  if(!turbine){
    const at=begin*e.lengthM-.24*pitch, tip=first*rc;
    const root=rc*(hp ? .51:.544);
    add([blades(fixed[0],at,.36*pitch,root,tip,false,true)],key+"-inlet-guide",false,"alloy");
    platforms.push(band(at,.39*pitch,tip-.002*rc,tip+.013*rc,true),
      band(at,.39*pitch,root-.012*rc,root+.002*rc));
    if(hp)variableRing(at,tip+.013*rc,fixed[0]);
  }
  add(rotors,spool+(turbine?"-turbine-rotor":"-compressor"),true,turbine?"hot":"steel",working);
  add(guides,spool+(turbine?"-turbine-guide":"-stator"),false,turbine?"alloy":"iron",fixed);
  add(disks,key+"-disks",true,"iron");
  add(platforms,key+"-platforms",false,"alloy");
  add(seals,key+"-shrouds",true,"steel");
  add(variable,key+"-vane-pivots",false,"steel");
  return out;
}
