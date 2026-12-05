import * as THREE from "three";
import { facetWidth } from "./cockpitSurfaces.ts";
import { deckSurface } from "./flightDeckMesh.ts";
import { cockpitHullFacets, fuselageHalfWidthAt, fuselageSection, type FuselageShape } from "./shapes.ts";

type Surface = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
type Pane = ReturnType<typeof cockpitHullFacets>[number];

const WINDOW_RECESS = .036;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function cockpitWallPoint(fuselage: FuselageShape, x: number, y: number, side: number, recess = .064) {
  return v(x, y, side * (fuselageHalfWidthAt(fuselage, x, y) - recess));
}

function windowCorners(pane: Pane, side: number): Surface {
  const project = ([x, y]: readonly [number, number]) => v(x + WINDOW_RECESS, y,
    side * (facetWidth(pane, x, y) - .025));
  const [a, b, c, d] = pane.polygon;
  return [project(a), project(b), project(c), project(d)];
}

interface ShellStyle {
  floorY: number;
  aftX: number;
  aftTopY: number;
  aftSillY: number;
  centerCoaming: readonly [x: number, y: number];
  outboardCoaming: readonly [x: number, y: number, halfWidth: number];
  frame: string;
  trim: string;
  wall: string;
  floor: string;
}

/** Keep the inner glazing on the same facets as the measured outer windows. */
export function facetedFlightDeckShell(fuselage: FuselageShape, style: ShellStyle) {
  const { floorY, aftX, aftTopY, aftSillY, centerCoaming, outboardCoaming } = style;
  const panes = cockpitHullFacets(fuselage);
  const [forwardSill, forwardTop] = windowCorners(panes[0], 1);
  const opposite = (point: THREE.Vector3) => v(point.x, point.y, -point.z);
  const ceiling = (p: THREE.Vector3) => {
    const x = p.x + .042;
    const section = fuselageSection(fuselage, x);
    return v(x, Math.min(p.y + (Math.abs(p.z) < .07 ? .046 : .22), section.cy + section.hh - .032), 0);
  };
  const sillAft = v(...centerCoaming, forwardSill.z);
  const frames = [
    deckSurface([forwardSill, forwardTop, opposite(forwardTop), opposite(forwardSill)], style.frame),
    deckSurface([forwardSill, sillAft, opposite(sillAft), opposite(forwardSill)], style.trim),
  ];
  const roofJoin = new THREE.BufferGeometry().setFromPoints([forwardTop, opposite(forwardTop), ceiling(forwardTop)]);
  roofJoin.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2));
  roofJoin.computeVertexNormals();
  roofJoin.userData.tone = style.frame;
  const liner = [roofJoin];

  for (const side of [1, -1]) {
    const surface = (corners: Surface, tone: string) => deckSurface(
      side > 0 ? corners : [corners[3], corners[2], corners[1], corners[0]], tone);
    const below = (p: THREE.Vector3, y: number) =>
      Math.abs(p.z) < .07 ? v(p.x, y, p.z) : cockpitWallPoint(fuselage, p.x, y, side);
    const sideWall = (front: THREE.Vector3, rear: THREE.Vector3) => {
      const sillA = below(front, front.y - .125);
      const sillB = below(rear, rear.y - .125);
      liner.push(surface([front, rear, sillB, sillA], style.frame));
      liner.push(surface([sillA, sillB, below(rear, floorY), below(front, floorY)], style.wall));
    };

    for (const [i, pane] of panes.entries()) {
      const outer = windowCorners(pane, side);
      const [lowerFront, upperFront, upperRear, lowerRear] = outer;
      const middle = outer.reduce((sum, point) => sum.add(point), v(0, 0, 0)).multiplyScalar(.25);
      const glass = outer.map(point => point.clone().lerp(middle, i === 0 ? .127 : .152));
      const band = i === 0 ? frames : liner;
      const gasket = (point: THREE.Vector3) => point.clone().lerp(middle, .041);
      for (let edge = 0; edge < 4; edge++) {
        const next = (edge + 1) % 4;
        const a = outer[edge], b = outer[next], c = glass[next], d = glass[edge];
        band.push(surface([a, b, c, d], style.frame));
        // The gasket is inset from the visible frame and follows the original glass plane.
        band.push(surface([d, c, gasket(c), gasket(d)], style.trim));
      }
      const [a, b, c, d] = glass.map(gasket);
      liner.push(surface([a, b, c, d], "cockpitGlass"));
      sideWall(lowerFront, lowerRear);
      liner.push(surface([upperFront, upperRear, ceiling(upperRear), ceiling(upperFront)], style.frame));

      if (i === 0) {
        // Transition between the long sloped windscreen sill and the instrument glareshield.
        frames.push(surface([
          lowerFront, lowerRear,
          v(outboardCoaming[0], outboardCoaming[1], side * outboardCoaming[2]), side > 0 ? sillAft : opposite(sillAft),
        ], style.trim));
      }
    }

    const [, , top, bottom] = windowCorners(panes[panes.length - 1], side);
    const aftTop = cockpitWallPoint(fuselage, aftX, aftTopY, side);
    const aftBottom = cockpitWallPoint(fuselage, aftX, aftSillY, side);
    liner.push(surface([bottom, top, aftTop, aftBottom], style.frame));
    liner.push(surface([top, aftTop, ceiling(aftTop), ceiling(top)], style.frame));
    sideWall(bottom, aftBottom);
  }

  const floorStations = [...panes.map(pane => pane.polygon[0][0] + WINDOW_RECESS),
    panes[panes.length - 1].polygon[3][0] + WINDOW_RECESS, aftX];
  const floor = floorStations.slice(1).map((aft, i) => {
    const fore = floorStations[i];
    return deckSurface([
      cockpitWallPoint(fuselage, fore, floorY, 1), cockpitWallPoint(fuselage, aft, floorY, 1),
      cockpitWallPoint(fuselage, aft, floorY, -1), cockpitWallPoint(fuselage, fore, floorY, -1),
    ], style.floor);
  });
  return { frames, liner, floor };
}
