import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { a320ApuRotor } from "../web/scene/a320ApuRotor.ts";

const parts = a320ApuRotor();
const radius = (vertex: THREE.Vector3) => Math.hypot(vertex.y, vertex.z);
const epsilon = 1e-6;

function part(name: string) {
  const geometry = parts.find(geometry => geometry.name === name);
  assert.ok(geometry, name);
  return geometry;
}

function bounds(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  return geometry.boundingBox!;
}

function vertices(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute("position");
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
}

function islands(geometry: THREE.BufferGeometry) {
  const positionsOnly = geometry.clone();
  positionsOnly.deleteAttribute("normal");
  const welded = mergeVertices(positionsOnly, epsilon);
  const points = vertices(welded);
  const parents = points.map((_, i) => i);
  const root = (vertex: number) => {
    while (vertex !== parents[vertex]) {
      parents[vertex] = parents[parents[vertex]];
      vertex = parents[vertex];
    }
    return vertex;
  };
  const index = welded.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i));
    parents[root(index.getX(i + 1))] = a;
    parents[root(index.getX(i + 2))] = a;
  }
  const groups = new Map<number, THREE.Vector3[]>();
  for (const [i, point] of points.entries()) {
    const key = root(i);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(point);
  }
  positionsOnly.dispose();
  welded.dispose();
  return [...groups.values()];
}

const moving = new Set([
  "APU single spool shaft", "Drive coupling grooves", "Spool bearing inner races",
  "Load compressor impeller disc", "Load compressor impeller blades and splitters",
  "Power compressor impeller disc", "Power compressor impeller blades and splitters",
  "First turbine wheel disc", "First turbine wheel blades", "Second turbine wheel disc",
  "Second turbine wheel blades", "Exhaust centrebody",
]);

test("131-9A cutaway fits its shell and keeps the mesh and triangle budgets", () => {
  assert.ok(parts.length <= 30);
  assert.equal(new Set(parts.map(geometry => geometry.name)).size, parts.length);
  const validFinish = new Set(["steel", "alloy", "dark", "hot", "brass", "ceramic", "iron"]);
  let triangles = 0;
  let movingPresent = 0;
  for (const geometry of parts) {
    const { name, userData } = geometry;
    const expectedRotor = moving.has(name);
    assert.equal(userData.apuRotor, expectedRotor ? true : undefined, name);
    movingPresent += Number(expectedRotor);
    assert.ok(validFinish.has(userData.apuFinish), name);
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const index = geometry.getIndex()!;
    const n = new THREE.Vector3();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    assert.equal(position.count, normal.count, name);
    for (const [i, vertex] of vertices(geometry).entries()) {
      assert.ok(vertex.toArray().every(Number.isFinite), name);
      assert.ok(vertex.x >= .455 - epsilon && vertex.x <= 1.505 + epsilon, name);
      const limit = vertex.x > 1.41 ? Math.max(.181, .23 - (vertex.x - 1.41) * .049 / .08) : .23;
      assert.ok(radius(vertex) < limit, name);
      assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < epsilon, name);
    }
    assert.equal(index.count % 3, 0, name);
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1)).sub(a);
      c.fromBufferAttribute(position, index.getX(i + 2)).sub(a);
      assert.ok(b.cross(c).lengthSq() > 0, `${name}, triangle ${i / 3}`);
    }
    triangles += index.count / 3;
  }
  assert.equal(movingPresent, moving.size);
  assert.ok(triangles <= 65_000, `${triangles} triangles`);
});

test("Both compressor eyes face the central plenum and both turbine stages open towards the exhaust", () => {
  const load = bounds(part("Load compressor impeller blades and splitters"));
  const loadDisc = bounds(part("Load compressor impeller disc"));
  const igv = bounds(part("Load compressor inlet guide vanes"));
  const power = bounds(part("Power compressor impeller blades and splitters"));
  const powerDisc = bounds(part("Power compressor impeller disc"));
  assert.ok(load.min.x > .56 && igv.max.x < .77);
  assert.ok(load.max.x - loadDisc.max.x > .020 && loadDisc.min.x < load.min.x);
  assert.ok(power.min.x > .99 && powerDisc.max.x < 1.105);
  assert.ok(powerDisc.min.x - power.min.x > .020 && powerDisc.max.x > power.max.x);
  for (const geometry of parts.filter(geometry => geometry.name !== "APU single spool shaft")) {
    const index = geometry.getIndex()!;
    const position = geometry.getAttribute("position");
    for (let i = 0; i < index.count; i += 3) {
      const a = position.getX(index.getX(i));
      const b = position.getX(index.getX(i + 1));
      const c = position.getX(index.getX(i + 2));
      assert.ok(Math.max(a, b, c) <= .771 || Math.min(a, b, c) >= .989, geometry.name);
    }
  }

  const firstVanes = bounds(part("First turbine nozzle guide vanes"));
  const secondVanes = bounds(part("Second turbine nozzle guide vanes"));
  const firstBlades = bounds(part("First turbine wheel blades"));
  const secondBlades = bounds(part("Second turbine wheel blades"));
  assert.ok(firstVanes.max.x < firstBlades.min.x && firstBlades.max.x < secondVanes.min.x);
  assert.ok(secondVanes.max.x < secondBlades.min.x && secondBlades.max.x < 1.41);
  assert.ok(Math.abs(bounds(part("Exhaust centrebody")).max.x - 1.505) < epsilon);

  for (const name of ["Combustor annular outer liner", "Combustor inner return liner", "Power compressor discharge transition",
    "Load compressor shroud and diffuser walls", "Power compressor shroud and diffuser walls", "Turbine nozzle platforms and blade shrouds"]) {
    const box = bounds(part(name));
    assert.ok(box.min.z >= -epsilon && box.max.z > .1, name);
  }
});

test("Load compressor has sixteen stationary, thick, individually separated guide vanes", () => {
  const vanes = part("Load compressor inlet guide vanes");
  const individual = islands(vanes);
  const angles = individual.map(points => {
    const sum = points.reduce((total, point) => total.add(point), new THREE.Vector3());
    const radii = points.map(radius);
    assert.ok(Math.min(...radii) < .049 && Math.max(...radii) > .135);
    return Math.atan2(sum.z, sum.y);
  }).sort((a, b) => a - b);
  assert.equal(angles.length, 16);
  for (let i = 1; i < angles.length; i++) {
    assert.ok(Math.abs(angles[i] - angles[i - 1] - Math.PI / 8) < epsilon);
  }
});

test("Each rotating airfoil reaches its own impeller or turbine disc", () => {
  const caster = new THREE.Raycaster();
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  for (const [compressor, direction] of [["Load", -1], ["Power", 1]] as const) {
    const disc = new THREE.Mesh(part(`${compressor} compressor impeller disc`), material);
    const blades = islands(part(`${compressor} compressor impeller blades and splitters`));
    for (const blade of blades) {
      const root = Math.min(...blade.map(radius));
      for (const ring of [root, .2035]) {
        const attached = blade.some(vertex => {
          if (Math.abs(radius(vertex) - ring) > .0007) return false;
          caster.set(new THREE.Vector3(vertex.x - direction * .5, vertex.y, vertex.z), new THREE.Vector3(direction, 0, 0));
          const hits = caster.intersectObject(disc);
          return hits.length && hits[0].distance < .5 && hits.at(-1)!.distance > .5;
        });
        assert.ok(attached, `${compressor} compressor blade at radial station ${ring}`);
      }
    }
  }
  for (const stage of ["First", "Second"]) {
    const disc = new THREE.Mesh(part(`${stage} turbine wheel disc`), material);
    const blades = islands(part(`${stage} turbine wheel blades`));
    for (const blade of blades) {
      const root = Math.min(...blade.map(radius));
      const attached = blade.some(vertex => {
        if (radius(vertex) > root + epsilon) return false;
        const radial = new THREE.Vector3(0, vertex.y, vertex.z).normalize();
        caster.set(new THREE.Vector3(vertex.x, 0, 0), radial);
        const hits = caster.intersectObject(disc);
        return hits.length && hits.at(-1)!.distance > root;
      });
      assert.ok(attached, `${stage} turbine blade root`);
    }
  }
  material.dispose();
});
