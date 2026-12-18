import * as THREE from "three";
import type { EnginePiece } from "./shapes.ts";
import { nacelleShell, type Profile } from "./fleetEngine.ts";
import { axle, batch, radialPoint, sealRing } from "./apuInstallationHardware.ts";

type Style="cfm3b2"|"cfm5b"|"leap1a"|"leap1b"|"rb211"|"pw2037";
type Mount={spinnerX:number;lengthK:number;radiusK:number};
type Finish="steel"|"iron"|"hot"|"alloy";
type Unit="nozzle"|"mixer";

const installations:Record<Style,{
  inlet:[number,number,number];
  lip:[number,number,number];
  wall:Profile;
  plug?:[number,number];
  fasteners:number;
}>={
  cfm3b2:{inlet:[3.45,.520,.550],lip:[4,.372,.400],wall:[[3.48,.510],[3.72,.440],[3.96,.381]],plug:[3.50,.300],fasteners:24},
  cfm5b:{inlet:[3.75,.465,.50],lip:[4.44,.315,.340],wall:[[3.79,.454],[4.08,.395],[4.40,.325]],plug:[3.85,.30],fasteners:20},
  leap1a:{inlet:[4.48,.425,.465],lip:[5.10,.390,.43],wall:[[4.52,.423],[4.72,.410],[5.06,.392]],plug:[4.48,.26],fasteners:28},
  leap1b:{inlet:[3.90,.385,.425],lip:[4.42,.350,.39],wall:[[3.94,.383],[4.14,.370],[4.38,.352]],plug:[3.90,.24],fasteners:24},
  rb211:{inlet:[4.50,.905,.94],lip:[5.50,.765,.8],wall:[[4.54,.899],[4.83,.860],[5.20,.810],[5.46,.771]],fasteners:32},
  pw2037:{inlet:[4.92,.692,.73],lip:[6.05,.51,.54],wall:[[4.97,.683],[5.30,.626],[5.65,.570],[5.84,.537],[6.01,.515]],plug:[5.48,.34],fasteners:28},
};

function reference(style:string):Style|undefined{
  return Object.hasOwn(installations,style)?style as Style:undefined;
}

function section(stations:Profile, at:number){
  for(let i=1;i<stations.length;i++){
    const [x0,r0]=stations[i-1],[x1,r1]=stations[i];
    if(at<=x1) return THREE.MathUtils.lerp(r0,r1,THREE.MathUtils.clamp((at-x0)/(x1-x0),0,1));
  }
  return stations.at(-1)![1];
}

/**
 * Detail follows the installed nozzle surfaces in shapes.ts / fleet package
 * profiles. ATA 78 drawings establish the CFM and LEAP separate primary
 * exhaust and its spigot joint, and the 757 IPC establishes the RB common
 * collector. The buried RB splitter remains smooth: no verified lobe profile
 * is available for this engine. Fastener pitch and liner joints are visual.
 */
export function exhaustDetails(style:string,pieces:EnginePiece[],length:number,rc:number,mount:Mount):EnginePiece[]{
  const id=reference(style);
  if(!id)return [];
  const data=installations[id],added:EnginePiece[]=[];
  const nozzleBase=pieces.find(p=>/primary-exhaust-duct|separate-core-nozzle|pw-primary-duct|rb-annular-mixer/.test(p.geometry.name));
  const offset=nozzleBase?.offset??new THREE.Vector3(1.5,0,0);
  const x=(s:number)=>s*mount.lengthK-mount.spinnerX;
  const r=(s:number)=>s*mount.radiusK;
  const add=(geometry:THREE.BufferGeometry,name:string,finish:Finish,unit:Unit="nozzle")=>{
    geometry.name=id+"-"+name;
    Object.assign(geometry.userData,{engineUnit:unit,apuFinish:finish});
    added.push({geometry,tone:finish==="iron"?"detailDark":"detailSteel",spin:null,offset:offset.clone()});
  };
  for(const {geometry:g} of pieces){
    const name=g.name;
    if(/rb-annular-mixer|rb-collector-stays/.test(name)){
      g.userData.engineUnit="mixer";
      g.userData.apuFinish=name.includes("stays")?"steel":"hot";
    } else if(/primary-exhaust-duct|separate-core-nozzle|exhaust-centrebody|centerbody-plug|rb-exhaust-cone|pw-primary-duct|pw-exhaust-case-struts/.test(name)){
      g.userData.engineUnit="nozzle";
      g.userData.apuFinish=/centrebody|centerbody|cone/.test(name)?"iron":"hot";
      // Keep specialized LEAP paint active in the standard engine view.
    }
  }

  const shell=(profile:Profile)=>nacelleShell(profile.map(([at,radius])=>[x(at),r(radius)]),1,1);
  const [joint,ri,ro]=data.inlet,[end,inner,outer]=data.lip;
  const collarR=ri+(ro-ri)*.74;
  add(shell([[joint-.020,ri+.001],[joint-.024,collarR-.004],[joint-.011,collarR],
    [joint+.021,collarR],[joint+.028,collarR-.007],[joint+.025,ri+.001],[joint-.020,ri+.001]]),
    "exhaust-spigot-collar","alloy");
  add(batch([sealRing(x(joint-.009),0,0,r(collarR-.002),r(.0026)),
    sealRing(x(joint+.018),0,0,r(collarR-.002),r(.0026))]),"spigot-seals","iron");
  const bolts=[],washers=[];
  for(let i=0;i<data.fasteners;i++){
    const a=2*Math.PI*(i+.5)/data.fasteners;
    const at=(s:number)=>radialPoint(x(s),0,0,r(ri+(ro-ri)*.50),a);
    bolts.push(axle(at(joint-.040),at(joint-.020),r(.006),r(.006),6));
    washers.push(axle(at(joint-.024),at(joint-.019),r(.008),r(.008),12));
  }
  add(batch(bolts),"spigot-fasteners","steel");
  add(batch(washers),"spigot-lockwashers","iron");

  // A thin formed return follows the existing inner contour. The aft-most
  // station is inset, preserving both the model's silhouette and open area.
  add(shell([[end-.049,section(data.wall,end-.049)-.002],[end-.023,inner+.002],
    [end-.004,inner+.004],[end-.004,Math.min(outer-.009,inner+.012)],
    [end-.032,inner+.011],[end-.049,section(data.wall,end-.049)+.004]]),
    "formed-nozzle-return","hot");
  const seams=[];
  for(const [at,radius] of data.wall.slice(1,-1)){
    seams.push(sealRing(x(at),0,0,r(radius-.001),r(.0027)));
  }
  if(seams.length) add(batch(seams),"nozzle-liner-seams","iron");
  if(data.plug){
    const [station,radius]=data.plug;
    add(shell([[station-.018,radius-.006],[station-.017,radius+.007],
      [station+.005,radius+.009],[station+.017,radius-.001],[station-.018,radius-.006]]),
      "centerbody-support-joint","steel");
  }
  if(id==="rb211"){
    // The thin splitter edge and its forward stiffener remain ahead of
    // the common exit. Neither spans the bypass or core annulus.
    // Collector stays terminate on the inner bypass lining in the installed
    // nacelle. Keep the annular bearing surface in the isolated mixer too.
    add(shell([[3.82,1.021],[4.04,.988],[4.50,.905],[4.50,.899],
      [4.04,.982],[3.82,1.015],[3.82,1.021]]),"collector-support","iron","mixer");
    const tip=x(4.44);
    const aftRadius=r(.50);
    add(nacelleShell([[tip-.043*mount.lengthK,aftRadius+r(.006)],[tip,aftRadius],
      [tip+.008*mount.lengthK,aftRadius-r(.004)],[tip+.004*mount.lengthK,aftRadius-r(.011)],
      [tip-.035*mount.lengthK,aftRadius-r(.007)],[tip-.043*mount.lengthK,aftRadius+r(.006)]],1,1),
      "buried-annular-splitter-edge","hot","mixer");
    add(batch([sealRing(x(4.35),0,0,r(.514),r(.004)),
      sealRing(x(4.365),0,0,r(.513),r(.003))]),"splitter-stiffening-bands","steel","mixer");
  }
  if(id==="leap1a"){
    // The plug ventilation tube is a separate open termination in the
    // reference, not a feature of the 1B installation assumed here.
    const station=end-.032;
    add(shell([[station-.085,.027],[station-.006,.020],[station,.016],[station,.010],
      [station-.012,.010],[station-.085,.018],[station-.085,.027]]),"plug-ventilation-termination","iron");
  }
  if(id==="pw2037"){
    // The published PW exhaust case has 15 radial struts already present.
    // These are attachment bosses on the prescribed inner side; new
    // radial members would duplicate the existing aerodynamic stays.
    const bosses=[];
    const station=3.91,turbineExit=(.86*length+mount.spinnerX)/mount.lengthK;
    const profile:Profile=[[Math.min(turbineExit,3.83),1.06*rc/mount.radiusK],[3.91,.65],[4.30,.705]];
    const onCase=(s:number,a:number)=>radialPoint(x(s),0,0,r(section(profile,s)-.004),a);
    for(let i=0;i<15;i++){
      const a=i*2*Math.PI/15;
      bosses.push(axle(onCase(station-.025,a),onCase(station+.029,a),r(.012),r(.009),10));
    }
    add(batch(bosses),"exhaust-case-strut-roots","iron");
  }
  return added;
}
