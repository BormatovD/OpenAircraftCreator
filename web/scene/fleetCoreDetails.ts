import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { airfoilRow } from "./airfoilRow.ts";
import { nacelleShell } from "./fleetEngine.ts";
import type { EnginePiece, NacelleStyle } from "./shapes.ts";

// Use the same planes as engineCutaway. Section thickness, guide spacing
// and flange fasteners are illustrative, not manufacturer part counts.
export function fleetCoreDetails(style:NacelleStyle, pieces:EnginePiece[], L:number, rc:number, R:number) {
  const rb=style==="rb211", leap=style==="leap1a"||style==="leap1b";
  for(const {geometry:g,tone} of pieces){
    const row=/^(lp|ip|hp)-(compressor|stator|turbine-rotor|turbine-guide)$/.exec(g.name);
    if(row)g.userData.engineUnit=row[1]+(row[2].startsWith("turbine")?"t":"c");
    if(tone==="fanBlade"||tone==="fanSpinner"||g.name.startsWith("leap1a-fan-"))g.userData.engineUnit="fan";
    if(g.name.startsWith("CFM56-7B-"))g.userData.engineUnit=g.name.includes("SAC")?"chamber":"nozzle";
    if(g.name.startsWith("combustor-"))g.userData.engineUnit="chamber";
    if(!g.userData.leapFinish)g.userData.apuFinish ??=
      tone==="fanSpinner"?"dark":tone==="fanBlade"?(leap?"iron":"steel"):
      tone==="detailFuel"?"brass":tone==="hot"?"hot":tone==="stator"?"iron":
      g.name.includes("turbine")?"hot":tone==="detailDark"?"dark":"steel";
  }
  function add(g:THREE.BufferGeometry,unit:string,label:string,finish:string,offset:number){
    g.name=style+"-"+unit+"-"+label;
    g.userData={engineUnit:unit,apuFinish:finish};
    pieces.push({geometry:g,spin:null,tone:"detailSteel",offset:new THREE.Vector3(offset,0,0)});
  }
  if(style!=="leap1a"){
    const inner=Math.max(rc*1.08,.54*R);
    const outer=R*.992;
    add(airfoilRow(rb?36:leap?44:40,.248*L,.086*L,inner,outer,false,true),"fan","outlet-guides","alloy",-.82);
    add(nacelleShell([[.193*L,inner*.94],[.205*L,inner],[.298*L,inner],[.30*L,inner*.98],
      [.21*L,inner*.98],[.193*L,inner*.94]],1,1),"fan","splitter","iron",-.82);
    add(nacelleShell([[.194*L,outer],[.194*L,R*1.012],[.302*L,R*1.012],[.302*L,outer],
      [.194*L,outer]],1,1,.75*Math.PI,1.5*Math.PI),"fan","guide-case","steel",-.82);
  }
  if(leap || style==="cfm3b2" || style==="cfm5b"){
    const count=leap?(style==="leap1a"?19:18):20;
    const rad=leap ? .94:.87;
    const feeds:THREE.BufferGeometry[]=[];
    const manifold=new THREE.TorusGeometry(rad*rc,.013*rc,8,96)
      .rotateY(Math.PI/2).translate(.54*L,0,0);
    for(const z of leap?[-.04,.04]:[0]){
      for(let i=0;i<count;i++){
        const angle=(2*i+(style==="leap1b"?1:0))*Math.PI/count;
        const tube=leap ? .046:.28;
        feeds.push(new THREE.CylinderGeometry(.018*rc,.019*rc,tube*rc,10)
          .translate(.54*L,(rad-tube/2)*rc,z*rc).rotateX(angle));
        feeds.push(new THREE.CylinderGeometry(.029*rc,.029*rc,.023*rc,6)
          .translate(.54*L,(rad-.033)*rc,z*rc).rotateX(angle));
      }
    }
    add(manifold,"chamber","fuel-ring","brass",.25);
    add(mergeGeometries(feeds)!,"chamber","fuel-unions","steel",.25);
    for(const g of feeds)g.dispose();
  }
  const split=rb ? .36:.30;
  const modules:[string,number,number,number,number,number][]=[
    [rb?"ipc":"lpc",.20,split,1.045,.90,-.6],
    ["hpc",split+.02,.517,.88,.71,-.15],
    ["hpt",.60,rb ? .647:.675,.68,.75,.6],
    ["lpt",rb ? .695:.682,.86,.81,1.07,1.05]
  ];
  if(rb)modules.push(["ipt",.65,.687,.75,.81,.82]);
  for(const [unit,a,b,r0,r1,offset] of modules){
    const x=a*L,y=b*L,fore=r0*rc,aft=r1*rc,wall=.012*rc;
    const ring=(at:number,r:number,w:number)=>nacelleShell([[at,r-wall],[at,r+.033*rc],
      [at+w,r+.033*rc],[at+w,r-wall],[at,r-wall]],1,1,.75*Math.PI,1.5*Math.PI);
    const width=Math.min(.012*L,(y-x)*.095);
    const shell=nacelleShell([[x,fore],[y,aft],[y,aft-wall],[x,fore-wall],[x,fore]],1,1,.75*Math.PI,1.5*Math.PI);
    add(shell,unit,"case",unit.endsWith("t")?"hot":"alloy",offset);
    const flanges=[ring(x,fore,width),ring(y-width,aft,width)];
    const bolts:THREE.BufferGeometry[]=[];
    for(const [at,r] of [[x+width/2,fore],[y-width/2,aft]]){
      for(let j=0;j<28;j++){
        bolts.push(new THREE.CylinderGeometry(.012*rc,.012*rc,width+.012*rc,6)
          .rotateZ(Math.PI/2).translate(at,r+.017*rc,0).rotateX(Math.PI*(.75+1.5*(j+.5)/28)));
      }
    }
    add(mergeGeometries(flanges)!,unit,"joints","iron",offset);
    add(mergeGeometries(bolts)!,unit,"fasteners","steel",offset);
    for(const g of [...bolts,...flanges])g.dispose();
  }
}
