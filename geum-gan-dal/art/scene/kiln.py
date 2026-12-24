# 가마 화면. 아궁이 안쪽은 반지름 63칸, 곧은 벽 98칸으로 고정(실행 중에 불길과 그릇이 그 안에 그려진다). 바닥은 420번째 줄.
from kit import *; import kit
from mathutils import noise
P=40.; R0=63/P; LEG=98/P; W,H,BASE,D,CH=440,760,420,14.,2.3
def arch(r, n=40, leg=LEG): # 왼쪽 바닥에서 오른쪽 바닥까지
    return [(-r,leg*i/8) for i in range(8)]+[(-r*math.cos(math.pi*i/n),leg+r*math.sin(math.pi*i/n)) for i in range(n+1)]+[(r,leg*(7-i)/8) for i in range(8)]
def dome(n): # 가마 앞면의 바깥 윤곽
    o=[]
    for i in range(n): a=math.pi*i/(n-1); x=-math.cos(a)*2.98; z=4.95*max(0,math.sin(a))**.6; o.append((x*(1+.03*math.sin(a*7)),z))
    return o
def DOOR(k): # 불문: 아치 꼴 진흙판에 쇠띠와 불구멍
    A=arch(R0-.01); m=mat('8d6a5c',noise=.6,scale=3,c2='6b4d49'); V=[(x,.12,z) for x,z in A]+[(0,.12,1.4)]; k.add(V,[(len(A),i+1,i) for i in range(len(A)-1)]+[(len(A),0,len(A)-1)],m)
    I=mat('4a4a63',rough=.4,noise=.5,scale=9,c2='6a6a88',metal=.3); r=random.Random(3)
    for z in (.62,1.75,2.85):
        w=R0*2*.985 if z<LEG else 2*math.sqrt(max(0,R0**2-(z-LEG)**2))*.98; k.box((0,.07,z),(w,.1,.2),I,bevel=.02)
        for q in range(7): k.ball((-w/2+w*(q+.5)/7,0,z),.06,mat('a7a7c4',rough=.3),2)
    for x in (-.78,.78): k.box((x,.08,1.95),(.16,.08,3.5 if False else 3.2),I,bevel=.02)
    k.cyl((0,.06,2.3),.3,.12,I,n=20,M=Matrix.Rotation(math.pi/2,4,'X')); k.cyl((0,-.05,2.3),.19,.04,mat('ffb040',glow=4),n=16,M=Matrix.Rotation(math.pi/2,4,'X')); k.light((0,-.5,2.3),'ff9a3a',18,.1)
    for q in range(5): k.box((-1.2+.6*q,.1,.12),(.4,.1,.12),mat('ff8a3a',glow=1.6))
def tree(at,s,seed): pine(at,s,seed)
def lamp(k,c,r): # 한지 등: 바깥은 주황, 가운데는 밝게, 세로 살과 위아래 테
    O=[(-1.2,.5),(-.8,.92),(0,1.04),(.8,.92),(1.2,.5)]; k.lathe(c,[(z*r,q*r) for z,q in O],mat('f0802c',glow=.75),20); D=mat('6b3426')
    for z,q,g,col in ((0,.74,1.0,'ffb84a'),(0,.42,2.2,'ffe9a0')): k.ball((c[0],c[1]-r*(1.04-.22*q),c[2]+z),r*q,mat(col,glow=g),3,(1,.42,1.22))
    for a in (-68,-34,0,34,68):
        a=math.radians(a); P=[Vector((c[0]+math.sin(a)*q*r*1.03,c[1]-math.cos(a)*q*r*1.03-(.09*r if abs(z)<1 else 0),c[2]+z*r)) for z,q in O]; [k.beam(p,q,.013,D,4) for p,q in zip(P,P[1:])]
    for z in (-1.28,1.24): k.cyl((c[0],c[1],c[2]+z*r),.56*r,.06,mat('2e222f'),n=14)
    k.beam((c[0],c[1],c[2]-1.3*r),(c[0],c[1],c[2]-1.9*r),.03,mat('d8433a'),5); k.light((c[0],c[1]-.4,c[2]-.2),'ff9a3c',60,.2)
def scene(fire=1.0, spp=96, out='k', door=False):
    reset(); r=random.Random(4); k=Kit(); CL=mat('b2553a',noise=.55,scale=2.2,c2='7c3a34',rough=.9); BR=['c9673f','b65738','d97f4d','a94c38']
    A=arch(R0+.02); O=dome(len(A)); n=len(A)
    # 앞면: 진흙 벽(조금 울퉁불퉁하게)
    V=[]; F=[]; M=9
    for i in range(n):
        for j in range(M): t=j/(M-1); x=A[i][0]*(1-t)+O[i][0]*t; z=A[i][1]*(1-t)+O[i][1]*t; V.append((x,.35*t**2.2+.07*noise.noise(Vector((x*1.4,z*1.4,0))),max(0,z)))
    F=[(i*M+j,(i+1)*M+j,(i+1)*M+j+1,i*M+j+1) for i in range(n-1) for j in range(M-1)]; k.add(V,F,CL,smooth=True)
    # 몸통: 뒤로 둥글게
    k.grid(lambda u,v:(lambda a,q:(-math.cos(a)*2.98*q*(1+.03*math.sin(a*7))+.05*noise.noise(Vector((u*9,v*6,1))),.35+5*v,4.95*max(0,math.sin(a))**.6*q))(math.pi*u,math.sqrt(max(0,1-(v*.96)**2))),60,24,CL)
    # 아궁이 안
    B2=mat('2c1a2c',noise=.6,scale=4,c2='43242e'); V=[(x,.0,z) for x,z in A]+[(x*.94,2.6,z*.97) for x,z in A]; k.add(V,[(i,i+1,n+i+1,n+i) for i in range(n-1)],B2,smooth=True); V=[(0,2.6,1.2)]+[(x*.94,2.6,z*.97) for x,z in A]; k.add(V,[(0,i,i+1) for i in range(1,n)]+[(0,n,1)],B2)
    for q in range(9): # 안쪽 벽돌 줄
        z=.25+q*.42; [k.box((-1.4+.62*c+(.31 if q%2 else 0),2.57,z+.21),(.57,.06,.36),mat(['3a2030','4a2832','331c2c'][(q*5+c*3)%3],noise=.5,scale=5,c2='54303a'),bevel=.03) for c in range(6)]
    k.box((0,1.3,.02),(3.2,2.8,.06),mat('4a2628',noise=.6,scale=6,c2='7a3527'))
    for q in range(70): x,y,g,c=r.uniform(-1.5,1.5),r.uniform(.1,2.3),r.choice([1.5,3,1.2,0]),r.choice(['ff6a2a','ff9a3a','e8432a','5a2a2a']); k.ball((x,y,.08),r.uniform(.05,.12),mat(c if fire else '4a4450',glow=g*fire),1)
    if door: DOOR(k)
    # 벽돌 띠
    L=arch(R0+.22,40); m=23
    for q in range(m):
        t=(q+.5)/m*(2*LEG+math.pi*(R0+.22)); rr=R0+.22
        if t<LEG: x,z,a=-rr,t,0
        elif t>LEG+math.pi*rr: x,z,a=rr,2*LEG+math.pi*rr-t,0
        else: a=(t-LEG)/rr; x,z,a=-rr*math.cos(a),LEG+rr*math.sin(a),a
        w=(2*LEG+math.pi*rr)/m; k.box((x,-.06,z),(.44,.34,w*.93),mat(BR[q%4],noise=.5,scale=5,c2='8f4236'),ry=a,bevel=.045)
    # 흙벽에 박힌 돌과 기와 조각, 금
    for q in range(34):
        a=r.uniform(.25,2.9); t=r.uniform(.55,.93); x=-math.cos(a)*2.98*t; z=4.95*math.sin(a)**.6*t
        if math.hypot(x,max(0,z-LEG))<2.12 or (z<LEG and abs(x)<2.12): continue
        if q%3: rock(k,(x,.3*t**2.2-.02,z),r.uniform(.1,.2),q,'9c6a5a','c08a70')
        else: [k.box((x,.3*t**2.2-.05,z+.07*j),(.42-.05*j,.16,.045),mat('4a4660' if j%2 else '5d5874'),ry=r.uniform(-.12,.12)) for j in range(3)]


    # 굴뚝
    k.cyl((0,1.4,4.4),.62,1.35,CL,.5,n=20); k.cyl((0,1.4,5.6),.68,.24,mat('d07a4c',noise=.5,scale=5,c2='a9553c'),.66,n=20)
    for q in range(10): a=q*.63; k.box((.62*math.cos(a),1.4+.62*math.sin(a),5.0),(.34,.3,.2),mat(BR[q%4]),rz=a,bevel=.03)
    # 밑돌
    for sx in(-1,1):
        x=1.98
        while x<3.5: w=r.uniform(.5,.85); rock(k,(sx*(x+w/2),-.15+.1*x*.3,.18),w*.62,int(x*9)+sx,'8b8792','b6b1b6'); x+=w*.9
        for q in range(3): rock(k,(sx*(2.25+q*.4),.05+.12*q,.6),.3,q+sx*5,'7d7986','a5a0a8')
    # 이끼와 풀
    for q in range(16): a=r.uniform(.5,2.6); k.ball((-2.95*math.cos(a),.75+r.uniform(0,.8),4.72*math.sin(a)**.6+.08),r.uniform(.14,.3),mat('3d7a58',noise=.4,scale=8,c2='6fae6a'),2,(1.3,1,.4),.5,q,3)
    # 뒤로 오르는 가마 칸들
    for q,(x,y,s) in enumerate([(3.9,5.5,.72),(6.2,9,.7)]):
        z=.7+.95*q; k.grid(lambda u,v:(x-math.cos(math.pi*u)*3.0*s*math.sqrt(max(0,1-(v*.98)**2)),y+4*v*s,z+4.0*s*max(0,math.sin(math.pi*u))**.7*math.sqrt(max(0,1-(v*.98)**2))),30,12,CL); k.box((x-.9,y-.03,z+1.0),(.62,.2,.7),mat('ffb24a',glow=2),bevel=.1)
    # 장작더미(오른쪽 뒤), 항아리와 등(왼쪽)
    lg=mat('7d5040',noise=.6,scale=7,c2='5c3a35'); 
    for q in range(4):
        for i in range(5-q): x,z=3.0+.42*i+.21*q,.2+.36*q; k.cyl((x,-1.6,z),.2,1.5,lg,n=12,M=Matrix.Rotation(-math.pi/2,4,'X')); k.cyl((x,-1.6,z),.165,.03,mat('f1c88e'),n=12,M=Matrix.Rotation(math.pi/2,4,'X')); k.cyl((x,-1.63,z),.1,.02,mat('c98f55'),n=10,M=Matrix.Rotation(math.pi/2,4,'X')); k.cyl((x,-1.65,z),.05,.02,mat('f1c88e'),n=8,M=Matrix.Rotation(math.pi/2,4,'X'))
    on=[(0,.3),(.15,.46),(.55,.6),(.95,.56),(1.2,.4),(1.28,.34),(1.34,.42),(1.42,.42)]
    for x,y,s,c in [(-2.95,-1.3,.92,'6b3a34'),(-3.9,-1.0,1.2,'53303a'),(-2.35,-2.1,.55,'8a5040')]:
        k.lathe((x,y,0),[(z*s,q*s) for z,q in on],mat(c,rough=.22),28); k.lathe((x,y,1.42*s),[(0,.46*s),(.08*s,.44*s),(.16*s,.2*s),(.24*s,.1*s),(.3*s,.02)],mat(c,rough=.3),24)
    k.cyl((-3.2,-1.9,0),.07,4.3,mat('7a4a38',noise=.5,scale=8,c2='96634a')); k.box((-2.85,-1.9,4.2),(.95,.09,.09),mat('7a4a38')); k.beam((-2.46,-1.9,4.2),(-2.46,-1.9,3.9),.02,mat('2e222f'),4); lamp(k,(-2.46,-1.9,3.62),.27)
    # 땅
    def gz(x,y): return .10*noise.noise(Vector((x*.5,y*.5,5)))+.04*noise.noise(Vector((x*2,y*2,5)))+(.42*max(0,y-3) if y>3 else 0)*.32+max(0,abs(x)-6)*.08
    me=k.grid(lambda u,v:(-16+32*u,-13+43*v,gz(-16+32*u,-13+43*v)-(.1 if -13+43*v>-3 else 0)),220,260,mat('7a5a50',noise=.5,scale=1.3,c2='4f4a55'))
    k.grid(lambda u,v:(-20+40*u,3.8+30*v,gz(-20+40*u,3.8+30*v)+.02+.35*min(1,abs(-20+40*u)/8)),80,80,mat('2f5f52',noise=.5,scale=1.2,c2='447a5c'))
    for q in range(26): # 디딤돌
        y=-1.0-(q//3)*1.0-r.uniform(0,.25); x=(-1+q%3)*(1.15)+r.uniform(-.2,.2)+(.5 if (q//3)%2 else 0); rock_=k.ball((x,y,gz(x,y)-.12),.52,mat('6f6672',noise=.6,scale=2.5,c2='8d8490'),3,(1,.72,.16),.35,q,1.5)
    for _ in range(150): x,y=r.uniform(-7,7),r.uniform(-9.5,-1.2); rock(k,(x,y,gz(x,y)-.08),r.uniform(.04,.14),_,'8a7b78','b09c90')
    for _ in range(500):
        x,y=r.uniform(-9,9),r.uniform(-9.5,6); 
        if abs(x)<2.6-.05*min(0,y+1) or r.random()>.8: continue
        c=r.choice(['3a7f62','4f9a6b','2c6655']); z=gz(x,y)-.1
        for q in range(4): k.beam((x+q*.06,y,z),(x+(q-1.5)*.16,y,z+r.uniform(.22,.5)),.028,mat(c),4)
        if r.random()<.1: k.ball((x,y,z+.5),.07,mat(r.choice(['ffd36b','ffe9f0','ff9db0'])),1)
    for i,(x,y,s) in enumerate([(-6.6,3.6,2.2),(-9.6,6.5,2.6),(7.9,2.6,2.3),(10.6,7,2.7),(-12.5,12,3),(-5.0,14,2.6),(13.5,13,3),(-9,19,3)]): tree((x,y,gz(x,y)),s,i+3)
    for x,y in [(-5.9,1.0),(5.6,.4),(-7.2,-1.5),(7.0,-1.2),(6.2,-4.2),(-6.4,-4.6)]: bush((x,y,gz(x,y)),1.9,x,flower='ffb3c7')
    world('2f4390',.55); sun((.62,.62,-.75),'cfdcff',2.5,.05); sun((.75,-.75,-.5),'9db8ff',3.2,.05); sun((-.8,.2,-.5),'8a6ad0',.35)
    if fire: k.light((0,-1.5,1.0),'ff8038',250*fire,.7); k.light((0,1.2,.35),'ff6a2a',26*fire,.5); k.light((0,-3.4,.7),'ff8a4a',60*fire,.8)
    c=cam((0,-D,CH),(0,0,CH),W,H,lens=P*D/W*36); c.data.shift_y=((BASE-CH*P)-H/2)/W*-1*-1
    p=os.path.abspath(out); render(p+'.png',spp); return depth(p+'.exr')
def props(): # 던지는 장작 여덟 각도와 쌓인 장작 한 개. 32칸 네모
    for q in range(9):
        reset(); k=Kit(); lg=mat('9a6248',noise=.6,scale=6,c2='6b4038'); a=q*math.pi/4 if q<8 else 0; L=.62 if q<8 else .5
        M=(Matrix.Rotation(a,4,'Y')@Matrix.Rotation(.5,4,'X') if q<8 else Matrix.Rotation(math.pi/2-.42,4,'X')@Matrix.Rotation(.3,4,'Y')); k.M=M
        k.cyl((0,0,-L/2),.17,L,lg,n=14)
        for z in(-L/2-.012,L/2): k.cyl((0,0,z),.145,.014,mat('f6d29a'),n=14); k.cyl((0,0,z-.006),.09,.026,mat('cf9356'),n=12); k.cyl((0,0,z-.01),.05,.036,mat('f6d29a'),n=10)
        world('4a5490',.8); sun((.6,.7,-.8),'dfe6ff',2.6); sun((-.6,.6,.3),'ff8a4a',1.6); cam((0,-6,0),(0,0,0),32,32,ortho=.86); p=os.path.abspath(f'log{q}'); render(p+'.png',64)
if __name__=='__main__':
    import sys,time
    for n in sys.argv[1:]:
        t=time.time()
        if n=='props': props()
        else: z=scene(0 if n=='k0' else 1,96,n,n=='kd')[0]; np.save(n+'.npy',z)
        print(n,'sec',round(time.time()-t),flush=True)
