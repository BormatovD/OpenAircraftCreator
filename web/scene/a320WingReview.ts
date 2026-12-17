import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";
import { reviewLighting } from "./reviewLighting.ts";
import { neoConfigurations, neoSetting } from "./highLiftHinge.ts";
import "./leapReview.css";

const stations = {
  wingdevices: ["Крыло", [17.7,-.14,9.3], [13.5,16,3.8], 10.25,20.2],
  wingslats: ["Предкрылки", [16.67,-.33,9.28], [-1.25,3.8,4.35], 2.74,5.65],
  wingflaps: ["Закрылки", [19.72,-.63,9.06], [8.8,3.2,5.75], 4.65,8.52],
  wingtracks: ["Каретки", [19.06,-.70,8.40], [.56,-.92,2.62], .74,1.62],
  wingspoilers: ["Спойлеры", [19.39,-.08,9.4], [9.6,.2,4.2], 4.55,9.8],
} as const;
type View = keyof typeof stations;
export function isWingView(name:string|null):name is View {
  return name!==null && Object.hasOwn(stations,name);
}

export function inspectWing(initial:View, model:AircraftModel, renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.PerspectiveCamera,controls:OrbitControls,
  sun:THREE.DirectionalLight, setPose:(lift:number,spoilers:number)=>void) {
  const params=new URLSearchParams(location.search);
  const el=document.createElement("section");
  el.id="wing-review";
  el.innerHTML=`<header>
    <strong>A320neo <span>Механизация</span></strong>
    <nav aria-label="Ракурс крыла">${Object.entries(stations).map(([v,[label]])=>
      '<button data-view="'+v+'">'+label+'</button>').join("")}</nav>
    <a href="?model=a320neo">Редактор ↗</a></header>
    <div class="wing-tools">
      <button data-side></button>
      <button data-cover></button>
      <button data-reset>Сбросить ракурс</button>
    </div>
    <div class="leap-actions">
      <div class="wing-stops" aria-label="Конфигурация механизации">
        ${neoConfigurations.map(([name,f])=>'<button data-stop="'+f+'">'+name+'</button>').join("")}
      </div>
      <div class="wing-travel">
        <button data-play></button>
        <label><span>Выпуск</span><input aria-label="Ход механизации" type="range" min="0" max="100" step="1"><output></output></label>
      </div>
      <div class="wing-angles"></div>
    </div>`;
  for(const item of document.body.children) if(item instanceof HTMLElement) item.inert=true;
  document.body.append(el);
  el.append(renderer.domElement);
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>el.querySelector<T>(s)!;
  get(".wing-travel").title="Процент хода анимации. Между конфигурациями углы интерполируются.";
  const slider=get<HTMLInputElement>("input"), play=get("button[data-play]");
  const stops=get(".wing-stops"), angles=get(".wing-angles");
  const sideButton=get("[data-side]"), coverButton=get("[data-cover]");
  const apron=reviewLighting(model,scene,renderer,camera,controls,sun);
  const fill=new THREE.DirectionalLight(0xfffaf3,.97);
  fill.position.set(6,-6,4);
  scene.add(fill);
  camera.near=.025;
  controls.minDistance=.36;
  let view=initial, side=params.get("side")==="right"?-1:1;
  let cut=params.get("cover")!=="on";
  let exposeTracks=params.get("tracks")==="open";
  let active=0,previous=0,distance=1;
  slider.value=params.get("extension")??"50";
  const spoiler=()=>view==="wingspoilers";
  let lift=spoiler() ? .5 : slider.valueAsNumber/100;
  let ground=spoiler()?slider.valueAsNumber/100:.5;
  let direction=slider.valueAsNumber>0?-1:1;
  const fairings=model.parts.get("wing.highLift")!.group.children.filter((m):m is THREE.Mesh=>
    m instanceof THREE.Mesh && m.geometry.userData.trackFairing===3);
  const slatSkin=[...model.parts.get("wing.highLift")!.group.children,...model.parts.get("antiIce")!.group.children]
    .filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh &&
      (m.geometry.userData.slatNumber===3 || m.geometry.name==="neo-anti-ice-3"));
  const sync=()=>{
    params.set("view",view);
    params.set("extension",slider.value);
    if(side<0) params.set("side","right"); else params.delete("side");
    if(view==="wingtracks" && !cut) params.set("cover","on"); else params.delete("cover");
    if(view==="wingslats" && exposeTracks) params.set("tracks","open"); else params.delete("tracks");
    history.replaceState(null,"","?"+params);
  };
  const draw=()=>{
    apron.visible=camera.position.y>model.groundY+.05;
    renderer.render(scene,camera);
  };
  const apply=()=>{
    const f=slider.valueAsNumber/100;
    if(spoiler()) ground=f; else lift=f;
    setPose(spoiler()?1:lift,spoiler()?ground:0);
    for(const mesh of fairings) mesh.visible=!(view==="wingtracks" && cut && mesh.userData.side===side);
    for(const mesh of slatSkin) mesh.visible=!(view==="wingslats" && exposeTracks && mesh.userData.side===side);
    get<HTMLOutputElement>("output").value=slider.value+"%";
    play.textContent=active?"Пауза":direction<0?"Убрать":"Выпустить";
    for(const button of stops.querySelectorAll<HTMLButtonElement>("button"))
      button.setAttribute("aria-pressed",String(f===Number(button.dataset.stop)));
    const deg=(n:number)=>String(Math.round(n*10)/10).replace(".",",")+"°";
    angles.textContent=spoiler()?"Крыло в FULL · Спойлеры "+deg(f*50):
      "Предкрылки "+deg(neoSetting(lift,2))+" · Закрылки "+deg(neoSetting(lift,3));
    coverButton.textContent=view==="wingslats" ? (exposeTracks?"Вернуть предкрылок № 3":"Снять предкрылок № 3") : cut?"Поставить обтекатель":"Снять обтекатель";
    draw();
  };
  const resize=()=>{
    const w=el.clientWidth, h=Math.max(1,el.clientHeight-get("header").offsetHeight);
    const [,,,height,width]=stations[view];
    const pad=Math.min(h*.45,get(".leap-actions").offsetHeight+22);
    renderer.setSize(w,h);
    camera.setViewOffset(w,h,0,(pad-46)/2,w,h);
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.max(height*h/Math.max(1,h-pad-43),width*h/w)/(2*distance)));
    camera.updateProjectionMatrix();
    draw();
  };
  const stop=()=>{ cancelAnimationFrame(active); active=0; };
  const restore=()=>{
    stop();
    slider.value=String(Math.round((spoiler()?ground:lift)*100));
    direction=slider.valueAsNumber===0?1:-1;
    const [label,look,eye]=stations[view];
    el.dataset.pose=view;
    document.title="Airbus A320-251N · "+label;
    stops.hidden=spoiler();
    coverButton.hidden=view!=="wingtracks" && view!=="wingslats";
    sideButton.textContent=side===1?"Левое крыло":"Правое крыло";
    slider.setAttribute("aria-label",spoiler()?"Выпуск наземных спойлеров":"Ход механизации");
    get("label span").textContent=spoiler()?"Спойлеры":"Ход";
    for(const b of el.querySelectorAll<HTMLButtonElement>("[data-view]"))
      b.setAttribute("aria-pressed",String(b.dataset.view===view));
    controls.target.set(look[0],look[1],look[2]*side);
    camera.position.set(eye[0],eye[1],eye[2]*side).add(controls.target);
    distance=camera.position.distanceTo(controls.target);
    sun.target.position.copy(controls.target);
    sun.position.copy(controls.target).add(view==="wingtracks" ? new THREE.Vector3(-9,-12,side*14) : new THREE.Vector3(-11,21,side*12));
    const radius=view==="wingdevices"?13:view==="wingspoilers"?6.2:4.7;
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=view==="wingtracks" ? .0015 : view==="wingdevices" ? .016 : .006;
    sun.shadow.bias=view==="wingdevices"?-.00025:-.0001;
    controls.update();
    sync();
    resize();
    apply();
  };
  const set=(pct:number)=>{
    stop();
    slider.value=String(pct);
    direction=pct===0?1:-1;
    apply();sync();
  };
  let pct=0;
  const frame=(now:number)=>{
    pct=Math.min(100,Math.max(0,pct+direction*Math.min(now-previous,110)/(spoiler()?36:67)));
    previous=now;
    slider.value=String(Math.round(pct));
    if(pct===0||pct===100) set(pct);
    else {active=requestAnimationFrame(frame);apply();}
  };
  play.onclick=()=>{
    if(active) {stop();sync();}
    else {pct=slider.valueAsNumber;previous=performance.now();active=requestAnimationFrame(frame);}
    apply();
  };
  slider.oninput=()=>set(slider.valueAsNumber);
  for(const b of stops.querySelectorAll<HTMLButtonElement>("button")) b.onclick=()=>set(100*Number(b.dataset.stop));
  for(const b of el.querySelectorAll<HTMLButtonElement>("[data-view]")) b.onclick=()=>{
    const key=b.dataset.view??null;
    if(isWingView(key)) {view=key;restore();}
  };
  sideButton.onclick=()=>{side*=-1;restore();};
  coverButton.onclick=()=>{
    if(view==="wingslats") exposeTracks=!exposeTracks; else cut=!cut;
    apply();sync();
  };
  get("[data-reset]").onclick=restore;
  restore();
  controls.addEventListener("change",draw);
  window.addEventListener("resize",resize);
  new ResizeObserver(resize).observe(get("header"));
}
