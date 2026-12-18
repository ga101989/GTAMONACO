import {solValide,hauteurPhoto} from "./hauteur-photo.js";
import {loadCesium} from "./cesium-sdk.js";
import {mouvement} from "./conduite.js";

const el=id=>document.getElementById(id);
const form=document.querySelector("form");
const starts=[
  // Longitude, latitude, hauteur ellipsoïdale initiale estimée, cap.
  [7.42750,43.73929,92,104],
  [7.42955,43.74048,71,145]
];

form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector("button");
  if(button.disabled || !el("token").value.trim()) return;
  button.disabled=true;
  const token=el("token").value.trim();
  el("token").value="";
  el("error").textContent="Connexion à Cesium ion…";
  let viewer, C;
  try {
    C=await loadCesium();
    C.Ion.defaultAccessToken=token;
    viewer=new C.Viewer("world",{
      globe:false,baseLayer:false,baseLayerPicker:false,geocoder:false,
      animation:false,timeline:false,homeButton:false,sceneModePicker:false,
      navigationHelpButton:false,fullscreenButton:false,infoBox:false,
      selectionIndicator:false,skyBox:false,useDefaultRenderLoop:false
    });
    const scene=viewer.scene;
    scene.backgroundColor=C.Color.fromCssColorString("#a7cfe7");
    scene.screenSpaceCameraController.enableInputs=false;
    el("error").textContent="Chargement de la 911 GT3 RS…";
    const car=scene.primitives.add(await C.Model.fromGltfAsync({
      url:"./gt3.glb",modelMatrix:C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(...starts[0].slice(0,3)))
    }));
    el("error").textContent="Chargement de Google Photorealistic 3D Tiles…";
    const tiles=scene.primitives.add(await C.createGooglePhotorealistic3DTileset(
      {onlyUsingWithGoogleGeocoder:true},
      {showCreditsOnScreen:true,maximumScreenSpaceError:5,cacheBytes:256*1024**2,maximumCacheOverflowBytes:128*1024**2}
    ));
    run(C,viewer,car,tiles);
  } catch {
    viewer?.destroy();
    el("error").textContent+=" Échec. Vérifie WebGL 2, la connexion et les droits du jeton sur 2275207.";
    button.disabled=false;
  } finally {
    if(C) C.Ion.defaultAccessToken="";
  }
};

function run(C,viewer,car,tiles) {
  const keys=new Set(), v={type:1,spec:{id:"gt3"}}, scene=viewer.scene;
  const local=new C.Cartesian3(), location=new C.Cartographic(), origin=new C.Cartesian3();
  const rotation=new C.Matrix3(), frame=new C.Matrix4(), matrix=new C.Matrix4();
  let index,anchor,level,grounded,paused=false,ready=false,wheels=[],spin=0,elapsed=0,seen=false,failed=false;
  function reset(i) {
    index=i;
    const [lon,lat,h,heading]=starts[i];
    anchor=C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(lon,lat));
    level=h;
    const yaw=-C.Math.toRadians(heading);
    Object.assign(v,{x:0,z:0,yaw,heading:yaw,speed:0,steer:0,drift:0,skid:0,engine:null});
    keys.clear();
    elapsed=0;
    grounded=seen=failed=paused=false;
    el("district").textContent=el("place").options[i].text;
  }
  reset(el("place").selectedIndex);
  tiles.tileVisible.addEventListener(()=>{seen=true;});
  tiles.tileFailed.addEventListener(()=>{failed=true;});
  addEventListener("keydown",e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
    const k=e.key.toLowerCase();
    if(k===" ")e.preventDefault();
    if(k==="t"||k==="r") reset(index);
    else if(k==="1"||k==="2") reset(Number(k)-1);
    else if(k==="p") {paused=!paused;keys.clear();}
    else if(!paused) keys.add(k);
  });
  addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
  addEventListener("blur",()=>{keys.clear();paused=true;});
  function stop(){
    viewer.useDefaultRenderLoop=false;
    el("info").textContent="Rendu interrompu · Quitter pour réessayer";
  }
  scene.renderError.addEventListener(stop);
  car.errorEvent.addEventListener(stop);
  scene.preUpdate.addEventListener(()=>{
    const now=performance.now(),dt=Math.min(.05,(now-last)/1000);
    last=now;
    if(car.ready && !ready){
      ready=true;
      wheels=[1,2,3,4].map(i=>car.getNode("Roue"+i)).filter(Boolean);
    }
    elapsed+=dt;
    if(!paused && grounded && ready){
      const {dx,dz,yaw}=mouvement(v,dt,keys);
      v.x+=dx; v.z+=dz; v.yaw=yaw;
      spin-=v.speed*dt/.34;
      for(const wheel of wheels){
        C.Matrix3.fromRotationX(spin,rotation);
        C.Matrix4.multiplyByMatrix3(wheel.originalMatrix,rotation,matrix);
        wheel.matrix=C.Matrix4.clone(matrix);
      }
    }
    C.Cartesian3.fromElements(v.x,-v.z,0,local);
    C.Matrix4.multiplyByPoint(anchor,local,origin);
    C.Cartographic.fromCartesian(origin,C.Ellipsoid.WGS84,location);
    // Calage visuel sur la surface affichée uniquement. Aucune carte dérivée.
    const surface=scene.getHeight(location,C.HeightReference.CLAMP_TO_3D_TILE);
    if(solValide(surface)){
      level=grounded ? hauteurPhoto(level,surface,dt) : surface;
      grounded=true;
    }
    location.height=level+.04;
    C.Cartographic.toCartesian(location,C.Ellipsoid.WGS84,origin);
    C.Transforms.eastNorthUpToFixedFrame(origin,C.Ellipsoid.WGS84,frame);
    C.Matrix3.fromRotationZ(v.yaw-Math.PI/2,rotation);
    car.modelMatrix=C.Matrix4.multiplyByMatrix3(frame,rotation,new C.Matrix4());
    // Caméra solidaire de la voiture en coordonnées est, nord, haut.
    const heading=-v.yaw;
    C.Cartesian3.fromElements(-8*Math.sin(heading),-8*Math.cos(heading),3.1,local);
    C.Matrix4.multiplyByPoint(frame,local,origin);
    C.Cartographic.fromCartesian(origin,C.Ellipsoid.WGS84,location);
    const behind=scene.getHeight(location,C.HeightReference.CLAMP_TO_3D_TILE);
    const lift=solValide(behind)?Math.max(0,behind+1.5-location.height):0;
    if(lift>0){
      location.height+=lift;
      C.Cartographic.toCartesian(location,C.Ellipsoid.WGS84,origin);
    }
    viewer.camera.setView({destination:origin,
      orientation:{heading,pitch:-.218-Math.atan2(lift+2.35,8)+Math.atan2(2.35,8),roll:0}});
    el("speed").textContent=Math.round(Math.abs(v.speed)*3.6);
    el("info").textContent=paused?"Pause · P pour reprendre":
      !seen && (failed || elapsed>14)?"Aucune tuile visible · vérifier la couverture":
      !grounded ? elapsed>25 ? "Sol indisponible · R pour réessayer" : "Chargement de la chaussée…":
      !solValide(surface)?"Altitude maintenue…":
      failed?"Chargement partiel":"";
  });
  let last=performance.now();
  el("start").hidden=true;
  el("hud").hidden=el("help").hidden=false;
  viewer.useDefaultRenderLoop=true;
}
