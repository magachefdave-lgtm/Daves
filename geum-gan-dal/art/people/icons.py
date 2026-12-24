# 작은 그림 열다섯. 도톰한 몸은 높이로 빛을 셈하고, 나머지는 글자 그림으로 한 칸씩 찍는다.
import math
from px import outline, dab
RK = {c: (r, i) for r, s in dict(gold='ABCDEF', red='GHIJKL', wood='MNOPQR', straw='abcdef', white='STUVWX', iron='ghijkl', hair='mnopqr', green='stuvwx', blue='012345').items() for i, c in enumerate(s)}
def art(rows, w, h, name=''):
    assert len(rows) == h and all(len(r) == w for r in rows), (name, len(rows), [(i, len(r)) for i, r in enumerate(rows) if len(r) != w]); C = {}; dab(C, 0, 0, rows, RK); return C
def relief(C, ramp, h, w, hh, lo=1, hi=5, amb=.18, cuts=(.30, .48, .66, .84), keep=None):
    """높이 h(x,y)(음수면 바깥)의 기울기로 왼쪽 위 빛을 받는다"""
    for y in range(hh):
        for x in range(w):
            u, v = x+.5, y+.5; z = h(u, v)
            if z < 0: continue
            e = .35; gx = (max(0, h(u+e, v))-max(0, h(u-e, v)))/(2*e); gy = (max(0, h(u, v+e))-max(0, h(u, v-e)))/(2*e); n = math.sqrt(gx*gx+gy*gy+1); l = amb+.95*max(0, (gx*.5+gy*.62+.60)/n); C[x, y] = (ramp, max(lo, min(hi, 1+sum(l > c for c in cuts))))
    return C
def dome(cx, cy, rx, ry, H): return lambda x, y: (lambda q: H*math.sqrt(1-q) if q < 1 else -1)(((x-cx)/rx)**2+((y-cy)/ry)**2)
def stick(C, a, b, r, ramp, w, h, t0=0, t1=1, hi=5):
    """비스듬한 막대: r(t)는 굵기, 왼쪽 위가 밝다"""
    dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy)
    for y in range(h):
        for x in range(w):
            u, v = x+.5-a[0], y+.5-a[1]; t = (u*dx+v*dy)/L/L; d = (u*dy-v*dx)/L; R = r(t) if t0 <= t <= t1 else 0
            if R > 0 and abs(d) <= R: q = d/R*(1 if dy > 0 and dx < 0 or dx > 0 and dy < 0 else 1); C[x, y] = (ramp, max(1, min(hi, round(3+1.7*q*(-1 if dx < 0 else 1)))))
    return C
def poly(P): # 꼭짓점 안이면 가장자리까지 거리, 밖이면 음수
    def f(x, y):
        ins = False; m = 99
        for (x1, y1), (x2, y2) in zip(P, P[1:]+P[:1]):
            if (y1 > y) != (y2 > y) and x < (x2-x1)*(y-y1)/(y2-y1)+x1: ins = not ins
            t = max(0, min(1, ((x-x1)*(x2-x1)+(y-y1)*(y2-y1))/((x2-x1)**2+(y2-y1)**2))); m = min(m, math.hypot(x-x1-t*(x2-x1), y-y1-t*(y2-y1)))
        return m if ins else -1
    return f
def coin(): return art([
 '.....AAAAAA.....', '...AAEFFFEAAA...', '..AEFFEEEEEDCA..', '.AEFEDDDDDDDCBA.', '.AFEDDDDDDDDDCA.', 'AEFDDDDDDDDDDCBA', 'AFEDDAAAAAADDCCA', 'AFEDDA....EDDDCA',
 'AEEDDA....EDDCCA', 'AEDDDA....EDDCBA', 'AEDDDAEEEEEDDCBA', '.ADDDDDDDDDDCCA.', '.ADDDDDDDDDCCBA.', '..ACDDCCCCCCBA..', '...AACCCCBBAA...', '.....AAAAAA.....'], 16, 16, 'coin')
def nugget():
    a, b, c, d = dome(6.3, 8.2, 4.8, 4.6, 5), dome(10.6, 9.6, 4.3, 3.8, 4.2), dome(9.4, 5.6, 3.6, 3.2, 4.4), dome(5, 11, 3.6, 2.9, 3); C = relief({}, 'gold', lambda x, y: max(a(x, y), b(x, y), c(x, y), d(x, y)), 16, 16, cuts=(.34, .55, .74, .92))
    C = outline(C, 16, 16); dab(C, 4, 5, ['.FF', 'FF.', 'F..'], RK); dab(C, 8, 3, ['FF', 'F.'], RK); dab(C, 11, 7, ['F'], RK); return C
def flame(): return art([
 '.......GG.......', '......GJG.......', '......GJJG......', '.....GJJJG......', '.....GJCJJG.....', '..G.GJJCCJG.G...', '.GJGGJCCCCJGJG..', '.GJJGJCCDCJGJG..', 'GJJJJCCDDCCJJG..',
 'GJCJJCDDDDCJCJG.', 'GJCCCDDEEDDCCJG.', 'GJCCDDEEEEDDCJJG', 'GICCDEEFFEEDCCJG', 'GIJCDEFFFFEDCJIG', '.GJCCEFFFFECCJG.', '.GIJCDEFFEDCJIG.', '..GGIJCCCCJIGG..', '....GGGGGGGG....'], 16, 18, 'flame')
def brush():
    C = {}; a, b = (17.6, 2.4), (2.4, 17.6); stick(C, a, b, lambda t: 1.35, 'wood', 20, 20, 0, .52); stick(C, a, b, lambda t: 1.9, 'gold', 20, 20, .52, .62); stick(C, a, b, lambda t: 2.7*math.sin(math.pi*min(1, max(0, (t-.50)/.52)))**.75+.1, 'white', 20, 20, .62, .84); stick(C, a, b, lambda t: 2.7*math.sin(math.pi*min(1, max(0, (t-.50)/.52)))**.75+.1, 'hair', 20, 20, .84, 1.0)
    C = outline(C, 20, 20); dab(C, 16, 2, ['.I', 'IJ'], RK); return C
def glue():
    b = dome(9.5, 12.4, 7.4, 6.2, 6); C = relief({}, 'wood', lambda x, y: b(x, y) if y > 7.4 and y < 18 else -1, 20, 20, cuts=(.32, .52, .72, .93)); C = outline(C, 20, 20); S = {}; stick(S, (17.5, 1.2), (10.5, 8.2), lambda t: 1.1, 'straw', 20, 20, 0, 1); C = {**C, **outline(S, 20, 20)}
    dab(C, 2, 6, ['..MMMMMMMMMMM..', '.MRQCCCCCCCPOM.', 'MRQCDEEEDDDCPOM', 'MQPPCCDDDCCPOOM', '.MPPPDEDPPOODM.', '..MMMDEDMMMMDM.', '.....DED....C..', '.....DDC.......', '......C........'], RK); dab(C, 11, 5, ['bdb', 'bcb'], RK); return C
def broom():
    C = {}; stick(C, (18, 1.6), (8.6, 11), lambda t: 1.0, 'wood', 20, 20, 0, 1); S = {}; stick(S, (10.2, 9.4), (2.2, 17.4), lambda t: 1.6+4.0*t**.8, 'straw', 20, 20, 0, 1.0)
    for (x, y), (r, s) in list(S.items()):
        d = (x-10.2)*.7+(y-9.4)*.7; q = math.atan2(y+.5-7, x+.5-12.4)
        if int(q*11) % 2: S[x, y] = (r, max(1, s-1))
    C = outline({**C, **S}, 20, 20); R = {}; stick(R, (9.6, 10), (7.6, 12), lambda t: 3.1, 'red', 20, 20, 0, 1); C.update(R); return C
def hut():
    C = {}
    r = lambda x, y: (lambda e: 5*math.sqrt(max(0, 1-e)) if e < 1 and y < 11.2 else -1)(abs((x-10)/9.4)**2.3+((y-11.5)/8.6)**2)
    relief(C, 'straw', r, 20, 20, cuts=(.30, .47, .66, .88)); C = outline(C, 20, 20)
    for x in range(20):
        y = 11+((x*7) % 3 == 0)
        if (x, 10) in C and 1 < x < 18 and y == 12: C[x, 11] = ('straw', 2); 
    for x, y0, y1 in ((5, 5, 9), (10, 2, 9), (15, 5, 9)):
        for y in range(y0, y1+1):
            if C.get((x, y), ('', 0))[1]: C[x, y] = ('straw', 1)
    dab(C, 2, 12, ['MSUUUUUUUUUUUUSM', 'MPMMMMMWWMMMMMOM', 'MPMQPPMXWMFMEMOM', 'MPMPPOMXWMMMMMOM', 'MPMPEOMWWMEMDMOM', 'MPMPPOMWVMMMMMOM', 'ijkkjkkjkjkkjkji', 'gggggggggggggggg'], RK); return C
def shard():
    C = relief({}, 'white', (lambda f: lambda x, y: min(2, f(x, y)*1.1) if f(x, y) >= 0 else -1)(poly([(3, 7), (10, 1.5), (13.5, 3), (12, 8), (14, 11.5), (8, 14.5), (6, 11.5)])), 20, 20, 2, 5, cuts=(.36, .56, .72, .9)); D = relief({}, 'white', (lambda f: lambda x, y: min(2, f(x, y)*1.1) if f(x, y) >= 0 else -1)(poly([(12, 14.5), (16.5, 10.6), (18.6, 15), (15, 18.6)])), 20, 20, 2, 5, cuts=(.36, .56, .72, .9)); C = outline({**C, **D}, 20, 20)
    E = relief({}, 'white', (lambda f: lambda x, y: min(1.5, f(x, y)) if f(x, y) >= 0 else -1)(poly([(3, 15), (6.5, 16), (4.6, 18.8), (2.2, 18)])), 20, 20, 2, 5); C.update({p: v for p, v in outline(E, 20, 20).items() if p not in C})
    dab(C, 6, 4, ['...22..', '..2332.', '.23.32.', '..2...2', '.2..32.', '..223..'], RK); dab(C, 14, 13, ['.22.', '2..2'], RK); return C
def lock(): return art([
 '....gggggg....', '...glkkjjig...', '..glkggggjig..', '..gkjg..gjig..', '..gkjg..gjig..', '..gkjg..gjig..', '.AAAAAAAAAAAA.', 'AFFEEEEEDDDDCA', 'AFEEDDDDDDDCCA', 'AEEDDDAADDDCCA', 'AEDDDAAAADDCBA', 'AEDDDDAADDCCBA', 'AEDDDDAADDCCBA', 'ADDDDCCCCCCBBA', 'ACCCCCCBBBBBBA', '.AAAAAAAAAAAA.'], 14, 16, 'lock')
def check(): return art([
 '...........ss.', '..........sxws', '.........sxwvs', '........sxwvus', '.ss....sxwvus.', 'sxws..sxwvus..', 'swwwssxwvus...', 'suvwwwwvus....', '.suvwwvus.....', '..suvvus......', '...suus.......', '....ss........'], 14, 12, 'check')
def bang(): return art([
 '..SSSSSSSSSS..', '.SXXXXXXXXWVS.', 'SXXXXGGGGWWVUS', 'SXXXXGKJGWWWUS', 'SXXXXGKJGWWWUS', 'SXXXXGJJGWWWUS', 'SXXXXGJIGWWWUS', 'SXXXXWGGWWWWUS', 'SXXXXGGGGWWWUS', 'SXXXXGJIGWWWUS', 'SWXXXGGGGWWVUS', '.SVWWWWWWVVUS.', '..SSSSWVUSSS..', '.....SWUS.....', '.....SUS......', '......S.......'], 14, 16, 'bang')
def arrow(): return art([
 '...GGGGGGGG...', '...GLLKKKJG...', '...GLKJJJIG...', '...GLKJJJIG...', '...GLKJJJIG...', 'GGGGLKJJJIGGGG', 'GLLLLKJJJJJIIG', '.GLKKJJJJJIIG.', '..GLKJJJJIIG..', '...GKJJJIIG...', '....GKJIIG....', '.....GJIG.....', '......GG......', '..............'], 14, 14, 'arrow')
def star():
    P = [(7+(7.1 if i % 2 == 0 else 3.7)*math.sin(math.pi*i/5), 7.6-(7.1 if i % 2 == 0 else 3.7)*math.cos(math.pi*i/5)) for i in range(10)]; f = poly(P); C = {}
    for y in range(14):
        for x in range(14):
            if f(x+.5, y+.5) < .12: continue
            a = (math.atan2(x+.5-7, 7.6-y-.5) % (2*math.pi))/(math.pi/5); k = int(a); m = (k+.5)*math.pi/5; l = -math.sin(m)*.6+math.cos(m)*.7; C[x, y] = ('gold', 5 if l > .55 else 4 if l > .0 else 3 if l > -.55 else 2)
    C = outline(C, 14, 14); return C
def lamp():
    return art(['......MM......', '.....MQPM.....', '....MMMMMM....', '..MMQQPPPOMM..', '.MQQPPPPPOOOM.', '.MMMMMMMMMMMM.', '..GEFFFFFEDG..', '.GEFFFFFFEEDG.', '.GEFFXXXFFEDG.', '.GEFXXXXFFEDG.', '.GEFXXXXFFEDG.', '.GDEFFFFFEDCG.', '.GCDEEEEEDCCG.', '..GCDDDDDCCG..', '..MMMMMMMMMM..', '...MPPPOOOM...', '....MMJIMM....', '......JI......'], 14, 18, 'lamp')
def moonbit():
    d = dome(8.6, 8, 7.2, 7.2, 5.5); p = poly([(-2, -2), (13.4, -2), (11.4, 3), (13, 4.6), (10, 7), (12.4, 9), (9.2, 11), (10.6, 12.6), (8.6, 18), (-2, 18)]); C = relief({}, 'straw', lambda x, y: d(x, y) if d(x, y) >= 0 and p(x, y) >= 0 else -1, 16, 16, 2, 5, cuts=(.10, .30, .48, .80)); C = outline(C, 16, 16)
    for (x, y), (r, s) in list(C.items()): # 깨진 단면은 금빛으로 이어 붙일 자리
        if s and C.get((x+1, y), ('', 1))[1] == 0 and x > 7: C[x, y] = ('gold', 4 if y < 9 else 3)
    dab(C, 5, 4, ['.cc.', 'cddf', 'cddf', '.ff.'], RK); dab(C, 4, 10, ['cd', 'df'], RK); dab(C, 9, 2, ['de'], RK); return C
SIZE = dict(coin=(16, 16), nugget=(16, 16), flame=(16, 18), brush=(20, 20), glue=(20, 20), broom=(20, 20), hut=(20, 20), shard=(20, 20), lock=(14, 16), check=(14, 12), bang=(14, 16), arrow=(14, 14), star=(14, 14), lamp=(14, 18), moonbit=(16, 16))
