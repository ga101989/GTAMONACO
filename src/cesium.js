import { fromGeo, toGeo, heading } from "./geo.js";
import { longueur, sampleRoute } from "./route-cesium.js";
import { pose, valid } from "./vehicules.js";
import { altitude } from "./monaco.js";

// Aucun accès ion. Le terrain des deux moteurs est échantillonné dans le même
// repère métrique. Au-delà du périmètre de la carte, le relief rejoint la mer.
export function terrainTile(rect, size, height=altitude) {
  const values = new Float32Array(size*size);
  const deg = 180/Math.PI;
  for(let j=0;j<size;j++){
    const lat=(rect.north+(rect.south-rect.north)*j/(size-1))*deg;
    for(let i=0;i<size;i++){
      const lon=(rect.west+(rect.east-rect.west)*i/(size-1))*deg;
      const {x,z}=fromGeo(lon,lat);
      const margin=Math.min(2048-Math.abs(x),1024-Math.abs(z));
      if(margin>0) values[j*size+i]=Math.max(0,height(x,z))*Math.min(1,margin/160);
    }
  }
  return values;
}

function globe(C,container,credits,ready,failed) {
  const scheme=new C.GeographicTilingScheme();
  const terrainProvider=new C.CustomHeightmapTerrainProvider({
    width:33,height:33,tilingScheme:scheme,
    callback:(x,y,level)=>terrainTile(scheme.tileXYToRectangle(x,y,level),33)
  });
  const provider=new C.UrlTemplateImageryProvider({
    url:"https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0"+
      "&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM"+
      "&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg",
    rectangle:C.Rectangle.fromDegrees(7.375,43.699,7.48,43.775),
    maximumLevel:19,
    credit:new C.Credit("Photographies aériennes © IGN – Géoplateforme",true),
  });
  // Garder le terrain local visible tant que les photos ne sont pas arrivées.
  const request=provider.requestImage.bind(provider);
  provider.requestImage=(x,y,z,req)=>{
    const task=request(x,y,z,req);
    if(!task) return;
    return task.then(img=>{ if(z>=14) ready(); return img; });
  };
  const layer=new C.ImageryLayer(provider);
  const widget=new C.CesiumWidget(container,{
    scene3DOnly:true, baseLayer:layer,terrainProvider,skyBox:false,
    useDefaultRenderLoop:false,showRenderLoopErrors:false,creditContainer:credits,
    msaaSamples:1,orderIndependentTranslucency:false,
  });
  const scene=widget.scene;
  scene.screenSpaceCameraController.enableInputs=false;
  scene.globe.maximumScreenSpaceError=3.6;
  scene.globe.baseColor=C.Color.fromCssColorString("#225368");
  scene.globe.tileCacheSize=140;
  scene.backgroundColor=C.Color.fromCssColorString("#afcfe0");
  scene.renderError.addEventListener(failed);
  const camera=scene.camera;
  const dir=new C.Cartesian3(),up=new C.Cartesian3();
  const toWorld=(m,x,y,z,out)=>{
    out.x=.8*x+.6*z; out.y=.6*x-.8*z; out.z=y;
    return C.Matrix4.multiplyByPointAsVector(m,out,out);
  };
  return {
    render(view,night){
      widget.resize();
      const p=view.position,{lon,lat}=toGeo(p.x,p.z);
      const dest=C.Cartesian3.fromDegrees(lon,lat,Math.max(1,p.y));
      const basis=C.Transforms.eastNorthUpToFixedFrame(dest);
      view.updateMatrixWorld();
      const m=view.matrixWorld.elements;
      toWorld(basis,-m[8],-m[9],-m[10],dir);
      toWorld(basis,m[4],m[5],m[6],up);
      camera.frustum.fov=2*Math.atan(Math.tan(view.fov*Math.PI/360)*Math.max(1,view.aspect));
      camera.setView({destination:dest,orientation:{direction:dir,up}});
      layer.brightness=1-night*.72;
      widget.render();
    },
    destroy(){ if(!widget.isDestroyed()) widget.destroy(); }
  };
}

// Départ direct depuis le menu initial. Essayer plusieurs places pour éviter
// les voitures stationnées et ne déplacer le personnage qu'après validation.
export function departure(run,city){
  const v=run.cars[0],h=run.h;
  if(h.car || run.nearest(h)!==v) return false;
  const others=run.cars.filter(c=>c!==v);
  for(let d=168;d<212;d+=4){
    const {x,z,yaw}=sampleRoute(d);
    const p=v.p.clone().set(x,altitude(x,z)+.035,z);
    if(!valid({...v,p,yaw},city,others)) continue;
    run.action("e");
    if(h.car!==v) return false;
    v.p.copy(p);
    v.yaw=v.heading=h.yaw=yaw;
    v.lastX=x; v.lastZ=z;
    pose(v);
    h.p.copy(v.p);
    return true;
  }
  return false;
}

export function earthView({canvas,city,camera,orbit,run,startAtPort}){
  const C=window.Cesium;
  const container=document.getElementById("globe");
  const credits=document.getElementById("earthCredits");
  const label=document.getElementById("earthLabel");
  const locator=document.getElementById("locator");
  const modeButton=document.getElementById("earthMode");
  const tourButton=document.getElementById("tour");
  const driveButton=document.getElementById("drivePort");
  const base=city.ground.material, compile=base.onBeforeCompile;
  const mix={value:0};
  // Le canevas Three est prémultiplié. Le sol conserve son test de profondeur
  // et laisse voir l'orthophoto à distance sans effacer le marquage proche.
  base.onBeforeCompile=shader=>{
    compile(shader);
    shader.uniforms.photoBlend=mix;
    shader.fragmentShader="uniform float photoBlend;\n"+shader.fragmentShader.replace(
      "#include <dithering_fragment>",`#include <dithering_fragment>
      float photoAlpha=1.-photoBlend*(.13+.75*smoothstep(14.,90.,length(vViewPosition)));
      gl_FragColor *= photoAlpha;`);
  };
  let driveMode=0,flyMode=1,ready=false,broken=false,widget;
  let tour=-1, prevState="", lastCaption="", loadingSince=performance.now();
  function notifyError(){
    broken=true;
    mix.value=0;
    canvas.style.opacity="1";
    container.hidden=credits.hidden=locator.hidden=true;
    label.textContent="Cesium indisponible · Carte locale";
  }
  try{
    widget=globe(C,container,credits,()=>{ready=true;},notifyError);
  }catch(e){console.error("Initialisation de Cesium",e);notifyError();}
  window.addEventListener("pagehide",e=>{ if(!e.persisted) widget?.destroy(); });
  const change=()=>{
    if(prevState==="fly") flyMode=(flyMode+1)%3;
    else driveMode=(driveMode+1)%3;
    loadingSince=performance.now();
  };
  modeButton.onclick=change;
  const stopTour=()=>{tour=-1; tourButton.textContent="Visite du port";};
  tourButton.onclick=()=>{
    if(tour>=0) stopTour();
    else { tour=0; tourButton.textContent="Arrêter la visite"; }
  };
  document.querySelector("#survol select").addEventListener("change",stopTour);
  for(const id of ["closer","farther","vertical","land"])
    document.getElementById(id).addEventListener("click",stopTour);
  canvas.addEventListener("pointerdown",stopTour);
  canvas.addEventListener("wheel",stopTour);
  driveButton.onclick=()=>{
    if(departure(run,city)) startAtPort(run.h.car.yaw);
    else driveButton.textContent="Départ occupé · Réessayer";
  };
  const names=["Mixte","Photo","Locale"];
  const offline=()=>{ready=false;loadingSince=0;};
  window.addEventListener("offline",offline);
  window.addEventListener("online",()=>{loadingSince=performance.now();});
  return {
    change,
    hide(){
      label.hidden=locator.hidden=credits.hidden=true;
      canvas.style.opacity="1";
      container.hidden=true;
    },
    visit(dt){
      if(tour<0) return;
      tour=Math.min(longueur,tour+dt*13);
      const here=sampleRoute(tour), next=sampleRoute(tour+22);
      orbit.track(next,here.yaw);
      if(tour>=longueur) stopTour();
    },
    update(state,player,night){
      const fly=state==="fly", play=state==="play";
      if(!fly && tour>=0) stopTour();
      prevState=state;
      const mode=fly?flyMode:driveMode;
      const active=mode!==2 && !broken;
      const photo=active && ready && mode===1 && (fly||play);
      if(photo && play){
        const {x,y,z}=player.p;
        const a=player.car?.yaw??player.yaw;
        camera.position.set(x+Math.sin(a)*26,y+110,z+Math.cos(a)*26);
        camera.lookAt(x,y,z);
        camera.fov=47;
        camera.updateProjectionMatrix();
      }
      container.hidden=credits.hidden=!active;
      label.hidden=!(fly||play);
      locator.hidden=!(photo&&play);
      if(active){
        try { widget.render(camera,night); } catch(e) { console.error("Rendu Cesium",e);notifyError(); }
      }
      const available=active && ready && !broken;
      mix.value=available && !photo?1:0;
      canvas.style.opacity=photo&&!broken?"0":"1";
      const wait=!navigator.onLine || performance.now()-loadingSince>12000?"IGN indisponible · Carte locale":"Chargement IGN…";
      const caption=broken?"Cesium indisponible · Carte locale":mode===2?"Carte locale":
        !ready?wait:"Cesium · "+names[mode];
      const cap=play?" · "+Math.round(heading(player.car?.yaw??player.yaw))%360+"°":"";
      const text=caption+cap+"   /   C";
      if(lastCaption!==text){ label.textContent=text; lastCaption=text; }
      const modeLabel=names[flyMode]+" · C";
      if(modeButton.textContent!==modeLabel) modeButton.textContent=modeLabel;
      return photo&&!broken;
    }
  };
}
