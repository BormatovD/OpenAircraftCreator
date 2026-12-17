// Инженерные геометрические представления внутренних агрегатов.
// Эти детали — ТОЛЬКО визуальный уровень ATA-узлов massTree. Ни масса, ни баланс
// мощности, ни расчёт топлива здесь не задаются. Общая схема размещения —
// приближённая, а не маршрутная карта проводки конкретного серийного борта.
// Геометрии используют абсолютные координаты сцены (м); принадлежность системе
// остаётся у родительского Part. Объединяем детали по цвету/борту ради FPS.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { SurfaceShape } from "./shapes.ts";
import { surfacePoint } from "./shapes.ts";

export type DetailTone = "detailSteel" | "detailDark" | "detailPanel" | "detailHydraulic" | "detailFuel" | "detailElectrical" | "detailAir"
  | "detailSeatFabric" | "detailSeatAccent";
export type Piece = THREE.BufferGeometry;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x,y,z);
const tagged = <T extends Piece>(g: T, tone: DetailTone, side: -1 | 0 | 1 = 0): T => {
  g.userData.tone = tone;
  g.userData.side = side;
  return g;
};
const box = (a: THREE.Vector3, size: THREE.Vector3, tone: DetailTone, side: -1 | 0 | 1 = 0): Piece => {
  const g = new THREE.BoxGeometry(size.x, size.y, size.z);
  g.translate(a.x, a.y, a.z);
  return tagged(g, tone, side);
};
/** Cabinet and equipment housings: machined rounded edge, not a single sharp cube. */
const housing = (p: THREE.Vector3, size: THREE.Vector3, tone: DetailTone, side: -1 | 0 | 1 = 0): Piece => {
  const radius = Math.max(.006, Math.min(.045, size.x*.10, size.y*.22, size.z*.10));
  const g = new RoundedBoxGeometry(size.x, size.y, size.z, 2, radius);
  g.translate(p.x,p.y,p.z);
  return tagged(g,tone,side);
};
/** Dial / inspection window faces outward on ±z. */
const gauge = (x:number,y:number,z:number,sd:-1|1):Piece[] => {
  const rim=new THREE.CylinderGeometry(.075,.075,.018,20);
  rim.rotateX(Math.PI/2); rim.translate(x,y,z); tagged(rim,"detailSteel",sd);
  const face=new THREE.CylinderGeometry(.055,.055,.021,20);
  face.rotateX(Math.PI/2); face.translate(x,y,z+sd*.016); tagged(face,"detailDark",sd);
  return [rim,face];
};
const sphere = (p: THREE.Vector3, size: THREE.Vector3, tone: DetailTone, side: -1 | 0 | 1 = 0): Piece => {
  const g = new THREE.SphereGeometry(1, 14, 10);
  g.scale(size.x,size.y,size.z);
  g.translate(p.x,p.y,p.z);
  return tagged(g,tone,side);
};
const cylinder = (a: THREE.Vector3, b: THREE.Vector3, radius: number, tone: DetailTone, side: -1 | 0 | 1 = 0, radial = 12): Piece => {
  const distance = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(radius,radius,Math.max(distance,0.001),radial);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(v(0,1,0),b.clone().sub(a).normalize()),
  ));
  const p=a.clone().add(b).multiplyScalar(.5);
  g.translate(p.x,p.y,p.z);
  return tagged(g,tone,side);
};
const pipe = (points: THREE.Vector3[], r: number, tone: DetailTone, side: -1 | 0 | 1 = 0): Piece => {
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  return tagged(new THREE.TubeGeometry(curve,Math.max(10,points.length*7),r,7,false),tone,side);
};
const ringX = (x:number,y:number,z:number,r:number,thick:number,tone:DetailTone,side:-1|0|1=0): Piece => {
  const g = new THREE.TorusGeometry(r,thick,7,20);
  g.rotateY(Math.PI/2); g.translate(x,y,z); return tagged(g,tone,side);
};

/** Свести сотни мелких корпусов/винтов к небольшому числу DrawCalls. */
export function compactDetails(geoms: Piece[], keepIndices = false): Piece[] {
  const groups = new Map<string, Piece[]>();
  for (const g of geoms) {
    const key = `${g.userData.tone || "detailSteel"}:${g.userData.side || 0}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(g);
  }
  const out: Piece[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) { out.push(group[0]); continue; }
    // BufferGeometryUtils needs matching index modes. Cabin seats can share their
    // indexed vertices, while the other parts keep the existing triangle layout.
    const indexed = keepIndices && group.every(g => g.index);
    const input = indexed ? group : group.map(g => g.index ? g.toNonIndexed() : g);
    const merged = mergeGeometries(input, false);
    if (!indexed) for (let i = 0; i < input.length; i++) {
      if (input[i] !== group[i]) input[i].dispose();
    }
    if (!merged) { out.push(...group); continue; }
    merged.userData = { ...group[0].userData };
    for (const g of group) g.dispose();
    out.push(merged);
  }
  return out;
}

/** Узлы следующего уровня LOD: вся детализация остаётся визуальной, не добавляя массу. */
const bolt = (p: THREE.Vector3, tone: DetailTone = "detailSteel", side: -1 | 0 | 1 = 0): Piece => {
  const g = new THREE.CylinderGeometry(0.021, 0.024, 0.018, 6);
  g.rotateX(Math.PI / 2);
  g.translate(p.x, p.y, p.z);
  return tagged(g, tone, side);
};
const flangeX = (x: number, y: number, z: number, radius: number, tone: DetailTone, side: -1 | 0 | 1 = 0): Piece => {
  const g = new THREE.CylinderGeometry(radius, radius, 0.042, 24);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return tagged(g, tone, side);
};

/** ATA 34: радиоблоки с направляющими, заменяемыми кассетами, вентиляцией и разъёмами. */
export function avionicsRack(x: number): Piece[] {
  const out:Piece[] = [];
  out.push(box(v(x+0.73,-1.12,0),v(1.5,.075,1.5),"detailDark"));
  for (const sd of [-1,1] as const) {
    // Открытый профиль каркаса вместо сплошной стенки: кассеты видны при разборке.
    for (const dx of [.04,1.43])
      out.push(box(v(x+dx,-.78,sd*.78),v(.055,.70,.064),"detailSteel"));
    for (const yy of [-1.11,-.45])
      out.push(box(v(x+.73,yy,sd*.78),v(1.5,.046,.06),"detailSteel"));
    for (let col=0;col<3;col++) {
      const z=sd*(.17+col*.22);
      const unitX=x+.45+(col%2)*.22;
      out.push(housing(v(unitX,-.78,z),v(.45,.40,.18),"detailPanel"));
      // Seat the removable unit on the shelf and return the rear loom
      // to the cable tray. Connector positions are illustrative.
      for(const dz of [-.067,.067]){
        out.push(box(v(unitX,-1.03,z+dz),v(.53,.105,.017),"detailSteel"));
        out.push(box(v(unitX,-.985,z+dz),v(.53,.015,.04),"detailDark"));
      }
      out.push(pipe([v(unitX+.22,-.79,z),v(unitX+.31,-.79,z),
        v(x+1.15,-.93+.09*col,z),v(x+1.33,-.94+.10*col,sd*.61)],.014,"detailElectrical"));
      for(const dx of [.22,.252])out.push(cylinder(v(unitX+dx,-.79,z),
        v(unitX+dx+.022,-.79,z),.028,"detailSteel",0,8));
      // Блоки охлаждения (щели) и ручки съёмной аппаратуры.
      for (let i=0;i<4;i++)
        out.push(box(v(unitX-.14+i*.075,-.67,z+sd*.095),v(.035,.022,.012),"detailDark"));
      out.push(cylinder(v(unitX+.19,-.84,z+sd*.09),v(unitX+.19,-.68,z+sd*.09),.015,"detailSteel"));
      // Съёмная кассета: направляющие, фиксирующие винты и разъёмный блок.
      for (const dy of [-.19, .19]) out.push(box(v(unitX,-.78+dy,z+sd*.096),v(.47,.019,.026),"detailSteel"));
      out.push(box(v(unitX-.16,-.78,z+sd*.12),v(.055,.25,.022),"detailDark"));
      for (const dy of [-.13,.13]) out.push(bolt(v(unitX+.21,-.78+dy,z+sd*.121),"detailSteel"));
      out.push(cylinder(v(unitX+.18,-.98,z+sd*.08),v(unitX+.18,-1.04,z+sd*.22),.024,"detailElectrical"));
      // Выдвижная рукоятка ЛРУ и блок многоконтактных разъёмов сзади.
      out.push(cylinder(v(unitX-.11,-.88,z+sd*.117),v(unitX+.11,-.88,z+sd*.117),.014,"detailSteel"));
      for (const ix of [-.13,-.08,-.03,.02])
        out.push(cylinder(v(unitX+ix,-.94,z-sd*.09),v(unitX+ix,-.94,z-sd*.14),.012,"detailElectrical"));
    }
  }
  out.push(pipe([v(x+.5,-1.02,-.67),v(x+.1,-1.16,-.63),v(x+.07,-1.22,-.25)],.033,"detailElectrical"));
  // Вертикальные кабельные лотки и маркированные соединения двух стоек.
  for (const sd of [-1,1] as const) {
    out.push(box(v(x+1.33,-.78,sd*.61),v(.08,.59,.085),"detailDark"));
    for (let y=-1.03;y<-.50;y+=.12)
      out.push(box(v(x+1.33,y,sd*.665),v(.068,.025,.012),"detailSteel"));
  }
  return compactDetails(out);
}

/** ATA 31: приборная консоль со стеклянными индикаторами и крепежом. */
export function instrumentPanel(x:number): Piece[] {
  const out:Piece[] = [box(v(x+.22,.14,0),v(.46,.53,1.55),"detailDark")];
  for(const z of [-.49,0,.49]) {
    out.push(box(v(x-.018,.18,z),v(.020,.30,.37),"detailPanel"));
    out.push(box(v(x-.031,.18,z),v(.008,.25,.29),"detailElectrical"));
    for(const dz of [-.16,.16]) out.push(ringX(x-.04,-.035,z+dz,.023,.007,"detailSteel"));
  }
  return compactDetails(out);
}

/** ATA 24: силовой распределительный шкаф с выпрямителями, разъёмами и охлаждением. */
export function electricalBay(x:number): Piece[] {
  const out:Piece[]=[box(v(x+.68,-1.39,0),v(1.34,.53,1.20),"detailDark")];
  for(let i=0;i<3;i++) {
    const z=-.35+i*.35;
    out.push(box(v(x+.68,-1.09,z),v(.95,.075,.29),"detailSteel"));
    out.push(housing(v(x+.67,-1.00,z),v(.64,.12,.23),"detailPanel"));
    for(let j=0;j<4;j++)
      out.push(box(v(x+.38+j*.19,-.986,z+.124),v(.12,.035,.018),"detailDark"));
    out.push(pipe([v(x+.16,-1.24,z),v(x+.07,-1.39,z),v(x+.16,-1.56,z+.12)],.018,"detailElectrical"));
    // Terminate the feeder on the outer face instead of burying it in the cabinet.
    for(const dy of [-1.25,-1.52]){
      out.push(cylinder(v(x-.045,dy,z),v(x+.02,dy,z),.048,"detailSteel",0,8));
      out.push(ringX(x-.04,dy,z,.038,.007,"detailDark"));
    }
    out.push(pipe([v(x-.04,-1.25,z),v(x-.14,-1.30,z),v(x-.14,-1.48,z),v(x-.04,-1.52,z)],.018,"detailElectrical"));
    // Контакторы и сборные шины с изоляторами.
    for (const dx of [.33,.55,.77,.99]) {
      out.push(cylinder(v(x+dx,-1.0,z-.095),v(x+dx,-.89,z-.095),.028,"detailElectrical"));
      out.push(bolt(v(x+dx,-.89,z+.02),"detailSteel"));
    }
    out.push(box(v(x+.7,-1.15,z+.145),v(.87,.037,.035),"detailElectrical"));
    // Клеммная колодка и ряды охлаждающих рёбер выпрямителя.
    for (let k=0;k<5;k++) {
      out.push(box(v(x+.48+k*.10,-.93,z-.10),v(.022,.10,.16),"detailSteel"));
      out.push(cylinder(v(x+.33+k*.15,-1.04,z+.14),v(x+.33+k*.15,-1.04,z+.20),.014,"detailElectrical"));
    }
  }
  for(const z of [-.57,.57]) out.push(box(v(x+.68,-1.52,z),v(1.5,.045,.04),"detailSteel"));
  return compactDetails(out);
}

/** ATA 29: гидравлическая насосная станция, аккумулирующие баллоны и линии к шасси. */
export function hydraulicBay(x:number): Piece[] {
  const out:Piece[]=[housing(v(x+.7,-1.56,0),v(1.45,.07,1.42),"detailSteel")];
  for(const sd of [-1,1] as const) {
    const z=sd*.43;
    // Насос с электродвигателем и кольцами корпуса.
    out.push(cylinder(v(x+.20,-1.36,z),v(x+.74,-1.36,z),.17,"detailHydraulic"));
    for(const dx of [.2,.50,.74]) out.push(ringX(x+dx,-1.36,z,.17,.024,"detailSteel"));
    out.push(sphere(v(x+1.08,-1.29,z),v(.19,.27,.19),"detailHydraulic"));
    out.push(box(v(x+1.07,-1.58,z),v(.38,.08,.31),"detailDark"));
    // Accumulator saddle, retaining strap and the end cover tie bolts.
    for(const dz of [-.15,.15]){
      out.push(housing(v(x+1.08,-1.435,z+dz),v(.105,.22,.038),"detailSteel"));
      out.push(bolt(v(x+1.08,-1.50,z+dz+sd*.021),"detailDark"));
    }
    const band=new THREE.CylinderGeometry(.194,.194,.036,36,1,true);
    out.push(tagged(band.translate(x+1.08,-1.29,z),"detailSteel"));
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,dy=.18*Math.sin(a),dz=.18*Math.cos(a);
      out.push(cylinder(v(x+.155,-1.36+dy,z+dz),v(x+.22,-1.36+dy,z+dz),.011,"detailDark",0,6));
    }
    // Газовый аккумулятор: металлическая горловина и сервисный штуцер.
    out.push(cylinder(v(x+1.08,-1.02,z),v(x+1.08,-.91,z),.048,"detailSteel"));
    out.push(cylinder(v(x+1.08,-.91,z),v(x+1.08,-.85,z),.021,"detailDark"));
    out.push(pipe([v(x+.73,-1.36,z),v(x+.84,-1.18,z),v(x+1.08,-1.18,z)],.034,"detailHydraulic"));
    out.push(pipe([v(x+1.08,-1.43,z),v(x+1.34,-1.48,sd*.75),v(x+1.60,-1.49,sd*.8)],.024,"detailSteel"));
    out.push(flangeX(x+.19,-1.36,z,.197,"detailSteel"));
    out.push(flangeX(x+.75,-1.36,z,.197,"detailSteel"));
    // Клапанный коллектор с тремя золотниковыми крышками и шланговыми фитингами.
    out.push(box(v(x+.67,-1.12,z+sd*.22),v(.62,.16,.17),"detailDark"));
    for (const dx of [.43,.66,.89]) {
      out.push(cylinder(v(x+dx,-1.05,z+sd*.22),v(x+dx,-.91,z+sd*.22),.049,"detailSteel"));
      out.push(ringX(x+dx,-1.05,z+sd*.22,.065,.014,"detailHydraulic"));
    }
    out.push(pipe([v(x+.47,-1.12,z+sd*.22),v(x+.40,-1.30,z+sd*.31),v(x+.20,-1.34,z+sd*.27)],.021,"detailHydraulic"));
    out.push(box(v(x+1.12,-1.05,z),v(.24,.045,.24),"detailPanel"));
    // Манометр и обратная магистраль. Реальные позиции по бортам условные.
    out.push(...gauge(x+.94,-1.10,z+sd*.34,sd));
    out.push(pipe([v(x+1.04,-1.12,z+sd*.25),v(x+1.31,-1.22,z+sd*.32),v(x+1.36,-1.48,z+sd*.42)],.020,"detailHydraulic"));
    for (const dx of [.33,.47,.60,.73])
      out.push(box(v(x+dx,-1.39,z+sd*.19),v(.025,.31,.021),"detailSteel"));
  }
  return compactDetails(out);
}

/** ATA 21: два ECS packs: теплообменники, торцевые коллекторы, воздуховоды и крепёж. */
export function airConditioningPacks(x:number): Piece[] {
  const out:Piece[]=[];
  for(const sd of [-1,1] as const) {
    const z=sd*1.02;
    out.push(box(v(x+1.1,-1.72,z),v(2.3,.09,.82),"detailSteel",sd));
    out.push(cylinder(v(x+.28,-1.56,z),v(x+1.54,-1.56,z),.23,"detailAir",sd));
    for(let i=0;i<11;i++) out.push(box(v(x+.43+i*.1,-1.56,z),v(.035,.50,.50),"detailPanel",sd));
    out.push(cylinder(v(x+1.66,-1.56,z),v(x+2.1,-1.56,z),.20,"detailDark",sd));
    // Thin fins bridge the heavy frame plates. Keep the pack within
    // the existing external envelope, merged by material and side.
    for(let i=0;i<10;i++)for(let j=1;j<=4;j++)
      out.push(box(v(x+.445+i*.10+j*.014,-1.56,z),v(.004,.47,.47),"detailSteel",sd));
    for(const dz of [-.23,.23])for(const dy of [-.225,.225]){
      out.push(cylinder(v(x+.39,-1.56+dy,z+dz),v(x+1.48,-1.56+dy,z+dz),.012,"detailDark",sd));
      out.push(cylinder(v(x+.38,-1.56+dy,z+dz),v(x+.416,-1.56+dy,z+dz),.021,"detailSteel",sd,6));
    }
    // Повторяющиеся пластины теплообменника и крепёжный хомут турбохолодильника.
    for (let j=0;j<7;j++) {
      out.push(box(v(x+.38+j*.18,-1.29,z),v(.042,.044,.52),"detailDark",sd));
    }
    out.push(box(v(x+1.84,-1.55,z),v(.12,.47,.49),"detailSteel",sd));
    // Концевые фланцы, датчики и кронштейны теплообменника.
    for (const dx of [.32,1.52,1.67,2.1]) out.push(flangeX(x+dx,-1.56,z,.27,"detailSteel",sd));
    for (const dx of [.52,1.27,1.88]) {
      out.push(box(v(x+dx,-1.86,z),v(.13,.18,.52),"detailDark",sd));
      out.push(bolt(v(x+dx,-1.93,z+.28),"detailSteel",sd));
    }
    out.push(pipe([v(x+.22,-1.56,z),v(x+.05,-1.35,z),v(x+.3,-1.12,sd*.6)],.075,"detailAir",sd));
    out.push(pipe([v(x+2.0,-1.55,z),v(x+2.35,-1.38,z),v(x+2.55,-1.22,sd*.6)],.066,"detailAir",sd));
    out.push(housing(v(x+2.23,-1.78,z),v(.27,.20,.31),"detailPanel",sd));
  }
  return compactDetails(out);
}

/** ATA 28: по одной условной ветви подачи в каждой полуконсоли.
 *  Позиции следуют за текущей формой крыла, а не фиксированы по координатам A320. */
export function fuelDetails(
  wing: (side: 1|-1)=>SurfaceShape,
  xRoot:number,
  fitPumps=false,
): Piece[] {
  const out:Piece[]=[];
  for(const sd of [-1,1] as const) {
    const sh=wing(sd);
    const mid=(u:number, chord:number)=>surfacePoint(sh,u,chord,true).add(surfacePoint(sh,u,chord,false)).multiplyScalar(.5);
    const line=[.14,.28,.43,.60,.76].map((u)=>mid(u,.36));
    out.push(pipe(line,.033,"detailFuel",sd));
    for(const u of [.22,.48,.68]) {
      const p=mid(u,.40);
      const a=surfacePoint(sh,u,.40,true);
      const b=surfacePoint(sh,u,.40,false);
      const height=Math.max(.08,Math.abs(a.y-b.y)*.63);
      // Перегородка внутри бака; не новый силовой элемент в дереве масс.
      // Схематическая перфорированная нервюра: не закрывает бак сплошным кубом.
      for(const dy of [-.32,0,.32]) {
        const yy=p.y+dy*height;
        out.push(box(v(p.x,yy,p.z),v(.44,.035,.05),"detailPanel",sd));
      }
      for(const dx of [-.2,.2])
        out.push(box(v(p.x+dx,p.y,p.z),v(.028,height,.05),"detailSteel",sd));
    }
    for(const u of [.22,.65]) {
      const start = out.length;
      const p=mid(u,.34);
      const c=v(p.x,p.y-.05,p.z);
      out.push(cylinder(c.clone().add(v(-.2,0,0)),c.clone().add(v(.2,0,0)),.11,"detailFuel",sd));
      out.push(ringX(c.x+.2,c.y,c.z,.12,.018,"detailSteel",sd));
      out.push(flangeX(c.x-.19,c.y,c.z,.145,"detailSteel",sd));
      out.push(flangeX(c.x+.19,c.y,c.z,.145,"detailSteel",sd));
      out.push(box(v(c.x,c.y-.13,c.z),v(.33,.05,.19),"detailDark",sd));
      for (const dz of [-.08,.08]) out.push(bolt(v(c.x+.16,c.y-.13,c.z+dz),"detailSteel",sd));
      // Fit the schematic unit inside the local wing section at the pump station.
      if (fitPumps) {
        const height=surfacePoint(sh,u,.34,true).y-surfacePoint(sh,u,.34,false).y;
        const scale=Math.min(1,height/.435);
        for (const part of out.slice(start))
          part.translate(-c.x,-c.y,-c.z).scale(scale,scale,scale).translate(p.x,p.y,p.z);
      }
    }
    const root=mid(.14,.36);
    out.push(pipe([root,v(xRoot+1.1,-1.0,sd*.9),v(xRoot+1.8,-1.35,sd*.35)],.046,"detailFuel",sd));
    // Обратный клапан и датчик давления на выходном трубопроводе.
    out.push(sphere(v(xRoot+1.18,-1.05,sd*.85),v(.11,.10,.10),"detailSteel",sd));
    out.push(cylinder(v(xRoot+1.18,-.94,sd*.85),v(xRoot+1.18,-.81,sd*.85),.027,"detailFuel",sd));
    // Дополнительный отбор в расходный отсек и круглые крышки доступа насосов.
    const r=mid(.48,.35);
    out.push(pipe([r,v(r.x+.33,r.y-.08,r.z),v(xRoot+1.15,-1.18,sd*.95)],.018,"detailFuel",sd));
    out.push(ringX(r.x,r.y-.05,r.z,.10,.016,"detailSteel",sd));
  }
  out.push(cylinder(v(xRoot+1.8,-1.38,-.65),v(xRoot+1.8,-1.38,.65),.12,"detailSteel"));
  return compactDetails(out);
}

/** Кольца корпуса ядра и трубки подачи топлива (локальная СК двигателя, ось +x). */
export function engineAccessories(lengthM:number, coreRadius:number, genericFuelSystem = true): Piece[] {
  const out:Piece[]=[];
  for(const t of [.31,.53,.64,.89]) out.push(ringX(t*lengthM,0,0,coreRadius*(t>.8?.90:.85),.02,"detailSteel"));
  if (genericFuelSystem) {
    for(let k=0;k<6;k++) {
      const a=2*Math.PI*k/6;
      const y=coreRadius*.9*Math.sin(a),z=coreRadius*.9*Math.cos(a);
      out.push(pipe([v(.44*lengthM,y,z),v(.50*lengthM,y*1.1,z*1.1),v(.56*lengthM,y*.98,z*.98)],.012,"detailFuel"));
    }
    // Кольцевой топливный коллектор с форсунками камеры сгорания.
    out.push(ringX(.56*lengthM,0,0,coreRadius*.91,.025,"detailFuel"));
    for(let k=0;k<10;k++) {
      const a=2*Math.PI*k/10;
      const y=coreRadius*.91*Math.sin(a), z=coreRadius*.91*Math.cos(a);
      out.push(pipe([v(.56*lengthM,y,z),v(.58*lengthM,y*.82,z*.82)],.014,"detailSteel"));
    }
  }
  // Кольца крепления кожуха и монтажные проушины; не изменяют тягу и массу.
  for(const t of [.34,.72]) {
    const x=t*lengthM;
    for(let k=0;k<6;k++) {
      const a=2*Math.PI*k/6;
      out.push(sphere(v(x,coreRadius*1.06*Math.sin(a),coreRadius*1.06*Math.cos(a)),v(.065,.042,.042),"detailSteel"));
    }
  }
  // Силовые пояса и кожух приводов с раздельными крышками.
  for (const t of [.24,.43,.76]) {
    const x=t*lengthM;
    for (let k=0;k<8;k++) {
      const a=2*Math.PI*k/8;
      const ry=coreRadius*.88*Math.sin(a),rz=coreRadius*.88*Math.cos(a);
      out.push(cylinder(v(x-.025,ry,rz),v(x+.025,ry,rz),.022,"detailSteel"));
    }
  }
  // Accessory gearbox housing below the core, not an invented third spool.
  out.push(housing(v(.42*lengthM,-coreRadius*.98,0),v(.28*lengthM,.16,.27),"detailDark"));
  for(const dx of [.36,.42,.48]) {
    out.push(cylinder(v(dx*lengthM,-coreRadius*1.13,-.115),v(dx*lengthM,-coreRadius*1.13,.115),.056,"detailSteel"));
    out.push(pipe([v(dx*lengthM,-coreRadius*1.17,.115),v((dx+.035)*lengthM,-coreRadius*1.35,.17)],.016,"detailFuel"));
  }
  return compactDetails(out);
}
