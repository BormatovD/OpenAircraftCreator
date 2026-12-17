import * as THREE from "three";
import { apuFlange } from "./apuFlange.ts";
import { axle, batch, bentLine, generatorAssembly, mountAssembly, roundedCase, vec, type AddApuHardware } from "./apuInstallationHardware.ts";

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
  const core=(a:number,b:number,r0:number,r1:number)=>axle(vec(x+l*a,y,0),vec(x+l*b,y,0),r*r0,r*r1,48);
  const front=x-l*.52,gearX=front-(wide?.145:.11);
  add(core(-.50,-.13,classic?.89:.96,1),"compressor-case","compressor-case","detailPanel");
  add(core(-.13,.14,1,wide?1.04:.91),classic?"diffuser-case":"load-compressor",
    classic?"diffuser-case":"load-compressor","detailSteel");
  add(core(.14,.37,wide?1.04:.91,.70),"hot-section","turbine-case");
  add(core(.37,.51,.70,.61),"exhaust-transition","exhaust-transition","detailDark");

  const gears = [
    roundedCase(gearX,y-.024,0,wide?.245:.207,r*1.55,wide?.59:.50),
    axle(vec(gearX-.12,y-.04,gz),vec(front,y-.04,gz),gr*1.10),
    axle(vec(gearX-.095,y+r*.17,-gz*.76),vec(front,y+r*.17,-gz*.76),r*.33),
  ];
  add(batch(gears),"accessory-gearbox","accessory-gearbox","detailPanel");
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
  add(bentLine([p(-l*.44,.085,-oilZ),p(-l*.24,.12,-r*.89),p(l*.08,.16,-r*.89),p(l*.23,.19,-r*.60)],.012),
    "fuel-manifold","fuel-line");
  add(bentLine([p(-l*.44,-.25,oilZ),p(-l*.20,-.26,oilZ),p(l*.05,-.21,r*.79),p(l*.31,-.17,r*.63)],.016),
    "oil-return","oil-line");
  const bleed = [p(-l*.09,.11,r*.84),p(-l*.15,.20,r*1.05),p(-l*.44,.28,r*1.13),p(-l*.84,.31,r*1.11)];
  add(bentLine(bleed,wide?.076:.058),"bleed-duct","bleed-duct");
  add(axle(bleed[2],bleed[2].clone().lerp(bleed[3],.38),wide?.088:.066),"bleed-valve","bleed-valve","detailPanel");

  if (classic) {
    add(bentLine([p(.26,.26,-.04),p(.26,.286,.19),p(.20,.24,.25),p(-.09,.21,.272)],.018),"combustor-manifold","combustor-manifold");
    add(axle(p(.18,.16,-.24),p(.23,.282,-.31),.033,.043),"igniter","igniter","detailPanel");
  } else if (wide) {
    const cooler=p(-l*.49,.25,-.25);
    add(roundedCase(cooler.x,cooler.y,cooler.z,.243,.145,.176,.010),"oil-cooler","oil-cooler","detailPanel");
    add(batch(Array.from({length:8},(_,i)=>roundedCase(cooler.x-.103+i*.029,cooler.y+.073,cooler.z,.012,.017,.155,.003))),
      "oil-cooler-fins","oil-cooler-fins");
    add(bentLine([p(-.66,.25,-.27),p(-.45,.30,-.34),p(-.12,.27,-.28),p(.18,.25,-.25)],.042),"cooling-fan-duct","cooling-fan-duct");
    add(roundedCase(x+.22,y-.336,0,.26,.115,.22,.022),"drain-tank","drain-tank","detailDark");
    add(bentLine([p(.32,-.21,-.19),p(.32,-.28,-.25),p(.16,-.34,-.16),p(.12,-.33,-.07)],.009),"drain-collector","drain-line");
  } else {
    add(bentLine([p(-.49,.18,-.21),p(-.40,.26,-.31),p(-.03,.30,-.30),p(.27,.20,-.22)],.046),
      "eductor-line","eductor-line");
    add(roundedCase(x-.295,y+.237,-.176,.126,.104,.128,.012),"ignition-exciter","ignition-exciter","detailDark");
  }

  const stations=classic?[[-.35,-1],[-.35,1],[.32,1]]:[[-.44,-1],[-.44,1],[.34,1]];
  for(const [i,[u,side]] of stations.entries()){
    const lug=p(u*l,r*.42,side*r*.66),foot=p(u*l-.105,r+.143,side*(r+.10));
    mountAssembly(add,`mount-${i}`,lug,foot,wide||max);
    if(max&&i===2)
      add(roundedCase(foot.x,foot.y-.034,foot.z,.185,.036,.128,.010),"aft-mount-fire-guard","aft-mount-fire-guard","detailPanel");
  }
  return gearX;
}
