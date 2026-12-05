import type { DemonstratorLivery, FinPaint, FuselageMark, PaintPoint, PaintSide } from "./liveryArtwork.ts";

const LENGTH = 45.22;
const PORT = 1;
const STARBOARD = -1;
const BLUE = "#084989";
const INK = "#152a43";
const WHITE = "#f6f7f8";
const RED = "#c41828";

const station = (x: number) => x / LENGTH;
const mark = (from: number, to: number, top: number, bottom: number): FuselageMark =>
  [station(from), station(to), top, bottom];

// Port title reconstructed from the window and door aligned July 2024 profile.
// The two groups maintain the physical break at L2. The starboard break at R2
// carries a dash, visible in the August 2024 starboard profile.
const LETTERS = "M 0 0 H 50 V 7 H 31 L 30 42 H 21 L 21 7 H 0 Z " +
  "M 54 6 H 64 L 80 32 L 94 6 H 104 L 70 61 H 61 L 74 40 Z";
const NUMERALS = "M 0 8 C 10 -1 31 -2 39 5 C 51 15 38 22 28 26 C 20 29 15 33 12 35 " +
  "H 44 V 43 H 0 C 2 28 10 23 23 19 C 32 16 37 15 33 11 C 27 5 15 6 6 13 Z " +
  "M 50 4 L 58 0 H 66 V 43 H 57 V 10 L 51 12 Z " +
  "M 77 28 L 106 0 H 113 V 28 H 122 V 35 H 113 V 43 H 104 V 35 H 77 Z " +
  "M 90 28 H 104 V 12 Z";
const DASH = "M 0 0 H 1 V 1 H 0 Z";

function paintedPath(commands: string, width: number, height: number, color = BLUE) {
  return (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.scale(1 / width, 1 / height);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(commands), "evenodd");
    ctx.restore();
  };
}

const letters = paintedPath(LETTERS, 104, 61);
const numerals = paintedPath(NUMERALS, 122, 43);
const dash = paintedPath(DASH, 1, 1);
const smallType = paintedPath(`${LETTERS} M 115 24 H 133 V 32 H 115 Z`, 133, 61, INK);
const smallNumerals = paintedPath(NUMERALS, 122, 43, INK);
const uacWordmark = paintedPath(
  "M 18 2 C 9 -3 0 4 0 12 C 0 20 8 24 15 20 C 24 15 24 5 18 2 Z " +
  "M 16 5 C 22 8 17 17 12 18 C 6 20 2 16 4 11 C 6 6 11 2 16 5 Z " +
  "M 17 21 L 33 2 H 36 L 37 21 H 33 L 32 7 L 21 21 Z " +
  "M 41 2 H 45 L 43 10 L 54 2 H 59 L 47 12 L 55 21 H 50 L 42 13 L 40 21 H 36 Z " +
  "M 76 8 A 7 7 0 1 1 62 8 A 7 7 0 1 1 76 8 Z M 64 5 L 71 5 Q 73 5 73 8 L 73 13 Q 71 8 64 5 Z",
  76, 22, INK,
);

// Both edges follow the sweep through the windows and taper onto the crown.
// Stations are in metres on the reference-length model, heights from its axis.
const SWEEP: readonly PaintPoint[] = [
  [25.0, -1.87], [26.0, -1.76], [27.0, -1.58], [28.0, -1.32],
  [29.0, -1.00], [30.0, -.60], [31.0, -.13], [32.0, .39],
  [33.0, .94], [33.7, 1.36], [34.4, 1.71], [35.1, 1.94], [35.8, 2.03],
  [35.1, 1.99], [34.4, 1.86], [33.7, 1.60], [33.0, 1.26], [32.0, .71],
  [31.0, .19], [30.0, -.34], [29.0, -.78], [28.0, -1.17], [27.0, -1.48],
  [26.0, -1.72],
];

function flag(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, 1, 1 / 3);
  ctx.fillStyle = "#10467f";
  ctx.fillRect(0, 1 / 3, 1, 1 / 3);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 2 / 3, 1, 1 / 3);
}

function finArtwork({ context: ctx, point: finPoint, mirrorText }: FinPaint) {
  // The reference height starts at the fuselage crown, above the fin texture's lower edge.
  const crown = (2.05 - 1.25) / (9.825 - 1.25);
  const point = (chord: number, height: number) => finPoint(chord, crown + (1 - crown) * height);
  ctx.fillStyle = WHITE;
  // The paths meet the swept leading edge and are cropped by the trailing edge.
  ctx.beginPath();
  ctx.moveTo(...point(0, .25));
  ctx.bezierCurveTo(...point(.11, .45), ...point(.54, .74), ...point(1.05, .81));
  ctx.lineTo(...point(1.05, .78));
  ctx.bezierCurveTo(...point(.54, .71), ...point(.12, .43), ...point(0, .25));
  ctx.closePath();
  ctx.moveTo(...point(0, .25));
  ctx.bezierCurveTo(...point(.15, .46), ...point(.58, .59), ...point(1.05, .60));
  ctx.lineTo(...point(1.05, .575));
  ctx.bezierCurveTo(...point(.58, .566), ...point(.16, .44), ...point(0, .25));
  ctx.closePath();
  ctx.fill();

  // Short white segments across the upper arc seen in the corresponding profiles.
  ctx.save();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = .060;
  ctx.lineCap = "round";
  for (const [chord, height, from, to] of (mirrorText
    ? [[.41, .65, -.10, .11]]
    : [[.36, .621, -.19, .02], [.41, .670, -.08, .13], [.48, .725, .06, .23]])) {
    const [x, y] = point(chord, height);
    ctx.beginPath();
    ctx.moveTo(x, y + from);
    ctx.lineTo(x + .005, y + to);
    ctx.stroke();
  }
  ctx.restore();

  // The aircraft emblem keeps its reading orientation when seen from either side.
  // The circle and its swept cutout are a single fill so the fin blue shows through.
  ctx.save();
  ctx.translate(...point(.37, .182));
  ctx.scale(mirrorText ? -1 : 1, -1);
  const emblem = new Path2D("M .75 0 A .75 .75 0 1 1 -.75 0 A .75 .75 0 1 1 .75 0 Z " +
    "M -.48 -.42 Q -.19 -.39 .23 -.37 Q .35 -.36 .35 -.24 L .33 .48 " +
    "Q .25 .20 .14 .04 Q -.04 -.22 -.48 -.42 Z");
  ctx.fill(emblem, "evenodd");
  ctx.restore();
}

export const TU214_DEMONSTRATOR_LIVERY: DemonstratorLivery = {
  id: "tu214-uac",
  label: "ОАК · RA-64518",
  registration: "RA-64518",
  year: 2024,
  photos: [
    "https://russianplanes.net/id339101", // Artem Sharaev, port, July 2024.
    "https://russianplanes.net/id340983", // Daniil Popov, starboard, August 2024.
    "https://russianplanes.net/id337348", // DP-BizavMen, starboard and underside, July 2024.
    "https://commons.wikimedia.org/wiki/File:KHA_8379-Enhanced-NR.jpg", // Sijokun, port, February 2024, CC BY-SA 4.0.
    "https://flyredwings.com/press/news/aviakompaniya-red-wings-popolnila-park-samoletom-tu-214/",
  ],
  fuselage: WHITE,
  fin: ["#06498a", "#0a3b78"],
  nacelle: "#f5f6f7",
  wing: "#cbd2d8",
  wingtip: RED,
  hinge: "rgba(18,42,66,.66)",
  body(paint) {
    paint.polygon(SWEEP.map(([x, y]): PaintPoint => [station(x), y]), BLUE);
    paint.decal(mark(8.27, 11.59, 1.06, -.91), letters, PORT);
    paint.decal(mark(12.64, 16.65, 1.06, -.31), numerals, PORT);
    paint.decal(mark(12.63, 16.23, 1.06, -.91), letters, STARBOARD);
    paint.decal(mark(7.46, 11.46, 1.06, -.31), numerals, STARBOARD);
    paint.decal(mark(11.86, 12.36, .64, .37), dash, STARBOARD);
    paint.decal(mark(5.58, 6.04, 1.14, .92), flag);
    paint.decal(mark(2.77, 3.74, .44, .16), uacWordmark, PORT);
    paint.decal(mark(3.12, 4.09, .44, .16), uacWordmark, STARBOARD);
    paint.label("ТУПОЛЕВ", mark(3.76, 4.42, .27, .16), INK, undefined, PORT);
    paint.label("ТУПОЛЕВ", mark(2.44, 3.10, .27, .16), INK, undefined, STARBOARD);
    paint.label("RA-64518", mark(34.85, 36.68, 1.15, .88), INK);
    for (const side of [PORT, STARBOARD] as const satisfies readonly PaintSide[]) {
      const port = side === PORT;
      paint.decal(mark(port ? 33.65 : 35.20, port ? 34.57 : 36.12, -.46, -.89), smallType, side);
      paint.decal(mark(port ? 34.61 : 34.34, port ? 35.47 : 35.20, -.46, -.76), smallNumerals, side);
      paint.decal(mark(port ? 35.55 : 33.75, port ? 36.11 : 34.31, -.61, -.77), uacWordmark, side);
      paint.label("ТУПОЛЕВ", mark(port ? 36.13 : 33.14, port ? 36.72 : 33.73, -.71, -.81), INK, undefined, side);
    }
  },
  tail: finArtwork,
};
