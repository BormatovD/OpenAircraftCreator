import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh, Raycaster, Vector3 } from "three";
import { A320NEO } from "../src/aircraft/a320.ts";
import { applySpoilerDrive, type SpoilerDrive } from "../web/scene/a320SpoilerDrive.ts";
import { buildAircraft } from "../web/scene/aircraft.ts";
import { applyHighLiftHinge } from "../web/scene/highLiftHinge.ts";

const tolerance = 1e-6;

test("A320neo spoiler rods track both fittings without changing length", () => {
  const model = buildAircraft(A320NEO);
  const highLift = model.parts.get("wing.highLift")!.group.children.filter((mesh): mesh is Mesh => mesh instanceof Mesh);
  const wingBox = model.parts.get("wing.box")!.group;
  model.root.updateMatrixWorld(true);
  const panels = highLift.filter(mesh => Number.isInteger(mesh.geometry.userData.spoilerNumber));
  const rods = highLift.filter(mesh => mesh.geometry.userData.spoilerDrive);
  assert.equal(panels.length, 10);
  assert.equal(rods.length, panels.length);
  const floorRay = new Raycaster(new Vector3(), new Vector3(0, 1, 0));
  for (const panel of panels) {
    const name = panel.geometry.name;
    const rod = rods.find(rod => rod.geometry.name === `${name}-actuator-rod`)!;
    assert.ok(rod, `${name} has a rod`);
    const drive = rod.geometry.userData.spoilerDrive as SpoilerDrive;
    for (const finish of ["actuator-barrel", "actuator-mount", "actuator-gland", "actuator-rod"]) {
      const hardware = highLift.find(mesh => mesh.geometry.name === `${name}-${finish}`)!;
      assert.equal(hardware.userData.side, panel.userData.side);
      assert.equal(hardware.geometry.userData.spoilerNumber, undefined);
      const positions = hardware.geometry.getAttribute("position");
      for (let i = 0; i < positions.count; i += 3) {
        const p = new Vector3().fromBufferAttribute(positions, i);
        floorRay.ray.origin.set(p.x, -3, p.z);
        const skin = floorRay.intersectObject(wingBox, true)[0]?.point;
        assert.ok(skin && p.y >= skin.y - .002, `${hardware.geometry.name} clears the lower skin with the spoiler stowed`);
      }
    }

    const axis = drive.eye.clone().sub(drive.gland).normalize();
    const end = drive.eye.clone().addScaledVector(axis, -.01);
    let lastExtension = 0;
    const translation = new Vector3(.4, -.1, panel.userData.side * .2);
    for (const travel of [0, .25, .5, .75, 1, 0]) {
      panel.position.copy(translation);
      rod.position.copy(translation);
      applyHighLiftHinge(panel, drive.hinge, travel);
      applySpoilerDrive(rod, travel);
      panel.updateMatrix();
      rod.updateMatrix();
      const panelEye = drive.eye.clone().applyMatrix4(panel.matrix);
      const rodEye = drive.eye.clone().applyMatrix4(rod.matrix);
      const rodEnd = end.clone().applyMatrix4(rod.matrix);
      const fromGland = rodEye.clone().sub(drive.gland).sub(translation);
      assert.ok(panelEye.distanceTo(rodEye) < tolerance, `${name} rod eye follows the panel fitting`);
      assert.ok(Math.abs(rodEye.distanceTo(rodEnd) - .01) < tolerance, "rod length is preserved");
      assert.ok(rodEye.clone().sub(rodEnd).normalize().cross(fromGland).length() < tolerance, "rod passes through the gland");
      assert.ok(travel === 0 || fromGland.length() > lastExtension, "piston stroke increases as the panel opens");
      lastExtension = fromGland.length();
    }
    assert.ok(rod.position.distanceTo(translation) < tolerance, "returns to the stowed datum");
  }
  model.root.traverse(object => {
    if (object instanceof Mesh) object.geometry.dispose();
  });
});
