import * as T from "three";

// Les quatre coins UV suivent la perspective de la photo, en pixels de référence.
// Un seul maillage par monument, y compris pour les pans de mur orientés différemment.
export function facadePhoto(scene, map, width, height, name) {
  const pos=[], uv=[], indices=[];
  function pan(x,y,z,yaw,w,h,rect) {
    const [l,t,r,b,tr=t,bl=b]=rect;
    const dx=Math.cos(yaw)*w/2, dz=-Math.sin(yaw)*w/2, i=pos.length/3;
    pos.push(x-dx,y,z-dz, x+dx,y,z+dz, x+dx,y+h,z+dz, x-dx,y+h,z-dz);
    uv.push(l/width,1-bl/height,r/width,1-b/height,r/width,1-tr/height,l/width,1-t/height);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function disc(x,y,z,yaw,r,cx,cy,radius) {
    const start=pos.length/3;
    pos.push(x,y,z);
    uv.push(cx/width,1-cy/height);
    for(let i=0;i<=40;i++) {
      const t=i*Math.PI/20, u=Math.cos(t), v=Math.sin(t);
      pos.push(x+r*u*Math.cos(yaw),y+r*v,z-r*u*Math.sin(yaw));
      uv.push((cx+u*radius)/width,1-(cy-v*radius)/height);
      if(i) indices.push(start,start+i,start+i+1);
    }
  }
  function finish() {
    if(!indices.length) return;
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=8;
    const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({map}));
    mesh.name=name;
    mesh.receiveShadow=true;
    scene.add(mesh);
  }
  return {pan,disc,finish};
}
