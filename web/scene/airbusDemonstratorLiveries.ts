import type {
  DemonstratorLivery, FinPaint, FuselageMark, FuselagePaint, PaintPoint,
} from "./liveryArtwork.ts";

const WHITE = "#f7f7f3";
const CEO_BLUE = "#171b51";
const CEO_RED = "#c83135";
const CEO_ORANGE = "#e77119";
const CEO_YELLOW = "#fbc735";
const NEO_BLUE = "#102e76";
const NEO_CYAN = "#087db5";
const NEO_SILVER = "#bac0c7";
const MEDIUM = "500 220px Arial, sans-serif";
const BOLD = "700 220px Arial, sans-serif";
const HEAVY = "900 220px 'Arial Black', Arial, sans-serif";

type AirbusModel = "A319" | "A320" | "A321";

interface AirbusReference {
  model: AirbusModel;
  registration: string;
  year: number;
  photos: DemonstratorLivery["photos"];
  title: FuselageMark;
  reg: FuselageMark;
  /** Leading edge of the wrap at the crown, centreline and lower fuselage. */
  wrap: readonly [crown: number, middle: number, bottom: number];
}

function fillPolygon(ctx: CanvasRenderingContext2D, points: readonly PaintPoint[], color: string | CanvasGradient) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function wrapBand(paint: FuselagePaint, edge: AirbusReference["wrap"], from: number, to: number, color: string) {
  const [crown, middle, bottom] = edge;
  // The door stays within the blue and the lower edge sweeps forward beneath it.
  paint.polygon([
    [crown + from, 2.4], [middle + from, 0.30],
    [bottom + 0.019 + from, -1.02], [bottom + from, -2.35],
    [bottom + to, -2.35], [bottom + 0.019 + to, -1.02],
    [middle + to, 0.30], [crown + to, 2.4],
  ], color);
}

export function airbusSwirl(ctx: CanvasRenderingContext2D, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.065;
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(0.5, 0.5);
    ctx.rotate(i * Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0.008, -0.43);
    ctx.bezierCurveTo(0.29, -0.42, 0.27, -0.20, 0.071, -0.123);
    ctx.stroke();
    ctx.restore();
  }
}

function finRibbon(paint: FinPaint, startRoot: number, startTip: number,
  endRoot: number, endTip: number, color: string) {
  fillPolygon(paint.context, [
    paint.point(startRoot, 0), paint.point(startTip, 1.03),
    paint.point(endTip, 1.03), paint.point(endRoot, 0),
  ], color);
}

function tailLetteringFrame(paint: FinPaint, start: PaintPoint, end: PaintPoint) {
  const [x0, y0] = start;
  const [x1, y1] = end;
  const angle = Math.atan2(y1 - y0, x1 - x0);
  paint.context.translate((x0 + x1) / 2, (y0 + y1) / 2);
  paint.context.rotate(angle);
  return Math.hypot(x1 - x0, y1 - y0);
}

function classicTail(paint: FinPaint, model: AirbusModel) {
  finRibbon(paint, 0.07, 0.12, 0.71, 1.58, CEO_YELLOW);
  finRibbon(paint, 0.07, 0.12, 0.665, 1.47, CEO_ORANGE);
  finRibbon(paint, 0.07, 0.12, 0.623, 1.34, CEO_RED);
  finRibbon(paint, 0.07, 0.12, 0.565, 1.22, CEO_BLUE);

  const ctx = paint.context;
  ctx.save();
  const length = tailLetteringFrame(paint, paint.point(0.33, 0.15), paint.point(0.63, 0.89));
  paint.label(model, [0, 0], length * 1.14, 1.64, WHITE, HEAVY);
  ctx.restore();
}

function classicLivery(reference: AirbusReference): DemonstratorLivery {
  const { model, registration, year, photos, title, reg, wrap } = reference;
  return {
    id: `airbus-${registration.toLowerCase()}`,
    label: "Airbus Industrie",
    registration, year, photos,
    fuselage: WHITE,
    fin: ["#fafaf5", "#f0f0eb"],
    nacelle: WHITE,
    wing: "#c5c7c7",
    wingtip: CEO_BLUE,
    hinge: "rgba(36,43,60,.33)",
    body(paint) {
      wrapBand(paint, wrap, 0, 0.078, CEO_BLUE);
      wrapBand(paint, wrap, 0.078, 0.0845, CEO_RED);
      wrapBand(paint, wrap, 0.0845, 0.091, CEO_ORANGE);
      wrapBand(paint, wrap, 0.091, 0.097, CEO_YELLOW);
      paint.label(model, title, CEO_BLUE, HEAVY);
      paint.label("AIRBUS INDUSTRIE", [0.039, 0.081, -0.29, -0.46], CEO_BLUE, BOLD);
      paint.label(registration, reg, "#262627", MEDIUM);
      if (model === "A320") {
        paint.decal([0.082, 0.101, 1.39, 0.81], ctx => airbusSwirl(ctx, CEO_BLUE), 1);
        paint.decal([0.177, 0.196, 1.39, 0.81], ctx => airbusSwirl(ctx, CEO_BLUE), -1);
      }
    },
    tail(paint) {
      classicTail(paint, model);
    },
  };
}

/** The connected lowercase mark used on the fin and fuselage titles. */
function neoWordmark(ctx: CanvasRenderingContext2D, color: string | CanvasGradient) {
  ctx.fillStyle = color;
  ctx.beginPath();
  // n
  ctx.moveTo(0, 0.97);
  ctx.lineTo(0, 0.16);
  ctx.quadraticCurveTo(0, 0.03, 0.05, 0.03);
  ctx.lineTo(0.155, 0.03);
  ctx.bezierCurveTo(0.276, 0.03, 0.343, 0.185, 0.343, 0.51);
  ctx.lineTo(0.343, 0.97);
  ctx.lineTo(0.244, 0.97);
  ctx.lineTo(0.244, 0.52);
  ctx.bezierCurveTo(0.244, 0.31, 0.208, 0.22, 0.144, 0.22);
  ctx.lineTo(0.103, 0.22);
  ctx.lineTo(0.103, 0.97);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  // e, with the longer lower arm connecting to the o
  ctx.moveTo(0.303, 0.43);
  ctx.bezierCurveTo(0.303, 0.152, 0.389, 0.02, 0.481, 0.02);
  ctx.bezierCurveTo(0.585, 0.02, 0.654, 0.181, 0.654, 0.46);
  ctx.lineTo(0.654, 0.558);
  ctx.lineTo(0.406, 0.558);
  ctx.bezierCurveTo(0.407, 0.698, 0.445, 0.77, 0.513, 0.77);
  ctx.bezierCurveTo(0.566, 0.77, 0.615, 0.72, 0.677, 0.58);
  ctx.lineTo(0.736, 0.737);
  ctx.bezierCurveTo(0.663, 0.906, 0.595, 0.99, 0.509, 0.99);
  ctx.bezierCurveTo(0.386, 0.99, 0.303, 0.826, 0.303, 0.55);
  ctx.closePath();
  ctx.moveTo(0.407, 0.392);
  ctx.lineTo(0.554, 0.392);
  ctx.bezierCurveTo(0.551, 0.273, 0.53, 0.209, 0.483, 0.209);
  ctx.bezierCurveTo(0.44, 0.209, 0.416, 0.276, 0.407, 0.392);
  ctx.closePath();
  ctx.fill("evenodd");

  ctx.beginPath();
  ctx.ellipse(0.814, 0.499, 0.186, 0.486, 0, 0, 2 * Math.PI);
  ctx.ellipse(0.814, 0.499, 0.084, 0.271, 0, 0, 2 * Math.PI);
  ctx.fill("evenodd");
}

function neoTail(paint: FinPaint, germanFlag: boolean) {
  const ctx = paint.context;
  const [leading, root] = paint.point(0, 0);
  const [trailing, tip] = paint.point(1, 1);
  const blue = ctx.createLinearGradient(leading, root, trailing, tip);
  blue.addColorStop(0, "#0958ac");
  blue.addColorStop(0.32, NEO_BLUE);
  blue.addColorStop(1, "#071f59");
  fillPolygon(ctx, [paint.point(0.06, 0), paint.point(0.08, 1.02),
    paint.point(1.42, 1.02), paint.point(0.66, 0)], blue);

  ctx.save();
  const length = tailLetteringFrame(paint, paint.point(0.32, 0.08), paint.point(0.59, 0.94));
  const width = length * 1.02;
  const height = 1.85;
  ctx.scale(paint.mirrorText ? -width : width, -height);
  ctx.translate(-0.5, -0.5);
  const ice = ctx.createLinearGradient(0, 0.2, 1, 0.8);
  ice.addColorStop(0, "#73baed");
  ice.addColorStop(1, "#dceefd");
  neoWordmark(ctx, ice);
  ctx.restore();

  if (germanFlag) {
    fillPolygon(ctx, [paint.point(0.06, 1.02), paint.point(0.92, 1.02),
      paint.point(0.85, 0.925), paint.point(0.37, 0.96), paint.point(0.12, 0.949)],
    "#e65926");
    const [x, y] = paint.point(0.39, 0.87);
    ctx.fillStyle = "#1f2222";
    ctx.fillRect(x - 0.17, y, 0.34, 0.073);
    ctx.fillStyle = "#c32725";
    ctx.fillRect(x - 0.17, y - 0.073, 0.34, 0.073);
    ctx.fillStyle = "#f3bb35";
    ctx.fillRect(x - 0.17, y - 0.146, 0.34, 0.073);
  }
}

function neoTitle(paint: FuselagePaint, model: AirbusModel, title: FuselageMark) {
  const [left, right, top, bottom] = title;
  const join = left + (right - left) * 0.67;
  // Titles read AIRBUS / model on the left side and model / AIRBUS on the right.
  paint.label("AIRBUS", [left, join, top, bottom], NEO_CYAN, BOLD);
  paint.label(model, [join, right, top - 0.12, bottom + 0.04], NEO_BLUE, BOLD);
}

function neoLivery(reference: AirbusReference, sloganEnd: number): DemonstratorLivery {
  const { model, registration, year, photos, title, reg, wrap } = reference;
  return {
    id: `airbus-${registration.toLowerCase()}`,
    label: "Airbus neo",
    registration, year, photos,
    fuselage: WHITE,
    fin: ["#fafaf6", "#f3f4f3"],
    nacelle: WHITE,
    wing: "#c5c8cb",
    wingtip: NEO_BLUE,
    hinge: "rgba(42,58,77,.36)",
    body(paint) {
      wrapBand(paint, wrap, 0, 0.103, NEO_BLUE);
      paint.decal([title[0] + 0.012, title[1] - 0.006, 1.75, 0.61], ctx => neoWordmark(ctx, NEO_SILVER));
      paint.label("unbeatable fuel efficiency", [title[1], sloganEnd, 1.63, 1.04], "#9aa1a9", MEDIUM);
      neoTitle(paint, model, title);
      // F-WNEW uses a dedicated high-resolution mask on the nose.
      if (registration !== "F-WNEW") {
        paint.decal([0.034, 0.04, 0.22, 0.01], ctx => airbusSwirl(ctx, NEO_BLUE));
        paint.label("AIRBUS", [0.041, 0.071, 0.26, -0.04], NEO_BLUE, BOLD);
      }
      paint.label(registration, reg, "#34383c", MEDIUM);
    },
    tail(paint) {
      neoTail(paint, registration.startsWith("D-"));
    },
  };
}

export const AIRBUS_DEMONSTRATOR_LIVERIES: Record<string, DemonstratorLivery> = {
  a319ceo: classicLivery({
    model: "A319", registration: "F-WWDB", year: 1995,
    photos: ["https://www.pictaero.com/en/pictures/picture,232447"],
    title: [0.172, 0.365, 1.39, -0.53], reg: [0.651, 0.706, 1.07, 0.73],
    wrap: [0.807, 0.762, 0.689],
  }),
  a319neo: neoLivery({
    model: "A319", registration: "D-AVWA", year: 2017,
    photos: ["https://www.airbus.com/en/newsroom/press-releases/2017-03-the-airbus-a319neo-takes-to-the-skies"],
    title: [0.148, 0.368, 0.71, -0.36], reg: [0.731, 0.794, 1.42, 1.04],
    wrap: [0.837, 0.807, 0.747],
  }, 0.727),
  a320ceo: classicLivery({
    model: "A320", registration: "F-WWAI", year: 1987,
    photos: [
      "https://www.airhistory.net/photo/24614/F-WWAI",
      "https://www.jetphotos.com/photo/9156793",
      "https://commons.wikimedia.org/wiki/File:F-WWAI_A320-131_Airbus_Industrie(prototype)_FAB_SEP88_(13753510323).jpg",
    ],
    title: [0.102, 0.174, 1.49, 0.79], reg: [0.712, 0.760, 1.36, 0.98],
    wrap: [0.815, 0.793, 0.726],
  }),
  a320neo: neoLivery({
    model: "A320", registration: "F-WNEW", year: 2015,
    photos: [
      "https://commons.wikimedia.org/wiki/File:AIB_A320neo_F-WNEW_27may15_LFBO-1.jpg",
      "https://www.ge.com/news/reports/airbus-gets-1st-production-jet-engines-with-3d-printed-parts-from-cfm",
    ],
    title: [0.167, 0.361, 0.76, -0.30], reg: [0.716, 0.774, 1.36, 0.99],
    wrap: [0.832, 0.801, 0.728],
  }, 0.716),
  a321ceo: classicLivery({
    model: "A321", registration: "F-WWIA", year: 1993,
    photos: ["https://www.jetphotos.com/photo/72909", "https://www.airwaysmag.com/new-post/3-11-1993-maiden-flight-of-the-airbus-a321"],
    title: [0.122, 0.288, 1.39, -0.49], reg: [0.724, 0.774, 1.06, 0.73],
    wrap: [0.843, 0.819, 0.762],
  }),
  a321neo: neoLivery({
    model: "A321", registration: "D-AVXB", year: 2016,
    photos: ["https://www.airbus.com/en/newsroom/press-releases/2016-02-a321neo-takes-to-the-sky-for-the-first-time"],
    title: [0.136, 0.327, 0.75, -0.33], reg: [0.748, 0.796, 1.39, 0.99],
    wrap: [0.851, 0.821, 0.761],
  }, 0.667),
};
