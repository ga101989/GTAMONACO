// Géométrie en mètres, indépendante de Canvas et de la résolution d'affichage.
function inside(path,x,z,r2) {
  let hit=false;
  for(let i=0,j=path.length-1;i<path.length;j=i++) {
    const a=path[j][0], b=path[j][1], u=path[i][0]-a, v=path[i][1]-b;
    if((b>z)!==(path[i][1]>z) && x<a+(z-b)*u/v) hit=!hit;
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
    if((x-a-u*t)**2+(z-b-v*t)**2<=r2) return true;
  }
  return hit;
}

export function obstacles(land) {
  // Les objets sont inscrits dans toutes les cases à moins de 6 m.
  // Une seule recherche suffit pour les rayons usuels et les points de départ.
  const cells=new Map(), size=16, margin=6;
  const cell=n=>Math.floor(n/size);
  const key=(i,j)=>i+j*1024;
  function insert(item) {
    for(let i=cell(item.left-margin);i<=cell(item.right+margin);i++)
      for(let j=cell(item.top-margin);j<=cell(item.bottom+margin);j++){
        const k=key(i,j);
        if(!cells.has(k)) cells.set(k,[]);
        cells.get(k).push(item);
      }
  }
  function polygon(path,lo=-Infinity,hi=Infinity) {
    const xs=path.map(p=>p[0]), zs=path.map(p=>p[1]);
    insert({path,left:Math.min(...xs),right:Math.max(...xs),
      top:Math.min(...zs),bottom:Math.max(...zs),lo,hi});
  }
  function circle(x,z,r,lo=-Infinity,hi=Infinity) {
    insert({x,z,r,left:x-r,right:x+r,top:z-r,bottom:z+r,lo,hi});
  }
  function box(x,z,w,d,yaw=0,lo,hi) {
    const c=Math.cos(yaw),s=Math.sin(yaw);
    polygon([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      [x+(w*u*c+d*v*s)/2,z+(d*v*c-w*u*s)/2]),lo,hi);
  }

  // Classement terre/mer par rayon vers le sud. Index par colonne pour les
  // bassins concaves, avec les arêtes elles-mêmes dans l'index des contacts.
  const coast=new Map();
  for(let i=0;i<land.length;i++) {
    const p=land[i], q=land[(i+1)%land.length];
    polygon([p,q]);
    const [x,z]=p,[a,b]=q;
    if(a===x) continue;
    const edge={x,z,a,slope:(b-z)/(a-x)};
    for(let j=cell(Math.min(x,a));j<=cell(Math.max(x,a));j++) {
      if(!coast.has(j)) coast.set(j,[]);
      coast.get(j).push(edge);
    }
  }
  function clear(x,z,y,r=.39) {
    if(!(Math.abs(x)+r<1850 && Math.abs(z)+r<944 && r>=0 && r<=margin)) return false;
    const i=cell(x), lines=coast.get(i);
    if(!lines) return false;
    let onLand=false;
    for(const l of lines)
      if((l.x>x)!==(l.a>x) && z<l.z+(x-l.x)*l.slope) onLand=!onLand;
    if(!onLand) return false;
    const items=cells.get(key(i,cell(z)));
    if(!items) return true;
    for(const o of items) {
      if(x+r<o.left || x-r>o.right || z+r<o.top || z-r>o.bottom ||
        y<o.lo || y>o.hi) continue;
      if(o.path?inside(o.path,x,z,r*r):(x-o.x)**2+(z-o.z)**2<=(o.r+r)**2) return false;
    }
    return true;
  }
  return {polygon,circle,box,clear};
}
