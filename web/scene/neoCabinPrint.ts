import * as THREE from "three";

// One sheet for the whole interior. Unit coordinates mark a rectangle on a
// fitted 3D surface, not a screen overlay. Text stays legible at seat distance.
const W = 1024, H = 2048;
type Point = [number, number, number];
type Region = [number, number, number, number];
const tray: Region = [0, 0, W, 192];
const cloth: Region = [0, 192, W, 384];
const exit: Region = [0, 576, W, 160];
const plate = (n: number): Region => [(n % 4) * 256, 736 + Math.floor(n / 4) * 58, 256, 58];

export function cabinPrintTexture(aircraftId = "a320neo") {
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d")!;
  const navy = "#142e51", frost = "#d9e7f2";
  g.textBaseline = "middle";
  const label = (text: string, x: number, y: number, size: number, color = navy) => {
    g.font = "bold " + size + "px Arial, sans-serif";
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x,y,w,h);
  };
  const line = (x: number, y: number, u: number, v: number, weight: number, ink = navy) => {
    g.beginPath(); g.strokeStyle = ink; g.lineWidth = weight;
    g.moveTo(x,y); g.lineTo(u,v); g.stroke();
  };
  // Small printed seat-back placard with pictograms and a type identifier.
  const name = aircraftId.match(/^(a\d{3}|b\d{3}(?:-\d+)?|tu214)(neo)?/i);
  if (aircraftId === "a320neo") {
    label("A320", 36, 98, 102);
    label("neo", 282, 98, 92, "#1175ab");
  } else {
    label(name ? (name[1].replace(/^tu/i, "Tu-").replace(/^b/i, "") + (name[2] ?? "")).toUpperCase() : "SAFETY", 36, 98, 68);
  }
  line(496,42,496,150,4);
  for (const x of [605,749,899]) {
    g.beginPath(); g.arc(x,96,55,0,Math.PI*2); g.lineWidth=7;
    g.strokeStyle = x === 605 ? "#c72f3c" : navy; g.stroke();
  }
  rect(572,99,53,10,navy); rect(630,99,6,10,navy);
  line(634,91,626,74,5); line(566,57,645,135,8,"#c72f3c");
  rect(708,87,82,18,navy); rect(732,79,34,32,navy); rect(738,85,19,19,frost);
  rect(879,62,40,67,navy); rect(885,69,28,44,frost); rect(895,118,8,6,frost);
  // A removable textile cover, with two narrow stripes at its lower seam.
  rect(0,192,W,384,"#c6daea"); rect(0,506,W,44,"#20629d"); rect(0,550,W,26,"#122e55");
  g.textAlign = "center";
  if (aircraftId === "a320neo") label("AIRBUS",512,360,88,"#24446b");
  rect(0,576,W,160,"#f8fffb");
  label("←   EXIT   →",512,663,126,"#146348");
  for (let i=0;i<88;i++) {
    const [x,y] = plate(i);
    rect(x,y,256,58,"#1b2b41");
    label(String(Math.floor(i/2)+1),x+49,y+30,46,"#ffffff");
    if (aircraftId === "a320neo") label(i%2 === 0 ? "A B C" : "D E F", x+168,y+31,34,frost);
  }
  const map = new THREE.CanvasTexture(cv);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export class CabinPrint {
  private positions: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  private strip(region: Region, edges: [Point, Point][], cut = [0,1]) {
    const [x,y,w,h] = region;
    const inset = 2;
    const start = this.positions.length/3;
    edges.forEach(([a,b],i) => {
      const t = THREE.MathUtils.lerp(cut[0],cut[1], i/(edges.length-1));
      const v = (y+inset+t*(h-2*inset))/H;
      this.uv.push((x+inset)/W,v,(x+w-inset)/W,v);
      this.positions.push(...a,...b);
      const n = start+i*2;
      if (i) this.index.push(n-2,n,n-1,n-1,n,n+1);
    });
  }
  seat(x: number, y: number, z: number, width: number, d: number) {
    // At positive X the placard is seen from the following row, left is +Z.
    const edge = (h: number): [Point,Point] => {
      const dx = .558 + .0225 + (h - .824 - d*.5) * Math.tan(.124);
      return [[x+dx,y+h,z+width*.256],[x+dx,y+h,z-width*.256]];
    };
    this.strip(tray,[edge(1.019+d),edge(.973+d)]);
    const profile = [[.513,1.135],[.471,1.114],[.451,1.076],[.442,1.024],[.434,.976]];
    this.strip(cloth,profile.map(([dx,h]) => [
      [x+dx,y+h+d,z-width*.271],[x+dx,y+h+d,z+width*.271],
    ]));
  }
  row(x: number, side: number, number: number, topY: number, bottomY: number, topZ: number, bottomZ: number) {
    const pair = (h: number, z: number): [Point,Point] =>
      [[x + side*.078,h,side*z],[x - side*.078,h,side*z]];
    this.strip(plate(number*2 + (side < 0 ? 1 : 0)),[pair(topY, topZ), pair(bottomY, bottomZ)]);
  }
  sign(x: number, y: number, direction: number) {
    const edge = (h: number): [Point, Point] => [[x,y+h,direction*.211],[x,y+h,-direction*.211]];
    this.strip(exit,[edge(2.06),edge(1.994)]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}
