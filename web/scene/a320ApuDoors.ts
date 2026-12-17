import * as THREE from "three";
import {v,rod,rad,torus,shift,socketEnd,type G,type V,type ApuKit,type Hinge,type Link} from "./a320ApuKit.ts";

export function apuDoors({surface,aperture,patch,world,add}:ApuKit) {
  const opening=aperture(-.681,-.086,232,257);
  const bay=aperture(.018,1.63,213,327);
  const anchor=(x:number,a:number)=>world(surface(x,a,.003));
  const hinge=(p:V,q:V,angle:number):Hinge=>({pivot:p,axis:q.clone().sub(p).normalize(),angle:rad(angle)});
  // The pivot line passes through the bearings, inset from the two
  // corners. On the curved skin the corner chord would foul the aft lip.
  const flap=hinge(anchor(-.09,236),anchor(-.09,253),34);
  const hatch=(angle:number,turn:number)=>hinge(anchor(.019,angle),anchor(1.63,angle),turn);
  const right=hatch(213,101),left=hatch(327,-95);
  // Join outer skin and liner along the perimeter. The edges are
  // particularly visible from the side with a partly open door.
  function rim(top:G,bottom:G,nx:number,na:number){
    const p=top.getAttribute("position"),q=bottom.getAttribute("position");
    const sides:G[]=[];
    for(const [start,step,count] of [[0,1,na],[na,na+1,nx],[p.count-1,-1,na],[p.count-1-na,-na-1,nx]]) {
      const pos:number[]=[],idx:number[]=[];
      for(let j=0;j<=count;j++) {
        const i=start+j*step,k=2*j;
        pos.push(p.getX(i),p.getY(i),p.getZ(i),q.getX(i),q.getY(i),q.getZ(i));
        if(j<count) idx.push(k,k+1,k+2,k+2,k+1,k+3);
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
      g.setIndex(idx);g.computeVertexNormals();
      sides.push(g);
    }
    return sides;
  }
  const outerFlap=patch(-.675,-.094,232.3,256.7,.002);
  const innerFlap=patch(-.674,-.094,232.3,256.7,-.009);
  const flapRim=rim(outerFlap,innerFlap,16,16);
  const entry=add(outerFlap,"intake-door","skin","inlet",true);
  entry.userData.apuDoor=flap;
  const inner=add(innerFlap,"intake-liner","liner","inlet",true);
  inner.userData.apuDoor=flap;
  const edges=(x:number,to:number,a:number,b:number,h:number)=>[
    patch(x,x+.016,a,b,h,1,18),patch(to-.016,to,a,b,h,1,18),
    patch(x+.016,to-.016,a,a+.84,h,10,1),patch(x+.016,to-.016,b-.84,b,h,10,1)];
  const edging=add([...flapRim,...edges(-.672,-.096,232.5,256.5,-.012)],"flap-stiffener","alloy","inlet",true);
  edging.userData.apuDoor=flap;
  add(edges(-.689,-.078,231.7,257.3,.001),"intake-frame","dark","inlet",true);
  add([patch(-.722,-.687,232,257,.008,2,20),patch(-.744,-.721,232,257,.004,2,20)],
    "diverter","alloy","inlet",true);
  add([234,251].map(a=>rod(surface(-.09,a,.004),surface(-.09,a+4,.004),.012)),"flap-hinges","steel","inlet",true);

  const base=surface(-.177,236,-.34),tip=surface(-.429,236,-.027);
  const along=(f:number)=>base.clone().lerp(tip,f);
  const link=(g:G[],role:string,finish:string,rod:boolean)=>{
    const part=add(g,role,finish,"inlet",true);
    const connection:Link={base:world(base),tip:world(tip),rod,hinge:flap};
    part.userData.apuLink=connection;
  };
  link([rod(base,along(.8),.025),rod(along(.05),along(.28),.035),
    rod(along(.75),along(.84),.03)],"flap-actuator","iron",false);
  link([rod(along(.23),tip,.011),rod(along(.92),tip,.017)],"flap-piston","steel",true);
  const knuckle=add([rod(shift(tip,0,-.013,.024),shift(tip,0,.013,-.024),.017),
    rod(tip,surface(-.43,236,-.01),.025)],"flap-eye","alloy","inlet",true);
  knuckle.userData.apuDoor=flap;
  add([rod(shift(base,0,-.016,.031),shift(base,0,.016,-.031),.02),rod(base,surface(-.179,231,-.018),.013)],
    "flap-clevis","alloy","inlet",true);

  // The intake throat joins the exact first ring of the diffuser. Its
  // aft elbow is installed on the starboard access door, not on the flap.
  const path=new THREE.CatmullRomCurve3([v(-.282,-.675,-.432),v(-.169,-.605,-.399),
    v(-.08,-.568,-.378),v(-.029,-.558,-.371),v(.022,-.558,-.371)]);
  const n=40,tube=new THREE.TubeGeometry(path,15,.139,n,false);
  const duct=add(tube,"intake-duct","iron","inlet");
  const attr=duct.getAttribute("position");
  const corners=[[-.666,232.7],[-.098,232.7],[-.098,256.3],[-.666,256.3]];
  const rect=Array.from({length:n},(_,i)=>{
    const k=Math.floor(i*4/n),u=i*4/n-k,a=corners[k],b=corners[(k+1)%4];
    return world(surface(THREE.MathUtils.lerp(a[0],b[0],u),THREE.MathUtils.lerp(a[1],b[1],u),-.018));
  });
  const sample=(j:number)=>v(0).fromBufferAttribute(attr,(j+2*n)%n);
  let cost=Infinity,start=0,sign=1;
  for(let i=0;i<n;i++) for(const s of [-1,1]){
    const sum=rect.reduce((d,p,k)=>d+p.distanceToSquared(sample(i+k*s)),0);
    if(sum<cost) {cost=sum;start=i;sign=s;}
  }
  const pos:number[]=[],idx:number[]=[];
  for(let i=0;i<=n;i++)pos.push(...rect[i%n].toArray());
  for(let i=0;i<=n;i++){
    pos.push(...sample(start+sign*i).toArray());
    if(i<n)idx.push(i,i+n+1,i+1,i+1,i+n+1,i+n+2);
  }
  const throat=new THREE.BufferGeometry();
  throat.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  throat.setIndex(idx);throat.computeVertexNormals();
  // Already in aircraft coordinates, sharing the transformed mouth ring.
  throat.userData.transitionRingVertices=n+1;
  add(throat,"intake-throat","dark","inlet",true,true);
  const sealPoint=(offset:number)=>socketEnd.clone().addScaledVector(socketEnd.clone().setX(0).normalize(),offset);
  const elbow=add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(.023,-.558,-.371),v(.093,-.558,-.371),v(.222,-.534,-.376),v(.566,-.473,-.396),
    v(.722,-.441,-.376),v(.828,-.388,-.324),sealPoint(.069),socketEnd]),40,.126,n,false),
    "diffuser-elbow","alloy","duct");
  elbow.userData.apuHatch=right;
  const seals=add([torus(.033,.132,.011,-.558,-.371),torus(.281,.126,.009,-.524,-.381),
    torus(.545,.126,.009,-.479,-.398),rod(sealPoint(.021),socketEnd,.137,.137,40,true)],
    "duct-seals","dark","duct");
  seals.userData.apuHatch=right;
  const hangers=add([.24,.57].flatMap((x,i)=>{
    const p=v(x,i?-.47:-.532,i?-.396:-.377);
    return [rod(shift(p,0,-.083,-.076),surface(x,233,-.041),.015),
      rod(shift(p,0,-.113,.02),surface(x,252,-.045),.015)];
  }),"duct-brackets","iron","duct");
  hangers.userData.apuHatch=right;

  const frame:G[]=[];
  for(const [a,b,door,id] of [[213,270,right,"316AR"],[270,327,left,"315AL"]] as const){
    const mount=(g:G|G[],role:string,finish:string)=>{
      const part=add(g,role,finish,"door",true);
      Object.assign(part.userData,{apuHatch:door,accessId:id});
    };
    const outer=patch(.026,1.62,a+.32,b-.32,.001,26,32);
    const inner=patch(.032,1.616,a+.47,b-.47,-.012,26,32);
    const rails=[...rim(outer,inner,26,32),...edges(.036,1.611,a+.65,b-.65,-.027)];
    mount(outer,"access-"+id,"skin");
    mount(inner,"door-blanket","blanket");
    for(const x of [.372,.738,1.19]) rails.push(patch(x-.012,x+.012,a+1,b-1,-.027,1,24));
    mount(rails,"door-ribs","alloy");
    const latchAngle=id==="316AR"?266:270.9;
    const locks=[.15,.501,.939,1.434];
    mount(locks.map(x=>patch(x-.047,x+.047,latchAngle,latchAngle+3.1,.003,2,4)),"flush-latches","iron");
    mount(locks.flatMap(x=>[patch(x-.039,x+.019,latchAngle+.4,latchAngle+2.7,.004,2,4),
      patch(x+.026,x+.039,latchAngle+.5,latchAngle+2.6,.005,1,3)]),"latch-levers","steel");
    const edge=id==="316AR"?a:b;
    frame.push(...[.15,.742,1.382].map(x=>rod(surface(x-.068,edge,.004),surface(x+.068,edge,.004),.012)));
    frame.push(patch(.014,1.633,edge-.58,edge+.58,-.001,26,2));
    frame.push(patch(.003,.032,a,b,-.002,2,28),patch(1.616,1.645,a,b,-.002,2,28));
  }
  add(frame,"access-frames","iron","bay",true);
  const point=world(surface(-.387,244.5));
  const outward=world(surface(-.387,244.5,.1)).sub(point).normalize();
  return {openings:[opening,bay],intake:{point,outward}};
}
