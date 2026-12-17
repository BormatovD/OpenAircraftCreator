import { Box3, Mesh, Vector3 } from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { buildAircraft, type AircraftModel } from "../web/scene/aircraft.ts";

type Reference = number | readonly [min: number, max: number];
interface AirframeReference {
  length: number;
  span: number;
  height: Reference;
  wheelbase: number;
  track: number;
  nacelleLength?: number;
  inlet?: number;
  nacelleWidth?: number;
  clearance?: number;
}
const a319 = { length: 33.84, span: 34.10, height: 11.76, wheelbase: 11.039, track: 7.59 };
const a320 = { ...a319, length: 37.57, wheelbase: 12.64 };
const a321 = { ...a319, length: 44.51, wheelbase: 16.906 };
const b757 = { length: 47.32, span: 38.05, height: [13.49, 13.74], wheelbase: 18.29, track: 7.32 } as const;
const tu214 = { length: 46.14, span: 41.84, height: 13.90, wheelbase: 16.967, track: 7.82,
  nacelleLength: 6.15, inlet: 14.25, nacelleWidth: 2.36, clearance: .87 };
const references: Record<string, AirframeReference> = {
  a319ceo: { ...a319, nacelleLength: 4.44 }, a319neo: { ...a319, span: 35.80 },
  a320ceo: { ...a320, nacelleLength: 4.44 }, a320neo: { ...a320, span: 35.80 },
  a321ceo: { ...a321, nacelleLength: 4.44 }, a321neo: { ...a321, span: 35.80 },
  "b737-300": { length: 33.40, span: 28.88, height: 11.13, wheelbase: 12.45, track: 5.23 },
  "b737-800": { length: 39.47, span: 35.79, height: 12.50, wheelbase: 15.60, track: 5.72, nacelleLength: 5.16, clearance: .48 },
  "b737-8": { length: 39.47, span: 35.92, height: 12.30, wheelbase: 15.60, track: 5.72 },
  "b757-200-rb": { ...b757, nacelleLength: 5.50, inlet: 16.84, nacelleWidth: 2.46 },
  "b757-200-pw": { ...b757, nacelleLength: 6.05, inlet: 16.61, nacelleWidth: 2.69 },
  "tu214-ps90a": tu214, "tu214-ps90a-published-limit": tu214, "tu214-ps90a-factory": tu214,
};

const position = new Vector3();
function vertices(mesh: Mesh, visit: (p: Vector3) => void) {
  const attribute = mesh.geometry.getAttribute("position");
  for (let i = 0; i < attribute.count; i++) {
    position.fromBufferAttribute(attribute, i).applyMatrix4(mesh.matrixWorld);
    if (!Number.isFinite(position.x + position.y + position.z)) {
      throw new Error(`Invalid mesh vertex in ${mesh.userData.partId}/${mesh.geometry.name}`);
    }
    visit(position);
  }
}

function bounds(meshes: Mesh[]): Box3 {
  const box = new Box3();
  for (const mesh of meshes) vertices(mesh, p => box.expandByPoint(p));
  if (box.isEmpty()) throw new Error("Missing geometry for dimension");
  return box;
}

function meshes(model: AircraftModel, ...parts: string[]): Mesh[] {
  return parts.flatMap(id => model.parts.get(id)?.group.children.filter((o): o is Mesh => o instanceof Mesh && o.visible) ?? []);
}

function tyres(model: AircraftModel, part: string) {
  const wheels = meshes(model, part).filter(mesh => mesh.geometry.name === "tyre"
    || mesh.geometry.name.endsWith("-tyre"));
  return wheels.map(mesh => {
    const box = bounds([mesh]);
    return { center: box.getCenter(new Vector3()), lowerY: box.min.y };
  });
}
const average = (values: number[]) => {
  if (!values.length) throw new Error("No tyres found");
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

function report(id: string, model: AircraftModel) {
  model.root.updateMatrixWorld(true);
  const reference = references[id];
  const def = AIRCRAFT[id];
  const hull = bounds(meshes(model, "fuselage").slice(0, 1));
  const solids = (m: Mesh) => !/-static-(base|wick)$/.test(m.geometry.name);
  const exterior = bounds(meshes(model, "fuselage", "wing.box", "wing.highLift", "wingtips", "htail", "vtail", "nacelles").filter(solids));
  const tail = bounds(meshes(model, "htail").filter(solids));
  const nacelle = bounds(meshes(model, "nacelles").filter(m => m.userData.side === 1
    && ["skin","cowlDoor"].includes(m.geometry.userData.installationRole)));
  const fans = meshes(model, "engines").filter(m => m.userData.side === 1
    && (m.userData.tone === "fanBlade" || (m.userData.spin === "lp" && m.userData.offset?.x === -1.2)));
  let fanRadius = 0;
  for (const mesh of fans) vertices(mesh, p => {
    fanRadius = Math.max(fanRadius, Math.hypot(p.y - model.engineFlow.origin.y, p.z - model.engineFlow.origin.z));
  });
  if (!fanRadius) throw new Error(`${id}: fan blade mesh missing`);
  const main = tyres(model, "gear.main");
  const nose = tyres(model, "gear.nose");
  const track = average(main.filter(w => w.center.z > 0).map(w => w.center.z))
    - average(main.filter(w => w.center.z < 0).map(w => w.center.z));
  const values: Record<string, [actual: number, reference: Reference | undefined]> = {
    length: [exterior.max.x - exterior.min.x, reference.length],
    bodyLength: [hull.max.x - hull.min.x, def.fuselage.lengthM],
    span: [exterior.max.z - exterior.min.z, reference.span],
    height: [exterior.max.y - model.groundY, reference.height],
    bodyWidth: [hull.max.z - hull.min.z, def.fuselage.widthM],
    bodyHeight: [hull.max.y - hull.min.y, def.fuselage.heightM],
    tailSpan: [tail.max.z - tail.min.z, def.htail.spanM],
    wheelbase: [average(main.map(w => w.center.x)) - average(nose.map(w => w.center.x)), reference.wheelbase],
    track: [track, reference.track],
    tyreGround: [Math.max(...[...main, ...nose].map(w => Math.abs(w.lowerY - model.groundY))), 0],
    fan: [2 * fanRadius, def.engine.fanDiameterM],
    nacelleWidth: [nacelle.max.z - nacelle.min.z, reference.nacelleWidth ?? def.engine.nacelleWidthM],
    nacelleLength: [nacelle.max.x - nacelle.min.x, reference.nacelleLength],
    inlet: [nacelle.min.x - hull.min.x, reference.inlet],
    clearance: [nacelle.min.y - model.groundY, reference.clearance],
  };
  return Object.entries(values).map(([metric, [actual, target]]) => {
    const [min, max] = typeof target === "number" ? [target, target] : target ?? [-Infinity, Infinity];
    const delta = actual < min ? actual - min : actual > max ? actual - max : 0;
    return { id, metric, actual, target: target ?? null, delta: target === undefined ? null : delta };
  });
}

const requested = process.argv.slice(2).filter(arg => arg !== "--json" && arg !== "--check");
const selected = requested.length ? requested : Object.keys(AIRCRAFT);
const results = selected.flatMap(id => {
  const def = AIRCRAFT[id];
  if (!def || !references[id]) throw new Error(`Unknown aircraft or missing audit reference: ${id}`);
  const model = buildAircraft(def);
  try {
    return report(id, model);
  } finally {
    model.root.traverse(object => { if (object instanceof Mesh) object.geometry.dispose(); });
  }
});
if (process.argv.includes("--check")) {
  // Regression thresholds on the rendered geometry, not aircraft tolerances.
  const tolerance: Record<string,number> = {
    length:.075, span:.07, tailSpan:.025, track:.001, wheelbase:.001, tyreGround:.001, clearance:.01,
  };
  for (const row of results) {
    if (row.delta !== null && Math.abs(row.delta)>tolerance[row.metric])
      throw new Error(`${row.id}: ${row.metric} deviation ${row.delta} m`);
  }
}
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log("id\tmetric\tmesh_m\treference_m\tdelta_m");
  for (const row of results) {
    const target = typeof row.target === "number" ? row.target.toFixed(3) : row.target?.join("–") ?? "—";
    console.log(`${row.id}\t${row.metric}\t${row.actual.toFixed(3)}\t${target}\t${row.delta?.toFixed(3) ?? "—"}`);
  }
}
