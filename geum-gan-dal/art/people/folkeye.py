# 걷는 주민의 눈·볼·입. 머리 높이로 줄을 잡는다.
from px import dab
from feat import K, skin
HZ = dict(sunbi=19, aunt=19.4, boy=15, lady=20, sir=17.8)
def eyes(C, S, n, f):
    ph = int(f[1]); w = f[0] == 'w'; up = (ph % 2) if w else (-ph if n in ('sunbi', 'lady', 'sir') else 0); y = round(33.6-HZ[n]-up*.985); at = lambda a, b: S['name'].get(S['id'][b, a])
    for (a, b), c in list(C.items()): # 머리카락 사이에 한 칸 낀 살색
        if c[0] == 'skin' and b < y and C.get((a-1, b), ('',))[0] == 'hair' == C.get((a+1, b), ('',))[0]: C[a, b] = K['k']
    if n == 'sunbi' and not w:
        for q in (-1, 0, 1): C[8, y+q] = C[19, y+q] = K['k']
    if w:
        dab(C, 12, y, ['WK', 'KK', 'KK'], K); dab(C, 9, y, ['K', 'K', 'K'], K)
        skin(C, 13, y+3, ['pp'])
        if n != 'sir': dab(C, 10, y+4, ['mR'], K); 
    else:
        wave = n in ('aunt', 'boy') and ph == 1
        for x in (10, 16):
            if wave: dab(C, x-(x < 14), y, ['.K.', 'K.K'], K)
            else: dab(C, x, y, ['WK', 'KK', 'KK'], K)
        skin(C, 8, y+3, ['pp']); skin(C, 18, y+3, ['pp'])
        if n == 'sir': pass
        elif n in ('aunt', 'boy'): dab(C, 13, y+3, ['MM', 'RR'], K)
        else: dab(C, 13, y+4, ['RR' if n == 'lady' else 'mm'], K)
    if n == 'sir': dab(C, 7 if w else 9, y-2, ['L.LL' if w else 'LLL...LLL'], K)
    if n == 'lady' and not w: dab(C, 13, y-6, ['GG', 'gg'], K)

# 어르신 정자관은 작아서 칸으로 직접 찍는다(둘레 선을 긋기 전에)
def hat(C, S, n, f):
    if n != 'sir': return
    from icons import RK
    up = (int(f[1]) % 2) if f[0] == 'w' else -int(f[1]); y = round(33.6-17.8-up*.985)
    dab(C, 7, y-11, ['......qq......', '..q..qonq..q..', '..oqqoonnqqn..', '..oooooonnnn..', '.qooooqqonnnq.', '.oqqqqooqqqqn.', '.ooooooonnnnn.', '.ooooooonnnnn.', '..oooooonnnn..'], RK)
def clean(S, k=3, mid=False):
    """세 칸이 안 되는 부스러기 부위를 지운다"""
    id = S['id']; H, W = id.shape; seen = set()
    for y in range(H):
        for x in range(W):
            if not id[y, x] or (x, y) in seen: continue
            q, i = [(x, y)], 0; seen.add((x, y)); nb = []
            while i < len(q):
                a, b = q[i]; i += 1
                for p in ((a-1, b), (a+1, b), (a, b-1), (a, b+1)):
                    if 0 <= p[0] < W and 0 <= p[1] < H:
                        if id[p[1], p[0]] == id[y, x]:
                            if p not in seen: seen.add(p); q.append(p)
                        else: nb.append(id[p[1], p[0]])
            if len(q) < (7 if mid and S['name'][id[y, x]][:3] in ('arm', 'han', 'cuf') and 0 in nb and x < 9 else k):
                for a, b in q: id[b, a] = max(set(nb), key=nb.count)
    return S
