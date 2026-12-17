// Окна и проёмы в координатах выбранного самолёта. Чертежи A321 имеют собственные
// наружные контуры; опубликованная координата прохода хранится отдельно в исходном JSON.
import A321 from "../../data/ac/a321-doors.json" with { type: "json" };
import { type AircraftDefinition } from "../../src/definition.ts";
import { S, type Feature } from "./shapeSet.ts";
import { fuselagePlugs, modelX } from "./shapes.ts";

/** Dense A321neo uses the Cabin Flex door arrangement. */
const ownA321 = (def: AircraftDefinition) => def.id === "a321ceo" || def.id === "a321neo";

/** Перенос координат с собственного чертежа варианта при дополнительном удлинении рычагом. */
function ownX(def: AircraftDefinition, x: number): number {
  const referenceLengthM = def.fuselage.shapeStretch?.referenceLengthM ?? def.fuselage.lengthM;
  const extra = (def.fuselage.lengthM - referenceLengthM) / 2;
  const forwardM = def.fuselage.shapeStretch?.forwardM ?? 0;
  const offset = (station: number) => x < station ? 0 : Math.max(extra, station - x);
  return x + offset(S().plugFwd) + offset(S().plugAft + forwardM);
}

function a321Doors(def: AircraftDefinition) {
  return def.id === "a321neo" && def.cabinLayout?.id === "a321-244" ? A321.variants.acfXlr : A321.variants.standard;
}

const featuresOnSide = (side: 1 | -1) => S().featuresBySide?.[side === -1 ? "left" : "right"] ?? S().features;

// AC drawings index the left elevation by -1. In the 3D scene the
// nose is at -X, so the passenger on the left sits at +Z.
export const drawingSide = (side:1|-1):1|-1 => S().featuresBySide ? (side===1?-1:1) : side;

export function cabinOpenings(def: AircraftDefinition, side: 1 | -1 = -1): Feature[] {
  if (ownA321(def)) return a321Doors(def).cabinOpenings.map((q) => {
    const b = q.exteriorBBox;
    const x0 = ownX(def, b.x0);
    return { kind: q.kind, x0, x1: x0 + b.x1 - b.x0, y0: b.y0, y1: b.y1 };
  });
  let openings = featuresOnSide(side).filter((q) => q.kind === "door" || q.kind === "exit");
  if (def.id === "b737-300") {
    const overwing = openings.filter(q => q.kind === "exit");
    openings = openings.filter(q => q.kind !== "exit" || q === overwing[0]);
  }
  if (def.id === "b737-8" && def.cabinLayout?.id === "b38m-210") {
    // D6-38A004 §2.7.1, 737-8-200 mid exit station, both sides.
    const center = 25.20 * S().baseLengthM / 39.47;
    openings = [...openings, { kind: "exit", x0: center - .43, x1: center + .43, y0: -.44, y1: 1.29 }];
  }
  return openings.map((q) => {
    const x0 = modelX(def.fuselage.lengthM, q.x0);
    const placed = { ...q, x0, x1: x0 + q.x1 - q.x0 };
    if (q.poly && x0 !== q.x0) placed.poly = q.poly.map(([x, y]) => [x + (x0 - q.x0), y]);
    return placed;
  });
}

/** Только наружный контур грузовых люков, без подмены его размерами свободного проёма. */
export function cargoOpenings(def: AircraftDefinition): Feature[] {
  if (ownA321(def)) return a321Doors(def).cargoOpenings.map((q) => {
    const b = q.exteriorBBox;
    const x0 = ownX(def, b.x0);
    return { kind: "cargo", x0, x1: x0 + b.x1 - b.x0, y0: b.y0, y1: b.y1 };
  });
  if(def.id.startsWith("a319")){
    // Airbus AC A319 2-7-0 figs. 016–018. The aft compartment also
    // provides the internal route to the bulk compartment on this layout.
    return [[8.16,1.88,-1.89,-.59],[20.58,1.88,-1.88,-.59]]
      .map(([x,width,y0,y1])=>{
        const cx=ownX(def,x);
        return {kind:"cargo",x0:cx-width/2,x1:cx+width/2,y0,y1};
      });
  }
  if(def.shapeSet==="b737"){
    // Boeing D6-58325-6 §2.7.7 and D6-38A004 §2.7.1. The
    // 737-800 and MAX share the lower-lobe station on this body length.
    const classic=def.id==="b737-300";
    return [[classic?8.54:8.53,-1.76,-.86],[classic?22.11:27.97,-1.64,-.77]]
      .map(([x,y0,y1])=>{
        const cx=ownX(def,x);
        return {kind:"cargo",x0:cx-.61,x1:cx+.61,y0,y1};
      });
  }
  if(def.id==="a320neo"||def.id==="a320ceo"){
    // AC 2-7-0. Keep forward and bulk holds relative to the nose and
    // tail. The aft container door follows the wing on the centre barrel.
    const delta=def.fuselage.lengthM-37.57;
    const aft=Math.min(22.69+delta/2,26.29+delta-1.6);
    return [[8.16,1.88,-1.89,-.59],[aft,1.88,-1.88,-.59],[26.29+delta,1,-1.57,-.75]]
      .map(([x,width,y0,y1])=>({kind:"cargo",x0:x-width/2,x1:x+width/2,y0,y1}));
  }
  return S().cargo.map(([x, width, y0, y1]) => {
    const x0 = modelX(def.fuselage.lengthM, x);
    return { kind: "cargo", x0, x1: x0 + width, y0, y1 };
  });
}

/** Окна следуют за вставками; в местах собственных дверей и выходов окон нет. */
export function cabinWindows(def: AircraftDefinition, side: 1 | -1 = -1): Feature[] {
  const L = def.fuselage.lengthM;
  const drawn = featuresOnSide(side).filter((q) => q.kind === "window").sort((a, b) => a.x0 - b.x0);
  const steps = drawn.slice(1).map((w, i) => w.x0 - drawn[i].x0).filter((v) => v > 0).sort((a, b) => a - b);
  const pitch = steps.length ? steps[Math.floor(steps.length / 2)] : 0.5334;
  const openings = cabinOpenings(def, side);
  const windows: Feature[] = [];
  for (const [i, w] of drawn.entries()) {
    windows.push(w);
    const next = drawn[i + 1];
    if (!next || next.x0 - w.x0 < 1.6 * pitch) continue;
    // На A320 часть окон скрыта крылом. У A321 старые выходы A320 также заменены окнами.
    for (let x = w.x0 + pitch; x < next.x0 - 0.6 * pitch; x += pitch)
      windows.push({ ...w, x0: x, x1: x + w.x1 - w.x0 });
  }
  const plugs = fuselagePlugs(L);
  const extra: Feature[] = [];
  for (const [station, delta] of [[plugs.forward, plugs.forwardM], [plugs.aft, plugs.aftM]]) {
    if (delta <= 0) continue;
    const before = windows.filter((w) => w.x0 < station).at(-1);
    if (!before) continue;
    const start = modelX(L, before.x0 - 1e-6);
    const plugStart = modelX(L, station - 1e-6);
    for (let x = start + pitch; x < plugStart + delta - 0.05; x += pitch)
      extra.push({ ...before, x0: x, x1: x + before.x1 - before.x0 });
  }
  const candidates = [
    ...windows.map((q) => { const x0 = modelX(L, q.x0); return { ...q, x0, x1: x0 + q.x1 - q.x0 }; }),
    ...extra,
  ].sort((a, b) => a.x0 - b.x0);
  const placed: Feature[] = [];
  for (const w of candidates) {
    if (openings.some((d) => w.x1 > d.x0 - 0.08 && w.x0 < d.x1 + 0.08)) continue;
    if (!placed.length || w.x0 - placed.at(-1)!.x0 >= 0.8 * pitch) placed.push(w);
  }
  return placed;
}

/** The skin and the inner trim share the exact same pane stations. Overwing
 * exit glazing is recorded separately from free cabin windows in AC 2-2-0. */
export function cabinPanes(def: AircraftDefinition, side: 1 | -1): Feature[] {
  const placed = cabinWindows(def, drawingSide(side));
  if (def.id !== "a320ceo" && def.id !== "a320neo") return placed;
  const features = featuresOnSide(side);
  for (const exit of features.filter(q => q.kind === "exit")) {
    const dx = modelX(def.fuselage.lengthM, exit.x0) - exit.x0;
    for (const w of features) {
      if (w.kind === "window" && w.x0 >= exit.x0 && w.x1 <= exit.x1 && w.y0 >= exit.y0 && w.y1 <= exit.y1)
        placed.push({ ...w, x0: w.x0 + dx, x1: w.x1 + dx });
    }
  }
  return placed.sort((a, b) => a.x0 - b.x0);
}
