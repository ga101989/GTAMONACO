import * as T from "three";

// Les UV des murs comptent les travées et les étages. Les décors utilisent
// le même matériau, afin de garder un seul appel de dessin par quartier.
const STONE = 0, VILLA = 1, GRID = 2, LOGGIA = 3, RIBBON = 4, RAIL = 5;
function facadeMaterial(night) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.night = night;
    shader.vertexShader = "attribute float styleId; varying vec3 tile;\n" +
      shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n tile = vec3(uv, styleId);");
    shader.fragmentShader = "varying vec3 tile; uniform float night;\n" +
      shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      vec2 footprint = clamp(fwidth(tile.xy)*.5, vec2(.001), vec2(.25));
      if (tile.z > 4.5) {
        // Verre teinté et main courante des balcons.
        float post = smoothstep(.486-footprint.x,.486+footprint.x,abs(fract(tile.x)-.5));
        float bar = max(post*min(.014/footprint.x,1.), step(.93,tile.y));
        diffuseColor.rgb = mix(vec3(.09,.19,.24)+tile.y*.12, vColor.rgb, bar);
      } else if (tile.z > .5 && tile.y > 0.) {
        vec2 a = fract(tile.xy), id = floor(tile.xy);
        float r = fract(sin(dot(id + floor(vColor.rg*90.),vec2(16.38,4.1)))*823.61);
        bool villa = tile.z < 1.5;
        bool grid = tile.z >= 1.5 && tile.z < 2.5;
        bool strip = tile.z > 3.5;
        float dx = abs(a.x-.5);
        float width = villa ? .194 : grid ? .416 : .492;
        float sill = strip ? .30 : grid ? .13 : .09;
        float lintel = strip ? .78 : .87;
        float edge = min(width-dx, min(a.y-sill,lintel-a.y));
        float aa = max(footprint.x,footprint.y);
        float frame = smoothstep(-.028-aa,-.028+aa,edge);
        float mullion = (1.-smoothstep(.013-aa,.013+aa,dx))*min(.013/aa,1.);
        float pane = smoothstep(-aa,aa,edge)*(1.-mullion);
        vec3 wall = diffuseColor.rgb;
        if (villa) {
          float shutter = step(dx,.372)*step(sill,a.y)*step(a.y,lintel);
          wall = mix(wall,vec3(.11,.21,.19)*(.84+.16*step(.5,fract(a.y*26.))),shutter);
          wall = mix(wall,vec3(.97,.91,.8),max(step(.942,a.y), frame));
        } else {
          if (!grid) wall = mix(wall,vec3(.95,.91,.85),step(.906,a.y));
          wall = mix(wall,vec3(.054,.103,.15),frame);
        }
        // Reflet du ciel à incidence rasante, voilages et embrasures ombrées.
        float fresnel = 1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));
        float sky = .19 + .43*r + .2*a.y + fresnel*fresnel*.42;
        vec3 glass = mix(vec3(.005,.017,.041),vec3(.19,.42,.59),sky*sky);
        if (strip) glass *= .61;
        if (r > .86 && a.x < .37) glass += vec3(.24,.21,.18);
        // Vitrines du rez-de-chaussée avec imposte et soubassement.
        if (id.y == 0. && (grid || villa)) {
          float opening = min(.451-dx,min(a.y-.05,.81-a.y));
          float transom = 1.-smoothstep(.012-aa,.012+aa,abs(a.y-.62));
          pane = smoothstep(-aa,aa,opening)*(1.-max(mullion,transom));
          wall = mix(wall,vec3(.035,.06,.062),smoothstep(-.037-aa,-.037+aa,opening));
          glass = glass*.74+vec3(.022,.012,.006)+.09*step(.62,a.y);
          if(a.y>.825 && a.y<.963) wall = r>.64?vec3(.34,.036,.035):vec3(.021,.109,.102);
        }
        diffuseColor.rgb = mix(wall,glass,pane);
        diffuseColor.rgb *= 1.-.34*smoothstep(.70,.94,a.y)*(1.-step(.94,a.y));
        totalEmissiveRadiance += night*pane*step(.61,r)*vec3(1.,.61,.26)*(.24+r*.48);
      }`);
  };
  return mat;
}

// Recherche d'un disque inscrit pour les équipements des toits concaves.
// Tester également les centres des triangles évite les cours intérieures.
function roofSpace(path, triangles) {
  const candidates = [path, ...triangles.map(t => t.map(i => path[i]))];
  let best = 0, center;
  for (const poly of candidates) {
    let x = 0, z = 0;
    for (const p of poly) { x += p[0]/poly.length; z += p[1]/poly.length; }
    let inside = false, radius = Infinity;
    for (let i = 0; i < path.length; i++) {
      const [a,b] = path[i], [c,d] = path[(i+1)%path.length];
      const u = c-a, v = d-b;
      if ((b>z) !== (d>z) && x < a+(z-b)*u/v) inside = !inside;
      const t = T.MathUtils.clamp(((x-a)*u+(z-b)*v)/(u*u+v*v || 1),0,1);
      radius = Math.min(radius, Math.hypot(x-a-t*u,z-b-t*v));
      if (radius <= best) break;
    }
    if (inside && radius > best) { best = radius; center = [x,z]; }
  }
  return { center, radius: Math.min(best,13) };
}

const ivory = new T.Color("#fcf4e3"), pearl = new T.Color("#eef3f6"),
  slate = new T.Color("#3e5061"), water = new T.Color("#69b6dc"),
  teak = new T.Color("#c7a582"), cement = new T.Color("#c7c5c0"),
  gridColors = ["#f5c5b5","#fae4a2","#ebe1ce","#e6eff8"].map(c => new T.Color(c));

// Une plage d'indices par emprise, toit et balcons inclus. Le centroïde
// pondéré par l'aire ne dépend pas du nombre de points dans les virages.
function footprint(path, start) {
  let area = 0, x = 0, z = 0;
  for (let i=0, j=path.length-1; i<path.length; j=i++) {
    const [a,b] = path[j], [u,v] = path[i];
    const cross = a*v - b*u;
    area += cross;
    x += (a+u)*cross;
    z += (b+v)*cross;
  }
  return {x:area ? x/(3*area) : path[0][0], z:area ? z/(3*area) : path[0][1],
    start, hidden:false};
}

// Conserver un seul appel de dessin par quartier. Si la couverture des tuiles
// change, ne recopier que les indices des quartiers concernés. Les sommets,
// les normales et le matériau sont partagés avec le rendu local d'origine.
function filterDistrict(geometry, ranges) {
  const index = geometry.index;
  let original;
  return covered => {
    let changed = false;
    for (const range of ranges) {
      const hide = !!covered?.(range.x, range.z, "osm");
      if (hide !== range.hidden) {
        range.hidden = hide;
        changed = true;
      }
    }
    if (!changed) return false;
    original ??= index.array.slice();
    let count = 0;
    for (let i=0; i<ranges.length; i++) {
      const {hidden, start} = ranges[i];
      if (hidden) continue;
      const end = ranges[i+1]?.start ?? original.length;
      index.array.set(original.subarray(start, end), count);
      count += end-start;
    }
    geometry.setDrawRange(0, count);
    if (count) index.needsUpdate = true;
    if (count === original.length) original = null;
    return true;
  };
}

// Les volumes ion sans texture ne fournissent pas les UV de nos façades.
export function dressBuildings(mesh, matrix, groups, ids, night) {
  const geo = mesh.geometry, a = geo.attributes;
  if (Array.isArray(mesh.material) || mesh.material.map) return;
  if (!a.normal) geo.computeVertexNormals();
  const normalMatrix = new T.Matrix3().getNormalMatrix(matrix);
  const p = new T.Vector3(), n = new T.Vector3();
  const count = a.position.count;
  const uv = new T.BufferAttribute(new Float32Array(count*2),2);
  const colors = new T.BufferAttribute(new Float32Array(count*3),3);
  const styles = new T.BufferAttribute(new Uint8Array(count),1);
  for (let i=0;i<count;i++) {
    const {min,max} = groups.get(ids?.getX(i) ?? 0);
    const h = max.y-min.y, seed = Math.abs(Math.round(min.x*157+min.z*359));
    const style = h<13 ? VILLA : [GRID, LOGGIA, RIBBON][seed%3];
    p.fromBufferAttribute(a.position,i).applyMatrix4(matrix);
    n.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMatrix);
    const roof = Math.abs(n.y)>.65;
    const c = roof ? (style===VILLA ? teak : cement) : gridColors[(seed>>3)&3];
    colors.setXYZ(i,c.r,c.g,c.b);
    styles.setX(i,roof ? STONE : style);
    // Projeter le long du mur pour conserver la largeur des fenêtres dans les virages.
    uv.setXY(i,((p.x-min.x)*n.z-(p.z-min.z)*n.x)/3.2,
      (p.y-min.y)*Math.max(1,Math.round(h/3.3))/Math.max(.01,h));
  }
  geo.setAttribute("uv",uv);
  geo.setAttribute("color",colors);
  geo.setAttribute("styleId",styles);
  mesh.material = facadeMaterial(night);
}

export function createFacades(scene, night) {
  const chunks = new Map(), mat = facadeMaterial(night);
  function building(path, y, h, color, roof) {
    const [x,z] = path[0], key = Math.floor(x/180)+"/"+Math.floor(z/180);
    if (!chunks.has(key)) chunks.set(key,{pos:[],uv:[],rgb:[],styles:[],indices:[],ranges:[]});
    const {pos,uv,rgb,styles,indices,ranges} = chunks.get(key);
    ranges.push(footprint(path,indices.length));
    const top = y+h, floors = Math.max(1,Math.round(h/3.3)), rise = h/floors;
    const seed = Math.abs(Math.round(x*157+z*359));
    const style = h < 13 || (h < 20 && seed%3 === 0) ? VILLA
      : [GRID, LOGGIA, RIBBON, LOGGIA, GRID][seed%5];
    const facade = style === GRID ? gridColors[(seed>>3)%4]
      : style === RIBBON ? pearl : new T.Color(color);
    const roofColor = style === VILLA ? new T.Color(roof || "#be7151") : cement;
    function vertex(p,Y,c,u=0,v=0,s=STONE) {
      pos.push(p[0],Y,p[1]);
      rgb.push(c.r,c.g,c.b);
      uv.push(u,v);
      styles.push(s);
    }
    function quad(a,b,c,d,lo,hi,col,s=STONE,u=0,v0=0,v1=1) {
      const i = styles.length;
      vertex(a,lo,col,0,v0,s); vertex(b,lo,col,u,v0,s);
      vertex(c,hi,col,u,v1,s); vertex(d,hi,col,0,v1,s);
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const points = path.map(p => new T.Vector2(...p));
    const winding = T.ShapeUtils.isClockWise(points) ? 1 : -1;
    const triangles = T.ShapeUtils.triangulateShape(points,[]);
    let longest = 0, axis;
    for (let i = 0; i < path.length; i++) {
      const a = path[i], b = path[(i+1)%path.length];
      const dx = b[0]-a[0], dz = b[1]-a[1], length = Math.hypot(dx,dz);
      if (length < .01) continue;
      const ux = dx/length, uz = dz/length;
      if (length > longest) { longest = length; axis = [ux,uz]; }
      const bays = Math.max(1,Math.round(length/(style === VILLA ? 3.05 : 3.65)));
      const bot = Math.min(-2,y-6);
      quad(a,b,b,a,bot,top,facade,style,bays,(bot-y)/rise,floors);
      const offset = (p,w,d) => [p[0]+ux*w-uz*d*winding,p[1]+uz*w+ux*d*winding];
      const rim = style === VILLA ? .32 : .17;
      const ra = offset(a,-.08,rim), rb = offset(b,.08,rim);
      quad(ra,rb,rb,ra,top-.32,top+.02,ivory);
      quad(ra,rb,b,a,top+.02,top+.02,ivory);
      // Seules les longues travées reçoivent un balcon saillant.
      if (length < 8 || style === GRID || (style !== LOGGIA && (i+seed)%2)) continue;
      const depth = style === LOGGIA ? 1.26 : .69;
      const left = offset(a,.42,0), right = offset(b,-.42,0);
      const p = offset(left,0,depth), q = offset(right,0,depth);
      for (let floor=1; floor<floors; floor++) {
        const Y = y+floor*rise;
        quad(left,right,q,p,Y,Y,cement);
        quad(p,q,q,p,Y-.23,Y,ivory);
        if (style === RIBBON) continue;
        quad(p,q,q,p,Y,Y+.97,ivory,RAIL,bays);
        quad(left,p,p,left,Y,Y+.97,ivory,RAIL,1);
        quad(q,right,right,q,Y,Y+.97,ivory,RAIL,1);
      }
    }
    for (const tri of triangles) {
      const i = styles.length;
      for (const j of tri) vertex(path[j],top,roofColor);
      indices.push(i,i+1,i+2);
    }
    // Les maisons de Missions ont déjà leurs propres toitures.
    if (!roof || h < 8 || !axis) return;
    const {center,radius} = roofSpace(path,triangles);
    if (radius < 3.1) return;
    const [cx,cz] = center, [ux,uz] = axis;
    function terrace(dx,dz,w,d,lo,hi,wall,cap=wall) {
      const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
        const u=(dx+i*w/2)*radius, v=(dz+j*d/2)*radius;
        return [cx+ux*u-uz*v,cz+uz*u+ux*v];
      });
      for(let i=0;i<4;i++){
        const a=corners[i], b=corners[(i+1)%4];
        quad(a,b,b,a,top+lo,top+hi,wall);
      }
      quad(...corners,top+hi,top+hi,cap);
    }
    if (style === VILLA) {
      terrace(-.47,0,.19,.2,0,1.3,facade);
      terrace(-.47,0,.24,.25,1.3,1.5,ivory,slate);
    } else if (radius>5 && seed%3===0) {
      terrace(0,0,1.59,1.02,0,.19,ivory,teak);
      terrace(-.22,0,.96,.58,.19,.29,ivory);
      terrace(-.22,0,.88,.50,.29,.31,water);
      for (const z of [-.29,0,.29]) terrace(.51,z,.30,.15,.19,.48,ivory);
    } else {
      terrace(0,0,1.32,.89,0,.22,ivory);
      terrace(0,0,1.16,.76,.22,1.96,slate);
      terrace(0,0,1.24,.84,1.96,2.18,pearl);
      terrace(0,0,1.08,.68,2.18,2.22,seed%2 ? teak : slate);
    }
  }
  function done() {
    const districts = [];
    for (const {pos,uv,rgb,styles,indices,ranges} of chunks.values()) {
      const g = new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
      g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
      g.setAttribute("styleId",new T.Uint8BufferAttribute(styles,1));
      g.setIndex(indices);
      g.computeVertexNormals();
      districts.push(filterDistrict(g,ranges));
      const mesh = new T.Mesh(g,mat);
      // Les sommets sont déjà exprimés dans le repère de la ville.
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
    chunks.clear();
    return covered => {
      let changed = false;
      for (const filter of districts) if (filter(covered)) changed = true;
      return changed;
    };
  }
  return {building,done};
}
