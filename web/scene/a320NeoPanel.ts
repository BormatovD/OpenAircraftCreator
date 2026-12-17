import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DeckLegends } from "./a320DeckLettering.ts";
import { deckSurface } from "./flightDeckMesh.ts";

/**
 * A320-251N, dual DCDU installation. Relative stations read from the frontal
 * view of B-32P2, COMAC (1280 x 720). Each bank is rectified around the
 * centreline, then folded to meet the existing shell and pedestal. The
 * dimensions are proportional estimates, not Airbus manufacturing data.
 * https://www.planespotters.net/photo/1834518/b-32p2-china-southern-airlines-airbus-a320-251n
 * https://meilenoptimieren.com/swiss-airbus-a320-neo/ (cross-check only)
 * https://rosap.ntl.bts.gov/view/dot/77507/dot_77507_DS1.pdf#page=48 (EFIS)
 * https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/flight-deck/
 * No synthetic flight data, alerts, registrations or airline-specific plates.
 */
const unit = .00206;
const centre = 640;
const trim = "cockpitTrim", slate = "cockpitSlate", rim = "cockpitFace", rubber = "cockpitGrip";
const light = "cockpitMark", metal = "cockpitMetal", glass = "cockpitLCD";
type Point = [number, number, number];
type Pieces = THREE.BufferGeometry[];

function add(pieces: Pieces, part: THREE.BufferGeometry, tone: string) {
  part.userData.tone = tone;
  pieces.push(part);
}

// Local u grows to the right, v down, and d towards the crew. Place every
// switch, engraving and bezel relative to the same physical panel surface.
function panel(pieces: Pieces, u0: number, v0: number, anchor: THREE.Vector3, sweep = 0) {
  const pitch = .236;
  const right = new THREE.Vector3(-Math.sin(sweep), 0, -Math.cos(sweep));
  const up = new THREE.Vector3(-Math.cos(sweep)*Math.sin(pitch), Math.cos(pitch), Math.sin(sweep)*Math.sin(pitch));
  const normal = right.clone().cross(up);
  const matrix = new THREE.Matrix4().makeBasis(right, up, normal).scale(new THREE.Vector3(unit,unit,unit));
  const point = (u: number, v: number, d = 0) =>
    new THREE.Vector3(u-u0, v0-v, d).applyMatrix4(matrix).add(anchor);
  const mount = (g: THREE.BufferGeometry, tone: string, u: number, v: number, d: number) => {
    const p = point(u,v,d);
    add(pieces, g.applyMatrix4(matrix).translate(p.x,p.y,p.z), tone);
  };
  function block(tone: string, u: number, v: number, w: number, h: number, front: number, depth: number, radius = 0, angle = 0) {
    const g = radius ? new RoundedBoxGeometry(w,h,depth,1,radius) : new THREE.BoxGeometry(w,h,depth);
    mount(g.rotateZ(angle),tone,u,v,front-depth/2);
  }
  function disk(tone: string, u: number, v: number, r: number, front: number, depth: number, base = r, segments = 16) {
    const g = new THREE.CylinderGeometry(r,base,depth,segments).rotateX(Math.PI/2);
    mount(g,tone,u,v,front-depth/2);
  }
  const layers = new Map<number, DeckLegends>();
  function label(text: string, u: number, v: number, height = 2.2, d = 1) {
    if (!layers.has(d)) layers.set(d, new DeckLegends((x,y) => point(x,-y,d+.14).toArray() as Point));
    layers.get(d)!.add(text, u, -v-height/2, height, 0xd7dedc, .73);
  }
  function screw(u: number, v: number, d: number) {
    disk(metal,u,v,1.35,d+.54,.65,1.52,10);
    block(rubber,u,v,1.88,.34,d+.6,.1,0,.4);
  }
  function bezel(u: number, v: number, w: number, h: number, front: number, tone = trim) {
    block(tone,u,v,w,h,front,front+1,1.15);
    for (const x of [u-w/2+3,u+w/2-3]) for (const y of [v-h/2+3,v+h/2-3]) screw(x,y,front);
  }
  function screen(u: number, v: number, w: number, h: number, d: number) {
    block(rubber,u,v,w+2.6,h+2.6,d-.35,1.32,.48);
    block(glass,u,v,w,h,d,1,.41);
  }
  function knob(u: number, v: number, radius: number, tone = "cockpitGreyLight", d = 1, index = false) {
    disk(rim,u,v,radius+1.35,d+2,2);
    disk(trim,u,v,radius+.4,d+3,1.3);
    const depth = 1.65 * radius;
    disk(tone,u,v,radius*.86,d+depth+2,depth,radius,20);
    for (let j=0; j<14; j++) {
      const t = j*Math.PI/7;
      block(tone,u+Math.sin(t)*radius*.92,v+Math.cos(t)*radius*.92,.8,.93,d+depth+1,depth-1,0,t);
    }
    if (index) block(rubber,u,v-radius*.37,1.1,radius*.89,d+depth+2.2,.3);
  }
  function key(u: number, v: number, w: number, h: number, d: number, legend = "") {
    block(rubber,u,v,w,h,d+1.3,1.65,.55);
    block(rim,u,v,w-.95,h-.95,d+2.2,1.2,.35);
    if (legend) label(legend,u,v,Math.min(2.4,(w-2)*1.5/legend.length),d+2.2);
  }
  function flush() {
    for (const text of layers.values()) pieces.push(text.geometry());
  }
  const surface = (corners: Parameters<typeof deckSurface>[0], tone: string) => pieces.push(deckSurface(corners,tone));
  return {point,block,disk,screw,bezel,screen,knob,key,label,flush,surface};
}
type Panel = ReturnType<typeof panel>;

// Front-facing FCU detail and switch caps:
// https://forum.digikey.com/t/illuminated-push-buttons-on-the-airbus-a320/35521
function pushbutton(p: Panel, u: number, v: number, name: string, w = 10.1, h = 9.5) {
  p.key(u,v,w,h,1);
  p.block(rubber,u,v-h*.24,w*.62,1.55,3.38,.22);
  p.label(name,u,v+h*.145,Math.min(2.24,(w-1.6)*1.5/name.length),3.2);
}

function flightControl(p: Panel) {
  const {bezel,label,block,disk,screen,screw} = p;
  bezel(640,232,169,56,1,slate);
  screen(601,214.5,68,12.4,2.4);
  screen(677.5,214.5,73.6,12.4,2.4);
  for (const x of [622,653]) block(light,x,241, .42,30,1.13,.18);
  for (const x of [592,690]) screw(x,255,1);
  // Four distinct grips. The knurled section is narrower than its base,
  // with an arrow on heading and a concentric increment ring on altitude.
  for (const x of [578,608,666,702]) {
    disk(metal,x,237,8.0,2,1.25,8.4,24);
    disk(x === 666 ? rubber : trim,x,237,6.6,3,1.5,7.3,24);
    disk(metal,x,237,4.0,11.4,8.5,5.6);
    const radius = x === 578 || x === 702 ? 4.7 : 6.0;
    disk("cockpitGreyLight",x,237,radius,17,6,radius,24);
    for (let j=0; j<16; j++) {
      const t = j*Math.PI/8;
      block("cockpitGreyLight",x+Math.sin(t)*radius,237+Math.cos(t)*radius,.88,1,16.9,5.8,0,t);
    }
    if (x === 608) {
      block(trim,x-2.2,237,.45,6.5,17.2,.3);
      for (const sign of [-1,1]) block(trim,x+.24,237+1.6*sign,6.05,.48,17.2,.3,0,.57*sign);
    } else if (x !== 666) disk(metal,x,237,radius-.84,17.2,.35);
  }
  label("100",661,226.6,2.15);
  label("1000",671.5,226.6,2.15);
  label("UP",702,226,2.1);
  label("DN",702,247,2.1);
  for (const [j,line] of ["PUSH","TO","LEVEL","OFF"].entries()) label(line,715.5,232.2+j*3,2);
  for (const u of [562.8,637.5,684]) {
    disk(metal,u,229,4.1,2,1);
    disk(rubber,u,229,3.4,3.1,1.3);
  }
  label("SPD",562.8,236,2.1);
  label("MACH",562.8,239,2.1);
  label("HDG",629.3,227.5,2);
  label("TRK",629.3,230.5,2);
  label("V/S",646,227.5,2);
  label("FPA",646,230.5,2);
  label("METRIC",684,236,2);
  label("ALT",684,239,2);
  for (const [u,v,name] of [[608,253,"LOC"],[630.5,239.8,"AP 1"],[644.5,239.8,"AP 2"],
    [637.5,252,"A/THR"],[666,253,"EXPED"],[702,253,"APPR"]] as const) {
    pushbutton(p,u,v,name);
  }
}

function efis(p: Panel, captain: boolean) {
  const {bezel,label,screen,knob,disk,block} = p;
  // On the FO panel the baro, LS/FD and five filter keys are reversed.
  // Range is inboard on both sides. ADF/VOR selectors remain 1, 2 left to right.
  const x = (u: number) => captain ? u : 2*centre-u;
  const baro = x(476);
  const mode = x(508);
  const range = x(538);
  bezel(x(506.5),232,96,56,1,slate);
  screen(baro,216,22,10,2.45);
  label("IN HG",baro-7.5,225,2);
  label("HPA",baro+7.5,225,2);
  disk(rim,baro,235,8.1,3,2);
  disk(rubber,baro,235,4.3,11,8);
  knob(baro,235,5.1,"cockpitGreyLight",9);
  label("PULL",baro,233.7,1.85,19.5);
  label("STD",baro,236.6,1.85,19.5);
  pushbutton(p,x(471.5),251,"FD",9.6,8.6);
  pushbutton(p,x(483),251,"LS",9.6,8.6);
  for (const [i,name] of ["CSTR","WPT","VOR.D","NDB","ARPT"].entries()) {
    pushbutton(p,x(501+i*11),213,name,9.3,8.1);
  }
  block(light,x(491),241,.4,29,1.13,.18);
  label("ROSE",mode-8.5,222.3,1.9);
  for (const [u,names] of [[mode,["ILS","VOR","NAV","ARC","PLAN"]],[range,["10","20","40","80","160","320"]]] as const) {
    disk(metal,u,234,7.1,1.8,.9);
    disk(trim,u,234,6.3,6,4.4);
    block("cockpitGreyLight",u,234,5,12,12,6.2,1.25);
    block(rubber,u,231.7,.7,6,12.15,.22);
    for (const [j,name] of names.entries()) {
      const a = u === mode ? (j-2)*Math.PI/4 : (j-2)*Math.PI/4.5;
      label(name,u+Math.sin(a)*11.5,234-Math.cos(a)*11.8,1.94);
      block(light,u+Math.sin(a)*8.35,234-Math.cos(a)*8.35,.55,2,1.14,.18,0,-a);
    }
    const selector = u === mode ? x(509) : x(537);
    label(u === Math.min(range,mode) ? "1" : "2",selector,244.5,1.9);
    label("ADF",selector-8,250,1.95);
    label("VOR",selector+8,250,1.95);
    disk(rubber,selector,250,3.45,2,1.4);
    block(metal,selector,250,2.5,4.2,7,5.4,.7);
    label("OFF",selector,256,1.9);
  }
}

function warningPanel(p: Panel, side: number) {
  const {key,block,label,disk,screw} = p;
  const x = (distance: number) => centre-side*distance;
  for (const [v,legend] of [[225,"WARN"],[244,"CAUT"]] as const) {
    key(x(258),v,23,16,0);
    label("MASTER",x(258),v-2.7,2.35,2.2);
    label(legend,x(258),v+2.05,2.55,2.2);
  }
  label("CHRONO",x(198),214,2.15,0);
  disk(rubber,x(198),222,5.75,1,1.4);
  disk("cockpitGreyLight",x(198),222,4.25,4,3);
  block(rubber,x(198),243,18,16,2,2,.8);
  label("SIDE STICK PRIORITY",x(198),232,2,0);
  for (const dx of [223,314,381]) screw(x(dx),230+Math.max(0,dx-314)*.12,0);
  key(x(354),241,17,14,0);
  label("ATC",x(354),238.8,2.35,2.2);
  label("MSG",x(354),243.2,2.35,2.2);
}

// ECAM, ND and PFD use the same square bezel. The LCD is unlit. Only
// physical engravings appear even at the closest inspection distance.
function display(p: Panel, u: number, v: number) {
  p.bezel(u,v,96,95.7,4,slate);
  p.block(trim,u,v,89,89,5,1.2,.45);
  for (const sign of [-1,1]) p.block(metal,u+sign*44,v,1.5,81,5.3,.55);
  p.screen(u,v,83.5,83.5,6.2);
}

function standbyAndClock(p: Panel) {
  const {block,disk,label,key,knob,bezel,screen} = p;
  // ISIS at the upper left of the ECAM stack, and a blanking plate below.
  bezel(560,330,46,46,3,rim);
  screen(560,329,30,30,4.3);
  for (const y of [320,327,334,341]) key(541,y,4.8,4.7,3);
  key(579,320,4.5,5,3,"+");
  key(579,328,4.5,5,3,"-");
  key(550,348,7,4.5,3);
  key(560,348,7,4.5,3);
  knob(576,345,4.25,rubber,3);
  bezel(560,382,46,51,1.5,slate);
  // Clock, runway condition selector and DCDUs. Detail reference:
  // https://community.infiniteflight.com/t/flying-the-a320neo-full-cockpit-access/1101827
  block(trim,717,332,44,44,2,2.4,2);
  block(slate,717,332,43,43,3,2,1.6);
  block(rubber,717,332,26,36,3.8,1.5,.7);
  for (const [v,w,h] of [[321,17,5],[332,22,5.5],[344,17,5]]) screen(717,v,w,h,5.1);
  label("CHR",717,315.7,1.65,3.8);
  label("UTC",717,327,1.6,3.8);
  label("ET",717,348.6,1.65,3.8);
  for (const [u,name] of [[701,"RST"],[733,"CHR"]] as const) {
    disk("cockpitGreyLight",u,321,2.25,5,2);
    label(name,u,317,1.7,3);
  }
  disk("cockpitGreyLight",701,332,2.85,5.6,2.6);
  label("SET",701,327,1.5,3);
  label("DATE",701,336.5,1.72,3);
  for (const y of [332,344]) {
    disk(trim,733,y,2.7,3.5,.7);
    block(metal,733,y,2.25,4,6.3,3,.6);
  }
  label("ROW/ROP",752,316,2.2,0);
  label("WET",746,321,1.94,0);
  label("DRY",760,321,1.94,0);
  knob(752,330,6.3,"cockpitGreyLight",0,true);
  for (const x of [519,752]) {
    label("TERR ON ND",x,342,2.05,0);
    key(x,351,10.5,10,0);
  }
  for (const u of [548,732]) {
    bezel(u,434,74,43,3,slate);
    screen(u,434,41.5,33,4.45);
    for (const [x,items] of [[u-29,["BRT","DIM","MSG-","MSG+","-","-"]],
      [u+29,["PRINT","PGE-","PGE+","-","-"]]] as const) {
      // Left has a split brightness rocker above MSG. Right has PRINT.
      for (const [i,name] of items.entries()) {
        const y = items.length === 6 ? [420.8,425,430.6,435,441,447][i] : [422.5,429,434,441,447][i];
        key(x,y,7.8,i<items.length-2 ? 4.12 : 5,3);
        if (name === "-") block(light,x,y,5.55,.47,5.4,.28);
        else label(name,x,y,1.68,5.2);
      }
    }
  }
}

function undercarriage(p: Panel, out: Pieces) {
  const {label,bezel,block,key,disk} = p;
  bezel(731,286.5,73,42,1,slate);
  label("LDG GEAR",716,269.8,2.1);
  label("BRK FAN",751,269.8,2.1);
  label("AUTO BRK",716,288.4,2.1);
  block(light,731,285,64,.38,1.14,.18);
  block(light,739,276,.38,14,1.14,.18);
  block(light,739,296,.38,17,1.14,.18);
  for (const [i,name] of ["LO","MED","MAX"].entries()) {
    const x = 704+12*i;
    block(rubber,x,278,10.6,10.7,2.3,1.52,.46);
    block(rim,x,278,9.3,1.1,2.52,.32);
    label(name,x,293,2.05);
    key(x,300,10,9,1);
  }
  key(751,278,10.8,10.5,1);
  label("A/SKID &",748,288.4,2);
  label("N/W STRG",749,291.5,2);
  label("ON",759,295,1.8);
  disk(rubber,751,300,4,2,1.4);
  block(metal,751,297,3,7,9,7.5,.6);
  label("OFF",759,304,1.85,1);

  // The wheel-shaped lever handle projects out of a vertical slot.
  block(trim,710,383,30,54,1,1.45,1.25);
  block(slate,710,383,28.5,52.5,1.65,1.05,1);
  block(rubber,706,384,6,26,2,1.4,1);
  label("UP",717,363,2.2,1.65);
  label("DOWN",717,405,2.2,1.65);
  for (const sign of [-1,1]) {
    block(light,717,384+sign*10,.85,15,1.8,.22);
    for (const dx of [-1,1]) block(light,717+dx,384+sign*15.3,.7,4.2,1.8,.2,0,-sign*dx*.52);
  }
  const pivot = p.point(706,379,2);
  const handle = p.point(706,370,24);
  const axis = handle.clone().sub(pivot);
  const strut = new RoundedBoxGeometry(.008,.009,axis.length(),1,.0015);
  strut.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),axis.normalize()));
  add(out,strut.translate(...pivot.lerp(handle,.5).toArray()),metal);
  for (const offset of [-.0046,.0046]) {
    const at = handle;
    add(out, new THREE.CylinderGeometry(.0155,.0155,.0086,24).rotateX(Math.PI/2)
      .translate(at.x,at.y,at.z+offset),rubber);
  }
  disk(trim,745,390,19.5,2.1,2.6,20,8);
  disk(rubber,745,390,16.9,2.7,.74,17.9,36);
  label("ACCU",738,381,1.76,2.8);
  label("PRESS",752,381,1.76,2.8);
  label("BRAKES",745,401,1.9,2.8);
  label("PSI X 1000",745,403.5,1.5,2.8);
  // Three independent scales. Both lower needles rest at the inboard stop.
  for (const [u,v,zero,sweep,r] of [[745,379,2.27,-1.40,8.5],[736,396,0,-1.54,7],[754,396,Math.PI,1.54,7]]) {
    for (let j=0; j<=8; j++) {
      const a = zero+j*sweep/8;
      block(light,u+Math.cos(a)*r,v+Math.sin(a)*r,.39,j%2 ? .62 : 1.14,2.9,.25,0,Math.PI/2-a);
    }
    disk(rim,u,v,2.65,3,.35);
    block(light,u+Math.cos(zero)*r*.47,v+Math.sin(zero)*r*.47,r*.84,.58,3.3,.4,0,-zero);
  }
  label("0",738,385.5,1.75,2.8);
  label("4",752,385.5,1.75,2.8);
  for (const u of [736,754]) label("3",u,387,1.7,2.8);
}

function pilotBank(p: Panel, side: number) {
  const x = (distance: number) => centre-side*distance;
  const {block,knob,key,bezel,disk,label} = p;
  block(slate,x(291),334,308,151,0,38);
  // The speaker enclosure has a clipped upper corner beneath the visor.
  block(trim,x(494),318,117,112,-13,36);
  display(p,x(190),317);
  display(p,x(295),317);
  // 301VU/FO counterpart. The inner knob is ND on both sides.
  // https://i.sstatic.net/0k88uqDC.png
  bezel(x(390),316,70,94,1,slate);
  key(x(366),278,11,11,1);
  key(x(366),341,11,11,1);
  for (const v of [286,310,333]) block(light,x(390),v,66,.42,1.14,.2);
  for (const d of [379,401]) block(light,x(d),298,.42,22,1.14,.2);
  block(light,x(401),321,.42,21,1.14,.2);
  for (const [d,name] of [[368,"ND"],[412,"PFD"]] as const) {
    knob(x(d),298,5.75,"cockpitGreyLight",1,true);
    label(name,x(d),289.8,2.38);
    label("OFF",x(d)-7.4,305.6,1.93);
    label("BRT",x(d)+7.4,305.6,1.93);
  }
  label("PFD/ND",x(390),289,1.94);
  label("XFR",x(390),292,1.94);
  disk(rubber,x(390),299,4.6,2,1.5);
  disk(trim,x(390),299,2.85,5.2,3.5);
  label("LOUD SPEAKER",x(412),313,2.1);
  knob(x(412),322,5.75,"cockpitGreyLight",1,true);
  label("CONSOLE/FLOOR",x(390),313,2);
  disk(rubber,x(390),322,4.2,2,1.4);
  block(metal,x(390),324,2.5,6.6,8,6,.45);
  for (const [j,name] of ["BRT","DIM","OFF"].entries()) label(name,x(390)-8,316.8+j*5.45,1.94);
  // Upper lip, stowed sliding tray, and side speaker grille.
  for (const d of [388,189]) {
    block(trim,x(d),370,54,6,2,3,1);
    block(slate,x(d),370,52,4.5,3.2,1.5,.65);
    block(rubber,x(d),385,9,16,5.2,6,1.1);
    disk(metal,x(d),385,2.6,6.3,1.2);
  }
  block(rubber,x(288),385,199,10,3.1,3.35);
  block(rim,x(288),385,199,6,5.6,2.6,1.2);
  block(rim,x(290),405,274,20,13,14,2);
  block(rubber,x(290),410,106,28,21,14,4);
  block(rim,x(290),410,80,24,24,5,2);
  for (const d of [195,385]) {
    block(metal,x(d),402,65,11,14,2,.75);
    for (const v of [398,400,402,404,406]) block(trim,x(d),v,64,.55,14.4,.5);
  }
  block(slate,x(493),414,117,123,-1,35);
  const top = p.point(x(444),265,0);
  const base = p.point(x(506),352.5,0);
  p.surface([top,base,p.point(x(444),352.5,0),top],slate);
  p.surface([top,p.point(x(444),265,-13),p.point(x(506),352.5,-13),base],trim);
  disk(trim,x(481),397,31,2,4,34,8);
  disk(rubber,x(481),397,26,3,2,27,8);
  for (let j=-5; j<=5; j++) block(rim,x(481),397+4*j,2*Math.sqrt(586-16*j*j),1.2,3.9,1);
  knob(x(463),350,8.5,rubber,0,true);
  p.flush();
}

function footwell(out: Pieces, side: number) {
  const z = side*.60;
  add(out,new THREE.BoxGeometry(.185,.326,.761).translate(2.086,-.338,side*.686),trim);
  add(out,new RoundedBoxGeometry(.068,.26,.54,2,.016).rotateZ(.292).translate(2.166,-.354,z),rim);
  for (const dx of [-1,1]) {
    const pedalZ = z+dx*.17;
    add(out,new THREE.BoxGeometry(.063,.192,.14).rotateZ(.34).translate(2.216,-.313,pedalZ),metal);
    for (let j=-10; j<=10; j++) {
      add(out,new THREE.BoxGeometry(.003,.0022,.133).translate(2.247-.0031*j,-.302+.0088*j,pedalZ),trim);
    }
    const railZ = z+dx*.056;
    add(out,new RoundedBoxGeometry(.34,.114,.10,1,.009).translate(2.375,-.45,railZ),rim);
    add(out,new THREE.BoxGeometry(.323,.009,.083).translate(2.375,-.389,railZ),metal);
  }
}

export function a320NeoPanel(): Pieces {
  const pieces: Pieces = [];
  const main = panel(pieces,centre,458,new THREE.Vector3(2.30,-.155,0));
  main.block(slate,640,360.5,276,201,0,65);
  main.block(trim,640,511,271,100,-4,45);
  display(main,640,315);
  display(main,640,412);
  standbyAndClock(main);
  undercarriage(main,pieces);
  main.flush();

  const shield = panel(pieces,centre,262,main.point(centre,262,27));
  shield.block(trim,640,232,364,63,0,42);
  flightControl(shield);
  efis(shield,true);
  efis(shield,false);
  shield.flush();
  for (const side of [-1,1]) {
    const join = centre-side*138;
    const bank = panel(pieces,join,340,main.point(join,340),side*.145);
    pilotBank(bank,side);
    footwell(pieces,side);
    const start = centre-side*182;
    const edge = panel(pieces,start,262,shield.point(start,262),side*.13);
    const section = (distance: number, top: number) => {
      const u = centre-side*distance;
      const front = edge.point(u,top,0);
      return [
        new THREE.Vector3(1.86+.25*Math.abs(front.z),.314,front.z),
        edge.point(u,top-6,-10),front,edge.point(u,262),bank.point(u,261,-6),
      ];
    };
    const contour = [[182,201],[313,211],[455,226],[545,247]].map(([u,v]) => section(u,v));
    for (let j=1; j<contour.length; j++) {
      const a = contour[j-1], b = contour[j];
      for (let k=0; k<4; k++) pieces.push(deckSurface([a[k],a[k+1],b[k+1],b[k]], [rubber,rubber,trim,rim][k]));
    }
    warningPanel(edge,side);
    edge.flush();
    const end = contour[contour.length-1];
    pieces.push(deckSurface([end[0],end[1],end[2],end[3]],rim),deckSurface([end[0],end[3],end[4],end[0]],rim));
    const a = section(182,201);
    const mid = [new THREE.Vector3(1.86,.314,0),shield.point(640,195,-10),shield.point(640,201),shield.point(640,262),main.point(640,261,-6)];
    for (const k of [0,1,3]) pieces.push(deckSurface([mid[k],mid[k+1],a[k+1],a[k]],rubber));
  }
  return pieces;
}
