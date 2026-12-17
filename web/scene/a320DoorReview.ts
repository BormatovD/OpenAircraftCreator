import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";
import { reviewLighting } from "./reviewLighting.ts";
import { applyDoorMotion, type DoorPanel } from "./a320DoorMotion.ts";
import "./leapReview.css";

// Simplified system routes in the general view run through the header
// and lower deck. Omit those layers only while inspecting a doorway.
export const hiddenDoorSystems=new Set(["electrical.harness","electrical.generation","flightControls","hydraulics","airConditioning","avionics"]);

const shots={
  doorfront:["Дверь 1",["1L","1R"],2.58,3.05],
  doorrear:["Дверь 4",["4L","4R"],2.58,3.05],
  doorcabin:["Из салона",["1L","1R","4L","4R"],2.96,2.64],
  overwing:["Выходы",["FWD-L","AFT-L","FWD-R","AFT-R"],1.88,2.54],
  exitcabin:["Люк изнутри",["FWD-L","AFT-L","FWD-R","AFT-R"],1.95,2.38],
  cargofwd:["Груз. FWD",["FWD"],3.12,3.72],
  cargoaft:["Груз. AFT",["AFT"],3.12,3.72],
  cargobulk:["BULK",["BULK"],1.52,2.08],
} as const;
type View=keyof typeof shots;
export function isDoorView(s:string|null):s is View {
  return s!==null && Object.hasOwn(shots,s);
}
export function inspectDoors(initial:View,model:AircraftModel,renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.PerspectiveCamera,controls:OrbitControls,sun:THREE.DirectionalLight) {
  const params=new URLSearchParams(location.search);
  const el=document.createElement("section");
  el.id="door-review";
  el.innerHTML=`<header>
    <strong>A320neo <span>Двери</span></strong>
    <nav aria-label="Двери и выходы">${Object.entries(shots).map(([v,[label]])=>
      '<button data-view="'+v+'">'+label+'</button>').join("")}</nav>
    <a href="?model=a320neo&part=fuselage">Редактор ↗</a></header>
    <div class="tail-tools">
      <button data-side></button>
      <button data-other></button>
      <button data-reset>Сбросить ракурс</button>
    </div>
    <div class="leap-actions">
      <div class="tail-row">
        <label for="door-slider"></label>
        <output for="door-slider"></output>
      </div>
      <div class="tail-row">
        <button data-play>Движение</button>
        <input id="door-slider" type="range" min="0" max="100" step="any">
        <button data-zero>Закрыть</button>
      </div>
    </div>`;
  for(const item of document.body.children) if(item instanceof HTMLElement) item.inert=true;
  document.body.append(el);
  el.append(renderer.domElement);
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>el.querySelector<T>(s)!;
  const slider=get<HTMLInputElement>("input"),play=get("[data-play]"),zero=get("[data-zero]");
  const panel=(m:THREE.Mesh)=>m.geometry.userData.airframeDoor as DoorPanel;
  const meshes=model.parts.get("fuselage")!.group.children.filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh&&!!panel(m));
  const apron=reviewLighting(model,scene,renderer,camera,controls,sun);
  for(const m of meshes)m.castShadow=m.receiveShadow=panel(m).finish!=="glass";
  for(const key of hiddenDoorSystems){
    const part=model.parts.get(key);
    if(part)part.group.visible=false;
  }
  for(const m of model.parts.get("furnishings")!.group.children){
    if(!(m instanceof THREE.Mesh) || !m.geometry.userData.cabinRole)continue;
    m.visible=true;
    m.receiveShadow=true;
    if(m.geometry.userData.cabinRole==="ceiling")m.material.color.setHex(0xc9c5bc);
  }
  controls.minDistance=.11;
  controls.maxDistance=20;
  renderer.toneMapping=THREE.NeutralToneMapping;
  renderer.toneMappingExposure=.89;
  for(const light of scene.children)if(light instanceof THREE.HemisphereLight)light.intensity*=.68;
  const fill=new THREE.DirectionalLight(0xfffaf0,1.35);
  const bounce=new THREE.PointLight(0xfff1de,2,4,1.5);
  scene.add(fill,bounce);
  let view=initial,id=params.get("door")??"",hold=params.get("inside")==="1";
  const current=()=>panel(meshes.find(m=>panel(m).door.id===id)!).door;
  const requested=Number(params.get("extension")??50);
  let fraction=Number.isFinite(requested)?THREE.MathUtils.clamp(requested/100,0,1):.5;
  let active=0,previous=0,distance=1,dir=1;
  const target=new THREE.Vector3();
  const pct=()=>String(Math.round(fraction*1e5)/1000);
  function sync() {
    params.set("view",view);
    if(hold)params.set("inside","1");else params.delete("inside");
    params.set("extension",pct());
    if(id===shots[view][1][0])params.delete("door");else params.set("door",id);
    history.replaceState(null,"","?"+params);
  }
  let updating=false;
  function draw() {
    if(updating)return;
    const near=THREE.MathUtils.clamp(camera.position.distanceTo(controls.target)*.016,.005,.20);
    if(Math.abs(camera.near-near)>.0001) {camera.near=near;camera.updateProjectionMatrix();}
    apron.visible=camera.position.y>model.groundY+.05;
    renderer.render(scene,camera);
  }
  function resize() {
    const w=el.clientWidth,h=Math.max(1,el.clientHeight-get("header").offsetHeight);
    const [,,h0,w0]=shots[view];
    const scale=hold ? (current().kind==="bulk" ? .70 : .61) : 1;
    const height=h0*scale,width=w0*scale;
    const pad=Math.min(h*.42,get(".leap-actions").offsetHeight+26);
    renderer.setSize(w,h);
    camera.setViewOffset(w,h,0,(pad-40)/2,w,h);
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.max(height*h/Math.max(1,h-pad-38),width*h/w)/(2*distance)));
    camera.updateProjectionMatrix();
    draw();
  }
  function apply(){
    for(const m of meshes){
      const {door,action}=panel(m);
      const selected=door.id===id;
      m.visible=action!=="hold"||selected;
      applyDoorMotion(m,selected?fraction:0);
    }
    const editor=new URLSearchParams({model:"a320neo",part:"fuselage",door:id,extension:String(Math.round(fraction*100))});
    if(params.has("cabin"))editor.set("cabin",params.get("cabin")!);
    get<HTMLAnchorElement>("a").href="?"+editor;
    const reading=Math.round(fraction*100)+"%";
    get<HTMLOutputElement>("output").value=reading;
    slider.value=pct();
    slider.setAttribute("aria-valuetext",reading);
    play.textContent=active?"Пауза":"Движение";
    draw();
  }
  function stop(){cancelAnimationFrame(active);active=0;}
  function restore(){
    stop();
    const [label,choices]=shots[view];
    if(!choices.some(d=>d===id))id=choices.find(d=>d.endsWith(id.slice(-1)))??choices[0];
    const {side,cx,cy,pivot,exit,cargo,kind}=current();
    hold=hold&&cargo;
    const inside=view==="exitcabin"||view==="doorcabin"||hold;
    document.title="Airbus A320-251N · "+label+" · "+id;
    el.dataset.pose=view;
    el.dataset.door=id;
    for(const b of el.querySelectorAll<HTMLButtonElement>("[data-view]"))
      b.setAttribute("aria-pressed",String(b.dataset.view===view));
    get("label").textContent=exit?"Люк "+id+" · снятие внутрь":(cargo?"Грузовая дверь ":"Дверь ")+id;
    const opposite=get("[data-side]"),other=get("[data-other]");
    opposite.textContent=cargo?(hold?"Снаружи":"Из отсека"):side===1?"Правый борт":"Левый борт";
    opposite.onclick=()=>{
      if(cargo)hold=!hold;
      else id=id.slice(0,-1)+(side===1?"R":"L");
      restore();
    };
    other.hidden=choices.length!==4;
    other.textContent=exit?(kind==="first"?"Задний люк":"Передний люк"):(kind==="front"?"Дверь 4":"Дверь 1");
    other.onclick=()=>{id=choices[choices.findIndex(d=>d===id)^(exit?1:2)];restore();};
    const eye=camera.position;
    if(hold){
      const bulk=kind==="bulk";
      target.set(cx,bulk ? -1.19 : -1.406,bulk ? -1.25 : -.89);
      eye.set(cx+.285,bulk ? -.872 : -.79,bulk ? .47 : .95);
    }else if(cargo){
      const bulk=kind==="bulk";
      target.set(cx,bulk ? -1.13 : -.765,bulk ? -1.61 : -2.01);
      eye.set(bulk ? .92 : (kind==="forward"?-3.75:3.75),bulk ? -.62 : -1.47,bulk ? -3.3 : -3.72).add(target);
    }else if(exit){
      const center=cx+(kind==="first" ? .4285 : -.4285);
      target.set(center,.47,side*(inside?1.61:1.93));
      if(inside)eye.set(center+.31,.66,-side*.1);
      else eye.set(-1.27,1.22,side*3.23).add(target);
    }else if(inside){
      target.set(cx-.115,cy+.14,side*1.73);
      eye.set(cx+.13,.59,-side*.46);
    }else{
      target.set(cx-.304,cy,pivot.z+side*.28);
      eye.set(3.21,.34,side*3.86).add(target);
    }
    const radius=exit?1.56:2.35;
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.0006;
    sun.shadow.bias=-.00004;
    sun.target.position.copy(target);
    sun.position.copy(target).add(new THREE.Vector3(cargo?-6:7,cargo?-5:9,side*9));
    fill.position.set(6,cargo?-4:2,side*(inside?-3:3));
    fill.intensity=cargo?1.12:.9;
    bounce.position.set(cx,cargo?-.87:.94,side*.73);
    bounce.intensity=cargo?1.47:1.14;
    distance=eye.distanceTo(target);
    controls.target.copy(target);
    updating=true;
    controls.update();
    resize();
    updating=false;
    apply();sync();
  }
  function frame(now:number) {
    const dt=Math.min(110,now-previous);
    previous=now;
    fraction=THREE.MathUtils.clamp(fraction+dir*dt/4000,0,1);
    if(fraction===0||fraction===1)dir=-dir;
    active=requestAnimationFrame(frame);
    apply();
  }
  play.onclick=()=>{
    if(active) {stop();sync();}
    else {dir=fraction>.96?-1:1; previous=performance.now(); active=requestAnimationFrame(frame);}
    apply();
  };
  slider.oninput=()=>{stop();fraction=slider.valueAsNumber/100;apply();sync();};
  zero.onclick=()=>{stop();fraction=0;apply();sync();};
  get("[data-reset]").onclick=restore;
  for(const button of el.querySelectorAll<HTMLButtonElement>("[data-view]"))button.onclick=()=>{
    const key=button.dataset.view??null;
    if(isDoorView(key)){view=key;fraction=.5;hold=false;restore();}
  };
  restore();
  controls.addEventListener("change",draw);
  window.addEventListener("resize",resize);
  new ResizeObserver(resize).observe(get("header"));
}
