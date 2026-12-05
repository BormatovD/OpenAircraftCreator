import * as THREE from "three";
import type { CabinServicePiece } from "./cabinServiceGeometry.ts";

type GalleyTone = CabinServicePiece["tone"];

/** A modular galley section, with the working face at z = 0 and the cutaway open above the inserts. */
export function cabinGalley(width: number, depth: number, height: number): CabinServicePiece[] {
  if (![width, depth, height].every(dimension => Number.isFinite(dimension) && dimension > 0)) return [];

  const pieces: CabinServicePiece[] = [];
  const designWidth = Math.max(.72, width);
  const designDepth = Math.max(1.15, depth);
  const designHeight = 1.84;
  const scaleX = width / designWidth;
  const scaleY = height / designHeight;
  const scaleZ = depth / designDepth;
  const add = (geometry: THREE.BufferGeometry, tone: GalleyTone, feature: string) => {
    geometry.scale(scaleX, scaleY, scaleZ);
    pieces.push({ geometry, tone, feature });
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number,
    tone: GalleyTone, feature: string) => {
    add(new THREE.BoxGeometry(w, h, d).translate(x + w / 2, y + h / 2, z + d / 2), tone, feature);
  };
  const cylinder = (x: number, y: number, z: number, radius: number, length: number,
    tone: GalleyTone, feature: string, horizontal = false) => {
    const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
    if (horizontal) geometry.rotateZ(Math.PI / 2);
    add(geometry.translate(x, y, z), tone, feature);
  };

  const worktop = 1.105;
  const side = .024;
  const insertBack = Math.min(.95, designDepth - .09);
  const frame = "Galley cabinet";
  for (const x of [0, designWidth - side]) {
    box(x, 0, .055, side, worktop, designDepth - .055, "detailPanel", frame);
    box(x, worktop, .46, side, designHeight - worktop, insertBack - .46, "detailPanel", frame);
  }
  box(side, 0, designDepth - .025, designWidth - side * 2, worktop, .025, "detailDark", frame);
  box(side, worktop, insertBack - .025, designWidth - side * 2, designHeight - worktop,
    .025, "detailPanel", frame);
  box(0, worktop - .036, .017, designWidth, .036, insertBack - .017, "detailSteel", "Galley worktop");
  box(side, worktop, .47, designWidth - side * 2, .058, insertBack - .47, "detailPanel", "Galley splashback");
  box(0, worktop - .059, 0, designWidth, .028, .038, "detailDark", "Galley worktop edge");

  // A full-size ATLAS-style service trolley occupies about 0.30 × 0.81 × 1.03 m.
  const trolleyWidth = .30;
  const bayWidth = .337;
  const trolleyCount = designWidth >= 1.10 ? 3 : 2;
  for (let index = 0; index < trolleyCount; index++) {
    const bayX = side + index * bayWidth;
    const x = bayX + (bayWidth - trolleyWidth) / 2;
    const feature = `Galley trolley ${index + 1}`;
    const trolleyFace = index % 2 === 0 ? "detailSeatFabric" : "detailAir";
    box(x, .103, .047, trolleyWidth, .895, .81, "detailSteel", feature);
    box(x + .014, .135, .033, trolleyWidth - .028, .844, .017, trolleyFace, feature);
    box(x + .016, .998, .065, trolleyWidth - .032, .027, .757, "detailPanel", feature);
    box(x + .033, .884, .022, .148, .048, .014, "detailDark", feature);
    box(x + .046, .900, .010, .122, .013, .018, "detailSteel", feature);
    box(x + .216, .836, .014, .046, .112, .020, "detailSteel", feature);
    box(x + .227, .854, .005, .020, .071, .016, "detailDark", feature);
    box(x + .037, .793, .026, .071, .035, .012, "detailPanel", feature);
    box(x + .044, .111, .026, .089, .021, .016, "detailElectrical", feature);
    for (const casterX of [x + .064, x + trolleyWidth - .064]) {
      for (const casterZ of [.113, .791]) {
        box(casterX - .013, .060, casterZ - .016, .026, .051, .032, "detailSteel", feature);
        cylinder(casterX, .041, casterZ, .041, .032, "detailDark", feature, true);
        cylinder(casterX, .041, casterZ, .018, .035, "detailSteel", feature, true);
      }
    }

    const bay = `Galley cart bay ${index + 1}`;
    box(bayX, 0, .076, .012, worktop - .036, .85, "detailDark", bay);
    box(bayX + .069, 1.007, .001, .057, .044, .044, "detailSteel", bay);
    box(bayX + .079, 1.016, .001, .036, .027, .011, "detailElectrical", bay);
  }

  const cabinetX = side + trolleyCount * bayWidth;
  const cabinetWidth = designWidth - side - cabinetX;
  if (cabinetWidth > .12) {
    const feature = "Galley lower stowage";
    box(cabinetX, 0, .075, cabinetWidth, worktop - .036, .808, "detailPanel", feature);
    for (const y of [.107, .52]) {
      box(cabinetX + .014, y, .057, cabinetWidth - .028, .383, .023, "detailSteel", feature);
      box(cabinetX + cabinetWidth * .38, y + .303, .038, cabinetWidth * .28, .032, .024,
        "detailDark", feature);
    }
  }

  const oven = "Galley oven";
  const ovenX = .045;
  const ovenWidth = Math.min(.405, designWidth * .48);
  box(ovenX, 1.405, .365, ovenWidth, .387, insertBack - .365, "detailSteel", oven);
  box(ovenX + .020, 1.435, .340, ovenWidth - .040, .265, .030, "detailDark", oven);
  box(ovenX + .054, 1.484, .333, ovenWidth - .108, .134, .011, "detailSeatFabric", oven);
  box(ovenX + .047, 1.649, .317, ovenWidth - .094, .023, .030, "detailSteel", oven);
  box(ovenX + .022, 1.726, .346, ovenWidth - .044, .044, .023, "detailDark", oven);
  box(ovenX + .039, 1.739, .338, .092, .019, .011, "detailAir", oven);
  for (const offset of [.055, .087]) {
    box(ovenX + ovenWidth - offset, 1.737, .336, .018, .020, .012, "detailElectrical", oven);
  }

  const coffee = "Galley coffee maker";
  const coffeeWidth = Math.min(.306, designWidth - ovenX - ovenWidth - .076);
  const coffeeX = ovenX + ovenWidth + .025;
  box(coffeeX, worktop, .415, coffeeWidth, .421, insertBack - .415, "detailSteel", coffee);
  box(coffeeX + .018, 1.157, .403, coffeeWidth - .036, .206, .017, "detailDark", coffee);
  box(coffeeX + .018, 1.363, .380, coffeeWidth - .036, .129, .043, "detailSeatFabric", coffee);
  box(coffeeX + .039, 1.446, .368, .072, .023, .016, "detailAir", coffee);
  box(coffeeX + coffeeWidth - .059, 1.431, .368, .026, .039, .015, "detailElectrical", coffee);
  box(coffeeX + .025, 1.131, .363, coffeeWidth - .050, .026, .077, "detailDark", coffee);
  const carafeX = coffeeX + coffeeWidth / 2 - .022;
  cylinder(carafeX, 1.231, .361, .062, .148, "detailSteel", coffee);
  cylinder(carafeX, 1.312, .361, .053, .021, "detailDark", coffee);
  box(carafeX + .053, 1.208, .344, .045, .081, .029, "detailDark", coffee);
  box(carafeX - .017, 1.334, .347, .034, .032, .030, "detailDark", coffee);

  const stowage = "Galley upper stowage";
  const cupboard = (x: number, y: number, w: number, h: number) => {
    box(x, y, .438, w, h, insertBack - .438, "detailPanel", stowage);
    box(x + .013, y + .013, .429, w - .026, h - .026, .014, "detailSteel", stowage);
    box(x + w * .27, y + .028, .415, w * .40, .029, .019, "detailDark", stowage);
  };
  cupboard(coffeeX, 1.550, coffeeWidth, .242);

  const shelfX = coffeeX + coffeeWidth + .025;
  const shelfWidth = designWidth - side - shelfX;
  if (shelfWidth > .22) {
    cupboard(shelfX, 1.550, shelfWidth, .242);
    box(shelfX, 1.380, .40, shelfWidth, .023, insertBack - .40, "detailSteel", "Galley shelf");
    box(shelfX + .020, 1.403, .55, shelfWidth - .040, .124, .24, "detailPanel", "Galley supply container");
    box(shelfX + .050, 1.439, .541, shelfWidth - .100, .024, .012, "detailDark", "Galley supply container");
  }

  return pieces;
}
