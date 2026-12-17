import * as THREE from "three";
// Compact five-column stencil for cockpit legends and display numerals. Runs
// of adjacent pixels make continuous strokes when viewed from the eye point.
const glyphs: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 18, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 17, 17, 17, 17, 14], "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31], "3": [30, 1, 1, 14, 1, 1, 30],
  "4": [2, 6, 10, 18, 31, 2, 2], "5": [31, 16, 16, 30, 1, 1, 30],
  "6": [14, 16, 16, 30, 17, 17, 14], "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14], "9": [14, 17, 17, 15, 1, 1, 14],
  ".": [0, 0, 0, 0, 0, 6, 6], "-": [0, 0, 0, 31, 0, 0, 0],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "+": [0, 4, 4, 31, 4, 4, 0], "/": [1, 1, 2, 4, 8, 16, 16],
  ":": [0, 6, 6, 0, 6, 6, 0], "°": [6, 9, 6, 0, 0, 0, 0],
};

export function deckLettering(
  text: string, left: number, bottom: number, width: number, height: number,
  draw: (x0: number, y0: number, x1: number, y1: number) => void,
): void {
  for (const [i, symbol] of Array.from(text).entries()) {
    const rows = glyphs[symbol];
    if (!rows) continue;
    for (const [row, bits] of rows.entries()) {
      let column = 0;
      while (column < 5) {
        if ((bits & (16 >> column)) === 0) {
          column++;
          continue;
        }
        const start = column;
        while (column < 5 && (bits & (16 >> column))) column++;
        const x = left + (i * 6 + start) * width;
        const y = bottom + (6 - row) * height;
        draw(x, y, x + (column - start) * width, y + height);
      }
    }
  }
}

export class DeckLegends {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  private readonly project: (u: number, v: number) => [number, number, number];

  constructor(project: (u: number, v: number) => [number, number, number]) {
    this.project = project;
  }

  add(text: string, center: number, bottom: number, height: number, color = 0xcdd4d6, pixelWidth = .75) {
    const step = height / 7;
    const width = step * pixelWidth;
    const pigment = new THREE.Color(color);
    deckLettering(text, center - (text.length * 6 - 1) * width / 2, bottom, width, step, (x0, y0, x1, y1) => {
      const index = this.positions.length / 3;
      this.positions.push(...this.project(x0, y0), ...this.project(x1, y0), ...this.project(x1, y1), ...this.project(x0, y1));
      for (let i = 0; i < 4; i++) this.colors.push(pigment.r, pigment.g, pigment.b);
      this.indices.push(index, index + 1, index + 2, index, index + 2, index + 3);
    });
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(this.positions.length * 2 / 3), 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.userData.tone = "cockpitDisplay";
    return geometry;
  }
}
