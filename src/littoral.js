// Limite visuelle de la zone bâtie, échantillonnée le long du littoral.
// Les reliefs et les bosquets au-delà sont un décor procédural.
export function coteaux(g, ctx, data, altitude) {
  let seed = 193;
  const rand = () => (seed = seed*16807%2147483647)/2147483647;
  const edge = [];
  for (let x=-2000;x<=2000;x+=100) {
    let z = 0;
    for (const [,path] of data.buildings)
      for (const [u,v] of path)
        if (Math.abs(u-x)<=140) z = Math.min(z,v);
    edge.push([x,z-20]);
  }
  ctx.beginPath();
  ctx.moveTo(-2000,-1100);
  for(const [x,z] of edge) ctx.lineTo(x,z);
  ctx.lineTo(2000,-1100);
  ctx.fillStyle = "#778956";
  ctx.fill();
  const segments = [];
  for(const [w,path] of data.roads)
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i];
      if(Math.min(z,v)>-100) continue;
      segments.push([x,z,u-x,v-z,w/2+6]);
    }
  for(let i=0;i<2400;i++){
    const u = 2+rand()*36, j=Math.floor(u);
    const x = u*100-2000;
    const z = edge[j][1]*(1-u+j)+edge[j+1][1]*(u-j)-rand()**2*310-12;
    if(z < -923 || segments.some(([a,b,dx,dz,r])=>{
      if(Math.abs(x-a)>Math.abs(dx)+r) return false;
      const t = Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
      return Math.hypot(x-a-t*dx,z-b-t*dz)<r;
    })) continue;
    const r=6+rand()*10;
    g.add("bush",x,altitude(x,z)+r*.26,z,r,r*(.66+rand()*.35),r,
      ["#446043","#557944","#749043","#3a6649"][i%4],i*.31);
  }
  // Enrochements de protection sur le côté mer des deux digues.
  for(const i of [296,297,298,421,422]) {
    const [x,z] = data.shore[i-1], [u,v] = data.shore[i];
    const a = Math.atan2(v-z,u-x);
    for(let d=0;d<Math.hypot(u-x,v-z);d+=2.8) {
      const r=3+rand()*2.9, offset=rand()*2+1;
      g.add("bush", x+d*Math.cos(a)-offset*Math.sin(a),.24,
        z+d*Math.sin(a)+offset*Math.cos(a),r,r*.61,r*.87,
        ["#b9a593","#9b9088","#dac6ae"][Math.floor(rand()*3)],d,.35);
    }
  }
}
