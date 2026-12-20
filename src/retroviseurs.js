import * as T from "three";

// Repères des caméras en mètres, avant du véhicule vers −Z.
const mounts = {
  gt3: [[0,1.151,-.254],[-.918,.965,-.232],[.918,.965,-.232]],
  turbo: [[0,1.077,-.262],[-.858,.831,-.418],[.858,.831,-.418]],
  golf: [[0,1.198,-.231],[-.922,.953,-.487],[.922,.953,-.487]],
  amr23: [null,[-.56,.801,-.246],[.57,.801,-.246]],
};

const surfaces = {
  gt3: [
    ["headlight_1.001",[-.13,1.148,-.288],[.122,1.207,-.260]],
    ["headlight_1.001",[-1.005,.931,-.302],[-.832,1.055,-.233]],
    ["headlight_1.001",[.832,.930,-.302],[1.005,1.055,-.233]],
  ],
  turbo: [
    ["930_chromes",[-.106,1.073,-.293],[.104,1.134,-.266]],
    ["930_chromes",[-.934,.808,-.463],[-.784,.908,-.423]],
    ["930_chromes",[.784,.808,-.463],[.934,.908,-.423]],
  ],
  golf: [
    ["mirror",[-.131,1.184,-.334],[.118,1.265,-.234]],
    ["mirror",[-1.004,.925,-.548],[-.843,1.036,-.492]],
    ["mirror",[.843,.925,-.548],[1.004,1.036,-.492]],
  ],
  amr23: [null,
    ["Body_Baked",[-.657,.794,-.381],[-.463,.856,-.248]],
    ["Body_Baked",[.472,.794,-.381],[.667,.856,-.248]],
  ],
};

const inactiveGlass=new T.MeshBasicMaterial({color:0x26323b});

// Copier uniquement les faces réfléchissantes, en conservant leurs contours.
export function mirrorGlass(model,id) {
  model.updateMatrixWorld(true);
  const inverse=model.matrixWorld.clone().invert();
  const meshes=[];
  model.traverse(obj=>{if(obj.isMesh) meshes.push(obj);});
  return surfaces[id].map(surface=>{
    if(!surface) return null;
    const [name,min,max]=surface;
    const bounds=new T.Box3(new T.Vector3(...min),new T.Vector3(...max));
    const vertices=[], normal=new T.Vector3(), edge=new T.Vector3();
    for(const mesh of meshes) {
      if(!mesh.material.name.includes(name)) continue;
      const transform=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld);
      const positions=mesh.geometry.getAttribute("position"), indices=mesh.geometry.index;
      const count=indices?.count ?? positions.count;
      for(let i=0;i<count;i+=3) {
        const points=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(positions,indices ? indices.getX(i+j) : i+j).applyMatrix4(transform));
        if(!points.every(point=>bounds.containsPoint(point))) continue;
        normal.subVectors(points[1],points[0]).cross(edge.subVectors(points[2],points[0])).normalize();
        if(normal.z<.65) continue;
        for(const point of points) vertices.push(...point.addScaledVector(normal,.0015).toArray());
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geometry.computeBoundingBox();
    const box=geometry.boundingBox, size=box.getSize(new T.Vector3()), uv=[];
    for(let i=0;i<vertices.length;i+=3) uv.push((vertices[i]-box.min.x)/size.x,(vertices[i+1]-box.min.y)/size.y);
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    const glass=new T.Mesh(geometry,inactiveGlass);
    glass.name="Glace de rétroviseur";
    glass.visible=false;
    glass.userData.mirrorGeometry=true;
    model.add(glass);
    return glass;
  });
}

// Trois petites vues partagées entre les véhicules, mises à jour à 20 Hz.
export function mirrors(renderer,scene,sky) {
  const cameras=[], materials=[], targets=[];
  for(let i=0;i<3;i++) {
    const width=i===0 ? 512 : 256, height=i===0 ? 128 : 160;
    const target=new T.WebGLRenderTarget(width,height,{depthBuffer:true});
    target.texture.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({map:target.texture,toneMapped:false,fog:false});
    // Inversion horizontale identique à celle d'un miroir.
    target.texture.repeat.x=-1;
    target.texture.offset.x=1;
    materials.push(material);
    targets.push(target);
    cameras.push(new T.PerspectiveCamera(i===0 ? 28 : 48,width/height,.15,sky.geometry.parameters.radius*1.1));
  }
  let current=null, currentSpec=null, screens=[], last=-Infinity;
  const direction=new T.Vector3(), up=new T.Vector3(), skyPosition=new T.Vector3();
  const viewport=new T.Vector4(), scissor=new T.Vector4();
  const frustum=new T.Frustum(), projection=new T.Matrix4();
  return (car,time,mainCamera) => {
    const spec=car?.spec?.id;
    const positions=mounts[spec];
    if(!positions || car.loadedSpec!==car.spec) {
      for(const screen of screens) if(screen) screen.visible=false;
      current=null;
      return;
    }
    if(current!==car || currentSpec!==spec) {
      for(const screen of screens) if(screen) screen.visible=false;
      screens=car.mirrorGlass;
      current=car;
      currentSpec=spec;
      last=-Infinity;
      screens.forEach((screen,i)=>{
        if(!screen) return;
        screen.material=materials[i];
        screen.visible=true;
      });
    }
    mainCamera.updateMatrixWorld();
    car.root.updateWorldMatrix(true,true);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(mainCamera.projectionMatrix,mainCamera.matrixWorldInverse));
    if(time-last<.05) return;
    last=time;
    const previousTarget=renderer.getRenderTarget();
    renderer.getViewport(viewport);
    renderer.getScissor(scissor);
    const scissorTest=renderer.getScissorTest();
    const autoUpdate=renderer.shadowMap.autoUpdate, needsUpdate=renderer.shadowMap.needsUpdate;
    const visible=car.root.visible;
    skyPosition.copy(sky.position);
    car.root.visible=false;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=false;
    renderer.setScissorTest(false);
    try {
      for(let i=0;i<3;i++) {
        if(!screens[i] || !frustum.intersectsObject(screens[i])) continue;
        const camera=cameras[i], side=i===1 ? -1 : i===2 ? 1 : 0;
        // Le miroir central observe depuis la lunette arrière, les latéraux
        // couvrent les voies de part et d'autre de la voiture.
        camera.position.set(side*(car.r+.10),positions[i][1],side ? positions[i][2] : car.half+car.r-.15);
        car.root.localToWorld(camera.position);
        direction.set(side*.22,-.035,1).normalize().applyQuaternion(car.root.quaternion);
        up.set(0,1,0).applyQuaternion(car.root.quaternion);
        camera.up.copy(up);
        camera.lookAt(direction.add(camera.position));
        sky.position.copy(camera.position);
        renderer.setRenderTarget(targets[i]);
        renderer.clear();
        renderer.render(scene,camera);
      }
    } finally {
      car.root.visible=visible;
      sky.position.copy(skyPosition);
      renderer.shadowMap.autoUpdate=autoUpdate;
      renderer.shadowMap.needsUpdate=needsUpdate;
      renderer.setRenderTarget(previousTarget);
      renderer.setViewport(viewport);
      renderer.setScissor(scissor);
      renderer.setScissorTest(scissorTest);
    }
  };
}
