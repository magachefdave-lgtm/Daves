# 손님 얼굴 네 사람(상반신 64x64). 몸은 블렌더로 빚고 눈·코·입은 칸으로 찍는다.
from px import *
import pickle
W = H = 64; YAW = math.radians(-17)
def surf(c, r): return lambda x, z, up=.5: (x, c[1]-r[1]*math.sqrt(max(.02, 1-((x-c[0])/r[0])**2-((z-c[2])/r[2])**2))-up, z)
def band(k, f, P, w, up=.5, n=14, thick=.9):
    """옷 위에 띠(깃, 고름, 끈)를 두른다: P는 앞에서 본 (x, z) 꺾은선"""
    P = [Vector((a, b)) for a, b in P]; L = [0]
    for a, b in zip(P, P[1:]): L.append(L[-1]+(b-a).length)
    Q = []
    for i in range(n+1):
        t = L[-1]*i/n; j = max(0, min(len(P)-2, sum(q <= t for q in L)-1)); u = (t-L[j])/(L[j+1]-L[j]); p = P[j].lerp(P[j+1], u); d = (P[j+1]-P[j]).normalized(); Q.append((p, Vector((-d.y, d.x))))
    k.grid(lambda u, v: (lambda p, o: f(*(p+o*(v-.5)*w), up))(*Q[round(u*n)]), n, 4, None, thick=-thick)
def body(kind, col, trim, tie=None):
    k = Part((0, 1, 0), YAW*.5); c, r = (0, 0, -2), (23, 12, 19); f = surf(c, r); k.set(col, 'body')
    k.blob(c, r, lambda p: (p.x*(1+.10*max(0, .3-p.z)), p.y, p.z)); k.set('skin', 'neck', -.12).blob((0, 0, 15), (7, 6, 8))
    k.set(col, 'armL').blob((-20.5, 1, -3), (8.5, 10, 14.5)); k.set(col, 'armR').blob((20.5, 1, -3), (8.5, 10, 14.5))
    # 깃: 안쪽(오른 어깨) 먼저, 겉깃이 왼쪽 위로 덮는다
    k.set(trim, 'gitR'); band(k, f, [(9.5, 17), (4, 8), (-3, 1)], 5, .7); k.set('white', 'dongR', .1); band(k, f, [(6.6, 18), (2, 10), (-1, 6)], 2.4, 1.6)
    k.set(trim, 'gitL'); band(k, f, [(-9.5, 17), (-3.5, 8), (4.5, 0)], 5, 2.2); k.set('white', 'dongL', .1); band(k, f, [(-6.8, 18), (-1.4, 10), (3, 5)], 2.4, 3.2)
    if tie:
        k.set(tie, 'tie', .05); band(k, f, [(5, 5.5), (10, 8), (14, 6.5)], 3.4, 3.4); band(k, f, [(6, 5), (7.5, -4)], 3.6, 3.2); band(k, f, [(6.5, 5), (12, -4)], 3.4, 3); k.set(tie, 'knot', .1).blob(f(5.8, 5, 3), (2.3, 2, 2.3))
    return k, f
def head(z=32, r=(15.5, 14, 14.5), plump=.05, ear=True, x=0, fair=.08):
    k = Part((x, -1, z), YAW); k.set('skin', 'skin', fair); jaw = lambda p: (p.x*(1+plump*max(0, 1-abs(p.z+.45)*1.8)-(.10-plump)*max(0, -p.z-.35)*1.2), p.y, p.z*(1 if p.z > 0 else .96))
    k.blob((0, 0, 0), r, jaw)
    if ear:
        for s in (-1, 1): k.set('skin', 'ear').blob((s*(r[0]+.2), 1.5, -2.5), (2.4, 2, 3.4))
    return k, r, jaw
def hair(k, r, jaw, sc=1.07, a=.86, top=.52, name='hair', part=True, low=-1):
    """머리카락: 얼굴 자리를 달걀꼴로 비운 껍질"""
    def keep(p):
        if p.y < .15 and p.z < top - (.0 if part else 0) - .55*abs(p.x)**2.2 and abs(p.x) < a+.10*max(0,-p.z): return False
        return p.z > low
    k.set('hair', name); k.blob((0, .3, .3), tuple(q*sc for q in r), jaw, keep, sub=6)
def basket(k, c, R, M):
    k.set('straw', 'bask', .08); k.turn(c, [(-R*.95, R*.55), (-R*.9, R*.7), (-R*.5, R*.86), (0, R*.97), (R*.1, R)], 96, M=M, wob=lambda a, z: 1)
    k.set('straw', 'rim', .14); k.ring(c, R*1.02, R*1.02, 1.5, M=M)
def A():
    k = Part((0, 0, 0)); M = Matrix.Rotation(math.radians(14), 4, 'Y') @ Matrix.Rotation(math.radians(10), 4, 'X'); c = Vector((14.5, 18, 32)); basket(k, c, 16, M)
    for i, (x, y, z, col) in enumerate([(-6, -5, 6, 'green'), (1, 3, 9, 'green'), (8, -6, 4.5, 'red'), (11, 2, 5, 'gold'), (3, -8, 4.5, 'gold')]):
        k.set(col, f'veg{i}').blob(c+M@Vector((x, y, z*.8)), (6, 5.4, 6) if col == 'green' else (4.6, 4.4, 4.2), (lambda p: (p.x*(1+.12*math.sin(5*math.atan2(p.y, p.x))), p.y, p.z)) if col == 'green' else None)
    b, f = body('A', 'gold', 'plum', 'plum'); b.set('straw', 'strap', -.05); band(b, f, [(14, 16), (16, 9), (17, 0)], 3.6, 1.2); band(b, f, [(-14, 16), (-16, 9), (-17, 0)], 3.6, 1.2)
    h, r, jaw = head(33, (18, 15, 15.4), .10, x=-3); hair(h, r, jaw, 1.05, .84, .56)
    # 머릿수건: 이마 위에 접은 띠, 뒤로 넘긴 천, 옆에 묶은 매듭
    h.set('red', 'scarf'); h.blob((0, .8, 1.6), tuple(q*1.13 for q in r), None, lambda p: p.z > .44-.62*max(0, p.y)-.14*abs(p.x)-.1*(p.x > .6), sub=6)
    n = 40; P = []
    for i in range(n+1):
        a = math.pi*(1+i/n); x, y = math.cos(a), math.sin(a); P.append((x*r[0]*1.075, y*r[1]*1.0+.5, 10.4-7.5*abs(x)**2.6))
    h.set('red', 'fold', .06).tube(P, [1.3+.7*math.sin(math.pi*i/n) for i in range(n+1)])
    # 이마 옆 위에서 묶은 매듭과 두 귀
    h.set('red', 'tail1', .06).blob((5.2, -9, 21), (2.7, 1.8, 5.2), lambda p: (p.x*(1+.35*p.z), p.y, p.z), rot=Matrix.Rotation(-.55, 4, 'Y')); h.set('red', 'tail2', .02).blob((14.2, -9, 18.4), (2.7, 1.8, 5.4), lambda p: (p.x*(1+.35*p.z), p.y, p.z), rot=Matrix.Rotation(1.0, 4, 'Y'))
    h.set('red', 'knot', .1).blob((8.6, -10.5, 15.6), (2.7, 2.4, 2.5))
def gat(k, z, R=27, r1=10.5, r2=9, h=15):
    n0 = len(k.obs)
    k.set('hair', 'brim', .0); k.turn((0, 0, z), [(-2.2, R), (-1.6, R+.2), (-.4, R*.72), (0, r1*.9), (-.8, r1*.9), (-1.2, R*.72), (-2.3, R)], 64)
    k.set('hair', 'crown', .0); k.turn((0, 0, z), [(-.3, r1), (h*.9, r2), (h, r2*.9), (h+.1, 0)], 48); k.set('blue', 'gband'); k.turn((0, 0, z), [(0, r1+.1), (.1, r1+.5), (2.4, r1+.3), (2.5, r1-.4)], 48)
    for o in k.obs[n0:]: o.visible_shadow = False   # 갓 그늘이 어깨를 얼룩지게 하지 않도록
def B():
    body('B', 'white', 'cyan', 'blue'); h, r, jaw = head(30, (14.8, 13.6, 14.4), 0.02, fair=.12); hair(h, r, jaw, 1.05, .90, .58); h.set('hair', 'mang'); h.turn((0, 0, 8.4), [(0, 14.2), (.1, 14.5), (4.5, 12.6)], 64, (1, .95)); gat(h, 13.4)
    h.set('hair', 'strap', .1)
    for s in (-1, 1): h.tube([(s*15.2, -3, 8), (s*15.6, -4.5, 0), (s*13.4, -7.6, -7.5), (s*8, -10.5, -13), (s*2, -11.5, -15.5)], .75)
def C():
    b, f = body('C', 'blue', 'red', 'red'); h, r, jaw = head(35, (17, 15, 16.2), .04, fair=.12)
    hair(h, r, jaw, 1.08, .84, .56, 'hair'); M = Matrix()
    # 뒤로 쪽 찐 머리, 금 비녀, 붉은 댕기
    h.set('hair', 'bun').blob((17, 9, -9), (8.6, 7.4, 7.4), lambda p: (p.x*(1+.05*math.sin(9*p.z)), p.y, p.z)); h.set('red', 'daeng', .05); h.ring((16, 8.2, -9), 5.0, 7.4, 1.5, M=Matrix.Rotation(math.pi/2, 4, 'Y'))
    h.set('gold', 'pin', .12); h.tube([(6, 3.5, -12.4), (27.5, -1, -6.4)], 1.15); h.blob((28, -1, -6.2), (2.6, 2.6, 2.6)); h.set('red', 'gem', .1).blob((28.2, -3.4, -6), (1.1, 1, 1.1), sub=3)
def D():
    b, f = body('D', 'green', 'green', 'red'); h, r, jaw = head(30, (14.8, 13.4, 14), .0); hair(h, r, jaw, 1.05, .90, .55); 
    h.set('white', 'side', -.05)
    for s in (-1, 1): h.blob((s*14.6, -3.4, 1.5), (1.6, 3, 5.2))
    # 정자관: 봉우리 셋인 겹관
    def crown(R1, R2, z0, h0, h1, name, bias):
        g = lambda a: h0+h1*(.5+.5*math.cos(PEAK*(a+math.pi/2)))**.8*(1 if math.sin(a) < -.6 else .8)
        h.set('hair', name, bias); h.grid(lambda u, v: (lambda a: ((R1+(R2-R1)*v)*math.cos(a), (R1+(R2-R1)*v)*math.sin(a)*.92, z0+g(a)*v))(2*math.pi*u), 120, 8, None, thick=.7)
        h.set('hair', name+'e', .30); h.tube([(R2*math.cos(a), R2*math.sin(a)*.92, z0+g(a)) for a in [2*math.pi*i/120 for i in range(121)]], .62)
    PEAK = 4; crown(12.4, 11.6, 9, 13, 7, 'gwan1', .03); crown(14.8, 15.8, 8.4, 5.5, 6.5, 'gwan2', .06)
    h.set('hair', 'band', .10); h.turn((0, 0, 7.2), [(0, 15.2), (.1, 15.6), (2.6, 15.4), (2.7, 14.6)], 64, (1, .94))
    # 수염
    wav = lambda p: (p.x*(1-.62*max(0, -p.z))*(1+.05*math.sin(16*p.x)), p.y*(1+.12*math.sin(14*p.x+2*p.z)), p.z); h.set('white', 'beard', .06); h.blob((0, -9.2, -13), (11, 5.5, 13.5), wav, lambda p: p.z < .50+.35*abs(p.x) and (p.z < .28 or abs(p.x) > .30), sub=6)
    h.set('white', 'mus', .14)
    for s in (-1, 1): h.blob((s*4.4, -14, -6.6), (5, 1.8, 1.9), lambda p: (p.x, p.y, p.z-(.55*(p.x*s)**2 if p.x*s > 0 else 0)), rot=Matrix.Rotation(s*.22, 4, 'Y'))
if __name__ == '__main__':
    for n in (sys.argv[1] if len(sys.argv) > 1 else 'ABCD'):
        start(); globals()[n](); pickle.dump(shoot(W, H), open(f'{os.path.dirname(os.path.abspath(__file__))}/tmp/face{n}.pkl', 'wb'))
