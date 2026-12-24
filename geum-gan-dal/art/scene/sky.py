# 하늘과 금 간 달. moon(n): n번째까지 금빛으로 이어진 달(0~6)
import numpy as np, math
from PIL import Image
H=lambda h: np.array([int(h[i:i+2],16) for i in (0,2,4)],float)
def fbm(x, seed, o=4):
    r=np.random.default_rng(seed); y=np.zeros_like(x,float); a=1
    for k in range(o):
        n=r.random(4096); t=x*(2**k); i=np.floor(t).astype(int); f=t-i; f=f*f*(3-2*f); y+=a*((1-f)*n[i%4096]+f*n[(i+1)%4096]-.5); a*=.5
    return y
def noise2(X,Y,seed,o=4):
    r=np.random.default_rng(seed); out=np.zeros_like(X,float); a=1
    for k in range(o):
        g=r.random((256,256)); x,y=X*2**k,Y*2**k; i,j=np.floor(x).astype(int),np.floor(y).astype(int); u,v=x-i,y-j; u,v=u*u*(3-2*u),v*v*(3-2*v); q=lambda a_,b_:g[(j+b_)%256,(i+a_)%256]
        out+=a*((1-v)*((1-u)*q(0,0)+u*q(1,0))+v*((1-u)*q(0,1)+u*q(1,1))-.5); a*=.5
    return out
def sky(W, H0, hor, mx, my, seed=5):
    """hor: 지평선 줄. (mx,my): 달 자리"""
    Y,X=np.mgrid[0:H0,0:W].astype(float); ramp=[H(c) for c in ['171a3d','1d2350','263066','31407f','40569a','5573b3','7294c6','98b4d6']]
    d=np.hypot(X-mx,(Y-my)); t=(Y/hor)**1.5*6.6+np.clip(1-d/150,0,1)**1.6*2.4+noise2(X/90,Y/26,3)*.5; bay=np.array([[0,2],[3,1]])/4+.125; t=t+(bay[(Y.astype(int)%2),(X.astype(int)%2)]-.5)*.22; im=np.array(ramp)[np.clip(t.astype(int),0,7)]
    r=np.random.default_rng(seed)
    for i in range(int(W*hor/420)):
        x,y=int(r.random()*W),int(r.random()**1.4*hor*.8)
        if d[y,x]<48: continue
        c=H(['e8eeff','9fb4e6','ffe6b8'][i%3]); im[y,x]=c
        if i%17==0 and 1<x<W-2 and 1<y: 
            for a,b in ((1,0),(-1,0),(0,1),(0,-1)): im[y+b,x+a]=H('7f95cf')
    # 구름: 달빛을 받은 윗면이 밝다
    for k,(cx,cy,w,h) in enumerate([(mx-120,my+30,70,13),(mx+104,my+8,62,12),(mx-34,my+58,84,12),(mx+150,my+52,60,11),(mx-190,my-8,60,11),(mx+30,my+84,110,13),(mx-150,my+78,90,12)]):
        top=np.full(W,1e9); xs=np.arange(W); u=(xs-cx)/w; m=abs(u)<1; body=h*np.sqrt(np.clip(1-u*u,0,1))*(.55+.9*abs(np.sin(xs*.13+k*2))*.6+.5*(fbm(xs/9,k+20)+.4)); top=np.where(m,cy-body,1e9); bot=cy+2+1.5*np.sin(xs*.2+k)
        for x in xs[m]:
            a,b=int(top[x]),int(bot[x]); 
            for y in range(max(0,a),min(H0,b)):
                q=(y-a); im[y,x]=H('c9d8f0') if q<1 else H('93abd8') if q<3+2*math.sin(x*.4) else H('6a85c0') if q<6+2*math.sin(x*.23+1) else H('4f68a8')
    # 산: 멀수록 하늘빛
    for amp,sc,base,cols,sd in [(58,70,-16,('5f7fb8','4d6aa6','44609b'),1),(40,46,2,('4a6aa0','37528a','2f477c'),2),(26,30,14,('35567f','274069','223a60'),3)]:
        x=np.arange(W)+400; f=hor+base-amp*(fbm(x/sc,sd,5)+.35); q=Y-f.astype(int)[None]; rid=fbm(x/7,sd+9,3)[None]; s_=noise2((X+Y*.5)/11,(Y+X*.35)/15,sd+30,3)
        c=np.where(((q<1)|((s_>.12)&(q<26)))[...,None],H(cols[0]),np.where((q<20+14*rid)[...,None],H(cols[1]),H(cols[2]))); im=np.where((q>=0)[...,None],c,im)
    return im.astype(np.uint8)
CR=[[(-3,-33),(-6,-24),(-1,-17),(-5,-9),(0,-2)],[(31,-10),(22,-8),(17,-12),(9,-5),(0,-2)],[(27,20),(19,15),(14,17),(8,8),(0,-2)],[(2,33),(5,24),(0,17),(4,9),(0,-2)],[(-26,20),(-19,13),(-13,14),(-8,5),(0,-2)],[(-32,-8),(-23,-10),(-17,-5),(-9,-7),(0,-2)]]
def line(P):
    o=[]
    for (a,b),(c,d) in zip(P,P[1:]):
        n=max(abs(c-a),abs(d-b)); o+=[(round(a+(c-a)*i/n),round(b+(d-b)*i/n)) for i in range(n+1)]
    return o
def moon(n, R=33, pad=22):
    S=2*(R+pad)+1; Y,X=np.mgrid[0:S,0:S]-(R+pad); d=np.hypot(X,Y); im=np.zeros((S,S,4),np.uint8); full=n>=6
    ramp=[H(c) for c in (['8f8fb0','b3aec0','d4cbc8','ebe2cf','f8f1dc','fffbee'] if not full else ['d9a24a','efc56a','f9de94','fdedb9','fff6d6','fffdf2'])]
    nrm=np.clip((-.45*X-.5*Y)/R+.74*np.sqrt(np.clip(1-(d/R)**2,0,1)),0,1); v=nrm*4.4+1.0+noise2((X+99)/9,(Y+99)/9,11)*1.6
    sea=noise2((X+60)/17,(Y+77)/17,8,3); v=v-1.3*(sea>.10)-.7*(sea>.24)
    for cx,cy,r in [(14,-16,5),(-14,15,6),(18,8,4),(-17,-13,4),(4,22,3),(-3,-24,3)]:
        e=np.hypot(X-cx,Y-cy); v=np.where(e<r-1,v-1.1,np.where((e<r+.4)&(X-cx+Y-cy>0),v+.9,np.where(e<r+.4,v-1.6,v)))
    v=v*(.62+.07*n); im[...,:3]=np.array(ramp)[np.clip(v.astype(int),0,5)]; im[...,3]=np.where(d<=R+.3,255,0)
    for i,P in enumerate(CR):
        for (x,y) in line(P):
            if math.hypot(x,y)>R+.3: continue
            a,b=y+R+pad,x+R+pad
            if i<n: im[b*0+a,b,:3]=H('ffd75a'); 
            else: im[a,b,:3]=H('20214a')
            for dx,dy in ((1,0),(0,1)):
                if im[a+dy,b+dx,3] and i<n and (x+y)%2==0: im[a+dy,b+dx,:3]=H('fff4b0')
                elif im[a+dy,b+dx,3] and i>=n and (dx or (x*3+y)%4==0): im[a+dy,b+dx,:3]=H('4b4a78')
    return im
def halo(im,mx,my,n,R=33):
    Y,X=np.mgrid[0:im.shape[0],0:im.shape[1]]; d=np.hypot(X-mx,Y-my); b=((X+Y)%2)*1.5; o=im.astype(float); c=H('ffe9b0') if n>=6 else H('a9c0ee')
    for r,a in ((R+5,.30),(R+11,.18),(R+20,.10)): m=(d<r+b)&(d>R); o[m]=o[m]*(1-a)+c*a
    return o.astype(np.uint8)
