"""Bruits de moteur enregistres : decoupe des enregistrements libres en boucles a regime constant, lues par app/moteur.worklet.js (meme format
que 24_diesel.py). Le regime est suivi autour d'une trajectoire approximative relevee sur le spectrogramme, puis chaque passage est etire.
   python3 26_moteurs.py dossier_des_enregistrements [abarth porsche mercedes polo] [--trace dossier]        (numpy, scipy, soundfile)
Fichiers attendus dans le dossier : voir SOURCES (credits et adresses dans app/sources.html). Sorties : app/sons/<nom>.bin (16 bits, 32 kHz) et .json"""
import sys, json, os, glob, numpy as np, soundfile as sf
from scipy import signal
from scipy.interpolate import CubicSpline
SR=32000; ICI=os.path.dirname(os.path.abspath(__file__)); A=os.path.join(ICI,'..','app','sons')
# passages : (fichier, type, [(seconde, tr/min approximatif), ...]) ; boucles : (type, tr/min, numero du passage)
SOURCES=dict(
 abarth=dict(cyl=4,passages=[('ab500','ralenti',[(140.7,816),(145,816)]),('ab500','charge',[(135.9,1450),(137,1800),(138.4,2350),(139.8,3000)]),('ab500','charge',[(110,3390),(113,3750),(116,4300),(120,3750),(122,4100),(124,3200),(127.5,3950),(131,3930)]),('ab500','lache',[(148.2,4530),(151,3500),(153,4000),(155,2950),(156,2600),(158,1870),(159.4,1500)])]),
 porsche=dict(cyl=6,passages=[('gt3_991','ralenti',[(114.3,950),(116.9,950)],dict(verrou=12,marge=.05)),('gt3_991','charge',[(11.6,1000),(13,2120),(14.2,4960),(15.1,7600)]),('gt3_991','charge',[(53.8,3650),(55,5740),(57.3,8600)]),('gt3_991','lache',[(50.7,5500),(52,5400),(53.15,4950)]),('gt3_991','lache',[(101.15,3800),(101.5,2700),(102,1250)])]),
 # W212 : ralenti de l'E 500, le reste de l'E 63 AMG (V8 a vilebrequin en croix : une raie tous les demi-ordres)
 mercedes=dict(cyl=8,rangs=[(1.5,.8),(2,1),(2.5,1),(3,1),(3.5,1),(4,1),(4.5,.6),(5,.6)],passages=[('e500','ralenti',[(49.7,633),(52.3,633)],dict(verrou=9,marge=.04,rangs=[(4,.5),(7,.8),(9,1.2),(10,.6),(12,1)])),('e63','charge',[(19.2,1950),(19.6,2030),(20,2530),(20.4,3800),(20.8,5840)]),('e63','charge',[(21.5,4020),(22.5,5050),(23.2,5660)]),('e63','charge',[(24.1,4250),(26,5190),(26.85,5680)]),('e63','charge',[(27.7,4030),(31.6,4830)]),('e63','lache',[(17.85,3380),(18.2,2800),(18.8,1950)])]))# Polo : 4 cylindres turbo de Volkswagen Golf. Golf 7 sous 3 200 tr/min en charge, Golf 8 pour le ralenti, les hauts regimes et les lachers
SOURCES['polo']=dict(cyl=4,passages=[('golf8','ralenti',[(3.35,870),(3.8,840),(4.85,825)]),('golf7','charge',[(23.1,1800),(23.4,2010),(24,2600),(24.35,3300)]),('golf7','charge',[(42.2,2400),(42.5,2700),(43.2,3420),(43.45,3520)]),('golf7','charge',[(43.75,2780),(44,3000),(45,3870),(45.5,4150)]),
 ('golf8','charge',[(88.2,3450),(89,3700),(90,4500),(91,5200),(92.6,6660)]),('golf8','charge',[(101,3210),(102.9,4050)]),('golf8','charge',[(103.2,4200),(106.1,6550)]),
 ('golf8','lache',[(41.1,3640),(42,2900),(43.5,1440)]),('golf8','lache',[(56.4,3700),(58,2010)]),('golf8','lache',[(97.4,4900),(99,3600),(100.6,3210)])])
# voiture electrique : roulement et air releves dans l'habitacle, en boucle de 9 s ; le sifflement du moteur reste calcule (il suit la vitesse exacte)
def roulement(d):
    x,r=lis(d,'evgo'); y=signal.resample_poly(x[int(51.8*r):int(61.8*r)],SR,r); y=signal.sosfiltfilt(signal.butter(2,45/(SR/2),'high',output='sos'),y); n=9*SR; k=np.linspace(0,1,len(y)-n); z=y[:n].copy(); z[:len(k)]=y[:len(k)]*np.sin(k*np.pi/2)+y[n:]*np.cos(k*np.pi/2); z/=np.sqrt((z**2).mean()); z=np.tanh(z/3.5)*3.5; k=.95/abs(z).max(); (z*k*32767).astype('<i2').tofile(A+'/born.bin'); json.dump(dict(sr=SR,k=round(float(1/k),4),roule=1),open(A+'/born.json','w'),separators=(',',':')); print('  born',n*2//1024,'Ko')
def lis(d,k):
    x,r=sf.read(glob.glob(os.path.join(d,k+'.[owm][gap]*'))[0]); return (x if x.ndim==1 else x.mean(1)),r
def suit(x,r,pts,cyl,rangs=None,marge=.16,verrou=None):
    """regime instantane : somme des harmoniques, chemin regulier, puis phase exacte"""
    t0,t1=pts[0][0],pts[-1][0]; tp,rp=zip(*pts); a=max(0,int((t0-.4)*r)); X=x[a:int((t1+.4)*r)]; h=int(.01*r); n=int((.16 if t1-t0<4 else .24)*r)
    f,t,Z=signal.stft(X,r,nperseg=n,noverlap=n-h,nfft=4*n); t=t+a/r; L=np.log(abs(Z[f<2500])+1e-5); f=f[f<2500]; w=max(3,int(90/(f[1]))|1); L=L-signal.medfilt2d(L.astype('f4'),(w,1)); k=(t>=t0-.05)&(t<=t1+.05); t=t[k]; L=L[:,k]
    g=np.interp(t,tp,rp); q=np.linspace(1-marge,1+marge,121); e=cyl/2; O=rangs or [(.5*e,.4),(e,1.2),(1.5*e,.5),(2*e,1),(2.5*e,.4),(3*e,.7),(4*e,.6),(5*e,.4)]
    S=np.zeros((len(q),len(t)))
    for j in range(len(t)):
        for o,p in O: S[:,j]+=p*np.interp(g[j]*q*o/60,f,L[:,j])
    D=S.copy(); B=np.zeros(S.shape,int); m=7
    for j in range(1,len(t)):
        c=np.stack([np.where((np.arange(121)-s>=0)&(np.arange(121)-s<121),np.roll(D[:,j-1],s),-1e9)-abs(s)*.12 for s in range(-m,m+1)]); b=c.argmax(0); D[:,j]=c.max(0)+S[:,j]; B[:,j]=np.arange(121)-(b-m)
    p=[int(D[:,-1].argmax())]
    for j in range(len(t)-1,0,-1): p.append(int(np.clip(B[p[-1],j],0,120)))
    rpm=signal.savgol_filter(g*q[np.array(p[::-1])],11,2); T=np.arange(int(t0*r),int(t1*r))/r; Y=x[int(t0*r):int(t0*r)+len(T)]; T=T[:len(Y)]; f0=np.interp(T,t,rpm)*e/60; ph=2*np.pi*np.cumsum(f0)/r
    V=(verrou or e)/e
    for bande in (6,4):      # l'ordre de combustion est ramene a zero ; ce qui reste corrige la phase
        w=Y*np.exp(-1j*ph*V); F=signal.butter(2,bande/(r/2),output='sos'); z=signal.sosfiltfilt(F,w.real)+1j*signal.sosfiltfilt(F,w.imag); ph=ph+np.unwrap(np.angle(z))/V
    v=np.gradient(ph)*r/2/np.pi*60/e; s=signal.savgol_filter(v,int(.06*r)|1,2); f0=np.interp(T,t,rpm)
    if np.median(abs(s/f0-1))>.05: ph=2*np.pi*np.cumsum(f0*e/60)/r; s=f0
    return T,Y,ph/(2*np.pi*cyl),s,(t,rpm)
def boucles(nom,d,trace=None):
    D=SOURCES[nom]; cyl=D['cyl']; out=[]; S=[]; pos=0; P=[]; C={}
    for f,ty,pts,*o in D['passages']:
        o=dict(dict(rangs=D.get('rangs')),**(o[0] if o else {}))
        x,r=C.setdefault(f,lis(d,f)); T,Y,cy,rpm,tr=suit(x,r,pts,cyl,**o); Y=signal.sosfiltfilt(signal.butter(3,[35/(r/2),min(14500,.45*r)/(r/2)],'band',output='sos'),Y); env=np.sqrt(signal.sosfiltfilt(signal.butter(1,3/(r/2),output='sos'),Y**2).clip(1e-9)); P.append((f,ty,T,Y,cy,rpm,env,r,tr))
    ref=None
    for ty in ('ralenti','charge','lache'):
        L=[p for p in P if p[1]==ty]; lo=min(np.percentile(p[5],2) for p in L); hi=max(np.percentile(p[5],98) for p in L); nb=1 if ty=='ralenti' else max(3,int(round(np.log(hi/lo)/np.log(1.2)))+1); buts=[np.median(L[0][5])] if ty=='ralenti' else np.geomspace(lo*1.06,hi*.96,nb)
        for but in buts:
            best=None
            for p in L:      # la plus longue fenetre ou le regime reste proche du but
                f,_,T,Y,cy,rpm,env,r,_=p
                for tol in (.05,.08,.12,.17,.22):
                    ok=np.concatenate([[0],(abs(rpm/but-1)<tol).astype(int),[0]]); a=np.where(np.diff(ok)==1)[0]; b=np.where(np.diff(ok)==-1)[0]
                    for i,j in zip(a,b):
                        N=int(cy[j-1]-cy[i]-1.1)
                        if N>=(5 if tol<.1 else 3) and (best is None or min(N,40)-tol*60>best[0]): best=(min(N,40)-tol*60,p,i,j,min(N,40),tol)
            if best is None: print('   rien a',round(but)); continue
            _,p,i,j,N,tol=best; f,_,T,Y,cy,rpm,env,r,_=p; m=int(round(SR*120/but)); c=(cy[i]+cy[j-1])/2-(N+1)/2; w=np.arange(len(cy)); s=CubicSpline(np.arange(max(0,i-200),min(len(Y),j+200)),(Y/env)[max(0,i-200):min(len(Y),j+200)])
            def lit(dec): return s(np.interp(c+dec+np.arange((N+1)*m)/m,cy,w))
            def cycle(y): Q=np.fft.rfft(signal.resample(y[:N*m].reshape(N,m).mean(0),512)); Q[int(cyl*6):]=0; Q[0]=0; return Q
            y=lit(0); Q=cycle(y); dec=0 if ref is None else np.fft.irfft(np.conj(ref)*Q,512).argmax()/512; dec=dec-1 if dec>.5 else dec
            y=np.roll(y[:N*m],0) if False else y; z=y[:N*m].copy(); k=np.linspace(0,1,m); z[:m]=y[:m]*np.sin(k*np.pi/2)**2+y[N*m:(N+1)*m]*np.cos(k*np.pi/2)**2; z=np.roll(z,-int(round(dec*m))); ref=cycle(z)
            H=abs(np.fft.rfft(z))**2; o=sum(H[max(0,N*q-1):N*q+2].sum() for q in range(1,m//2)); z/=np.sqrt((z**2).mean()); niv=float(np.median(env[i:j])); S.append(dict(c=ty,r=int(round(but)),m=m,n=N,p=pos,v=niv,f=f)); out.append(z); pos+=len(z); print(f'  {nom} {ty:8s}{but:6.0f} tr/min  {N:2d} cycles {N*120/but:5.2f} s  ecart {tol*100:2.0f} %  niveau {niv:.3f}  periodique {100*o/H.sum():3.0f} %  a {T[i]:.1f} s')
    # niveaux : l'enregistrement mele des prises ; on garde une progression douce avec le regime
    for q in S: q['v']=round({'ralenti':.075,'charge':.13+.11*min(1,q['r']/({4:4500,6:8000,8:5500}[cyl])),'lache':.09+.09*min(1,q['r']/({4:4500,6:8000,8:5500}[cyl]))}[q['c']],4); q.pop('f')
    z=np.concatenate(out); z=np.tanh(z/3.2)*3.2; k=.95/abs(z).max(); (z*k*32767).astype('<i2').tofile(f'{A}/{nom}.bin'); json.dump(dict(sr=SR,k=round(float(1/k),4),L=S),open(f'{A}/{nom}.json','w'),separators=(',',':')); print(' ',nom,len(z)*2//1024,'Ko')
    if trace:
        import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
        F,ax=plt.subplots(1,len(P),figsize=(5*len(P),4.2))
        for a,(f,ty,T,Y,cy,rpm,env,r,tr) in zip(ax,P): f_,t_,Z=signal.stft(Y,r,nperseg=int(.12*r),noverlap=int(.1*r),nfft=int(.5*r)); m=f_<900; L=20*np.log10(abs(Z[m])+1e-6); a.pcolormesh(t_+T[0],f_[m],L,vmin=np.percentile(L,50),vmax=L.max(),cmap='magma'); [a.plot(T[::500],rpm[::500]*o*cyl/2/60,'c',lw=.5) for o in (1,2,3)]; a.set_title(f'{nom} {ty}')
        F.tight_layout(); F.savefig(f'{trace}/trace_{nom}.png',dpi=60)
if __name__=='__main__':
    tr=sys.argv[sys.argv.index('--trace')+1] if '--trace' in sys.argv else None; N=[a for a in sys.argv[2:] if a in SOURCES or a=='born'] or list(SOURCES)+['born']
    for n in N: roulement(sys.argv[1]) if n=='born' else boucles(n,sys.argv[1],tr)
