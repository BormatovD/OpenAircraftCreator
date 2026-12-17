import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";
import { mainAxleGap, type MainRig } from "./a320MainMotion.ts";
import { reviewLighting } from "./reviewLighting.ts";
import "./leapReview.css";

const stations = {
  maingear:  ["Общий вид", [10.4,-1.03,1.35], 4.54,10.86],
  mainstrut: ["Стойка", [-5.25,-1.05,2.77], 4.08,4.6],
  mainlock:  ["Подкос", [-2.86,-1.52,-.72], 1.97,2.89],
  mainwheel: ["Колёса", [-2.55,.50,3.9], 2.15,2.46],
  mainbrake: ["Тормоз", [-1.9,.8,-2.8], .64,.80],
  mainbay:   ["Ниша", [-7.2,-1.15,.88], 4.72,5.54],
} as const;
type View = keyof typeof stations;
export function isMainGearView(value:string|null):value is View {
  return value!==null && Object.hasOwn(stations,value);
}
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const axis=v(1,0,0);

export function inspectMainGear(initial:View,model:AircraftModel,renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.PerspectiveCamera,controls:OrbitControls,
  sun:THREE.DirectionalLight,setExtension:(n:number)=>void) {
  const params=new URLSearchParams(location.search);
  const el=document.createElement("section");
  el.id="gear-review";
  el.className="main-review";
  el.innerHTML=`<header>
    <strong>A320neo <span>Основные опоры</span></strong>
    <nav aria-label="Ракурс основных опор">${Object.entries(stations).map(([v,[label]])=>
      '<button data-view="'+v+'">'+label+'</button>').join("")}</nav>
    <a href="?model=a320neo">Редактор ↗</a></header>
    <div class="main-tools">
      <button data-side></button>
      <button data-detail></button>
      <button data-reset>Сбросить ракурс</button>
    </div>
    <div class="leap-actions">
      <button data-play>Убрать</button>
      <label>Выпуск<input type="range" min="0" max="100" step="1" aria-label="Выпуск основных стоек"><output></output></label>
    </div>`;
  for (const item of document.body.children) if(item instanceof HTMLElement) item.inert=true;
  document.body.append(el);
  el.append(renderer.domElement);
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>el.querySelector<T>(s)!;
  const slider=get<HTMLInputElement>("input"),play=get("[data-play]"),swap=get("[data-side]"),detail=get("[data-detail]");
  slider.value=params.get("extension")??"50";
  let view=initial,side=params.get("side")==="right"?-1:1;
  let panels=params.get("doors")==="on", brakeCover=params.get("wheel")==="on";
  let active=0,previous=0,distance=1,extension=slider.valueAsNumber/100;
  let direction=extension>0?-1:1;
  const gear=model.parts.get("gear.main")!.group;
  const meshes=gear.children.filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh);
  const airframe=[...model.parts.values()].map(p=>p.group).filter(g=>g!==gear && g.visible);
  const select=()=>meshes.find(m=>m.userData.side===side && m.geometry.name==="tyre")!;
  const apron=reviewLighting(model,scene,renderer,camera,controls,sun);
  const fill=new THREE.DirectionalLight(0xfffaf0,1.17);
  fill.position.set(6,-6,5);
  scene.add(fill);
  camera.near=.015;
  controls.minDistance=.20;
  const walls=new Set<THREE.Material>();
  for (const m of meshes) if (m.geometry.userData.gearWell && !Array.isArray(m.material)) {
    m.material=m.material.clone();
    m.material.side=THREE.DoubleSide;
    m.material.clipShadows=true;
    walls.add(m.material);
  }
  const clip=[new THREE.Plane(axis, -select().userData.basePos.x+.87)];
  function section() {
    const installed=view==="maingear", bay=view==="mainbay";
    for (const group of airframe) group.visible=installed;
    for (const mesh of meshes) {
      const g=mesh.geometry, d=g.userData;
      let show=mesh.userData.side===side;
      if (view==="mainbrake") {
        show=show && d.wheelFace===side && (brakeCover || g.name.startsWith("wheel-brake"));
      } else if (d.gearWell || d.mainBay) {
        show=show && bay;
      } else if (g.name.startsWith("main-door-") || d.mainPanel || d.doorGrid) {
        show=show && (bay || (view==="mainstrut" && panels));
      }
      mesh.visible=installed || show;
    }
    renderer.localClippingEnabled=bay;
    for (const m of walls) m.clippingPlanes=bay?clip:null;
    swap.hidden=installed;
    swap.textContent=side===1?"Левая стойка":"Правая стойка";
    swap.title=side===1?"Перейти к правой стойке":"Перейти к левой стойке";
    detail.hidden=view!=="mainbrake" && view!=="mainstrut";
    detail.textContent=view==="mainbrake" ? (brakeCover?"Снять колесо":"Поставить колесо") :
      (panels?"Скрыть створки":"Показать створки");
  }
  function focus() {
    const wheel=select(), rig=wheel.geometry.userData.mainRig as MainRig;
    const axle=rig.points.axle.clone(), pivot=wheel.userData.basePos;
    const angle=wheel.rotation.x;
    if (view==="maingear") return v(pivot.x,pivot.y+axle.y*.38-.50,0);
    if (view==="mainbrake") {
      const centre=rig.fit.side*(brakeCover ? mainAxleGap/2 : .30);
      return axle.add(v(0,0,centre).applyAxisAngle(axis,angle)).add(pivot);
    }
    if (view==="mainwheel") return axle.add(v(0,.15,0).applyAxisAngle(axis,angle)).add(pivot);
    if (view==="mainlock") return rig.points.spar.clone().lerp(rig.points.pin,.54).add(v(-.28,.075,0)).add(pivot);
    if (view==="mainbay") return v(-.1,axle.y*.29-.81,-side*1.94).add(pivot);
    return axle.multiplyScalar(.47).add(v(-.2,-.20,-.26*side)).add(pivot);
  }
  function draw() {
    apron.visible=view==="maingear" && camera.position.y>apron.position.y+.04;
    renderer.render(scene,camera);
  }
  function sync() {
    params.set("view",view);
    params.set("extension",slider.value);
    if(side<0) params.set("side","right"); else params.delete("side");
    if(view==="mainstrut" && panels) params.set("doors","on"); else params.delete("doors");
    if(view==="mainbrake" && brakeCover) params.set("wheel","on"); else params.delete("wheel");
    history.replaceState(null,"","?"+params);
  }
  function resize() {
    const w=el.clientWidth,h=Math.max(1,el.clientHeight-get("header").offsetHeight);
    const [,,height,width]=view==="mainbrake" && brakeCover ? stations.mainwheel :
      view==="mainstrut" && panels ? stations.mainbay : stations[view];
    const pad=Math.min(h*.26,98);
    renderer.setSize(w,h);
    camera.setViewOffset(w,h,0,9,w,h);
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.max(height*h/(h-pad),width*h/w)/(2*distance)));
    camera.updateProjectionMatrix();
    draw();
  }
  let last=focus(),angle=0;
  const follows=()=>view==="mainwheel"||view==="mainbrake";
  function apply(reset=false) {
    setExtension(extension);
    section();
    const target=focus(), next=select().rotation.x;
    if(reset) {
      const [label,eye]=stations[view];
      document.title="Airbus A320-251N · Основные опоры · "+label;
      el.dataset.pose=view;
      for (const b of el.querySelectorAll<HTMLButtonElement>("[data-view]"))
        b.setAttribute("aria-pressed",String(b.dataset.view===view));
      camera.position.set(eye[0],eye[1],eye[2]*side);
      distance=camera.position.length();
      if(follows()) camera.position.applyAxisAngle(axis,next);
      camera.position.add(target);
      controls.target.copy(target);
      const radius=view==="maingear"?6:follows()||view==="mainlock"?1.5:3.3;
      Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias=follows() ? .001 : .003;
    } else {
      const delta=target.clone().sub(last);
      camera.position.add(delta);
      controls.target.add(delta);
      if(follows()) camera.position.sub(controls.target).applyAxisAngle(axis,next-angle).add(controls.target);
    }
    angle=next;
    last=target;
    apron.position.y=model.groundY+.002-5*THREE.MathUtils.smoothstep(1-extension,0,.42);
    sun.target.position.copy(target);
    sun.position.copy(target).add(view==="maingear"?v(14,15,12):
      view==="mainbrake"?v(-13,10,-8*side).applyAxisAngle(axis,next):v(-14,7,side*(view==="mainwheel"?12:-10)));
    controls.update();
    get<HTMLOutputElement>("output").value=slider.value+"%";
    play.textContent=active?"Пауза":direction<0?"Убрать":"Выпустить";
    if(reset) resize(); else draw();
  }
  function stop() {cancelAnimationFrame(active);active=0;}
  function restore() {stop();apply(true);sync();}
  function frame(now:number) {
    extension=THREE.MathUtils.clamp(extension+direction*Math.min(now-previous,110)/7300,0,1);
    previous=now;
    slider.value=String(Math.round(extension*100));
    if(extension===0||extension===1) {direction=extension===0?1:-1;stop();sync();}
    else active=requestAnimationFrame(frame);
    apply();
  }
  play.onclick=()=>{
    if(active) {stop();sync();}
    else {previous=performance.now();active=requestAnimationFrame(frame);}
    apply();
  };
  slider.oninput=()=>{
    stop();extension=slider.valueAsNumber/100;direction=extension>0?-1:1;apply();sync();
  };
  for (const b of el.querySelectorAll<HTMLButtonElement>("[data-view]")) b.onclick=()=>{
    const key=b.dataset.view??null;
    if(isMainGearView(key)) {view=key;restore();}
  };
  swap.onclick=()=>{side*=-1;restore();};
  detail.onclick=()=>{if(view==="mainbrake") brakeCover=!brakeCover; else panels=!panels; apply();resize();sync();};
  get("[data-reset]").onclick=restore;
  restore();
  controls.addEventListener("change",draw);
  new ResizeObserver(resize).observe(get("header"));
  window.addEventListener("resize",resize);
}
