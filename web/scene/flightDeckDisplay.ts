import * as THREE from "three";

type Point2 = [number, number];

// X increases aft. From the flight crew's side, screen coordinates increase rightward (-Z) and up (+Y).
export type DisplayDrawing = {
  polygon: (points: Point2[], color: number) => void;
  rect: (left: number, bottom: number, right: number, top: number, color: number) => void;
  line: (from: Point2, to: Point2, width: number, color: number) => void;
  arc: (u: number, v: number, radius: number, start: number, end: number, width: number, color: number) => void;
};

export function flightDisplayGeometry(
  panel: (y: number, z: number) => number,
  y: number, z: number, height: number, width: number,
  draw: (screen: DisplayDrawing) => void,
  offset = 0,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  // Separate illustration layers along X to avoid coplanar faces.
  let depth = offset + .009;
  const polygon = (points: Point2[], color: number) => {
    const pigment = new THREE.Color(color);
    const first = positions.length / 3;
    for (const [u, v] of points) {
      const py = y + (v - .5) * height;
      const pz = z + (.5 - u) * width;
      positions.push(panel(py, pz) + depth, py, pz);
      uvs.push(u, v);
      colors.push(pigment.r, pigment.g, pigment.b);
    }
    const contour = points.map(([u, v]) => new THREE.Vector2(u, v));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      indices.push(first + a, first + b, first + c);
    }
    depth += .00013;
  };
  const line = (from: Point2, to: Point2, weight: number, color: number) => {
    const du = to[0] - from[0];
    const dv = to[1] - from[1];
    const scale = weight / (2 * Math.hypot(du, dv));
    const nx = -dv * scale;
    const ny = du * scale;
    polygon([[from[0] - nx, from[1] - ny], [to[0] - nx, to[1] - ny],
      [to[0] + nx, to[1] + ny], [from[0] + nx, from[1] + ny]], color);
  };
  draw({
    polygon,
    line,
    rect: (left, bottom, right, top, color) => polygon([[left, bottom], [right, bottom], [right, top], [left, top]], color),
    arc: (u, v, r, start, end, weight, color) => {
      const count = Math.ceil((end - start) / 18);
      const point = (angle: number, radius: number): Point2 => [u + Math.cos(angle) * radius, v + Math.sin(angle) * radius];
      const outer: Point2[] = [];
      const inner: Point2[] = [];
      for (let i = 0; i <= count; i++) {
        const angle = (start + (end - start) * i / count) * Math.PI / 180;
        outer.push(point(angle, r + weight / 2));
        inner.push(point(angle, r - weight / 2));
      }
      polygon([...outer, ...inner.reverse()], color);
    },
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.userData.tone = "cockpitDisplay";
  return geometry;
}
