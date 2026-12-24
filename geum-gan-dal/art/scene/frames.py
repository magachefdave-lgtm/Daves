# 단추와 틀을 칸 단위로 그린다. 결과 frames.json: {이름: {w,h,cut,px:[색 또는 '']}}
import numpy as np, json, math
from PIL import Image
H=lambda h: np.array([int(h[i:i+2],16) for i in (0,2,4)],float); X=lambda c: ''.join('%02x'%int(round(max(0,min(255,v)))) for v in c); mix=lambda a,b,t:a*(1-t)+b*t
def ramp(h, d=1.0): # 어두운 쪽은 남색으로, 밝은 쪽은 노란빛으로 기운 일곱 단
    b=H(h); D=H('3b0f2c') if b[0]>b[2]*1.25 else H('140f2e'); L=H('fff3cf'); return [mix(b,D,.80*d),mix(b,D,.58*d),mix(b,D,.34*d),mix(b,D,.15*d),b,mix(b,L,.26),mix(b,L,.55)]
BR=[H(c) for c in ('5a3518','8f5a22','c98a2e','f2c04c','ffe99a')]
def rr(w,h,r): # 모서리를 둥글린 안쪽 여부와 가장자리까지의 거리
    Y,Xx=np.mgrid[0:h,0:w].astype(float)+.5; qx=np.maximum(0,np.maximum(r-Xx,Xx-(w-r))); qy=np.maximum(0,np.maximum(r-Yy,Yy-(h-r))) if False else np.maximum(0,np.maximum(r-Y,Y-(h-r))); d=np.where((qx>0)&(qy>0),r-np.hypot(qx,qy),np.minimum(np.minimum(Xx,w-Xx),np.minimum(Y,h-Y))); return d
def box(h, kind='btn', w=26, hh=26, r=4):
    R=ramp(h); im=np.full((hh,w,3),-1.); d=rr(w,hh,r); Y,Xx=np.mgrid[0:hh,0:w]; ins=d>0.35
    im[ins]=R[4] if kind!='pan' else R[4]
    lip=4 if kind=='btn' else 2
    im[ins&(Y<hh)]=R[4]
    im[ins&(Y<=3)]=R[5] if kind=='btn' else R[4]
    im[ins&(Y>=hh-lip-3)&(Y<hh-lip)]=R[3]
    if kind=='btn': im[ins&(Y>=hh-lip-1)]=R[2]; im[ins&(Y>=hh-2)]=R[1]
    e=d<1.35
    im[ins&(d<2.4)&(Y<4)]=R[6] if kind=='btn' else R[5]; im[ins&(d<2.4)&(Xx<3)&(Y<hh-lip-1)]=R[5]; im[ins&(d<2.4)&(Xx>w-4)&(Y<hh-lip-1)]=R[3]
    im[ins&e]=R[0]
    if kind=='pan': # 안쪽 가는 선과 놋쇠 귀장식
        q=(d>=4)&(d<5); im[q]=R[3]; im[(d>=3)&(d<4)&(Y<6)]=R[5]*0+mix(R[4],R[5],.35)
        for sx in (0,1):
            for sy in (0,1):
                for a in range(1,9):
                    for b in range(1,9):
                        x=a if not sx else w-1-a; y=b if not sy else hh-1-b
                        if d[y,x]<1.35 or min(a,b)>3 or a+b>10: continue
                        c=BR[3] if (min(a,b)==2) else BR[2] if min(a,b)==1 else BR[1]
                        if sy and b<=1: c=BR[1]
                        im[y,x]=c
                x,y=(3 if not sx else w-4),(3 if not sy else hh-4); im[y,x]=BR[4]
    return im,(10,10,10+(1 if kind=='btn' else 0),10)
def paper():
    w,h=44,30; r=np.random.default_rng(4); B,L,S,S2,O=H('f7e9cb'),H('fff7e2'),H('e3c99f'),H('c9a876'),H('4b3440'); im=np.full((h,w,3),-1.); nt=lambda n,L:[1+int(i<2 or i>=n-2 or i in L) for i in range(n)]; top=nt(w,(6,7,33)); bot=[h-1-v for v in nt(w,(9,35,36,37))]; le=nt(h,(5,21)); ri=[w-1-v for v in nt(h,(6,7,22))]
    for y in range(h):
        for x in range(w):
            a,b,c,d=top[x],bot[x],le[y],ri[y]
            if 14<=x<30: a,b=1,h-2
            if 10<=y<20: c,d=1,w-2
            if not(a<=y<=b and c<=x<=d): continue
            q=min(y-a,b-y,x-c,d-x); v=B
            if y-a==1 or (x-c==1 and y<h-6): v=L
            if b-y<=3: v=S
            if b-y<=1: v=S2
            if d-x==1: v=S
            if q==0: v=O
            im[y,x]=v
    for x,y,n in [(5,5,3),(7,8,2),(36,6,3),(34,21,4),(6,22,3),(38,9,2)]: im[y,x:x+n]=S if y>12 else mix(B,S,.6)
    im[0:2]=np.where(im[0:2]<0,-1,im[0:2]); return im,(9,13,9,13)
def log(h, face='f6d9a2', ring='c98a4e'):
    w,hh=74,40; R=ramp(h,.8); im=np.full((hh,w,3),-1.); r=np.random.default_rng(6); O=H('2b1a2c')
    sh=[]
    for y in range(hh): t=(y-2)/(hh-5); sh.append(6 if t<.06 else 5 if t<.2 else 4 if t<.62 else 3 if t<.8 else 2 if t<.93 else 1)
    cx,ry,rx=w-11,hh/2-1.2,9.2
    for y in range(1,hh-1):
        j=[2,1,3,1,2,4,2,1,2,3][(y//2)%10]; 
        for x in range(j,w-10):
            v=R[sh[y]]
            if y in (9,10) and 9<=x<24: v=R[max(1,sh[y]-1)] if y==9 else R[min(6,sh[y]+1)]
            if y==16 and 14<=x<30: v=R[sh[y]-1]
            if y==26 and 7<=x<19: v=R[sh[y]-1]
            if y==22 and 40<=x<54: v=R[sh[y]-1]
            if y in(13,14) and 44<=x<56: v=R[sh[y]-1] if y==13 else R[min(6,sh[y]+1)]
            if x-j<1: v=O
            elif x-j<4: v=R[2] if y>8 else R[4]
            im[y,x]=v
        if y in(1,hh-2): im[y,j:w-10]=O
    F=[H(face),mix(H(face),H('ffffff'),.4),mix(H(face),H(ring),.45),H(ring)]
    for y in range(hh):
        for x in range(w-24,w):
            e=math.hypot((x+.5-cx)/rx,(y+.5-hh/2)/ry)
            if e<1.0:
                q=e*9.; im[y,x]=O if e>.9 else H(ring)*.8 if e>.8 else F[3] if int(q) in(5,) else F[2] if int(q) in(3,) else F[1] if e<.12 or (x<cx-2 and int(q)==6) else F[0]
    for a in range(3): im[hh//2-9+a,int(cx)-2+a]=F[3]
    return im,(15,24,15,28)
def crack():
    im=np.full((28,34,3),-1.); D,L=H('5a1626'),H('ff8a6a')
    def ln(P):
        for (a,b),(c,d) in zip(P,P[1:]):
            n=max(abs(c-a),abs(d-b))
            for i in range(n+1): x,y=round(a+(c-a)*i/n),round(b+(d-b)*i/n); im[y,x]=D; 
            for i in range(0,n+1): x,y=round(a+(c-a)*i/n),round(b+(d-b)*i/n); im[min(27,y+1),x]=L if im[min(27,y+1),x][0]<0 else im[min(27,y+1),x]
    ln([(33,2),(27,7),(24,6),(17,13),(13,12),(6,20),(1,26)]); ln([(17,13),(20,18),(18,23),(22,27)]); ln([(27,7),(29,13),(33,15)]); return im,None
def needle():
    P=['KKKKKKKKKKKKK','KRRRRRRRRRRRK','KRrrrrrrrrrDK','KrrWWWWWWWrDK','KrrrWWWWWrrDK','.KrrrWWWrrDK.','..KrrrWrrDK..','...KrrrrDK...','....KrrDK....','.....KDK.....','......K......']; C={'K':H('2b1a2c'),'R':H('ff9a8a'),'r':H('e8443c'),'D':H('a32438'),'W':H('fff6e2')}
    im=np.full((len(P),13,3),-1.); [im.__setitem__((y,x),C[c]) for y,l in enumerate(P) for x,c in enumerate(l) if c!='.']; return im,None
def bars():
    im=np.full((16,18,3),-1.)
    for y in (0,6,12): im[y:y+3,:]=H('fff3d6'); im[y+2,:]=H('b9a98f'); im[y+3,1:]=H('1a1636')
    return im,None
SET={'navy':box('2c3266','pan'),'plum':box('3a2850','pan'),'plank':box('9a4f3c'),'gold9':box('f0b13a'),'blue':box('3f5fae'),'green':box('2f7a5c'),'violet':box('74509e'),'red':box('c23442'),'teal':box('1f8d92'),'clay':box('d98a52'),'dusk':box('6b3f78'),'dark':box('2a2744'),'slate':box('a7b0c9'),'paper':paper(),'log':log('f0a748'),'hot':log('ff7a34','fff0a8','f79a3a'),'crack':crack(),'needle':needle(),'bars':bars()}
if __name__=='__main__':
    json.dump({k:{'w':v.shape[1],'h':v.shape[0],'cut':c,'px':[X(p) if p[0]>=0 else '' for p in v.reshape(-1,3)]} for k,(v,c) in SET.items()},open('frames.json','w'))
    def nine(v,c,W,HH):
        h,w=v.shape[:2]; t,r,b,l=c; o=np.zeros((HH,W,3))
        ys=[min(y,t+(y-t)*(h-t-b)//max(1,HH-t-b)) if y<HH-b and y>=t else y if y<t else h-(HH-y) for y in range(HH)]; xs=[l+(x-l)*(w-l-r)//max(1,W-l-r) if l<=x<W-r else x if x<l else w-(W-x) for x in range(W)]
        return v[np.ix_(ys,xs)]
    o=np.tile(H('22305c'),(330,290,1)); 
    def paste(k,x,y,W,HH): v=nine(*SET[k],W,HH) if SET[k][1] else SET[k][0]; m=v[...,0]>=0; o[y:y+v.shape[0],x:x+v.shape[1]][m]=v[m]
    paste('log',8,8,254,48); paste('hot',8,62,254,48); paste('paper',8,116,180,40); paste('navy',196,116,80,28); paste('plum',8,162,120,70); x=136
    for i,k in enumerate(['plank','gold9','blue','green','violet','red','teal','clay','dusk','dark','slate']): paste(k,136+(i%2)*72,152+(i//2)*28,68,26)
    paste('crack',10,240,0,0); paste('needle',60,245,0,0); paste('bars',84,245,0,0)
    Image.fromarray(o.clip(0,255).astype(np.uint8)).resize((290*4,330*4),0).save('frames.png')
