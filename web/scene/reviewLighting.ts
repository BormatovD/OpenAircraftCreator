import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AircraftModel } from "./aircraft.ts";

// A level concrete apron at the model's actual ground datum. Keep the
// joints in world coordinates while orbiting, including in the shadow pass.
function reviewApron() {
  const m = new THREE.MeshStandardMaterial({color:0xb1b1b2,roughness:.92});
  m.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 apronP;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n apronP=(modelMatrix*vec4(position,1.)).xyz;");
    shader.fragmentShader = `
      varying vec3 apronP;
      float grain(vec2 p) {
        vec3 h = fract(vec3(p.xyx)*.1031);
        h += dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
    ` + shader.fragmentShader.replace("#include <map_fragment>", `
      vec2 panel = apronP.xz/4.5;
      vec2 offset = abs(fract(panel+.5)-.5);
      float seam = min(offset.x,offset.y);
      float aa = max(.0001,fwidth(seam));
      float joint = (1.-smoothstep(.0008,.0018+aa,seam))*min(1.,.002/aa);
      float grit = (grain(floor(apronP.xz*180.))-.5)*.084;
      diffuseColor.rgb *= .93+.087*grain(floor(panel))+grit-.4*joint;
    `);
  };
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(240,240),m);
  apron.rotation.x = -Math.PI/2;
  apron.receiveShadow = true;
  return apron;
}

export function reviewLighting(model:AircraftModel,scene:THREE.Scene,renderer:THREE.WebGLRenderer,
  camera:THREE.PerspectiveCamera,controls:OrbitControls,sun:THREE.DirectionalLight) {
  controls.enableDamping = false;
  controls.minDistance = .45;
  controls.maxDistance = 60;
  controls.enablePan = true;
  controls.autoRotate = false;
  camera.near = .035;
  camera.clearViewOffset();
  scene.background = new THREE.Color(0xdce9f4);
  sun.intensity = 2.12;
  // Limit the shadow camera to the inspected installation. The regular
  // editor keeps its original lighting and rendering budget.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias = .006;
  sun.shadow.bias = -.00012;
  sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera,{left:-10,right:10,bottom:-10,top:10,near:1,far:60});
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun.target);
  for (const id of ["wing.box","wing.highLift","nacelles","engines","fuselage","gear.main","gear.nose"]) {
    model.parts.get(id)?.group.traverse(o => {
      if (!(o instanceof THREE.Mesh) || o.material.transparent) return;
      o.castShadow = o.receiveShadow = true;
    });
  }
  const apron = reviewApron();
  apron.position.set(model.engineFlow.origin.x,model.groundY+.005,0);
  scene.add(apron);
  scene.add(new THREE.HemisphereLight(0xfffcf8,0xb5c4d6,.90));
  return apron;
}
