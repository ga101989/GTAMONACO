import * as T from "three";
import { turboDials, golfDials, formulaDials, gt3Dials } from "./cadrans.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { driverEye } from "./camera-voiture.js";
import { engineProfile } from "./moteur.js";



// Instruments intégrés au combiné du véhicule occupé.
export function instruments(radar) {
  const panel = new T.Group();
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const trim = new T.MeshStandardMaterial({color:0x15181c,roughness:.52,metalness:.28});
  const screen = new T.Mesh(new T.PlaneGeometry(1,1),
    new T.MeshBasicMaterial({map:texture,alphaTest:.5,toneMapped:false,fog:false}));
  panel.add(screen);
  panel.rotation.x = -.10;

  // Le GPS de console reprend les tracés, les missions et les repères du radar.
  const navigation = new T.Group();
  const map = new T.CanvasTexture(radar);
  map.colorSpace = T.SRGBColorSpace;
  const frame = new T.Mesh(new RoundedBoxGeometry(.169,.169,.022,3,.009),trim);
  frame.position.z = -.012;
  const display = new T.Mesh(new T.PlaneGeometry(.151,.151),
    new T.MeshBasicMaterial({map,toneMapped:false,fog:false}));
  const stand = new T.Mesh(new RoundedBoxGeometry(.092,.10,.045,2,.008),trim);
  stand.position.set(0,-.099,-.033);
  navigation.add(frame,display,stand);
  navigation.scale.setScalar(.82);
  navigation.rotation.set(-.28,-.28,0,"YXZ");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  function label(value,x,y,size,color) {
    ctx.fillStyle = color;
    ctx.font = "bold "+size+"px Arial,sans-serif";
    ctx.fillText(value,x,y);
  }
  function arc(x,y,radius,start,end,width,color) {
    ctx.beginPath();
    ctx.arc(x,y,radius,start,end);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  let previous;
  function paint(car,night,hour) {
    const profile = engineProfile(car);
    const speed = Math.round(Math.abs(car.speed)*3.6);
    const rpm = Math.round((car.engine?.rpm ?? profile.idle)/50)*50;
    const gear = car.engine?.gear ?? 1;
    screen.material.color.setScalar(1-.42*night);
    const id=car.spec?.id, boost=Math.round((car.engine?.boost ?? 0)*100)/100;
    const key = [id,speed,rpm,gear,night>.4,id==="turbo" ? Math.floor(hour*60) : 0,boost,car.instrumentFaces?.length ?? 0].join("/");
    if (previous === key) return;
    previous = key;


    const draw={turbo:turboDials,golf:golfDials,amr23:formulaDials,gt3:car.instrumentFaces?.length ? gt3Dials : null}[id];
    if(draw) {
      draw(ctx,{speed,rpm,gear,boost:profile.turbo ? boost/profile.turbo : 0,hour,night:night>.4,limit:profile.limit});
      texture.needsUpdate=true;
      return;
    }
    const red = "#ff483e", white = "#f4faff", grey = "#a9becb";
    ctx.clearRect(0,0,960,300);
    function gauge(x,radius,value,maximum,title,redline=false) {
      const y=150, start=.75*Math.PI, sweep=1.5*Math.PI;
      ctx.beginPath();
      ctx.arc(x,y,radius,0,Math.PI*2);
      ctx.fillStyle="#090b0d";
      ctx.fill();
      arc(x,y,radius-3,0,2*Math.PI,4,"#62676c");
      if(redline) arc(x,y,radius-14,start+sweep*.88,start+sweep,7,red);
      for(let i=0;i<=40;i++) {
        const angle=start+sweep*i/40;
        arc(x,y,radius-17,angle-.009,angle+.009,i%5 ? 7 : 14,white);
        if(i%5===0) label(Math.round(maximum*i/40),x+Math.cos(angle)*(radius-37),y+Math.sin(angle)*(radius-37),19,white);
      }
      label(title,x,y+radius*.42,16,grey);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(start+sweep*Math.min(1,value/maximum));
      ctx.fillStyle=red;
      ctx.fillRect(-12,-2,radius-10,4);
      ctx.restore();
      arc(x,y,5,0,Math.PI*2,8,"#34383b");
    }
    gauge(175,125,speed,320,"km/h");
    gauge(480,144,rpm/1000,profile.limit/1000,"×1000 tr/min",true);
    ctx.fillStyle="#151b1b";
    ctx.fillRect(414,228,132,34);
    label(speed+" km/h · "+(gear<0 ? "R" : gear),480,246,26,white);
    ctx.fillStyle="#090b0d";
    ctx.fillRect(686,64,198,190);
    label("RAPPORT",785,108,20,grey);
    ctx.fillStyle="#11191b";
    ctx.fillRect(738,190,94,58);
    label(gear<0 ? "R" : gear,785,221,42,white);
    texture.needsUpdate = true;
  }
  return (car,night,aspect,redraw,hour=12) => {
    const gps = car && car.type!==2 && car.spec?.id!=="amr23" && aspect>=1.55;
    radar.hidden = Boolean(gps);
    if (!gps) navigation.removeFromParent();
    if (!car || car.type===2) {
      panel.removeFromParent();
      return;
    }
    const embedded=car.instrumentFaces?.length>0;
    if(embedded) {
      panel.removeFromParent();
      for(const face of car.instrumentFaces) {
        const material=face.material;
        if(material.map!==texture) {
          material.map=material.emissiveMap=texture;
          material.needsUpdate=true;
        }
        material.emissiveIntensity=.12+.60*night;
      }
    } else if (panel.parent!==car.root) car.root.add(panel);
    const [x,y,z] = driverEye(car);
    const mounting = {
      gt3:[-.34,.89,-.405,.43,.135],
      turbo:[-.296,.855,-.43,.52,.163],
      golf:[-.35,.925,-.49,.43,.134],
      amr23:[0,.76,-.48,.23,.072],
    }[car.spec?.id] || [x,y-.275,z-.57,.40,.125];
    panel.position.set(...mounting.slice(0,3));
    panel.scale.set(mounting[3],mounting[4],1);
    if (gps) {
      if (navigation.parent!==car.root) {
        car.root.add(navigation);
        map.needsUpdate = true;
      }
      const gpsMount={gt3:[-.055,.91,-.305],turbo:[-.05,.89,-.225],golf:[-.07,.98,-.325]}[car.spec?.id];
      navigation.position.set(...(gpsMount || [x+.29,y-.19,z-.385]));
      if (redraw) map.needsUpdate = true;
      display.material.color.setScalar(.9-.50*night);
    }
    paint(car,night,hour);
  };
}
