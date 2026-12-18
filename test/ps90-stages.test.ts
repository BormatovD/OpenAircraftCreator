import assert from "node:assert/strict";
import { test } from "node:test";
import type { BufferGeometry } from "three";
import { TU214_PS90A } from "../src/aircraft/tu214.ts";
import { ps90Stages } from "../web/scene/ps90Stages.ts";
import { coreRadiusFor } from "../web/scene/shapes.ts";

// Infer separate airfoils from triangle connectivity, independent of labels
// and declared counts. Separate axial clusters are distinct rows.
function rows(g: BufferGeometry) {
  const pos = g.getAttribute("position"), index = g.index!;
  const parent = Array.from({length: pos.count}, (_, i) => i);
  function root(i: number): number {
    while (parent[i] !== i) i = parent[i];
    return i;
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i));
    parent[root(index.getX(i + 1))] = a;
    parent[root(index.getX(i + 2))] = a;
  }
  const spans = new Map<number, {min:number; max:number}>();
  for (let i = 0; i < pos.count; i++) {
    const id = root(i), x = pos.getX(i);
    const span = spans.get(id) ?? {min:x, max:x};
    span.min = Math.min(span.min, x);
    span.max = Math.max(span.max, x);
    spans.set(id, span);
  }
  const result: {min:number; max:number; count:number}[] = [];
  for (const span of [...spans.values()].sort((a,b) => a.min - b.min)) {
    const prev = result.at(-1);
    if (!prev || prev.max < span.min) result.push({...span, count:1});
    else prev.count++;
  }
  return result;
}

const e = TU214_PS90A.engine;
for (const key of ["lpc","hpc","hpt","lpt"] as const) {
  test("PS-90A blade rows and clearances / " + key, () => {
    const lengthM = 4.964/1.1;
    const rc = coreRadiusFor(e.fanDiameterM/2,e.bypassRatio);
    const pieces = ps90Stages({...e, ...e.architecture, lengthM, gearbox:e.cycle.gearbox},rc,key);
    try {
      assert.ok(pieces.every(p => p.geometry.userData.ps90Stage === key));
      const [rotor, guide] = pieces.filter(p => p.geometry.userData.bladeCounts);
      assert.equal(rotor.spin, key.slice(0,2));
      assert.equal(guide.spin, null);
      const moving = rows(rotor.geometry), fixed = rows(guide.geometry);
      assert.equal(moving.length, {lpc:2,hpc:13,hpt:2,lpt:4}[key]);
      assert.equal(fixed.length, moving.length);
      if (key === "hpt" || key === "lpt") {
        assert.deepEqual(moving.map(r=>r.count),key==="hpt"?[73,80]:[91,101,101,101]);
        assert.deepEqual(fixed.map(r=>r.count),key==="hpt"?[37,47]:[67,79,79,79]);
        const rim = pieces.find(p=>p.label===key+"-shrouds")!.geometry;
        rim.computeBoundingBox();
        assert.ok(rim.boundingBox!.min.x > moving[key==="hpt"?1:0].min);
        assert.ok(rim.boundingBox!.min.x < moving[key==="hpt"?1:0].max);
      }
      const order = moving.flatMap((r,i) => key.endsWith("t")?[fixed[i],r]:[r,fixed[i]]);
      for (let i = 1; i < order.length; i++) assert.ok(order[i-1].max < order[i].min);
      if (key==="lpc") assert.ok(order.at(-1)!.max + 1.15-.14*lengthM < 1.87-.074-.135/2);
      if (key==="hpc") assert.ok(order.at(-1)!.max < .519*lengthM);
      if (key==="hpt") assert.ok(order[0].min > .599*lengthM);
      if (key==="lpt") assert.ok(order.at(-1)!.max + 1.15-.14*lengthM < 4.49-.135/2);
    } finally { pieces.forEach(p=>p.geometry.dispose()); }
  });
}
