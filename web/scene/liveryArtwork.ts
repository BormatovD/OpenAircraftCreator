export type PaintPoint = readonly [x: number, y: number];
export type PaintSide = 1 | -1;
export type FuselageMark = readonly [from: number, to: number, top: number, bottom: number];

export interface FuselagePaint {
  /** X runs from nose (0) to tail (1). Y is height in metres from the fuselage axis. Side +1 is port. */
  polygon(points: readonly PaintPoint[], color: string, side?: PaintSide): void;
  /** Draw inside a unit square, with X to the right and Y down. Omit side for both sides. */
  decal(box: FuselageMark, draw: (ctx: CanvasRenderingContext2D) => void, side?: PaintSide): void;
  label(text: string, box: FuselageMark, color: string, font?: string, side?: PaintSide): void;
}

export interface FinPaint {
  /** Drawing coordinates are metres aft and up, as on the side profile. */
  context: CanvasRenderingContext2D;
  /** True when the aircraft's nose points right in the corresponding profile. */
  mirrorText: boolean;
  point(chord: number, height: number): PaintPoint;
  label(text: string, center: PaintPoint, widthM: number, heightM: number, color: string, font?: string, angle?: number): void;
}

export interface DemonstratorLivery {
  id: string;
  label: string;
  registration: string;
  /** Year of the reference paint scheme or matched photograph. */
  year: number;
  photos: readonly [string, ...string[]];
  fuselage: string;
  belly?: string;
  fin: readonly [string, string];
  nacelle: string;
  /** Band heights are fractions of nacelle radius, positive upwards. */
  nacelleBands?: readonly { top: number; bottom: number; color: string }[];
  wing: string;
  wingtip?: string;
  hinge?: string;
  body(paint: FuselagePaint): void;
  tail(paint: FinPaint): void;
}

export function canvasLettering(
  name: string, color: string, font = "700 220px 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif",
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const text = canvas.getContext("2d")!;
  text.font = font;
  canvas.width = Math.ceil(text.measureText(name).width) + 20;
  canvas.height = 220;
  text.font = font;
  text.fillStyle = color;
  text.textBaseline = "middle";
  text.fillText(name, 10, canvas.height / 2 + 220 * .04);
  return canvas;
}
