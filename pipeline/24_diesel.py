"""Bruit du moteur de la X1 : decoupe l'enregistrement (ralenti, montee en regime, deceleration) en boucles lues par app/moteur.worklet.js.
Le regime est suivi dans le son (raies de combustion), puis chaque passage est etire pour tourner a regime constant : une boucle fait un nombre
entier de cycles moteur, et toutes les boucles demarrent au meme angle de vilebrequin.   python3 24_diesel.py enregistrement.wav (mono, 44,1 kHz)
Sorties : app/sons/x1.bin (16 bits, 24 kHz) et app/sons/x1.json"""
import sys, json, wave, os, numpy as np
from scipy import signal
from scipy.interpolate import CubicSpline
w=wave.open(sys.argv[1]); r=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),'<i2')/32768; SR=24000; A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','app','sons')
# 1. frequence de combustion : somme des raies, puis chemin le plus regulier
h=441; n=8192; f,t,Z=signal.stft(x,r,nperseg=n,noverlap=n-h,nfft=4*n); L=np.log(abs(Z)+1e-5); L=L-signal.medfilt2d(L.astype('f4'),(61,1)); F=np.arange(22,86,.1); P=[1,.0,1.6,1,1,.6,.6,.5,.5]
Sc=sum(p*np.stack([np.interp(F*k,f,L[:,i],) for i in range(L.shape[1])],1) for k,p in enumerate(P,0) if k)
i0,i1=np.searchsorted(t,[4.4,54.6]); D=np.full((len(F),i1-i0),-1e9); B=np.zeros(D.shape,int); D[:,0]=Sc[:,i0]; m=9
for j in range(1,i1-i0):
    c=np.stack([np.roll(D[:,j-1],s)-abs(s)*.05 for s in range(-m,m+1)]); k=c.argmax(0); D[:,j]=c.max(0)+Sc[:,i0+j]; B[:,j]=np.clip(np.arange(len(F))-(k-m),0,len(F)-1)
p=[D[:,-1].argmax()]
for j in range(i1-i0-1,0,-1): p.append(B[p[-1],j])
fc=signal.savgol_filter(F[np.array(p[::-1])],15,2); tt=t[i0:i1]
# 2. phase exacte : on ramene la 2e harmonique (la plus forte) a zero et on suit ce qui reste
T=np.arange(int(tt[0]*r),int(tt[-1]*r))/r; X=x[int(tt[0]*r):int(tt[0]*r)+len(T)]; f0=np.interp(T,tt,fc); ph=2*np.pi*np.cumsum(f0)/r
for bande in(5,3):
    q=X*np.exp(-2j*ph); b,a=signal.butter(2,bande/(r/2)); q=signal.filtfilt(b,a,q); e=np.unwrap(np.angle(q)); ph=ph+e/2
fv=np.gradient(ph)*r/2/np.pi; fv=signal.filtfilt(*signal.butter(2,6/(r/2)),fv); cy=ph/(8*np.pi); rpm=fv*30      # 4 combustions par cycle
if '--trace' in sys.argv:
    for s in np.arange(4.6,54.4,1.): i=int((s-T[0])*r); print('%.1f s  %4.0f tr/min'%(s,rpm[i]),end=' | ')
    print()
# 3. boucles
env=np.sqrt(signal.filtfilt(*signal.butter(1,2/(r/2)),X**2).clip(1e-8)); ref=None; S=[]; out=[]; pos=0
def boucle(but,t0,t1,nmax,nmin,nom):
    global ref,pos
    i=np.where((T>=t0)&(T<=t1))[0]; j=i[np.argmin(abs(rpm[i]-but))]; c=cy[j]; best=None
    for N in range(nmax,nmin-1,-1):      # la plus longue fenetre ou le regime reste a 9 % du but
        a,b=c-N/2-.6,c+N/2+.6; a=max(a,cy[i[0]]); b=a+N+1.2
        if b>cy[i[-1]]: b=cy[i[-1]]; a=b-N-1.2
        if a<cy[i[0]]: continue
        k=(cy>a)&(cy<b); d=abs(rpm[k]/but-1).max()
        if d<.09 or N==nmin: best=(a,N,d); break
    a,N,d=best; m=int(round(SR*120/but)); u=a+.1+np.arange((N+1)*m)/m; g=np.interp(u,cy,np.arange(len(cy))); y=CubicSpline(np.arange(len(X)),X)(g) if len(X)<1e5 else None
    if y is None: s0,s1=int(g[0])-50,int(g[-1])+50; y=CubicSpline(np.arange(s0,s1),filt[s0:s1])(g); y=y/np.interp(g,np.arange(len(env)),env)
    moy=y[:N*m].reshape(N,m).mean(0); q=signal.resample(moy,512); Q=np.fft.rfft(q); Q[24:]=0; Q[0]=0      # cycle moyen, grave : cale l'angle sur la boucle precedente
    if ref is None: dec=0
    else: dec=int(round(np.fft.irfft(np.conj(ref)*Q,512).argmax()/512*m))
    y=np.roll(y[:],0); u=u+dec/m; g=np.interp(u,cy,np.arange(len(cy))); s0,s1=int(g[0])-50,int(g[-1])+50; y=CubicSpline(np.arange(s0,s1),filt[s0:s1])(g)/np.interp(g,np.arange(len(env)),env)
    z=y[:N*m].copy(); k=np.linspace(0,1,m); z[:m]=y[:m]*np.sin(k*np.pi/2)**2+y[N*m:(N+1)*m]*np.cos(k*np.pi/2)**2      # raccord d'un cycle
    moy=signal.resample(z.reshape(N,m).mean(0),512); Q=np.fft.rfft(moy); Q[24:]=0; Q[0]=0; ref=Q
    H_=abs(np.fft.rfft(z))**2; print('  part du son calee sur les combustions %.0f %%'%(100*sum(H_[max(0,4*N*k-1):4*N*k+2].sum() for k in range(1,60))/H_.sum()),end=' '); z/=np.sqrt((z**2).mean()); niv=float(env[int(g[len(g)//2])]); S.append(dict(c=nom,r=but,m=m,n=N,p=pos,v=round(niv,4))); out.append(z); pos+=len(z); print(nom,but,'cycles',N,'%.2f s'%(N*120/but),'ecart %.0f %%'%(d*100),'niveau %.3f'%niv,'cale %d'%dec)
filt=signal.filtfilt(*signal.butter(6,10500/(r/2)),X); filt=signal.filtfilt(*signal.butter(2,22/(r/2),'high'),filt)
RAL=float(np.median(rpm[(T>47)&(T<54)])); print('ralenti',round(RAL)); boucle(round(RAL),46.5,54.4,40,20,'ralenti')
for b,t0,t1 in((1070,34.2,36.6),(1250,5.2,9.4),(1550,5.5,9.4),(1800,9.8,20.4),(2050,9.8,20.4),(2300,9.8,20.4)): boucle(b,t0,t1,24,6,'charge')
ref=None if False else ref
for b,t0,t1 in((2150,21,29),(1800,21,30.5),(1480,29,30.8),(1150,31,33.4),(900,36.8,39.8)): boucle(b,t0,t1,24,8,'lache')
z=np.concatenate(out); k=.9/abs(z).max(); print('crete',abs(z).max().round(2)); (np.clip(z*k,-1,1)*32767).astype('<i2').tofile(A+'/x1.bin'); json.dump(dict(sr=SR,k=round(float(1/k),4),L=S),open(A+'/x1.json','w'),separators=(',',':')); print(round(os.path.getsize(A+'/x1.bin')/1e3),'ko')
