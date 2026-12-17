import * as THREE from "three";

const palette:Record<string,[number,number,number]>={
  skin:[0xffffff,.48,.26],skinDetail:[0xe8e8e4,.41,.26],ivory:[0xeeeae0,.58,.04],
  warm:[0xc8c5bb,.62,.06],trim:[0x88939c,.47,.29],steel:[0xb8c1c6,.32,.56],
  shadow:[0x393e43,.53,.18],black:[0x171c22,.51,.08],glass:[0x213748,.16,.3],
  amber:[0xd78f32,.52,.06],green:[0x378366,.5,.04],red:[0xba2725,.48,.08]
};
function stencil(kind:string){
  const cv=document.createElement("canvas");
  cv.width=512;cv.height=208;
  const ctx=cv.getContext("2d")!;
  const red="#be271f";
  ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.fillStyle=kind==="push"?"#ffffff":red;
  if(kind==="open"){
    ctx.font="bold 60px Arial";
    ctx.fillText("OPEN",260,108);
    ctx.strokeStyle=red;ctx.lineWidth=13;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(50,191);
    ctx.bezierCurveTo(84,4,386,-25,456,137);ctx.stroke();
    ctx.beginPath();ctx.moveTo(408,131);ctx.lineTo(472,190);ctx.lineTo(478,99);
    ctx.closePath();ctx.fill();
  }else if(kind==="exit"){
    ctx.font="bold 157px Arial";ctx.fillText("EXIT",256,114);
  }else if(kind==="push"){
    ctx.font="bold 102px Arial";ctx.fillText("PUSH",256,69);
    ctx.font="bold 69px Arial";ctx.fillText("TO OPEN",256,158);
  }
  const texture=new THREE.CanvasTexture(cv);
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  return texture;
}
export function doorFinish(m:THREE.MeshStandardMaterial,finish:string){
  if(finish.startsWith("print-")){
    m.map=stencil(finish.slice(6));m.color.set(0xffffff);m.roughness=.65;m.metalness=.02;
    m.alphaTest=.36;m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;
    return;
  }
  const [hex,roughness,metalness]=palette[finish];
  m.color.setHex(hex);m.roughness=roughness;m.metalness=metalness;
  if(finish==="glass"){
    m.transparent=true;m.opacity=.6;m.depthWrite=false;m.forceSinglePass=true;
    m.customProgramCacheKey=()=>"a320-doors-pane";
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
        vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
        vec3 reflection=mix(vec3(.045,.054,.072),vec3(.31,.44,.60),smoothstep(-.02,.16,r.y));
        outgoingLight+=reflection*(.19+edge*.54);
        diffuseColor.a+=edge*.32;
        #include <opaque_fragment>
      `);
    };
  }
  if(finish==="steel"||finish==="trim"){
    m.customProgramCacheKey=()=>"a320-doors-steel";
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
        vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        outgoingLight+=mix(vec3(.036,.029,.019),vec3(.14,.16,.18),smoothstep(-.1,.12,r.y))*metalnessFactor;
        #include <opaque_fragment>
      `);
    };
  }
}
