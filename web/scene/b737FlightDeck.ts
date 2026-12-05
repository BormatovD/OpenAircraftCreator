import * as THREE from "three";
import { b737FlightDisplays } from "./b737FlightDisplays.ts";
import { b737MaxFlightDisplays } from "./b737MaxFlightDisplays.ts";
import { b737ClassicFlightInstruments } from "./b737ClassicFlightInstruments.ts";
import { b737FlightDeckStations } from "./b737FlightDeckStations.ts";
import { b737CenterPedestal } from "./b737CenterPedestal.ts";
import { deckSurface, deckMeshes, type FlightDeck } from "./flightDeckMesh.ts";
import { fuselageHalfWidthAt, type FuselageShape } from "./shapes.ts";

const FLOOR_Y = -.50;
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Recessed lining for the seated view inside the 737 windscreen and side windows. */
function flightDeckWindows(fuselage: FuselageShape) {
  const frames: THREE.BufferGeometry[] = [];
  const liner: THREE.BufferGeometry[] = [];
  const windshieldCenter = [point(1.46, .492, 0), point(1.953, .902, 0)];
  for (const side of [-1, 1]) {
    const edge = (x: number, y: number) => point(x, y, side * (fuselageHalfWidthAt(fuselage, x, y) - .051));
    const posts = [
      windshieldCenter,
      [edge(2.019, .493), edge(2.275, .883)],
      [edge(2.615, .328), edge(2.62, .904)],
      [edge(3.188, .332), edge(3.178, .926)],
      [edge(3.32, .332), edge(3.32, .984)],
    ];
    for (let pane = 0; pane < posts.length - 1; pane++) {
      const [lowerA, upperA] = posts[pane];
      const [lowerB, upperB] = posts[pane + 1];
      const outline = [lowerA, lowerB, upperB, upperA] as const;
      if (pane === 3) {
        liner.push(deckSurface(outline, "cockpitGrey"));
      } else {
        const sample = (u: number, v: number) => lowerA.clone().lerp(lowerB, u)
          .lerp(upperA.clone().lerp(upperB, u), v);
        const aperture = [sample(.061, .12), sample(.94, .135), sample(.924, .876), sample(.07, .887)] as const;
        const rim = pane === 0 ? frames : liner;
        for (let i = 0; i < outline.length; i++) {
          const next = (i + 1) % outline.length;
          rim.push(deckSurface([outline[i], outline[next], aperture[next], aperture[i]], "cockpitGreyDark"));
        }
        liner.push(deckSurface(aperture, "cockpitGlass"));
      }

      // The nose widens below the windows. Use the local contour at each
      // height so the lining stays outside the outboard display bezels.
      const lower = (p: THREE.Vector3, x: number, y: number) => p.z === 0 ? point(x, y, 0) : edge(x, y);
      const sillA = lower(lowerA, lowerA.x + .14, lowerA.y - .15);
      const sillB = lower(lowerB, lowerB.x + .14, lowerB.y - .15);
      liner.push(deckSurface([sillA, sillB, lowerB, lowerA], "cockpitGrey"));
      const footA = lower(lowerA, lowerA.x, FLOOR_Y);
      const footB = lower(lowerB, lowerB.x, FLOOR_Y);
      liner.push(deckSurface([footA, footB, sillB, sillA], "cockpitGrey"));
      if (pane > 0) {
        // Close the floor perimeter under the side windows in the seated view.
        // The small offset keeps the cutaway floor plate from flickering.
        const floor = FLOOR_Y - .002;
        liner.push(deckSurface([
          point(footA.x, floor, 0), point(footB.x, floor, 0),
          point(footB.x, floor, footB.z), point(footA.x, floor, footA.z),
        ], "cockpitFloor"));
      }
      const ceiling = (p: THREE.Vector3) => point(p.x + .025, p.y + (Math.abs(p.z) < .001 ? .019 : .15), 0);
      liner.push(deckSurface([upperA, upperB, ceiling(upperB), ceiling(upperA)], "cockpitHeadliner"));
    }
  }
  return { frames, liner };
}

/** The recessed overhead fascia represents the visible panel between the window frames. */
function overheadPanel(classic: boolean): THREE.BufferGeometry[] {
  const geometry: THREE.BufferGeometry[] = [];
  const tilt = .25;
  const yAt = (x: number) => 1.010 + (x - 2.52) * Math.tan(tilt);
  const place = (part: THREE.BufferGeometry, x: number, z: number, offset: number, tone: string) => {
    part.rotateZ(tilt).translate(x, yAt(x) - offset, z);
    part.userData.tone = tone;
    geometry.push(part);
  };
  const box = (x: number, z: number, length: number, width: number, depth: number, offset: number, tone: string) => {
    place(new THREE.BoxGeometry(length, depth, width), x, z, offset, tone);
  };
  if (classic) {
    box(2.535, 0, .711, .653, .043, 0, "cockpitGreyDark");
    const stations = [2.251, 2.387, 2.523, 2.659, 2.795];
    for (const x of stations) {
      for (const z of [-.231, -.083, .083, .231]) {
        box(x, z, .123, .135, .008, .024, "cockpitClassicPanel");
        for (const dz of [-.037, .037]) {
          box(x + .012, z + dz, .025, .018, .006, .030, "cockpitDialFace");
          box(x + .012, z + dz, .015, .011, .004, .035, "cockpitAmber");
          box(x + .038, z + dz, .012, .012, .020, .039, "cockpitGreyLight");
        }
      }
    }
    // Circular pressure and temperature indicators on the forward overhead.
    for (const [x, z, r] of [[2.211, -.231, .027], [2.343, -.231, .029], [2.343, .083, .030],
      [2.479, .231, .026], [2.615, .083, .031], [2.751, -.083, .027]]) {
      place(new THREE.CylinderGeometry(r, r, .011, 22), x, z, .032, "cockpitGreyDark");
      place(new THREE.CylinderGeometry(.81 * r, .81 * r, .004, 22), x, z, .040, "cockpitDialFace");
      place(new THREE.BoxGeometry(.83 * r, .003, .0028).translate(r * .17, 0, 0).rotateY(.65),
        x, z, .044, "cockpitMark");
    }
    for (const z of [-.047, .047]) {
      box(2.754, z, .040, .028, .016, .038, "cockpitRed");
      box(2.748, z, .021, .016, .007, .048, "cockpitGreyLight");
    }
    return geometry;
  }

  box(2.52, 0, .652, .605, .042, 0, "cockpitGreyDark");
  const bands = [2.28, 2.40, 2.52, 2.64, 2.76];
  for (const x of bands) for (const z of [-.20, 0, .20]) {
    box(x, z, .101, .175, .007, .023, "cockpitGrey");
    for (const dz of [-.053, 0, .053]) {
      box(x - .026, z + dz, .025, .014, .006, .029, "cockpitGreyDark");
      box(x - .026, z + dz, .014, .009, .004, .033,
        dz === 0 && (x === bands[0] || x === bands[4]) ? "cockpitAmber" : "cockpitGreyLight");
      box(x + .018, z + dz, .009, .012, .023, .034, "cockpitGreyLight");
    }
  }
  return geometry;
}

/** Side shelves and the captain's steering tiller beneath the windows. */
function sideConsoles(fuselage: FuselageShape): THREE.BufferGeometry[] {
  const geometry: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const sidePoint = (x: number, y: number, inset: number) =>
      point(x, y, side * (fuselageHalfWidthAt(fuselage, x, y) - inset));
    const front = 2.262;
    const aft = 2.971;
    const top = -.053;
    const outer = .115;
    const inner = .237;
    const consoleTop = [sidePoint(front, top, outer), sidePoint(aft, top, outer),
      sidePoint(aft, top, inner), sidePoint(front, top, inner)] as const;
    const skirt = [consoleTop[3], consoleTop[2],
      sidePoint(aft, top - .090, inner - .032), sidePoint(front, top - .090, inner - .032)] as const;
    geometry.push(deckSurface(consoleTop, "cockpitGrey"), deckSurface(skirt, "cockpitGreyDark"));

    if (side < 0) continue;
    const center = sidePoint(2.449, top + .007, .179);
    const mount = new THREE.CylinderGeometry(.040, .047, .012, 16).translate(...center.toArray());
    mount.userData.tone = "cockpitGreyDark";
    const handle = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      center.clone(),
      center.clone().add(point(-.050, .029, -.005)),
      center.clone().add(point(-.051, .059, -.031)),
      center.clone().add(point(-.008, .067, -.053)),
      center.clone().add(point(.032, .047, -.060)),
      center.clone().add(point(.020, .025, -.060)),
    ]), 16, .010, 8, false);
    handle.userData.tone = "cockpitGrip";
    geometry.push(mount, handle);
  }
  return geometry;
}

const instrumentPanel = {
  classic: b737ClassicFlightInstruments,
  ng: b737FlightDisplays,
  max: b737MaxFlightDisplays,
};

export function b737FlightDeck(fuselage: FuselageShape, variant: keyof typeof instrumentPanel = "ng"): FlightDeck {
  const { seats, yokes } = b737FlightDeckStations();
  const { frames, liner } = flightDeckWindows(fuselage);
  const classic = variant === "classic";
  if (classic) {
    for (const seat of seats) {
      if (seat.userData.tone === "cockpitSeatGrey") seat.userData.tone = "cockpitClassicSeat";
    }
  }
  const floorWidthAt = (x: number) => fuselageHalfWidthAt(fuselage, x, FLOOR_Y) - .073;
  const xFront = 1.46;
  const xAft = 3.015;
  const floor = deckSurface([
    point(xFront, FLOOR_Y, -floorWidthAt(xFront)),
    point(xAft, FLOOR_Y, -floorWidthAt(xAft)),
    point(xAft, FLOOR_Y, floorWidthAt(xAft)),
    point(xFront, FLOOR_Y, floorWidthAt(xFront)),
  ], "cockpitFloor");
  return {
    captainView: {
      eye: point(2.888, .670, .60),
      direction: classic ? point(-1, -.42, -.395)
        : variant === "max" ? point(-1, -.385, -.40) : point(-1, -.44, -.22),
    },
    geometry: [
      ...deckMeshes("panel", instrumentPanel[variant]()),
      ...deckMeshes("seats", seats),
      ...deckMeshes("yokes", yokes),
      ...deckMeshes("pedestal", b737CenterPedestal()),
      ...deckMeshes("floor", [floor]),
      ...deckMeshes("windowFrame", frames),
      ...deckMeshes("liner", [...liner, ...overheadPanel(classic), ...(variant !== "ng" ? sideConsoles(fuselage) : [])]),
    ],
  };
}
