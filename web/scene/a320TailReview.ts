import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";
import { reviewLighting } from "./reviewLighting.ts";
import { applyTailMotion, neutralTail, tailDegrees, tailRanges, tailReading, type TailAngles, type TailControl } from "./a320TailMotion.ts";
import "./leapReview.css";

const shots={
  empennage:["Общий вид",[33.75,3.60,0],[21.5,6.1,10.8],10.35,15.75,"elevator"],
  tailfin:["Киль",[33.36,4.76,0],[4.9,1.17,13.8],7.28,9.21,"rudder"],
  tailplane:["Стабилизатор",[34.86,1.09,3.83],[6.83,6.5,2.4],4.22,7.32,"trim"],
  elevator:["Руль высоты",[35.28,1.17,3.72],[6.7,3.36,1.26],3.02,6.25,"elevator"],
  elevdrive:["Привод РВ",[34.87,1.03,2.92],[.33,2.5,-.51],1.13,1.95,"elevator"],
  ruddrive:["Привод РН",[33.92,3.68,0],[.15,.22,2.88],1.66,1.91,"rudder"],
  tailtip:["Законцовка",[35.92,1.33,5.55],[2.12,3.05,.48],2.08,3.2,"elevator"],
} as const;
type View=keyof typeof shots;
export function isTailView(s:string|null):s is View {
  return s!==null && Object.hasOwn(shots,s);
}

export function inspectTail(initial:View,model:AircraftModel,renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.PerspectiveCamera,controls:OrbitControls,sun:THREE.DirectionalLight) {
  const params=new URLSearchParams(location.search);
  const el=document.createElement("section");
  el.id="tail-review";
  el.innerHTML=`<header>
    <strong>A320neo <span>Оперение</span></strong>
    <nav aria-label="Ракурс хвостового оперения">${Object.entries(shots).map(([v,[label]])=>
      '<button data-view="'+v+'">'+label+'</button>').join("")}</nav>
    <a href="?model=a320neo">Редактор ↗</a></header>
    <div class="tail-tools">
      <button data-side></button>
      <button data-cover></button>
      <button data-reset>Сбросить ракурс</button>
    </div>
    <div class="leap-actions">
      <div class="tail-row">
        <select aria-label="Управляемая поверхность">
          <option value="elevator">Руль высоты</option><option value="trim">Стабилизатор</option>
          <option value="rudder">Руль направления</option>
        </select>
        <output for="tail-slider"></output>
      </div>
      <div class="tail-row">
        <button data-play>Движение</button>
        <input id="tail-slider" type="range" min="0" max="100" step="any">
        <button data-zero title="Вернуть все поверхности в нейтральное положение">Нейтраль</button>
      </div>
    </div>`;
  for(const item of document.body.children) if(item instanceof HTMLElement) item.inert=true;
  document.body.append(el);
  el.append(renderer.domElement);
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>el.querySelector<T>(s)!;
  const slider=get<HTMLInputElement>("input"),play=get("[data-play]"),swap=get("[data-side]");
  const select=get<HTMLSelectElement>("select"),cover=get("[data-cover]");
  const meshes=["htail","vtail"].flatMap(id=>model.parts.get(id)!.group.children)
    .filter((child):child is THREE.Mesh=>child instanceof THREE.Mesh);
  const apron=reviewLighting(model,scene,renderer,camera,controls,sun);
  for(const mesh of meshes) mesh.castShadow=mesh.receiveShadow=true;
  camera.near=.048;
  controls.minDistance=.21;
  const fill=new THREE.DirectionalLight(0xfffaf0,.91);
  scene.add(fill);
  let view=initial,side=params.get("side")==="right"?-1:1;
  const drive=()=>view==="elevdrive"||view==="ruddrive";
  const fin=()=>view==="tailfin"||view==="ruddrive";
  let open=params.has("cover")?params.get("cover")==="off":drive();
  const requested=params.get("control");
  const defaultControl=()=>shots[view][5];
  let control:TailControl=requested && Object.hasOwn(tailRanges,requested)?requested as TailControl:defaultControl();
  const angles:TailAngles={...neutralTail};
  const keys=Object.keys(angles) as TailControl[];
  const fraction=(key:TailControl)=>{
    const [,lo,hi]=tailRanges[key];
    return (angles[key]-lo)/(hi-lo);
  };
  for (const key of keys) {
    const n=params.get(key===control?"extension":key);
    if(n!==null && Number.isFinite(+n)) angles[key]=tailDegrees(key,+n/100);
  }
  if(!params.has("extension")) angles[control]=tailDegrees(control,.5);
  let active=0,previous=0,distance=1,dir=1;
  const target=new THREE.Vector3(),last=new THREE.Vector3();
  const zero=(key:TailControl)=>Math.abs(angles[key])<.0001;
  const pct=(key:TailControl)=>String(Math.round(fraction(key)*1e5)/1000);
  function sync() {
    params.set("view",view);
    params.set("extension",pct(control));
    if(control!==defaultControl()) params.set("control",control); else params.delete("control");
    if(side<0) params.set("side","right"); else params.delete("side");
    if(open!==drive()) params.set("cover",open?"off":"on"); else params.delete("cover");
    for(const key of keys) {
      if(key!==control && !zero(key)) params.set(key,pct(key)); else params.delete(key);
    }
    history.replaceState(null,"","?"+params);
  }
  function draw() {
    const near=THREE.MathUtils.clamp(camera.position.distanceTo(controls.target)*.016,.005,.34);
    if(Math.abs(camera.near-near)>.0001) {camera.near=near;camera.updateProjectionMatrix();}
    apron.visible=camera.position.y>model.groundY+.05;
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
  const point=()=>{
    const [,look]=shots[view];
    target.set(look[0],look[1],look[2]*side);
    if(!fin() && view!=="empennage") {
      const pivot=meshes[0].geometry.userData.tailMount.joint.trim;
      target.sub(pivot).applyAxisAngle(new THREE.Vector3(0,0,1),THREE.MathUtils.degToRad(angles.trim)).add(pivot);
    }
  };
  function apply() {
    for(const m of meshes) {
      applyTailMotion(m,angles);
      const {cover:face,side:port}=m.geometry.userData;
      const exposed=open && (fin()?port===0 && face===-side:port===side && face===1);
      m.visible=!exposed;
    }
    point();
    const delta=target.clone().sub(last);
    camera.position.add(delta);
    controls.target.add(delta);
    last.copy(target);
    const reading=tailReading(control,angles[control]);
    get<HTMLOutputElement>("output").value=reading;
    slider.value=pct(control);
    slider.setAttribute("aria-label",tailRanges[control][0]);
    slider.setAttribute("aria-valuetext",reading);
    play.textContent=active?"Пауза":"Движение";
    cover.textContent=open?"Вернуть панели":"Снять панели";
    draw();
  }
  function stop() {cancelAnimationFrame(active);active=0;}
  function restore() {
    stop();
    const [label,,eye]=shots[view];
    document.title="Airbus A320-251N · Оперение · "+label;
    el.dataset.pose=view;
    for(const b of el.querySelectorAll<HTMLButtonElement>("[data-view]"))
      b.setAttribute("aria-pressed",String(b.dataset.view===view));
    swap.textContent=side===1?"Левый борт":"Правый борт";
    cover.hidden=view==="empennage";
    select.value=control;
    point();
    last.copy(target);
    controls.target.copy(target);
    camera.position.set(eye[0],eye[1],eye[2]*side);
    distance=camera.position.length();
    camera.position.add(target);
    const radius=drive()?1.34:view==="tailtip"?2.2:view==="empennage"?9:5.7;
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=drive() ? .0006:.004;
    sun.shadow.bias=drive()?-.000035:-.00012;
    sun.target.position.copy(target);
    sun.position.copy(target).add(new THREE.Vector3(-6,17,side*12));
    fill.position.set(10,4,side*3);
    fill.intensity=drive()?1.85:.91;
    controls.update();
    resize();apply();sync();
  }
  function frame(now:number) {
    const fractionNext=THREE.MathUtils.clamp(fraction(control)+dir*Math.min(110,now-previous)/4000,0,1);
    previous=now;
    angles[control]=tailDegrees(control,fractionNext);
    if(fractionNext===0||fractionNext===1) dir=-dir;
    active=requestAnimationFrame(frame);
    apply();
  }
  play.onclick=()=>{
    if(active) {stop();sync();}
    else {dir=fraction(control)>.96?-1:1; previous=performance.now(); active=requestAnimationFrame(frame);}
    apply();
  };
  slider.oninput=()=>{
    stop();
    const n=tailDegrees(control,slider.valueAsNumber/100);
    angles[control]=Math.abs(n)<.06?0:n;
    apply();sync();
  };
  select.onchange=()=>{
    stop();
    control=select.value as TailControl;
    if(view!=="empennage" && fin()!==(control==="rudder")) {
      view=control==="rudder" ? (drive()?"ruddrive":"tailfin") :
        control==="trim" ? "tailplane" : drive()?"elevdrive":"elevator";
      open=drive();
      restore();
    } else {apply();sync();}
  };
  get("[data-zero]").onclick=()=>{stop();Object.assign(angles,neutralTail);apply();sync();};
  cover.onclick=()=>{open=!open;apply();sync();};
  swap.onclick=()=>{side*=-1;restore();};
  get("[data-reset]").onclick=restore;
  for(const button of el.querySelectorAll<HTMLButtonElement>("[data-view]")) button.onclick=()=>{
    const key=button.dataset.view??null;
    if(isTailView(key)) {view=key;control=defaultControl();open=drive();restore();}
  };
  restore();
  controls.addEventListener("change",draw);
  window.addEventListener("resize",resize);
  new ResizeObserver(resize).observe(get("header"));
}
