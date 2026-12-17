import type { MeshStandardMaterial } from "three";

// Materials are shared by function within each editor part. The slat and
// fixed wing keep distinct reflections when their planes are nearly tangent.
const finishes: Record<string,[number,number,number]>={
  skin:[0xcdd2d7,.41,.19], flap:[0xd6dade,.35,.19], fairing:[0xebecee,.35,.11],
  spoiler:[0xc3cacf,.43,.21], slat:[0xb6bfc7,.29,.48], rail:[0x78818a,.46,.39],
  steel:[0xb0b9c3,.27,.54], seal:[0x353c42,.72,.08], recess:[0x707a7b,.60,.21],
  bracket:[0x9ca5a5,.44,.28],
};
export function applyWingFinish(m:MeshStandardMaterial,finish:string) {
  const [hex,roughness,metalness]=finishes[finish];
  m.color.setHex(hex);
  m.roughness=roughness;
  m.metalness=metalness;
  const seal=finish==="slat" || finish==="spoiler";
  if(!seal && finish!=="steel") return;
  m.customProgramCacheKey=()=>"a320-wing-"+finish;
  m.onBeforeCompile=shader=>{
    // Keep fine joint shadows attached to the physical boundaries. Use a
    // pixel footprint so the seams fade instead of flickering in the editor.
    if (seal) {
      shader.vertexShader="attribute vec2 panelUV; varying vec2 jointUV;\n"+shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\njointUV=panelUV;");
      shader.fragmentShader="varying vec2 jointUV;\n"+shader.fragmentShader
        .replace("#include <color_fragment>", `
          #include <color_fragment>
          vec2 edgeDist=min(jointUV,1.-jointUV);
          ${finish==="slat" ? "edgeDist.y=1.-jointUV.y;" : ""}
          vec2 footprint=max(fwidth(jointUV),vec2(.0001));
          vec2 width=vec2(.003,.010);
          vec2 shadow=(1.-smoothstep(width-footprint,width+footprint,edgeDist))*min(width/footprint,1.);
          diffuseColor.rgb*=1.-.52*max(shadow.x,shadow.y);
        `);
    }
    if (finish==="spoiler") return;
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec3 sky=mix(vec3(.24,.23,.21),vec3(.62,.73,.85),smoothstep(-.07,.20,ray.y));
      float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=sky*(.16+.25*grazing);
      #include <opaque_fragment>
    `);
  };
}
