import type { EngineArchitecture } from "../../src/definition.ts";
import type { Profile } from "./fleetEngine.ts";
import { nacelleFanFace, type NacelleStyle } from "./shapes.ts";

export interface EngineFlowLayoutInput {
  style: NacelleStyle;
  exhaust?: EngineArchitecture["exhaust"];
  fanRadiusM: number;
  coreRadiusM: number;
  lengthM: number;
  spinnerX: number;
  nacelleLengthM: number;
  lengthK: number;
  radiusK: number;
}

interface FlowStation {
  x: number;
  radius: number;
}

export type EngineFlowPath = {
  kind: "intake" | "bypass" | "core" | "mixed";
  stations: readonly FlowStation[];
  hotFromX?: number;
  hotToX?: number;
};

// Each pair gives an inlet-based station and a point inside the passage.
// The final pairs follow the fan and primary nozzle lips in shapes.ts,
// fleetCfm.ts and fleetLeap.ts. Intermediate radii trace the open annuli.
const separateFlow: Record<Exclude<NacelleStyle, "rb211" | "ps90a">, { bypass: Profile; core: Profile }> = {
  cfm3b2: { bypass: [[2.00, .79], [3.10, .78]], core: [[3.45, .41], [4.00, .32]] },
  cfm5b: { bypass: [[2.23, .79], [3.25, .76]], core: [[3.75, .39], [4.44, .24]] },
  "cfm56-7b": { bypass: [[2.12, .81], [3.58, .80]], core: [[4.03, .37], [4.22, .35]] },
  leap1a: { bypass: [[2.32, .94], [3.58, .84]], core: [[4.48, .34], [5.10, .23]] },
  leap1b: { bypass: [[2.06, .83], [3.14, .77]], core: [[3.90, .32], [4.42, .20]] },
  pw2037: { bypass: [[2.78, 1.07], [3.78, 1.005]], core: [[4.92, .53], [5.48, .44], [6.05, .32]] },
  longDuct: { bypass: [[2.23, .78], [3.43, .73]], core: [[4.55, .50], [4.96, .44]] },
  separateFlow: { bypass: [[2.12, .90], [3.62, .78]], core: [[4.10, .45], [4.40, .42]] },
};

export function engineExhaustMode(style: NacelleStyle, exhaust?: EngineArchitecture["exhaust"]): NonNullable<EngineArchitecture["exhaust"]> {
  if (style === "rb211" || style === "ps90a") return "annularMixer";
  if (style === "longDuct" || style === "separateFlow") {
    return exhaust ?? (style === "longDuct" ? "annularMixer" : "separateNozzles");
  }
  return "separateNozzles";
}

function routeTo(start: readonly FlowStation[], end: FlowStation, via: readonly FlowStation[] = []): FlowStation[] {
  const stations = start.filter(({ x }) => x < end.x);
  for (const point of via) {
    if (point.x > (stations.at(-1)?.x ?? -Infinity) && point.x < end.x) stations.push(point);
  }
  return [...stations, end];
}

export function engineFlowPaths(input: EngineFlowLayoutInput): EngineFlowPath[] {
  const { style, exhaust, fanRadiusM: R, coreRadiusM: rc, lengthM: L, spinnerX, nacelleLengthM, lengthK, radiusK } = input;
  const inletStation = (x: number, radius: number): FlowStation => ({ x: x * lengthK - spinnerX, radius: radius * radiusK });
  const engineStation = (x: number, radius: number): FlowStation => ({ x: x * L, radius: radius * rc });
  const hotFromX = .53 * L;
  const hotToX = .60 * L;
  const fanX = Math.max(.12 * L, nacelleFanFace(style, lengthK) - spinnerX);
  const splitter = { x: Math.max(.18 * L, fanX + .05 * L), radius: 1.05 * rc };
  const intake: EngineFlowPath = {
    kind: "intake",
    stations: [
      { x: -spinnerX - .18 * L, radius: .61 * R },
      { x: -spinnerX, radius: .61 * R },
      { x: fanX, radius: Math.max(.58 * R, splitter.radius) },
      splitter,
    ],
  };
  const bypass: FlowStation[] = [
    splitter,
    { x: splitter.x + .12 * L, radius: Math.max(.80 * R, 1.36 * rc) },
  ];
  const combustorRadius = style === "ps90a" ? .51 : .60;
  const core: FlowStation[] = routeTo([splitter], engineStation(.86, .77), [
    engineStation(.23, .81),
    engineStation(.35, .72),
    engineStation(.50, .58),
    engineStation(.55, combustorRadius),
    engineStation(.60, .54),
    engineStation(.70, .62),
  ]);
  const outside = (lip: FlowStation): FlowStation => ({ x: lip.x + .20 * L, radius: lip.radius });
  const throughOutlet = (start: FlowStation[], profile: Profile): FlowStation[] => {
    const points = profile.map(([x, radius]) => inletStation(x, radius));
    const lip = points[points.length - 1];
    return [...routeTo(start, lip, points), outside(lip)];
  };
  if (style !== "rb211" && style !== "ps90a" && engineExhaustMode(style, exhaust) === "separateNozzles") {
    const outlets = separateFlow[style];
    return [
      intake,
      { kind: "bypass", stations: throughOutlet(bypass, outlets.bypass) },
      { kind: "core", stations: throughOutlet(core, outlets.core), hotFromX, hotToX },
    ];
  }

  // The RB211 splitter ends at inlet station 4.44 m (shapes.ts). The
  // PS-90A liner ends at .99L and the internal nozzle ends at 1.10L
  // (fleetPs90.ts), upstream of the installed nacelle's outlet.
  let mixer: FlowStation, lip: FlowStation;
  let bypassVia: FlowStation[], coreVia: FlowStation[], commonVia: FlowStation[];
  if (style === "rb211") {
    mixer = inletStation(4.52, .50);
    lip = inletStation(5.50, .37);
    bypassVia = [inletStation(3.05, .81), inletStation(4.04, .75), inletStation(4.44, .65)];
    coreVia = [inletStation(3.75, .40), inletStation(4.36, .36), inletStation(4.44, .40)];
    commonVia = [inletStation(4.83, .43)];
  } else if (style === "ps90a") {
    mixer = { x: 1.01 * L, radius: .46 * radiusK };
    lip = { x: Math.max(nacelleLengthM - spinnerX, 1.10 * L), radius: .33 * radiusK };
    bypassVia = [inletStation(2.55, .78), inletStation(4.10, .64), { x: .99 * L, radius: .55 * radiusK }];
    coreVia = [{ x: .94 * L, radius: .41 * radiusK }, { x: .99 * L, radius: .40 * radiusK }];
    commonVia = [{ x: 1.10 * L, radius: .33 * radiusK }];
  } else {
    const longDuct = style === "longDuct";
    mixer = inletStation(longDuct ? 4.72 : 4.20, .43);
    lip = inletStation(longDuct ? 4.96 : 4.40, .43);
    bypassVia = [inletStation(3.43, .74)];
    coreVia = [inletStation(4.05, .36)];
    commonVia = [];
  }
  return [
    intake,
    { kind: "bypass", stations: routeTo(bypass, mixer, bypassVia) },
    { kind: "core", stations: routeTo(core, mixer, coreVia), hotFromX, hotToX },
    { kind: "mixed", stations: [...routeTo([mixer], lip, commonVia), outside(lip)] },
  ];
}
