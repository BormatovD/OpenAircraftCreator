// Детали поверх формы — по линиям Airbus AC 2-2-0 (векторный вид сбоку и сверху):
// окна, двери, аварийные выходы, остекление кабины на фюзеляже; границы механизации, рулей,
// обтекатели кареток на крыле и оперении. Линии хранятся в относительных координатах
// (длина фюзеляжа, доли размаха и хорды), поэтому следуют за рычагами. Окраска — livery.ts.

import * as THREE from "three";
import { type AircraftDefinition } from "../../src/definition.ts";
import { type Livery, stripeY } from "./livery.ts";
import { canvasLettering, type DemonstratorLivery, type PaintPoint, type PaintSide } from "./liveryArtwork.ts";
import { S } from "./shapeSet.ts";
import { type FuselageShape, fuselageSection, modelX, sectionV } from "./shapes.ts";
import { cabinOpenings, cabinPanes, cargoOpenings } from "./features.ts";

const WINDOW = "#1b2733";
const SEAM_DEFAULT = "rgba(20,30,40,0.6)";
const SKIN_STEP_M = 0.05;
const SIDE_EDGE_MARGIN_M = 0.06;
const PANEL = "rgba(20,30,40,0.38)";

function canvasTexture(cv: HTMLCanvasElement, anisotropy = 8): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  // Холст рисуется сверху вниз по v, без переворота.
  t.flipY = false;
  return t;
}

export function fuselageTexture(def: AircraftDefinition, livery: Livery | null = null,
  surface:"drawing"|"body"|"leaf"="drawing"): THREE.CanvasTexture {
  const W = 4096;
  const H = 1024;
  const f: FuselageShape = { lengthM: def.fuselage.lengthM, widthM: def.fuselage.widthM, heightM: def.fuselage.heightM };
  const L = f.lengthM;
  const a320 = S().id === "a320";
  const tu214 = S().id === "tu214";
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d")!;
  g.fillStyle = livery?.fuselage ?? "#ffffff";
  g.fillRect(0, 0, W, H);
  const px = (x: number) => (x / L) * W;
  const SEAM = livery?.seam ?? SEAM_DEFAULT;
  const PANEL_LINE = livery?.panel ?? "rgba(20,30,40,0.16)";
  // Левый борт (+Z) проходит через шов развёртки при v = 0.
  const vOf = (y: number, side: PaintSide, x?: number) => {
    const v = sectionV(f, y, side, x);
    return side === 1 && v > 0.5 ? v - 1 : v;
  };
  const shape = (pts: readonly PaintPoint[], side: PaintSide, fill: string | null, stroke: string | null,
    close = true, followProfile = false) => {
    for (const shift of [0, 1]) {
      g.beginPath();
      pts.forEach(([x, y], i) => {
        const X = px(x);
        const Y = (vOf(y, side, followProfile ? x : undefined) + shift) * H;
        if (i === 0) g.moveTo(X, Y);
        else g.lineTo(X, Y);
      });
      if (close) g.closePath();
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = 3;
        g.stroke();
      }
    }
  };
  const opening = (pts: readonly PaintPoint[], side: PaintSide, fill: string | null, stroke: string | null) => {
    if (!a320) {
      shape(pts, side, fill, stroke);
      return;
    }
    const outline: PaintPoint[] = [];
    for (const [i, [x, y]] of pts.entries()) {
      const [nextX, nextY] = pts[(i + 1) % pts.length];
      // Straight edges in the side elevation can curve in U/V on the taper.
      const segments = Math.max(1, Math.ceil(Math.max(Math.abs(nextX - x), Math.abs(nextY - y)) / SKIN_STEP_M));
      for (let j = 0; j < segments; j++) {
        const t = j / segments;
        outline.push([THREE.MathUtils.lerp(x, nextX, t), THREE.MathUtils.lerp(y, nextY, t)]);
      }
    }
    shape(outline, side, fill, stroke, true, true);
  };

  const roundRect = (x0: number, x1: number, y0: number, y1: number, side: 1 | -1, fill: string | null, stroke: string | null) => {
    const r = Math.min((x1 - x0) / 2, 0.08);
    const pts: [number, number][] = [];
    const steps = 6;
    const corner = (cx: number, cy: number, a0: number) => {
      for (let k = 0; k <= steps; k++) {
        const a = a0 + (k / steps) * (Math.PI / 2);
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
    };
    corner(x1 - r, y1 - r, 0);
    corner(x0 + r, y1 - r, Math.PI / 2);
    corner(x0 + r, y0 + r, Math.PI);
    corner(x1 - r, y0 + r, (3 * Math.PI) / 2);
    opening(pts, side, fill, stroke);
  };

  // Some approximate hatch locations extend below the A320 tail skin.
  // Shift only as far as needed to fit the whole outline on the side.
  const hatch = (x0: number, x1: number, y0: number, y1: number, side: PaintSide, stroke: string) => {
    let dy = 0;
    if (a320) {
      let bottom = -Infinity;
      let top = Infinity;
      const segments = Math.max(1, Math.ceil((x1 - x0) / SKIN_STEP_M));
      for (let i = 0; i <= segments; i++) {
        const { cy, hh } = fuselageSection(f, THREE.MathUtils.lerp(x0, x1, i / segments));
        bottom = Math.max(bottom, cy - hh + SIDE_EDGE_MARGIN_M);
        top = Math.min(top, cy + hh - SIDE_EDGE_MARGIN_M);
      }
      if (top - bottom < y1 - y0) return;
      dy = THREE.MathUtils.clamp(0, bottom - y0, top - y1);
    }
    roundRect(x0, x1, y0 + dy, y1 + dy, side, null, stroke);
  };

  const sides = (side?: PaintSide): readonly PaintSide[] => side === undefined ? [1, -1] : [side];
  const paintLettering = (canvas: HTMLCanvasElement, x0: number, x1: number, yTop: number, yBottom: number,
    sideOnly?: PaintSide, followProfile = false) => {
    for (const side of sides(sideOnly)) {
      const mirror = side === -1;
      for (const shift of [0, 1]) {
        const X0 = px(x0), X1 = px(x1);
        g.save();
        const xScale = ((X1 - X0) / canvas.width) * (mirror ? -1 : 1);
        // Per-station strips keep the visible top and bottom of the mark in place on the tapered skin.
        const steps = followProfile ? Math.min(canvas.width, Math.ceil((x1 - x0) / .16)) : 1;
        for (let i = 0; i < steps; i++) {
          const x = THREE.MathUtils.lerp(x0, x1, (mirror ? steps - i - .5 : i + .5) / steps);
          const Y0 = (vOf(yTop, side, followProfile ? x : undefined) + shift) * H;
          const Y1 = (vOf(yBottom, side, followProfile ? x : undefined) + shift) * H;
          const offset = Math.round(i / steps * canvas.width);
          const width = Math.round((i + 1) / steps * canvas.width) - offset;
          if (Y1 === Y0) continue;
          g.setTransform(xScale, 0, 0, (Y1 - Y0) / canvas.height, mirror ? X1 : X0, Y0);
          g.drawImage(canvas, offset, 0, width, canvas.height, offset, 0, width, canvas.height);
        }
        g.restore();
      }
    }
  };

  if (livery?.artwork) {
    livery.artwork.body({
      polygon(points, color, sideOnly) {
        const outline: PaintPoint[] = [];
        for (const [i, [x, y]] of points.entries()) {
          const [nextX, nextY] = points[(i + 1) % points.length];
          const steps = Math.max(1, Math.ceil(Math.abs(nextX - x) * L / .2));
          for (let j = 0; j < steps; j++) {
            outline.push([L * THREE.MathUtils.lerp(x, nextX, j / steps), THREE.MathUtils.lerp(y, nextY, j / steps)]);
          }
        }
        for (const side of sides(sideOnly)) shape(outline, side, color, null, true, true);
      },
      decal([from, to, top, bottom], draw, side) {
        const decal = document.createElement("canvas");
        decal.width = Math.max(240, Math.min(1536, Math.ceil((to - from) * W * 1.4)));
        decal.height = 320;
        const context = decal.getContext("2d")!;
        context.setTransform(decal.width, 0, 0, decal.height, 0, 0);
        draw(context);
        paintLettering(decal, from * L, to * L, top, bottom, side, true);
      },
      label(text, [from, to, top, bottom], color, font, side) {
        paintLettering(canvasLettering(text, color, font), from * L, to * L, top, bottom, side, true);
      },
    });
  } else if (livery) {
    // FlightCost colours use the existing belly band and title placement.
    for (const side of [1, -1] as const) {
      const belly: [number, number][] = [];
      for (let x = 0.3; x <= L; x += 0.25) belly.push([x, -1.35]);
      for (let x = L; x >= 0.3; x -= 0.25) belly.push([x, -2.3]);
      shape(belly, side, livery.belly, null);
      const band = (dy0: number, dy1: number, color: string, from: number) => {
        const pts: [number, number][] = [];
        for (let x = from; x <= L - 0.25; x += 0.2) pts.push([x, stripeY(x, L) + dy1]);
        for (let x = L - 0.25; x >= from; x -= 0.2) pts.push([x, stripeY(x, L) + dy0]);
        shape(pts, side, color, null);
      };
      band(-0.09, 0.09, livery.stripe, 3.2);
      band(-0.3, -0.25, livery.stripeThin, 5.0);
    }
    const name = def.shortName ?? "";
    if (name) {
      const title = canvasLettering(name, livery.title);
      const height = 1.45;
      const xA = modelX(L, S().titleX[0]), xB = modelX(L, S().titleX[1]);
      const width = Math.min(xB - xA, height * title.width / title.height);
      const center = (xA + xB) / 2;
      paintLettering(title, center - width / 2, center + width / 2, 1.28, 1.28 - height);
    }
  }

  // A moving door carries the livery, without the barrel seams or
  // duplicate hatch outlines. Its +Z side crosses the UV seam at v=0.
  if(surface==="leaf"){
    const map=canvasTexture(cv);
    map.wrapT=THREE.RepeatWrapping;
    return map;
  }
  const separate=def.id==="a320neo"&&surface==="body";
  // Кольцевые стыки и продольные нахлёсты обшивки.
  g.strokeStyle = PANEL_LINE;
  g.lineWidth = 2;
  // Skip the cockpit where a generic ring would run through the windscreen.
  for (let x = a320 ? 4.2 : 2.1; x < L - 2; x += 2.1) {
    g.beginPath();
    g.moveTo(px(x), 0);
    g.lineTo(px(x), H);
    g.stroke();
  }
  for (const y of [1.55, 0.05, -1.25]) {
    const start = 0.8;
    const end = L - 1.0;
    if (!a320) {
      for (const side of [1, -1] as const) shape([[start, y], [end, y]], side, null, PANEL_LINE, false);
      continue;
    }
    let segment: PaintPoint[] = [];
    const drawSegment = () => {
      if (segment.length >= 2)
        for (const side of [1, -1] as const) shape(segment, side, null, PANEL_LINE, false, true);
      segment = [];
    };
    const steps = Math.ceil((end - start) / SKIN_STEP_M);
    for (let i = 0; i <= steps; i++) {
      const x = THREE.MathUtils.lerp(start, end, i / steps);
      const { cy, hh } = fuselageSection(f, x);
      // A height outside the side skin would clamp to the crown or keel.
      if (Math.abs(y - cy) < hh - SIDE_EDGE_MARGIN_M) segment.push([x, y]);
      else drawSegment();
    }
    drawSegment();
  }
  // Для A320 — правый борт по Airbus AC 2-7-0, рис. 003-A01.
  if(!separate) for (const d of cargoOpenings(def)) hatch(d.x0, d.x1, d.y0, d.y1, a320 || tu214 ? -1 : 1, SEAM);
  // Лючки обслуживания: кислород и наземное питание слева у носа, вода и дренаж сзади.
  for (const [x0, w, y0, y1, sd] of [
    [3.6, 0.35, -1.3, -1.0, -1],
    [6.2, 0.4, -1.75, -1.45, 1],
    [L - 9.5, 0.35, -1.6, -1.35, 1],
    [L - 9.0, 0.35, -1.6, -1.35, -1],
  ] as [number, number, number, number, 1 | -1][])
    hatch(x0, x0 + w, y0, y1, sd, "rgba(20,30,40,0.4)");
  // Копоть у выхлопа ВСУ на кончике хвоста.
  const soot = g.createLinearGradient(px(L - 1.6), 0, px(L), 0);
  soot.addColorStop(0, "rgba(40,40,40,0)");
  soot.addColorStop(1, "rgba(40,40,40,0.55)");
  g.fillStyle = soot;
  g.fillRect(px(L - 1.6), 0, px(L) - px(L - 1.6), H);

  for (const side of [1, -1] as const) {
    // With x aft and y up, the port side seen with the nose pointing left is +z.
    const cabinSide = tu214 ? (side === 1 ? -1 : 1) : side;
    const placed = cabinPanes(def, cabinSide);
    const openings = cabinOpenings(def, cabinSide);
    for (const w of placed) {
      if(separate && openings.some(d=>w.x0>=d.x0 && w.x1<=d.x1)) continue;
      roundRect(w.x0, w.x1, w.y0, w.y1, side, WINDOW, null);
    }
    if(separate) continue;
    for (const d of openings) {
      if (a320 && d.poly?.length) opening(d.poly.map(([x, y]) => [x, y]), side, null, SEAM);
      else roundRect(d.x0, d.x1, d.y0, d.y1, side, null, SEAM);
      if (tu214) {
        const cx = (d.x0 + d.x1) / 2;
        roundRect(cx - 0.10, cx + 0.10, 0.43, 0.64, side, WINDOW, null);
      }
    }
    // Остекление кабины: на виде сбоку AC окна нарисованы незамкнутыми линиями — собираем стёкла
    // из их узлов (лобовое боковое, боковое, открываемая форточка).
    // Остекление кабины — отдельная геометрия (cockpit.ts), на текстуре его нет.
  }
  return canvasTexture(cv);
}

export function nacelleBandTexture(artwork: DemonstratorLivery): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 2;
  cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = artwork.nacelle;
  g.fillRect(0, 0, cv.width, cv.height);
  for (const { top, bottom, color } of artwork.nacelleBands ?? []) {
    g.fillStyle = color;
    g.fillRect(0, (1 - top) * cv.height / 2, cv.width, (top - bottom) * cv.height / 2);
  }
  const texture = canvasTexture(cv, 1);
  texture.channel = 1;
  return texture;
}

/** Детали несущей поверхности: u — доля размаха (по ширине холста), v — доля хорды (по высоте). */
function surfaceTexture(lines: number[][][], mapU: (u: number) => number = (u) => u): THREE.CanvasTexture {
  const W = 2048;
  const H = 512;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = PANEL;
  g.lineWidth = 2.5;
  for (const pl of lines) {
    g.beginPath();
    pl.forEach(([u, v], i) => {
      const X = mapU(u) * W;
      const Y = v * H;
      if (i === 0) g.moveTo(X, Y);
      else g.lineTo(X, Y);
    });
    g.stroke();
  }
  return canvasTexture(cv, 4);
}

export function wingTexture(): THREE.CanvasTexture {
  return surfaceTexture(S().wing.lines);
}
export function htailTexture(): THREE.CanvasTexture {
  return surfaceTexture(S().htail.lines);
}
export function vtailTexture(): THREE.CanvasTexture {
  const tip = S().vtail.tipY;
  const base = S().halfH;
  return surfaceTexture(S().vtail.lines, (u) => (u * tip - base) / (tip - base));
}
