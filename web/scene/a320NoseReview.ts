import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";
import { reviewLighting } from "./reviewLighting.ts";
import { legPoint, rake, parkedLength, compression, retreat } from "./a320NoseMotion.ts";
import { gearLegTravel } from "./gearBay.ts";
import "./leapReview.css";

const stations = {
  nosegear: ["Общий вид",[-3.13,-3.15,4.87],[-1.04,-.74,0],3.05,3.87],
  nosewheel: ["Колёса",[1.86,-1.28,2.45],[0,0,0],1.57,2.08],
  noseunit: ["Фары",[-3,-1.30,.41],[0,0,0],1.29,1.40],
  nosestrut: ["Механизм",[-5.20,-.61,3.90],[-.87,-.42,0],3.35,3.77],
  nosebay: ["Разрез ниши",[-1.16,-1.17,5.35],[-1.06,-.21,0],3.57,3.79],
} as const;
type View = keyof typeof stations;
export function isNoseGearView(value:string|null):value is View {
  return value !== null && Object.hasOwn(stations,value);
}

// Use the editor's complete pose pass. Slider and automatic travel differ
// only in how they set the same extension fraction.
export function inspectNoseGear(initial:View, model:AircraftModel, renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.PerspectiveCamera,controls:OrbitControls,
  sun:THREE.DirectionalLight, setExtension:(value:number)=>void) {
  const query=new URLSearchParams(location.search);
  const pivot=model.parts.get("gear.nose")!.group.children[0].userData.basePos as THREE.Vector3;
  const pane=document.createElement("section");
  pane.id="gear-review";
  pane.innerHTML=`<header>
    <strong>A320neo <span>Передняя опора</span></strong>
    <nav aria-label="Ракурс передней опоры">${Object.entries(stations).map(([v,[name]])=>
      '<button data-view="'+v+'">'+name+'</button>').join("")}</nav>
    <a href="?model=a320neo">Редактор ↗</a></header>
    <div class="leap-actions">
      <button data-play>Убрать</button>
      <label>Выпуск <input type="range" min="0" max="100" step="1" aria-label="Выпуск передней опоры"><output></output></label>
      <button data-reset>Сбросить ракурс</button>
    </div>`;
  for (const el of document.body.children) if (el instanceof HTMLElement) el.inert=true;
  document.body.appendChild(pane);
  const canvas=renderer.domElement;
  pane.appendChild(canvas);
  canvas.setAttribute("aria-label","Передняя опора шасси Airbus A320neo");
  const bar=pane.querySelector("header")!;
  const slider=pane.querySelector("input")!;
  slider.value=query.get("extension") ?? "50";
  const percent=pane.querySelector("output")!;
  const play=pane.querySelector<HTMLButtonElement>("[data-play]")!;
  let view=initial;
  let extension=slider.valueAsNumber/100;
  let direction=extension>0?-1:1;
  let active=0, previous=0;
  let distance=1;
  const z=new THREE.Vector3(0,0,1);
  const apron=reviewLighting(model,scene,renderer,camera,controls,sun);
  sun.target.position.copy(pivot).add(new THREE.Vector3(-1,-.8,0));
  Object.assign(sun.shadow.camera,{left:-4.6,right:4.6,top:4.6,bottom:-4.6});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.0022;
  const fill=new THREE.DirectionalLight(0xfff8ef,1.4);
  fill.position.set(-4,-6,3);
  scene.add(fill);
  controls.minDistance=.26;
  camera.near=.012;
  // Cut only the near wall of the well. Keep the same installed attachment
  // points and the complete folding mechanism in every camera view.
  const leg=model.parts.get("gear.nose")!.group;
  const airframe=[...model.parts.values()].map(p=>p.group).filter(g=>g!==leg && g.visible);
  const clip=[new THREE.Plane(new THREE.Vector3(0,0,-1),.408)];
  const walls=new Set<THREE.Material>();
  const panels:THREE.Mesh[]=[];
  for(const item of leg.children) {
    if (!(item instanceof THREE.Mesh)) continue;
    const g=item.geometry;
    if(g.userData.gearWell || g.name.startsWith("nose-bay-")) {
      item.material=item.material.clone();
      item.material.side=THREE.DoubleSide;
      item.material.clipShadows=true;
      walls.add(item.material);
    }
    if(g.userData.gearDoor || g.name.startsWith("nose-leg-door")) panels.push(item);
  }
  const section=()=>{
    const installed=view==="nosegear", cut=view==="nosebay";
    for(const g of airframe) g.visible=installed;
    for(const item of leg.children) {
      if(item instanceof THREE.Mesh && walls.has(item.material)) item.visible=installed||cut;
    }
    for(const item of panels) item.visible=installed || (cut && item.geometry.userData.side!==1);
    renderer.localClippingEnabled=cut;
    for(const m of walls) m.clippingPlanes=cut?clip:null;
  };
  const angleOfLeg=()=>retreat.angle*gearLegTravel("a320",1-extension);
  const focus=()=>{
    const up=1-extension, angle=angleOfLeg();
    const length=parkedLength+compression*THREE.MathUtils.smoothstep(up,0,.17);
    if(view==="nosewheel") return legPoint(length-.19).applyAxisAngle(z,angle).add(pivot);
    if(view==="noseunit") return legPoint(.857,-.04).applyAxisAngle(z,angle).add(pivot);
    const axle=legPoint(length).applyAxisAngle(z,angle);
    const center=new THREE.Vector3(...stations[view][2]);
    // Follow the moving envelope without resetting the user's zoom or orbit.
    if(view==="nosestrut") center.x+=.39*(axle.x+1.37);
    const follow=view==="nosegear" ? .38 : view==="nosestrut" ? .35 : .47;
    center.y+=follow*(axle.y+1.15);
    return center.add(pivot);
  };
  let target=focus(), lastAngle=angleOfLeg();
  const draw=()=>{
    apron.visible=camera.position.y>model.groundY+.06 && view==="nosegear";
    renderer.render(scene,camera);
  };
  const resize=()=>{
    const w=pane.clientWidth,h=Math.max(1,pane.clientHeight-bar.offsetHeight);
    const [,,,height,width]=stations[view];
    renderer.setSize(w,h);
    const pad=Math.min(68,h*.16);
    camera.setViewOffset(w,h,0,pad/2,w,h);
    camera.aspect=w/h;
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.max(height*h/(h-pad),width/camera.aspect)/(2*distance)));
    camera.updateProjectionMatrix();
    draw();
  };
  const sync=()=>{
    query.set("view",view);
    query.set("extension",slider.value);
    history.replaceState(null,"","?"+query);
  };
  const advance=()=>{
    setExtension(extension);
    section();
    const next=focus(), delta=next.clone().sub(target);
    camera.position.add(delta);
    controls.target.add(delta);
    const currentAngle=angleOfLeg();
    if(view==="noseunit" && currentAngle!==lastAngle) {
      // Keep the lights facing the camera as the leg retracts. Preserve
      // any manual orbit and zoom relative to the moving leg.
      camera.position.sub(controls.target).applyAxisAngle(z,currentAngle-lastAngle).add(controls.target);
      camera.lookAt(controls.target);
    }
    lastAngle=currentAngle;
    target=next;
    percent.value=slider.value+"%";
    play.textContent=active?"Пауза":direction<0?"Убрать":"Выпустить";
    draw();
  };
  const restore=()=>{
    const [label,eye]=stations[view];
    sun.position.copy(sun.target.position).add(view==="nosebay" ? new THREE.Vector3(-11,-9,21) : new THREE.Vector3(-18,17,14));
    section();
    target=focus();
    controls.target.copy(target);
    camera.position.fromArray(eye);
    lastAngle=angleOfLeg();
    if(view==="noseunit") camera.position.applyAxisAngle(z,lastAngle-rake);
    else if(view!=="nosewheel") camera.position.sub(new THREE.Vector3(...stations[view][2]));
    camera.position.add(target);
    distance=camera.position.distanceTo(target);
    controls.update();
    document.title="Airbus A320neo · Передняя опора · "+label;
    pane.dataset.pose=view;
    for(const b of pane.querySelectorAll<HTMLButtonElement>("[data-view]"))
      b.setAttribute("aria-pressed",String(b.dataset.view===view));
    sync();
    resize();
  };
  const stop=()=>{
    cancelAnimationFrame(active);
    active=0;
    sync();
  };
  const tick=(now:number)=>{
    extension=THREE.MathUtils.clamp(extension+direction*Math.min(now-previous,80)/7200,0,1);
    previous=now;
    slider.value=String(Math.round(extension*100));
    if(extension===0||extension===1) { direction=extension===0?1:-1; stop(); }
    else active=requestAnimationFrame(tick);
    advance();
  };
  play.onclick=()=>{
    if(active) stop();
    else {previous=performance.now();active=requestAnimationFrame(tick);}
    advance();
  };
  slider.oninput=()=>{
    stop();
    extension=slider.valueAsNumber/100;
    direction=extension>0?-1:1;
    advance();
  };
  for (const b of pane.querySelectorAll<HTMLButtonElement>("[data-view]")) b.onclick=()=>{
    const key=b.dataset.view??null;
    if (isNoseGearView(key)) view=key;
    restore();
  };
  pane.querySelector<HTMLButtonElement>("[data-reset]")!.onclick=restore;
  restore();
  advance();
  controls.addEventListener("change",draw);
  new ResizeObserver(resize).observe(bar);
  window.addEventListener("resize",resize);
}
