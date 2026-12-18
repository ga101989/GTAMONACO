import * as T from "three";

// Pavage local de 192 m en haute résolution. Seule la zone qui entoure
// la caméra est redessinée, après un déplacement d'au moins 24 m.
export function chaussee(material, roads, crossings, finishes) {
  const size = 192, pixels = 1536;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = pixels;
  const ctx = canvas.getContext("2d");
  const center = new T.Vector2(10000, 10000);
  const texture = new T.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = T.SRGBColorSpace;
  const streets = roads.filter(([w]) => w > 4).map(([w,p]) => {
    const box = new T.Box2();
    for (const [x,z] of p) box.expandByPoint(new T.Vector2(x,z));
    box.expandByScalar(w/2+2);
    return {w,p,box,path:null};
  });
  const tile = new T.Box2();
  const enabled = {value:0};
  function detail(url) {
    if(!url) return null;
    const texture=new T.TextureLoader().load(url);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=8;
    texture.colorSpace=T.NoColorSpace;
    return texture;
  }
  const asphalt=detail(finishes?.asphalt), stone=detail(finishes?.stone);
  const baseCompile = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    baseCompile(shader);
    Object.assign(shader.uniforms, {
      asphaltMap:{value:asphalt}, stoneMap:{value:stone}, detailMap:{value:texture}, roadCenter:{value:center}, showRoads:enabled,
    });
    shader.fragmentShader = `
      uniform sampler2D asphaltMap, stoneMap, detailMap;
      uniform vec2 roadCenter;
      uniform float showRoads;
    ` + shader.fragmentShader.replace("#include <map_fragment>", `
      #include <map_fragment>
      vec2 local = (vMapUv-.5)*vec2(4096.,-2048.) - roadCenter;
      // Dérivées avant le branchement pour conserver les niveaux de mipmap
      // au bord de la tuile. Au-delà de 92 m, le poids est déjà nul.
      vec2 dx = dFdx(local), dy = dFdy(local);
      float edge = max(abs(local.x),abs(local.y));
      if (showRoads > .5 && edge < 92.) {
        vec2 tileScale = vec2(1.,-1.)/${size}.;
        vec4 street = textureGrad(detailMap, .5+local*tileScale, dx*tileScale, dy*tileScale);
        float weight = 1.-smoothstep(68.,92.,edge);
        // Seuls les pixels de chaussée sombre reçoivent le grain de l’asphalte.
        float road = (1.-smoothstep(.10,.18,street.g))*street.a;
        vec2 uvRoad = (local + roadCenter)/6.;
        mat2 turn = mat2(.4,.3,-.3,.4);
        float grain = textureGrad(asphaltMap, uvRoad, dx/6., dy/6.).g;
        float asphaltBase = textureGrad(asphaltMap, turn*uvRoad, turn*(dx/6.), turn*(dy/6.)).g;
        float relief = clamp((grain*.8+asphaltBase*.2-.352)*2.65,-.48,.65);
        street.rgb *= 1.+road*relief*(1.-smoothstep(24.,82.,length(local)));
        diffuseColor.rgb = mix(diffuseColor.rgb, street.rgb, street.a*weight);
        // Le pavage suit le repère du monde, même quand la tuile est recentrée.
        // Préserver le sable, les bandes blanches, les parcs et les passages piétons.
        float warm = diffuseColor.r-diffuseColor.b;
        float paving = smoothstep(.31,.44,diffuseColor.r)*(1.-smoothstep(.76,.94,diffuseColor.r))
          *smoothstep(.028,.1,warm);
        float slab = textureGrad(stoneMap,(local+roadCenter)/4.3,dx/4.3,dy/4.3).g;
        diffuseColor.rgb *= 1.+clamp((slab-.483)*2.65,-.42,.3)*paving*weight;
      }
    `);
  };
  return camera => {
    const {x,y,z} = camera.position;
    enabled.value = y < 300 ? 1 : 0;
    if (!enabled.value || Math.max(Math.abs(x-center.x),Math.abs(z-center.y)) < 24) return;
    center.set(Math.round(x),Math.round(z));
    tile.setFromCenterAndSize(center,new T.Vector2(size,size));
    const nearby = streets.filter(s=>s.box.intersectsBox(tile));
    ctx.resetTransform();
    ctx.clearRect(0,0,pixels,pixels);
    ctx.scale(pixels/size,pixels/size);
    ctx.translate(-tile.min.x,-tile.min.y);
    ctx.lineJoin = ctx.lineCap = "round";
    // Réutiliser le tracé pour les six couches et les tuiles voisines.
    function stroke(street,w,color) {
      ctx.lineWidth=w;
      ctx.strokeStyle=color;
      if(typeof Path2D==="undefined") {
        ctx.beginPath();
        for(const [x,z] of street.p) ctx.lineTo(x,z);
        ctx.stroke();
        return;
      }
      if(!street.path) {
        street.path=new Path2D();
        for(const [x,z] of street.p) street.path.lineTo(x,z);
      }
      ctx.stroke(street.path);
    }
    for (const [extra,col] of [[3.4,"#cabfb0"],[.56,"#f1e7d8"],[.21,"#262b31"],[0,"#414551"],[-.72,"#d4d1c5"],[-1.02,"#414551"]])
      for (const street of nearby) stroke(street,street.w+extra,col);
    // Dégager les jonctions pour effacer les extrémités rondes du liseré.
    for (const {p,w} of nearby)
      for (const [x,z] of [p[0],p.at(-1)]) {
        ctx.beginPath();
        ctx.arc(x,z,w*.5,0,Math.PI*2);
        ctx.fillStyle="#414551";
        ctx.fill();
      }
    // Usure de la bande de roulement et raccord au caniveau.
    for(const {p,w} of nearby){
      const pad=w/2+2;
      for(let i=1;i<p.length;i++){
        const [x,z]=p[i-1],[a,b]=p[i];
        if(Math.max(x,a)+pad<tile.min.x || Math.min(x,a)-pad>tile.max.x ||
          Math.max(z,b)+pad<tile.min.y || Math.min(z,b)-pad>tile.max.y) continue;
        const d=Math.hypot(a-x,b-z);
        if(d<1) continue;
        ctx.save();
        ctx.translate(x,z);
        ctx.rotate(Math.atan2(b-z,a-x));
        for(const sign of [-1,1]){
          ctx.fillStyle="rgba(14,18,24,.13)";
          for(const j of [-.74,.74]) ctx.fillRect(0,sign*w*.25+j-.21,d,.42);
          if(d>22) {
            ctx.fillStyle="#262d34";
            ctx.fillRect(3,sign*(w*.5-.24)-.14,.62,.28);
            ctx.fillStyle="#69717a";
            for(let k=0;k<6;k++) ctx.fillRect(3+k*.11,sign*(w*.5-.24)-.14,.04,.28);
          }
        }
        ctx.restore();
      }
    }
    ctx.lineCap="butt";
    ctx.setLineDash([3.5,5]);
    for (const street of nearby) if (street.w>6) stroke(street,.16,"#f5f2e7");
    ctx.setLineDash([]);
    for(const {x,z,w,angle} of crossings) {
      if(Math.abs(x-center.x)>102 || Math.abs(z-center.y)>102) continue;
      ctx.save();
      ctx.translate(x,z);
      ctx.rotate(angle);
      ctx.fillStyle="#414551";
      ctx.fillRect(-2.2,-w/2+.6,4.4,w-1.2);
      ctx.fillStyle="#eae7d9";
      const n=Math.floor(w-1);
      for(let i=0;i<n;i++) ctx.fillRect(-1.55,i-(n-1)*.5-.26,3.1,.52);
      for(const sign of [-1,1]) ctx.fillRect(sign*2.35-.13,sign>0 ? .15 : -w*.5+.65,.26,w*.5-.8);
      ctx.restore();
    }
    texture.needsUpdate=true;
  };
}
