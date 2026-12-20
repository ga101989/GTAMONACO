import * as T from "three";

// Regard légèrement abaissé pour cadrer la route, le combiné et le volant.
export const driverPitch = .12;

// Positions des yeux dans les repères des quatre GLB (avant vers −Z).
const eyes = {
  gt3: [-.344,1.055,.15],
  turbo: [-.30,1.03,.16],
  golf: [-.35,1.10,.10],
  amr23: [0,1.04,.04],
};
export function driverEye(v) {
  return eyes[v.spec?.id] || (v.type === 2 ? [0,1.53,.12] : [-.36,1.22,.15]);
}

export function driverCamera(camera,v,lookYaw,pitch,target) {
  camera.position.set(...driverEye(v));
  v.root.localToWorld(camera.position);
  target.set(-Math.sin(lookYaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(lookYaw)*Math.cos(pitch));
  target.applyQuaternion(v.root.quaternion).add(camera.position);
  camera.up.set(0,1,0).applyQuaternion(v.root.quaternion);
  camera.lookAt(target);
}

// Habitacle de secours pour les voitures du trafic et le chargement des GLB.
export function cockpit() {
  const root = new T.Group();
  const leather = new T.MeshStandardMaterial({color:0x202428,roughness:.85});
  const trim = new T.MeshStandardMaterial({color:0x41464a,roughness:.6,metalness:.2});
  const metal = new T.MeshStandardMaterial({color:0x91989c,roughness:.42,metalness:.6});
  const dial = new T.MeshBasicMaterial({color:0x9abdc7});
  function box(parent,x,y,z,w,h,d,material,rx=0,rz=0) {
    const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);
    mesh.rotation.set(rx,0,rz);
    parent.add(mesh);
    return mesh;
  }
  box(root,0,-.37,-.78,1.58,.22,.50,leather,-.12);
  box(root,0,-.47,-.50,1.58,.20,.10,trim);
  box(root,-.36,-.28,-.64,.42,.12,.08,leather);
  for(const x of [-.47,-.25]) {
    const gauge = new T.Mesh(new T.CircleGeometry(.075,24),dial);
    gauge.position.set(x,-.275,-.588);
    root.add(gauge);
    box(root,x,-.275,-.579,.008,.068,.008,leather,0,-.6);
  }
  for(const s of [-1,1]) {
    box(root,s*.77,-.37,-.1,.10,.26,1.14,leather);
    box(root,s*.69,.02,-.58,.07,.63,.07,trim,.54,s*.16);
    box(root,s*.68,.28,-.35,.09,.08,.72,trim);
  }
  box(root,0,.33,-.36,1.36,.06,.12,leather);
  box(root,0,.205,-.62,.27,.078,.045,trim);
  const wheel = new T.Group();
  wheel.position.set(-.36,-.33,-.43);
  root.add(wheel);
  wheel.add(new T.Mesh(new T.TorusGeometry(.164,.024,12,36),leather));
  box(wheel,0,0,0,.13,.085,.055,trim);
  for(const side of [-1,1]) box(wheel,side*.09,0,0,.15,.035,.035,metal);
  box(wheel,0,-.09,0,.035,.15,.035,metal);
  return {
    update(v) {
      if (!v || v.type===2 || (v.spec && v.loadedSpec===v.spec)) {
        root.removeFromParent();
        return;
      }
      if(root.parent!==v.root) v.root.add(root);
      root.position.set(0,driverEye(v)[1],driverEye(v)[2]);
      wheel.rotation.z = (v.wheelAngle ?? v.steer)*2.8;
    },
  };
}
