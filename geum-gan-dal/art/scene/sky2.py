# 하늘을 색 번호로 그린다. 색표만 바꾸면 노을·밤·붉은 달·새벽이 된다. 번호: 0~7 하늘(위에서 아래), 8~10 별, 11~14 구름(밝은 곳부터), 15~23 산 세 겹(겹마다 능선, 몸, 그늘)
import numpy as np, math
from sky import noise2, fbm, H
def index(W, HH, hor, mx, my, seed=5, glow=True, clouds=()):
    Y,X=np.mgrid[0:HH,0:W].astype(float); d=np.hypot(X-mx,Y-my); t=(Y/hor)**1.5*6.6+(np.clip(1-d/150,0,1)**1.6*2.2 if glow else 0)+noise2(X/90,Y/26,3)*.5
    bay=np.array([[0,2],[3,1]])/4+.125; t=t+(bay[(Y.astype(int)%2),(X.astype(int)%2)]-.5)*.18; im=np.clip(t.astype(int),0,7); r=np.random.default_rng(seed)
    for i in range(int(W*hor/420)):
        x,y=int(r.random()*W),int(r.random()**1.4*hor*.8)
        if d[y,x]<50: continue
        im[y,x]=8+i%3
        if i%19==0 and 1<x<W-2 and 1<y:
            for a,b in ((1,0),(-1,0),(0,1),(0,-1)): im[y+b,x+a]=9
    for k,(cx,cy,w,h) in enumerate(clouds): # 구름: 둥근 덩어리를 겹쳐 쌓는다. 윗면이 달빛을 받는다
        q=np.random.default_rng(k*13+seed); top=np.full(W,1e9); xs=np.arange(W); n=int(w/7)+4; hi=np.full(W,-1.)
        for i in range(n):
            u=(i+.5)/n*2-1; bx=cx+u*w*.92+q.uniform(-3,3); rad=h*(1-u*u*.72)*q.uniform(.55,1.05)+2; by=cy-rad*.25*(1-abs(u)); e=np.sqrt(np.clip(rad*rad-(xs-bx)**2,0,None)); t_=np.where(abs(xs-bx)<rad,by-e*.85,1e9); m=t_<top; top=np.where(m,t_,top)
        for x in xs[(top<1e8)]:
            a=int(top[x]); b=int(cy+1+1.2*math.sin(x*.19+k)); s=.5+.5*math.sin(x*.31+k)
            for y in range(max(0,a),min(HH,b+1)): g=y-a; f=(y-a)/max(1,b-a); im[y,x]=11 if g<1 or (g<2 and s>.5) else 12 if g<3+2.5*s else 13 if f<.72 else 14
    for j,(amp,sc,base,sd) in enumerate([(56,74,-14,1),(38,46,4,2),(24,30,15,3)]):
        x=np.arange(W)+400; f=hor+base-amp*(fbm(x/sc,sd,5)+.35); q=Y-f.astype(int)[None]; rid=fbm(x/7,sd+9,3)[None]; s_=noise2((X+Y*.5)/11,(Y+X*.35)/15,sd+30,3)
        c=np.where((q<1)|((s_>.12)&(q<26)),15+j*3,np.where(q<20+14*rid,16+j*3,17+j*3)); im=np.where(q>=0,c,im)
    return im.astype(np.uint8)
mix=lambda a,b,t:a*(1-t)+b*t
def palette(ramp, star=('e8eeff','9fb4e6','ffe6b8'), cloud=None, hill=None):
    R=[H(c) for c in ramp]; C=[H(c) for c in cloud] if cloud else [mix(R[7],H('ffffff'),.45),mix(R[7],R[6],.5),mix(R[5],R[4],.4),mix(R[4],R[3],.4)]
    hz=hill or (mix(R[5],R[3],.35),mix(R[3],R[1],.55)); P=R+[H(c) for c in star]+C
    for j in range(3): b=mix(hz[0],hz[1],j/2); P+=[mix(b,R[7],.28-.07*j),b,mix(b,R[1],.28)]
    return [''.join('%02x'%int(round(max(0,min(255,v)))) for v in c) for c in P]
THEME={
 'dusk':palette(['2a2350','43306a','6a3f7c','97507f','c8667c','ea8a78','f7b184','ffd7a0']),
 'eve':palette(['1f1f4a','2f2a62','463a80','644b96','8c5fa3','b67aa9','dd9ab0','f7c3bf']),
 'night':palette(['171a3d','1d2350','263066','31407f','40569a','5573b3','7294c6','98b4d6']),
 'moon':palette(['14204a','1b2d62','274280','345c9e','4a7cba','6a9dcf','93bfdf','c4e0ec']),
 'red':palette(['24122c','3c1732','5c1f38','84293d','ad3a40','d15546','e97d57','f8ad78']),
 'dark':palette(['100e20','18142c','231c3c','32264c','47345c','6b4a62','a8744e','f0b758']),
 'dawn':palette(['1c2b4c','264264','325f7c','478193','68a2a4','96c0b0','c8dcbc','f3f0cf']),
 'ash':palette(['20202e','2b2c3c','383a4c','484b5e','5a5e72','70758a','8b90a3','aab0bf']),
}
