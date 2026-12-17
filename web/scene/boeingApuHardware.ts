import * as THREE from "three";
import { apuFlange } from "./apuFlange.ts";
import { axle, batch, bentLine, generatorAssembly, mountAssembly, roundedCase, vec, boltedCover, caseFittings, routedLine, sealRing, shellProfile, skinRoute, type AddApuHardware } from "./apuInstallationHardware.ts";

export type BoeingApuId = "85-129" | "131-9b" | "331-200er";

export const BOEING_APU_CORE = {
  "85-129": { radius: .279, length: .94, generatorOffset: -.09, generatorRadius: .112 },
  // Boeing 737 NG ATA 49 installation envelope 1.44 × .87 × .75 m,
  // accounting for generator, accessories and clearance around the case.
  "131-9b": { radius: .311, length: 1.04, generatorOffset: .17, generatorRadius: .122 },
  "331-200er": { radius: .365, length: 1.33, generatorOffset: -.235, generatorRadius: .149 },
} as const;

export function boeingApuHardware(id: BoeingApuId, max: boolean, x: number, y: number, add: AddApuHardware) {
  const { radius: r, length: l, generatorOffset: gz, generatorRadius: gr } = BOEING_APU_CORE[id];
  const classic = id==="85-129", wide = id==="331-200er";
  const core=(sections:[number,number][])=>shellProfile(x,y,0,sections.map(([a,b])=>[a*l,b*r]));
  const front=x-l*.52,gearX=front-(wide?.145:.11);
  const forwardRadius=classic?.89:.96,hotRadius=wide?1.04:.91;
  add(core([[-.50,forwardRadius-.06],[-.484,forwardRadius],[-.453,forwardRadius+.015],[-.43,forwardRadius-.006],
    [-.366,forwardRadius-.011],[-.311,.985],[-.292,1.005],[-.237,1.006],[-.218,.979],[-.13,1]]),
    "compressor-case","compressor-case","detailPanel","alloy");
  add(core([[-.13,1],[-.104,1.019],[-.054,wide?1.028:1.003],[-.016,wide?1.057:1.025],
    [.035,wide?1.055:1.012],[.074,wide?1.047:.967],[.116,hotRadius+.009],[.14,hotRadius]]),
    classic?"diffuser-case":"load-compressor",classic?"diffuser-case":"load-compressor","detailSteel","iron");
  add(core([[.14,hotRadius],[.157,hotRadius+.012],[.187,hotRadius+.009],[.201,hotRadius-.017],
    [.248,.872],[.29,.814],[.319,.759],[.339,.722],[.357,.704],[.37,.70]]),"hot-section","turbine-case","detailSteel","hot");
  add(core([[.37,.70],[.386,.708],[.413,.685],[.451,.638],[.488,.619],[.51,.615]]),
    "exhaust-transition","exhaust-transition","detailDark","hot");
  const jacketRibs=[];
  for(let i=0;i<(classic?9:14);i++){
    const a=2*Math.PI*i/(classic?9:14);
    jacketRibs.push(bentLine(skinRoute(x,y,0,[[.158*l,(hotRadius+.012)*r,a],[.20*l,(hotRadius-.009)*r,a],
      [.248*l,.88*r,a],[.31*l,.79*r,a],[.35*l,.73*r,a]]),.004));
  }
  add(batch(jacketRibs),"turbine-jacket-ribs","turbine-jacket-ribs","detailSteel","iron");
  const fittingClock=[.32,1.21,2.77,4.27,5.51];
  caseFittings(add,"hot-case",x+l*.163,y,0,hotRadius*r,fittingClock);
  add(batch([sealRing(x-l*.421,y,0,r*(forwardRadius+.016)),sealRing(x+l*.205,y,0,r*(hotRadius+.007)),
    sealRing(x+l*.477,y,0,r*.641)]),"case-seams","case-seams","detailDark","iron");

  const gears = [
    roundedCase(gearX,y-.024,0,wide?.245:.207,r*1.55,wide?.59:.50),
    axle(vec(gearX-.12,y-.04,gz),vec(front,y-.04,gz),gr*1.10),
    axle(vec(gearX-.095,y+r*.17,-gz*.76),vec(front,y+r*.17,-gz*.76),r*.33),
  ];
  add(batch(gears),"accessory-gearbox","accessory-gearbox","detailPanel","alloy");
  add(roundedCase(gearX,y-r*.68,0,.197,.054,wide?.51:.43,.015),"gearbox-sump-cover","gearbox-sump-cover","detailPanel","iron");
  boltedCover(add,"gearbox-deck",vec(gearX,y+r*.73,0),.145,wide?.45:.365);
  const relief=[];
  for(const side of [-1,1]) for(let i=0;i<5;i++){
    const z=side*(wide?.286:.243),dy=-r*.51+i*r*.24;
    relief.push(axle(vec(gearX-.078,y+dy,z),vec(gearX+.067,y+dy+r*.17,z+side*.007),.008,.005,8));
  }
  add(batch(relief),"gearbox-casting-webs","gearbox-casting-webs","detailSteel","iron");
  const generatorForward = wide ? .40 : classic ? .34 : .367;
  generatorAssembly(add,front-generatorForward,front+.105,y-.105,gz,gr,classic?"smooth":wide?"banded":"axial-fins");
  if(classic||wide){
    add(axle(vec(gearX-.15,y+.03,-gz),vec(front+.05,y+.03,-gz),wide?.081:.069),
      "starter","starter","detailPanel");
  } else {
    add(roundedCase(gearX+.02,y-.117,-gz,.150,.108,.122,.012),
      "scavenge-pump","oil-pump","detailPanel");
  }
  const splits=wide?[[-.45,.971],[-.13,1.04],[.13,1.075],[.35,.76]]
    : classic?[[-.45,.945],[-.15,1.015],[.29,.80]]:[[-.46,1],[-.13,1.035],[.15,.944],[.36,.74]];
  for(const [i,[at,factor]] of splits.entries())
    add(apuFlange(x+l*at,y,r*factor,.022),`case-flange-${i}`,"case-flange");

  const p=(u:number,v:number,w:number)=>vec(x+u,y+v,w);
  const oilZ=classic?.21:-.235;
  add(roundedCase(gearX+.065,y-r*.60,oilZ,.224,.146,.146,.021),"oil-sump","oil-accessory","detailPanel");
  add(axle(p(-.28,-.20,oilZ),p(-.28,-.33,oilZ),.043,.037),"oil-filter","oil-filter","detailDark");
  add(roundedCase(x-l*.30,y+.06,-oilZ,.165,.116,.13,.017),"fuel-control","fuel-accessory","detailDark");
  routedLine(add,"fuel-manifold","fuel-line",skinRoute(x,y,0,[
    [-.39*l,1.019*r,-1.34],[-.22*l,1.052*r,-1.32],[.052*l,1.10*r,-1.0],[.163*l,(hotRadius+.091)*r,-.773],
  ]),.008,"brass");
  // The return follows the side of the sump instead of crossing the core
  // from one lateral side of the aircraft to the other.
  const oilAngle=oilZ>0?2.36:-2.36;
  routedLine(add,"oil-return","oil-line",skinRoute(x,y,0,[
    [-.44*l,1.17*r,oilAngle],[-.20*l,1.075*r,oilAngle],[.09*l,1.10*r,oilAngle-.09],
    [.32*l,.83*r,oilAngle-.15],
  ]),.011,"steel");
  for(const [i,a] of [1.21,2.77,4.27].entries()){
    const trace=skinRoute(x,y,0,[[.164*l,(hotRadius+.08)*r,a],[.11*l,1.14*r,a],
      [-.086*l,1.13*r,a+.11],[-.28*l,1.10*r,a+.18]]);
    routedLine(add,`sensor-lead-${i}`,"routed-sensor-lead",trace,.0044,"dark");
  }

  const bleed = [p(-l*.09,.11,r*.84),p(-l*.15,.20,r*1.05),p(-l*.44,.28,r*1.13),p(-l*.84,.31,r*1.11)];
  routedLine(add,"bleed-duct","bleed-duct",bleed,wide?.071:.054,"steel",[]);
  add(axle(bleed[2],bleed[2].clone().lerp(bleed[3],.38),wide?.088:.066),"bleed-valve","bleed-valve","detailPanel");

  if (classic) {
    routedLine(add,"combustor-manifold","combustor-manifold",skinRoute(x,y,0,[[.26,.29,-.13],[.252,.31,.43],[.20,.325,.85],[-.09,.326,1.04]]),.014,"brass");
    add(axle(p(.18,.16,-.24),p(.23,.282,-.31),.033,.043),"igniter","igniter","detailPanel");
  } else if (wide) {
    const cooler=p(-l*.49,.25,-.25);
    add(roundedCase(cooler.x,cooler.y,cooler.z,.243,.145,.176,.010),"oil-cooler","oil-cooler","detailPanel");
    add(batch(Array.from({length:8},(_,i)=>roundedCase(cooler.x-.103+i*.029,cooler.y+.073,cooler.z,.012,.017,.155,.003))),
      "oil-cooler-fins","oil-cooler-fins");
    routedLine(add,"cooling-fan-duct","cooling-fan-duct",[p(-.66,.25,-.27),p(-.45,.30,-.34),p(-.12,.30,-.30),p(.18,.27,-.27)],.039,"iron",[]);
    add(roundedCase(x+.22,y-.336,0,.26,.115,.22,.022),"drain-tank","drain-tank","detailDark");
    add(bentLine([p(.32,-.21,-.19),p(.32,-.28,-.25),p(.16,-.34,-.16),p(.12,-.33,-.07)],.009),"drain-collector","drain-line");
  } else {
    routedLine(add,"eductor-line","eductor-line",[p(-.49,.18,-.21),p(-.40,.26,-.31),p(-.03,.30,-.30),p(.27,.20,-.22)],.040,"iron",[]);
    add(roundedCase(x-.295,y+.237,-.176,.126,.104,.128,.012),"ignition-exciter","ignition-exciter","detailDark");
  }

  const stations=classic?[[-.35,-1],[-.35,1],[.32,1]]:[[-.44,-1],[-.44,1],[.34,1]];
  for(const [i,[u,side]] of stations.entries()){
    const lug=p(u*l,r*.42,side*r*.66),foot=p(u*l-.105,r+.143,side*(r+.10));
    mountAssembly(add,`mount-${i}`,lug,foot,wide||max);
    if(max&&i===2)
      add(roundedCase(foot.x,foot.y-.034,foot.z,.185,.036,.128,.010),"aft-mount-fire-guard","aft-mount-fire-guard","detailPanel");
  }
  return front-.032;
}
