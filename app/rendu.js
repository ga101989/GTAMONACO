import * as THREE from 'three';
import W, { U, arbresOmbre } from './world.js';
import { liste } from './visible.js';
import { cadre, entier } from './champ.js';
/* Chaîne de rendu : reflet planaire de la mer -> scène HDR + profondeur -> occlusion ambiante et brume volumétrique (demi-résolution)
   -> flou qui respecte les arêtes -> composition, tonalité, couleur d'écran, étalonnage. */
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const POS = `uniform sampler2D tD;uniform mat4 iP;uniform float rev;vec3 vp(vec2 u){float d=texture2D(tD,u).r;vec4 q=iP*vec4(u*2.-1.,rev>.5?d:d*2.-1.,1.);return q.xyz/q.w;}bool ciel(vec2 u){float d=texture2D(tD,u).r;return rev>.5?d<=0.:d>=1.;}`;
const BRUIT = `float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0,1);return mix(mix(mix(h31(i),h31(i+e.yxx),f.x),mix(h31(i+e.xyx),h31(i+e.yyx),f.x),f.y),mix(mix(h31(i+e.xxy),h31(i+e.yxy),f.x),mix(h31(i+e.xyy),h31(i+1.),f.x),f.y),f.z);}`;
export class Rendu {
  constructor(R, scene, cam, sun) {
    Object.assign(this, { R, scene, cam, sun, on: true, refl: true, flou: true, lissage: null, pasMir: 4, kMir: .8, kEff: .5, lEff: 900, portee: 130, rho: .0012, amb: new THREE.Color(), sol: new THREE.Color(), under: 0 });
    const f = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.A = f({ samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.B = f(); this.C = f(); this.M = f({ depthBuffer: true });
    this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.q);
    const m = (fr, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fr, uniforms: u, depthTest: false, depthWrite: false });
    const D = { tD: { value: this.A.depthTexture }, iP: { value: new THREE.Matrix4() }, rev: { value: 0 } }; this.D = D;
    this.mF = m(`varying vec2 v;${POS}${BRUIT}uniform mat4 iV,sM,P;uniform sampler2DShadow tS;uniform vec3 eye,sd;uniform vec2 px;uniform float ray,portee,rho,t,hs,bias;uniform int nA,nB;
      const float GA=2.39996323;float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      float jour(vec3 w){vec3 s=(sM*vec4(w,1.)).xyz;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z<0.||s.z>1.)return 1.;s.z+=rev>.5?-bias:bias;return texture(tS,s);}
      void main(){vec3 p=vp(v);bool cl=ciel(v);float z=-p.z,j=ign(gl_FragCoord.xy),ao=1.;
        if(!cl&&z<ray*220.){vec3 a=vp(v+vec2(px.x,0.))-p,b=p-vp(v-vec2(px.x,0.)),c=vp(v+vec2(0.,px.y))-p,d=p-vp(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
          float r=ray*P[1][1]*.5/z;r=clamp(r,px.y*3.,.18);float o=0.;for(int i=0;i<nA;i++){float k=(float(i)+j)/float(nA),g=float(i)*GA+j*6.2832;vec2 u=v+vec2(cos(g)*px.x/px.y,sin(g))*r*sqrt(k);if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)continue;vec3 s=vp(u)-p;float l=dot(s,s);o+=max(0.,dot(s,n)-.012*z*.12-.01)/(l+ray*ray*.02)*smoothstep(ray*ray*2.2,ray*ray*.3,l);}
          ao=clamp(1.-o*ray*2.385/float(nA),0.,1.);ao=mix(ao,1.,smoothstep(ray*120.,ray*220.,z));}
        vec3 w=(iV*vec4(p,1.)).xyz,dir=w-eye;float L=cl?portee*3.:length(dir);dir=cl?normalize((iV*vec4(p,0.)).xyz):dir/L;L=min(L,portee*3.);
        float T=1.,S=0.,st=L/float(nB);for(int i=0;i<nB;i++){float s=(float(i)+j)*st;vec3 q=eye+dir*s;float de=rho*exp(-max(q.y,0.)/hs)*(.35+1.3*n3(q*.035+vec3(t*.12,0.,t*.07)));float e=exp(-de*st);S+=T*(1.-e)*jour(q);T*=e;}
        float mu=dot(dir,sd),g=.72;float ph=.28+(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.16;gl_FragColor=vec4(S*ph,T,ao,z);}`,
      { ...D, iV: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, sM: { value: new THREE.Matrix4() }, tS: { value: null }, eye: { value: new THREE.Vector3() }, sd: { value: new THREE.Vector3() }, px: { value: new THREE.Vector2() }, ray: { value: 1 }, portee: { value: 130 }, rho: { value: .001 }, t: U.time, hs: { value: 70 }, bias: { value: .0006 }, nA: { value: 9 }, nB: { value: 12 } });
    this.mB = m(`varying vec2 v;uniform sampler2D tA;uniform vec2 d;void main(){vec4 c=texture2D(tA,v);vec3 s=c.xyz;float w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec4 q=texture2D(tA,v+d*float(i));float k=exp(-float(i*i)*.16)*max(0.,1.-abs(q.w-c.w)/(c.w*.035+.05));s+=q.xyz*k;w+=k;}gl_FragColor=vec4(s/w,c.w);}`, { tA: { value: null }, d: { value: new THREE.Vector2() } });
    this.mC = m(`varying vec2 v;${POS}uniform sampler2D tC,tF;uniform vec2 px;uniform vec3 amb,sol;uniform float fx,mblur,etal;uniform vec2 heure;uniform vec2 mcen;bool loin(vec2 u){return ciel(u)||-vp(u).z>2.;}/* l'habitacle suit l'œil : ni flouté, ni étalé sur la route */void main(){vec4 c=texture2D(tC,v);
      if(fx>.5){float z=ciel(v)?1e9:-vp(v).z;vec3 s=vec3(0.);float w=1e-5;for(int i=0;i<4;i++){vec4 q=texture2D(tF,v+(vec2(i&1,i>>1)-.5)*px);float k=1./(.02+abs(min(q.w,3e4)-min(z,3e4))/(min(z,3e4)*.02+.02));s+=q.xyz*k;w+=k;}s/=w;
        float lu=dot(c.rgb,vec3(.3,.6,.1));c.rgb*=mix(s.z,1.,clamp(lu*.55,0.,.6));c.rgb=c.rgb*s.y+amb*(1.-s.y)+sol*s.x;}
      if(mblur>.002&&loin(v)){vec2 d=(v-mcen)*mblur;float r=length(v-mcen);float m=smoothstep(.2,.6,r);vec3 acc=c.rgb;float tw=1.;for(int i=1;i<8;i++){float t=float(i)/8.;vec2 u=v-d*t;u=clamp(u,vec2(0.),vec2(1.));if(!loin(u))continue;acc+=texture2D(tC,u).rgb;tw+=1.;}c.rgb=mix(c.rgb,acc/tw,m);}
      gl_FragColor=vec4(c.rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      if(etal>0.){/* étalonnage, sur l'image finie. heure.x : soleil bas ; heure.y : nuit */vec3 g=clamp(gl_FragColor.rgb,0.,1.);g=mix(g,g*g*(3.-2.*g),.28-.24*heure.y);float l=dot(g,vec3(.2126,.7152,.0722));
        vec3 om=mix(vec3(-.012,.004,.013),vec3(-.008,.001,.03),heure.y),ha=mix(mix(vec3(.026,.006,-.02),vec3(.055,.01,-.04),heure.x),vec3(.022,.007,-.014),heure.y);
        g+=om*smoothstep(0.,.14,l)*(1.-smoothstep(.12,.55,l))+ha*smoothstep(.4,.85,l)*(1.-.6*smoothstep(.92,1.,l));
        float s=max(g.r,max(g.g,g.b))-min(g.r,min(g.g,g.b));l=dot(g,vec3(.2126,.7152,.0722));g=mix(vec3(l),g,1.+.3*(1.-smoothstep(.1,.75,s)));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,g,etal)+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}
      }`, { ...D, etal: { value: 1 }, heure: { value: new THREE.Vector2() }, tC: { value: this.A.texture }, tF: { value: this.B.texture }, px: { value: new THREE.Vector2() }, amb: { value: this.amb }, sol: { value: this.sol }, fx: { value: 1 }, mblur: { value: 0 }, mcen: { value: new THREE.Vector2(.5, .5) } });
    this.vc = new THREE.PerspectiveCamera(); this.n = 0; U.tMir.value = this.M.texture;
  }
  /* occlusion ambiante : na prises ; brume volumétrique : nb pas ; k : échelle de l'image de travail, l : sa largeur maximale */
  effets(na, nb, k, l) { const u = this.mF.uniforms; u.nA.value = na; u.nB.value = nb; this.kEff = k; this.lEff = l; }
  size(w, h, ms = 4) { if (this.A.samples !== ms) { this.A.samples = ms; this.A.dispose(); } this.A.setSize(w, h); const k = Math.min(this.kEff, this.lEff / w), a = Math.round(w * k), b = Math.round(h * k); this.B.setSize(a, b); this.C.setSize(a, b); { const m = Math.min(.5, 900 / w) * this.kMir; this.M.setSize(Math.round(w * m), Math.round(h * m)); } this.mF.uniforms.px.value.set(1 / a, 1 / b); this.mC.uniforms.px.value.set(1 / a, 1 / b); this.mir = 0; }
  pass(m, t) { this.q.material = m; this.R.setRenderTarget(t); this.R.render(this.qs, this.qc); }
  /* caméra symétrique par rapport au niveau de la mer ; ce qui est sous l'eau est écarté par uMir dans les matières */
  miroir() {
    const { R, cam, vc } = this, y0 = .18, p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), e = cam.matrixWorld.elements, dir = new THREE.Vector3(-e[8], -e[9], -e[10]), up = new THREE.Vector3(e[4], e[5], e[6]);
    vc.position.set(p.x, 2 * y0 - p.y, p.z); vc.up.set(up.x, -up.y, up.z); vc.near = cam.near; vc.far = cam.far; vc.fov = cam.fov; vc.aspect = cam.aspect; vc.updateProjectionMatrix(); vc.lookAt(p.x + dir.x, 2 * y0 - p.y - dir.y, p.z + dir.z); vc.updateMatrixWorld();
    const loin = p.y > 220, hid = ['mer', 'herbe', 'balcons', 'signalisation', 'divers', 'place', ...(loin ? ['arbres'] : [])].map(n => W.layers[n]).filter(l => l?.visible); hid.forEach(l => l.visible = false); const cut = W.layers.voirie.children.filter(m => m.visible && !['stone', 'concrete', 'parapet'].includes(m.userData.m)); cut.forEach(m => m.visible = false); const lots = W.lots.flat().filter(m => m.visible), masq = []; lots.forEach(m => m.visible = false); for (const T of W.treeT) for (const m of T.m) if (m.userData.masque && !m.userData.cache) { m.visible = true; masq.push(m); } W.ter.forEach(t => t.mesh.material = W.terC);
    const te = W.ter.map(t => t.mesh.geometry); W.ter.forEach(t => t.mesh.geometry = t.G[3] || t.mesh.geometry); const lointain = W.farMeshes.filter(m => loin && m.visible); lointain.forEach(m => m.visible = false);
    U.uMir.value = 1; R.setRenderTarget(this.M); R.clear(); R.render(this.scene, vc); U.uMir.value = 0; hid.forEach(l => l.visible = true); cut.forEach(m => m.visible = true); lots.forEach(m => m.visible = true); masq.forEach(m => m.visible = false); W.ter.forEach(t => t.mesh.material = W.terM); W.ter.forEach((t, i) => t.mesh.geometry = te[i]); lointain.forEach(m => m.visible = true);
    U.mMir.value.multiplyMatrices(vc.projectionMatrix, vc.matrixWorldInverse); this.mir = 1;
  }
  render(mer) {
    const { R, cam, sun, D } = this; this.n++; cam.updateMatrixWorld(); U.uRefl.value = this.refl && this.mir ? 1 : 0;
    this.garage?.prepareImage(); R.setRenderTarget(this.A); R.clear(); if (!this.garage?.seul) cadre(cam, () => R.render(this.scene, cam)); this.garage?.peint(); if (this.refl && mer && W.layers.mer.visible && (this.n % this.pasMir === 0 || !this.mir)) this.miroir(); D.iP.value.copy(cam.projectionMatrixInverse); D.rev.value = R.capabilities.reversedDepthBuffer ? 1 : 0;
    const sm = sun.shadow.map; this.mC.uniforms.fx.value = this.on && sm ? 1 : 0;
    if (this.on && sm) { const u = this.mF.uniforms; u.tS.value = sm.depthTexture || sm.texture; u.sM.value.copy(sun.shadow.matrix); u.iV.value.copy(cam.matrixWorld); u.P.value.copy(cam.projectionMatrix); u.eye.value.setFromMatrixPosition(cam.matrixWorld); u.sd.value.copy(sun.position).sub(sun.target.position).normalize(); u.portee.value = this.portee; u.rho.value = this.rho; u.ray.value = this.ray; this.pass(this.mF, this.B); const b = this.mB.uniforms, x = 1 / this.B.width, y = 1 / this.B.height; b.tA.value = this.B.texture; b.d.value.set(x, 0); this.pass(this.mB, this.C); b.tA.value = this.C.texture; b.d.value.set(0, y); this.pass(this.mB, this.B); }
    this.pass(this.mC, null);
  }
}
/* ombres : le décor est rendu une fois dans sa propre carte, redessinée seulement quand la zone ou le soleil change ; à chaque image on
   recopie cette carte et on y ajoute les véhicules. Le décor qui projette une ombre compte même s'il est caché à la caméra. */
export function ombres(R, sun, foyer) {
  const S = R.shadowMap, r0 = S.render, gl = R.getContext(), autos = new THREE.Group(); let copie = null; const st = { fixe: true, autos, n: 0, oublie() { copie?.depthTexture.dispose(); copie?.dispose(); copie = null; st.fixe = true; } };
  const fb = t => R.properties.get(t).__webglFramebuffer;
  const blit = (a, b) => { const w = a.width; R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(a)); R.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(b)); R.state.setScissorTest(false); gl.blitFramebuffer(0, 0, w, w, 0, 0, w, w, gl.DEPTH_BUFFER_BIT, gl.NEAREST); };
  S.render = (L, scene, cam) => { if (S.needsUpdate) entier(() => passe(L, scene, cam)); };
  const passe = (L, scene, cam) => {
    const rt = R.getRenderTarget(), half = sun.shadow.camera.right;
    if (st.fixe || !copie) {
      const pres = half <= 300, LI = liste(), v = LI.map(m => m.visible), va = autos.children.map(m => m.visible), lots = W.lots.flat(), vl = lots.map(m => m.visible); for (const m of LI) m.visible = m.userData.couche !== 'arbres' || !pres; lots.forEach(m => m.visible = false); autos.children.forEach(m => m.visible = false); if (pres) arbresOmbre(foyer(), half * 1.25);
      r0.call(S, L, scene, cam); LI.forEach((m, i) => m.visible = v[i]); lots.forEach((m, i) => m.visible = vl[i]); autos.children.forEach((m, i) => m.visible = va[i]); W.lotsO.forEach(m => m.visible = false); st.fixe = false; st.n++;
      const m = sun.shadow.map; if (!copie) { copie = new THREE.WebGLRenderTarget(m.width, m.height); copie.depthTexture = new THREE.DepthTexture(m.width, m.height, m.depthTexture.type); copie.depthTexture.format = m.depthTexture.format; R.setRenderTarget(copie); R.clear(); } blit(m, copie);
    } else blit(copie, sun.shadow.map);
    if (autos.children.some(m => m.visible)) { const c = R.clear; R.clear = () => { }; S.needsUpdate = true; r0.call(S, L, autos, cam); R.clear = c; } S.needsUpdate = false; R.setRenderTarget(rt);
  }; return st;
}
/* ombres douces : disque de 5 à 20 prises selon la finesse de la carte (réglage « Ombres »), 16 pour « High » */
export function ombresDouces() {
  const c = THREE.ShaderChunk, k = 'shadowmap_pars_fragment', a = c[k].indexOf('shadow = ('), b = c[k].indexOf(') * 0.2;', a); if (a < 0 || b < 0) return console.warn('ombres : gabarit inattendu');
  c[k] = c[k].slice(0, a) + 'int nP=shadowMapSize.x<1500.?5:shadowMapSize.x<2500.?9:shadowMapSize.x<3500.?16:20;shadow=0.;for(int i=0;i<nP;i++)shadow+=texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,nP,phi)*radius,shadowCoord.z));shadow/=float(nP);' + c[k].slice(b + 8);
}
