import type {MeshStandardMaterial} from "three";

const surface:Record<string,[number,number,number]>={
  skin:[0xffffff,.39,.18], liner:[0xb6b8a7,.59,.22], paint:[0xcbd1d3,.42,.18],
  steel:[0xc3cdd6,.28,.54],alloy:[0xa0aaa6,.47,.36],iron:[0x65727c,.39,.43],
  dark:[0x272d32,.64,.14],brass:[0xb59258,.38,.46],hot:[0x948378,.43,.48],
  ceramic:[0xe2dfd5,.55,.09],soot:[0x3e3b38,.70,.19],blanket:[0xb0aba0,.57,.31],
};
export function apuFinish(m:MeshStandardMaterial,finish:string){
  const [hex,roughness,metalness]=surface[finish];
  m.color.setHex(hex);m.roughness=roughness;m.metalness=metalness;
  if(finish==="skin"||finish==="liner"||finish==="ceramic"||finish==="dark") return;
  m.customProgramCacheKey=()=>"apu-131-"+finish;
  m.onBeforeCompile=shader=>{
    // Reflected sky and apron stay in world space with the orbit camera.
    // The perforated silencer liner uses the cylinder's own unrolled UVs.
    if(finish==="soot"||finish==="blanket"){
      shader.vertexShader="varying vec2 lining;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\nlining=uv;");
      shader.fragmentShader="varying vec2 lining;\n"+shader.fragmentShader.replace(
        "#include <color_fragment>",`
        #include <color_fragment>
        ${finish==="soot"?`
        vec2 st=lining*vec2(152.,120.);
        float aa=max(fwidth(st.x),fwidth(st.y));
        st.x+=mod(floor(st.y),2.)*.5;
        float d=length(fract(st)-.5);
        diffuseColor.rgb*=mix(.43,1.,smoothstep(.24-aa*.45,.24+aa*.45,d));
        diffuseColor.rgb*=.48+.52*smoothstep(1.95,2.77,lining.y);`:`
        vec2 st=lining*vec2(10.,7.);
        float fold=max(abs(sin((st.x-st.y)*3.14159)),abs(sin((st.x+st.y)*3.14159)));
        diffuseColor.rgb*=1.-.18*pow(fold,38.);`}
        `);
    }
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec3 sky=mix(vec3(.18,.16,.13),vec3(.69,.78,.85),smoothstep(-.15,.22,r.y));
      float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=sky*(.105+.25*grazing)*metalnessFactor;
      #include <opaque_fragment>
    `);
  };
}
