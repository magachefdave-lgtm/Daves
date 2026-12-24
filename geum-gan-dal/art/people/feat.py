# 눈·눈썹·코·입·볼을 칸으로 찍는다. 표정 0 보통, 1 기쁨, 2 안타까움
import math
from px import dab
K = {'K': ('hair', 0), 'k': ('hair', 1), 'n': ('hair', 2), 'W': ('white', 5), 'w': ('white', 3), 'u': ('wood', 3), 'U': ('wood', 2), 'c': ('blue', 4), 'C': ('blue', 5), 'd': ('blue', 4), 'D': ('blue', 3),
     's': ('skin', 1), 'S': ('skin', 2), 'o': ('skin', 0), 'P': ('cheek', 3), 'p': ('cheek', 2), 'q': ('cheek', 4), 'g': ('gold', 3), 'G': ('gold', 4), 'h': ('gold', 2), 'H': ('gold', 1), 'M': ('red', 0), 'm': ('red', 1), 'R': ('red', 2), 'r': ('red', 3), 'v': ('white', 2), 'V': ('white', 1), 'L': ('white', 4), 'O': ('red', 4)}
EYE = {'A': (['.KK.', 'KWKK', 'KWKK', 'KKKK', 'KUuK', '.KK.'], ['.KKK.', 'KWWKK', 'KWKKK', 'KKKKK', 'KKUuK', '.KKK.']),
       'B': (['KKKK', 'KWKK', 'KWKK', 'KKUK', '.KK.'], ['KKKKK', 'KWWKK', 'KWKKK', 'KKUuK', '.KKK.']),
       'C': (['K....', '.KKK.', '.KWKK', '.KWKK', '.KKKK', '.KUuK', '..KK.'], ['.....K', '.KKKK.', 'KWWKK.', 'KWKKK.', 'KKKKK.', 'KKUuK.', '.KKK..']),
       'D': (['.KK.', 'KWKK', 'KKKK', '.KK.'], ['.KK.', 'KWKK', 'KKKK', '.KK.'])}
JOY = (['.KKK.', 'KK.KK', 'K...K'], ['.KKKK.', 'KK..KK', 'K....K'])
SAD = {'A': (['.KK.', 'KWKK', 'KWWK', 'KKKK', 'KccK', '.cC.'], ['.KKK.', 'KWWKK', 'KWWKK', 'KKKKK', 'KcCcK', '.ccc.']),
       'D': (['.KK.', 'KWKK', 'KKKK', '.cc.'], ['.KK.', 'KWKK', 'KKKK', '.cc.'])}
# 자리: 코 가운데 칸, 왼눈·오른눈 왼쪽 위 칸, 입 가운데
POS = dict(A=dict(n=(26, 38), l=(16, 32), r=(31, 32), m=(26, 41)), B=dict(n=(28, 40), l=(19, 34), r=(33, 34), m=(28, 43)),
           C=dict(n=(28, 38), l=(18, 31), r=(33, 31), m=(28, 41)), D=dict(n=(25, 38), l=(18, 34), r=(31, 34), m=(26, 44)))
def skin(C, x, y, rows): # 볼 빛은 살 위에만
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c != '.' and C.get((x+i, y+j), ('', 0))[0] == 'skin' and C[x+i, y+j][1] > 1: C[x+i, y+j] = K[c]
def extra(C, S, n):
    """빛 계산으로 안 나오는 무늬: 소쿠리 짜임, 두건 꽃점, 가르마와 첩지, 갓끈 구슬"""
    id, nm = S['id'], S['name']; at = lambda x, y: nm.get(id[y, x]) if 0 <= x < id.shape[1] and 0 <= y < id.shape[0] else None
    if n == 'A':
        for (x, y), (r, s) in list(C.items()):
            if at(x, y) == 'bask' and s > 1 or at(x, y) == 'bask' and at(x, y+1) == 'bask':
                b = (y+x//4)//3; q = (y+x//4)%3; C[x, y] = (r, max(1, min(5, s+(q == 0)-(q == 2)-((x+b%2*3)%6 == 0))))
        for x, y in ((14, 20), (20, 15), (25, 20), (31, 16), (36, 21)):
            for a, b in ((0, -1), (-1, 0), (1, 0), (0, 1)):
                if at(x+a, y+b) == 'scarf': C[x+a, y+b] = ('white', 4)
            if at(x, y) == 'scarf': C[x, y] = ('gold', 3)
    if n == 'B':
        x, y = 28, 50; dab(C, x-1, y-1, ['.H.', 'HGH', 'HgH', '.H.', '.k.', 'HGH', 'HgH', '.H.', '.k.', 'HGH', 'HgH', '.H.'], K)
    if n == 'C':
        for (x, y), (r, s) in list(C.items()): # 빗어 넘긴 머릿결
            if at(x, y) == 'hair' and s:
                a = math.atan2(y-36, x-27); d = math.hypot((x-31)/19, (y-33)/20)
                if .80 < d < .93 and x < 44 and int(a*13)%3: C[x, y] = (r, min(4, s+1))
        ys = [y for y in range(64) if at(27, y) == 'hair']; y0, y1 = min(ys), max(y for y in ys if y < 30)
        for y in range(y0+2, y1+1): C[27-(y < y0+5)*0, y] = ('skin', 3 if y > y0+3 else 2)
        dab(C, 24, y0+3, ['..HHH..', '.HGgGH.', 'HgGrGgH', '.HGgGH.', '..HHH..'], K)
def face(C, n, e):
    p = POS[n]; (lx, ly), (rx, ry), (nx, ny), (mx, my) = p['l'], p['r'], p['n'], p['m']; dab_ = lambda x, y, r: dab(C, x, y, r, K)
    brow = {'A': 'n', 'B': 'k', 'C': 'k', 'D': 'L'}[n]; bl = lambda x, y, r: dab_(x, y, [q.replace('B', brow) for q in r])
    # 볼
    ck = ly+(6 if n != 'D' else 3)
    if n != 'D' or e == 1:
        big = ['.PPPP', 'PpPpP', '.PPP.'] if e == 1 else (['.qq.', 'qqqq'] if n in 'AC' else [])
        skin(C, lx-2, ck, big); skin(C, rx+3-(e == 1), ck, big)
    # 눈
    if e == 1: h = 2 if n != 'D' else 1; dab_(lx-1+(n == 'C'), ly+h, JOY[0]); dab_(rx-(n != 'D')*0-(n == 'D'), ry+h, JOY[1])
    else:
        E = SAD.get(n, SAD['A']) if e == 2 else EYE[n]; dx = -1 if (n == 'C' and e == 0) else 0; dy = 1 if (n == 'C' and e == 2) else 0
        dab_(lx+dx+(n == 'C')*1, ly+dy, E[0]); dab_(rx, ry+dy, E[1])
    # 눈썹
    if n == 'D':
        if e == 2: bl(lx-2, ly-4, ['....BB', '..BBBB', 'BBBB..', 'BB....']); bl(rx-1, ry-4, ['BB....', 'BBBB..', '..BBBB', '....BB'])
        else: d = 4 if e == 0 else 5; bl(lx-2, ly-d+1, ['..BBBB', 'BBBBBB', 'BB....']); bl(rx-1, ry-d+1, ['BBBB..', 'BBBBBB', '....BB'])
    else:
        if e == 2: bl(lx-1, ly-4, ['...BB', '.BBB.', 'BB...']); bl(rx, ry-4, ['BB...', '.BBB.', '...BB'])
        else: d = 3 + (e == 1); bl(lx-1, ly-d, ['.BBBB', 'BB...'] if n != 'B' else ['.BBBB', 'BBBB.']); bl(rx, ry-d, ['BBBB.', '...BB'] if n != 'B' else ['BBBB.', '.BBBB'])
    # 코
    if n != 'D': dab_(nx-1, ny, ['Ss'] if n != 'A' else ['SSs'])
    else: dab_(nx-1, ny-1, ['SSs', 'sss'])
    # 입
    lip = 'R' if n == 'C' else 'm'; t = lambda r: [q.replace('x', lip) for q in r]
    if n == 'D':
        if e == 1: dab_(mx-3, my-1, ['MMMMMM', 'MRRRRM', '.MOOM.'])
        elif e == 2: dab_(mx-2, my, ['.MMM.', 'M...M'])
        else: dab_(mx-2, my, ['MRRM'])
    elif e == 1: dab_(mx-4, my-0, ['MMMMMMMM', 'MRRRRRRM', '.MROORM.', '..MMMM..'] if n == 'A' else ['MMMMMM', 'MRRRRM', '.MOOM.', '..MM..'])
    elif e == 2: dab_(mx-3, my+1, t(['.xxxx.', 'x....x']))
    else: dab_(mx-3, my, t(['x....x', '.xxxx.']) if n == 'A' else (t(['.x...x.', '..xxx..']) if n == 'B' else ['.RRRR.', '..rr..']))
    if e == 2: dab_(rx+8-(n in 'BD'), ry-4, ['.D.', '.d.', 'dCd', 'dcd', '.D.'])   # 땀방울
