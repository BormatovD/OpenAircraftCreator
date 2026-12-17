import * as THREE from "three";
import {fuselageHalfWidthAt,type FuselageShape} from "./shapes.ts";
import {around,box,collar,pipe,ring,rod,shell,shift,torus,v,type ApuKit,type G} from "./a320ApuKit.ts";

export function apuBay(f:FuselageShape,{add,world,surface}:ApuKit){
  // Firewalls are fitted to the varying cross section and have open
  // penetrations for the inlet and exhaust. Coordinates relative to FR80.
  const ceiling=.409;
  for(const aft of [false,true]){
    const x=aft?1.647:.003;
    const floor=surface(x,270,.0).y+.033;
    const section=new THREE.Shape(),hole=new THREE.Path();
    const half=(h:number)=>{
      const p=world(v(x,h));
      return fuselageHalfWidthAt(f,p.x,p.y)*3.95/f.widthM-.033;
    };
    section.moveTo(-half(ceiling),ceiling);
    for(let i=1;i<=38;i++){
      const y=THREE.MathUtils.lerp(ceiling,floor,i/38);
      section.lineTo(-half(y),y);
    }
    for(let i=0;i<=38;i++){
      const y=THREE.MathUtils.lerp(floor,ceiling,i/38);
      section.lineTo(half(y),y);
    }
    section.closePath();
    const [cy,cz,r]=aft?[.029,0,.235]:[-.558,-.371,.144];
    hole.absarc(cz,cy,r,0,Math.PI*2,true);
    section.holes.push(hole);
    const panel=new THREE.ExtrudeGeometry(section,{depth:.012,bevelEnabled:false,curveSegments:32});
    panel.rotateY(-Math.PI/2).translate(x+.006,0,0);
    add(panel,aft?"aft-firewall":"front-firewall","liner","bay");
    add([torus(x,r+.005,.012,cy,cz),...around(12,a=>rod(ring(x-.011,r+.028,a,cy,cz),ring(x+.011,r+.028,a,cy,cz),.006,.006,6))],
      "firewall-rim","iron","bay");
  }
  add([box(v(.83,ceiling+.017),1.655,.034,.91),...[-.416,.416].map(z=>box(v(.828,ceiling-.015,z),1.621,.035,.038))],
    "ceiling","liner","bay");
  add([.13,.53,1.09,1.526].map(x=>box(v(x,.395),.039,.028,.844)),"ceiling-frames","iron","bay");
  const mounts:[THREE.Vector3,THREE.Vector3[]][]=[
    [v(.475,.271,.161),[v(.146,.373,.338),v(.543,.373,.275),v(.141,.373,.051)]],
    [v(.475,.271,-.161),[v(.146,.373,-.313),v(.526,.373,-.296)]],
    [v(1.256,.336,0),[v(1.099,.373,-.275),v(1.51,.373,.249)]],
  ];
  const feet:G[]=[],rings:G[]=[],fixings:G[]=[];
  for(const [i,[p,anchors]] of mounts.entries()){
    feet.push(rod(shift(p,0,-.099),p,.051,.035),
      rod(shift(p,0,-.031),shift(p,0,-.023),.054),rod(shift(p,0,.003),shift(p,0,.012),.049));
    rings.push(rod(shift(p,0,-.023),p,.047));
    for(const q of anchors) {
      const along=(f:number)=>p.clone().lerp(q,f);
      const g=add(rod(p,q,.009),"mount","steel","support");
      g.userData.apuMount=i;
      feet.push(box(shift(q,0,.009),.043,.051,.049),rod(p,along(.16),.017,.014),rod(along(.84),q,.014,.017));
      fixings.push(rod(along(.16),along(.235),.013,.013,6),rod(along(.785),along(.84),.013,.013,6),
        rod(shift(q,0,0,-.031),shift(q,0,0,.031),.009,.009,6));
    }
  }
  add(feet,"anchor-fittings","alloy","support");
  add(fixings,"rod-adjusters","iron","support");
  add(rings,"isolators","dark","support");
  // Fire bottle ahead of the front firewall, separately supported.
  add([new THREE.SphereGeometry(.118,32,20).translate(-.153,.209,.324),
    rod(v(-.152,.206,.385),v(-.153,.21,.478),.035)],"fire-bottle","steel","bay");
  add([torus(-.14,.118,.008,.209,.324),box(v(-.043,.215,.324),.09,.135,.134),
    pipe([v(-.153,.21,.478),v(-.12,.132,.512),v(.009,.081,.504)],.008)],"bottle-cradle","iron","bay");
}

export function apuExhaust({add,surface}:ApuKit) {
  // The sleeve and the silencer are coaxial at FR84. The gas passage is
  // continuous and open all the way to the circular lip in the tail face.
  const rise=(x:number)=>.029+(x-1.65)*(.2495-.029)/1.168;
  const corrugation=Array.from({length:41},(_,i)=>[1.507+i*.0033,.19+.011*(1-Math.cos(i*Math.PI/2)),.026*i/40]);
  add(shell(corrugation),"flex-joint","iron","silencer");
  add(shell([[1.487,.18],[1.505,.179],[1.65,.18,.029],[1.79,.188,rise(1.79)],
    [2.41,.2,rise(2.41)],[2.719,.206,rise(2.719)]]),
    "exhaust-duct","soot","silencer");
  add(shell([[1.65,.185,.029],[1.688,.251,rise(1.688)],[1.738,.274,rise(1.738)],
    [2.458,.276,rise(2.458)],[2.636,.238,rise(2.636)],[2.748,.215,rise(2.748)]]),"muffler","blanket","silencer");
  const straps:G[]=[],pylons:G[]=[];
  for(const x of [1.737,1.93,2.185,2.443]){
    straps.push(collar(x,.276,.021,.006,rise(x)));
    if(x===1.93||x===2.443) {
      for(const s of [-1,1]){
        const upper=surface(x,s===1?52:128,-.045);
        const foot=v(x,rise(x)+.204,s*.187);
        pylons.push(rod(foot,upper,.013),box(foot,.055,.04,.05),box(upper,.087,.033,.081));
      }
    }
  }
  add(straps,"muffler-straps","steel","silencer");
  add(pylons,"muffler-supports","alloy","silencer");
  add(shell([[2.718,.2055,rise(2.718)],[2.785,.208,.243],[2.816,.209,.2495],[2.824,.218,.2495],
    [2.824,.23,.2495],[2.811,.237,.2495],[2.767,.234,.24]],96),"exhaust-outlet","hot","outlet",true);
  const c=.2495,pos:number[]=[],idx:number[]=[];
  for(let i=0;i<=144;i++){
    const a=2*Math.PI*i/144;
    const edge=surface(2.818,i*360/144);
    pos.push(2.818,edge.y,edge.z,2.818,c+.23*Math.sin(a),.23*Math.cos(a));
    const j=2*i;
    if(i<144) idx.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  const face=new THREE.BufferGeometry();
  face.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  face.setIndex(idx);face.computeVertexNormals();
  add(face,"tail-face","iron","outlet",true);
  add([torus(2.818,.235,.005,c),torus(2.819,.28,.002,c),
    ...around(24,a=>rod(ring(2.817,.261,a,c),ring(2.823,.261,a,c),.0045,.0045,8))],"outlet-ring","steel","outlet",true);
}
