# 도깨비 빚기 공통: art/people 의 도구를 그대로 빌려 쓰고 도깨비 살빛 색띠와 덩어리만 더한다. 원래 폴더에는 아무것도 쓰지 않는다.
import sys, os, math
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'art', 'people'))
TMP = os.environ.get('GOB_TMP', '/tmp/gob'); os.makedirs(TMP, exist_ok=True); os.environ.setdefault('T', '2')
import pal
pal.RAMP.update({k: v.split() for k, v in dict(   # 0 둘레 선, 1 그늘 ... 5 달빛
 lime  ='16343c 347450 68ac4c a2d654 d4ee7c f4fcb8',
 azure ='161a50 2c3c90 3f68c0 5c9ae0 8cc8f4 c8ecff',
 crim  ='430e34 8a1f3e c23a44 ec6450 ff946c ffc49a',
 fox   ='4a1a2c 98402a d8682c f8963c ffbe62 ffe2a0',
 violet='26104a 4e2a80 7a48b4 a470d8 caa0f0 eccfff',
 jade  ='08283c 125060 1c7c7c 36a894 74d4ac c0f4d0',
 horn  ='4a2c3c 8c5c50 c49468 e8c890 fbeabc fffce8',
 blush ='f0a45c 9078e4 e23a5c f47050 e068b4 58b0a0').items()})
import px, faces
from px import *
px.__file__ = os.path.join(TMP, 'px.py')      # 중간 렌더는 임시 폴더에
Y17 = faces.YAW; surf, band = faces.surf, faces.band
rotY = lambda a: Matrix.Rotation(a, 4, 'Y')
rotX = lambda a: Matrix.Rotation(a, 4, 'X')
rotZ = lambda a: Matrix.Rotation(a, 4, 'Z')
ANC = {}
def anchor(k, r, name='face'): ANC[name] = (k.M.copy(), r)
def at(anc, x, z, H, tilt=8, W=None):
    """얼굴 겉의 (x, z)가 그림의 어느 칸인지"""
    M, r = anc; y = -r[1]*math.sqrt(max(.02, 1-(x/r[0])**2-(z/r[2])**2)); p = M @ Vector((x, y, z)); t = math.radians(tilt)
    return (W or H)/2+p.x, H/2-(p.y*math.sin(t)+(p.z-H/2)*math.cos(t))
LIFT = [0]
def lift(z):
    for o in bpy.context.scene.objects:
        if o.type == 'MESH': o.matrix_world = Matrix.Translation((0, 0, z)) @ o.matrix_world
    for n, (M, r) in list(ANC.items()): ANC[n] = (Matrix.Translation((0, 0, z)) @ M, r)
def slide(x):
    for o in bpy.context.scene.objects:
        if o.type == 'MESH': o.matrix_world = Matrix.Translation((x, 0, 0)) @ o.matrix_world
    for n, (M, r) in list(ANC.items()): ANC[n] = (Matrix.Translation((x, 0, 0)) @ M, r)
def reskin(ramp):
    for o, (r, g, b) in list(G.items()):
        if r == 'skin': G[o] = (ramp, g, b)
def horn(k, a, b, c, r0, name, ramp='horn', bias=.06, rings=0, n=14):
    """뿔: 굽은 대롱을 끝으로 갈수록 가늘게, 마디를 넣어"""
    P = [Vector(p) for p in (a, b, c)]; Q = []; R = []
    for i in range(n+1):   # 2차 곡선
        t = i/n; a, b, c = P; Q.append(a*(1-t)**2+b*2*t*(1-t)+c*t*t); R.append(r0*(1-t)**.75*(1+(.10*math.sin(t*rings*2*math.pi) if rings else 0))+.25)
    k.set(ramp, name, bias).tube(Q, R, 14)
def spikes(k, L, ramp, name, bias=0):
    """산발: (시작, 가운데, 끝, 굵기) 여럿"""
    k.set(ramp, name, bias)
    for a, b, c, r in L:
        a, b, c = map(Vector, (a, b, c)); n = 8; k.tube([a*(1-t)**2+b*2*t*(1-t)+c*t*t for t in [i/n for i in range(n+1)]], [r*(1-(i/n)**1.6)+.15 for i in range(n+1)], 10)
def club(k, a, b, r0, r1, name='club', bumps=3, seed=0, band_='red', bias=.08):
    """도깨비방망이: 손잡이에서 굵어지는 울퉁불퉁한 나무, 둥근 옹이, 붉은 끈"""
    a, b = Vector(a), Vector(b); d = b-a; n = 16; f = lambda t: r0+(r1-r0)*min(1, max(0, (t-.12)/.6))**1.1
    k.set('wood', name, bias); k.tube([a+d*(i/n) for i in range(n+1)], [f(i/n)*(1 if i < n else .55)*(1.25 if i == 0 else 1) for i in range(n+1)], 16); k.blob(b-d.normalized()*r1*.25, (r1*.93,)*3, sub=4)
    q = d.to_track_quat('Z', 'Y'); k.set('wood', name+'b', bias+.12)
    for j in range(bumps):
        t = .52+.44*j/max(1, bumps-1) if bumps > 1 else .8
        for i in range(5):
            w = i*2*math.pi/5+j*.63+seed; k.blob(a+d*t+q @ Vector((math.cos(w), math.sin(w), 0))*f(t)*.92, (r1*.30,)*3, sub=3)
    if band_: k.set(band_, name+'r', .1); k.tube([a+d*.30, a+d*.40], f(.36)+.7, 16)
def hand(k, c, ramp, name, r=3.6, fing=(0, -1, 0), n=4, bias=.05, spread=1.7, rot=None):
    """주먹 쥔 손: 손등과 손가락 마디"""
    k.set(ramp, name, bias); M = Matrix.Translation(c) @ (rot or Matrix()); k.blob(c, (r, r*.85, r*.9), rot=rot); 
    for i in range(n): p = M @ Vector(((i-(n-1)/2)*spread, -r*.78, -r*.12)); k.set(ramp, name+'f%d' % (i % 2), bias+.06).blob(p, (r*.30, r*.36, r*.55), sub=3, rot=rot)
