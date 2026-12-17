import type { DemonstratorLivery, FinPaint, FuselagePaint, FuselageMark, PaintPoint, PaintSide } from "./liveryArtwork.ts";

const WHITE = "#f4f4f1";
const SILVER = "#b8c1c8";
const WING = "#c5cbd0";
const RED = "#c52f34";
const NAVY = "#152d59";
const DARK_BLUE = "#122644";
const BOEING_BLUE = "#174b83";
const BLOCK = "italic 900 220px 'Arial Black', Arial, sans-serif";
const SANS = "700 220px Arial, sans-serif";
const LIGHT = "400 220px Arial, sans-serif";
const HOUSE_NACELLE_STRIPES = [
  { top: -.49, bottom: -.57, color: RED },
  { top: -.57, bottom: -.62, color: WHITE },
  { top: -.62, bottom: -.70, color: NAVY },
  { top: -.70, bottom: -.75, color: WHITE },
  { top: -.75, bottom: -.83, color: BOEING_BLUE },
] as const;

function horizontalBand(paint: FuselagePaint, upper: readonly PaintPoint[], width: number, color: string) {
  const lower = upper.map(([x, y]): PaintPoint => [x, y - width]).reverse();
  paint.polygon([...upper, ...lower], color);
}

function fillBelow(paint: FuselagePaint, boundary: readonly PaintPoint[], color: string) {
  paint.polygon([...boundary, [1, -3], [0, -3]], color);
}

function fillAbove(paint: FuselagePaint, boundary: readonly PaintPoint[], color: string) {
  paint.polygon([...boundary, [1, 3], [0, 3]], color);
}

function houseBody(
  paint: FuselagePaint, title: string, registration: string, titleBox: FuselageMark,
  registrationBox: FuselageMark, blueBelly?: string,
) {
  // Thin cheatlines below the cabin windows, rising over the narrowing aft body.
  const path: readonly PaintPoint[] = [
    [0, 0.06], [.030, -.07], [.072, -.23], [.127, -.30],
    [.770, -.30], [.828, -.22], [.864, -.05], [.897, .25],
    [.919, .54], [.941, .78], [.968, 1.10], [1, 1.49],
  ];
  if (blueBelly) {
    fillBelow(paint, path.map(([x, y]) => [x, y - .67]), blueBelly);
  }
  horizontalBand(paint, path, .12, RED);
  horizontalBand(paint, path.map(([x, y]) => [x, y - .12]), .13, WHITE);
  horizontalBand(paint, path.map(([x, y]) => [x, y - .25]), .145, NAVY);
  horizontalBand(paint, path.map(([x, y]) => [x, y - .395]), .13, WHITE);
  horizontalBand(paint, path.map(([x, y]) => [x, y - .525]), .145, BOEING_BLUE);
  paint.label(title, titleBox, NAVY, BLOCK);
  paint.label(registration, registrationBox, NAVY, SANS);
}

function finPolygon(paint: FinPaint, coordinates: readonly PaintPoint[], color: string) {
  const { context: ctx, point } = paint;
  const [first, ...rest] = coordinates;
  ctx.beginPath();
  ctx.moveTo(...point(...first));
  for (const coordinate of rest) ctx.lineTo(...point(...coordinate));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function houseTail(paint: FinPaint, title: string, lowerFin: string, classic = false) {
  const edge: readonly PaintPoint[] = classic
    ? [[.36, 0], [.51, .12], [.65, .25], [.75, .40], [.79, .55], [.86, .71], [.95, .87], [1.01, .98]]
    : [[.35, 0], [.47, .10], [.59, .23], [.70, .37], [.80, .49], [.91, .61], [1.10, .78]];
  const trailingEdge = edge.map(([chord, height]): PaintPoint => [chord + .19, height]);
  finPolygon(paint, [...trailingEdge, [1.06, 0]], lowerFin);
  const stripes = [
    { color: RED, from: -.075, to: -.024 },
    { color: WHITE, from: -.024, to: .025 },
    { color: NAVY, from: .025, to: .083 },
    { color: WHITE, from: .083, to: .133 },
    { color: BOEING_BLUE, from: .133, to: .192 },
  ];
  for (const { color, from, to } of stripes) {
    const start = edge.map(([chord, height]): PaintPoint => [chord + from, height]);
    const end = edge.map(([chord, height]): PaintPoint => [chord + to, height]).reverse();
    finPolygon(paint, [...start, ...end], color);
  }
  paint.label(title, paint.point(.45, .57), 4.12, 1.43, NAVY, BLOCK, .91);
}

function boeingEmblem(paint: FuselagePaint, to: number, centerY: number, side: PaintSide) {
  paint.decal([to - .027, to, centerY + .33, centerY - .33], (ctx) => {
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = .073;
    ctx.beginPath();
    ctx.ellipse(.46, .55, .28, .34, -.50, .09, 5.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(.10, .96);
    ctx.bezierCurveTo(.29, .75, .53, .42, .95, .09);
    ctx.quadraticCurveTo(.68, .47, .67, .78);
    ctx.stroke();
  }, side);
}

const MAX_NAVY = "#07405a";
const MAX_TEAL = "#0e9dd0";
const ECO_BLUE = "#258fc9";
const ECO_NAVY = "#1e4c78";

export const BOEING_DEMONSTRATOR_LIVERIES: Record<string, DemonstratorLivery> = {
  "b737-300": {
    id: "boeing-n73700",
    label: "Boeing · N73700",
    registration: "N73700",
    year: 1984,
    photos: [
      "https://secure.boeingimages.com/archive/737-300-in-Flight-Above-a-Snowy-Mountain-Range-2F3XC5M69K6.html",
      "https://www.airhistory.net/photo/307735/N73700",
    ],
    fuselage: SILVER,
    belly: "#969fa6",
    fin: ["#e8ebee", "#d9dfe4"],
    nacelle: "#c5ced4",
    nacelleBands: HOUSE_NACELLE_STRIPES,
    wing: WING,
    body(paint) {
      houseBody(paint, "BOEING 737-300", "N73700", [.180, .446, 1.44, .78], [.744, .818, 1.29, .95]);
    },
    tail(paint) {
      houseTail(paint, "737", "#a9b5be", true);
    },
  },
  "b737-800": {
    id: "boeing-n737bx",
    label: "Boeing · N737BX",
    registration: "N737BX",
    year: 1997,
    photos: [
      "https://secure.boeingimages.com/archive/737-800-Rollout-Ceremony-2F3XC5OCL7X.html",
      "https://www.airhistory.net/photo/262293/N737BX",
      "https://www.seattlepi.com/business/boeing/article/Boeing-unveils-latest-737-airliner-in-Renton-12552824.php",
    ],
    fuselage: WHITE,
    belly: DARK_BLUE,
    fin: [WHITE, "#eaedf0"],
    nacelle: WHITE,
    nacelleBands: HOUSE_NACELLE_STRIPES,
    wing: WING,
    wingtip: WHITE,
    body(paint) {
      houseBody(paint, "BOEING 737-800", "N737BX", [.133, .345, 1.49, .81], [.756, .827, 1.34, .98], DARK_BLUE);
      paint.label("Experimental", [.133, .184, .775, .575], NAVY, SANS);
      paint.label("Building on Success", [.029, .104, .55, .10], "#a1262e", "italic 700 220px Georgia, serif");
    },
    tail(paint) {
      houseTail(paint, "737", NAVY);
    },
  },
  "b737-8": {
    id: "boeing-n8701q",
    label: "Boeing · Spirit of Renton",
    registration: "N8701Q",
    year: 2015,
    photos: [
      "https://boeing.mediaroom.com/Boeing-Debuts-First-737-MAX-8",
      "https://theairchive.net/boeing-737-max-rollout-renton-fal-dec-2015/",
    ],
    fuselage: WHITE,
    belly: MAX_NAVY,
    fin: ["#169ec5", "#079cc7"],
    nacelle: WHITE,
    wing: WING,
    wingtip: WHITE,
    hinge: "rgba(227,235,243,.46)",
    body(paint) {
      const lowerSweep: readonly PaintPoint[] = [
        [0, -.10], [.060, -.11], [.134, -.05], [.205, -.09], [.288, -.29],
        [.380, -.54], [.486, -.64], [.576, -.58], [.655, -.43], [.731, -.16],
        [.814, .13], [.889, .39], [.957, .61], [1, .77],
      ];
      fillBelow(paint, lowerSweep, MAX_NAVY);
      paint.polygon([
        [.733, -.12], [.787, .23], [.821, .49], [.860, .87], [.897, 1.35], [.933, 1.77], [1, 1.44],
        [1, .78], [.967, .66], [.902, .44], [.832, .20], [.780, .05],
      ], MAX_TEAL);
      for (let i = 0; i < 9; i++) {
        const y = -.48 - i * .105;
        const tint = i < 5 ? "#0e7798" : "#126781";
        paint.polygon([
          [.48 + i * .010, y - .21], [.66, y - .03], [.80, y + .17], [.90 - i * .009, y + .37],
          [.80, y + .10], [.66, y - .09],
        ], tint);
      }
      paint.label("737 MAX", [.240, .389, 1.37, .21], "#a9afb8", LIGHT);
      paint.label("737 MAX", [.032, .077, -.18, -.56], WHITE, BLOCK);
      paint.label("Spirit of Renton", [.027, .088, .49, .21], "#29434d", "italic 700 220px Georgia, serif");
      boeingEmblem(paint, .111, -.57, 1);
      boeingEmblem(paint, .202, -.57, -1);
      paint.label("BOEING", [.112, .196, -.23, -.91], WHITE, BLOCK, 1);
      paint.label("BOEING", [.103, .175, -.23, -.91], WHITE, BLOCK, -1);
      paint.label("N8701Q", [.748, .808, -.23, -.72], WHITE, SANS);
    },
    tail(paint) {
      const { context: ctx, point } = paint;
      for (let row = 1; row < 14; row++) {
        for (let column = 0; column < 10; column++) {
          const chord = .04 + .098 * column + .048 * (row % 2);
          const height = row / 14;
          const [x, y] = point(chord, height);
          ctx.fillStyle = (column + row) % 3 === 0 ? "#0588b0" : "#118fb9";
          ctx.beginPath();
          ctx.moveTo(x, y + .10);
          ctx.lineTo(x + .09, y);
          ctx.lineTo(x, y - .10);
          ctx.lineTo(x - .09, y);
          ctx.closePath();
          ctx.fill();
        }
      }
      paint.label("8", point(.54, .47), 3.45, 5.48, WHITE, "700 220px Arial, sans-serif");
      paint.label("737", point(.66, .16), 2.44, .82, WHITE, BLOCK);
    },
  },
  "b757-200-rb": {
    id: "boeing-n757a",
    label: "Boeing · N757A",
    registration: "N757A",
    year: 1982,
    photos: [
      "https://secure.boeingimages.com/archive/757-200-Rollout-Celebration-2F3XC54RGLO.html",
      "https://www.airhistory.net/photo/298535/N757A",
      "https://www.thisdayinaviation.com/tag/boeing-757-200/",
    ],
    fuselage: WHITE,
    belly: BOEING_BLUE,
    fin: [WHITE, "#edf0f2"],
    nacelle: WHITE,
    nacelleBands: [...HOUSE_NACELLE_STRIPES, { top: -.83, bottom: -1, color: BOEING_BLUE }],
    wing: WING,
    body(paint) {
      houseBody(paint, "BOEING 757", "N757A", [.143, .326, 1.50, .80], [.788, .846, 1.16, .85], BOEING_BLUE);
    },
    tail(paint) {
      houseTail(paint, "757", BOEING_BLUE);
    },
  },
  "b757-200-pw": {
    id: "boeing-n757et",
    label: "Boeing · ecoDemonstrator",
    registration: "N757ET",
    year: 2015,
    photos: [
      "https://boeing.mediaroom.com/2015-03-18-Boeing-ecoDemonstrator-757-Flight-Tests-Focus-on-Aerodynamic-Efficiency",
      "https://ntrs.nasa.gov/api/citations/20160007668/downloads/20160007668.pdf#page=5",
      "https://www.flickr.com/photos/31892280%40N02/18761809718/",
    ],
    fuselage: WHITE,
    belly: "#e5e9ec",
    fin: ["#79c3ed", "#2d91c9"],
    nacelle: WHITE,
    wing: WING,
    hinge: "rgba(227,235,243,.46)",
    body(paint) {
      fillAbove(paint, [
        [0, -.15], [.071, -.36], [.135, -.42], [.187, -.35], [.225, -.10],
        [.265, .29], [.312, .68], [.368, 1.04], [.438, 1.38], [.515, 1.68],
        [.565, 1.79], [.629, 1.62], [.683, 1.33], [.724, .96], [.765, .48],
        [.807, -.04], [.853, -.39], [.903, -.42], [.945, -.28], [1, .12],
      ], ECO_BLUE);
      paint.polygon([
        [0, 1.48], [.104, 1.78], [.207, 1.86], [.331, 1.90], [.492, 1.88], [.602, 1.84], [.672, 1.69],
        [.606, 1.58], [.497, 1.62], [.355, 1.56], [.211, 1.57], [.092, 1.49], [0, 1.18],
      ], "#75c1e9");
      paint.polygon([
        [.513, 1.81], [.645, 1.89], [.778, 1.86], [.885, 1.73], [1, 1.10],
        [1, .26], [.941, .39], [.879, .53], [.830, .67], [.774, .95],
        [.721, 1.28], [.660, 1.59], [.592, 1.72],
      ], ECO_NAVY);
      paint.label("ecoDemonstrator", [.080, .225, 1.41, .70], WHITE, LIGHT);
      boeingEmblem(paint, .121, -.035, 1);
      boeingEmblem(paint, .134, -.035, -1);
      paint.label("BOEING", [.119, .173, .16, -.25], WHITE, BLOCK, 1);
      paint.label("BOEING", [.061, .110, .16, -.25], WHITE, BLOCK, -1);
      paint.label("N757ET", [.775, .834, 1.02, .55], WHITE, SANS);
      paint.label("World of TUI", [.619, .713, 1.06, .63], "#ca3153", SANS);
      paint.decal([.669, .694, -.27, -.75], (ctx) => {
        ctx.fillStyle = "#1d5aa3";
        ctx.beginPath();
        ctx.ellipse(.5, .5, .46, .45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#e14c51";
        ctx.lineWidth = .08;
        ctx.beginPath();
        ctx.moveTo(.20, .64);
        ctx.quadraticCurveTo(.55, .57, .81, .22);
        ctx.stroke();
      });
      paint.label("NASA", [.673, .691, -.35, -.66], WHITE, "italic 700 220px Georgia, serif");
    },
    tail(paint) {
      const { context: ctx, point } = paint;
      // The white pattern depicts the flow-visualization tufts seen on the 2015 NASA flights.
      ctx.fillStyle = "rgba(255,255,255,.77)";
      for (let row = 1; row < 24; row++) {
        const height = row / 24;
        for (let column = 0; column < 7; column++) {
          const chord = .59 + .055 * column + .017 * (row % 2);
          const [x, y] = point(chord, height);
          ctx.beginPath();
          ctx.ellipse(x, y, .066 - .023 * height, .045 + .017 * height, .13, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  },
};
