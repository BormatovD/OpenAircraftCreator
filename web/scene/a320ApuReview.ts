import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";
import { reviewLighting } from "./reviewLighting.ts";
import { apuFrames,type ApuZone } from "./a320ApuKit.ts";
import { applyApuMotion } from "./a320ApuMotion.ts";
import "./leapReview.css";

const shots={
  apubay:["Установка",[.873,-.294,0],[-.44,-.68,-4.32],2.16,4.24,"flap"],
  apuaccess:["Двери",[.76,-.52,0],[1.08,-3.96,1.73],2.85,3.51,"doors"],
  apuintake:["Впуск",[-.399,-.96,-.46],[-1.69,-1.42,-.19],1.05,1.52,"flap"],
  apuunit:["ВСУ",[.76,0,0],[-1.46,.63,-2.36],1.11,1.86,"orbit"],
  apugear:["Агрегаты",[.32,0,0],[-1.62,.49,.59],.94,1.25,"orbit"],
  apucore:["Разрез",[.986,.01,0],[-.64,.42,-2.1],.836,1.35,"shaft"],
  apumuffler:["Глушитель",[2.12,.13,0],[.93,.44,-2.62],1.06,1.78,"orbit"],
  apuexhaust:["Выхлоп",[2.70,.22,0],[1.84,.12,-.7],1.13,1.64,"orbit"],
} as const;
type View=keyof typeof shots;
export function isApuView(s:string|null):s is View {
  return s!==null && Object.hasOwn(shots,s);
}

const plant=new Set<ApuZone>(["case","compressors","core","gear","generator","accessory","line"]);
const labels={orbit:"Обзор",shaft:"Общий вал · замедленно",doors:"Двери отсека",flap:"Впускная створка"};
export function inspectApu(initial:View,model:AircraftModel,renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.PerspectiveCamera,controls:OrbitControls,sun:THREE.DirectionalLight) {
  const params=new URLSearchParams(location.search);
  const el=document.createElement("section");
  el.id="apu-review";
  el.innerHTML=`<header>
    <strong>A320neo <span>131-9A</span></strong>
    <nav aria-label="Ракурс ВСУ">${Object.entries(shots).map(([v,[label]])=>
      '<button data-view="'+v+'">'+label+'</button>').join("")}</nav>
    <a href="?model=a320neo&part=apu">Редактор ↗</a></header>
    <div class="tail-tools">
      <button data-cover></button>
      <button data-reset>Сбросить ракурс</button>
    </div>
    <div class="leap-actions">
      <div class="tail-row">
        <label for="apu-slider"></label>
        <output for="apu-slider"></output>
      </div>
      <div class="tail-row">
        <button data-play>Движение</button>
        <input id="apu-slider" type="range" min="0" max="100" step="any">
        <button data-zero></button>
      </div>
    </div>`;
  for(const item of document.body.children) if(item instanceof HTMLElement) item.inert=true;
  document.body.append(el);
  el.append(renderer.domElement);
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>el.querySelector<T>(s)!;
  const slider=get<HTMLInputElement>("input"),play=get("[data-play]"),zero=get("[data-zero]");
  const cover=get("[data-cover]");
  const group=model.parts.get("apu")!.group;
  const airframe=Array.from(model.parts.values()).map(p=>p.group).filter(g=>g!==group && g.visible);
  const meshes=group.children.filter((child):child is THREE.Mesh=>child instanceof THREE.Mesh);
  // Share each section material across the case only. Rotor blades and
  // the existing half-section stators keep their complete geometry.
  const cut=new THREE.Plane(new THREE.Vector3(0,0,1),0);
  const sectionMaterials=new Map<THREE.Material,THREE.Material>();
  for(const m of meshes){
    if(!["case","compressors"].includes(m.geometry.userData.apuZone)) continue;
    const source=m.material as THREE.Material;
    if(!sectionMaterials.has(source)){
      const mat=source.clone();
      mat.onBeforeCompile=source.onBeforeCompile;
      mat.customProgramCacheKey=source.customProgramCacheKey;
      mat.clippingPlanes=[cut];
      mat.clipShadows=true;
      sectionMaterials.set(source,mat);
    }
    m.material=sectionMaterials.get(source)!;
  }
  const apron=reviewLighting(model,scene,renderer,camera,controls,sun);
  for(const mesh of meshes) mesh.castShadow=mesh.receiveShadow=true;
  controls.minDistance=.11;
  const fill=new THREE.DirectionalLight(0xfffaf0,1.35);
  scene.add(fill);
  let view=initial,extra=params.get("detail")==="1";
  const mode=()=>shots[view][5];
  const rotating=()=>mode()==="orbit"||mode()==="shaft";
  const requested=Number(params.get("extension")??50);
  let fraction=Number.isFinite(requested)?THREE.MathUtils.clamp(requested/100,0,1):.5;
  let active=0,previous=0,distance=1,dir=1;
  const target=new THREE.Vector3(),axis=new THREE.Vector3(0,1,0);
  const pct=()=>String(Math.round(fraction*1e5)/1000);
  function sync() {
    params.set("view",view);
    params.set("extension",pct());
    if(extra) params.set("detail","1"); else params.delete("detail");
    history.replaceState(null,"","?"+params);
  }
  let updating=false;
  function draw() {
    if(updating) return;
    const near=THREE.MathUtils.clamp(camera.position.distanceTo(controls.target)*.016,.005,.20);
    if(Math.abs(camera.near-near)>.0001) {camera.near=near;camera.updateProjectionMatrix();}
    apron.visible=(view==="apuaccess"||view==="apuintake"||view==="apuexhaust") && !extra && camera.position.y>model.groundY+.05;
    renderer.render(scene,camera);
  }
  function resize() {
    const w=el.clientWidth,h=Math.max(1,el.clientHeight-get("header").offsetHeight);
    const [,,,height,width]=shots[view];
    const pad=Math.min(h*.42,get(".leap-actions").offsetHeight+26);
    renderer.setSize(w,h);
    camera.setViewOffset(w,h,0,(pad-40)/2,w,h);
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.max(height*h/Math.max(1,h-pad-38),width*h/w)/(2*distance)));
    camera.updateProjectionMatrix();
    draw();
  }
  function layers() {
    const installed=view==="apuaccess"||view==="apuintake"||view==="apuexhaust";
    renderer.localClippingEnabled=view==="apucore";
    for(const g of airframe) g.visible=installed && !extra;
    cover.textContent=installed ? (extra?"Вернуть обшивку":"Снять обшивку") :
      view==="apubay" ? (extra?"Снять перегородки":"Показать отсек") :
      view==="apucore" ? (extra?"Вернуть статор":"Только ротор") :
      view==="apumuffler" ? (extra?"Вернуть кожух":"Снять кожух") :
      (extra?"Вернуть трубопроводы":"Снять трубопроводы");
    for(const m of meshes) {
      const {apuZone:zone,apuRole:role,apuRotor}=m.geometry.userData;
      if(zone==="core" && view!=="apucore" && view!=="apuexhaust" && role!=="Exhaust centrebody") {
        m.visible=false;
        continue;
      }
      switch(view){
        case "apubay":m.visible=zone!=="door" && role!=="duct-brackets" && role!=="diverter" && (extra||zone!=="bay");break;
        case "apucore":m.visible=extra ? !!apuRotor : zone==="core"||zone==="case"||zone==="compressors";break;
        case "apugear":case "apuunit":m.visible=plant.has(zone) && (!extra||zone!=="line");break;
        case "apumuffler":m.visible=(zone==="silencer"||zone==="outlet") &&
          (!extra||role==="flex-joint"||role==="exhaust-duct"||role==="exhaust-outlet");break;
        case "apuintake":m.visible=!extra||(zone==="inlet" && role!=="diverter");break;
        case "apuexhaust":m.visible=!extra||zone==="silencer"||zone==="outlet";break;
        default:m.visible=true;
      }
    }
  }
  // A full orbit of the installed outlet would take the eye inside the tail.
  const orbitRange=()=>view==="apuexhaust" ? 114 : 360;
  function aim(){
    const eye=shots[view][2];
    camera.position.set(eye[0],eye[1],eye[2]);
    distance=camera.position.length();
    if(mode()==="orbit") camera.position.applyAxisAngle(axis,THREE.MathUtils.degToRad((fraction-.5)*orbitRange()));
    camera.position.add(target);
    controls.target.copy(target);
    updating=true;
    controls.update();
    updating=false;
  }
  function apply() {
    const action=mode();
    if(action==="orbit") aim();
    else for(const m of meshes) {
      applyApuMotion(m,action==="flap"?fraction:0,action==="doors"?fraction:0,action==="shaft"?fraction*Math.PI*2:0);
    }
    const reading=rotating()?Math.round(action==="orbit"?(fraction-.5)*orbitRange():fraction*360)+"°":Math.round(fraction*100)+"%";
    get<HTMLOutputElement>("output").value=reading;
    slider.value=pct();
    slider.setAttribute("aria-valuetext",reading);
    play.textContent=active?"Пауза":rotating()?"Вращать":"Движение";
    draw();
  }
  function stop() {cancelAnimationFrame(active);active=0;}
  function restore() {
    stop();
    const [label,look,eye]=shots[view];
    document.title="Airbus A320-251N · ВСУ Honeywell 131-9A · "+label;
    el.dataset.pose=view;
    for(const b of el.querySelectorAll<HTMLButtonElement>("[data-view]"))
      b.setAttribute("aria-pressed",String(b.dataset.view===view));
    get("label").textContent=labels[mode()];
    zero.textContent=rotating()?"В начало":"Закрыть";
    target.set(model.lengthM-apuFrames.front+look[0],apuFrames.axisY+look[1],look[2]);
    for(const m of meshes) applyApuMotion(m,0,0);
    layers();
    const radius=view==="apubay"||view==="apuaccess"?2.35:1.04;
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.0006;
    sun.shadow.bias=-.00004;
    sun.target.position.copy(target);
    sun.position.copy(target).add(new THREE.Vector3(eye[0]>0?7:-6,eye[1]<-.9?-10:11,eye[2]>0?10:-10));
    fill.position.set(6,eye[1]<0?-5:2,eye[2]>0?3:-3);
    fill.intensity=view==="apuaccess"?1.77:1.35;
    aim();resize();apply();sync();
  }
  function frame(now:number) {
    const dt=Math.min(110,now-previous);
    previous=now;
    const loop=rotating() && view!=="apuexhaust";
    fraction=loop?(fraction+dt/(mode()==="shaft"?4400:13000))%1:THREE.MathUtils.clamp(fraction+dir*dt/4000,0,1);
    if(fraction===0||fraction===1) dir=-dir;
    active=requestAnimationFrame(frame);
    apply();
  }
  play.onclick=()=>{
    if(active) {stop();sync();}
    else {dir=fraction>.96?-1:1; previous=performance.now(); active=requestAnimationFrame(frame);}
    apply();
  };
  slider.oninput=()=>{stop();fraction=slider.valueAsNumber/100;apply();sync();};
  zero.onclick=()=>{stop();fraction=mode()==="orbit" ? .5 : 0;apply();sync();};
  cover.onclick=()=>{extra=!extra;layers();draw();sync();};
  get("[data-reset]").onclick=()=>{if(mode()==="orbit") fraction=.5;restore();};
  for(const button of el.querySelectorAll<HTMLButtonElement>("[data-view]")) button.onclick=()=>{
    const key=button.dataset.view??null;
    if(isApuView(key)) {view=key;fraction=.5;extra=false;restore();}
  };
  restore();
  controls.addEventListener("change",draw);
  controls.addEventListener("start",()=>{if(active&&mode()==="orbit"){stop();play.textContent="Вращать";sync();}});
  window.addEventListener("resize",resize);
  new ResizeObserver(resize).observe(get("header"));
}
