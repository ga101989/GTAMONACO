import { terrainIon } from "./terrain-ion.js";
import { useTerrain } from "./monaco.js";
import data from "../dist/monaco.json" with {type:"json"};
import { loadCesium } from "./cesium-sdk.js";
// Le terrain est fixé avant la construction du maillage et des collisions.
// Le moteur de jeu reste seul responsable de la physique et du rendu.
export function prepareTerrain(launch){
  const dialog=document.getElementById("terrain");
  const field=document.getElementById("token");
  const status=document.getElementById("ionStatus");
  const submit=dialog.querySelector("button");
  const credits=document.getElementById("terrainCredits");
  const isolated=document.getElementById("isolated");
  isolated.checked=new URLSearchParams(location.search).get("cesium")==="seul";
  dialog.showModal();
  dialog.oncancel=e=>{e.preventDefault(); location.href="./index.html";};
  dialog.querySelector("form").onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled || !field.value.trim()) return;
    submit.disabled=true;
    const token=field.value.trim();
    field.value="";
    status.textContent="Connexion aux bâtiments 3D…";
    const assetId=document.getElementById("assetId").valueAsNumber;
    let C,credit,resource;
    try {
      C=await loadCesium();
      C.Ion.defaultAccessToken=token;
      resource=await C.IonResource.fromAssetId(assetId,{accessToken:token});
      if (!(resource instanceof C.IonResource) || resource.extension!=="json") throw Error();
      const heights=document.getElementById("useRelief").checked
        ? await terrainIon(C,data,c=>{credit=c;}) : null;
      const display=new C.CreditDisplay(credits);
      for(const c of resource.credits || []) display.addStaticCredit(c);
      if(credit) display.addStaticCredit(credit);
      display.beginFrame();
      display.endFrame();
      display.update();
      document.getElementById("ionBar").hidden=false;
      if(heights) useTerrain(heights);
    } catch {
      credits.replaceChildren();
      status.textContent="Connexion impossible. Vérifie le jeton, l’accès aux bâtiments 3D Tiles et le relief si coché.";
      submit.disabled=false;
      return;
    } finally {
      if(C) C.Ion.defaultAccessToken="";
    }
    dialog.close();
    launch({resource,assetId,isolated:isolated.checked});
  };
}
