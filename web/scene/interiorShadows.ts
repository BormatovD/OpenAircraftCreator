import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { cruiseBlend } from "./neoInteriorFinish.ts";

// Directional sky for the cruise study. The same horizon is sampled by every
// window, so neighbouring panes stay aligned when the viewer turns their head.
const skyShader = `
  uniform float cruiseBlend;
  uniform float cloudTravel;
  uniform mat3 viewToWorld;
  uniform mat4 unproject;
  uniform bool cabin;
  float cloudHash(vec2 xy) {
    vec3 n = fract(vec3(xy.xyx) * vec3(.1031,.1030,.0973));
    n += dot(n,n.yzx + 33.33);
    return fract((n.x+n.y)*n.z);
  }
  float skyNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(cloudHash(i),cloudHash(i+vec2(1.,0.)),f.x),
      mix(cloudHash(i+vec2(0.,1.)),cloudHash(i+1.),f.x),f.y);
  }
  float cloudCover(vec2 p) {
    float n=0., a=.5;
    for(int i=0; i<6; i++){
      n += a*skyNoise(p);
      p = mat2(1.61,1.26,-1.26,1.61)*p + 13.7;
      a *= .51;
    }
    return n;
  }
  vec3 cruiseSky(vec3 ray) {
    float h = ray.y + .055;
    vec3 horizon = vec3(.96,.961,.973);
    vec3 sky = mix(horizon,vec3(.11,.40,.83),1.-exp(-4.7*max(0.,h)));
    float haze = 1.-exp(-8.*max(0.,-h));
    if (h < 0.) {
      vec2 uv = 2.73 * ray.xz / (.15-h);
      // The aircraft points towards -X. Clouds move aft at a
      // constant speed on the horizontal plane, not in screen pixels.
      uv.x -= cloudTravel;
      float bank = cloudCover(uv);
      float rim = cloudCover(uv + vec2(.21,-.08));
      float relief = clamp(.59 + (bank-rim)*2.8 + (bank-.5)*.8,0.,1.);
      vec3 cloud = mix(vec3(.48,.62,.77),vec3(1.,.992,.968),relief);
      vec3 land = mix(vec3(.16,.3,.45), vec3(.47,.62,.78), bank);
      sky = mix(sky, mix(land,cloud,smoothstep(.33,.51,bank)), haze);
    }
    float glare = pow(max(0.,dot(ray, normalize(vec3(-.6,.52,.7)))), 9.);
    return sky + vec3(.34,.27,.15)*glare;
  }
`;

// Ambient contact shadows use the opaque depth of the actual interior. The
// window scenery remains visible through the translucent cockpit glazing.
// Allocate these buffers only while seated inside the A320neo.
export function interiorShadows() {
  const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const sceneColor = new THREE.WebGLRenderTarget(1, 1, {
    colorSpace: THREE.SRGBColorSpace, depthTexture: depth, samples: 4,
  });
  const visibility = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, format: THREE.RedFormat });
  const size = new THREE.Vector2();
  const vertexShader = `
    varying vec2 coord;
    void main() {
      coord = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }`;
  const noise = `
    float noise(vec2 xy) {
      return fract(52.982 * fract(dot(xy, vec2(.06711056,.00583715))));
    }`;
  const uniforms = {
    cruiseBlend, cloudTravel: { value: 0 }, viewToWorld: { value: new THREE.Matrix3() }, cabin: { value: false },
    image: { value: sceneColor.texture }, depthMap: { value: depth },
    occlusion: { value: visibility.texture }, unproject: { value: new THREE.Matrix4() },
    stepUV: { value: new THREE.Vector2() }, scale: { value: new THREE.Vector2() },
  };
  const shader = (fragmentShader: string) => new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, uniforms, vertexShader, fragmentShader: `
      varying vec2 coord;
      uniform sampler2D depthMap;
      uniform vec2 stepUV;
      ${noise}
      ${fragmentShader}
    `,
  });
  const contact = shader(`
    uniform mat4 unproject;
    uniform vec2 scale;
    vec3 surface(vec2 uv) {
      vec2 resolution = vec2(textureSize(depthMap, 0));
      uv = (floor(uv * resolution) + .5) / resolution;
      vec4 v = unproject * vec4(vec3(uv, texture2D(depthMap,uv).r) * 2. - 1., 1.);
      return v.xyz / v.w;
    }
    void main() {
      vec3 p = surface(coord);
      if (p.z < -32.) { gl_FragColor = vec4(1.); return; }
      vec3 dx = surface(coord + vec2(stepUV.x,0.)) - p;
      vec3 dy = surface(coord + vec2(0.,stepUV.y)) - p;
      vec3 left = p - surface(coord - vec2(stepUV.x,0.));
      vec3 below = p - surface(coord - vec2(0.,stepUV.y));
      vec3 normal = normalize(cross(abs(left.z) < abs(dx.z) ? left : dx, abs(below.z) < abs(dy.z) ? below : dy));
      float a = noise(gl_FragCoord.xy) * 6.283185;
      vec2 ray = vec2(cos(a),sin(a));
      vec2 radius = scale * min(.42, .30 / -p.z);
      float shadow = 0.;
      for (int i = 0; i < 22; i++) {
        float t = (float(i) + .75) / 22.;
        vec2 uv = coord + ray * radius * (t*t + .018);
        vec3 delta = surface(uv) - p;
        float dist = max(length(delta), .0005);
        float horizon = max(0., dot(delta,normal) / dist - .055);
        shadow += horizon * (1.-smoothstep(.035,.36,dist));
        ray = mat2(-.73737,.67549,-.67549,-.73737) * ray;
      }
      gl_FragColor = vec4(exp(-shadow * .205));
    }`);
  const finish = shader(`
    ${skyShader}
    uniform sampler2D image;
    uniform sampler2D occlusion;
    void main() {
      vec4 frame = texture2D(image,coord);
      vec3 rgb = frame.rgb;
      if (frame.a < 1. && cruiseBlend > 0.) {
        vec4 v = unproject * vec4(coord * 2. - 1., 0., 1.);
        vec3 ray = normalize(viewToWorld * v.xyz);
        rgb = mix(rgb, cruiseSky(ray), (1. - frame.a) * cruiseBlend * (cabin ? .84 : 1.));
      }
      float z = texture2D(depthMap,coord).r;
      float ao = .0, total = .0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 uv = coord + vec2(float(x),float(y)) * stepUV;
        float dz = abs(texture2D(depthMap,uv).r - z);
        float w = 1. / (1. + 55. * dz / max(.0001, 1. - z));
        ao += w * texture2D(occlusion, uv).r;
        total += w;
      }
      float highlight = smoothstep(.5,.91,min(rgb.r,min(rgb.g,rgb.b)));
      rgb *= mix(ao/total,1.,highlight);
      vec2 xy = coord - .5;
      rgb *= 1.05 - .49 * dot(xy, xy);
      gl_FragColor = vec4(rgb,1.);
      #include <colorspace_fragment>
    }`);
  const screen = new FullScreenQuad(contact);
  let elapsed = 0;
  function composite(renderer: THREE.WebGLRenderer) {
    screen.material = finish;
    renderer.setRenderTarget(null);
    screen.render(renderer);
  }
  return {
    // At a fixed eye point the depth and contact shadows stay valid. Refresh
    // just the window scenery, at most 30 times per second while in motion.
    render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera,
      cabin: boolean, refresh: boolean, skyDt: number) {
      elapsed += skyDt;
      uniforms.cloudTravel.value += .38 * skyDt;
      if (!refresh) {
        if (elapsed >= 1 / 30) {
          elapsed %= 1 / 30;
          composite(renderer);
        }
        return;
      }
      elapsed = 0;
      renderer.getDrawingBufferSize(size);
      const ratio = Math.min(1, Math.sqrt(3200000 / (size.x * size.y)));
      const w = Math.round(size.x * ratio), h = Math.round(size.y * ratio);
      sceneColor.setSize(w,h);
      visibility.setSize(Math.ceil(w * .67), Math.ceil(h * .67));
      uniforms.stepUV.value.set(1 / visibility.width, 1 / visibility.height);
      uniforms.unproject.value.copy(camera.projectionMatrixInverse);
      const f = camera.projectionMatrix.elements;
      uniforms.scale.value.set(f[0] * .5, f[5] * .5);
      renderer.setRenderTarget(sceneColor);
      renderer.render(scene, camera);
      uniforms.viewToWorld.value.setFromMatrix4(camera.matrixWorld);
      uniforms.cabin.value = cabin;
      screen.material = contact;
      renderer.setRenderTarget(visibility);
      screen.render(renderer);
      composite(renderer);
    },
    dispose() {
      sceneColor.dispose();
      visibility.dispose();
      contact.dispose();
      finish.dispose();
      screen.dispose();
    },
  };
}
