import * as THREE from "three";
import type { Feature } from "./shapeSet.ts";
import { cabinPrintTexture } from "./neoCabinPrint.ts";

// Finish palette for the A320neo interior study. Grouping by cabin role keeps
// the common mass-tree tones available for other aircraft and technical views.
const trim: Record<string, string> = {
  detailPanel: "#e5e3dd", detailSteel: "#878e96", detailDark: "#353b46",
  detailSeatFabric: "#233759", detailSeatAccent: "#40597a",
  detailElectrical: "#fff3df", detailAir: "#e3f3ff",
  cockpitSlate: "#596d82", cockpitTrim: "#344253", cockpitFace: "#26303a", cockpitGrip: "#151a22",
  cockpitMetal: "#88929c", cockpitHeadliner: "#8995a2", cockpitFloor: "#202931", cockpitMark: "#f6f7f8",
  cockpitSeatGrey: "#9b9b97", cockpitHarness: "#586576", cockpitFabric: "#293d54",
};

// A 1D light mask represents the window stations for this specific layout.
// Soft directional light gets wider with distance from the lining. This is
// an approximation of the sun and diffuse sky, independent of flight physics.
const daylightMask = new Uint8Array(2048);
const apertures = new THREE.DataTexture(daylightMask, daylightMask.length, 1, THREE.RedFormat);
apertures.magFilter = apertures.minFilter = THREE.LinearFilter;
const daylightHalfWidth = { value: 1.83 };
const daylightPaneHeight = { value: .676 };

export function setCabinDaylight(panes: readonly Feature[], fuselageWidth = 3.95) {
  daylightHalfWidth.value = fuselageWidth / 2 - .145;
  daylightPaneHeight.value = panes.length
    ? panes.reduce((height, pane) => height + (pane.y0 + pane.y1) / 2, 0) / panes.length
    : .676;
  const values = daylightMask;
  values.fill(0);
  for (const pane of panes) {
    const center = (pane.x0 + pane.x1) / 2;
    const radius = (pane.x1 - pane.x0) / 2;
    for (let i = 0; i < values.length; i++) {
      const dx = Math.abs((i+.5) * 64 / values.length - center);
      const transmission = 1 - THREE.MathUtils.smoothstep(dx, radius * .2, radius + .11);
      values[i] = Math.max(values[i], Math.round(255 * transmission));
    }
  }
  apertures.needsUpdate = true;
}

const daylight = `
  float inset = max(0., cabinHalfWidth - abs(p.z));
  float windowBand = exp(-12. * pow(abs(p.y-cabinPaneHeight),2.));
  float opening = texture2D(ports,vec2(p.x/64.,.5)).r;
  float scatter = opening * windowBand * exp(-inset*2.7);
  float crossBeam = texture2D(ports,vec2((p.x-.41*inset)/64.,.5)).r;
  float offset = abs(p.y-cabinPaneHeight+inset*.65);
  float falloff = 1. - smoothstep(.10,.19 + .18 * inset,offset);
  float sun = crossBeam * falloff * smoothstep(.36,1.52,p.z) * (.25 + .75 * smoothstep(.065,.30,inset));
  outgoingLight += diffuseColor.rgb * (vec3(.39,.48,.59)*scatter + vec3(.92,.74,.50)*sun);
`;

// Surface grain in metres, so the weave does not stretch with each seat's UVs.
// Dampen thread contrast at distance to avoid a moiré pattern down the aisle.
const textile = `
  vec2 thread = vec2(p.x + p.z * .57, p.y + p.z * .83) * 1570.;
  float nap = sin(thread.x*2.35) * sin(thread.y*2.8);
  float nearGrain = 1. - smoothstep(.5, 6., length(fwidth(thread)));
  float yarn = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))) - .5;
  outgoingLight *= 1. + nap * nearGrain * .16 + yarn * .13;
`;

export const cruiseBlend = { value: 0 };

function finishLight(role: string, tone: string) {
  if (role === "cabinPrint") return "outgoingLight = diffuseColor.rgb * (.72 + .26 * smoothstep(.5,1.5,p.y));" + textile;
  if (tone === "cockpitLCD") return `
    // Dark glass with a faint diffuse reflection of the top of the cockpit.
    float slope = dot(normalize(cameraPosition-p), vec3(.12,.76,.19));
    outgoingLight = diffuseColor.rgb * (.78 + .55 * smoothstep(.10,.56,slope))
      + vec3(.005,.007,.010) * smoothstep(.11,.76,slope);
  `;
  if (tone === "cockpitDisplay") return "outgoingLight = diffuseColor.rgb * 1.19;";
  if (tone === "cockpitGlass") return `
    diffuseColor.a = mix(diffuseColor.a, 1., cruiseBlend);
  `;
  if (tone.startsWith("cockpit")) {
    return `
      float level = smoothstep(-.40, .38, p.y);
      float wash = smoothstep(.2, 1.2, abs(p.z));
      outgoingLight *= .56 + .48 * level;
      outgoingLight += diffuseColor.rgb * (vec3(.09,.12,.17) + level * vec3(.32,.33,.36) + wash * .22);
    ` + (tone === "cockpitSeatGrey" || tone === "cockpitFabric" ? textile : "");
  }
  if (role === "panes") return `
    vec3 ray = normalize(p - cameraPosition);
    vec3 diffuseSky = mix(vec3(1.,.992,.957),vec3(.38,.72,1.),smoothstep(-.33,.68,ray.y));
    outgoingLight = diffuseSky;
  `;
  if (role === "lighting") return "outgoingLight = vec3(1.,.976,.866);";
  if (role === "floor" || role === "aisle") return textile + `
    float z = abs(p.z);
    float track = 1. - smoothstep(.002,.005,abs(z-.231));
    float path = exp(-7.*abs(z-.221));
    outgoingLight *= (.55 + path * .6) * (.87 + .09 * sin(z * 442.) * (1. - smoothstep(.003,.01,fwidth(z))));
    outgoingLight += vec3(.20,.22,.21) * track;
  `;
  if (role === "ceiling") return `
    float cove = smoothstep(.04,.90,abs(p.z));
    outgoingLight = diffuseColor.rgb * (.54 + cove * vec3(.39,.60,.82)) + .12 * outgoingLight;
  `;
  if (role === "overheadBins" || role === "serviceStrip") return `
    float lip = smoothstep(1.34,1.67,p.y);
    float wash = smoothstep(1.26,1.52,abs(p.z));
    outgoingLight *= .54;
    outgoingLight += diffuseColor.rgb * (.33 + .29 * wash + lip * vec3(.44,.55,.72));
  `;
  if (role === "liner" || role === "cabinTrim") return `
    float band = exp(-7. * abs(p.y-.68));
    float edge = smoothstep(1.72,1.835,abs(p.z));
    outgoingLight *= .42;
    outgoingLight += diffuseColor.rgb * (.39 + band * .42 + edge * vec3(.16,.19,.23));
  `;
  return `
    float bounce = smoothstep(-.49,.62,p.y);
    float sideLight = smoothstep(.54,1.78,abs(p.z));
    outgoingLight *= .57 + .25 * bounce;
    outgoingLight += diffuseColor.rgb * (.12 + .25 * bounce + sideLight * vec3(.18,.24,.31));
  ` + (tone === "detailSeatFabric" || tone === "detailSeatAccent" ? textile : "");
}

export function neoInteriorFinish(m: THREE.MeshStandardMaterial, role: string, tone: string, aircraftId = "a320neo") {
  m.bumpMap = null;
  if (trim[tone]) m.color.set(trim[tone]);
  if (role === "cabinPrint") {
    m.map = cabinPrintTexture(aircraftId);
    m.alphaTest = .33;
    m.color.set(0xffffff);
  }
  if (role === "aisle") m.color.set("#485269");
  if (role === "floor") m.color.set("#303846");
  if (role === "seats" && tone === "detailPanel") m.color.set("#b6bdc2");
  if (role === "seats" && tone === "detailDark") m.color.set("#232c3a");
  if (role === "cabinTrim" && tone === "detailSteel") m.color.set("#525c64");
  if (role === "ceiling" && tone === "detailSteel") m.color.set("#bac4cb");
  m.roughness = tone === "detailSteel" ? .38 : tone === "detailSeatFabric" ? .94 : .62;
  m.metalness = tone === "detailSteel" || tone === "cockpitMetal" ? .46 : .02;
  // Save the window coverage in the offscreen alpha channel. Standard
  // blending still shows the airport through the windscreen on the ground.
  if (tone === "cockpitGlass") {
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.SrcAlphaFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    m.forceSinglePass = true;
  }
  const receivesDaylight = tone.startsWith("detail") &&
    (role === "liner" || role === "seats" || role === "cabinPrint" || role === "floor");
  const light = finishLight(role, tone) + (receivesDaylight ? daylight : "");
  if (!light) return;
  m.customProgramCacheKey = () => light;
  m.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 p;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n p = position;");
    if (tone === "cockpitGlass") shader.uniforms.cruiseBlend = cruiseBlend;
    if (receivesDaylight) {
      shader.uniforms.ports = { value: apertures };
      shader.uniforms.cabinHalfWidth = daylightHalfWidth;
      shader.uniforms.cabinPaneHeight = daylightPaneHeight;
    }
    const header = (tone === "cockpitGlass" ? "uniform float cruiseBlend;\n" : "") + (receivesDaylight ? "uniform sampler2D ports;\nuniform float cabinHalfWidth;\nuniform float cabinPaneHeight;\n" : "");
    shader.fragmentShader = header + "varying vec3 p;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>", light + "\n#include <opaque_fragment>" +
        (role === "panes" ? "\ngl_FragColor.a = 0.;" : ""));
  };
}
