const cdn="https://cesium.com/downloads/cesiumjs/releases/1.147/Build/Cesium/";
let sdk;
export function loadCesium() {
  if(sdk) return sdk;
  window.CESIUM_BASE_URL=cdn;
  sdk=Promise.all(["Widgets/widgets.css","Cesium.js"].map((file,i)=>new Promise((resolve,reject)=>{
    const tag=document.createElement(i?"script":"link");
    if(i) tag.src=cdn+file;
    else {tag.rel="stylesheet";tag.href=cdn+file;}
    tag.onload=resolve;
    tag.onerror=()=>{tag.remove();reject();};
    document.head.appendChild(tag);
  }))).then(()=>window.Cesium).catch(()=>{sdk=null;throw Error();});
  return sdk;
}
