import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { surfacePoint, type SurfaceShape } from "./shapes.ts";
import type { HighLiftHinge } from "./highLiftHinge.ts";

type G = THREE.BufferGeometry;
type V = THREE.Vector3;
type Station = (x:number,z:number) => readonly [number,number];
const v = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);
const {lerp,degToRad,smoothstep}=THREE.MathUtils;
const sample=(n:number,fn:(t:number)=>V)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const axisY=v(0,1,0);
const shift=v(2.6,-.7,0);
function rod(a:V,b:V,r:number,count=14) {
  const d=b.clone().sub(a), m=a.clone().lerp(b,.5);
  return new THREE.CylinderGeometry(r,r,d.length(),count)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axisY,d.normalize()))
    .translate(m.x,m.y,m.z);
}
function packed(list:G[]) {
  const g=mergeGeometries(list)!;
  for(const item of list) item.dispose();
  return g;
}

// The ring starts at the top trailing edge and returns along the underside.
// End faces and the thin closing strip have independent normals.
function loft(rows:V[][],side:number,wing?:SurfaceShape,stations?:number[]) {
  const pos:number[]=[], uv:number[]=[], idx:number[]=[];
  const n=rows[0].length;
  function vertex(p:V,i:number) {
    pos.push(...p);
    if(wing && stations) {
      const u=stations[i], {le,chord}=wing.planform!(u);
      uv.push(u,(p.x-wing.root.x-le)/chord);
    }
    return pos.length/3-1;
  }
  function face(a:number,b:number,c:number,dir=side){
    if(dir>0) idx.push(a,b,c); else idx.push(a,c,b);
  }
  rows.forEach((row,i)=>row.forEach(p=>vertex(p,i)));
  for(let i=1;i<rows.length;i++){
    for(let j=1;j<n;j++){
      const a=(i-1)*n+j-1;
      face(a,a+1,a+n);face(a+n,a+1,a+n+1);
    }
    const a=vertex(rows[i-1][n-1],i-1), b=vertex(rows[i-1][0],i-1);
    const c=vertex(rows[i][n-1],i), d=vertex(rows[i][0],i);
    face(a,b,c);face(c,b,d);
  }
  for(const i of [0,rows.length-1]){
    const indices=rows[i].map(p=>vertex(p,i));
    const points=rows[i].map(p=>new THREE.Vector2(p.x,p.y));
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(points,[]))
      face(indices[a],indices[b],indices[c],i===0?-side:side);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  if(uv.length) g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Airbus AC A320, neo_top lines 46, 49, 53, 57–61, 66. The drawing locates
// the visible upper lip, panel ends and three external canoe tails. The
// hidden nose, carriage travel and fairing sections are fitted to the model.
export function a320NeoFlaps(wing:SurfaceShape, ac:Station, fraction:number, leading:number) {
  const side=wing.side!, fixed:G[]=[], moving:G[]=[];
  const station=(z:number)=>ac(18,z)[0];
  const start=station(2.92), split=station(6.4585), end=station(13.5568);
  const aileronStart=station(13.684), aileronEnd=station(16.3507);
  const seam=.012/wing.semiSpanM;
  const scale=fraction/.26;
  const tag=(g:G,name:string,finish:string,hinge?:HighLiftHinge)=>{
    g.name="a320neo-"+name;
    Object.assign(g.userData,{side,wingFinish:finish});
    if(hinge) Object.assign(g.userData,{hinge,offset:shift});
    return g;
  };
  const top=(u:number,t:number)=>surfacePoint(wing,u,t,true);
  const bottom=(u:number,t:number)=>surfacePoint(wing,u,t,false);
  const mid=(u:number,t:number)=>top(u,t).lerp(bottom(u,t),.5);
  const chord=(u:number)=>wing.planform!(u).chord;
  const spans=(a:number,b:number,steps:number)=>{
    const us=Array.from({length:steps+1},(_,i)=>lerp(a,b,i/steps));
    for(const k of [station(1.975),station(4.23),station(4.93),station(6.63966)])
      if(k>a && k<b && !us.some(u=>Math.abs(k-u)<1e-5)) us.push(k);
    return us.sort((a,b)=>a-b);
  };
  function section(u:number) {
    const z=lerp(6.4585,13.5568,(u-split)/(end-split));
    const x=z<6.339 ? 18.37 : 18.4074+.36255*(z-6.4622);
    const lip=ac(x,z)[1];
    // Taper the underside of the inner flap around the main-gear rear jamb.
    const blend=smoothstep(u,station(4.23),station(4.93));
    const overlap=lerp(.105,z<6.46 ? .495 : lerp(.495,.407,(z-6.46)/7.10),blend);
    const nose=lip-overlap*scale/chord(u);
    return {lip,nose};
  }
  const fixedSkin=(u:number,upper:number,lower=upper) => {
    const upperRow=sample(36,t=>top(u,lerp(upper,leading,t)));
    const lowerRow=sample(36,t=>bottom(u,lerp(leading,lower,t)));
    // A flat mating face at the slat spar, independent of the airfoil sampling.
    return [...upperRow,...lowerRow];
  };
  const strip=(name:string,a:number,b:number,n:number,fn:(u:number)=>V[])=>{
    const us=spans(a,b,n);
    const g=tag(loft(us.map(fn),side,wing,us),name,"skin");
    g.userData.wingSurface=true;
    fixed.push(g);
  };
  strip("inboard-box",0,start,27,u=>fixedSkin(u,1));
  strip("flap-box",start,end,89,u=>{
    const {lip,nose}=section(u);
    const stop=nose-.007/chord(u);
    const row=fixedSkin(u,lip,stop);
    // Return under the overlapping spoiler / trailing edge into the flap cove.
    const a=top(u,lip), b=top(u,stop).lerp(bottom(u,stop),.41);
    const c=bottom(u,stop);
    row.push(...sample(7,t=>c.clone().lerp(b,t)).slice(1),
      ...sample(10,t=>b.clone().lerp(a,t).add(v(0,-.013*t,0))).slice(1));
    return row;
  });
  const aileronChord=(u:number)=>{
    const t=(u-aileronStart)/(aileronEnd-aileronStart);
    return ac(lerp(20.4674,21.4095,t),lerp(13.7449,16.3495,t))[1];
  };
  strip("flap-end-rib",end,aileronStart,3,u=>fixedSkin(u,1));
  strip("aileron-box",aileronStart,aileronEnd,24,u=>fixedSkin(u,aileronChord(u)));
  strip("tip-box",aileronEnd,1,6,u=>fixedSkin(u,1));
  const aus=spans(aileronStart+seam,aileronEnd-seam,22);
  const aileron=tag(loft(aus.map(u=>{
    const from=aileronChord(u)+.006/chord(u);
    return [...sample(14,t=>top(u,lerp(1,from,t))),...sample(14,t=>bottom(u,lerp(from,1,t)))];
  }),side,wing,aus), "aileron","skin");
  aileron.userData.offset=v(2,.3,0);
  moving.push(aileron);

  // The straight translation of the two attachment pins defines the travel of
  // each rigid panel. Rotation is about the line through those pins.
  const stations=[3.09,4.9215,8.4125,12.114].map(station);
  const pinAt=(u:number)=>{
    const {lip}=section(u);
    const depth=lerp(.190,.111,Math.max(0,(u-split)/(end-split)));
    return mid(u,lip).add(v(-.15*scale,-depth,0));
  };
  const pins=stations.map(pinAt);
  for(const outboard of [false,true]) {
    const k=outboard?2:0;
    const a=pins[k], b=pins[k+1];
    const hinge:HighLiftHinge={kind:"flap",neo:true,pivot:a,axis:b.clone().sub(a).normalize(),
      angle:-side*degToRad(40),slide:v(.363*scale,-.160*scale,side*(outboard ? .048 : 0))};
    const us=spans((outboard?split:start)+seam,(outboard?end:split)-seam,outboard?51:31);
    const rows=us.map(u=>{
      const {nose,lip}=section(u);
      const front=mid(u,nose).lerp(bottom(u,nose),.48);
      const crest=top(u,lip).add(v(0,-.016,0));
      const from=front.clone().add(v(.028,.01,0));
      const back=bottom(u,nose+.028/chord(u));
      // Rounded nose sits under the fixed upper lip. The open slot is formed
      // by the two actual surfaces, including at the break in sweep.
      const upper=sample(14,t=>top(u,lerp(1,lip,t)));
      upper[upper.length-1].add(v(.002,-.003,0));
      const noseTop=sample(14,t=>crest.clone().lerp(from,t));
      const noseBottom=sample(10,t=>from.clone().lerp(back,.5-.5*Math.cos(t*Math.PI))
        .add(v(-.028*Math.sin(t*Math.PI),0,0)));
      const lower=sample(25,t=>bottom(u,lerp(nose+.028/chord(u),1,t)));
      return [...upper,...noseTop,...noseBottom.slice(1,-1),...lower];
    });
    const panel=tag(loft(rows,side,wing,us),outboard?"outboard-flap":"inboard-flap","flap",hinge);
    panel.userData.flapNumber=outboard?2:1;
    moving.push(panel);
    for(const j of [k,k+1]) {
      const u=stations[j], pin=pins[j];
      const name="flap-track-"+(j+1);
      const dir=hinge.slide.clone().normalize(), length=hinge.slide.length();
      const at=(s:number,dy=0,dz=0)=>pin.clone().addScaledVector(dir,s).add(v(0,dy,dz));
      // Parallel guide flanges and web. The upper mount is located from
      // the actual lower skin rather than a constant strut height at every station.
      const railStart=j===0?-.069:-.235;
      const railEnd=length+.058;
      const parts:G[]=[];
      const beam=(a:V,b:V,thickness:number,width:number)=>{
        const d=b.clone().sub(a), m=a.clone().lerp(b,.5);
        return new THREE.BoxGeometry(d.length(),thickness,width)
          .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(1,0,0),d.normalize())).translate(m.x,m.y,m.z);
      };
      for(const sign of [-1,1]){
        const z=sign*.045;
        for(const y of [-.045,-.104]) parts.push(beam(at(railStart,y,z),at(railEnd,y,z),.012,.037));
        parts.push(beam(at(railStart,-.074,z),at(railEnd,-.074,z),.053,.009));
        const mountX=mid(u,section(u).nose).x-.06;
        const mount=bottom(u,1+(mountX-mid(u,1).x)/chord(u));
        mount.y+=.003;
        mount.z+=z;
        const brace=at(railStart+.021,-.077,z);
        const base=mount.clone().add(v(-.070,-.005,0));
        parts.push(beam(base,mount,.017,.041),beam(mount,brace,.034,.023),
          beam(base,at(railStart+.11,-.077,z),.024,.016),
          rod(brace.clone().add(v(0,0,-.021)),brace.clone().add(v(0,0,.021)),.011,12));
      }
      parts.push(rod(at(railEnd-.015,-.076,-.073),at(railEnd-.015,-.076,.073),.013));
      const track=tag(packed(parts),name+"-beam","rail");
      const carriage:HighLiftHinge={...hinge,angle:0};
      // ATA 27-75 fig. 25. Two upper pairs take the vertical load. At
      // stations 2–4 an additional pair engages the underside of the flange.
      const loadPairs=j===0 ? [[-.042,-.015],[.042,-.015]] :
        [[-.042,-.015],[.042,-.015],[0,-.074]];
      const sidePairs=j===0 ? [0] : [-.042,.042];
      const wheels:G[]=[], body:G[]=[];
      for(const [s,y] of loadPairs){
        for(const sign of [-1,1]) {
          const inside=y<-.05;
          const z=sign*(inside ? .035 : .044);
          const half=inside ? .005 : .012;
          wheels.push(rod(at(s,y,z-half),at(s,y,z+half),inside ? .020 : .022,22));
        }
        const reach=y<-.05?.036:.076;
        body.push(rod(at(s,y,-reach),at(s,y,reach),.009,6),rod(pin,at(s,y),.014));
      }
      for(const sign of [-1,1]) {
        body.push(beam(at(-.062,-.018,.067*sign),at(.062,-.018,.067*sign),.047,.008));
        for(const s of sidePairs) {
          const z=sign*.061;
          wheels.push(rod(at(s,-.089,z),at(s,-.059,z),.0115,18));
          body.push(rod(at(s,-.093,z),at(s,-.026,sign*.074),.005));
        }
      }
      const roller=tag(packed(body),name+"-carriage","steel",carriage);
      const bearings=tag(packed(wheels),name+"-rollers","rail",carriage);
      bearings.userData.loadRollers=loadPairs.length*2;
      bearings.userData.sideRollers=sidePairs.length*2;
      const fork=tag(packed([-1,1].flatMap(sign=>{
        const anchor=bottom(u,section(u).lip+.013/chord(u));
        anchor.y-=.005;
        anchor.z+=sign*.035;
        const forward=anchor.clone().add(v(-.078,-.01,0));
        return [rod(at(0,0,sign*.027),anchor,.011),rod(at(0,0,sign*.027),forward,.012),
          beam(forward,anchor,.016,.029)];
      })),name+"-fork","bracket",hinge);
      const axle=tag(packed([
        rod(at(0,0,-.078),at(0,0,.078),.019,24),
        ...[-1,1].flatMap(sign=>[
          rod(at(0,0,sign*.064),at(0,0,sign*.071),.026,24),
          rod(at(0,0,sign*.077),at(0,0,sign*.081),.013,6),
        ]),
      ]),name+"-pin","steel",hinge);
      roller.userData.carriagePin=pin;
      axle.userData.carriagePin=pin;
      moving.push(track,roller,bearings,fork,axle);
      if(j===0) continue;
      const radius=[0,.12,.138,.145][j];
      const tail=[0,.488,.566,.644][j];
      const te=mid(u,1);
      const joint=at(-.15,-.025);
      joint.y=bottom(u,1+(joint.x-te.x)/chord(u)).y-.318;
      const startX=te.x-.59*chord(u);
      const endX=te.x+tail;
      const fairingHinge:HighLiftHinge={...hinge,axis:v(0,0,side),pivot:joint,angle:-side*degToRad(36),slide:v(0,0,0)};
      for(const rear of [false,true]) {
        const profile:V[][]=[];
        // Elliptical sections flatten at the upper saddle. Both halves share
        // the break plane but only the tail follows the fairing linkage.
        for(let i=0;i<=22;i++){
          const t=i/22;
          const x=rear?lerp(joint.x+.003,endX,t):lerp(startX,joint.x-.003,t);
          const along=(x-startX)/(endX-startX);
          const fullness=Math.sqrt(Math.max(.001,1-Math.pow(1-Math.min(1,along/.35),2)))
            *Math.sqrt(Math.max(.001,1-Math.pow(Math.max(0,along-.76)/.24,2)));
          const skin=bottom(u,Math.min(1,1+(x-te.x)/chord(u)));
          const yTop=skin.y+.003-.238*smoothstep(x,pin.x,endX);
          const depth=(.343+.093*smoothstep(x,joint.x,pin.x+.35))*fullness;
          const center=pin.z+hinge.slide.z*smoothstep(x,pin.x-.07,pin.x+.34);
          const y=yTop-.40*depth;
          profile.push(sample(24,t=>{
            const angle=t*2*Math.PI;
            return v(x,y+depth*Math.min(.40,.60*Math.cos(angle)),center+radius*fullness*Math.sin(angle));
          }).slice(0,-1));
        }
        // Convert longitudinal canoe sections to loft coordinates for caps.
        for(const row of profile) for(const p of row) p.set(-p.z,p.y,p.x);
        const shell=loft(profile,1);
        shell.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI/2));
        tag(shell,name+(rear?"-tail":"-nose"),"fairing",rear?fairingHinge:undefined);
        shell.userData.trackFairing=j+1;
        shell.userData.offset=shift;
        moving.push(shell);
      }
    }
  }
  // Swept volume behind the leg-door opening remains under the fixed
  // trailing-edge structure. The cylindrical centre section is unaffected.
  const backEdge=(z:number)=>{
    const u=z/(wing.semiSpanM*Math.cos(degToRad(wing.dihedralDeg)));
    const full=mid(u,1).x;
    const cove=mid(u,section(u).nose).x-.046;
    return lerp(full,cove,smoothstep(u,station(2.62),station(2.83)));
  };
  return {fixed,moving,backEdge};
}
