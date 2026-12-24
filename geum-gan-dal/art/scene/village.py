# 달항아리 마을. house(i, 단계): 0 터, 1 기둥, 2 서까래, 3 불 꺼진 집, 4 불 켜진 집
from kit import *
from mathutils import noise
STONE = lambda: mat('9b9790', noise=.6, scale=3, c2='78767c'); WOOD = lambda: mat('8a4630', noise=.5, scale=9, c2='a85f3c'); PLAS = lambda: mat('e9dfca')
NEWWOOD = lambda: mat('d99a5b', noise=.5, scale=9, c2='c27f45')
# 집 자리 [x, y, z]. 앞에서부터 지그재그로 올라가고, 달맞이대가 맨 위에 선다.
TER = [(-99, 0), (2.7, 1.0), (8.4, 2.1), (14.0, 3.2), (19.2, 4.3)]
SPOT = [(-3.9, 5.2), (3.85, 6.6), (-3.85, 11.2), (3.9, 12.6), (-3.7, 17.2), (1.9, 22.2)]
def wob(x, i): return .45*math.sin(x*.55+i*1.7)+.25*math.sin(x*1.3+i)
def ground(x, y):
    z = 0
    for i,(a,b) in enumerate(TER[1:],1):
        t = max(0, min(1, (y-a-wob(x,i))/.22)); z = z+(b-TER[i-1][1])*t
    if y>24: z-=.10*(y-24)**2*(1+.25*math.sin(x*.5))
    return z + .05*noise.noise(Vector((x*.8,y*.8,3)))
WAY = [(0,-6),(.1,-3.2),(.2,.4),(-.7,3.2),(-1.2,5.2),(-.3,7.2),(.9,9.2),(1.0,11.2),(.1,13.0),(-.6,15.0),(-.3,17.4),(.7,19.4),(1.5,20.6)]
def way(n=160):
    P = [Vector((x,y)) for x,y in WAY]; o = []
    for i in range(n+1):
        t = i/n*(len(P)-1); k = min(len(P)-2, int(t)); u = t-k; a,b,c,d = P[max(0,k-1)],P[k],P[k+1],P[min(len(P)-1,k+2)]
        o.append(.5*((2*b)+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3))
    return o
def land(seed=3):
    r = random.Random(seed); pts = way(); nx, ny = 420, 640; x0, x1, y0, y1 = -15, 15, -12, 32
    branch = [((SPOT[i][0]*.55, SPOT[i][1]-2.0), min(pts, key=lambda p:(p.y-SPOT[i][1]+1.8)**2+.2*(p.x-SPOT[i][0])**2)) for i in range(5)]
    def dw(x,y):
        q = Vector((x,y)); d = min((p-q).length for p in pts[::3]); return d
    V=[]; C=[]
    for i in range(nx+1):
        for j in range(ny+1):
            x=x0+(x1-x0)*i/nx; y=y0+(y1-y0)*j/ny; z=ground(x,y); d=dw(x,y) if abs(x)<4 else 9; n=noise.noise(Vector((x*1.1,y*1.1,0))); n2=noise.noise(Vector((x*4,y*4,7)))
            steep = abs(ground(x,y+.12)-ground(x,y-.12)) > .16
            w = .62+.16*n2; g = (.045,.185,.150) if n<-.1 else (.062,.235,.165) if n<.22 else (.100,.300,.170)
            c = (.50,.36,.25) if d<w-.12 else (.34,.25,.20) if d<w else (.20,.19,.27) if steep else g
            for (bx,by),p in branch:
                a=Vector((bx,by)); ab=p-a; t=max(0,min(1,(Vector((x,y))-a).dot(ab)/ab.length_squared)); e=(a+ab*t-Vector((x,y))).length
                if e<.4+.12*n2 and not steep: c=(.42,.31,.23)
            V.append((x,y,z)); C.append(c+(1,))
    k=ny+1; F=[(a*k+b,(a+1)*k+b,(a+1)*k+b+1,a*k+b+1) for a in range(nx) for b in range(ny)]
    m=bpy.data.materials.new('land'); m.use_nodes=True; t=m.node_tree; at=t.nodes.new('ShaderNodeAttribute'); at.attribute_name='Col'; t.links.new(at.outputs['Color'], t.nodes['Principled BSDF'].inputs['Base Color']); t.nodes['Principled BSDF'].inputs['Roughness'].default_value=.95
    G=Kit(); o=G.add(V,F,m,smooth=True); ca=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',[q for c in C for q in c])
    # 돌담(층 사이): 크고 작은 돌을 두 줄로 쌓는다. 길이 지나는 자리는 돌계단
    for i,(a,b) in enumerate(TER[1:],1):
        h=b-TER[i-1][1]; x=-14.5
        while x<14.5:
            w=r.uniform(.42,.8); y=a+wob(x,i)+.02; near=min((p for p in pts), key=lambda p:abs(p.y-y)); 
            if abs(near.x-x-w/2)>.95:
                for row in range(3):
                    hh=h/3; G.box((x+w/2+r.uniform(-.1,.1), y-.06+row*.05, TER[i-1][1]+hh*(row+.5)), (w*r.uniform(.86,1.0), .42, hh*.94), mat(r.choice(['948f8a','827e80','a39c93']), noise=.6, scale=4, c2='6b6870'), rz=r.uniform(-.08,.08), ry=r.uniform(-.03,.03), bevel=.07)
            x+=w
        near=min(pts, key=lambda p:abs(p.y-a-wob(p.x,i))); n=4
        for q in range(n+1): G.box((near.x+.02*q, a+wob(near.x,i)-.75+q*.24, TER[i-1][1]+h*(q+.5)/(n+1)*1.0), (1.55,.34,h/(n+1)*1.02), mat('b3aca0', noise=.6, scale=4, c2='938d8a'), bevel=.03)
    # 풀, 꽃, 디딤돌
    for _ in range(1700):
        x,y=r.uniform(-13,13),r.uniform(-10,26); 
        if dw(x,y)<.75 or abs(ground(x,y+.3)-ground(x,y-.3))>.2 or any(abs(x-a)<2.5 and abs(y-b)<1.7 for a,b in SPOT): continue
        z=ground(x,y); c=r.choice(['2f7a63','3d8f6c','266455'])
        for q in range(3): G.beam((x+q*.07-.07,y,z),(x+(q-1)*.13,y,z+r.uniform(.14,.26)),.022,mat(c),4)
        if r.random()<.13: G.ball((x,y-.02,z+.27),.055,mat(r.choice(['ffd36b','ffe9f0','ff9db0','b9a5ff'])),1)
    return G
def base(k, w, d, h=.34): k.box((0,0,h/2),(w,d,h),STONE(),bevel=.05); k.box((0,-d/2-.16,h/4),(.9,.34,h/2),STONE(),bevel=.03)
def plot(k, w, d): # 터: 무너진 주춧돌, 꽂아 둔 말뚝과 새끼줄
    k.box((0,0,.05),(w,d,.1),mat('6f6660', noise=.6, scale=3, c2='857a70'),bevel=.03); P=[]
    for i in range(4):
        for y in (-d*.34,d*.34): k.cyl((-w*.38+w*.76*i/3,y,.08),.16,.13+.05*((i*7+int(y>0))%3),STONE(),n=8)
    for sx,sy in [(-1,-1),(1,-1),(1,1),(-1,1)]: P.append((sx*w*.52,sy*d*.54)); k.cyl((sx*w*.52,sy*d*.54,0),.06,.75,mat('9a5f43'),n=6)
    for a,b in zip(P,P[1:]+P[:1]):
        for i in range(6): t,u=i/6,(i+1)/6; f=lambda q:.62-.7*q*(1-q); k.beam((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,f(t)),(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,f(u)),.026,mat('d9c08a'),4)
    k.box((w*.2,-d*.1,.13),(.9,.18,.12),mat('4a3b46'),rz=.5); k.box((-w*.18,.1,.12),(1.1,.16,.12),mat('4a3b46'),rz=-.3)
def posts(k, w, d, z, h, m, nx=4):
    for i in range(nx):
        for y in (-d/2,d/2): k.cyl((-w/2+w*i/(nx-1),y,z),.085,h,m,n=10)
    for y in (-d/2,d/2): k.box((0,y,z+h),(w+.2,.15,.17),m)
    for x in (-w/2,w/2): k.box((x,0,z+h),(.15,d+.2,.17),m)
def thatch(k, c, X, Y, h): # 초가지붕: 둥글게 부푼 짚, 처마 끝이 들쭉날쭉하다
    m=mat('d9a95a',noise=.45,scale=7,c2='b07f42',rough=.95); f=lambda x,y: h*max(0,1-(abs(x)/X)**2.4*.9-(abs(y)/Y)**2.0*.95)**.75-.05*abs(math.sin(9*x+3*math.sin(5*y)))*(abs(y)/Y)
    k.grid(lambda u,v:(c[0]+X*(2*u-1)*(1-.12*(2*v-1)**2),c[1]+Y*(2*v-1)*(1-.12*(2*u-1)**2),c[2]+f(X*(2*u-1)*.97,Y*(2*v-1)*.97)-.22*max(abs(2*u-1),abs(2*v-1))**6),70,60,m,thick=.2)
    for q in range(5): x=-.8*X+1.6*X*q/4; P=[(x*(1-.1*t*t),Y*.98*t) for t in [i/8-1 for i in range(17)]]; [k.beam((c[0]+a,c[1]+b,c[2]+f(a,b)+.05),(c[0]+d,c[1]+e,c[2]+f(d,e)+.05),.028,mat('8a5f35'),4) for (a,b),(d,e) in zip(P,P[1:])]
    k.beam((c[0]-X*.6,c[1],c[2]+h*.88),(c[0]+X*.6,c[1],c[2]+h*.88),.1,mat('b98a4a',noise=.6,scale=12,c2='8f6636'))
def frame(k, X, Y, z, h, m): # 지붕 뼈대
    k.beam((-X*.62,0,z+h),(X*.62,0,z+h),.08,m)
    for i in range(9):
        x=-X*.9+1.8*X*i/8; xt=max(-X*.6,min(X*.6,x))
        for sy in (-1,1): k.beam((xt,0,z+h),(x,sy*Y*.95,z+.12),.05,m)
    for sy in (-1,1): k.beam((-X*.76,sy*Y*.5,z+h*.52),(X*.76,sy*Y*.5,z+h*.52),.055,m)
def scaf(k, w, d, h):
    m=mat('c9ab74')
    for x in (-w/2,w/2):
        for y in (-d/2,): k.beam((x,y,0),(x,y,h),.045,m)
    k.beam((-w/2-.2,-d/2,h*.55),(w/2+.2,-d/2,h*.55),.04,m); k.beam((-w/2,-d/2,0),(-w/2+1.1,-d/2,h*.55),.035,m)
def hanok(k, st, w=2.9, d=1.6, X=2.35, Y=1.72, rh=1.1, ph=1.35, tile='3b4a6b', tile2='56688f', doors=3, porch=True, fill=None):
    if st==0: return plot(k,w+.9,d+.8)
    base(k,w+.8,d+.95); z=.34; m=WOOD() if st>2 else NEWWOOD(); posts(k,w,d,z,ph,m)
    if st==1: scaf(k,w+1.2,d+1.2,2.2); return
    if st==2: frame(k,X,Y,z+ph,rh,m); scaf(k,w+1.2,d+1.2,2.6); return
    lit = 2.6 if st>3 else 0
    if fill: fill(k,lit,z)
    else:
        k.box((0,.05,z+ph/2),(w-.02,d-.06,ph),PLAS()); 
        for i in range(doors): k.door((-w/2+w*(i+.5)/doors,-d/2+.03,z+.12),w/doors-.22,ph-.3,lit)
    if porch: k.box((0,-d/2-.24,z+.09),(w+.15,.5,.09),m)
    k.roof((0,0,z+ph+.08),X,Y,rh,tile,tile2=tile2)
def house(i, st, seed=0):
    x,y=SPOT[i]; k=Kit((x,y,ground(x,y)),[.06,-.1,.1,-.08,.08,-.04][i],[.98,1.02,1.02,.98,1,1][i]); on=st>3; L=lambda c,**a:k.lantern(c,on=on,**a)
    if i==0: # 우물
        if st==0: plot(k,2.9,2.3)
        else:
            k.cyl((0,0,0),1.45,.16,STONE(),n=16); 
            for q in range(14): a=q*2*math.pi/14; k.box((.72*math.cos(a),.72*math.sin(a),.42),(.3,.3,.52),STONE(),rz=a,bevel=.06)
            k.cyl((0,0,.4),.66,.04,mat('3a7fd0' if st>2 else '23304f',rough=.08,glow=.25 if on else 0),n=20); m=WOOD() if st>2 else NEWWOOD()
            for sx in (-1,1):
                for sy in (-1,1): k.cyl((sx*1.0,sy*.8,.1),.08,1.75,m,n=8)
            for sy in (-1,1): k.box((0,sy*.8,1.85),(2.3,.13,.14),m)
            if st==2: frame(k,1.45,1.2,1.9,.75,m)
            if st>2: k.beam((-1.0,0,1.5),(1.0,0,1.5),.07,m); k.beam((0,0,1.5),(0,0,.85),.02,mat('d9c08a'),4); k.cyl((0,0,.62),.15,.26,mat('b9703f'),.19); thatch(k,(0,0,1.95),1.75,1.45,.95)
            if st>2: L((1.0,-1.0,1.35)); k.lathe((-1.5,-1.0,0),[(0,.2),(.2,.34),(.45,.3),(.55,.18),(.62,.2)],mat('6b3a34',rough=.3)); k.lathe((-1.1,-1.35,0),[(0,.14),(.14,.24),(.3,.2),(.38,.13)],mat('8a5a40',rough=.3))
    if i==1: # 장터: 차양을 친 가게
        def shop(k,lit,z):
            k.box((0,.5,z+.65),(2.9,.6,1.3),PLAS()); k.box((0,.18,z+.7),(2.7,.04,1.0),mat('ffc56b',glow=lit*.8) if lit else mat('6e6a80'))
            for q in range(3): k.box((0,.1,z+.35+q*.32),(2.7,.2,.05),WOOD())
            r=random.Random(5)
            for q in range(3):
                for u in range(8): k.lathe((-1.2+u*.34,.06,z+.38+q*.32),[(0,.05),(.07,.1),(.14,.08),(.2,.05)],mat(r.choice(['e8e6dc','5a7fd0','7fc2a4','c9704a','b8455a'])),8)
            k.box((0,-.95,z+.28),(2.7,.5,.5),WOOD(),bevel=.03)
            for u in range(9): k.ball((-1.2+u*.3,-1.0+.12*(u%2),z+.6),.12,mat(['e8553f','f2b13c','7fb35a'][u%3]),2)
        hanok(k,st,porch=False,fill=shop,tile='4a3f63',tile2='6a5a86')
        if st>2:
            for q in range(8): a=-1.5+3*(q+.5)/8; k.box((a,-1.5,1.35),(3/8,1.15,.05),mat('d8473c' if q%2 else 'f3e6cf'),rx=-.42 if False else .42)
            for sx in(-1,1): k.cyl((sx*1.5,-2.0,0),.05,1.15,WOOD(),n=6); 
            L((-1.75,-1.6,1.25)); L((1.75,-1.6,1.25)); k.box((-2.1,-1.0,.22),(.5,.5,.44),mat('b9824d',noise=.6,scale=9,c2='9a6638'),bevel=.03); k.box((-2.2,-1.5,.17),(.4,.4,.34),mat('b9824d',noise=.6,scale=9,c2='9a6638'),rz=.4,bevel=.03)
    if i==2: # 찻집
        hanok(k,st,tile='2f5a5e',tile2='468088')
        if st>2:
            L((-1.45,-1.35,1.15)); L((1.45,-1.35,1.15)); k.box((1.95,-1.2,.75),(.08,.08,1.5),WOOD()); k.box((1.95,-1.27,1.25),(.5,.05,.7),mat('f3e6cf')); k.lathe((1.95,-1.32,1.15),[(0,.07),(.06,.14),(.14,.14),(.18,.08)],mat('3f8f72'),8)
            k.cyl((-.9,-1.5,.1),.36,.1,WOOD(),n=14); k.lathe((-.9,-1.5,.2),[(0,.08),(.07,.15),(.15,.12),(.2,.04)],mat('7fc2a4',rough=.3),12)
    if i==3: # 서당
        hanok(k,st,w=3.1,doors=4)
        if st>2:
            L((-1.6,-1.35,1.15)); L((1.6,-1.35,1.15)); k.box((0,-.86,1.75),(1.0,.06,.3),mat('2e222f')); k.box((0,-.9,1.75),(.7,.03,.14),mat('f9c22b',glow=.5 if on else 0))
            for q in range(3): k.box((-2.05,-.9+.12*q,.12+.08*q),(.5,.36,.08),mat(['4d65b4','b8455a','e6dcc8'][q]),rz=.2*q)
    if i==4: # 누각: 돌기둥 위의 트인 다락
        if st==0: plot(k,3.6,2.4)
        else:
            base(k,3.5,2.3,.3); m=WOOD() if st>2 else NEWWOOD()
            for q in range(4):
                for y in(-.8,.8): k.cyl((-1.35+.9*q,y,.3),.12,.95,mat('9298b5',noise=.6,scale=4,c2='7a80a0'),n=8)
            k.box((0,0,1.3),(3.3,2.2,.14),m); posts(k,2.7,1.6,1.37,1.15,m)
            for q in range(14): 
                for y in(-1.05,): k.box((-1.6+3.2*q/13,y,1.55),(.05,.05,.36),m)
            k.box((0,-1.05,1.75),(3.3,.08,.07),mat('c4513f') if st>2 else m)
            if st==1: scaf(k,4,2.9,2.6)
            if st==2: frame(k,2.3,1.7,2.5,1.0,m)
            if st>2:
                k.box((0,.7,1.95),(2.6,.05,1.0),mat('ffc56b',glow=1.6) if on else mat('5a5670')); k.roof((0,0,2.6),2.4,1.75,1.05,'3b4a6b',tile2='5a6fa0'); L((-1.35,-1.1,2.25)); L((0,-1.1,2.25)); L((1.35,-1.1,2.25))
    if i==5: # 달맞이대: 둥근 돌단, 달 모양 문, 큰 달항아리
        if st==0: plot(k,3.4,2.4)
        else:
            k.cyl((0,0,0),2.0,.3,STONE(),n=28); k.cyl((0,0,.3),1.6,.28,STONE(),n=28); k.cyl((0,0,.58),1.2,.24,STONE(),n=28)
            for q in range(3): k.box((0,-1.95+.36*q,.1+.2*q),(1.0,.4,.2),STONE(),bevel=.03)
            if st>1:
                n=30 if st>2 else 11; 
                for q in range(n): a=(-1.25+q*(math.pi+2.5)/29) if st>2 else (-1.25+(q//2)*(math.pi+2.5)/29 if q%2 else math.pi+1.25-(q//2)*(math.pi+2.5)/29); k.box((1.35*math.cos(a),.35,2.1+1.35*math.sin(a)),(.36,.32,.3),mat('b9bdd6',noise=.6,scale=4,c2='9a9fbe'),ry=math.pi/2-a,bevel=.04)
            if st>2:
                k.lathe((0,-.1,.82),[(0,.24),(.1,.36),(.36,.55),(.6,.58),(.86,.46),(1.02,.28),(1.1,.27),(1.12,.22)],mat('fff3d6',rough=.3,glow=.16 if on else 0),24); 
                if on: k.light((-.9,-1.0,1.9),'ffe2a0',22,.3)
                for sx in(-1,1): k.box((sx*1.7,-.95,.75),(.24,.24,.9),STONE(),bevel=.04); L((sx*1.7,-.95,1.4),r=.16); 
def kiln(k): # 마을 어귀의 가마
    B=mat('b5573a',noise=.6,scale=5,c2='8a3f33'); 
    k.grid(lambda u,v:(1.55*math.cos(math.pi*u)*(1-.28*v),-1.0+3.0*v,(1.55-.35*v)*math.sin(math.pi*u)*1.02),26,14,B)
    for q in range(15): a=math.pi*q/14; k.box((1.16*math.cos(a),-1.06,1.16*math.sin(a)+.02),(.34,.3,.26),mat('d98a55' if q%2 else 'c26f44'),ry=math.pi/2-a,bevel=.03)
    V=[(0,-1.0,0)]+[(1.6*math.cos(math.pi*q/20),-1.0,1.58*math.sin(math.pi*q/20)) for q in range(21)]; k.add(V,[(0,q,q+1) for q in range(1,21)],B)
    V=[(0,-1.03,0)]+[(1.04*math.cos(math.pi*q/20),-1.03,1.04*math.sin(math.pi*q/20)) for q in range(21)]; k.add(V,[(0,q,q+1) for q in range(1,21)],mat('ff7a2a',glow=2.2))
    for q in range(7): k.ball((-.75+.25*q,-1.08,.18+.12*(q%2)),.22+.05*(q%3),mat('ffd35a',glow=5),2,(1,.3,1.5))
    k.cyl((0,1.6,1.0),.3,.9,B,.24); k.cyl((0,1.6,1.85),.34,.12,mat('d98a55')); k.light((0,-1.9,.8),'ff8a3a',90,.5)
    for r_ in range(3):
        for q in range(4-r_): k.beam((2.0+.27*q+.13*r_,-1.0,.14+.23*r_),(2.0+.27*q+.13*r_,-.2,.14+.23*r_),.13,mat('8f5a3c')); k.cyl((2.0+.27*q+.13*r_,-1.0,.14+.23*r_),.1,.02,mat('f0c98d'),M=Matrix.Rotation(math.pi/2,4,'X'))
def scenery():
    r=random.Random(9); T=[(-7.6,8.4,1.25),(7.8,9.8,1.25),(7.5,2.9,1.4),(-7.4,1.4,1.4),(-7.8,14.4,1.25),(7.7,16.2,1.3),(-7.4,20.2,1.3),(6.0,21.0,1.15),(-3.2,23.0,1.2),(-1.2,24.2,1.05),(-5.0,24.6,1.3),(4.6,24.6,1.25),(7.4,24.4,1.4),(-7.8,24.4,1.4)]
    for i,(x,y,s) in enumerate(T): pine((x,y,ground(x,y)),s,i+1)
    for i in range(46):
        x=r.uniform(8.2,13.6)*(1 if i%2 else -1); y=-9+36*(i//2)/23+r.uniform(-.6,.6); pine((x,y,ground(x,y)),r.uniform(1.2,1.6),i+30)
    for x,y in [(-1.9,2.0),(2.6,2.2),(6.5,6.0),(-6.4,5.2),(-1.9,8.0),(1.7,8.0),(-6.5,11.6),(6.6,12.6),(1.9,13.7),(-1.7,13.5),(-6.3,17.2),(2.4,17.4),(-3.6,.2),(3.9,.4),(5.0,19.6),(-1.3,19.0),(-4.6,-3.2),(4.8,-3.4),(-1.9,-4.4)]: bush((x,y,ground(x,y)),r.uniform(.8,1.15),r.random()*9,flower=r.choice([None,'fff0f4','ff9db0','ffd36b']))
    for x,y,s in [(5.6,.9,1.2),(-1.5,13.0,.8),(4.6,17.5,1.05)]:
        k=Kit((x,y,ground(x,y)),0,s); k.beam((0,0,0),(.1,0,1.2),.12,mat('4e3340')); k.beam((.1,0,1.1),(-.5,0,1.9),.07,mat('4e3340')); k.beam((.1,0,1.1),(.6,.1,1.8),.07,mat('4e3340'))
        for j in range(13): a=j*2.4; q=(j/12)**.5; k.ball((.86*q*math.cos(a),.5*q*math.sin(a),1.72+.86*(1-q*q)**.5*(1 if j%4 else .4)),.44,mat('e0709a',noise=.35,scale=7,c2='ffc2d2'),4,(1,1,.8),.55,j+x,3.8)
        for j in range(26): a,d=r.random()*6.3,r.uniform(.2,1.5); k.ball((d*math.cos(a),d*math.sin(a)-.3,.03),.05,mat('ffb3c7'),1,(1,1,.3))
def shoot(st, W=440, H=760, zoom=18.5, name='v', spp=64, z=True):
    reset(); G=land(); scenery(); k=Kit((.3,-1.0,0),0,1.12); kiln(k)
    for i in range(6): house(i, st[i])
    world('33479a',.72); sun((-.62,.62,-.95),'cfdcff',3.7,.05); sun((.9,-.1,-.45),'a06ad8',.5)
    p=math.radians(31); look=Vector((0,11.6,2.0)); c=cam(look-Vector((0,math.cos(p),-math.sin(p)))*40, look, W, H, ortho=H/zoom)
    out=os.path.abspath(name); render(out+'.png',spp); d=depth(out+'.exr')[0]; np.save(out+'.npy',d)
    from bpy_extras.object_utils import world_to_camera_view as wv
    sc=bpy.context.scene; return [[round(q.x*W),round((1-q.y)*H)] for q in [wv(sc,c,Vector((x,y,ground(x,y)))) for x,y in SPOT+[(.3,-1.0)]+[tuple(p) for p in way(24)]]]
if __name__=='__main__':
    import sys, time, json
    os.makedirs('vr',exist_ok=True)
    for a in sys.argv[1:]:
        t=time.time(); P=shoot([int(c) for c in a],name='vr/'+a); json.dump(P,open('vr/spots.json','w')); print(a,'sec',round(time.time()-t),flush=True)
