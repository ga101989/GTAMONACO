import * as T from "three";

// Poses au repos des cinq marcheurs. Pour les sujets déjà en plein pas,
// les angles du bassin et des genoux sont compensés avant d'animer la marche.
// Colonnes : angle cuisse droite/gauche, flexion des genoux, décalage en Z.
const poses = {
  "walking-pedestrian-man":   [-.26, .23, .36, .02, -.02],
  "walking-pedestrian-woman": [-.13, .16, .21, .03, -.01],
  "traveler-with-suitcase":   [.27, -.23, .02, .25, -.04],
  "female-office-worker":     [0,0,0,0,.01],
  "office-worker-character":  [0,0,0,0,.05],
};
const smooth=T.MathUtils.smoothstep;
export function prepareRig(template) {
  const name=template.name, geo=template.geometry, h=template.userData.height;
  const pos=geo.getAttribute("position"), n=pos.count;
  const walker=poses[name], bag=name==="traveler-with-suitcase";
  const table=name==="office-worker-sitting-at-desk";
  const indices=new Uint16Array(n*4), weights=new Float32Array(n*4);
  const headX=bag?-.043:0;
  const soles=[new Map(),new Map()];
  // Les sommets quantifiés restent dans l'espace du GLB. Les repères anatomiques
  // sont exprimés en fractions de stature mesurées depuis les pieds.
  for(let i=0;i<n;i++){
    const x=(pos.getX(i)*template.scale.x+template.position.x)/h;
    const y=(pos.getY(i)*template.scale.y+template.position.y)/h;
    const z=(pos.getZ(i)*template.scale.z+template.position.z)/h;
    const k=4*i;
    const head=smooth(y,.795,.885)*(1-smooth(Math.abs(x-headX),.102,.15));
    let spine=smooth(y,.5,.75)*(1-head);
    if(table) spine*=smooth(y,.62,.75);
    let leg=0,arm=0;
    if(walker) {
      // Préserver le manteau, les objets en main et le bagage rigide.
      const limit=smooth(y,.19,.39);
      leg=(1-smooth(y,.32,.49))*(1-smooth(Math.abs(x),.094,.12+limit*.026));
      // La valise occupe toute la partie droite de ce maillage. Les deux
      // chaussures, alignées en X, se distinguent par leur profondeur.
      if(bag && x>0) leg=0;
      if(!bag && name!=="office-worker-character") {
        arm=smooth(Math.abs(x),.114,.161)*smooth(y,.33,.42)*(1-smooth(y,.67,.794));
        arm*=1-leg;
        spine*=1-arm;
      }
    }
    const side=(bag ? z<-.005 : x<0)?0:1, knee=1-smooth(y,.215,.34);
    if(y<.1 && leg>.98) {
      const row=soles[side], bin=Math.round(z*150);
      if(!row.has(bin) || row.get(bin).y>y) row.set(bin,{y,z});
    }
    if(leg>0) {
      indices[k+1]=3+2*side; weights[k+1]=leg*(1-knee);
      indices[k+2]=4+2*side; weights[k+2]=leg*knee;
    } else {
      indices[k+1]=1; weights[k+1]=spine;
      indices[k+2]=2; weights[k+2]=head;
    }
    indices[k+3]=7+side; weights[k+3]=arm;
    weights[k]=Math.max(0,1-weights[k+1]-weights[k+2]-arm);
  }
  geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(indices,4));
  geo.setAttribute("skinWeight",new T.Float32BufferAttribute(weights,4));
  return function instance() {
    const mesh=new T.SkinnedMesh(geo,template.material);
    mesh.name=name;
    mesh.position.copy(template.position);
    mesh.scale.copy(template.scale);
    mesh.receiveShadow=true;
    const bones=[];
    function joint(parent,x,y,z) {
      const b=new T.Bone();
      b.position.set(x*h,y*h,z*h);
      parent.add(b);
      bones.push(b);
      return b;
    }
    // Frères du maillage dans le même groupe pour isoler sa déquantification.
    const group=new T.Group();
    group.add(mesh);
    const base=joint(group,0,0,0);
    const torso=joint(base,0,.51,0);
    const neck=joint(torso,headX,.31,table?.10:-.01);
    const [a,b,c,d,z]=walker||[0,0,0,0,0];
    for(const s of [-1,1]){
      const thigh=joint(base,s*.05,.48,z);
      joint(thigh,0,-.224,-.224*Math.sin(s<0?a:b));
    }
    for(const s of [-1,1]) joint(torso,s*.135,.22,0);
    group.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(bones));
    // Pas de projection de silhouette figée dans la carte d'ombres statique.
    mesh.boundingSphere=new T.Sphere(new T.Vector3(),1.45);
    let stride=0;
    function animate({moving,phase},dt){
      const swing=Math.sin(phase);
      stride=T.MathUtils.damp(stride,moving?1:0,10,dt);
      neck.rotation.y=.125*Math.sin(phase*.43);
      neck.rotation.x=.025*Math.sin(phase*.8);
      torso.rotation.x=.009*swing;
      torso.rotation.y=.024*Math.sin(phase*.52)+stride*swing*.058;
      if(!walker) return;
      // Calcul direct de la hauteur des semelles après rotation des
      // articulations. Garder le pied d'appui sur le sol à chaque foulée.
      let lowest=Infinity;
      for(let j=0;j<2;j++){
        const s=j?1:-1, lift=Math.max(0,Math.cos(phase)*s);
        const flex=stride*lift*lift*.56;
        bones[3+2*j].rotation.x=stride*(s*swing*.32-(j?b:a))+flex*.44;
        bones[4+2*j].rotation.x=stride*(j?d:c)-flex;
        bones[7+j].rotation.x=-stride*s*swing*.21;
        const alpha=bones[3+2*j].rotation.x, beta=alpha+bones[4+2*j].rotation.x;
        const knee=bones[4+2*j].position;
        const ky=.48*h+knee.y*Math.cos(alpha)-knee.z*Math.sin(alpha);
        const cos=Math.cos(beta),sin=Math.sin(beta);
        for(const pt of soles[j].values()){
          const dy=(pt.y-.48)*h-knee.y, dz=(pt.z-z)*h-knee.z;
          lowest=Math.min(lowest,ky+dy*cos-dz*sin);
        }
      }
      const adjust=Number.isFinite(lowest)?-lowest:0;
      if(bag) {
        bones[3].position.y=bones[5].position.y=.48*h+adjust;
      } else base.position.y=adjust;
    }
    return {group,animate};
  };
}
