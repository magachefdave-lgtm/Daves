# 렌더한 장면을 게임이 쓰는 그림으로 모은다: 색 모으기, 집 조각 따기, 달과 하늘, 그림판 나누기. 실행: python pack.py <렌더 폴더> <나갈 폴더>
import sys, json, os, math, numpy as np; from PIL import Image; from scipy import ndimage as nd
A, OUT = sys.argv[1], sys.argv[2]; sys.path.insert(0, A); import pixel, sky, sky2; from sky import H, noise2, line, CR
os.makedirs(OUT, exist_ok=True); SP = {}
def load(n): im = np.array(Image.open(f'{A}/{n}.png').convert('RGBA')); return im, np.load(f'{A}/{n}.npy')
def save(im, name, P=None): # 색 번호 PNG. 비침은 색마다 정한다
    f = im.reshape(-1, 4); f = np.where(f[:, 3:] == 0, 0, f); q, ix = np.unique(f, axis=0, return_inverse=True); assert len(q) <= 256, (name, len(q))
    o = Image.fromarray(ix.reshape(im.shape[:2]).astype(np.uint8), 'P'); o.putpalette(q[:, :3].astype(np.uint8).tobytes()); kw = {} if q[:, 3].min() == 255 else {'transparency': bytes(q[:, 3].astype(np.uint8).tolist())}
    o.save(f'{OUT}/{name}.png', optimize=True, bits=8, **kw); print(name, im.shape[1::-1], len(q), '색', os.path.getsize(f'{OUT}/{name}.png') // 1024, 'KB')
def sheet(name, parts, W): # 낮은 줄부터 채워 한 장에 담는다
    y = x = h = 0; at = {}
    for k in sorted(parts, key=lambda k: -parts[k].shape[0]):
        a, b = parts[k].shape[:2]
        if x + b > W: x, y, h = 0, y + h, 0
        at[k] = (x, y); x += b; h = max(h, a)
    o = np.zeros((y + h, W, 4), np.uint8)
    for k, (x, y) in at.items(): p = parts[k]; o[y:y+p.shape[0], x:x+p.shape[1]] = p; SP[k] = [name, x, y, p.shape[1], p.shape[0]]
    save(o, name)
def clean(rgb, z): return pixel.edge(pixel.grade(rgb), z)[0]
def quant(rgb, Q): return Q[pixel.tidy(pixel.snap(rgb, Q))]
def rgba(rgb, a): return np.dstack([rgb, np.where(a, 255, 0)]).astype(np.uint8)
# ── 달 ──
def moon(n, R, kind=''):
    s = R / 33; S = 2 * R + 1; Y, X = np.mgrid[0:S, 0:S] - R; d = np.hypot(X, Y); im = np.zeros((S, S, 4), np.uint8); full = n >= 6
    ramp = [H(c) for c in (['3a0f1e', '6b1a2a', '9c2a30', 'cc4638', 'ea6f48', 'f8a066'] if kind == 'R' else ['0b0a16', '100e20', '16132b', '1c1836', '231e42', '2b254e'] if kind == 'E' else ['8f8fb0', 'b3aec0', 'd4cbc8', 'ebe2cf', 'f8f1dc', 'fffbee'] if not full else ['d9a24a', 'efc56a', 'f9de94', 'fdedb9', 'fff6d6', 'fffdf2'])]
    nrm = np.clip((-.45*X - .5*Y) / R + .74*np.sqrt(np.clip(1 - (d/R)**2, 0, 1)), 0, 1); x, y = X/s, Y/s; v = nrm*4.4 + 1.0 + noise2((x+99)/9, (y+99)/9, 11)*1.6; sea = noise2((x+60)/17, (y+77)/17, 8, 3); v = v - 1.3*(sea > .10) - .7*(sea > .24)
    for cx, cy, r in [(14,-16,5),(-14,15,6),(18,8,4),(-17,-13,4),(4,22,3),(-3,-24,3)]:
        e = np.hypot(x-cx, y-cy); v = np.where(e < r-1, v-1.1, np.where((e < r+.4) & (x-cx+y-cy > 0), v+.9, np.where(e < r+.4, v-1.6, v)))
    im[..., :3] = np.array(ramp)[np.clip((v*(.62+.07*n)).astype(int), 0, 5)]; im[..., 3] = np.where(d <= R+.3, 255, 0)
    if kind == 'E': # 달을 가린 그림자 둘레로 금빛이 샌다
        a = np.arctan2(Y, X); m = (d > R-1.6-1.2*np.cos(a+.8)) & (im[..., 3] > 0); im[m, :3] = H('f9c22b'); m = (d > R-.8-.9*np.cos(a+.8)) & (im[..., 3] > 0); im[m, :3] = H('fff3b0')
    if kind: return im
    for i, P in enumerate(CR):
        for (px, py) in line([(round(a*s), round(b*s)) for a, b in P]):
            if math.hypot(px, py) > R+.3: continue
            a, b = py+R, px+R; im[a, b, :3] = H('ffd75a') if i < n else H('20214a')
            for dx, dy in ((1, 0), (0, 1), (1, 1)):
                if a+dy >= S or b+dx >= S or not im[a+dy, b+dx, 3]: continue
                if i < n: im[a+dy, b+dx, :3] = H('ffb52e' if dx and dy else 'fff4b0') # 이은 금은 두 칸 굵기라 멀리서도 보인다
                elif dx and dy: continue
                elif i >= n and s > .9 and (dx or (px*3+py) % 4 == 0): im[a+dy, b+dx, :3] = H('4b4a78')
    return im
def halo(R, c): # 달무리: 바둑판으로 풀리는 고리 셋
    r = R + 22; Y, X = np.mgrid[-r:r+1, -r:r+1]; d = np.hypot(X, Y); b = ((X+Y) % 2)*1.5; im = np.zeros((2*r+1, 2*r+1, 4), np.uint8); im[..., :3] = H(c)
    for q, a in ((R+20, 26), (R+11, 66), (R+5, 122)): im[..., 3] = np.where(d < q+b, a, im[..., 3])
    im[d < R-1, 3] = 0; return im
bits = {f'{k}{n}': moon(n, R) for k, R in (('m', 25), ('M', 33)) for n in range(7)}; bits |= {'M7': moon(6, 33, 'O'), 'mR': moon(0, 25, 'R'), 'mE': moon(0, 25, 'E'), 'mhalo': halo(25, 'a9c0ee'), 'mhaloG': halo(25, 'ffe9b0'), 'mhaloR': halo(25, 'ff7a5a'), 'Mhalo': halo(33, 'a9c0ee'), 'MhaloG': halo(33, 'ffe9b0')}
# ── 마을 ──
MX, MY, W = 236, 124, 440; base, zb = load('vr/base'); al, za = load('vr/all'); solid = base[..., 3] > 127; Hh = int(np.nonzero(solid.all(1))[0].max()) - 2
zb = np.where(np.isfinite(zb), zb, 1e3); S = json.load(open(f'{A}/vr/spots.json')); boxes = [json.load(open(f'{A}/vr/{i}.json')) for i in range(6)]
g0 = pixel.grade(base[..., :3]).astype(int); b0 = clean(base[..., :3], zb); shots = {}
for i in range(6):
    for s in (1, 2, 3, 4): im, z = load(f'vr/{i}{s}'); z = np.where(np.isfinite(z), z, 1e3); m = np.zeros(z.shape, bool); x0, y0, x1, y1 = boxes[i]; m[y0+2:y1-2, x0+2:x1-2] = 1; shots[i, s] = (clean(im[..., :3], z), z, m, np.abs(pixel.grade(im[..., :3]).astype(int)-g0).max(2))
pool = [b0[solid]] + [c[m & (d > 8)] for (c, z, m, d) in shots.values()]; Q = pixel.kmeans(np.concatenate(pool), 128, it=18); print('마을 색 모음')
ix = sky2.index(W, Hh, 232, MX, MY, 5, True, [(108, 142, 70, 14), (344, 128, 62, 12), (186, 182, 84, 13), (378, 164, 60, 12), (38, 104, 60, 12), (258, 196, 110, 14), (78, 190, 90, 13)]); pal = np.array([H(h) for h in sky2.THEME['night']], np.uint8)
t = pal[ix]; q = quant(b0, Q); m = solid[:Hh]; t[m] = q[:Hh][m]; save(rgba(t, np.ones(t.shape[:2], bool)), 'town')
homes, patch, top = {}, [], []
for i in range(6):
    X, Y = S['spot'][i]; cut = {}
    for s in (1, 2, 3, 4):
        c, z, m, d = shots[i, s]; geo = m & (np.abs(z-zb) > .06); rows = np.arange(z.shape[0])[:, None]; spill = m & (d > 9) & (rows > Y-46); a = nd.binary_opening(nd.binary_closing(spill, iterations=1), iterations=1) | geo; a = nd.binary_fill_holes(a) & m & (z < 999); cut[s] = (c, a)
        if s == 4: body = nd.binary_opening(m & (z < zb-.35), iterations=1); r = np.nonzero(body.sum(1) > 6)[0]; top.append(int(r.min()))
    u = np.any([a for _, a in cut.values()], 0); r, c_ = np.nonzero(u.any(1))[0], np.nonzero(u.any(0))[0]; y0, y1, x0, x1 = r.min(), r.max()+1, c_.min(), c_.max()+1; patch.append([int(x0), int(y0)])
    for s, (c, a) in cut.items(): homes[f'h{i}{s}'] = rgba(quant(c, Q), a)[y0:y1, x0:x1]
    b = body[y0:y1, x0:x1]; lab = nd.label(b)[0]; b = b & (np.bincount(lab.ravel())[lab] > 120); e = b & ~nd.binary_erosion(b); g = np.zeros((*b.shape, 4), np.uint8); lum = cut[4][0][y0:y1, x0:x1].astype(float) @ [.3, .59, .11]; lv = np.digitize(lum, np.percentile(lum[b], [30, 60, 85])); g[..., :3] = np.array([H(h) for h in ('2f4a94', '5478c8', '86abf0', 'c4dcff')])[lv]; g[..., 3] = np.where(b, 150, 0); g[e] = (*H('dcecff').astype(int), 255); homes[f'g{i}'] = g
sheet('homes', homes, 760)
# ── 가마 ──
k0, z0 = load('k0'); k1, z1 = load('k1'); kd, zd = load('kd'); on = k0[..., 3] > 127; kt = int(np.nonzero(on.any(1))[0].min())
for n, (im, z) in enumerate([(k0, z0), (k1, z1)]): c = clean(im[..., :3], z); save(rgba(quant(c, pixel.kmeans(c[on], 104, it=18)), on)[kt:], f'kiln{n}')
c = clean(kd[..., :3], zd)[420-161:420, 220-63:220+63]; bits['door'] = rgba(quant(c, pixel.kmeans(c, 40)), np.ones(c.shape[:2], bool))
L = [np.array(Image.open(f'{A}/log{i}.png').convert('RGBA')) for i in range(9)]; Ql = pixel.kmeans(np.concatenate([pixel.grade(l[..., :3])[l[..., 3] > 127] for l in L]), 26)
for i, l in enumerate(L):
    a = l[..., 3] > 127; c = pixel.grade(l[..., :3]); e = a & ~nd.binary_erosion(a); c = np.where(e[..., None], c*.45+np.array([22, 14, 34])*.55, c).astype(np.uint8); bits[f'log{i}'] = rgba(quant(c, np.concatenate([Ql, pixel.kmeans(np.concatenate([(pixel.grade(q[..., :3])[q[..., 3] > 127]*.45+np.array([22, 14, 34])*.55) for q in L]).astype(np.uint8), 5)])), a)
sheet('bits', bits, 520)
# ── 하늘: 색 번호 한 장과 색표 여덟 ──
ix = sky2.index(W, 300, 236, 300, 70, 8, False, [(100, 96, 60, 12), (338, 122, 70, 13), (150, 152, 80, 14), (404, 172, 70, 13), (36, 190, 60, 12), (262, 200, 110, 15)]); Image.fromarray((ix*8+4).astype(np.uint8), 'L').save(f'{OUT}/sky.png', optimize=True); print('sky', os.path.getsize(f'{OUT}/sky.png')//1024, 'KB')
json.dump({'spots': SP, 'sky': {k: ''.join(v) for k, v in sky2.THEME.items()}, 'kilnTop': kt, 'town': {'spot': S['spot'], 'kiln': S['kiln'], 'way': S['way'], 'patch': patch, 'top': top, 'moon': [MX, MY], 'mid': 222, 'h': Hh, 'air': '#'+sky2.THEME['night'][0]}}, open(f'{OUT}/spots.json', 'w'), separators=(',', ':'))
# ── CSS가 쓰는 작은 그림: 하나씩 잘라 둔다 ──
import io, base64
P = Image.open(f'{A}/../people/people.png').convert('RGBA'); J = json.load(open(f'{A}/../people/people.json')); ic = {}
for k, (x, y, w, h) in J.items():
    if '_' in k: continue
    c = P.crop((x, y, x+w, y+h)).quantize(255) if len(P.crop((x, y, x+w, y+h)).getcolors(9999)) > 255 else P.crop((x, y, x+w, y+h)); a = np.array(c.convert('RGBA')).reshape(-1, 4); a[a[:, 3] == 0] = 0; q, ix = np.unique(a, axis=0, return_inverse=True); o = Image.fromarray(ix.reshape(h, w).astype(np.uint8), 'P'); o.putpalette(q[:, :3].astype(np.uint8).tobytes()); b = io.BytesIO(); o.save(b, 'PNG', optimize=True, transparency=bytes(q[:, 3].tolist())); ic[k] = base64.b64encode(b.getvalue()).decode()
json.dump(ic, open(f'{OUT}/icons.json', 'w')); json.dump(J, open(f'{OUT}/people.json', 'w')); P.save(f'{OUT}/people.png', optimize=True); json.dump(json.load(open(f'{A}/frames.json')), open(f'{OUT}/frames.json', 'w'), separators=(',', ':')); print('작은 그림', len(ic), sum(map(len, ic.values()))//1024, 'KB')
