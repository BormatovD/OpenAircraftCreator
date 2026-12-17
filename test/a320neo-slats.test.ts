import assert from "node:assert/strict";
import { test } from "node:test";
import { BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { a320NeoSlats } from "../web/scene/a320NeoSlats.ts";
import { applyHighLiftHinge } from "../web/scene/highLiftHinge.ts";
import { surfacePoint, type SurfaceShape } from "../web/scene/shapes.ts";

const material = new MeshBasicMaterial({ side: DoubleSide });

function setup(side: 1 | -1) {
  const wing: SurfaceShape = {
    root: new Vector3(-5, -.8, 0), rootChordM: 6.1, tipChordM: 1.4, semiSpanM: 17.05,
    leadingEdgeSweepDeg: 27, dihedralDeg: 5.1, thicknessRoot: .112, thicknessTip: .08, side,
  };
  const width = wing.semiSpanM * Math.cos(wing.dihedralDeg * Math.PI / 180);
  const uSide = 1.975 / wing.semiSpanM;
  return { wing, width, ...a320NeoSlats(wing, uSide, .97, 5.75, width) };
}

function checkClosed(g: BufferGeometry) {
  const indices = g.index!;
  const pos = g.getAttribute("position");
  const edges = new Map<string, number>();
  let volume6 = 0;
  for (let i = 0; i < indices.count; i += 3) {
    const a = indices.getX(i), b = indices.getX(i + 1), c = indices.getX(i + 2);
    const p = new Vector3().fromBufferAttribute(pos, a);
    const q = new Vector3().fromBufferAttribute(pos, b);
    const r = new Vector3().fromBufferAttribute(pos, c);
    volume6 += p.dot(q.clone().cross(r));
    assert.ok(q.sub(p).cross(r.sub(p)).lengthSq() > 1e-14, g.name + " degenerate face");
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const key = from + "/" + to;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  assert.ok(volume6 > 0, g.name + " face winding");
  for (const [key, count] of edges) {
    const [a, b] = key.split("/");
    assert.equal(count, 1, g.name + " duplicate directed edge");
    assert.equal(edges.get(b + "/" + a), 1, g.name + " open edge " + key);
  }
}

function spanBounds(g: BufferGeometry, side: 1 | -1) {
  g.computeBoundingBox();
  const bounds = g.boundingBox!;
  return side === 1 ? [bounds.min.z, bounds.max.z] : [-bounds.max.z, -bounds.min.z];
}

test("A320neo slats and track channels are closed and cover five separate panels per wing", () => {
  for (const side of [1, -1] as const) {
    const { fixed, moving } = setup(side);
    const panels = moving.filter(g => g.userData.slatNumber);
    const rails = moving.filter(g => g.userData.trackNumber);
    assert.deepEqual(panels.map(g => g.userData.slatNumber), [1, 2, 3, 4, 5]);
    assert.deepEqual(rails.filter(g => !g.userData.driven).map(g => g.userData.trackNumber), [1, 4]);
    assert.deepEqual(panels.map(panel => rails.filter(g => g.userData.hinge === panel.userData.hinge).length), [4, 2, 2, 2, 2]);

    const [, panel1End] = spanBounds(panels[0], side);
    const [panel2Start] = spanBounds(panels[1], side);
    assert.ok(panel1End < 5.51 && panel2Start > 6.16, "both panels clear the pylon break");
    const shroud = fixed.find(g => g.name === "neo-slat-pylon-shroud")!;
    const [shroudStart, shroudEnd] = spanBounds(shroud, side);
    assert.ok(shroudStart < panel1End && shroudEnd > panel2Start);
    for (const g of [...fixed, ...moving]) {
      assert.equal(g.userData.side, side);
      checkClosed(g);
      g.dispose();
    }
  }
});

test("A320neo slats make a slot over the rounded fixed nose and deploy nose down", () => {
  for (const side of [1, -1] as const) {
    const { wing, width, fixed, moving } = setup(side);
    const ray = new Raycaster(undefined, new Vector3(1, 0, 0));
    const panels = moving.filter(g => g.userData.slatNumber);
    const fixedMeshes = fixed.map(g => new Mesh(g, material));
    const thicknesses: number[] = [];
    for (const panel of panels) {
      const mesh = new Mesh(panel, material);
      const hinge = panel.userData.hinge;
      assert.equal(hinge.neo, true);
      const [min, max] = spanBounds(panel, side);
      const u = (min + max) / (2 * width);
      const datum = surfacePoint(wing, u, 0, false).lerp(surfacePoint(wing, u, 0, true), .5);
      const cast = datum.clone().add(new Vector3(-2, 0, 0));
      ray.ray.origin.copy(cast);
      const stowed = ray.intersectObject(mesh)[0];
      const bareNose = ray.intersectObjects(fixedMeshes)[0];
      assert.ok(stowed && bareNose && stowed.point.x < bareNose.point.x - .065);
      const upper = surfacePoint(wing, u, .04, true).y;
      const lower = surfacePoint(wing, u, .04, false).y;
      thicknesses.push(upper - lower);
      for (const extension of [.45, .75, 1]) {
        mesh.position.set(0, 0, 0);
        applyHighLiftHinge(mesh, hinge, extension);
        mesh.updateMatrixWorld(true);
        const dn = mesh.localToWorld(stowed.point.clone());
        // Scale travel with the local section, including the tapered tip.
        const chord = surfacePoint(wing, u, 1, true).x - datum.x;
        assert.ok(dn.x < stowed.point.x - .034*chord && dn.y < stowed.point.y - .048*chord);
        // Trace across the open channel, away from the curled upper lip.
        const hasSlot = [.30, .35, .40, .45].some(height => {
          ray.ray.origin.copy(cast).y -= height * (upper - lower);
          const released = ray.intersectObject(mesh).at(-1);
          const nose = ray.intersectObjects(fixedMeshes)[0];
          return released && nose && nose.point.x - released.point.x > .02;
        });
        assert.ok(hasSlot, panel.name + " must clear the fixed nose at " + extension);
      }
    }
    assert.ok(thicknesses[0] > 2 * thicknesses[4], "local airfoil thickness tapers outboard");
    for (const g of [...fixed, ...moving]) g.dispose();
  }
});
