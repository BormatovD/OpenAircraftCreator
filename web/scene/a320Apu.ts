import type { FleetApuPackage,FleetApuVariant } from "./fleetApu.ts";
import type { FuselageShape } from "./shapes.ts";
import { apuKit,v } from "./a320ApuKit.ts";
import { apuBay,apuExhaust } from "./a320ApuBay.ts";
import { apuDoors } from "./a320ApuDoors.ts";
import { apuUnit } from "./a320ApuUnit.ts";

export function a320Apu(f:FuselageShape,variant:FleetApuVariant):FleetApuPackage {
  const kit=apuKit(f);
  apuUnit(kit);
  apuBay(f,kit);
  apuExhaust(kit);
  const {openings,intake}=apuDoors(kit);
  return {variant,openings,intake,internal:kit.internal,external:kit.external,
    camera:{target:kit.world(v(.746,-.171,-.108)),direction:v(-.56,-.92,-1).normalize(),distanceM:4.7},
    bounds:{startX:kit.x0-.76,endX:f.lengthM+.01}};
}
