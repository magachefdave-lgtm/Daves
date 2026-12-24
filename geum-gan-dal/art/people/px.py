# 사람 빚기 공통 도구. 한 칸 = 블렌더 1단위. 회색 찰흙으로 빛만 계산하고, 부위마다 손으로 고른 여섯 단 색을 입힌다.
import sys, os, math, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scene'))
import bpy, bmesh, kit
from mathutils import Vector, Matrix
from pal import RAMP
SS = 6
DARK = {'hair': -.14}   # 검은 것은 한 단 반 눌러 검게 읽히게
G = {}   # 물체 번호 -> (색띠, 묶음, 밝기 보탬)
class Part(kit.Kit):
    """부위를 모은다. set(색띠, 묶음, 보탬) 뒤에 더하는 덩어리가 그 부위가 된다."""
    cur = ('skin', 'skin', 0)
    def set(s, ramp, group=None, bias=0): Part.cur = (ramp, group or ramp, bias); return s
    def add(s, V, F, m=None, M=Matrix(), smooth=False):
        o = super().add(V, F, kit.mat('cccccc'), M, smooth); G[o.pass_index] = Part.cur; return o
    def blob(s, c, r, fn=None, keep=None, sub=5, rot=None):
        q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=sub, radius=1); V = []; K = []
        for v in q.verts:
            p = v.co.copy(); K.append(keep(p) if keep else True)
            if fn: p = Vector(fn(p))
            V.append((p.x*r[0], p.y*r[1], p.z*r[2]))
        F = [[v.index for v in f.verts] for f in q.faces]; q.free()
        F = [f for f in F if sum(K[i] for i in f) >= 2]
        return s.add(V, F, None, Matrix.Translation(c) @ (rot or Matrix()), smooth=True)
    def tube(s, P, r, n=8):
        P = [Vector(p) for p in P]; R = r if isinstance(r, (list, tuple)) else [r]*len(P); V = []; F = []
        for i, p in enumerate(P):
            t = (P[min(i+1, len(P)-1)]-P[max(i-1, 0)]).normalized(); a = t.orthogonal().normalized() if i == 0 else (a-t*a.dot(t)).normalized(); b = t.cross(a)
            for j in range(n): w = 2*math.pi*j/n; V.append(p+(a*math.cos(w)+b*math.sin(w))*R[i])
        for i in range(len(P)-1):
            for j in range(n): F.append((i*n+j, i*n+(j+1)%n, (i+1)*n+(j+1)%n, (i+1)*n+j))
        F += [tuple(range(n))[::-1], tuple(range(len(V)-n, len(V)))]
        return s.add(V, F, None, smooth=True)
    def ring(s, c, rx, ry, r, n=40, M=Matrix()): return s.tube([Vector(c)+M@Vector((rx*math.cos(2*math.pi*i/n), ry*math.sin(2*math.pi*i/n), 0)) for i in range(n+1)], r)
    def turn(s, c, prof, n=48, sq=(1, 1), M=Matrix(), wob=None):
        V = []
        for z, r in prof:
            for i in range(n):
                a = 2*math.pi*i/n; k = r*(wob(a, z) if wob else 1); V.append((k*math.cos(a)*sq[0], k*math.sin(a)*sq[1], z))
        F = [(j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i) for j in range(len(prof)-1) for i in range(n)]
        return s.add(V, F, None, Matrix.Translation(c) @ M, smooth=True)
def start(): kit.reset(); G.clear()
def shoot(W, H, tilt=8, key=2.75, fill=.22, amb=.24, spp=24):
    """칸마다 (부위 번호표, 밝기, 깊이, 채움)을 돌려준다."""
    t = math.radians(tilt); d = Vector((0, math.cos(t), -math.sin(t))); c = Vector((0, 0, H/2)); kit.cam(c-d*150, c, W*SS, H*SS, ortho=max(W, H)); s = bpy.context.scene; s.camera.data.clip_end = 400
    kit.world('ffffff', amb); kit.sun((1.0, 1.0, -1.0), 'ffffff', key, .35); kit.sun((-1, .6, .1), 'ffffff', fill, .5)
    tmp = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tmp'); os.makedirs(tmp, exist_ok=True); f = os.path.join(tmp, f'r{os.getpid()}')
    v = bpy.context.view_layer; v.material_override = kit.mat('cccccc', rough=1.0); kit.render(f+'.png', spp, True, 3)
    im = bpy.data.images.load(f+'.png'); a = np.array(im.pixels[:], np.float32).reshape(H*SS, W*SS, 4)[::-1]; L = a[..., :3].mean(2)/np.maximum(a[..., 3], .01)
    z, oid = kit.depth(f+'.exr'); os.remove(f+'.png'); os.remove(f+'.exr')
    groups = sorted({g[1] for g in G.values()}); gi = {g: i+1 for i, g in enumerate(groups)}; tab = np.zeros(max(G)+2, int); bias = np.zeros(max(G)+2); ramp = {}
    for o, (r, g, b) in G.items(): tab[o] = gi[g]; bias[o] = b; ramp[gi[g]] = r
    oid = np.where(np.isfinite(z), oid, 0); gr = tab[oid]; L = L+bias[oid]+np.array([0]+[DARK.get(ramp.get(i), 0) for i in range(1, len(groups)+1)])[gr]
    cell = lambda q: q.reshape(H, SS, W, SS).transpose(0, 2, 1, 3).reshape(H, W, SS*SS)
    gr, L, z = cell(gr), cell(L), cell(np.where(np.isfinite(z), z, 0)); n = len(groups)+1; cnt = np.stack([(gr == i).sum(2) for i in range(n)], 2)
    full = cnt[..., 1:].sum(2) >= SS*SS*.5; id = np.where(full, cnt[..., 1:].argmax(2)+1, 0); m = gr == id[..., None]; k = np.maximum(m.sum(2), 1)
    return dict(id=id, lum=(L*m).sum(2)/k, z=(z*m).sum(2)/k, ramp=ramp, name={i: g for g, i in gi.items()})
def paint(S, cuts=(.36, .50, .64, .765, .86), gap=1.2, line=1, soft=(), nol=()):
    """밝기를 여섯 단으로 나누고, 앞 부위에 가려진 뒤 부위 가장자리와 바깥 둘레에 선을 긋는다. 값은 (색띠, 단)."""
    id, L, z = S['id'], S['lum'], S['z']; H, W = id.shape; st = np.digitize(L, cuts)
    for _ in range(2): # 같은 부위 안의 외톨이 단을 둘레에 맞춘다
        q = st.copy()
        for y in range(H):
            for x in range(W):
                if not id[y, x]: continue
                nb = [st[b, a] for a, b in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)) if 0 <= a < W and 0 <= b < H and id[b, a] == id[y, x]]
                if len(nb) >= 2 and st[y, x] not in nb: q[y, x] = sorted(nb)[len(nb)//2]
        st = q
    out = {}
    for y in range(H):
        for x in range(W):
            i = id[y, x]
            if not i: continue
            s = max(1, st[y, x])
            for a, b in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
                if 0 <= a < W and 0 <= b < H and id[b, a] and id[b, a] != i and z[y, x]-z[b, a] > gap and S['name'][id[b, a]] not in nol: s = line if S['name'][i] not in soft else max(1, s-1)
            out[x, y] = (S['ramp'][i], s)
    return out
def outline(C, W, H):
    """바깥 한 칸 둘레: 맞닿은 부위의 가장 어두운 색"""
    o = dict(C)
    for y in range(H):
        for x in range(W):
            if (x, y) in C: continue
            nb = [C[p] for p in ((x, y+1), (x-1, y), (x+1, y), (x, y-1)) if p in C]
            if nb: o[x, y] = (nb[0][0], 0)
    return o
def dab(C, x, y, rows, key):
    """글자 그림을 칸에 찍는다. key: 글자 -> (색띠, 단), 점은 그대로 둔다."""
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c not in '. ': C[x+i, y+j] = key[c]
def image(C, W, H):
    a = np.zeros((H, W, 4), np.uint8)
    for (x, y), (r, s) in C.items():
        if 0 <= x < W and 0 <= y < H: h = RAMP[r][s]; a[y, x] = [int(h[i:i+2], 16) for i in (0, 2, 4)]+[255]
    return a
