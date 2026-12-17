import { ps90Reverser } from "./ps90Reverser.ts";
import { ps90Exhaust } from "./ps90Exhaust.ts";
import { ps90Combustor } from "./ps90Combustor.ts";
import type { NacelleSegment } from "./shapes.ts";
import { nacellePart, nacelleShell, type FleetEnginePackage, type Profile } from "./fleetEngine.ts";

// Tu-204-200 side-view proxy stations, metres aft of inlet. Do not interpret as
// measured Tu-214 production nacelle dimensions; see docs/engines/PS-90A.md.
const inlet: Profile = [[1.15,.96],[.55,.91],[.18,.85],[.05,.84],[0,.87],[0,.90],[.05,.96],[.20,1.04],[.50,1.12],[.90,1.16],[1.30,1.18]];
const fanCowl: Profile = [[1.30,1.18],[1.55,1.18],[2,1.15],[2.55,1.08]];
const aftCowl: Profile = [[4.10,.84],[4.62,.75],[5.20,.60]];
const commonNozzle: Profile = [[5.20,.60],[5.68,.59],[6.15,.57],[6.15,.54],[5.83,.54],[5.482,.54],[5.482,.56],[5.20,.58],[5.20,.60]];

function shellPart(id: NacelleSegment["id"], profile: Profile, kx: number, kr: number, name: string, tone?: string) {
  return nacellePart(id, nacelleShell(profile, kx, kr), name, tone);
}

export const ps90a: FleetEnginePackage = {
  referenceLength: 6.15,
  radius: 1.18,
  fanFaceX: 1.15,
  combustorLabel: "Трубчато-кольцевая камера · 12 жаровых труб и форсунок; 2 свечи",
  injectorCount: 12,
  reverserLabel: "Решетчатый реверс наружного контура · подвижный обтекатель и створки; кинематика эскизная",
  nacelle(lengthK, radiusK) {
    const out: NacelleSegment[] = [
      shellPart("inlet",inlet,lengthK,radiusK,"ps90a-inlet"),
      shellPart("fanCowl",fanCowl,lengthK,radiusK,"ps90a-fan-cowl"),
      // The RTO specifies 18 linked flap units, each with a large and a small
      // leaf. The .42 m travel, the thin seam between leaf meshes, and the six
      // drawn cascade zones remain schematic; the two leaves share one pose.
      ...ps90Reverser(lengthK,radiusK),
      shellPart("reverser",aftCowl,lengthK,radiusK,"ps90a-fixed-aft-reverser-fairing"),
      shellPart("nozzle",commonNozzle,lengthK,radiusK,"ps90a-common-nozzle","detailSteel"),
    ];
    for (const {geometry} of out) {
      if (geometry.userData.reverserMotion) geometry.userData.ps90Reverser = true;
      if (geometry.name === "ps90a-common-nozzle") geometry.userData.ps90Exhaust = "fairing";
    }
    return out;
  },
  combustor: ps90Combustor,
  exhaust: ps90Exhaust,
};
