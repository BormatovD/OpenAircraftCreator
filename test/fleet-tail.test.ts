import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { AIRCRAFT } from "../web/aircraftCatalog.ts";
import { applyTailMotion, neutralTail, type TailMount } from "../web/scene/a320TailMotion.ts";
import { fleetTail } from "../web/scene/fleetTail.ts";
import { useShapes } from "../web/scene/shapeSet.ts";
import { fuselageHalfWidthAt, fuselageSection } from "../web/scene/shapes.ts";

const near = (a: number, b: number, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
const mount = (g: THREE.BufferGeometry) => g.userData.tailMount as TailMount;

for (const def of Object.values(AIRCRAFT).filter(d => d.id !== "a320neo")) {
  test(`${def.id}: shaped empennage, moving controls and attached actuators`, () => {
    const shapes = useShapes(def);
    const tail = fleetTail(def, shapes, def.fuselage);
    near(tail.finXY(1, .5)[1], shapes.vtail.tipY);
    for (const side of [-1, 0, 1]) {
      const group = side ? tail.horizontal.filter(g => g.userData.side === side) : tail.vertical;
      const panel = group.find(g => g.name.endsWith(side ? "-elevator" : "-rudder"))!;
      const box = group.find(g => g.name.endsWith("-box"))!;
      const { pivot, axis } = mount(panel).joint;
      near(axis.length(), 1);
      const points = new THREE.Vector3();
      for (const g of group) {
        const p = g.getAttribute("position");
        assert.ok(g.getAttribute("normal") && g.getAttribute("uv"));
        assert.ok(p.count > 0 && p.array.every(Number.isFinite), g.name);
        assert.equal(mount(g).joint, mount(panel).joint);
      }

      const fixed = new THREE.Mesh(box), moving = new THREE.Mesh(panel);
      const cylinder = new THREE.Mesh(group.find(g => g.name.endsWith("-servo"))!);
      const piston = new THREE.Mesh(group.find(g => g.name.endsWith("-piston"))!);
      const { base, eye } = mount(cylinder.geometry).drive!;
      for (const angles of [
        { elevator: -17, rudder: -30, trim: -4 },
        { elevator: 30, rudder: 30, trim: 13.5 },
        neutralTail,
      ]) {
        for (const mesh of [fixed, moving, cylinder, piston]) {
          applyTailMotion(mesh, angles);
          mesh.updateMatrix();
        }
        const through = pivot.clone().add(axis);
        for (const pin of [pivot, through]) {
          near(pin.clone().applyMatrix4(fixed.matrix).distanceTo(pin.clone().applyMatrix4(moving.matrix)), 0);
        }
        near(THREE.MathUtils.radToDeg(fixed.quaternion.angleTo(moving.quaternion)), Math.abs(side ? angles.elevator : angles.rudder));
        near(base.clone().applyMatrix4(cylinder.matrix).distanceTo(base.clone().applyMatrix4(fixed.matrix)), 0);
        near(eye.clone().applyMatrix4(piston.matrix).distanceTo(eye.clone().applyMatrix4(moving.matrix)), 0);

        for (const g of group.filter(g => /-(control-end|nose-end)$/.test(g.name))) {
          const attr = g.getAttribute("position");
          for (let i = 0; i < attr.count; i++) {
            points.fromBufferAttribute(attr, i).applyMatrix4(moving.matrix);
            const width = fuselageHalfWidthAt(def.fuselage, points.x, points.y);
            const { cy, hh } = fuselageSection(def.fuselage, points.x);
            assert.ok(points.y > cy + hh || Math.abs(points.z) > width,
              `${g.name} intersects hull at ${points.toArray()} at ${JSON.stringify(angles)}`);
          }
        }
      }
      near(moving.position.length(), 0);
      near(moving.quaternion.angleTo(new THREE.Quaternion()), 0);
    }
  });
}
