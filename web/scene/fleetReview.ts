import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { AIRCRAFT, AIRCRAFT_LABEL } from "../aircraftCatalog.ts";
import type { AircraftModel } from "./aircraft.ts";
import { isSuspensionHardware } from "./pylonGeometry.ts";
import { reviewLighting } from "./reviewLighting.ts";
import { hiddenDoorSystems } from "./a320DoorReview.ts";
import { applyDoorMotion, type DoorPanel } from "./a320DoorMotion.ts";
import { applyTailMotion, neutralTail, tailDegrees, type TailControl } from "./a320TailMotion.ts";
import { applyApuMotion } from "./a320ApuMotion.ts";
import { applyReverserMotion } from "./shapes.ts";
import "./fleetReview.css";

export function fleetDoors(model:AircraftModel){
  const found=new Map<string,DoorPanel["door"]>();
  for(const m of model.parts.get("fuselage")!.group.children){
    if(!(m instanceof THREE.Mesh))continue;
    const d=m.geometry.userData.airframeDoor?.door;
    if(d)found.set(d.id,d);
  }
  return [...found.values()].map(d=>({...d,label:(d.cargo?"Грузовая ":d.exit?"Выход ":"Дверь ")+d.id}));
}

const systems={
  hydraulics:"Гидростанция", avionics:"Стойка авионики", "electrical.generation":"Электрооборудование",
  airConditioning:"Кондиционирование", "electrical.harness":"Кабельная сеть", fuel:"Топливная система"
};
const views={
  exterior:["Общий вид"], doors:["Двери"], engine:["Двигатель","engines","nacelles"],
  wing:["Механизация","wing.box","wing.highLift","wingtips"],
  nose:["Передняя стойка","gear.nose"], main:["Основная стойка","gear.main"],
  tail:["Оперение","htail","vtail"], apu:["ВСУ","apu"], systems:["Системы",...Object.keys(systems)],
};
type View=keyof typeof views;
export function inspectFleet(model:AircraftModel,renderer:THREE.WebGLRenderer,scene:THREE.Scene,
  camera:THREE.PerspectiveCamera,controls:OrbitControls,sun:THREE.DirectionalLight,
  pose:(gear:number,flaps:number,spoilers:number)=>void){
  const params=new URLSearchParams(location.search);
  const el=document.createElement("section");
  el.id="fleet-review";
  el.innerHTML=`<header><select aria-label="Самолёт"></select>
    <a href="?model=${model.aircraftId}&view=aisle">Салон</a>
    <a href="?model=${model.aircraftId}&view=pilot">Кабина</a>
    <a href="?model=${model.aircraftId}">Редактор ↗</a></header>
    <nav aria-label="Агрегаты"></nav>
    <footer><select aria-label="Узел"></select><button>Ракурс ↺</button><button data-rotor hidden aria-pressed="false">Только ротор</button>
    <label><span></span><input aria-label="Ход механизма" type="range"><output></output></label></footer>`;
  for(const item of document.body.children)if(item instanceof HTMLElement)item.inert=true;
  document.body.append(el);
  el.append(renderer.domElement);
  const aircraft=el.querySelector("select")!, detail=el.querySelector("footer select") as HTMLSelectElement;
  const slider=el.querySelector("input")!, label=el.querySelector("label")!;
  const rotor=el.querySelector<HTMLButtonElement>("[data-rotor]")!;
  const doors=fleetDoors(model);
  const apron=reviewLighting(model,scene,renderer,camera,controls,sun);
  const fill=new THREE.DirectionalLight(0xfffaf0,1.1);
  scene.add(fill);
  controls.maxDistance=160;
  controls.minDistance=.2;
  renderer.toneMapping=THREE.NeutralToneMapping;
  renderer.toneMappingExposure=.88;
  const initial=params.get("unit");
  let view:View=initial && Object.hasOwn(views,initial)?initial as View:"doors";
  const original=new Map<THREE.Object3D,boolean>();
  for(const p of model.parts.values())p.group.traverse(o=>original.set(o,o.visible));
  const has=(key:string)=>[...original.keys()].some(o=>o instanceof THREE.Mesh && o.geometry.userData[key]);
  const ps90=has("ps90Fan");
  const arch=AIRCRAFT[model.aircraftId].engine.architecture;
  const engineUnits=new Set(Array.from(original.keys()).flatMap(o=>o instanceof THREE.Mesh ?
    [o.geometry.userData.engineUnit ?? o.geometry.userData.ps90Stage] : []));
  const stageView=()=>view==="engine" && ["lpc","ipc","hpc","hpt","ipt","lpt"].includes(detail.value);
  rotor.onclick=()=>{
    rotor.setAttribute("aria-pressed", String(rotor.getAttribute("aria-pressed")!=="true"));
    apply(); draw();
  };
  const reverse=has("reverserOrigin"), inlet=has("apuDoor"), access=has("apuHatch");
  const mounts=Array.from(original.keys()).some(o=>o instanceof THREE.Mesh && isSuspensionHardware(o.geometry.userData.installationRole));
  const spoilers=[...original.keys()].some(o=>o.userData.hinge?.kind==="spoiler");
  for(const [id,title] of Object.entries(AIRCRAFT_LABEL))aircraft.add(new Option(title,id));
  aircraft.value=model.aircraftId;
  aircraft.onchange=()=>{params.set("model",aircraft.value);params.set("extension","50");location.search=params.toString();};
  function draw(){
    camera.near=THREE.MathUtils.clamp(camera.position.distanceTo(controls.target)*.009,.005,.2);
    camera.updateProjectionMatrix();
    apron.visible=(view==="doors"||view==="exterior") && camera.position.y>model.groundY;
    renderer.render(scene,camera);
  }
  const driveView=()=>view==="tail" && detail.value.endsWith("drive");
  const spoilerView=()=>view==="wing" && ["spoilers","linkage"].includes(detail.value);
  const wheelView=()=> (view==="main"||view==="nose") && detail.value==="wheels";
  const brakes=()=>view==="main" && detail.value==="brakes";
  function apply(t=slider.valueAsNumber/100){
    const gear=view==="main"||view==="nose";
    const control=detail.value==="elevdrive"?"elevator":detail.value==="ruddrive"?"rudder":detail.value as TailControl;
    const tail=view==="tail"?{...neutralTail,[control]:tailDegrees(control,t)}:neutralTail;
    original.forEach((v,o)=>o.visible=v);
    pose(gear?t:1,view==="wing" && !spoilerView()?t:0,spoilerView()?t:0);
    for(const p of model.parts.values()){
      const isolated=views[view].length>1;
      if(isolated)p.group.visible=views[view].includes(p.id);
      if(view==="systems")p.group.visible=p.id===detail.value;
      if(view==="engine" && detail.value==="installed" && views.wing.includes(p.id))p.group.visible=true;
      if(view==="doors" && hiddenDoorSystems.has(p.id))p.group.visible=false;
      for(const m of p.group.children){
        if(!(m instanceof THREE.Mesh))continue;
        const data=m.geometry.userData;
        if(isolated && m.userData.side===-1 && view!=="tail" && view!=="systems")m.visible=false;
        if(view==="wing" && detail.value==="track"){
          m.visible=m.userData.side===1 && m.geometry.name.includes("flap-track-2-") && !data.trackFairing;
        }
        if(view==="wing" && detail.value==="linkage"){
          m.visible=m.userData.side===1 && (data.spoilerNumber===2 || data.spoilerHardware===2);
        }
        if(view==="apu" && detail.value==="unit"){
          const zone=data.apuZone;
          m.visible=data.apuLayer==="internal" && (zone ?
            ["case","compressors","core","gear","generator","accessory","line","support"].includes(zone)
            : !/exhaust-(duct|pipe|inner-wall|wall-band-clamps)|intake-duct|inlet-duct|silencer|intake-throat|inlet-throat|door-|inlet-actuator/.test(data.apuRole));
        }
        if(view==="engine" && detail.value==="mount" && p.id==="nacelles")
          m.visible=m.userData.side===1 && isSuspensionHardware(data.installationRole);
        if(view==="nose" && (data.gearBrace||data.retract))m.visible=true;
        if(gear && detail.value!=="bay" && (data.gearWell||data.bayOpening||data.mainBay||
          data.mainPanel||data.doorGrid||data.gearDoor||data.inner737||
          /^(main-door-|nose-bay-|nose-leg-door|main-strut-door)/.test(m.geometry.name)))m.visible=false;
        if(brakes() && /tyre|wheel-hub|wheel-hardware|wheel-valve|wheel-port|hubcap/.test(m.geometry.name))
          m.visible=false;
        if(view==="doors"){
          if(data.cabinRole)m.visible=true;
          const panel=data.airframeDoor as DoorPanel|undefined;
          if(panel){
            const selected=panel.door.id===detail.value;
            m.visible=panel.action!=="hold"||selected;
            applyDoorMotion(m,selected?t:0);
          }
        }
        if(view==="tail"&&data.tailMount){
          applyTailMotion(m,tail);
          if(driveView() && (control==="rudder" ? data.side===0 && data.cover===-1
              : data.side===1 && data.cover===1)) m.visible=false;
        }
        if(view==="apu" && (data.apuDoor||data.apuHatch||data.apuLink))
          applyApuMotion(m,t,access?t:0);
        if(view==="engine" && data.reverserOrigin)applyReverserMotion(m,t,data.reverserOrigin);
        if(view==="engine"){
          const unit=data.engineUnit ?? data.ps90Stage;
          const mode=detail.value;
          if(data.genericAccessory)m.visible=false;
          if(mode==="core" && ((p.id==="nacelles" && unit!=="fan" && unit!=="nozzle")
            || m.geometry.name.includes("bypass-inner-wall")))m.visible=false;
          if(mode==="fan" && !data.ps90Fan && unit!=="fan")m.visible=false;
          if(mode==="chamber" && !data.ps90Chamber && unit!=="chamber")m.visible=false;
          if(mode==="mixer" && data.ps90Exhaust!=="mixer" && unit!=="mixer" && m.geometry.name!=="rb-exhaust-cone")m.visible=false;
          if(mode==="nozzle" && !data.ps90Exhaust && unit!=="nozzle" && unit!=="mixer")m.visible=false;
          if(mode==="mixing" && !["mixer","back"].includes(data.ps90Exhaust))m.visible=false;
          if(mode==="reverse" || mode==="actuators"){
            if((!data.ps90Reverser && unit!=="reverse") ||
              (mode==="actuators" && data.reverserMotion?.role==="sleeve"))m.visible=false;
          }
          if(stageView() && (unit!==mode || (rotor.getAttribute("aria-pressed")==="true" && !data.spin)))m.visible=false;
        }
      }
    }

    el.querySelector("output")!.value=slider.value+"%";
    params.set("unit",view);
    params.set("extension",slider.value);
    params.set("detail",detail.value);
    if(location.search!=="?"+params)history.replaceState(null,"","?"+params);
  }
  function visibleBounds(){
    const bounds=new THREE.Box3();
    for(const p of model.parts.values())if(p.group.visible && !(view==="engine" && views.wing.includes(p.id)))
      for(const m of p.group.children)if(m instanceof THREE.Mesh && m.visible){
        const d=m.geometry.userData;
        if(brakes() && !m.geometry.name.includes("wheel-brake"))continue;
        if(wheelView() && !/(^|-)tyre$/.test(m.geometry.name))continue;
        if(driveView() && (p.id!==(detail.value==="ruddrive"?"vtail":"htail") ||
          d.tailDrive!==1 || d.side===-1))continue;
        if(spoilerView() && (!d.spoilerNumber || (detail.value==="linkage" && d.spoilerNumber!==2)))continue;
        bounds.expandByObject(m,true);
      }
    return bounds;
  }
  function frame(){
    const w=el.clientWidth,h=Math.max(1,el.clientHeight-el.querySelector("header")!.offsetHeight-
      el.querySelector("nav")!.offsetHeight-el.querySelector("footer")!.offsetHeight);
    renderer.setSize(w,h);
    camera.aspect=w/h;
    camera.fov=38;
    camera.clearViewOffset();
    const target=controls.target,dir=new THREE.Vector3(-.75,.34,1);
    let extent=1;
    if(view==="exterior" && detail.value==="front"){
      // Camera at apron height. Keep both inlets and the tyre contacts in view.
      const axis=model.engineFlow.origin;
      target.set(axis.x,model.groundY+3.55,0);
      dir.set(-28,-1.85,0);
      extent=Math.max(9,(2*Math.abs(axis.z)+4.8)/camera.aspect);
      camera.fov=2*Math.atan(extent/(2*dir.length()))*180/Math.PI;
    }else if(view==="doors"){
      const d=doors.find(d=>d.id===detail.value)!;
      target.set(d.cx-(d.cargo||d.exit?0:.22),d.cy,d.pivot.z+d.side*.2);
      dir.set(d.cargo?-1:d.exit?-.36:.72,d.cargo?-.4:d.exit?.38:.10,d.side);
      if(model.aircraftId.startsWith("tu214") && (d.id==="1L"||d.id==="1R"))dir.set(-.65,.06,d.side);
      extent=Math.max(d.height*1.52,(d.width+1.94)/camera.aspect);
    }else{
      const bounds=visibleBounds();
      bounds.getCenter(target);
      const size=bounds.getSize(new THREE.Vector3());
      if(view==="wing")dir.set(1,1.35,.35);
      if(view==="tail")dir.set(1,.54,1);
      if(detail.value==="track")dir.set(-.34,.40,1);
      if(spoilerView())dir.set(1,.28,-.34);
      if(detail.value==="linkage")dir.set(.46,-1,-.28);
      if(driveView())dir.set(.12,detail.value==="ruddrive"?.16:1,detail.value==="ruddrive"?1:-.20);
      if(view==="apu"){
        if(detail.value==="unit")dir.set(-.46,.28,model.aircraftId.startsWith("b757")?-1:1);
        else dir.copy(model.apu.direction);
      }
      if(view==="main"||view==="nose")dir.set(-.52,view==="main"?.48:.12,-1);
      if(detail.value==="bay")dir.set(-.42,-1,.16);
      if(brakes())dir.set(-.66,.47,-1);
      if(wheelView())dir.set(-.38,view==="main"?.72:.1,-1);
      if(view==="engine"){
        if(detail.value==="installed")dir.set(-.23,-.27,1);
        else if(detail.value==="intake")dir.set(-1,.03,.085);
        else if(detail.value==="mixer")dir.set(1,.17,.75);
        else if(detail.value==="mixing")dir.set(.46,.13,1);
        else if(detail.value==="nozzle")dir.set(1,.08,ps90 ? .24 : .56);
        else if(detail.value==="reverse")dir.set(-.69,.16,1);
        else if(detail.value==="actuators")dir.set(1.48,.21,1);
        else if(detail.value==="mount")dir.set(-.54,.46,1);
        else if(detail.value==="fan")dir.set(-1,.055,.29);
        else if(stageView())dir.set(detail.value==="hpc"?-.32:-.54,.12,1);
        else if(detail.value==="chamber")dir.set(-.52,.17,1);
        else if(detail.value==="core")dir.set(-.38,-.16,1);
        else dir.set(-1.3,.21,1);
      }
      if(view==="exterior")dir.set(-.65,.24,1);
      if(view==="engine" && detail.value==="intake"){
        target.copy(model.engineFlow.origin);
        target.x+=.14*model.engineFlow.layout.lengthM;
        const span = 2.92*model.engineFlow.layout.fanRadiusM;
        size.set(0,span,span);
      }
      const across=new THREE.Vector3().crossVectors(camera.up,dir).normalize();
      const up=new THREE.Vector3().crossVectors(dir,across).normalize();
      const span=(v:THREE.Vector3)=>Math.abs(v.x)*size.x+Math.abs(v.y)*size.y+Math.abs(v.z)*size.z;
      extent=1.12*Math.max(span(up),span(across)/camera.aspect)+.19*span(dir.clone().normalize());
    }
    if(view==="engine" && ["mixer","mixing","nozzle","reverse","actuators"].includes(detail.value))extent*=.89;
    if(view==="engine" && stageView())extent*=.91;
    if(driveView())extent=Math.max(.56,extent*1.35);
    if(detail.value==="linkage")extent*=1.08;
    controls.maxDistance=Math.max(160,extent*4);
    camera.position.copy(target).addScaledVector(dir.normalize(),extent/(2*Math.tan(camera.fov*Math.PI/360)));
    sun.target.position.copy(target);
    sun.position.copy(target).add(new THREE.Vector3(-7,10,dir.z*9));
    fill.position.set(6,2,dir.z*4);
    const r=Math.max(2,Math.min(32,extent));
    Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r});
    sun.shadow.normalBias=extent<3?.0009:.005;
    sun.shadow.camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function select(next:View,fromUrl=false){
    view=next;
    document.title=AIRCRAFT_LABEL[model.aircraftId]+" · "+views[view][0];
    for(const b of el.querySelectorAll("nav button"))b.setAttribute("aria-pressed",String((b as HTMLElement).dataset.view===view));
    detail.replaceChildren();
    const add=(id:string,title:string)=>detail.add(new Option(title,id));
    if(view==="main"||view==="nose"){add("leg","Стойка");add("wheels",view==="main"?"Колёса и тормоза":"Колёса");if(view==="main")add("brakes","Тормоза без колёс");add("bay","С нишей и створками");}
    if(view==="exterior"){add("overall","Общий ракурс");add("front","Спереди · установка двигателей");}
    if(view==="systems")for(const [id,title] of Object.entries(systems))add(id,title+" · схема");
    if(view==="doors")for(const d of doors)add(d.id,d.label);
    if(view==="engine"){
      add("installed","Пилон и крыло");add("pod","С гондолой");
      if(mounts)add("mount","Подвеска двигателя");
      add("core","Без гондолы");
      add("intake","Воздухозаборник");add("fan","Вентилятор");
      const stage=(key:string,name:string,n?:number)=>{
        if(n && engineUnits.has(key))add(key,name+" · "+n+" "+(n===1?"ступень":n<=4?"ступени":"ступеней"));
      };
      stage("lpc","КНД",arch.boosterStages);stage("ipc","КСД",arch.ipcStages);
      stage("hpc","КВД",arch.hpcStages);
      add("chamber","Камера сгорания");
      stage("hpt","ТВД",arch.hptStages);stage("ipt","ТСД",arch.iptStages);stage("lpt","ТНД",arch.lptStages);
      if(ps90){add("mixer","Лепестковый смеситель");add("mixing","Камера смешения в разрезе");}
      else if(engineUnits.has("mixer"))add("mixer","Кольцевой смеситель");
      add("nozzle","Реактивное сопло");
      if(reverse){
        add("reverse","Реверсивное устройство");
        if(model.engineFlow.layout.style!=="cfm5b")add("actuators","Реверс без обтекателя");
      }
    }
    if(view==="apu"){add("unit",model.apu.name);add("installed","Впуск и выхлоп");}
    if(view==="wing" && spoilers){add("flaps","Закрылки и предкрылки");add("track","Каретка закрылка");add("spoilers","Спойлеры");add("linkage","Привод спойлера");}
    if(view==="tail"){add("elevator","Руль высоты");add("rudder","Руль направления");add("trim","Стабилизатор");add("elevdrive","Привод руля высоты");add("ruddrive","Привод руля направления");}
    const requested=params.get("detail");
    if(fromUrl && requested && [...detail.options].some(o=>o.value===requested))detail.value=requested;
    detail.hidden=!detail.length;
    rotor.hidden=!stageView();
    rotor.setAttribute("aria-pressed","false");
    slider.value=fromUrl?params.get("extension")??"50":"50";
    label.querySelector("span")!.textContent=view==="engine"?"Реверс":view==="apu"?"Створки":view==="wing"?"Выпуск":"Ход";
    label.hidden=view==="systems"||view==="exterior"||(view==="engine"&&(!reverse||!["installed","pod","reverse","actuators"].includes(detail.value)))||(view==="apu"&&(detail.value==="unit"||(!inlet&&!access)));
    apply();frame();
  }
  for(const key of Object.keys(views) as View[]){
    const b=document.createElement("button");
    b.textContent=views[key][0];b.dataset.view=key;b.onclick=()=>select(key);
    el.querySelector("nav")!.append(b);
  }
  detail.onchange=()=>{params.set("detail",detail.value);params.set("extension","50");select(view,true);};
  slider.oninput=()=>{
    const track=view==="main"||view==="nose";
    const previous=track?visibleBounds().getCenter(new THREE.Vector3()):null;
    apply();
    if(previous){
      const shift=visibleBounds().getCenter(new THREE.Vector3()).sub(previous);
      controls.target.add(shift);
      camera.position.add(shift);
      sun.position.add(shift);
      sun.target.position.add(shift);
      controls.update();
    }
    draw();
  };
  el.querySelector<HTMLButtonElement>("footer button")!.onclick=frame;
  controls.addEventListener("change",draw);
  window.addEventListener("resize",frame);
  select(view,true);
}
