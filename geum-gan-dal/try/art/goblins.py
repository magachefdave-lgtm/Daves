# 도깨비 얼굴 다섯(상반신 64x64, 표정마다 몸짓도 다르다). 몸은 블렌더로 빚고 눈·코·입은 gobfeat.py 가 칸으로 찍는다.
from gob import *
import pickle
def body(ramp, col, trim, tie=None, w=1.0, dz=0, git=True, arms=True, sleeve=None, wide=0):
    """도깨비 몸: faces.body 를 줄이거나 키워 쓴다"""
    k = Part((0, 1, dz), Y17*.5); c, r = (0, 0, -2), (23*w, 12, 19); f = surf(c, r); k.set(col, 'body')
    k.blob(c, r, lambda p: (p.x*(1+.10*max(0, .3-p.z)), p.y, p.z)); k.set(ramp, 'neck', -.12).blob((0, 0, 15), (7+wide, 6, 8))
    if arms:
        for s, n in ((-1, 'armL'), (1, 'armR')): k.set(sleeve or col, n).blob((s*20.5*w, 1, -3), (8.5, 10, 14.5))
    if git:
        g = w
        k.set(trim, 'gitR'); band(k, f, [(9.5*g, 17), (4*g, 8), (-3*g, 1)], 5, .7); k.set('white', 'dongR', .1); band(k, f, [(6.6*g, 18), (2*g, 10), (-1*g, 6)], 2.4, 1.6)
        k.set(trim, 'gitL'); band(k, f, [(-9.5*g, 17), (-3.5*g, 8), (4.5*g, 0)], 5, 2.2); k.set('white', 'dongL', .1); band(k, f, [(-6.8*g, 18), (-1.4*g, 10), (3*g, 5)], 2.4, 3.2)
    if tie:
        k.set(tie, 'tie', .05); band(k, f, [(5, 5.5), (10, 8), (14, 6.5)], 3.4, 3.4); band(k, f, [(6, 5), (7.5, -4)], 3.6, 3.2); band(k, f, [(6.5, 5), (12, -4)], 3.4, 3); k.set(tie, 'knot', .1).blob(f(5.8, 5, 3), (2.3, 2, 2.3))
    return k, f
def head(ramp, z, r, x=0, fair=.06, ear=(2.6, 2.2, 3.8), earz=-2, fn=None, yaw=0, rot=0, earout=.4):
    k = Part((x, -1, z), Y17+yaw); k.M = k.M @ rotY(rot); k.set(ramp, 'skin', fair); k.blob((0, 0, 0), r, fn); anchor(k, r)
    if ear:
        for s in (-1, 1): k.set(ramp, 'ear').blob((s*(r[0]+earout), 1.5, earz), ear, lambda p, s=s: (p.x+s*.35*max(0, p.z), p.y, p.z))
    return k
def dk0(e):
    dz = (0, 1, -1.5)[e]
    b, f = body('lime', 'red', 'blue', None, .72, -5+dz*.5, arms=False)
    # 색동 소매: 마디마다 색이 다르다. 손을 가슴 앞에 모으거나(겁), 들거나(신남), 늘어뜨린다(울상)
    col = ['gold', 'white', 'blue', 'cyan', 'red']
    for s in (-1, 1):
        A = Vector((s*15, 0, 7)); B = {0: Vector((s*7.5, -14, 4)), 1: Vector((s*22, -7, 13)), 2: Vector((s*19, -5, -4))}[e]; mid = (A+B)/2+Vector((s*(4.5 if e == 0 else 1), 0, -3 if e == 0 else -1.5))
        q = lambda t: A*(1-t)**2+mid*2*t*(1-t)+B*t*t
        for i, c in enumerate(col): b.set(c, f'slv{s}{i}', .05).tube([q(i/5-.02), q((i+.5)/5), q((i+1)/5)], 5.2+.25*i, 16)
        if e != 2: hand(b, B+(B-mid).normalized()*(2.6 if e == 0 else 5)+Vector((0, -1.5, 1.2)), 'lime', f'hand{s}', 3.6 if e == 0 else 4.8, rot=rotZ(-s*.3))
    h = head('lime', 27.5+dz, (19.5, 16, 16), -1, .10, (4.6, 2.4, 5.6), -1, lambda p: (p.x*(1+.10*max(0, 1-abs(p.z+.4)*1.6)), p.y, p.z), rot=(0, -.06, .04)[e], earout=1.6)
    # 더벅머리: 이마로 내려온 앞머리 다발
    h.set('hair', 'hair', .02); h.blob((0, 1.2, 1.4), (20.4, 16.8, 16.6), None, lambda p: p.z > .60-.9*max(0, p.y)-.10*abs(p.x), sub=6)
    spikes(h, [((-13, -6, 12), (-19, -11, 11), (-20, -10, 4), 4.2), ((-7, -9, 13.5), (-11, -16, 13), (-12, -15.5, 6.5), 4.2), ((0, -10, 14), (-3, -17, 13.5), (-3, -16.5, 7.5), 4.2), ((7, -9, 13.5), (7, -17, 13), (6, -16, 7), 4.2), ((13, -6, 12), (17, -12, 11), (15.5, -13, 4.5), 4.2),
               ((-10, 2, 15), (-18, 0, 20), (-22, 0, 15.5), 3.6), ((11, 2, 15), (19, 0, 21), (23, 0, 16), 3.6), ((6, 4, 16), (10, 2, 23), (15, 2, 22), 3.4), ((-6, 4, 16), (-9, 2, 23), (-14, 2, 22), 3.4)], 'hair', 'hair', .02)
    horn(h, (1, -7, 13), (1, -8.5, 22), (4 if e != 2 else 9, -8, 27.5 if e != 2 else 20.5), 4.6, 'horn', rings=2.5)
def dk1(e):
    dz = (0, .8, -1)[e]
    b, f = body('azure', 'white', 'white', None, 1.02, -2+dz*.4, wide=5)
    # 배자(조끼): 앞섶이 벌어진 금빛 덧옷
    b.set('gold', 'vest', .0); b.blob((0, .2, -2), (24.4, 13.4, 19.6), lambda p: (p.x*(1+.10*max(0, .3-p.z)), p.y, p.z), lambda p: abs(p.x+.0) > .30-.22*min(0, p.z-.2) and abs(p.x) < .86 or p.y > .2, sub=6)
    b.set('wood', 'btn', .1)
    h = head('azure', 27+dz, (22, 17, 16.4), -1, .05, (3, 2.4, 4), 1, lambda p: (p.x*(1+.16*max(0, 1-abs(p.z+.5)*1.7)-.10*max(0, p.z)), p.y*(1+.05*max(0, -p.z)), p.z*(1 if p.z > 0 else .97)), rot=(0, .05, -.03)[e], earout=-.4)
    for s in (-1, 1): h.set('azure', f'chk{s}', .07).blob((s*13.2, -10.5, -7.2), (7.4, 6, 6.2))
    h.set('hair', 'hair', .04); h.blob((0, .6, 1), (22*.985, 17.6, 17.4), None, lambda p: p.z > .60-1.0*max(0, p.y)-.16*abs(p.x)**2, sub=6)
    # 망건 띠와 상투, 옥 동곳
    h.set('hair', 'sang', .10); h.blob((1, 1, 19.6), (5.6, 5.2, 3.8)); h.blob((1, 1, 24), (4.4, 4.2, 4.4)); h.set('red', 'sangr', .1); h.ring((1, 1, 20.8), 4.7, 4.4, 1.2); h.set('cyan', 'jade', .2).blob((1, -3, 25), (1.5, 1.2, 1.5), sub=3)
    for s in (-1, 1): horn(h, (s*11, -6, 12), (s*14.5, -8, 19), (s*(15.5 if e != 2 else 20), -7, 23.5 if e != 2 else 19), 4.0, f'horn{s}', rings=2)
    h.set('azure', 'nose', .10).blob((0, -17.4, -2.4), (3.2, 2.4, 2.5))
    # 술 호리병: 울상이면 거꾸로 들어도 한 방울뿐
    H = {0: (15, -21, 3), 1: (17, -22, 9), 2: (15.5, -21, 5)}[e]; H = Vector(H); b.set('white', 'slv', .03).tube([(23, -2, 0), (23, -12, -6), H+Vector((3, 4, -5))], [6.6, 6.6, 7], 16)
    M = Matrix.Translation(H+Vector((-1, -3, 1))) @ rotY({0: -.22, 1: .2, 2: -1.95}[e]); g = b.M; b.M = b.M @ M
    b.set('straw', 'gourd', .02); b.turn((0, 0, 0), [(-6.6, 0), (-6.4, 2.6), (-4.6, 5.4), (-1.6, 6.6), (1.2, 5.8), (3.2, 3.6), (4.3, 2.9), (5.4, 3.5), (7.4, 4.3), (9.2, 3.7), (10.6, 1.9), (12.4, 1.5), (12.5, 0)], 40); b.set('red', 'gcord', .08); b.ring((0, 0, 4.3), 3.2, 3.2, .95); ANC['drop'] = (b.M @ Matrix.Translation((0, 0, 14)), (1, 1, 1)); b.set('wood', 'gcap', .05).blob((0, 0, 12.8), (1.8, 1.8, 1.6), sub=3); b.M = g
    hand(b, H+Vector((3, -6.5, -4 if e != 2 else 1)), 'azure', 'hand', 3.8, rot=rotZ(-.2))
def dk2(e):
    dz = (0, 1, -1.5)[e]
    b, f = body('crim', 'blue', 'cyan', None, .92, -3+dz*.4)
    h = head('crim', 29+dz, (18, 15.5, 16), -1, .05, (3.4, 2.4, 4.6), -1, lambda p: (p.x*(1+.14*max(0, 1-abs(p.z+.55)*1.8)-.04*max(0, p.z)), p.y, p.z), rot=(0, -.05, .04)[e], earout=.6)
    h.set('hair', 'hair', .02); h.blob((0, 1, 1.2), (18.9, 16.3, 16.8), None, lambda p: p.z > .52-1.0*max(0, p.y) and p.y > -.62, sub=6)
    spikes(h, [((-15, -3, 8), (-20, -5, 6), (-20.5, -5, -1), 3), ((15, -3, 8), (20, -5, 6), (21.5, -5, -1), 3), ((17, 0, 8), (23, -1, 8), (24, -1, 3), 3)], 'hair', 'hair', .02)
    h.set('crim', 'nose', .10).blob((0, -16, -5.6), (3, 2.2, 2.2))
    # 패랭이: 대나무 모자에 목화송이 둘
    n0 = len(h.obs); T = h.M; h.M = h.M @ Matrix.Translation((0, 0, 13.6)) @ rotX(-.10) @ rotY((-.05, .05, .10)[e]); h.set('straw', 'brim', .02); h.turn((0, 0, 0), [(-1.8, 25), (-1.2, 25.3), (.6, 17), (1.4, 11.5), (0, 11), (-.8, 17), (-1.9, 25)], 72); h.set('straw', 'crown', .06); h.turn((0, 0, 0), [(0, 11.8), (5, 11.2), (9.5, 8.6), (11.8, 4), (12.2, 0)], 60)
    horn(h, (-1, -2, 9), (-1, -3, 15), (1.5, -3, 18), 3.6, 'horn', 'crim', rings=2, bias=.16)
    h.set('red', 'pband', .06); h.turn((0, 0, 0), [(.8, 11.8), (1, 12.5), (3.8, 12.2), (4, 11.2)], 60)
    for s, x in ((-1, -9.5), (1, 11)): h.set('white', f'cot{s}', .14); [h.blob((x+a, -9.5, 5.4+c), (3.1, 2.8, 3.1), sub=4) for a, c in ((-1.8, 0), (1.8, 0), (0, 2.4))]
    for o in h.obs[n0:]: o.visible_shadow = False
    h.M = T
    # 목에 건 엽전 꾸러미
    if e != 1:
        b.set('straw', 'cord', -.05); b.tube([f(-13, 15, .8), f(-10, 6, 1.2), f(-3, 0, 1.4), f(5, 0, 1.4), f(11, 7, 1.2), f(14, 15, .8)], .8)
        for i, (x, z) in enumerate([(-8.5, 4), (-2.4, 0), (4.4, 0), (10.4, 4.6)]): b.set('gold', f'coin{i}', .08); b.turn(f(x, z-1.4, 2.4), [(0, 0), (0, 3.6), (1.2, 3.6), (1.3, 0)], 28, M=rotX(math.pi/2))
    else:   # 신나서 꾸러미를 흔든다
        H = Vector((19, -18, 13)); b.set('blue', 'slv', .04).tube([(19, -1, 2), (22, -9, 0), H+Vector((1.5, 4, -5))], [6.6, 6.4, 6.2], 16); hand(b, H, 'crim', 'hand', 4.4, rot=rotZ(-.2))
        for i, (x, z) in enumerate([(-3.5, -6), (-5, -11), (1.5, -7.5), (.5, -13)]): b.set('gold', f'coin{i}', .08); b.turn(H+Vector((x, -5-i*.6, z)), [(0, 0), (0, 3.8), (1.2, 3.8), (1.3, 0)], 28, M=rotX(math.pi/2))
def dk3(e):
    dz = (0, 1, -1.5)[e]
    # 뒤로 솟은 꼬리
    k = Part((0, 0, 0)); n = 18; P = [Vector((14, 14, 0)), Vector((29, 14, 14)), Vector((18.5, 13, 44 if e != 2 else 27))]; q = lambda t: P[0]*(1-t)**2+P[1]*2*t*(1-t)+P[2]*t*t; R = lambda t: 1.2+7.2*math.sin(math.pi*min(1, t*.92+.1))**.8
    k.set('fox', 'tail', .16).tube([q(i/n*.74) for i in range(n+1)], [R(i/n*.74) for i in range(n+1)], 18); k.set('white', 'tailt', .10).tube([q(.70+.3*i/n) for i in range(n+1)], [R(.70+.3*i/n)*(1 if i else .9) for i in range(n+1)], 18)
    b, f = body('fox', 'cyan', 'plum', 'plum', .84, -2+dz*.4)
    h = head('fox', 28.5+dz, (17.5, 15, 14), -1, .05, None, 0, lambda p: (p.x*(1+.12*max(0, 1-abs(p.z+.25)*1.9)-.34*max(0, -p.z-.45)), p.y, p.z), rot=(-.05, .05, .06)[e])
    # 흰 뺨털과 주둥이
    for s in (-1, 1): h.set('white', 'fluff', .02); spikes(h, [((s*10, -7, -5), (s*17, -9, -6), (s*22.5, -6, -2.5), 5), ((s*9, -8, -8), (s*15, -9, -11), (s*19.5, -7, -9.5), 4.4)], 'white', 'fluff', .02)
    h.set('white', 'fluff', .02).blob((0, -7, -8), (12, 8.4, 6.6)); h.set('white', 'muz', .08).blob((0, -14.5, -6), (6.6, 6, 4.6), lambda p: (p.x*(1+.18*p.y), p.y, p.z))
    # 귀: 울상이면 옆으로 눕는다
    for s in (-1, 1):
        t = h.M; h.M = h.M @ Matrix.Translation((s*12.6, 0, 7.4)) @ rotY(s*(.52 if e != 2 else 1.3)); ear = lambda p: (p.x*(1-.62*max(0, p.z+.1)), p.y, p.z)
        h.set('fox', f'ear{s}', .02).blob((0, 0, 6), (7.4, 3.6, 12.5), ear); h.set('cheek', f'eari{s}', -.12).blob((0, -2.6, 5.4), (4.4, 1.9, 9), ear); h.set('hair', f'eart{s}', .06).blob((0, 0, 6), (7.7, 3.9, 12.9), ear, lambda p: p.z > .60); h.M = t
    # 두 귀 사이에 삐딱하게 얹은 작은 갓
    t = h.M; h.M = h.M @ Matrix.Translation(((1, -4, 14.4), (0, -4, 15), (6, -6, 13.4))[e]) @ rotX(-.12) @ rotY((.14, -.10, .42)[e]); n0 = len(h.obs)
    h.set('hair', 'gbrim', .04); h.turn((0, 0, 0), [(-1.4, 18.6), (-.8, 18.8), (0, 10), (.3, 5.8), (-.6, 5.8), (-.9, 10), (-1.5, 18.6)], 60); h.set('hair', 'gcrown', .04); h.turn((0, 0, 0), [(-.2, 6.6), (10.5, 5), (11, 4.4), (11.1, 0)], 48); h.set('blue', 'gband', .1); h.turn((0, 0, 0), [(.2, 6.5), (.3, 7), (1.7, 6.9), (1.8, 6)], 48)
    for o in h.obs[n0:]: o.visible_shadow = False
    h.M = t
    # 갓끈: 턱 아래로 둘러 호박 구슬을 드리운다
    h.set('hair', 'gkk', .16)
    for s in (-1, 1): h.tube([(s*14.6, -7.5, 11.5), (s*16.4, -8, 3), (s*15, -10.5, -6), (s*8.5, -13.5, -12.5), (s*1, -14, -14.5)], .7)
    ANC['bead'] = (h.M @ Matrix.Translation((0, -14, -14.5)), (1, 1, 1))
    # 쥘부채: 평소엔 접어 들고, 신나면 활짝 편다
    H = {0: Vector((13, -19, 2)), 1: Vector((16, -20, 4)), 2: None}[e]
    if H:
        b.set('cyan', 'slv', .04).tube([(18, -1, 2), (20, -10, -3), H+Vector((2, 4, -4))], [6.4, 6.6, 7], 16)
        if e == 0: b.set('wood', 'fan', .14).tube([H+Vector((2, -3, -4)), H+Vector((-5.5, -4, 13))], [1.3, 2.2], 10)
        else:
            for i in range(9):
                a0, a1 = [math.radians(168-150*(i+j)/9) for j in (0, 1)]; pt = lambda a, r, y: H+Vector((r*math.cos(a), y, r*math.sin(a)+1)); b.set('white' if i % 2 else 'red', f'fan{i}', .02); b.add([pt(a0, 3, -4), pt(a1, 3, -4), pt(a1, 17, -4), pt(a0, 17, -4)], [(0, 1, 2, 3)])
        hand(b, H, 'fox', 'hand', 3.9, rot=rotZ(-.2))
def dk4(e):
    dz = (0, 1, -1.5)[e]
    b, f = body('violet', 'hair', 'red', None, 1.0, -2+dz*.4, wide=3)
    # 호피 어깨걸이
    b.set('gold', 'tiger', .02); b.blob((0, .4, 1), (28, 14, 18.4), None, lambda p: p.z > .08+.06*math.sin(11*p.x) and (abs(p.x) > .36 or p.y > 0), sub=6)
    # 방망이: 어깨에 멘다. 울상이면 부러져 고꾸라진다
    c = Part((0, 0, dz*.4), Y17*.5)
    if e == 2: club(c, (20, 6, 6), (24.5, 6, 29), 2.6, 5.4, bumps=2)
    else: club(c, (16, 7, 4), (21.6, 11, 47.5 if e == 0 else 50), 2.6, 7.2, bumps=4)
    h = head('violet', 27.5+dz, (18.6, 15.6, 16), -3, .05, (3.2, 2.4, 4.6), 0, lambda p: (p.x*(1+.18*max(0, 1-abs(p.z+.55)*1.8)-.06*max(0, p.z)), p.y, p.z*(1 if p.z > 0 else .98)), rot=(0, -.07, .05)[e], earout=.8)
    h.set('hair', 'hair', .04); h.blob((0, 1, 1.2), (19.5, 16.5, 16.8), None, lambda p: p.z > .66-1.1*max(0, p.y)-.12*abs(p.x)**2, sub=6)
    spikes(h, [((-14, -2, 9), (-21, -4, 8), (-22.5, -4, .5), 3.6), ((14, -2, 9), (21, -4, 8), (23.5, -4, .5), 3.6), ((-15, 0, 4), (-21, -2, 0), (-21.5, -2, -8), 3.2), ((15, 0, 4), (21, -2, 0), (22, -2, -8), 3.2), ((-5, 0, 16), (-8, 0, 22), (-3, 0, 25), 4), ((1, 0, 16), (1, 0, 24), (6, 0, 27), 4.6), ((6, 0, 15), (10, 0, 21), (13, 0, 21), 3.6)], 'hair', 'hair', .04)
    h.set('red', 'hb', .06); h.turn((0, .6, 9.8), [(0, 16.2), (.1, 16.8), (3.2, 15), (3.3, 14)], 64, (1, .90))
    for s in (-1, 1): horn(h, (s*10.5, -5, 12), (s*19.5, -7, 16), (s*16, -7, 30), 5.2, f'horn{s}', rings=3)
    h.set('violet', 'nose', .10).blob((0, -16.2, -3), (4.6, 3.2, 3.4))
    # 턱수염과 구레나룻
    spikes(h, [((-13, -6, -9), (-16, -8, -13), (-17, -8, -17), 3.4), ((-7, -10, -12.5), (-9, -12, -17), (-10, -12, -20.5), 3.6), ((0, -11, -13.6), (0, -14, -19), (-1.5, -13, -23.5), 4), ((7, -10, -12.5), (8, -12, -17), (7.5, -12, -20.5), 3.6), ((13, -6, -9), (16, -8, -13), (16, -8, -17.5), 3.4)], 'hair', 'beard', .06)
UP = dict(dk0=5, dk1=5, dk2=2.5, dk3=2, dk4=3)
def go(n, e, fn=None, W=64, H=64, tilt=8, out=None):
    start(); ANC.clear(); (fn or globals()[n])(e); lift(UP.get(n, 0)); S = shoot(W, H, tilt=tilt); S['anc'] = {k: ([list(q) for q in M], tuple(r)) for k, (M, r) in ANC.items()}; pickle.dump(S, open(f'{TMP}/{out or n}_{e}.pkl', 'wb'))
if __name__ == '__main__':
    for n in (sys.argv[1].split(',') if len(sys.argv) > 1 else ['dk0', 'dk1', 'dk2', 'dk3', 'dk4']):
        for e in (map(int, sys.argv[2]) if len(sys.argv) > 2 else range(3)): go(n, e)
