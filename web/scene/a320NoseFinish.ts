import * as THREE from "three";

// Body colours are kept separate from engineering selection and warning tint.
const surfaces: Record<string,[number,number,number]> = {
  paint:[0xe6e5df,.34,.11], door:[0xf6f6f0,.33,.06], well:[0xb6b8ad,.63,.1],
  alloy:[0xb8bec3,.33,.43], steel:[0x92999f,.29,.58], chrome:[0xb2bdcc,.15,.83],
  rubber:[0x303033,.76,.012], black:[0x2d3034,.48,.22], seal:[0x1e2022,.79,.05],
  hose:[0x33363a,.64,.06], brass:[0xb09364,.32,.49], red:[0xac3823,.44,.17],
  amber:[0xe7641c,.5,.08], reflector:[0xb5b7ba,.18,.77], glass:[0xd9e1eb,.14,.29],
};
export function noseGearFinish(m:THREE.MeshStandardMaterial, kind:string) {
  const [hex,roughness,metalness]=surfaces[kind];
  m.color.setHex(hex);
  m.roughness=roughness;
  m.metalness=metalness;
  if(kind==="reflector") {
    m.side=THREE.DoubleSide;
    m.flatShading=true;
  }
  if (kind!=="reflector" && kind!=="chrome" && kind!=="steel" && kind!=="rubber" && kind!=="glass") return;
  m.customProgramCacheKey=()=>"nose-gear-"+kind;
  m.onBeforeCompile=shader=>{
    if(kind==="rubber") {
      shader.vertexShader="varying vec3 rubberP;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\n rubberP=position;");
      shader.fragmentShader="varying vec3 rubberP;\n"+shader.fragmentShader;
    }
    const finish = kind==="rubber" ? `
      vec3 cell=fract(floor(rubberP*870.)*vec3(.1031,.1030,.0973));
      cell+=dot(cell,cell.yxz+33.33);
      float noise=fract((cell.x+cell.y)*cell.z);
      float grain=1.-smoothstep(.0008,.004,length(fwidth(rubberP)));
      outgoingLight *= 1.+grain*.18*(noise-.5);
    ` : `
      vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float sky=smoothstep(-.09,.12,ray.y);
      vec3 reflected=mix(vec3(.29,.275,.26),vec3(.69,.78,.9),sky);
      reflected *= .20+.80*smoothstep(-.5,.4,ray.z);
      reflected *= 1.-.78*exp(-abs(ray.y+.13)*14.);
      reflected += .38*exp(-abs(ray.y-.16)*11.);
      outgoingLight += reflected*${kind==="chrome" || kind==="reflector" ? ".73" : kind==="steel" ? ".15" : ".34"};
    `;
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",finish+"\n#include <opaque_fragment>");
  };
}
