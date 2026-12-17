import * as THREE from "three";
import { socketEnd,type V,around,box,collar,pipe,ring,rod,shell,shift,shaft,torus,v,type ApuKit,type G } from "./a320ApuKit.ts";
import { a320ApuRotor } from "./a320ApuRotor.ts";

// A cylindrical plenum intersected by a radial socket. For each axial
// station wrap around the long arc between the two edges of the port.
// The same points start the socket wall, leaving the passage open.
function plenum(){
  const direction=socketEnd.clone().setX(0).normalize(),angle=Math.atan2(direction.z,direction.y);
  const x=socketEnd.x,r=.083,walls:G[]=[];
  const point=(u:number,d:number,t:number)=>v(x+u,d*direction.y-t*direction.z,d*direction.z+t*direction.y);
  const build=(rows:number,cols:number,at:(i:number,j:number)=>V)=>{
    const pos:number[]=[],idx:number[]=[];
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++){
      pos.push(...at(i,j).toArray());
      const a=i*(cols+1)+j,b=a+cols+1;
      if(i<rows && j<cols) idx.push(a,a+1,b,b,a+1,b+1);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geometry.setIndex(idx);geometry.computeVertexNormals();
    return geometry;
  };
  const n=24;
  for(const radius of [.25,.236]){
    walls.push(build(n,64,(i,j)=>{
      const a=i*Math.PI/n,lim=Math.asin(r*Math.sin(a)/radius);
      return ring(x-r*Math.cos(a),radius,angle+lim+(2*Math.PI-2*lim)*j/64);
    }));
  }
  const socket=build(4,n*2,(i,j)=>{
    const a=j*Math.PI/n;
    const [radius,d]=[[r,.236],[r,.25],[.1,.287],[.116,.315],[.126,Math.hypot(socketEnd.y,socketEnd.z)]][i];
    const t=radius*Math.sin(a);
    return point(-radius*Math.cos(a),i<=1?Math.sqrt(d*d-t*t):d,t);
  });
  const rim=rod(socketEnd.clone().addScaledVector(direction,-.011),socketEnd,.137,.137,48,true);
  walls.push(shell([[.739,.215],[.762,.238],[x-r,.25]]),
    shell([[x+r,.25],[.97,.241],[.997,.222],[.995,.208],[.96,.228],[x+r,.236]]),
    shell([[x-r,.236],[.74,.203],[.739,.215]]));
  return {walls,socket:[socket,rim]};
}

// 131-9A longitudinal order from the Honeywell CLEEN cutaway and ATA 49.
// Accessories are illustrative envelopes. No serial-specific castings.
export function apuUnit({add,origin}:ApuKit) {
  for(const g of a320ApuRotor()){
    const data=g.userData;
    add(g,g.name||"rotor-part",data.apuFinish,"core");
    if(data.apuRotor) data.apuOrigin=origin;
  }
  add(shell([[.547,.174],[.562,.238],[.571,.269],[.587,.284],[.62,.293],[.671,.29],
    [.704,.269],[.735,.218],[.766,.211],[.766,.196],[.731,.198],[.683,.258],
    [.633,.279],[.596,.265],[.573,.227],[.56,.171],[.547,.174]]),"load-scroll","alloy","compressors");
  const {walls,socket}=plenum();
  add(walls,"inlet-plenum","iron","compressors");
  add(socket,"inlet-socket","alloy","compressors");
  add(shell([[.98,.224],[.998,.268],[1.023,.285],[1.095,.285],[1.12,.268],
    [1.12,.253],[1.088,.266],[1.027,.268],[.998,.213],[.98,.224]]),"compressor-case","alloy","compressors");
  add(shell([[1.1,.268],[1.116,.28],[1.158,.282],[1.357,.268],[1.398,.25],[1.447,.214],
    [1.487,.19],[1.506,.19],[1.506,.178],[1.487,.178],[1.429,.204],[1.38,.246],
    [1.152,.267],[1.1,.253],[1.1,.268]]),"turbine-case","hot","case");
  add([collar(1.153,.28,.016,.004),collar(1.35,.266,.018,.005),
    ...around(14,a=>rod(ring(1.16,.282,a),ring(1.35,.269,a),.0035,.0035,8))],"jacket-lacing","iron","case");
  const fasteners:G[]=[],bands:G[]=[];
  for(const [x,r,n] of [[.574,.274,20],[.694,.275,20],[.761,.237,16],[.973,.238,16],
    [1.023,.285,20],[1.116,.28,24],[1.402,.247,20],[1.487,.19,16]]){
    bands.push(collar(x,r,.021,.015),torus(x,r+.015,.0025));
    fasteners.push(...around(n,a=>rod(ring(x-.016,r+.008,a),ring(x+.016,r+.008,a),.0055,.0055,6)));
  }
  add(bands,"case-flanges","steel","case");add(fasteners,"case-bolts","iron","case");
  const injectors:G[]=[],feeds:G[]=[];
  for(let i=0;i<8;i++){
    const a=2*Math.PI*(i+.5)/8;
    injectors.push(rod(ring(1.318,.265,a),ring(1.318,.307,a),.019,.013,8),
      rod(ring(1.318,.29,a),ring(1.318,.302,a),.018,.018,6));
    feeds.push(pipe([ring(1.318,.306,a),ring(1.302,.316,a),ring(1.244,.312,a),ring(1.221,.306,a)],.005,10));
  }
  add(injectors,"hot-case-fittings","brass","case");
  add([torus(1.221,.306,.006),...feeds],"case-manifold","steel","case");

  // Front accessory drive and the lower sump form a single installation.
  add([box(v(.485,-.014),.157,.445,.501,.064),box(v(.485,-.215),.175,.152,.39,.042),
    shaft(.405,.579,.223),box(v(.47,.1),.124,.244,.403,.063)],"accessory-gearbox","alloy","gear");
  add([box(v(.484,-.235),.181,.027,.399),box(v(.476,-.287),.15,.023,.31),
    ...[-1,1].flatMap(sign=>Array.from({length:6},(_,i)=>
      rod(v(.409,-.22+i*.069,sign*.206),v(.559,-.15+i*.06,sign*.214),.008,.008,8)))],
    "casting-webs","iron","gear");
  const genY=-.045,genZ=.101;
  add([shaft(.101,.389,.122,genY,genZ),shaft(.082,.131,.111,genY,genZ),
    shaft(.38,.433,.138,genY,genZ),box(v(.271,.072,.15),.143,.075,.105,.012)],"generator","iron","generator");
  const fins=around(32,a=>rod(ring(.13,.122,a,genY,genZ),ring(.34,.122,a,genY,genZ),.004,.004,6));
  for(const x of [.121,.154,.323,.346,.377]) fins.push(collar(x,.121,.011,.007,genY,genZ));
  add([...fins,...around(12,a=>rod(ring(.372,.131,a,genY,genZ),ring(.402,.131,a,genY,genZ),.006,.006,6)),
    shaft(.076,.085,.081,genY,genZ),shaft(.069,.077,.034,genY,genZ)],"generator-fins","steel","generator");
  add([torus(.123,.127,.004,genY,genZ),torus(.343,.127,.004,genY,genZ),box(v(.264,.111,.149),.115,.008,.088),
    ...around(10,a=>rod(ring(.076,.096,a,genY,genZ),ring(.09,.096,a,genY,genZ),.006,.006,6))],"generator-seals","dark","generator");
  // Separate electric starter, gearbox-driven fan and lower service pads.
  add([shaft(.201,.416,.072,.117,-.098),shaft(.164,.212,.060,.117,-.098),shaft(.177,.37,.025,.173,-.146),
    shaft(.351,.415,.088,.117,-.098),box(v(.224,.175,-.093),.063,.055,.058)],"starter","iron","accessory");
  add([collar(.208,.071,.02,.004,.117,-.098),collar(.34,.071,.017,.007,.117,-.098),
    shaft(.161,.173,.044,.117,-.098)],"starter-rings","steel","accessory");
  add([shaft(.321,.434,.084,.144,.082),torus(.321,.071,.012,.144,.082),
    pipe([v(.352,.187,.063),v(.36,.245,-.022),v(.373,.214,-.18),v(.374,.136,-.254)],.049)],
    "cooling-fan","alloy","accessory");
  add(around(10,a=>rod(ring(.317,.01,a,.144,.082),ring(.317,.066,a+.24,.144,.082),.004,.003,6)),
    "fan-grille","dark","accessory");
  add([box(v(.321,-.084,-.127),.187,.154,.177,.019),shaft(.185,.28,.061,-.078,-.127),
    shaft(.173,.202,.045,-.078,-.127),shaft(.236,.416,.047,-.209,-.119),
    box(v(.347,-.199,-.026),.089,.082,.09)],"fuel-accessory","alloy","accessory");
  add([shaft(.207,.237,.066,-.078,-.127),shaft(.252,.269,.051,-.209,-.119),
    shaft(.358,.376,.052,-.209,-.119),shaft(.181,.2,.04,-.078,-.127,8),
    rod(v(.315,-.081,-.195),v(.315,-.081,-.252),.033,.033,8)],"filters","brass","accessory");
  add([box(v(.451,-.01,-.306),.25,.285,.106,.017),box(v(.45,.123,-.298),.269,.044,.115),
    box(v(.451,-.149,-.302),.267,.037,.113),box(v(.46,-.051,.275),.171,.21,.068,.017)],"oil-accessory","iron","accessory");
  add(Array.from({length:22},(_,i)=>box(v(.451,-.127+i*.0109,-.363),.222,.0036,.012,.001)),
    "cooler-fins","steel","accessory");
  // Bleed outlet from the load compressor volute. Its run is offset from
  // the suspension points and from the starter and generator.
  add([pipe([v(.651,.11,.217),v(.64,.165,.31),v(.606,.167,.388),v(.523,.174,.428),
    v(.35,.182,.428),v(.17,.18,.414),v(.017,.16,.413)],.058,32),
    collar(.373,.058,.094,.021,.182,.428),collar(.154,.058,.069,.013,.18,.417),
    collar(.029,.057,.02,.012,.162,.413)],"bleed-line","steel","line");
  add([rod(v(.369,.195,.433),v(.369,.285,.433),.038),box(v(.369,.296,.433),.123,.059,.087),
    torus(.222,.059,.005,.181,.421),torus(.452,.06,.006,.178,.427)],"bleed-valve","iron","line");
  const routes=[
    [v(.284,-.15,-.188),v(.315,-.235,-.227),v(.531,-.29,-.19),v(.699,-.327,-.119),v(.827,-.318,-.021),v(1.052,-.323,-.074),v(1.221,-.283,-.117)],
    [v(.239,-.095,-.177),v(.199,-.16,-.242),v(.204,-.2,-.34),v(.376,-.185,-.332),v(.389,-.15,-.313)],
    [v(.266,-.194,-.127),v(.217,-.257,-.167),v(.178,-.28,-.087),v(.192,-.248,.092),v(.226,-.168,.116)],
    [v(.53,.139,-.308),v(.59,.19,-.316),v(.698,.228,-.252),v(.736,.245,-.138),v(.788,.226,-.094)],
    [v(.46,-.178,.18),v(.5,-.233,.256),v(.681,-.249,.243),v(.718,-.205,.139)],
  ];
  add(routes.map(p=>pipe(p,.008)),"accessory-pipes","steel","line");
  add(routes.flatMap(p=>[0,p.length-2].map(i=>rod(p[i],p[i].clone().lerp(p[i+1],.26),.013,.013,6))),
    "pipe-unions","brass","line");
  add([shaft(.008,.04,.021,.19,-.29,12),collar(.037,.021,.01,.004,.19,-.29),
    box(v(.023,.19,.228),.028,.051,.094),...[-1,0,1].map(s=>shaft(.035,.05,.011,.19,.228+s*.019,12)),
    ...[-1,0,1].map(s=>rod(v(.263,.11,.161+s*.015),v(.263,.127,.161+s*.015),.013,.013,8))],
    "loom-connectors","iron","line");
  add([pipe([v(.196,.181,-.145),v(.142,.217,-.152),v(.081,.193,-.263),v(.014,.19,-.29)],.014),
    ...[-1,0,1].map(s=>pipe([v(.26,.096,.159+s*.015),v(.23,.175,.203+s*.019),v(.135,.225,.225+s*.02),
      v(.014,.19,.228+s*.019)],.008))],"cable-looms","dark","line");
}
