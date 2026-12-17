import * as THREE from "three";
import { leapMark, leapPrint } from "./leapPrint.ts";

// sRGB base, roughness, metalness, intensity of the soft sky reflection.
const finishes: Record<string,[number,number,number,number]> = {
  spinner:[0x15181c,.43,.13,.021], spiral:[0xfcfcf6,.45,.05,.01],
  duct:[0x23252a,.73,.11,.008], guide:[0x393e43,.52,.33,.024],
  disk:[0x22252b,.54,.42,.015], composite:[0x373c44,.45,.16,.042],
  titanium:[0x989eab,.32,.49,.245], lip:[0xbec5ce,.24,.8,.86],
  acoustic:[0x555d64,.64,.20,.035], track:[0x777e84,.47,.45,.12],
  exhaust:[0x958779,.38,.65,.31], core:[0x9c948e,.47,.55,.24],
  plug:[0x454044,.54,.52,.11], pylon:[0xc3c5c6,.4,.32,.16],
  port:[0xffffff,.34,.06,.035], starboard:[0xffffff,.34,.06,.035],
};

const paint = `
  float x = lp.x;
  float arc = atan(lp.y,abs(lp.z))*1.35;
  float u = (x-2.14)*engineSide/1.38 + .5;
  float v = (arc-.155)/.43+.5;
  vec4 logo = texture2D(leapMark,vec2(u,v));
  vec4 printInk = texture2D(leapPrint,vec2(x/3.6,.5+arc/2.7));
  if (engineSide*lp.z > 0. && abs(arc) < 1.35) {
    if (showMark && max(abs(u-.5),abs(v-.5))<.5)
      diffuseColor.rgb = mix(diffuseColor.rgb,logo.rgb,logo.a);
    diffuseColor.rgb = mix(diffuseColor.rgb,printInk.rgb,printInk.a);
  }
  float seam = max(max(lineMask(x-.545,.0012)*.49,lineMask(x-1.10,.003)*.72),lineMask(x-2.32,.003)*.78);
  float row = lineMask(x-.221,.0025)*lineMask(mod(arc+.022,.044)-.022,.0025);
  diffuseColor.rgb *= 1.-max(seam,row*.54);
  diffuseColor.rgb *= 1.-.78*smoothstep(3.548,3.555,x);
  float limit = 1.28-.129*(x-2.32)-.058*max(0.,x-2.94);
  if (x>=2.319 && length(lp.yz)<limit-.012) diffuseColor.rgb = vec3(.034,.038,.045);
  // Soft occlusion at the foot of the pylon.
  diffuseColor.rgb *= 1.-.29*smoothstep(.88,1.34,lp.y)*smoothstep(.76,1.9,x);
`;

const inlet = `
  float arc = atan(lp.z,lp.y);
  float rows = length(vec2(lp.x-.18,mod(arc+.023,.046)-.023));
  float vent = length(vec2((lp.x-.153)*.47,mod(arc+.012,.024)-.012));
  float vents = 1.-smoothstep(.107,.111,abs(abs(arc)-2.30));
  outgoingLight *= 1.-max(.55*lineMask(rows,.0026),.84*lineMask(vent,.0037)*vents);
  outgoingLight *= mix(.64,1.,smoothstep(1.,1.10,length(lp.yz)));
`;

const liner = `
  float arc = atan(lp.z,lp.y);
  vec2 holes = vec2(lp.x,arc)*186.;
  holes.y += .5*mod(floor(holes.x),2.);
  float hole = mix(lineMask(length(fract(holes)-.5),.23),.19,smoothstep(.22,.74,length(fwidth(holes))));
  float joints = lineMask(mod(arc+.392699,.785398)-.392699,.002);
  outgoingLight *= (1.-.54*hole)*(1.-.48*joints)*mix(.96,.41,smoothstep(.19,.62,lp.x));
`;

export function applyLeapFinish(m: THREE.MeshStandardMaterial, kind: string) {
  const [color,roughness,metalness,reflectivity] = finishes[kind];
  m.color.setHex(color);
  m.roughness = roughness;
  m.metalness = metalness;
  const painted = kind === "port" || kind === "starboard";
  const blade = kind === "titanium" || kind === "composite";
  const local = painted || ["lip","acoustic","track","pylon"].includes(kind);
  const mark = {value:false};
  if (painted) m.userData.leapMark = mark;
  m.customProgramCacheKey = () => "leap1a-" + kind;
  m.onBeforeCompile = shader => {
    if (blade) {
      shader.vertexShader = "varying vec2 bladeUV;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n bladeUV=uv;");
    }
    if (local) {
      shader.vertexShader = "attribute vec3 leapCoord; varying vec3 lp;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n lp=leapCoord;");
    }
    const side = kind === "port" ? 1 : -1;
    if (painted) Object.assign(shader.uniforms, {
      leapMark:{value:leapMark()}, leapPrint:{value:leapPrint(side)}, showMark:mark, engineSide:{value:side},
    });
    const details = blade ? `
      float recess = smoothstep(.02,.84,bladeUV.x);
      float edges = smoothstep(.0,.22,bladeUV.y)*(1.-smoothstep(.89,1.,bladeUV.y));
      outgoingLight *= (1.22-.90*recess)*(.61+.39*edges);
    ` : kind === "lip" ? inlet : kind === "acoustic" ? liner
      : kind === "track" ? "outgoingLight *= .34 + .5 * (1.-smoothstep(.6,.68,lp.x));"
      : kind === "pylon" ? "outgoingLight *= mix(.54,1.,smoothstep(1.27,1.59,lp.y));" : "";
    shader.fragmentShader = `
      ${local ? "varying vec3 lp;" : ""}
      ${blade ? "varying vec2 bladeUV;" : ""}
      ${painted ? "uniform sampler2D leapPrint,leapMark; uniform bool showMark; uniform float engineSide;" : ""}
      float lineMask(float d, float halfWidth) {
        float aa = max(.00001,.6*fwidth(d));
        return (1.-smoothstep(max(0.,halfWidth-aa),halfWidth+aa,abs(d)))*min(1.,halfWidth/aa);
      }
    ` + shader.fragmentShader
      .replace("#include <map_fragment>", "#include <map_fragment>\n" + (painted ? paint : ""))
      .replace("#include <opaque_fragment>", `
        vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float sky = smoothstep(-.09,.12,ray.y);
        vec3 horizon = mix(vec3(.24,.23,.22),vec3(.69,.78,.9),sky);
        horizon *= 1.-.52*abs(ray.y);
        horizon += .42*exp(-abs(ray.y-.16)*12.);
        horizon *= 1.-.53*exp(-abs(ray.y+.13)*20.);
        float grazing = 1.-abs(dot(normal,normalize(vViewPosition)));
        outgoingLight += ${reflectivity.toFixed(3)} * horizon * (.67+.63*grazing*grazing);
        ${details}
        #include <opaque_fragment>
      `);
  };
}
