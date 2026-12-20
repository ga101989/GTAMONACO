import * as T from "three";

// Les surfaces d'affichage suivent les triangles des logements d'origine.
// Aucun décalage de profondeur physique : le polygon offset évite le z-fighting.
function displayMaterial() {
  return new T.MeshPhysicalMaterial({color:0xcacaca,roughness:.86,metalness:0,specularIntensity:.08,
    emissive:0xffffff,emissiveIntensity:.12,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
}
function display(geometry,material=displayMaterial()) {
  const mesh=new T.Mesh(geometry,material);
  mesh.name="Surface instruments intégrée";
  mesh.visible=false;
  mesh.receiveShadow=true;
  mesh.userData.instrumentGeometry=true;
  mesh.userData.instrumentMaterial=true;
  return mesh;
}
function crop(u,v,x,y,w,h) {
  return [(x+u*w)/960,1-(y+(1-v)*h)/300];
}

export function instrumentSurfaces(model,id) {
  if(id==="turbo") return classicCluster(model);
  const faces=[], hide=[];
  if(id!=="gt3" && id!=="golf") return {faces,hide};
  model.updateMatrixWorld(true);
  const inverse=model.matrixWorld.clone().invert();
  const meshes=[];
  model.traverse(o=>{if(o.isMesh)meshes.push(o);});
  for(const mesh of meshes) {
    const name=mesh.material.name;
    if(id==="gt3" && /992_gauges_chrome\.001$/.test(name)) hide.push(mesh);
    if(id==="gt3" && /992_gauges_(9000\.001_0|screen\.001)$/.test(name)) {hide.push(mesh);continue;}
    const gt3=id==="gt3" && /992_gauges_1\.003$/.test(name);
    if(!gt3 && !(id==="golf" && name==="interior"))continue;
    const matrix=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld);
    const a=mesh.geometry.getAttribute("position"),index=mesh.geometry.index;
    const positions=[],uvs=[];
    for(let i=0;i<(index?.count ?? a.count);i+=3) {
      const p=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(a,index?index.getX(i+j):i+j).applyMatrix4(matrix));
      const normal=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
      const area=normal.length()/2;normal.normalize();
      let region;
      if(!gt3) {
        // Deux faces de cadrans et l'écran central, séparés des bagues et de la casquette.
        const dial=area>.004 && Math.abs(Math.abs(normal.x)-.065)<.004 && Math.abs(normal.y-.627)<.004 &&
          p.every(v=>v.x>-.51&&v.x<-.19&&v.y>.85&&v.y<.955&&v.z<-.53&&v.z>-.63);
        const screen=area>.0008 && Math.abs(normal.x)<.003 && normal.y>.69&&normal.y<.698 &&
          p.every(v=>v.x>-.38&&v.x<-.322&&v.y>.89&&v.y<.95&&v.z<-.55&&v.z>-.61);
        if(!dial && !screen)continue;
        region=screen ? {midX:-.35,midY:.9195,tile:[384,54,192,209]} :
          p[0].x<-.35 ? {midX:-.44,midY:.90,tile:[78,6,288,288]} : {midX:-.25,midY:.90,tile:[593,6,288,288]};
      }
      for(const point of p) {
        positions.push(...point.toArray());
        uvs.push(...(gt3 ? [(point.x+.569)/.45,(point.y-.832375)/.140625] :
          crop(Number(point.x>region.midX),Number(point.y>region.midY),...region.tile)));
      }
    }
    if(!positions.length)continue;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
    geometry.computeVertexNormals();
    const face=display(geometry);
    model.add(face);faces.push(face);
  }
  if(id==="gt3") {
    const geometry=new T.CircleGeometry(.0495,80),uv=geometry.getAttribute("uv");
    for(let i=0;i<uv.count;i++) uv.setXY(i,...crop(uv.getX(i),uv.getY(i),375,44,210,210));
    const face=display(geometry);face.position.set(-.344,.903,-.433);face.rotation.x=-.15;
    model.add(face);faces.push(face);
  }
  return {faces,hide};
}

function classicCluster(model) {
  // Le modèle source ferme le logement avec une grande surface de tableau de bord.
  // Ouvrir uniquement l'emprise du combiné, en conservant les attributs aux coupes.
  const opening=new T.Box3(new T.Vector3(-.572,.78,-.655),new T.Vector3(-.028,.936,-.40));
  model.updateMatrixWorld(true);
  const inverse=model.matrixWorld.clone().invert();
  model.traverse(mesh=>{
    if(mesh.isMesh && mesh.parent.name!=="Volant" && !mesh.userData.steeringAddition && /^(black|930_plastics)$/.test(mesh.material.name))
      cutOpening(mesh,new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld),opening);
  });
  const root=new T.Group();
  root.name="Combiné 930 encastré";
  root.position.set(-.30,.845,-.52);
  root.rotation.x=-.18;
  model.add(root);
  const leather=new T.MeshStandardMaterial({color:0x202326,roughness:.87});
  const rim=new T.MeshStandardMaterial({color:0x181a1b,roughness:.42,metalness:.25});
  const dark=new T.MeshStandardMaterial({color:0x07090a,roughness:.72});
  const locations=[[-.205,0,.043,82,163,72],[-.105,.008,.050,252,155,88],
    [0,.013,.053,480,150,138],[.105,.008,.050,710,155,88],[.205,0,.043,883,163,72]];
  const shape=new T.Shape();
  shape.moveTo(-.275,-.077);shape.lineTo(.275,-.077);shape.lineTo(.275,.055);
  shape.quadraticCurveTo(.26,.083,.18,.083);shape.quadraticCurveTo(0,.110,-.18,.083);
  shape.quadraticCurveTo(-.26,.083,-.275,.055);shape.closePath();
  for(const [x,y,r] of locations) {
    const hole=new T.Path();hole.absarc(x,y,r+.001,0,Math.PI*2,true);shape.holes.push(hole);
  }
  function part(geometry,material) {
    const mesh=new T.Mesh(geometry,material);
    mesh.userData.instrumentGeometry=true;mesh.userData.instrumentMaterial=true;
    root.add(mesh);return mesh;
  }
  const fascia=part(new T.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false,curveSegments:32}),leather);
  fascia.position.z=-.004;
  // Casquette et joues raccordent la façade au dessus du tableau de bord.
  const brow=new T.Shape();brow.moveTo(-.28,.052);brow.quadraticCurveTo(-.27,.09,-.18,.09);
  brow.quadraticCurveTo(0,.118,.18,.09);brow.quadraticCurveTo(.27,.09,.28,.052);
  brow.lineTo(.28,.071);brow.quadraticCurveTo(.27,.107,.18,.107);
  brow.quadraticCurveTo(0,.135,-.18,.107);brow.quadraticCurveTo(-.27,.107,-.28,.071);brow.closePath();
  part(new T.ExtrudeGeometry(brow,{depth:.125,bevelEnabled:true,bevelSize:.003,bevelThickness:.003,bevelSegments:2,steps:1}),leather).position.z=-.12;
  for(const x of [-.276,.276]) {const side=part(new T.BoxGeometry(.012,.13,.115),leather);side.position.set(x,-.012,-.055);}
  const faces=[];
  for(const [x,y,r,cx,cy,cr] of locations) {
    const ring=part(new T.TorusGeometry(r+.001,.0035,10,64),rim);ring.position.set(x,y,.007);
    const tube=part(new T.CylinderGeometry(r+.001,r+.001,.020,64,1,true).rotateX(Math.PI/2),dark);tube.position.set(x,y,-.002);
    const back=part(new T.CircleGeometry(r,64),dark);back.position.set(x,y,-.013);
    const geometry=new T.CircleGeometry(r,64),uv=geometry.getAttribute("uv");
    for(let i=0;i<uv.count;i++) uv.setXY(i,...crop(uv.getX(i),uv.getY(i),cx-cr,cy-cr,cr*2,cr*2));
    const face=display(geometry);face.position.set(x,y,-.009);root.add(face);faces.push(face);
  }
  return {faces,hide:[]};
}

function cutOpening(mesh,matrix,box) {
  const source=mesh.geometry,position=source.getAttribute("position"),index=source.index;
  const names=Object.keys(source.attributes);
  const values=Object.fromEntries(names.map(name=>{
    const a=source.getAttribute(name),data=[];
    for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)data.push(["getX","getY","getZ","getW"][j] ? a[["getX","getY","getZ","getW"][j]](i) : a.array[i*a.itemSize+j]);
    return [name,data];
  }));
  const points=Array.from({length:position.count},(_,i)=>new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(matrix));
  function interpolate(a,b,t) {
    const i=points.length;points.push(points[a].clone().lerp(points[b],t));
    for(const name of names) {const n=source.getAttribute(name).itemSize,v=values[name];for(let j=0;j<n;j++)v.push(v[a*n+j]+(v[b*n+j]-v[a*n+j])*t);}
    return i;
  }
  const triangles=[];let changed=false;
  const planes=[["x",box.min.x,1],["x",box.max.x,-1],["y",box.min.y,1],["y",box.max.y,-1],["z",box.min.z,1],["z",box.max.z,-1]];
  function triangulate(polygon) {for(let j=1;j+1<polygon.length;j++)triangles.push(polygon[0],polygon[j],polygon[j+1]);}
  for(let i=0;i<(index?.count ?? position.count);i+=3) {
    const triangle=[0,1,2].map(j=>index?index.getX(i+j):i+j);
    if(!box.intersectsBox(new T.Box3().setFromPoints(triangle.map(i=>points[i])))){triangles.push(...triangle);continue;}
    let remaining=triangle;
    for(const [axis,limit,sign] of planes) {
      const inside=[],outside=[];
      for(let j=0;j<remaining.length;j++) {
        const a=remaining[j],b=remaining[(j+1)%remaining.length];
        const da=(points[a][axis]-limit)*sign,db=(points[b][axis]-limit)*sign;
        (da>=0?inside:outside).push(a);
        if((da>=0)!==(db>=0)) {const v=interpolate(a,b,da/(da-db));inside.push(v);outside.push(v);}
      }
      triangulate(outside);remaining=inside;
      if(!remaining.length)break;
    }
    if(remaining.length)changed=true;
  }
  if(!changed)return;
  const geometry=new T.BufferGeometry();
  for(const name of names) geometry.setAttribute(name,new T.Float32BufferAttribute(values[name],source.getAttribute(name).itemSize));
  geometry.setIndex(triangles);geometry.computeBoundingSphere();
  if(mesh.userData.steeringGeometry)source.dispose();
  mesh.geometry=geometry;mesh.userData.instrumentGeometry=true;
}
