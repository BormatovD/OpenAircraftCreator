import * as THREE from "three";

type Point = [x: number, y: number];
type SurfacePoint = [x: number, y: number, depth: number];
type Ring = { depth: number; outline: Point[] };

function roundedOutline(x: number, y: number, w: number, h: number, radius: number): Point[] {
  const cornerX = w / 2 - radius;
  const cornerY = h / 2 - radius;
  const centers: Point[] = [[cornerX, cornerY], [-cornerX, cornerY], [-cornerX, -cornerY], [cornerX, -cornerY]];
  return centers.flatMap(([dx, dy], corner) => {
    return Array.from({ length: 4 }, (_, step): Point => {
      const angle = (corner + step / 3) * Math.PI / 2;
      return [x + dx + radius * Math.cos(angle), y + dy + radius * Math.sin(angle)];
    });
  });
}

function rectangularRing(x: number, y: number, w: number, h: number, radius: number, depth: number): Ring {
  return { depth, outline: roundedOutline(x, y, w, h, radius) };
}

function ovalRing(x: number, y: number, rx: number, ry: number, depth: number): Ring {
  const outline = Array.from({ length: 32 }, (_, i): Point => {
    const angle = i * Math.PI / 16;
    return [x + rx * Math.cos(angle), y + ry * Math.sin(angle)];
  });
  return { depth, outline };
}

function moulding(rings: Ring[], cap?: SurfacePoint): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const count = rings[0].outline.length;
  for (const { depth, outline } of rings) {
    for (const [x, y] of outline) {
      positions.push(x, y, depth);
      uvs.push(x, y);
    }
  }
  for (let ring = 1; ring < rings.length; ring++) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const back = (ring - 1) * count;
      const front = ring * count;
      indices.push(back + i, back + j, front + j, back + i, front + j, front + i);
    }
  }
  if (cap) {
    const front = (rings.length - 1) * count;
    const center = rings.length * count;
    positions.push(...cap);
    uvs.push(cap[0], cap[1]);
    for (let i = 0; i < count; i++) indices.push(front + i, front + (i + 1) % count, center);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function pad(x: number, y: number, w: number, h: number, radius: number, base: number, face: number) {
  const bevel = Math.min(radius * .48, (face - base) * .55);
  return moulding([
    rectangularRing(x, y, w, h, radius, base),
    rectangularRing(x, y, w, h, radius, face - bevel),
    rectangularRing(x, y, w - 2 * bevel, h - 2 * bevel, radius - bevel, face),
  ], [x, y, face]);
}

function disc(x: number, y: number, rx: number, ry: number, base: number, face: number) {
  return moulding([
    ovalRing(x, y, rx, ry, base),
    ovalRing(x, y, rx, ry, face - (face - base) / 3),
    ovalRing(x, y, rx * .9, ry * .9, face),
  ], [x, y, face]);
}

function grip(points: SurfacePoint[], radius: number) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, depth]) => new THREE.Vector3(x, y, depth)));
  return new THREE.TubeGeometry(curve, 18, radius, 8);
}

/**
 * Generic A320-family cabin finish based on the A320 passenger-door and
 * removable-hatch reference photos. Local dimensions fit the existing shell.
 */
export function doorTrim(
  exit: boolean,
  aft: boolean,
  side: 1 | -1,
  cx: number,
  cy: number,
  inside: (x: number, y: number) => number,
  add: (parts: THREE.BufferGeometry[], finish: string, role: string) => void,
  scaleX=1,
  scaleY=1,
): void {
  const y0 = cy - (exit ? .597 : aft ? .978 : .9925);

  function part(finish: string, role: string, ...pieces: THREE.BufferGeometry[]) {
    for (const geometry of pieces) {
      const positions = geometry.getAttribute("position");
      for (let i = 0; i < positions.count; i++) {
        const x = cx + positions.getX(i)*scaleX;
        const y = cy + (y0-cy+positions.getY(i))*scaleY;
        positions.setXYZ(i, x, y, inside(x, y) - side * positions.getZ(i));
      }
      const indices = geometry.getIndex()!;
      if (side === 1) {
        for (let i = 0; i < indices.count; i += 3) {
          const second = indices.getX(i + 1);
          indices.setX(i + 1, indices.getX(i + 2));
          indices.setX(i + 2, second);
        }
      }
      geometry.clearGroups();
      geometry.computeVertexNormals();
    }
    add(pieces, finish, role);
  }

  if (exit) {
    // The stowed protective cover conceals the control lever. Its lower
    // finger scoop and the separate lifting recess remain accessible.
    const coverY = 1.035;
    part("warm", "hatch-handle-surround", pad(0, coverY, .272, .148, .023, -.002, .024));
    part("shadow", "hatch-cover-seam", pad(0, coverY, .233, .116, .017, .024, .027));
    part("ivory", "hatch-handle-cover", pad(0, coverY + .007, .218, .094, .014, .026, .035));
    part("trim", "hatch-cover-finger-scoop", moulding([
      rectangularRing(0, .994, .112, .029, .012, .029),
      rectangularRing(0, .994, .102, .024, .010, .034),
      rectangularRing(0, .994, .089, .015, .006, .031),
    ]));
    part("shadow", "hatch-cover-finger-scoop-back", pad(0, .994, .089, .015, .006, .027, .031));

    const liftY = .225;
    part("warm", "hatch-lift-pocket", moulding([
      rectangularRing(0, liftY, .256, .144, .029, -.003),
      rectangularRing(0, liftY, .234, .128, .025, .019),
      rectangularRing(0, liftY, .210, .108, .023, .030),
      rectangularRing(0, liftY, .182, .073, .021, .028),
      rectangularRing(0, liftY, .161, .057, .018, .010),
    ]));
    part("trim", "hatch-lift-pocket-back", pad(0, liftY, .162, .057, .018, .002, .011));
    part("ivory", "hatch-lift-pocket-grip", grip([
      [-.085, liftY, .019], [-.068, liftY + .012, .034], [.068, liftY + .012, .034], [.085, liftY, .019],
    ], .011));
    return;
  }

  // Lower door-mounted escape slide container. The lip sits over the
  // attachment cover, and the face rounds down towards the sill fittings.
  part("trim", "slide-bustle-seam", pad(0, .389, .696, .562, .068, -.003, .019));
  part("warm", "slide-bustle-shoulder", moulding([
    rectangularRing(0, .386, .677, .542, .066, .018),
    rectangularRing(0, .381, .677, .533, .063, .048),
    rectangularRing(0, .377, .654, .511, .065, .082),
    rectangularRing(0, .364, .622, .476, .066, .121),
  ]));
  part("ivory", "slide-bustle", moulding([
    rectangularRing(0, .364, .622, .476, .066, .121),
    rectangularRing(0, .360, .597, .455, .064, .140),
    rectangularRing(0, .358, .553, .419, .070, .151),
    rectangularRing(0, .358, .408, .338, .082, .156),
    rectangularRing(0, .358, .207, .172, .043, .160),
  ], [0, .358, .161]));

  const viewerX = .205;
  const viewerY = .240;
  part("trim", "slide-pressure-viewer-bezel", disc(viewerX, viewerY, .025, .032, .151, .166));
  part("shadow", "slide-pressure-viewer-well", disc(viewerX, viewerY, .017, .024, .165, .167));
  part("ivory", "slide-pressure-viewer-dial", disc(viewerX, viewerY, .012, .015, .167, .168));
  part("green", "slide-pressure-viewer-range", pad(viewerX + .004, viewerY + .008, .008, .004, .001, .168, .169));
  part("steel", "slide-pressure-viewer-needle", pad(viewerX + .004, viewerY + .001, .012, .0015, .0005, .168, .169));

  part("warm", "slide-bustle-lower-fittings",
    pad(-.302, .132, .067, .092, .012, -.002, .041),
    pad(.302, .132, .067, .092, .012, -.002, .041));
  part("trim", "girt-bar-indication-surround",
    pad(-.302, .112, .035, .029, .005, .038, .047),
    pad(.302, .112, .035, .029, .005, .038, .047));

  part("warm", "door-observation-window-bezel", moulding([
    ovalRing(-.115, 1.400, .088, .111, -.002),
    ovalRing(-.115, 1.400, .085, .108, .013),
    ovalRing(-.115, 1.400, .076, .100, .020),
    ovalRing(-.115, 1.400, .068, .093, .012),
  ]));
  part("trim", "door-observation-window-gasket", moulding([
    ovalRing(-.115, 1.400, .068, .093, .012),
    ovalRing(-.115, 1.400, .064, .090, .008),
  ]));

  part("trim", "door-window-warning-module", pad(-.115, 1.274, .137, .035, .008, -.001, .015));
  part("ivory", "slide-armed-light-lens", pad(-.149, 1.274, .041, .016, .004, .012, .019));
  part("red", "cabin-pressure-light-lens", pad(-.081, 1.274, .041, .016, .004, .012, .019));

  part("warm", "door-lock-indicator-surround", pad(-.044, 1.742, .130, .051, .009, -.002, .017));
  part("shadow", "door-lock-indicator-aperture", pad(-.044, 1.742, .100, .027, .005, .016, .020));
  part("green", "door-lock-indicator", pad(-.044, 1.742, .071, .014, .002, .019, .021));

  // Control handle and pivot on the door, above the sweep of the support arm.
  part("warm", "door-control-handle-mount", pad(.118, 1.159, .143, .105, .017, -.002, .035));
  part("trim", "door-control-handle-pivot", disc(.118, 1.159, .044, .042, .033, .058));
  part("steel", "door-control-handle-shank", grip([
    [.139, 1.164, .053], [.091, 1.157, .067], [.031, 1.150, .087], [-.050, 1.149, .100],
  ], .014));
  part("red", "door-control-handle-grip", pad(-.105, 1.151, .163, .054, .023, .082, .118));

  const assistX = -.296;
  part("warm", "door-assist-handle-mounts",
    pad(assistX, 1.359, .049, .053, .013, -.001, .019),
    pad(assistX, 1.573, .049, .053, .013, -.001, .019));
  part("ivory", "door-assist-handle", grip([
    [assistX, 1.359, .013], [assistX, 1.385, .059], [assistX, 1.415, .072],
    [assistX, 1.517, .072], [assistX, 1.547, .059], [assistX, 1.573, .013],
  ], .014));

  const leverX = .244;
  part("warm", "slide-arming-panel", pad(leverX, 1.528, .166, .230, .024, -.002, .022));
  part("trim", "slide-arming-guide", pad(leverX - .022, 1.525, .055, .143, .014, .021, .028));
  part("shadow", "slide-arming-slot", pad(leverX - .022, 1.525, .023, .114, .010, .027, .032));
  part("steel", "slide-arming-pivot", disc(leverX - .022, 1.532, .018, .018, .031, .047));
  part("red", "slide-arming-lever", moulding([
    rectangularRing(leverX - .022, 1.532, .037, .033, .009, .044),
    rectangularRing(leverX - .010, 1.528, .054, .033, .009, .073),
    rectangularRing(leverX + .006, 1.522, .071, .034, .010, .089),
    rectangularRing(leverX + .006, 1.522, .061, .026, .008, .094),
  ], [leverX + .006, 1.522, .094]));

  part("steel", "slide-arming-safety-pin", disc(leverX + .047, 1.487, .008, .008, .021, .045));
  part("red", "slide-arming-safety-pin-streamer", moulding([
    rectangularRing(leverX + .043, 1.449, .026, .086, .006, .037),
    rectangularRing(leverX + .043, 1.449, .025, .085, .006, .041),
  ], [leverX + .044, 1.449, .049]));
}
