import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";
import { applyReverserMotion } from "./reverser757.ts";
import "./leapReview.css";

import { reviewLighting } from "./reviewLighting.ts";

// Camera stations in metres about the inlet. Height and width are the
// minimum visible field in the plane through the observation target.
const views = {
  intake:   ["Вход", [-5.7,.67,4.35], [1.01,.05,.19], 3.90,4.45],
  fan:      ["Вентилятор", [-5.3,.04,.03], [.45,0,0], 3.39,3.17],
  nacelle:  ["Гондола", [.65,.55,8.95], [2.4,.13,0], 4.33,5.95],
  pylon:    ["Пилон", [.18,2.47,5.08], [2.60,1.21,.06], 2.63,4.69],
  reverser: ["Реверс", [3.65,.43,6.6], [2.8,.04,.38], 3.85,4.55],
} as const;
type View = keyof typeof views;
export function isLeapView(v: string | null): v is View {
  return v !== null && Object.hasOwn(views,v);
}

export function inspectLeap(initial: View, model: AircraftModel, renderer: THREE.WebGLRenderer,
  scene: THREE.Scene, camera: THREE.PerspectiveCamera, controls: OrbitControls,
  sun: THREE.DirectionalLight, reduceMotion: boolean) {
  const params = new URLSearchParams(location.search);
  let view = initial;
  let side = params.get("side") === "right" ? -1 : 1;
  let spin = !reduceMotion && (view === "intake" || view === "fan");
  const pane = document.createElement("section");
  pane.id = "leap-review";
  pane.innerHTML = `<header>
    <strong>A320neo <span>LEAP-1A</span></strong>
    <nav aria-label="Ракурс двигателя">${Object.entries(views).map(([v,[label]]) =>
      '<button data-view="'+v+'">'+label+'</button>').join("")}</nav>
    <a href="?model=a320neo">Редактор ↗</a></header>
    <div class="leap-actions">
      <button data-side title="Сменить двигатель"></button>
      <button data-reset>Сбросить ракурс</button>
      <button data-spin></button>
      <label>Реверс <input type="range" min="0" max="100" step="1"><output></output></label>
    </div>`;
  for (const el of document.body.children) if (el instanceof HTMLElement) el.inert = true;
  document.body.appendChild(pane);
  const canvas = renderer.domElement;
  pane.appendChild(canvas);
  canvas.setAttribute("aria-label","CFM LEAP-1A на Airbus A320neo");
  canvas.tabIndex = 0;
  const button = (name:string) => pane.querySelector<HTMLButtonElement>("[data-"+name+"]")!;
  const travel = pane.querySelector("input")!;
  travel.value = params.get("extension") ?? "50";
  const bar = pane.querySelector("header")!;
  reviewLighting(model,scene,renderer,camera,controls,sun);
  let distance = 1;
  const draw = () => renderer.render(scene,camera);
  const resize = () => {
    const w = pane.clientWidth, h = Math.max(1,pane.clientHeight - bar.offsetHeight);
    const [,,,height,width] = views[view];
    renderer.setSize(w,h);
    camera.aspect = w/h;
    camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(Math.max(height,width/camera.aspect)/(2*distance)));
    camera.updateProjectionMatrix();
    draw();
  };
  const reverse = () => {
    const amount = view === "reverser" ? travel.valueAsNumber / 100 : 0;
    for (const o of model.parts.get("nacelles")!.group.children) {
      if (!(o instanceof THREE.Mesh)) continue;
      const origin = o.geometry.userData.reverserOrigin;
      if (origin) applyReverserMotion(o,amount,origin);
    }
    pane.querySelector("output")!.value = travel.value+"%";
    if (view === "reverser") params.set("extension",travel.value);
    else params.delete("extension");
    history.replaceState(null,"","?"+params);
    draw();
  };
  const animate = () => {
    button("spin").textContent = spin ? "Остановить" : "Вращать";
    button("spin").setAttribute("aria-pressed",String(spin));
    let last = performance.now();
    renderer.setAnimationLoop(spin && view !== "reverser" ? () => {
      const now = performance.now();
      const elapsed = Math.min(.1,(now-last)/1000);
      last = now;
      for (const o of model.parts.get("engines")!.group.children) {
        if (o.userData.spin === "lp") o.rotation.x -= .46 * elapsed;
      }
      draw();
    } : null);
  };
  const restore = () => {
    const [label,eye,target] = views[view];
    const {layout,origin} = model.engineFlow;
    const point = ([x,y,z]: readonly number[]) =>
      new THREE.Vector3(origin.x-layout.spinnerX+x, origin.y+y, side*(origin.z+z));
    controls.target.copy(point(target));
    camera.position.copy(point(eye));
    distance = camera.position.distanceTo(controls.target);
    sun.target.position.copy(point([2,0,0]));
    sun.position.set(-17,26,side*17).add(sun.target.position);
    controls.update();
    document.title = "Airbus A320neo · LEAP-1A · "+label;
    pane.dataset.pose = view;
    button("side").title = side > 0 ? "Перейти к правому двигателю" : "Перейти к левому двигателю";
    params.set("view",view);
    if (side < 0) params.set("side","right");
    else params.delete("side");
    button("side").textContent = side > 0 ? "Левый двигатель" : "Правый двигатель";
    button("spin").hidden = view === "reverser";
    pane.querySelector("label")!.hidden = view !== "reverser";
    for (const b of pane.querySelectorAll("button[data-view]")) b.setAttribute("aria-pressed",String(b.getAttribute("data-view") === view));
    reverse();
    animate();
    resize();
  };
  for (const b of pane.querySelectorAll<HTMLButtonElement>("button[data-view]")) b.onclick = () => {
    const next = b.dataset.view ?? null;
    if (isLeapView(next)) view = next;
    restore();
  };
  button("side").onclick = () => { side *= -1; restore(); };
  button("reset").onclick = restore;
  button("spin").onclick = () => { spin = !spin; animate(); };
  travel.oninput = reverse;
  restore();
  controls.addEventListener("change",draw);
  new ResizeObserver(resize).observe(bar);
  window.addEventListener("resize",resize);
}
