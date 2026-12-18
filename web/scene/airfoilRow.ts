import * as THREE from "three";

// Loft a closed airfoil in cylindrical coordinates. Pitch limits the
// circumferential thickness even where the root radius is small.
export function airfoilRow(count:number, center:number, chord:number, root:number, tip:number,
  turbine:boolean, stationary:boolean) {
  const pos:number[]=[], indices:number[]=[];
  const samples=14, spans=5;
  for(let k=0;k<count;k++){
    const start=pos.length/3;
    for(let i=0;i<=spans;i++){
      const t=i/spans, r=root+t*(tip-root);
      const spacing=2*Math.PI*r/count;
      const twist=turbine ? .34+.34*t : .42+.52*t;
      for(let j=0;j<samples;j++){
        const a=2*Math.PI*j/samples, u=(1-Math.cos(a))/2;
        const arc=(turbine ? .49:.15)*4*u*(1-u)+twist*(u-.5);
        const thickness=(turbine ? .132:.071)*Math.sin(a)*(1.36-.98*u);
        const angle=(k+(stationary ? .5:0))*2*Math.PI/count+
          ((stationary?-arc:arc)+thickness)*Math.min(spacing,chord*1.25)/r;
        pos.push(center+chord*((u-.5)*(1-.13*t)+.046*t*t),r*Math.cos(angle),r*Math.sin(angle));
        if(i===spans)continue;
        const p=start+i*samples+j, q=start+i*samples+(j+1)%samples;
        indices.push(p,q,p+samples,q,q+samples,p+samples);
      }
    }
    const end=start+samples*spans;
    for(let i=1;i<samples-1;i++)indices.push(start,start+i+1,start+i,end,end+i,end+i+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
