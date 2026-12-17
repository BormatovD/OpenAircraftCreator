import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type {AircraftDefinition} from "../../src/definition.ts";
import {fuselageHalfWidthAt} from "./shapes.ts";
import {band,cutProfiles,doorPlan,inset,rounded,sheet,subdivide,v,type Door,type G,type Outline,type Surface} from "./a320DoorProfiles.ts";
import type {Carrier,DoorPanel} from "./a320DoorMotion.ts";
import {doorTrim} from "./a320DoorTrim.ts";
import {holdInterior} from "./a320Hold.ts";

const round=(p:THREE.Vector3,w:number,h:number,d:number,r=.008)=>
  new RoundedBoxGeometry(w,h,d,1,r).translate(p.x,p.y,p.z);
function tube(a:THREE.Vector3,b:THREE.Vector3,r:number,n=16){
  const center=a.clone().lerp(b,.5),dir=b.clone().sub(a);
  return new THREE.CylinderGeometry(r,r,dir.length(),n)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0,1),dir.normalize()))
    .translate(center.x,center.y,center.z);
}

function buildDoor(def:AircraftDefinition,door:Door){
  const {side,cx,cy,cargo,kind,width,height,sill,travel}=door;
  const exit=travel.startsWith("remove-")||travel==="hinge-up"&&!cargo;
  const original=def.id==="a320neo";
  const scaleY=original?1:height/(exit?1.194:1.98);
  const scaleX=original?1:width/(exit?.594:1.01);
  const aft=kind==="rear",bulk=kind==="bulk";
  const f=def.fuselage,rows=subdivide(door.outline);
  const surface=(inset:number):Surface=>(x,y)=>side*(fuselageHalfWidthAt(f,x,y)-inset);
  const outer=surface(-.0008),inside=surface(cargo ? .092 :exit ? .146 :.157);
  const batches=new Map<string,{panel:DoorPanel,roles:Set<string>,parts:G[]}>();
  let carrier:Carrier|undefined;
  const add=(parts:G[],finish:string,role:string,action:DoorPanel["action"]="leaf")=>{
    const key=action+"-"+finish;
    if(!batches.has(key))batches.set(key,{panel:{door,action,finish},roles:new Set(),parts:[]});
    const batch=batches.get(key)!;
    batch.roles.add(role);
    batch.parts.push(...parts);
  };
  const stationary=(parts:G[],finish:string,role:string)=>add(parts,finish,role,"fixed");
  const trim=(x:number,y:number,w:number,h:number,r:number,d:number)=>
    sheet(rounded(x,y,w,h,r),surface(d),side,undefined,4);
  function decal(name:string,x:number,y:number,w:number,h:number,depth:number,reverse=false){
    const patch=sheet(subdivide([[y-h/2,x-w/2,x+w/2],[y+h/2,x-w/2,x+w/2]],.025),surface(depth),side,undefined,6);
    const uv=patch.getAttribute("uv");
    if((side===-1)!==reverse) for(let i=0;i<uv.count;i++) uv.setX(i,1-uv.getX(i));
    add([patch],"print-"+name,"stencil");
  }
  // The trace is the outside seam, not the much smaller clear opening.
  const face=inset(rows,.005),flange=inset(rows,.007);
  const inner=inset(rows,cargo ? .026 :exit ? .014 :.057,cargo ? .026 :exit ? .015 :.048);
  const rim=surface(.015);
  const paint=sheet(face,outer,side,f,cargo?18:10);
  const liner=sheet(inner,inside,side,undefined,cargo?16:9);
  add([paint],"skin","outer-panel");
  add([liner],cargo?"warm":"ivory","lining");
  add([band(face,outer,flange,rim)],"shadow","seal");
  add([band(flange,rim,inner,inside)],"trim","leaf-edge");
  const gasket=inset(rows,-.006);
  const reveal=inset(rows,exit||bulk?-.009:cargo ? .016 :.024,exit||bulk?-.009:.018);
  const innerDepth=cargo ? .127 :.184;
  stationary([band(gasket,surface(-.002),rows,surface(.004)),
    band(rows,surface(.004),rows,surface(.034))],"shadow","frame-seal");
  stationary([band(rows,surface(.034),reveal,surface(innerDepth))],"warm","jamb");
  stationary([band(reveal,surface(innerDepth),inset(rows,-.045),surface(innerDepth-.013))],"ivory","surround");
  if(!cargo){
    const portX=cx+(exit?(kind==="first"?-.004:-.002):-.115);
    const portY=exit?cy+.181*scaleY:sill+1.4*scaleY;
    const w=exit ? .186 :.128,h=exit ? .34*scaleY :.18;
    const port=(gap:number):Outline=>{
      if(exit) return rounded(portX,portY,w+2*gap,h+2*gap,w/2+gap);
      return Array.from({length:25},(_,i)=>{
        const a=i*Math.PI/24,dx=Math.sin(a)*(w/2+gap);
        return [portY-Math.cos(a)*(h/2+gap),portX-dx,portX+dx];
      });
    };
    const bore=port(0),recess=exit ? .031 :0;
    cutProfiles(paint,[{side,rows:bore}]);
    cutProfiles(liner,[{side,rows:port(recess)}]);
    add([band(port(.014),surface(-.002),port(.006),surface(-.004))],"steel","port-surround");
    add([band(port(.006),surface(-.004),bore,surface(.008)),
      band(bore,surface(.008),bore,surface(.036))],"black","pane-seal");
    add([band(bore,surface(.036),port(recess),inside)],"ivory","window-reveal");
    if(exit) add([band(port(.031),inside,port(.047),surface(.152))],"warm","window-lip");
    add([sheet(bore,surface(.012),side,undefined,6)],"glass","glazing");
    doorTrim(exit,aft,side,cx,cy,inside,add,scaleX,scaleY);
    if(exit){
      add([trim(cx,cy+.456*scaleY,.168,.082,.014,-.002)],"shadow","release-recess");
      add([trim(cx,cy+.456*scaleY,.157,.071,.011,-.004)],"red","release-cover");
      decal("push",cx,cy+.456*scaleY,.135,.051,-.006);
      decal("exit",cx,cy+.446*scaleY,.164,.062,.183,true);
      if(travel==="hinge-up"){
        const hinge=door.pivot;
        for(const x of [cx-width*.29,cx+width*.29]){
          const at=hinge.clone().setX(x);
          stationary([tube(at.clone().add(v(-.067)),at.clone().add(v(.067)),.019)],"steel","upper-hinge-pin");
          add([tube(at,v(x,sill+height-.103,inside(x,sill+height-.103)),.020)],"trim","upper-hinge-arm");
        }
      }
    }else{
      if(travel==="plug-swing"){
        for(const y of [sill+.27*height,sill+.73*height]){
          const at=door.pivot.clone().setY(y);
          stationary([tube(at.clone().add(v(0,-.055)),at.clone().add(v(0,.055)),.022)],"steel","jamb-hinge-pin");
          add([tube(at,v(at.x+(at.x>cx?-.17:.17),y,inside(at.x,y)),.025)],"trim","jamb-hinge-arm");
        }
      } else if(travel==="hinge-down"){
        for(const x of [cx-width*.29,cx+width*.29]){
          const at=door.pivot.clone().setX(x);
          stationary([tube(at.clone().add(v(-.067)),at.clone().add(v(.067)),.019)],"steel","lower-hinge-pin");
          add([tube(at,v(x,sill+.103,inside(x,sill+.103)),.020)],"trim","lower-hinge-arm");
        }
      } else {
        // The fixed post and the door pin are separated by a rigid carrier.
        // A vertical bearing in the door takes the short lifting stroke.
        const y=sill+.922*scaleY,x0=cx-width/2,ax=x0+.219*scaleX,bx=cx+(aft ? .422 : .363)*scaleX;
        const base=v(ax,y,inside(ax,y)-side*.104),end=v(bx,y,inside(bx,y)-side*.084);
        const along=end.clone().sub(base);
        const reach=(aft ? .927 : .978)*scaleX;
        const sweep=Math.acos(THREE.MathUtils.clamp((along.x-reach)/along.length(),-1,1))-Math.atan2(side*along.z,along.x);
        carrier={base,end,sweep};
        const beam=(a:THREE.Vector3,b:THREE.Vector3,h:number,d:number,dy=0)=>{
          const center=a.clone().lerp(b,.5);
          return round(v(0),a.distanceTo(b),h,d,.014)
            .rotateY(-Math.atan2(b.z-a.z,b.x-a.x)).translate(center.x,y+dy,center.z);
        };
        const pin=(p:THREE.Vector3,h:number,r:number)=>tube(p.clone().add(v(0,-h/2)),p.clone().add(v(0,h/2)),r,24);
        const attach=v(x0-.008,y,inside(x0-.008,y)-side*.092);
        stationary([beam(attach,base,.042,.063,.131),beam(attach,base,.042,.063,-.131),pin(base,.308,.024),
          round(attach,.058,.332,.155,.014)],"trim","frame-hinge");
        stationary([pin(base,.318,.017)],"steel","post");
        add([beam(base,end,.117,.077),pin(base,.145,.061),pin(end,.145,.057)],"ivory","support-arm","arm");
        add([beam(base,end,.024,.044,.086),beam(base,end,.024,.044,-.086)],"steel","guide-links","arm");
        add([pin(end,.284,.027),round(end.clone().add(v(0,0,.068*side)),.083,.237,.054)],"trim","lift-bearing");
      }
      {
        const x=cx+.365*scaleX;
        const handleY=sill+1.297*scaleY;
        add([tube(v(x,handleY-.12,inside(x,handleY-.12)-side*.03),
          v(x,handleY+.12,inside(x,handleY+.12)-side*.03),.014)],"warm","grip");
      }
      // Door sill, wear strip and stop fittings on both jambs.
      const lip=sill-.011;
      const threshold=round(v(0),.815*scaleX,.018,.161,.004);
      const vertices=threshold.getAttribute("position");
      for(let i=0;i<vertices.count;i++){
        const x=cx+vertices.getX(i), y=lip+vertices.getY(i);
        vertices.setXYZ(i,x,y,surface(.129)(x,y)+vertices.getZ(i));
      }
      threshold.computeVertexNormals();
      stationary([threshold],"steel","threshold");
      const pads:G[]=[],pins:G[]=[];
      for(let i=0;i<6;i++)for(const s of [-1,1]){
        const y=sill+(.185+i*.319)*scaleY;
        const row=rows.reduce((a,b)=>Math.abs(a[0]-y)<Math.abs(b[0]-y)?a:b);
        const x=row[s===1?2:1]-s*.006,z=surface(.116)(x,y);
        pads.push(round(v(x,y,z),.015,.049,.048,.005));
        pins.push(tube(v(x,y,z),v(x-s*.014,y,z),.011,12));
      }
      stationary(pads,"trim","stop-pads");stationary(pins,"steel","stop-rollers");
      const hx=cx+.135*scaleX,hy=sill+1.06*scaleY;
      add([trim(hx,hy,.328,.085,.029,-.002)],"shadow","handle-well");
      add([trim(hx-.036,hy,.238,.069,.021,-.005),trim(hx+.119,hy,.067,.067,.016,-.006)],"skinDetail","flush-handle");
      add([trim(hx+.117,hy,.046,.048,.009,-.008)],"red","handle-flap");
      decal("open",hx,hy+.121,.33,.132,-.004);
      decal("exit",cx+.024,sill+1.618*scaleY,.155,.069,.16,true);
    }
  }else{
    const holdKind=kind==="forward"?"forward":bulk?"bulk":"aft";
    holdInterior(f,holdKind,cx,width,sill,sill+height,(parts,finish,role)=>add(parts,finish,role,"hold"),
      def.shapeSet===undefined||def.shapeSet==="a320",travel==="hinge-in");
    const edges: G[]=[],knuckles:G[]=[],rails:G[]=[];
    const count=bulk?3:6;
    for(let i=0;i<count;i++){
      const x=cx+width*((i+.5)/count-.5);
      const axis=door.pivot.clone().setX(x);
      const recessed=travel==="bulk-in"||travel==="hinge-in";
      // Interleaved hinge lugs share one pin axis. The bulk hinge is
      // recessed on the cabin side, the two lower-deck hinges sit outside.
      const lug=(dx:number,dy:number,depth:number)=>{
        const a=axis.clone().add(v(dx)), b=v(x+dx,sill+height+dy,surface(depth)(x+dx,sill+height+dy));
        return tube(a,b,.012,12);
      };
      knuckles.push(tube(axis.clone().add(v(-.067)),axis.clone().add(v(.067)),.012),
        lug(-.051,.025,recessed ? .105 : .003),lug(.051,.025,recessed ? .105 : .003));
      add([lug(0,-.061,recessed ? .085 : .006)],"steel","cargo-hinge-strap");
      const stripe=subdivide([[sill+.054,x-.015,x+.015],[sill+height-.054,x-.015,x+.015]],.027);
      rails.push(sheet(stripe,surface(.095),side,undefined,1));
      edges.push(trim(x,sill+.11,.068,.038,.007,-.004));
    }
    stationary(knuckles,"steel","cargo-hinges");
    add(rails,"trim","lining-ribs");
    add(edges,"steel","cargo-locks");
    const hx=cx,hy=sill+height*.31;
    add([trim(hx,hy,.321,.103,.02,-.003)],"shadow","lock-pocket");
    add([trim(hx,hy,.291,.081,.017,-.007)],"steel","lock-plate");
    add([trim(hx,hy,.233,.041,.013,-.012)],"skinDetail","lift-handle");
    if(!bulk){
      for(const k of [-1,1]){
        const x=cx+k*.47;
        add([trim(x,hy,.174,.112,.021,-.003)],"trim","vent-frame");
        add([trim(x,hy,.16,.099,.017,-.006)],"skinDetail","vent-panel");
      }
    }
  }
  // A single draw per finish and moving body, independent of the number of
  // guide pads, grip sections, roller balls or stencil details.
  return Array.from(batches.values(),({panel,roles,parts})=>{
    if(panel.action==="arm"||panel.action==="leaf")panel.carrier=carrier;
    for(const g of parts){
      if(!g.index)g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
      if(!g.hasAttribute("uv"))g.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute("position").count*2),2));
    }
    const result=parts.length===1?parts[0]:mergeGeometries(parts)!;
    if(parts.length>1)parts.forEach(p=>p.dispose());
    result.name="door-"+door.id+"-"+panel.action+"-"+panel.finish;
    result.userData={airframeDoor:panel,doorRoles:[...roles],side,tone:"detailPanel"};
    return result;
  });
}

export function a320Doors(def:AircraftDefinition,hull:G){
  const doors=doorPlan(def);
  cutProfiles(hull,doors.map(d=>({side:d.side,rows:d.outline})));
  return {doors,parts:doors.flatMap(door=>buildDoor(def,door))};
}
export function cutCabinDoorways(lining:G[],doors:Door[]){
  const holes=doors.filter(d=>!d.cargo).map(d=>({side:d.side,rows:inset(d.outline,-.012)}));
  for(const g of lining){
    if(["liner","panes","cabinTrim","ceiling"].includes(g.userData.cabinRole))cutProfiles(g,holes);
  }
}
