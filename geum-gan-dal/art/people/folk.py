# 마을을 걷는 주민 다섯(28x34). 두 등신 반, 왼쪽 걷기 넷과 정면 서기 둘.
from px import *
import pickle
W, H = 28, 34
def hd(z, yaw, hairtop=.42, s=1, back=True, r=(6.4, 6, 6), white=False):
    k = Part((0, 0, z), yaw, s); k.set('skin', 'skin', .12).blob((0, 0, 0), r); k.set('skin', 'ear', .05)
    for q in (-1, 1): k.blob((q*r[0], .8, -.8), (1, 1, 1.4), sub=3)
    k.set('white' if white else 'hair', 'hair', -.02); k.blob((0, .5, .4), tuple(q*1.09 for q in r), None, lambda p: not (p.y < .25 and p.z < hairtop-.3*abs(p.x)**2 and abs(p.x) < .93))
    return k
def legs(yaw, ph, col='white', shoe='hair', hip=6.5, sp=1.9, st=2.7):
    k = Part((0, 0, 0), yaw); a = {0: 1, 1: .0, 2: -1, 3: .0}.get(ph, 0)
    for q in (-1, 1):
        f = -a*q*st; up = 1.3 if (ph == 1 and q == 1) or (ph == 3 and q == -1) else 0; n = f'leg{q}'
        k.set(col, n, 0 if q > 0 or ph is None else -.12); k.tube([(q*sp*.8, 0, hip), (q*sp, f*.5-up*.4, hip*.5+1), (q*sp, f+(up*.8), 2.2+up)], [2.1, 2, 1.7])
        k.set(shoe, 'sh'+n, .05); k.blob((q*sp, f-.7+up*.6, 1.5+up), (1.7, 2.6, 1.3), sub=3)
def arms(k, col, z, ph, sh=4.3, L=5.2, r=1.9, pose=None, cuff=None):
    a = {0: 1, 1: 0, 2: -1, 3: 0}.get(ph, 0)
    for q in (-1, 1):
        p = (pose or {}).get(q); A = Vector((q*sh, 0, z)); B = Vector(p) if p else Vector((q*(sh+1.1), a*q*3.2-.6, z-L+.5*abs(a)))
        k.set('skin', f'hand{q}', .1).blob(B+(B-A).normalized()*1.1, (1.3, 1.3, 1.3), sub=3); k.set(col, f'arm{q}', .03); k.tube([A, (A+B)/2+Vector((q*.4, .3, 0)), B], [r*.95, r*1.05, r*1.12])
        if cuff: k.set(cuff, f'cuff{q}', .05); k.tube([A.lerp(B, .82), A.lerp(B, 1.04)], r*1.22)
def coat(k, col, z0, z1, r0, r1, sw=0, bias=0, sq=(1, .82)):
    k.set(col, 'coat', bias); k.turn((0, 0, 0), [(z0-.1, 0), (z0, r0*.96), (z0+.6, r0), ((z0+z1)/2, (r0+r1)/2+.1), (z1-1.4, r1), (z1, r1*.6), (z1+.3, 0)], 40, sq)
def V(yaw, ph): return yaw if ph is not None else 0
def gat(k, z, R=10.4, r1=4.5, r2=3.8, h=5.2):
    k.set('hair', 'brim', .10); k.turn((0, 0, z), [(-.9, R), (-.4, R+.1), (.3, r1), (-.7, r1), (-.9, R)], 48); k.set('hair', 'crown', .08); k.turn((0, 0, z), [(-.2, r1), (h, r2), (h+.1, 0)], 40); k.set('blue', 'gb', .1); k.turn((0, 0, z), [(.4, r1), (.5, r1+.3), (1.5, r1+.25), (1.6, r1-.3)], 40)
    for o in k.obs[-3:]: o.visible_shadow = False
Y = math.radians(-58)
def sunbi(ph, st=0):
    y = V(Y, ph); up = (1 if ph in (1, 3) else 0) if ph is not None else -st; legs(y, ph); k = Part((0, 0, up), y); coat(k, 'white', 5.2-up*.5, 14.5, 5.5, 3.7)
    k.set('blue', 'sash', .05); k.turn((0, 0, 10), [(0, 4.3), (.1, 4.75), (1.3, 4.6), (1.4, 3.6)], 40, (1, .86)); k.set('blue', 'tail', .05); k.tube([(1.2, -4.2, 10), (1.6, -5.2, 5.6)], .75)
    arms(k, 'white', 13, ph, r=2.1, pose=None if ph is not None else {-1: (-2, -5, 9.6), 1: (2, -5, 9.6)})
    h = hd(19+up, y, .5, r=(6.2, 5.8, 5.8)); gat(h, 4.6)
def aunt(ph, st=0):
    y = V(Y, ph); up = (1 if ph in (1, 3) else 0) if ph is not None else 0; k = Part((0, 0, up), y); s = Part((0, 0, 0), y); a = {0: 1, 2: -1}.get(ph, 0)
    for q in (-1, 1): s.set('hair', f'sh{q}', .06); s.blob((q*2.2, -a*q*3.6-4.6*(ph is None)-1.4, 1.4), (1.8, 2.6, 1.3), sub=3)
    s.set('plum', 'skirt', -.02); s.turn((0, 0, 0), [(2.1, 0), (2.2, 6.9), (3, 7), (6.5, 6.4), (9.5+up, 4.6), (11+up, 3.6)], 64, (1, .9), wob=lambda q, z: 1+.05*math.sin(9*q)*(z < 8))
    k.set('gold', 'coat', .0); k.turn((0, 0, 0), [(9, 0), (9.1, 4.6), (9.6, 4.8), (12.6, 4.2), (14.4, 2.4), (14.6, 0)], 40, (1, .86))
    arms(k, 'gold', 13, ph, r=2.0, pose=None if ph is not None else {-1: (-8.2, -2, 16.5+st*2.2) if st else (-7.4, -3, 14.6), 1: (5.6, -2, 8)}, cuff='white')
    bx, bz = (0, 0) if ph is not None else (4.6, 4.5); k.set('straw', 'bask', .06); k.turn((bx, 6.6, 13+bz), [(-4.4, 0), (-4.3, 3.4), (0, 5.2), (3.6, 6.2)], 48); k.set('straw', 'rim', .16); k.ring((bx, 6.6, 16.8+bz), 6.2, 6.2, .75)
    for i, (x, yy, c) in enumerate([(-3.4, 5, 'green'), (3.4, 5.4, 'green'), (0, 9.4, 'green'), (.5, 5, 'red')]): k.set(c, f'v{i}', .05).blob((x+bx, yy+.8, 18+bz), (2.9, 2.7, 2.8), sub=3)
    h = hd(19.4+up, y, .36, r=(6.8, 6.2, 6)); h.set('red', 'scarf', .02); h.blob((0, .5, .7), (7.4, 6.9, 6.7), None, lambda p: p.z > .30-.5*max(0, p.y)-.1*abs(p.x)); h.set('red', 'knot', .1); h.blob((0, 7.6, 1.4), (1.6, 1.5, 1.5), sub=3); h.blob((-.4, 8.8, 3.6), (1.2, 1.3, 2.3), rot=Matrix.Rotation(-.5, 4, 'X'), sub=3); h.blob((.4, 9, -.8), (1.2, 1.3, 2.3), rot=Matrix.Rotation(.5, 4, 'X'), sub=3)
def boy(ph, st=0):
    y = V(Y, ph); up = (1 if ph in (1, 3) else 0) if ph is not None else 0; legs(y, ph, 'white', 'red', 5, 1.8, 3); k = Part((0, 0, up), y)
    k.set('cyan', 'coat', .0); k.turn((0, 0, 0), [(4.6, 0), (4.7, 4.6), (5.2, 4.8), (8.4, 4), (10.4, 2.6), (10.6, 0)], 40, (1, .86)); k.set('red', 'sash', .04); k.turn((0, 0, 6.4), [(0, 4.3), (.1, 4.9), (1.2, 4.7), (1.3, 3.8)], 40, (1, .88))
    arms(k, 'cyan', 9.2, ph, 3.9, 4, 1.7, None if ph is not None else {-1: (-7.4, -2, 12.6) if st else (-7.8, -2, 10.4), 1: (7.4, -2, 10.4) if st else (7.8, -2, 12.6)})
    h = hd(15+up, y, .30, r=(6.6, 6.2, 6)); h.set('hair', 'topk', .06).blob((0, 1, 6.6), (2.2, 2.2, 1.8), sub=3)
    w = {0: .8, 2: -.8}.get(ph, 0); h.set('hair', 'braid', .10); h.tube([(0, 6, -1), (0, 8.4, -3), (0, 9.2+w, -6)], [1.7, 1.5, 1.1]); h.set('red', 'rib', .08); h.blob((0, 9.6+w*1.3, -7.6), (1.7, 1.7, 1.7), sub=3); h.set('red', 'hb', .06); h.turn((0, .4, 2.6), [(0, 6.5), (.1, 7.0), (1.4, 6.5), (1.5, 5.6)], 48, (1, .95))
def lady(ph, st=0):
    y = V(Y, ph); up = (1 if ph in (1, 3) else 0) if ph is not None else -st; k = Part((0, 0, up), y); s = Part((0, 0, 0), y); a = {0: 1, 2: -1}.get(ph, 0)
    s.set('blue', 'shoe', .1); s.blob((-1.4, -6.2-abs(a)*.9, 1.3), (1.6, 1.8, 1.1), sub=3)
    s.set('red', 'skirt', -.03); s.turn((0, a*.5, 0), [(1.4, 0), (1.5, 7), (2.4, 7.2), (6, 6.8), (10+up, 4.6), (12+up, 3.6)], 72, (1, .92), wob=lambda q, z: 1+.05*math.sin(10*q+a)*(z < 9))
    k.set('blue', 'coat', .0); k.turn((0, 0, 0), [(10, 0), (10.1, 4.2), (10.6, 4.4), (13, 3.9), (14.8, 2.4), (15, 0)], 40, (1, .86)); k.set('red', 'goreum', .12); k.tube([(.8, -4.2, 12), (1.4, -5.4, 9), (1.2, -6.6, 6)], .7)
    arms(k, 'blue', 13.2, None, 4, 4, 1.9, {-1: (-2.4, -5.2, 10), 1: (2.4, -5.2, 10)}, cuff='white')
    h = hd(20+up, y, .46, r=(6.4, 6, 6.2)); h.set('hair', 'bun', .06).blob((0, 6.6, -3.4), (3.2, 2.8, 2.8)); h.set('red', 'daeng', .06); h.ring((0, 5.2, -3), 2.4, 2.4, .8, M=Matrix.Rotation(math.pi/2, 4, 'X')); h.set('gold', 'pin', .12); h.tube([(-6.8, 6.4, -2.6), (6.8, 6.4, -2.6)], .8); h.blob((-7.2, 6.4, -2.6), (1.2, 1.2, 1.2), sub=3); h.blob((7.2, 6.4, -2.6), (1.2, 1.2, 1.2), sub=3)
def sir(ph, st=0):
    y = V(Y, ph); up = (1 if ph in (1, 3) else 0) if ph is not None else -st; legs(y, ph, st=2.2); k = Part((0, 0, up), y); coat(k, 'green', 4.4-up*.5, 13.4, 5.6, 3.8)
    k.set('red', 'sash', .02); k.turn((0, 0, 9.4), [(0, 4.5), (.1, 5), (1, 4.8), (1.1, 3.8)], 40, (1, .86)); a = {0: 1, 2: -1}.get(ph, 0)
    side = -1; hx = (-6.2, -3.8+a*.8, 10); arms(k, 'green', 12.6, ph, r=2.1, pose={side: hx, **({1: (5.2, -1, 7.6)} if ph is None else {})}); c = Part((0, 0, 0), y); c.set('wood', 'cane', .16); c.tube([(-6.4, -5.6+a*1.6, 1), (-6.4, -5.2+a*.8, 13)], .72); c.blob((-6.4, -5.2+a*.8, 13.2), (1.2, 1.4, 1.1), sub=3)
    h = hd(17.8+up, y, .46, r=(6.2, 5.8, 5.6), white=True); h.set('white', 'beard', .08); h.blob((0, -4.6, -5), (3.6, 2.6, 5), lambda p: (p.x*(1-.5*max(0, -p.z)), p.y, p.z), lambda p: p.z < .75); h.set('white', 'mus', .16); h.blob((-1.7, -6, -2.5), (2, 1, .95), sub=3); h.blob((1.7, -6, -2.5), (2, 1, .95), sub=3)
if __name__ == '__main__':
    d = os.path.dirname(os.path.abspath(__file__))
    for n in (sys.argv[1].split(',') if len(sys.argv) > 1 else ['sunbi', 'aunt', 'boy', 'lady', 'sir']):
        for f in ['w0', 'w1', 'w2', 'w3', 's0', 's1']:
            start(); globals()[n](int(f[1]) if f[0] == 'w' else None, int(f[1]) if f[0] == 's' else 0); pickle.dump(shoot(W, H, tilt=10), open(f'{d}/tmp/{n}_{f}.pkl', 'wb'))
