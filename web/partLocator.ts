import * as THREE from "three";
import type { AircraftModel } from "./scene/aircraft.ts";

// The inspection camera can be inside the aircraft. Keep the assembled transforms
// for the locator without changing the model, its materials or the orbit controls.
export class PartLocator {
  private id = "";
  private readonly assembled = new WeakMap<THREE.Mesh, THREE.Matrix4>();
  private readonly outline = new THREE.Scene();
  private readonly focus = new THREE.Scene();
  private readonly accent = new THREE.MeshLambertMaterial({
    color:0xc2f653, emissive:0x50691d, side:THREE.DoubleSide,
    transparent:true, opacity:.5, depthWrite:false, depthFunc:THREE.EqualDepth
  });
  private readonly depth = new THREE.MeshBasicMaterial({colorWrite:false,side:THREE.DoubleSide});
  private readonly internal = new THREE.MeshLambertMaterial({
    color:0xc2f653,emissive:0x50691d,side:THREE.DoubleSide,
    transparent:true,opacity:.32,depthFunc:THREE.EqualDepth,depthWrite:false
  });
  private readonly grey = new THREE.MeshLambertMaterial({color:0x879aab,side:THREE.DoubleSide});
  private readonly inset = new THREE.OrthographicCamera(-1,1,1,-1,.1,200);
  private readonly previous = new THREE.Vector4();
  private readonly background = new THREE.Color(0x203546);
  private source?: AircraftModel;
  private readonly live = new Map<THREE.Mesh,THREE.Mesh>();

  constructor(){
    for(const scene of [this.outline,this.focus]){
      const light=new THREE.DirectionalLight(0xffffff,2.1);
      light.position.set(-2,4,3);
      scene.add(light,new THREE.HemisphereLight(0xffffff,0x939fae,1.35));
    }
  }

  capture(model:AircraftModel){
    model.root.updateMatrixWorld(true);
    for(const part of model.parts.values())for(const mesh of part.group.children){
      if(mesh instanceof THREE.Mesh && mesh.visible)
        this.assembled.set(mesh,mesh.matrixWorld.clone());
    }
  }

  // A theme repaint rebuilds the same geometry in the same order.
  transferPose(previous:AircraftModel,next:AircraftModel){
    for(const [id,part] of previous.parts){
      const meshes=next.parts.get(id)?.group.children;
      part.group.children.forEach((mesh,i)=>{
        const replacement=meshes?.[i];
        const pose=mesh instanceof THREE.Mesh && this.assembled.get(mesh);
        if(pose && replacement instanceof THREE.Mesh)this.assembled.set(replacement,pose);
      });
    }
  }

  clear(){
    this.id="";
    this.source=undefined;
    this.live.clear();
    for(const scene of [this.focus,this.outline])
      for(const child of [...scene.children])if(child instanceof THREE.Mesh)scene.remove(child);
  }

  show(model:AircraftModel,id:string,detail:boolean){
    this.clear();
    this.source=model;
    this.id=id;
    const shell=["fuselage","wing.box","htail","vtail","nacelles","wing.highLift","gear.main","gear.nose"];
    for(const part of model.parts.values()){
      const target=part.id===id || (id==="engines" && part.id==="nacelles")
        || (id==="wing.box" && part.id==="wingtips");
      if(!target && !(detail && shell.includes(part.id)))continue;
      for(const mesh of part.group.children){
        if(!(mesh instanceof THREE.Mesh) || mesh.userData.isEdge)continue;
        const matrix=detail?this.assembled.get(mesh):mesh.visible?mesh.matrixWorld:null;
        if(!matrix)continue;
        const proxy=new THREE.Mesh(mesh.geometry,target?this.accent:this.grey);
        proxy.matrixAutoUpdate=false;
        proxy.matrix.copy(matrix);
        (target?this.focus:this.outline).add(proxy);
        if(!detail)this.live.set(mesh,proxy);
      }
    }
    if(detail){
      const bounds=new THREE.Box3().setFromObject(this.outline).expandByObject(this.focus);
      const center=bounds.getCenter(new THREE.Vector3());
      const radius=bounds.getSize(new THREE.Vector3()).x*.62;
      this.inset.position.copy(center).add(new THREE.Vector3(-18,25,72));
      this.inset.lookAt(center);
      Object.assign(this.inset,{left:-radius,right:radius,top:radius*.6,bottom:-radius*.6});
      this.inset.updateProjectionMatrix();
    }
  }

  render(renderer:THREE.WebGLRenderer,camera:THREE.Camera,model:AircraftModel|null,detail:boolean){
    if(!this.id)return;
    if(this.source!==model){this.clear();return}
    const auto=renderer.autoClear;
    renderer.autoClear=false;
    if(detail){
      renderer.getViewport(this.previous);
      const w=Math.min(270,this.previous.z*.42,this.previous.w*.61);
      renderer.setViewport(12,this.previous.w-w*.6-12,w,w*.6);
      renderer.setScissor(12,this.previous.w-w*.6-12,w,w*.6);
      renderer.setScissorTest(true);
      this.outline.background=this.background;
      renderer.render(this.outline,this.inset);
    }else{
      for(const [mesh,proxy] of this.live){
        proxy.matrix.copy(mesh.matrixWorld);
        proxy.matrixWorldNeedsUpdate=true;
      }
    }
    const view=detail?this.inset:camera;
    const external=["engines","fuselage","wing.box","wing.highLift","htail","vtail"].includes(this.id);
    // Keep external occlusion and blend only the nearest layer of each assembly.
    if(!external)renderer.clearDepth();
    this.focus.overrideMaterial=this.depth;
    renderer.render(this.focus,view);
    this.focus.overrideMaterial=external?this.accent:this.internal;
    renderer.render(this.focus,view);
    this.focus.overrideMaterial=null;
    if(detail){
      renderer.setScissorTest(false);
      renderer.setViewport(this.previous);
    }
    renderer.autoClear=auto;
  }
}
