# 걷는 도깨비 다섯(36x40)과 큰 도깨비(64x72). 왼쪽을 보고 걷는 네 장. 눈·입은 칸으로 찍는다.
from gob import *
from px import dab
import pickle, folk
from gobfeat import SK, keys
Y = math.radians(-44); SX = dict(dw0=-4.5, dw1=2, dw2=-3, dw3=-3.5, dw4=-2.5, dw5=-3); LEG = lambda ph: {0: 1, 1: 0, 2: -1, 3: 0}[ph]
def hd(z, r, ramp, y=0, ear=(1.1, 1.3, 1.9), fn=None, tilt=0):
    k = Part((0, y, z), Y); k.M = k.M @ rotX(tilt); k.set(ramp, 'skin', .10).blob((0, 0, 0), r, fn); anchor(k, r)
    if ear:
        k.set(ramp, 'ear', .05)
        for q in (-1, 1): k.blob((q*(r[0]+.2), 1, -.6), ear, sub=3)
    return k
def feet(ph, ramp, sp=2.1, st=3, hip=6, pant='white', shoe='straw', r=2.1, yy=0, wrap=None):
    """바지와 짚신. 앞발(+x)이 보는 쪽"""
    k = Part((0, yy, 0), Y); a = LEG(ph)
    for q in (-1, 1):
        f = -a*q*st; up = 1.4 if (ph == 1 and q == 1) or (ph == 3 and q == -1) else 0; n = f'leg{q}'; b = .03 if q > 0 else -.12
        k.set(pant, n, b); k.tube([(q*sp*.8, 0, hip), (q*sp, f*.5-up*.4, hip*.5+1.2), (q*sp, f+up*.8, 2.3+up)], [r*1.12, r*1.15, r*.85])
        if wrap: k.set(wrap, 'wr'+n, b); k.tube([(q*sp, f+up*.8, 3.4+up), (q*sp, f+up*.8, 2.3+up)], r*.95)
        k.set(shoe, 'sh'+n, .06+b); k.blob((q*sp, f-.8+up*.6, 1.5+up), (r*.92, r*1.45, 1.35), sub=3)
    return a
def arm(k, q, A, B, col, ramp, r=1.9, bias=.03, h=1.45, mid=None, cols=None, name=None):
    A, B = Vector(A), Vector(B); m = Vector(mid) if mid else (A+B)/2+Vector((q*.5, .3, 0)); f = lambda t: A*(1-t)**2+m*2*t*(1-t)+B*t*t; n = name or f'arm{q}'; d = (B-m).normalized()
    if cols:
        for i, c in enumerate(cols): m0 = len(cols); k.set(c, f'{n}{i}', bias); k.tube([f(i/m0-.02), f((i+.5)/m0), f((i+1)/m0)], r*(1+.05*i))
    else: k.set(col, n, bias); k.tube([f(i/6) for i in range(7)], [r*(.92+.03*i) for i in range(7)])
    k.set(ramp, f'hand{q}', .10).blob(B+d*h*.9, (h, h, h), sub=3); return B+d*h*.9
def torso(k, col, z0, z1, r0, r1, name='coat', bias=0, sq=(1, .86), belly=0):
    k.set(col, name, bias); k.turn((0, 0, 0), [(z0-.1, 0), (z0, r0*.94), (z0+.7, r0), (z0*.55+z1*.45, (r0+r1)/2+.4+belly), (z1-1.4, r1), (z1, r1*.6), (z1+.3, 0)], 40, sq)
def belt(k, col, z, r, h=1.2, name='sash', sq=(1, .88), bias=.06): k.set(col, name, bias); k.turn((0, 0, z), [(0, r-.4), (.1, r), (h, r-.1), (h+.1, r-.6)], 40, sq)
def dw0(ph):   # 꼬마: 제 몸만 한 방망이를 질질 끌고 종종걸음

    a = feet(ph, 'lime', 1.8, 3, 5, r=1.7); up = ph % 2; k = Part((0, 0, up), Y); torso(k, 'red', 4.4, 11, 4.7, 2.7); belt(k, 'blue', 6, 4.95, 1.1)
    arm(k, -1, (-3.6, 0, 9.6), (-5.2, -3.4*(-a)-1, 6), 'red', 'lime', 1.7); H = arm(k, 1, (3.8, 0, 9.6), (4.8, 4.2, 7.6), None, 'lime', 1.9, cols=['gold', 'white', 'blue', 'red'])
    c = Part((0, 0, 0), Y); club(c, (5.4, 2.6, 8.6+up), (8.4, 17.6, 4.4+.5*up), 1.2, 3.7, bumps=2)
    h = hd(17+up, (8, 7.4, 6.9), 'lime', ear=(1.4, 1.5, 2.3)); h.set('hair', 'hair', .04); h.blob((0, .7, .6), (8.5, 7.9, 7.4), None, lambda p: p.z > .50-1.3*max(0, p.y)-.05*abs(p.x), sub=5)
    w = .8*a; spikes(h, [((-3, -4, 6), (-4.5, -8, 6), (-5, -7.6, 3.2), 2), ((0, -4.4, 6.4), (-.5, -8.8, 6), (-.5, -8, 3), 2), ((3.4, -4, 6), (4, -8, 6), (4.5, -7.2, 3), 2), ((0, 5, 5), (0, 10, 7+w), (0, 11.5, 4+w), 2.2), ((0, 6, 1), (0, 10.5, 2+w), (0, 11, -1+w), 2.2), ((0, 1, 6), (0, 4, 10.5), (0, 7, 10+w), 2)], 'hair', 'hair', .04)
    horn(h, (0, -2.6, 6), (0, -3.6, 10), (0, -2.4, 13), 2.0, 'horn', bias=.1)
def dw1(ph):   # 뚱보: 배를 내밀고 뒤뚱, 호리병을 들었다
    a = feet(ph, 'azure', 2.6, 2.4, 5, r=2.4); up = ph % 2; sw = .06*a; k = Part((0, 0, up), Y); k.M = k.M @ rotY(sw)
    torso(k, 'white', 3.6, 16, 7.4, 4.2, belly=1.2, sq=(1, .98)); k.set('gold', 'vest', .02); k.turn((0, .5, 0), [(4.4, 7.7), (4.5, 8.1), (9, 7.9), (14.6, 5.1), (16, 3)], 40, (1, .98)); 
    k.set('white', 'belly', .06).blob((0, -4.6, 8), (4.6, 4.8, 5.4)); belt(k, 'red', 4.4, 8.4, 1.3, sq=(1, 1.0))
    arm(k, -1, (-5, 0, 13.6), (-7.4, -2.4*(-a)-1, 8.4), 'white', 'azure', 2.2); H = arm(k, 1, (5.2, 0, 13.6), (4.6, -10+.6*a, 9.4), 'white', 'azure', 2.3, mid=(8.6, -3, 7.4))
    M = Matrix.Translation(H+Vector((.2, -2.6, -.6))) @ Matrix.Scale(1.15, 4) @ rotX(.30+.12*a); g = k.M; k.M = k.M @ M; k.set('straw', 'gourd', .06); k.turn((0, 0, 0), [(-3.6, 0), (-3.5, 1.4), (-2, 3), (-.2, 3), (1.4, 1.5), (2.4, 1.7), (3.6, 1.9), (5, .9), (6, .7), (6.1, 0)], 28); k.set('red', 'gcord', .1); k.ring((0, 0, 1.5), 1.6, 1.6, .55); k.M = g
    h = hd(21.6+up, (9.2, 8.2, 7), 'azure', fn=lambda p: (p.x*(1+.12*max(0, 1-abs(p.z+.5)*1.7)-.08*max(0, p.z)), p.y*(1+.08*max(0, -p.z)), p.z)); h.set('azure', 'nose', .12).blob((0, -8.6, -1.4), (1.5, 1.5, 1.4), sub=3)
    h.set('hair', 'hair', .04); h.blob((0, .8, .5), (9.4, 8.7, 7.5), None, lambda p: p.z > .52-1.3*max(0, p.y), sub=5); h.set('hair', 'sang', .12).blob((0, .8, 9), (2.6, 2.6, 2.6)); h.set('red', 'sangr', .1); h.ring((0, .8, 7.6), 2.3, 2.3, .75)
    for s in (-1, 1): horn(h, (s*4.6, -3, 5), (s*6.4, -4, 8), (s*6.4, -3.4, 10.6), 1.8, f'horn{s}', bias=.1)
def dw2(ph):   # 외눈: 패랭이에 커다란 보따리, 엽전 꾸러미가 짤랑
    a = feet(ph, 'crim', 2, 3, 6, wrap='blue'); up = ph % 2; k = Part((0, 0, up), Y); torso(k, 'blue', 5, 14, 5.3, 3.4); belt(k, 'cyan', 7.6, 5.0, 1.2)
    b = .5*up; k.set('red', 'bag', .14).blob((0, 9, 11.5+b), (6.4, 5.6, 6), lambda p: (p.x*(1+.03*math.sin(6*p.z)), p.y, p.z*(1 if p.z < 0 else .92))); k.set('red', 'bagk', .12).blob((0, 8, 18+b), (1.7, 1.7, 1.3), sub=3); spikes(k, [((0, 8, 18+b), (0, 10.5, 20.5+b), (0, 12.6, 19+b), 1.5)], 'red', 'bagk', .12); k.set('red', 'strap', .1); k.tube([(2.6, 6, 15), (3.6, 0, 14.4), (2.4, -3.8, 11)], .9)
    arm(k, -1, (-4, 0, 12.4), (-5.4, -3.2*(-a)-.8, 7.6), 'blue', 'crim', 1.9); H = arm(k, 1, (4.2, 0, 12.4), (4.6, -8.4, 11.4+.4*a), 'blue', 'crim', 2.0, mid=(7.4, -2, 8.4))
    ANC['coin'] = (k.M @ Matrix.Translation(H), (1, 1, 1))
    h = hd(19.6+up, (7, 6.6, 6.6), 'crim'); h.set('hair', 'hair', .02); h.blob((0, .8, .4), (7.4, 7.1, 6.9), None, lambda p: p.z > .60-1.6*max(0, p.y+.15) and p.z > -.6, sub=5); h.set('crim', 'nose', .12).blob((0, -6.7, -2), (1.2, 1.3, 1.1), sub=3)
    n0 = len(h.obs); T = h.M; h.M = h.M @ Matrix.Translation((0, .4, 4.8)) @ rotX(-.10); h.set('straw', 'brim', .06); h.turn((0, 0, 0), [(-.9, 10.6), (-.4, 10.8), (.5, 5), (-.6, 4.8), (-1, 10.6)], 48); h.set('straw', 'crown', .08); h.turn((0, 0, 0), [(0, 5.2), (2.6, 4.9), (4.4, 3.4), (5.2, 0)], 40); h.set('red', 'pband', .1); h.turn((0, 0, 0), [(.4, 5.1), (.5, 5.6), (1.7, 5.5), (1.8, 4.6)], 40)
    for s in (-1, 1): h.set('white', f'cot{s}', .16).blob((s*3.4, -4.6, 2.6), (1.9, 1.7, 1.9), sub=3)
    for o in h.obs[n0:]: o.visible_shadow = False
    h.M = T
def dw3(ph):   # 여우: 작은 갓에 쥘부채, 꼬리가 살랑
    a = LEG(ph); feet(ph, 'fox', 1.7, 3.2, 6, shoe='hair', r=1.8); up = ph % 2; k = Part((0, 0, up), Y); torso(k, 'cyan', 4.2-up*.5, 14, 5.4, 3.2); belt(k, 'plum', 8.6, 4.5, 1.1); k.set('plum', 'gor', .1); k.tube([(1, -3.9, 9.4), (1.4, -4.9, 5.6)], .8)
    P = [Vector((0, 4, 6)), Vector((0, 13, 4+1.2*a)), Vector((0, 11.6, 20+1.5*a))]; q = lambda t: P[0]*(1-t)**2+P[1]*2*t*(1-t)+P[2]*t*t; R = lambda t: .7+3.4*math.sin(math.pi*min(1, t*.92+.08))**.8; n = 14
    k.set('fox', 'tail', .10).tube([q(i/n*.72) for i in range(n+1)], [R(i/n*.72) for i in range(n+1)], 14); k.set('white', 'tailt', .10).tube([q(.68+.32*i/n) for i in range(n+1)], [R(.68+.32*i/n) for i in range(n+1)], 14)
    arm(k, -1, (-3.8, 0, 12.4), (-5, -3*(-a)-.8, 7.6), 'cyan', 'fox', 1.9); H = arm(k, 1, (4, 0, 12.4), (4.6, -8.6, 10), 'cyan', 'fox', 2.0, mid=(7.4, -2, 7.6)); ANC['fan'] = (k.M @ Matrix.Translation(H), (1, 1, 1))
    h = hd(19+up, (7.2, 6.6, 6), 'fox', ear=None, fn=lambda p: (p.x*(1-.25*max(0, -p.z-.4)), p.y, p.z)); h.set('white', 'muz', .08).blob((0, -6.6, -2.4), (2.8, 3.6, 2.1)); h.set('white', 'fluff', .04).blob((0, -3, -3.4), (5.6, 3.8, 2.7)); spikes(h, [((4, -2, -2), (7.4, -1, -2.6), (8.4, 1.4, -2), 2.4), ((3.6, -2, -3.4), (6.4, -1, -4.6), (7, 1.4, -4.6), 2)], 'white', 'fluff', .04)
    for s in (-1, 1):
        t = h.M; h.M = h.M @ Matrix.Translation((s*5.4, 1.6, 3.4)) @ rotY(s*.62); ear = lambda p: (p.x*(1-.62*max(0, p.z+.1)), p.y, p.z); h.set('fox', f'ear{s}', .06).blob((0, 0, 2.6), (3.1, 1.9, 6), ear); h.set('cheek', f'eari{s}', -.05).blob((0, -1.4, 2.4), (1.8, 1, 4), ear); h.M = t
    n0 = len(h.obs); T = h.M; h.M = h.M @ Matrix.Translation((0, -1.8, 7.2)) @ rotX(-.12); h.set('hair', 'brim', .10); h.turn((0, 0, 0), [(-.8, 6), (-.3, 6.1), (.3, 2.6), (-.5, 2.6), (-.8, 6)], 40); h.set('hair', 'crown', .08); h.turn((0, 0, 0), [(-.2, 3), (4.8, 2.3), (4.9, 0)], 32); h.set('blue', 'gb', .1); h.turn((0, 0, 0), [(.3, 3), (.4, 3.3), (1.2, 3.2), (1.3, 2.4)], 32)
    for o in h.obs[n0:]: o.visible_shadow = False
    h.M = T
def dw4(ph):   # 대장: 방망이를 어깨에 메고 으스대며
    a = feet(ph, 'violet', 2.5, 3.2, 6, r=2.3, shoe='wood', wrap='red'); up = ph % 2; k = Part((0, 0, up), Y); torso(k, 'hair', 4.8, 15.4, 6.6, 4.2, bias=.14); belt(k, 'red', 6.8, 6.6, 1.5); k.set('red', 'bt', .1); k.tube([(2, -5.8, 7.4), (2.6, -6.6, 3.6)], .9)
    k.set('gold', 'tiger', .10); k.blob((0, .3, 12.6), (8.6, 7.2, 4.6), None, lambda p: p.z > -.35+.16*math.sin(7*math.atan2(p.y, p.x)))
    arm(k, 1, (5.6, 0, 13.4), (7.4, -3.4*a-1, 8.4), 'hair', 'violet', 2.4, bias=.16, h=1.8); H = arm(k, -1, (-5.4, 0, 13.2), (-7.2, -5.4, 13.4+.3*a), 'hair', 'violet', 2.4, bias=.06, mid=(-9, -1, 8), h=1.8)
    club(k, H+Vector((0, -1.6, -1.8)), H+Vector((14, 17, 14.4+.4*a)), 1.2, 4.2, bumps=3)
    h = hd(21.4+up, (7.8, 7.2, 6.8), 'violet', fn=lambda p: (p.x*(1+.12*max(0, 1-abs(p.z+.5)*1.8)), p.y, p.z)); h.set('violet', 'nose', .12).blob((0, -7.6, -1.6), (1.7, 1.8, 1.5), sub=3); h.set('hair', 'hair', .06); h.blob((0, .8, .5), (8.2, 7.8, 7.2), None, lambda p: p.z > .60-1.6*max(0, p.y), sub=5)
    w = .7*a; spikes(h, [((0, 5, 5), (0, 10, 6+w), (0, 11, 2.5+w), 2.3), ((0, 6, 0), (0, 10.4, 0+w), (0, 10.6, -4+w), 2.3), ((0, 0, 6), (0, 1.5, 10.6), (0, 4.6, 10+w), 2.2), ((0, 3, 6), (0, 6, 10), (0, 8.6, 8+w), 2.2)], 'hair', 'hair', .06); spikes(h, [((-3, -5, -5), (-3.4, -6.4, -7), (-3.4, -6.6, -8.6), 1.7), ((0, -5.4, -5.4), (0, -7.2, -7), (0, -7.4, -8.6), 1.8), ((3.2, -4.6, -5), (3.8, -6, -7), (3.8, -6, -8.8), 1.7), ((6, -1.6, -3.4), (7.4, -2.4, -5.6), (7.4, -2.4, -7.6), 1.8)], 'hair', 'beard', .10)
    h.set('red', 'hb', .08); h.turn((0, .5, 3.6), [(0, 7.1), (.1, 7.6), (1.5, 6.9), (1.6, 6)], 48, (1, .95))
    for s in (-1, 1): horn(h, (s*4.4, -2, 5), (s*8, -3, 7), (s*6.6, -2.6, 13), 2.2, f'horn{s}', bias=.1)
def dw5(ph):   # 큰 도깨비: 샅바 맨 씨름꾼 몸집, 검은 산발에 상투, 절구공이만 한 방망이
    a = feet(ph, 'jade', 6.2, 6, 15, r=5.8, shoe='straw', wrap='blue'); up = 1.6*(ph % 2); k = Part((0, 0, up), Y); k.M = k.M @ rotY(.03*a)
    k.set('jade', 'body', .04); k.turn((0, 0, 0), [(12, 0), (12.1, 10), (15, 12.6), (21, 13.4), (28, 13.6), (34, 11.6), (38, 7), (39, 0)], 56, (1, .86)); k.set('jade', 'belly', .08).blob((0, -4.6, 21), (9.6, 8.4, 8.6)); 
    for s in (-1, 1): k.set('jade', f'pec{s}', .08).blob((s*5.2, -7.8, 31), (5.8, 3.8, 4.2))
    k.set('white', 'pant', -.02); k.turn((0, 0, 0), [(8, 0), (8.1, 9.4), (11, 11.8), (15, 12.4), (15.6, 11.4)], 48, (1, .92)); k.set('red', 'satba', .06); k.turn((0, 0, 13), [(0, 12.4), (.2, 13.4), (4.2, 13.6), (4.5, 12.4)], 48, (1, .95)); k.set('red', 'satk', .12).blob((9.6, -8.6, 15), (3, 2.8, 2.8)); k.set('red', 'satt', .06); k.tube([(9.8, -9.4, 14), (10.8, -10.4, 9), (11, -9.4-a, 4.4)], [1.6, 1.9, 2.2])
    k.set('plum', 'vest', .02); k.blob((0, .4, 28), (18.5, 14.2, 12), None, lambda p: (p.y > 0 or abs(p.x) > .40+.16*p.z) and p.z > -.55, sub=6)
    for q in (-1, 1): k.set('plum', f'cap{q}', .06).blob((q*14.6, -.4, 32.4), (7.4, 7.6, 7), lambda p: (p.x, p.y, p.z*(1 if p.z > 0 else .75)))
    ANC['navel'] = (k.M @ Matrix.Translation((0, -4.6, 21)), (9.6, 8.4, 8.6))
    arm(k, -1, (-13, 0, 33), (-16, -7*(-a)-3, 18), 'jade', 'jade', 5, h=4.4, bias=0); H = arm(k, 1, (13.6, -1, 32), (17, -11, 27+.6*a), 'jade', 'jade', 5.4, bias=.05, mid=(21, -2, 18), h=4.6)
    club(k, H+Vector((.6, -3.4, -4)), H+Vector((2.6, 29, 30+.8*a)), 2.6, 9, bumps=4, bias=-.02)
    h = hd(45+up, (13.4, 12.4, 12), 'jade', y=0, ear=(2, 2.2, 3.4), fn=lambda p: (p.x*(1+.18*max(0, 1-abs(p.z+.55)*1.8)), p.y*(1+.06*max(0, -p.z)), p.z)); h.M = h.M @ Matrix.Translation((0, 0, 0)); h.set('jade', 'nose', .12).blob((0, -13, -2.4), (3.4, 3.4, 2.9))
    h.set('hair', 'hair', .04); h.blob((0, 1.4, 1), (14.2, 13.4, 12.8), None, lambda p: p.z > .60-1.6*max(0, p.y), sub=6); w = 1.4*a
    spikes(h, [((0, 8, 7), (0, 17, 8+w), (0, 19.5, 2+w), 4.4), ((0, 10, 1), (0, 18, 0+w), (0, 19, -7+w), 4.4), ((0, 9, -4), (0, 16, -5+w), (0, 17, -12+w), 4.2), ((9, 6, 5), (13, 11, 6), (14, 13, 0+w), 3.6), ((10, 7, 0), (14, 11, -1), (14, 12, -7+w), 3.4)], 'hair', 'hair', .05)
    h.set('hair', 'sang', .12).blob((0, 1.5, 17.4), (5, 4.8, 4.8), lambda p: (p.x*(1+.05*math.sin(9*p.z)), p.y, p.z)); h.set('white', 'sangr', .1); h.ring((0, 1.5, 13.6), 4, 4, 1.4)
    h.set('white', 'hb', .10); h.turn((0, .6, 6.6), [(0, 12.6), (.1, 13.4), (3, 12), (3.1, 10.6)], 56, (1, .95)); h.set('white', 'hbt', .08); h.tube([(4, 13, 7), (6, 17.5, 5+w), (6, 20, 0+1.6*w)], [1.8, 1.9, 2.2])
    spikes(h, [((-6, -9, -8.4), (-7, -12, -12), (-7, -12, -15.4), 3), ((0, -10, -9.6), (0, -14, -14), (0, -14, -18.4), 3.4), ((6, -8.6, -8.6), (7, -11, -12), (7.4, -11, -16), 3), ((11, -3, -5.6), (13.6, -4.4, -9), (13.8, -4.4, -13.6), 3.2), ((12, 2, -4), (14, 2, -8), (14, 2.4, -12), 3)], 'hair', 'beard', .10)
    for s in (-1, 1): horn(h, (s*8.4, -4.6, 8.4), (s*14, -7, 11), (s*11.8, -6, 18.5), 4.2, f'horn{s}', bias=.1, rings=3)
SIZE = {n: (36, 40) for n in ('dw0', 'dw1', 'dw2', 'dw3', 'dw4')}; SIZE['dw5'] = (64, 72); SK.update({f'dw{i}': r for i, r in enumerate(['lime', 'azure', 'crim', 'fox', 'violet', 'jade'])})
def go(n, ph): W, H = SIZE[n]; start(); ANC.clear(); globals()[n](ph); slide(SX[n]); lift(1 if n == 'dw5' else 0); S = shoot(W, H, tilt=10); S['anc'] = {k: ([list(q) for q in M], tuple(r)) for k, (M, r) in ANC.items()}; pickle.dump(S, open(f'{TMP}/{n}_{ph}.pkl', 'wb'))
def face(C, S, n, f):
    from gobfeat import BL, Pen, tiger; BL.update({f'dw{i}': i for i in range(6)}); P = Pen(C, S, n) if 0 else None
    M, r = S['anc']['face']; an = (Matrix(M), r); H, W = S['id'].shape; K = keys(n)
    def put(x, z, rows, dx=0, dy=0): a, b = at(an, x*r[0], z*r[2], H, 10, W); dab(C, round(a-max(map(len, rows))/2)+dx, round(b-len(rows)/2)+dy, rows, K)
    if n == 'dw0': put(-.46, -.02, ['.KKK', 'KWWW', 'KWKW', 'KWWW', '.KKK']); put(.40, -.02, ['.KKK.', 'KWWWK', 'KWKWK', 'KWWWK', '.KKK.']); put(.0, -.64, ['KLKLK', '.K.K.']); put(.80, -.42, ['TT'])
    if n == 'dw1': put(-.40, .12, ['.KK', '...', 'KKK', 'WK.', 'KK.']); put(.38, .12, ['.KKK.', '.....', 'KKKKK', '.WKK.', '.KKK.']); put(.05, -.50, ['0..0', '.00.']); put(.74, -.36, ['TTT', 'TT.'])
    if n == 'dw2': put(-.04, .10, ['..0000..', '.0WWWW0.', '0WWgGWW0', '0WgKKgW0', '0WWgGWW0', '.0WWWW0.', '..0000..']); put(.0, -.60, ['0.....0', '.00000.', '.W..W..'], 1); a, b = at((Matrix(S['anc']['coin'][0]), (1, 1, 1)), 0, 0, H, 10, W); j = {0: 0, 1: 1, 2: 0, 3: -1}[f]; dab(C, round(a)-2+j, round(b)+2, ['.QQQ.', 'QGGhQ', 'QGQhQ', 'QghhQ', '.QQQ.'], K); dab(C, round(a)-3-j, round(b)+6, ['.QQQ.', 'QGGhQ', 'QGQhQ', 'QghhQ', '.QQQ.'], K)
    if n == 'dw3': put(-.42, .14, ['KKK', 'WK.']); put(.40, .14, ['KKKKK', '.WWKK']); put(.74, -.2, ['TT']); a, b = at(an, 0, -.2*r[2], H, 10, W); dab(C, round(a)-4, round(b)+0, ['KKK', 'KKK', '.K.'], K)
    if n == 'dw4': put(-.34, .16, ['KK..', '.KKK', 'JK..', 'GK..']); put(.46, .16, ['...KKK', '.KKKK.', '.JKG..', '.GKg..']); put(-.05, -.62, ['KKKKKKKK', 'KWLGLWLK', '.KKKKKK.'])
    if n == 'dw5': put(-.42, .16, ['KKK...', 'KKKKK.', '.KKKKK', '.JKKg0', '.GGgh0', '..000.']); put(.40, .20, ['.....KKK', '..KKKKKK', 'KKKKKKK.', 'KKKJJG0.', '0GKKGGg0', '.0GgggH0', '..00000.']); put(.05, -.55, ['.KKKKKKKKKK', 'KKWWMWWWMWK', 'KMWMMMWMMMK', 'KMMMrOOrMMK', 'KWWMWWWMWWK', '.KKKKKKKKK.'])
def draw(S, n, f):
    from folkeye import clean; import gobfeat; W, H = SIZE[n]; S = clean(S); C = paint(S, gap=1.0 if n != 'dw5' else 1.2, nol=('cot1', 'cot-1'))
    if n == 'dw4':
        id, nm = S['id'], S['name']
        for (x, y), (r, s) in list(C.items()):
            if nm.get(id[y, x]) == 'tiger' and (x+2*y//3) % 4 == 0: C[x, y] = ('hair', 1)
    if n == 'dw3':   # 활짝 편 부채
        a, b = at((Matrix(S['anc']['fan'][0]), (1, 1, 1)), 0, 0, H, 10, W); dab(C, round(a)-6+(f == 1), round(b)-6, ['..GGG..', '.GrOrG.', 'GrOrOrG', 'rOrOrOr', '.RrOrR.', '..RrR..', '...u...'], keys(n))
    if n == 'dw5':
        a, b = at((Matrix(S['anc']['navel'][0]), S['anc']['navel'][1]), 0, 1, H, 10, W); dab(C, round(a)-1, round(b)-1, ['1.1', '.1.', '1.1'], keys(n))
    if n == 'dw5':   # 콧김이 푹푹
        K = keys(n); a, b = at((Matrix(S['anc']['face'][0]), S['anc']['face'][1]), 0, 0, H, 10, W); a, b = round(a), round(b)
        for x, y, g in [[(-14, 1, 1)], [(-16, -1, 2)], [(-17, -4, 1)], []][f]: dab(C, a+x, b+y, [['.WW.', 'WWLw', '.wv.'], ['.WWW..', 'WWWWL.', 'WLWLLw', '.Lwwv.']][g-1], K)
    C = outline(C, W, H); face(C, S, n, f); return image(C, W, H)
if __name__ == '__main__':
    for n in sys.argv[1].split(','):
        for f in (map(int, sys.argv[2]) if len(sys.argv) > 2 else range(4)): go(n, f)
