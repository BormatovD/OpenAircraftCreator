import * as THREE from "three";

// Draw at native resolution just once. The same mark is readable on both
// engines. Local UVs on the cowl and translating sleeve split it at the joint.
let mark: THREE.CanvasTexture | undefined;
const prints = new Map<number, THREE.CanvasTexture>();
function canvas(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c.getContext("2d")!;
}
function ink(ctx: CanvasRenderingContext2D) {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export function leapMark() {
  if (mark) return mark;
  const c = canvas(1024,320);
  c.fillStyle = "#d81b2b";
  c.beginPath();
  c.roundRect(2,2,1020,316,19);
  c.fill();
  c.strokeStyle = c.fillStyle = "#fffafa";
  c.lineWidth = 3.4;
  c.strokeRect(84,58,204,204);
  c.lineWidth = 6;
  c.beginPath();
  c.arc(186,160,119,0,Math.PI*2);
  c.stroke();
  c.save();
  c.transform(1,0,-.17,1,29,0);
  c.font = "bold 110px Arial, sans-serif";
  c.textAlign = "center";
  c.fillText("cfm",184,195,210);
  c.restore();
  c.lineWidth = 21;
  c.lineJoin = "round";
  c.stroke(new Path2D("M363 88 V194 Q363 224 393 224 H485 M648 99 H555 Q518 99 518 134 V191 Q518 224 555 224 H648 M519 159 H640 M679 229 L749 98 L818 229 M856 234 V99 H930 C985 99 985 175 930 175 H856"));
  mark = ink(c);
  return mark;
}

// Visible service covers and warning pictograms on F-WNEW. X is measured
// aft from the lip, Y is the developed arc about the horizontal centreline.
export function leapPrint(side: number) {
  const previous = prints.get(side);
  if (previous) return previous;
  const c = canvas(2048,1536);
  c.setTransform(2048 / 3.6,0,0,-1536 / 2.7,0,768);
  c.lineWidth = .003;
  c.strokeStyle = "#4b505cba";
  const box = (x: number,y: number,w: number,h: number,r: number,fill = "#d2d7d825") => {
    c.beginPath();
    c.roundRect(x,y,w,h,r);
    c.fillStyle = fill;
    c.fill();
    c.stroke();
  };
  const dot = (x: number,y: number,r: number,color: string) => {
    c.beginPath();
    c.arc(x,y,r,0,Math.PI*2);
    c.fillStyle = color;
    c.fill();
  };
  if (side < 0) {
    box(.32,.43,.20,.082,.036,"#fafaf5");
    for (let i=0;i<3;i++) {
      c.save();
      c.translate(.363+.049*i,.47);
      c.rotate(.45);
      box(-.009,-.024,.018,.048,.008,"#313536");
      c.restore();
    }
    box(1.59,-.267,.32,.256,.039);
    for (const x of [1.65,1.81]) box(x,-.25,.04,.019,.005,"#a4a8a8");
  } else {
    dot(1.84,-.228,.046,"#606564");
    dot(1.84,-.228,.041,"#ecedec");
    dot(1.84,-.228,.029,"#b6b9b9");
    dot(1.98,-.21,.012,"#545450");
    box(1.304,-.83,.038,.29,.012,"#b4b8b8");
    box(1.312,-.781,.019,.124,.006,"#323741");
  }
  for (const y of [-.50,-.28,.05,.79]) dot(1.146,y,.006,"#73757a");
  for (const x of [1.22,1.66,2.1]) box(x,-1.23,.098,.032,.009,"#ccccce");
  c.strokeStyle = "#c52c29";
  c.lineWidth = .006;
  c.beginPath();
  c.moveTo(.838,-1.35);
  c.lineTo(.838,-.61);
  c.stroke();
  c.beginPath();
  c.arc(.951,-.697,.057,0,Math.PI*2);
  c.moveTo(.912,-.657);
  c.lineTo(.990,-.737);
  c.stroke();
  dot(.949,-.673,.009,"#332f31");
  c.strokeStyle = "#332f31";
  c.stroke(new Path2D("M.928 -.73 l.022 .025 .019 -.025 M.95 -.704 v.022 l.021 -.016 M.95 -.682 l-.022 -.013"));
  c.fillStyle = "#c52c29";
  c.fill(new Path2D("M1.46 -.764 h.066 v.013 h-.066 v.012 l-.035 -.019 .035 -.02 Z"));
  const print = ink(c);
  prints.set(side,print);
  return print;
}
