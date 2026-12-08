import * as THREE from "three";
import type { EngineFlowPath } from "./engineFlowLayout.ts";

const streamAppearance = {
  intake: { color: new THREE.Color("#77dbe9"), speed: 1.18, density: 155, size: .115 },
  bypass: { color: new THREE.Color("#64d6f1"), speed: 1.70, density: 105, size: .104 },
  core: { color: new THREE.Color("#7dbfff"), speed: 1.42, density: 105, size: .075 },
  mixed: { color: new THREE.Color("#efd09d"), speed: 1.98, density: 130, size: .110 },
} satisfies Record<EngineFlowPath["kind"], { color: THREE.Color; speed: number; density: number; size: number }>;

// Run from the crown to the bottom along the selected engine's exposed side.
const visibleArc = Math.PI;
const axialStretch = 2.1;
const maxSizeFactor = 1.12;

function radialSections(path: EngineFlowPath, fanRadiusM: number, splitRadius: number, hasMixer: boolean) {
  const end = path.stations.length - 1;
  return path.stations.map(({ x, radius }, i) => {
    // The route stations give a representative streamline. Expand it into
    // illustrative annular sections, following the fan, splitter and nozzles.
    let inner: number, outer: number;
    switch (path.kind) {
      case "intake":
        inner = fanRadiusM * [0.14, 0.15, 0.30, 0.32][Math.min(i, 3)];
        outer = fanRadiusM * (i < 2 ? .91 : .94);
        break;
      case "bypass":
        if (i === 0) {
          inner = splitRadius;
          outer = fanRadiusM * .94;
        } else if (hasMixer && i === end) {
          inner = radius;
          outer = radius * 1.4;
        } else {
          const leavingNozzle = !hasMixer && i >= end - 1;
          inner = radius - fanRadiusM * (leavingNozzle ? .10 : .16);
          outer = radius + fanRadiusM * (leavingNozzle ? .11 : .12);
        }
        break;
      case "core":
        if (i === 0) {
          inner = fanRadiusM * .32;
          outer = splitRadius;
        } else if (hasMixer && i === end) {
          inner = radius * .54;
          outer = radius;
        } else if (!hasMixer && i >= end - 1) {
          const halfWidth = Math.min(fanRadiusM * (i === end ? .092 : .055), radius * .40);
          inner = radius - halfWidth;
          outer = radius + halfWidth;
        } else {
          inner = radius * .63;
          outer = radius * 1.22;
        }
        break;
      case "mixed":
        inner = radius * (i === 0 ? .54 : i === end ? .16 : .38);
        outer = radius * (i === end ? 1.62 : 1.4);
        break;
    }
    return new THREE.Vector3(x, Math.max(0, inner), outer);
  });
}

const vertexShader = `
  attribute vec4 particle;
  attribute float particleSize;

  uniform float fanRadiusM;
  uniform float flowPhase[STREAMS];
  uniform vec3 section[STREAMS * SECTIONS];
  uniform vec2 flowRange[STREAMS];
  uniform vec2 heatRange[STREAMS];
  uniform vec3 flowTint[STREAMS];
  uniform vec3 amberTint;
  uniform vec3 exhaustTint;

  varying vec2 vShape;
  varying vec3 vTint;
  varying float vOpacity;
  varying vec2 vRadialBounds;
  varying vec2 vLocalCrossSection;

  vec2 sectionAt(int stream, float x) {
    int start = stream * SECTIONS;
    vec3 a = section[start];
    for (int i = 1; i < SECTIONS; i++) {
      vec3 b = section[start + i];
      if (x <= b.x) {
        float t = clamp((x - a.x) / max(b.x - a.x, 0.00001), 0.0, 1.0);
        return mix(a.yz, b.yz, t);
      }
      a = b;
    }
    return a.yz;
  }

  void main() {
    int stream = int(particle.x);
    vec2 range = flowRange[stream];
    float distance = fract(particle.y + flowPhase[stream]) * range.y;
    float x = range.x + distance;
    vec2 bounds = sectionAt(stream, x);
    float eddy = sin(x / fanRadiusM * 4.2 + particle.z * 19.0 + particle.w * 11.0);
    float across = mix(0.04, 0.96, particle.z) + 0.025 * eddy;
    float radius = sqrt(mix(bounds.x * bounds.x, bounds.y * bounds.y, across));
    float azimuth = particle.w * VISIBLE_ARC;
    float angle = azimuth + 0.047 * sin(azimuth) * eddy;
    vec3 center = vec3(x, radius * cos(angle), radius * sin(angle));

    vec4 view = modelViewMatrix * vec4(center, 1.0);
    vec2 projectedAxis = (mat3(modelViewMatrix) * vec3(1.0, 0.0, 0.0)).xy;
    float sideView = length(projectedAxis);
    vec2 along = sideView > 0.001 ? projectedAxis / sideView : vec2(1.0, 0.0);
    vec2 acrossView = vec2(-along.y, along.x);
    float elongation = mix(1.0, AXIAL_STRETCH, sideView);
    vec2 spread = particleSize * (along * position.x * elongation + acrossView * position.y);
    view.xy += spread;
    gl_Position = projectionMatrix * view;

    // Clip the enlarged kernels to the passage and the engine's exposed half.
    // The dot products undo the view rotation, including the mirrored engine.
    float localX = center.x + dot(modelViewMatrix[0].xy, spread);
    vRadialBounds = sectionAt(stream, localX);
    vLocalCrossSection = center.yz + vec2(dot(modelViewMatrix[1].xy, spread), dot(modelViewMatrix[2].xy, spread));

    vec2 heat = heatRange[stream];
    float amberAt = mix(heat.x, heat.y, 0.38);
    float hot = smoothstep(amberAt, heat.y, x);
    vTint = mix(flowTint[stream], amberTint, smoothstep(heat.x, amberAt, x));
    vTint = mix(vTint, exhaustTint, hot);

    float endFade = smoothstep(0.0, min(fanRadiusM * 0.24, range.y * 0.3), min(distance, range.y - distance));
    vOpacity = endFade * (0.91 + 0.09 * eddy) * mix(1.0, 1.32, hot);
    vShape = position.xy;
  }
`;

const fragmentShader = `
  uniform float fanRadiusM;
  uniform float visibility;
  varying vec2 vShape;
  varying vec3 vTint;
  varying float vOpacity;
  varying vec2 vRadialBounds;
  varying vec2 vLocalCrossSection;

  void main() {
    float mist = 1.0 - smoothstep(0.08, 1.0, dot(vShape, vShape));
    float radius = length(vLocalCrossSection);
    float feather = min(fanRadiusM * 0.085, (vRadialBounds.y - vRadialBounds.x) * 0.34);
    float wallFade = smoothstep(vRadialBounds.x, vRadialBounds.x + feather, radius)
      * (1.0 - smoothstep(vRadialBounds.y - feather, vRadialBounds.y, radius));
    float angularFade = smoothstep(0.0, fanRadiusM * 0.1, vLocalCrossSection.y);
    float alpha = 0.14 * mist * wallFade * angularFade * vOpacity * visibility;
    gl_FragColor = vec4(vTint, alpha);
    #include <colorspace_fragment>
  }
`;

export function createEngineFlow(paths: readonly EngineFlowPath[], fanRadiusM: number,
  duct: { origin: THREE.Vector3; geometry: readonly THREE.BufferGeometry[] }): {
  group: THREE.Group;
  advance: (deltaSeconds: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "Engine airflow";
  if (!Number.isFinite(fanRadiusM) || fanRadiusM <= 0) return { group, advance: () => {}, dispose: () => {} };

  const validPaths = paths.filter(({ stations }) => stations.length > 1 && stations.every(({ x, radius }, i) =>
    Number.isFinite(x) && Number.isFinite(radius) && radius > 0 && (i === 0 || stations[i - 1].x < x)));
  if (!validPaths.length) return { group, advance: () => {}, dispose: () => {} };

  const hasMixer = validPaths.some(path => path.kind === "mixed");
  const splitter = validPaths.find(path => path.kind === "core")?.stations[0].radius ?? fanRadiusM * .52;
  const splitRadius = THREE.MathUtils.clamp(splitter, fanRadiusM * .44, fanRadiusM * .69);
  const maxSections = Math.max(...validPaths.map(path => path.stations.length));
  const section: THREE.Vector3[] = [];
  const flowRange: THREE.Vector2[] = [];
  const heatRange: THREE.Vector2[] = [];
  const flowTint: THREE.Color[] = [];
  const phaseRates: number[] = [];
  const particles: number[] = [];
  const sizes: number[] = [];
  const flowPhase = new Float32Array(validPaths.length);
  const limits = new THREE.Box3();
  let seed = 0xce537d15;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  validPaths.forEach((path, stream) => {
    const appearance = streamAppearance[path.kind];
    const sections = radialSections(path, fanRadiusM, splitRadius, hasMixer);
    const first = sections[0];
    const last = sections[sections.length - 1];
    const length = last.x - first.x;
    const count = THREE.MathUtils.clamp(Math.round(length / fanRadiusM * appearance.density), 54, 278);
    flowRange.push(new THREE.Vector2(first.x, length));
    const hotFromX = path.hotFromX ?? last.x + fanRadiusM;
    const hotToX = path.hotToX ?? hotFromX + fanRadiusM;
    heatRange.push(new THREE.Vector2(hotFromX, hotToX));
    flowTint.push(appearance.color);
    phaseRates.push(appearance.speed * fanRadiusM / length);
    section.push(...sections, ...Array<THREE.Vector3>(maxSections - sections.length).fill(last));

    const maxRadius = Math.max(...sections.map(point => point.z));
    const margin = appearance.size * fanRadiusM * Math.hypot(axialStretch, 1) * maxSizeFactor;
    limits.expandByPoint(new THREE.Vector3(first.x - margin, -maxRadius, 0));
    limits.expandByPoint(new THREE.Vector3(last.x + margin, maxRadius, maxRadius));

    const radiusSeed = random();
    const angleSeed = random();
    for (let i = 0; i < count; i++) {
      // Spread nearby samples over the cross section so the blurred footprints
      // blend into an even density without clustering in bright packets.
      const radius = (radiusSeed + i * .754877666 + .03 * random()) % 1;
      const angle = (angleSeed + i * .569840291 + .03 * random()) % 1;
      particles.push(stream, (i + random()) / count, radius, angle);
      sizes.push(appearance.size * fanRadiusM * THREE.MathUtils.lerp(.88, maxSizeFactor, random()));
    }
  });

  // One quad per tracer, with shared positions and one set of seeded instances.
  // Its bounding box follows the shader's motion for the camera fit and culling.
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setAttribute("particle", new THREE.InstancedBufferAttribute(new Float32Array(particles), 4));
  geometry.setAttribute("particleSize", new THREE.InstancedBufferAttribute(new Float32Array(sizes), 1));
  geometry.instanceCount = sizes.length;
  geometry.boundingBox = limits;
  geometry.boundingSphere = limits.getBoundingSphere(new THREE.Sphere());

  const uniforms = {
    fanRadiusM: { value: fanRadiusM },
    flowPhase: { value: flowPhase },
    section: { value: section },
    flowRange: { value: flowRange },
    heatRange: { value: heatRange },
    flowTint: { value: flowTint },
    amberTint: { value: new THREE.Color("#ff9d42") },
    exhaustTint: { value: new THREE.Color("#ff342c") },
  };
  const shader: THREE.ShaderMaterialParameters = {
    defines: { STREAMS: validPaths.length, SECTIONS: maxSections, VISIBLE_ARC: visibleArc, AXIAL_STRETCH: axialStretch },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    vertexShader,
    fragmentShader,
  };
  const air = new THREE.ShaderMaterial({ ...shader, uniforms: { ...uniforms, visibility: { value: 1 } } });
  const concealedAir = new THREE.ShaderMaterial({
    ...shader,
    depthFunc: THREE.GreaterDepth,
    uniforms: { ...uniforms, visibility: { value: .42 } },
  });
  const visible = new THREE.Mesh(geometry, air);
  const concealed = new THREE.Mesh(geometry, concealedAir);
  visible.name = "Airflow particles";
  concealed.name = "Airflow behind engine parts";
  visible.renderOrder = 21;
  concealed.renderOrder = 20;
  visible.raycast = concealed.raycast = () => {};
  group.add(concealed, visible);

  // The flow section moves with the engine. Reuse the installed inlet and fan duct to show its boundary.
  const ductMaterial = new THREE.MeshBasicMaterial({
    color: "#b2cbdd", opacity: .14, transparent: true, depthWrite: false,
  });
  for (const surface of duct.geometry) {
    const wall = new THREE.Mesh(surface, ductMaterial);
    wall.position.copy(duct.origin).negate();
    wall.renderOrder = 10;
    wall.raycast = () => {};
    group.add(wall);
  }

  return {
    group,
    advance(deltaSeconds: number) {
      if (!(deltaSeconds > 0) || !Number.isFinite(deltaSeconds)) return;
      for (let i = 0; i < flowPhase.length; i++) {
        flowPhase[i] = (flowPhase[i] + phaseRates[i] * deltaSeconds) % 1;
      }
    },
    dispose() {
      geometry.dispose();
      air.dispose();
      concealedAir.dispose();
      ductMaterial.dispose();
    },
  };
}
