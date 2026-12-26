# 도깨비 눈·눈썹·코·입·눈물과 호피 무늬를 칸으로 찍는다. 표정 0 평소, 1 신남(약 올림), 2 울상
from gob import *
from px import dab
SK = dict(dk0='lime', dk1='azure', dk2='crim', dk3='fox', dk4='violet', dk5='jade')
BL = dict(dk0=0, dk1=1, dk2=2, dk3=3, dk4=4, dk5=5)
BASE = {'K': ('hair', 0), 'k': ('hair', 1), 'n': ('hair', 2), 'W': ('white', 5), 'L': ('white', 4), 'w': ('white', 3), 'v': ('white', 2), 'V': ('white', 1), 'g': ('gold', 3), 'G': ('gold', 4), 'J': ('gold', 5), 'h': ('gold', 2), 'H': ('gold', 1), 'Q': ('gold', 0),
        'M': ('red', 0), 'm': ('red', 1), 'R': ('red', 2), 'r': ('red', 3), 'O': ('red', 4), 'd': ('blue', 4), 'D': ('blue', 3), 'c': ('blue', 5), 'C': ('cyan', 5), 'u': ('wood', 3), 'U': ('wood', 2), 'e': ('horn', 4), 'E': ('horn', 3)}
def keys(n): k = dict(BASE); k.update({str(i): (SK[n], i) for i in range(6)}); k['T'] = ('blush', BL[n]); return k
flip = lambda R: [r[::-1] for r in R]
class Pen:
    def __init__(s, C, S, n): s.C, s.S, s.n, s.K = C, S, n, keys(n); M, r = S['anc']['face']; s.f = (Matrix(M), r); s.H, s.W = S['id'].shape
    def p(s, x, z): a, b = at(s.f, x, z, s.H, W=s.W); return a, b
    def put(s, x, z, rows, dx=0, dy=0, only=None):
        """얼굴의 (x, z)를 가운데로 그림을 찍는다. only: 그 살빛 위에만"""
        a, b = s.p(x, z); w = max(map(len, rows)); s.raw(round(a-w/2)+dx, round(b-len(rows)/2)+dy, rows, only)
    def raw(s, x, y, rows, only=None):
        for j, r in enumerate(rows):
            for i, c in enumerate(r):
                if c in '. ' or not (0 <= x+i < s.W and 0 <= y+j < s.H): continue
                q = s.C.get((x+i, y+j))
                if only and (not q or q[0] != only or q[1] < 2): continue
                s.C[x+i, y+j] = s.K[c]
    def blush(s, x, z, rows): s.put(x, z, rows, only=SK[s.n])
BIG = ['.TTTT.', 'TTTTTT', '.TTTT.']; SMALL = ['.TTT.', 'TTTTT']
# ---- 꼬마: 겁 많은 왕눈
K_L = ['..KKKKK..', '.KLLLLLK.', 'KLWWWWWLK', 'KWWWWWWWK', 'KWWKKKWWK', 'KWWKWKWWK', 'KWWKKKWWK', '.KWWWWWK.', '..KwwwK..', '...KKK...']
K_R = ['..KKKKKK..', '.KLLLLLLK.', 'KLWWWWWWLK', 'KWWWWWWWWK', 'KWWKKKWWWK', 'KWWKWKWWWK', 'KWWKKKWWWK', '.KWWWWWWK.', '..KwwwwK..', '...KKKK...']
def dk0(P, e):
    if e == 0:
        P.put(-8.5, -.5, K_L); P.put(8.2, -.5, K_R); P.blush(-14, -7, SMALL); P.blush(15, -7, SMALL)
        P.put(-9.5, 7, ['....KK', '..KKK.', 'KKK...']); P.put(9.5, 7, ['KK....', '.KKK..', '...KKK'])
        P.put(-.5, -9.6, ['..KK...KK..', '.KMMK.KMMK.', 'KK..KKK..KK'])
        P.put(17, 4.5, ['.D.', '.d.', 'dCd', 'dcd', '.D.'])
    if e == 1:
        P.put(-8.5, .3, ['KK......', '.KKKK...', '...KKKK.', '.....KKK', '...KKKK.', '.KKKK...', 'KK......']); 
        P.put(8.2, .2, ['..KKKKKK..', '.KWWWWWWK.', 'KWWWWWWWWK', 'KWKKKKWWWK', 'KWKWWKKWWK', 'KWKWKKKWWK', 'KWKKKKKWWK', '.KKKUUKWK.', '..KKKKKK..'])
        P.put(9.5, 9, ['..KKKK..', 'KKK..KKK']); P.blush(-14, -6, BIG); P.blush(15.5, -6, BIG)
        P.put(-.5, -9.6, ['KK..........KK', '.KKKKKKKKKKKK.', '.KWWMMMMMMWWK.', '..KMrOOOOrMK..', '...KROOOORK...', '....ROrrOR....', '....RrOOrR....', '....RrOOrR....', '.....RRRR.....'])
    if e == 2:
        P.put(-8.5, .5, ['KK....KK', 'KKKKKKKK', '.KdCCdK.', '..dCcd..', '..dCcd..', '..dCcd..', '..dCcd..', '..dCcd..', '..dCcd..', '.ddCcdd.', '.dcCCcd.', '..dddd..'], 0, 1); P.put(8.4, .5, ['KK.....KK', 'KKKKKKKKK', '.KdCCCdK.', '..dCCcd..', '..dCCcd..', '..dCCcd..', '..dCCcd..', '..dCCcd..', '..dCCcd..', '.ddCCcdd.', '.dcCCCcd.', '..ddddd..'], 0, 1)
        P.put(-9.5, 7.2, ['....KK', '..KKK.', 'KKK...']); P.put(9.5, 7.2, ['KK....', '.KKK..', '...KKK'])
        P.put(-.3, -8.2, ['..KKKKK..', '.KWWWWWK.', 'KMMMMMMMK', 'KMMMMMMMK', 'KMrOOOrMK', 'KrOOOOOrK', '.KrrrrrK.', '..KKKKK..'])
# ---- 뚱보: 졸린 눈, 콧방울
def dk1(P, e):
    if e == 2: M, r = P.S['anc']['drop']; a, b = at((Matrix(M), r), 0, 0, P.H); P.raw(round(a)-1, round(b)+1, ['.D.', 'dCd', 'dcd', '.D.'])
    if e == 0:
        P.put(-9, 1.6, ['..000000.', '.05554440', '055444440', '000000000', '0WKUKWWW0', '.0KKKwL0.', '..00000..']); P.put(9.4, 1.6, ['.0000000..', '0554444440', '0544444430', '0000000000', '0WWKUKWWW0', '.0wKKKLL0.', '..000000..'])
        P.put(-9.6, 8.6, ['.KKKKK.', 'KKKKKKK']); P.put(9.6, 8.6, ['.KKKKK.', 'KKKKKKK'])
        P.blush(-15, -6, SMALL); P.blush(14.5, -6.5, BIG)
        P.put(.6, -7.8, ['0.......0', '.000.000.', '...000...'])
        P.put(5.2, -4.6, ['..DDDD..', '.DCCccD.', 'DCWWCccD', 'DCWCCccD', 'DcCCCccD', 'DccccccD', '.DccccD.', '..DDDD..'], 1, 1)
    if e == 1:
        P.put(-9, 1.2, ['..KKKKK..', '.KKKKKKK.', 'KK.....KK', 'K.......K']); P.put(9.4, 1.2, ['..KKKKKK..', '.KKKKKKKK.', 'KK......KK', 'K........K'])
        P.put(-9.6, 8.4, ['..KKKK..', 'KKKKKKKK']); P.put(9.6, 8.4, ['..KKKK..', 'KKKKKKKK'])
        P.blush(-15, -5.4, BIG); P.blush(14.5, -5.8, BIG)
        P.put(.6, -9.4, ['KK............KK', '.KKKKKKKKKKKKKK.', '.KWWWWWWWWWWWWK.', '..KLWWMMMMWWLK..', '..KMMMMMMMMMMK..', '...KMrOOOOrMK...', '....KKrOOrKK....', '......KKKK......'])
    if e == 2:
        P.put(-9, 1.2, ['..KKKKK..', '.KWWKKKK.', 'KWWWWKKKK', 'KWWWKKKKK', 'KKKKKKWWK', 'KKKKKKWWK', '.KdcCcdK.', '..KdddK..']); P.put(9.4, 1.2, ['..KKKKKK..', '.KWWKKKKK.', 'KWWWWKKKKK', 'KWWWKKKKKK', 'KKKKKKKWWK', 'KKKKKKKWWK', '.KdcCCcdK.', '..KddddK..'])
        P.put(-10, 8.2, ['.....KK', '..KKKKK', 'KKKKK..', 'KK.....']); P.put(10, 8.2, ['KK.....', 'KKKKK..', '..KKKKK', '.....KK'])
        P.put(.6, -8.2, ['..000000..', '.0MMMMMM0.', '0MMrOOrMM0', '00.0000.00']); P.put(14, -7.2, ['.D.', 'dCd', 'dcd', '.D.']); P.put(-13.5, -7.2, ['.D.', 'dCd', 'dcd', '.D.'])
# ---- 외눈: 엽전 눈
def dk2(P, e):
    if e == 0:
        P.put(-.3, 3.8, ['....0000000....', '..00WWWWWWW00..', '.0LWWWWWWWWWL0.', '0LWWWHHHHHWWWL0', '0WWWHgGGggHWWW0', '0WWWHGKKKgHWWW0', '0WWWHgKWKhHWWW0', '0wWWHgKKKhHWWw0', '.0wWWHhhhHWWw0.', '..00wWWWWWw00..', '....0000000....'])
        P.put(-.3, 10.6, ['KK.........KK', 'KKKKK...KKKKK', '..KKKKKKKKK..'], 0, 1)
        P.blush(-12.5, -5.5, SMALL); P.blush(13, -5.8, SMALL)
        P.put(0, -9.6, ['K..............K', 'KKKKKKKKKKKKKKKK', '.KWWMWWWMWWWMWK.', '.KWMMMWMMMWMMMK.', '..KKKKKKKKKKKK..'])
    if e == 1:
        P.put(-.3, 3.8, ['....0000000....', '..00WWWWWWW00..', '.0WWHHHHHHHWW0.', '0WWHJJGGGGgHWW0', '0WHJJQQQQQGgHW0', '0WHJGQKKKQGgHW0', '0WHGGQKKKQggHW0', '0WHGGQQQQQghHW0', '.0WHGGGgggHWW0.', '..00HHHHHHH00..', '....0000000....'])
        P.put(-.3, 11.4, ['..KKKKKKKKK..', 'KKKKKKKKKKKKK', 'KKK.......KKK'], 0, 0)
        P.blush(-13, -5, BIG); P.blush(13.5, -5.4, BIG)
        P.put(0, -9.4, ['KK................KK', '.KKKKKKKKKKKKKKKKKK.', '.KWWMWWWWMWWWWMWWWK.', '..KMMMWWMMMWWMMMMK..', '..KMMMMMMMMMMMMMMK..', '..KWMMWWrOOrWWMMWK..', '...KWWWWWWWWWWWWK...', '....KKKKKKKKKKKK....'], 0, 0)
    if e == 2:
        P.put(-.3, 3.6, ['....0000000....', '..00LLLLLLL00..', '.0LWWWWWWWWWL0.', '0LWWWWWWWWWWWL0', '0WWWWHHHHHWWWW0', '0WWWHGKKKgHWWW0', '0WWWHKWWKKHWWW0', '0dWWHKWKKKHWWd0', '.0dCWHKKKHWCd0.', '..00dcCCCcd00..', '...d0000000d...', '..dCd.....dCd..', '..dCd.....dCd..', '..dcd.....dCd..', '...d......dcd..', '...........d...'])
        P.put(-.3, 10.8, ['....KKKKK....', '..KKKKKKKKK..', 'KKKK.....KKKK', 'KK.........KK'], 0, -1)
        P.put(0, -9.6, ['...KKKKKKKK...', '.KKWWMWWMWWKK.', 'KMMWMMMMMMWMMK', 'KKKKKKKKKKKKKK', 'K............K'])
# ---- 여우: 곁눈질
def dk3(P, e):
    nose = ['.KKKK.', 'KKWKKK', '.KKKK.', '..KK..']
    if e == 0:
        P.put(-8, 1.5, ['K........', 'KKK......', '.KKKKKKKK', '.KWWWgKKK', '..KWWhKKK', '...KKKKK.']); P.put(8.4, 1.5, ['.........K', '.......KKK', 'KKKKKKKKK.', 'KWWWgKKKK.', '.KWWhKKK..', '..KKKKK...'])
        P.put(-8, 7.2, ['KK...', '.KKKK']); P.put(8.4, 8.4, ['..KKKK.', 'KKK..KK'])
        P.put(0, -4.6, nose); P.put(.6, -9.2, ['K...K....K', '.KKK.K..KK', '......KKWK', '........W.'], 1, 0)
    if e == 1:
        P.put(-8, 1.8, ['...KKKK..', '.KKKKKKK.', 'KKK...KKK', 'K.......K']); P.put(8.4, 1.8, ['...KKKK...', '.KKKKKKKK.', 'KKK....KKK', 'K........K'])
        P.put(-8.4, 8, ['.KKKK', 'KK...']); P.put(8.6, 8, ['KKKK.', '...KK']); P.blush(-13, -2, SMALL); P.blush(13.5, -2, SMALL)
        P.put(0, -4.2, nose); P.put(0, -9.8, ['K..........K', 'KKKKKKKKKKKK', '.KWMMMMMMWK.', '.KMMMMMMMMK.', '..KMrOOrMK..', '...KrOOrK...', '....KKKK....'])
    if e == 2:
        P.put(-8, 1.2, ['..KKKK..', '.KWWKKK.', 'KWWWWKKK', 'KWWWKKKK', 'KKKKKWWK', 'KdcCcdKK', '.KdddKK.', '..dCd...', '..dcd...', '...d....']); P.put(8.4, 1.2, ['..KKKKK..', '.KWWKKKK.', 'KWWWWKKKK', 'KWWWKKKKK', 'KKKKKKWWK', 'KdcCCcdKK', '.KddddKK.', '....dCd..', '....dcd..', '.....d...'])
        P.put(-8.6, 8, ['....KK', '..KKK.', 'KKK...']); P.put(8.8, 8, ['KK....', '.KKK..', '...KKK'])
        P.put(0, -4.6, nose); P.put(0, -9.4, ['..KKKK..', 'KKMMMMKK', 'K.KrrK.K', '...KK...'])
# ---- 대장: 고리눈, 금니
def dk4(P, e):
    if e == 0:
        P.put(-8, 2.4, ['KKK......', 'KKKKKK...', '.KKKKKKKK', '.0JGKKKKK', '0JGGKWKg0', '0GGgKKKh0', '.0ggghh0.', '..00000..']); P.put(8, 2.4, ['......KKKK', '...KKKKKKK', 'KKKKKKKKK.', 'KKKKKGGG0.', '0gKWKGGGg0', '0gKKKGGgh0', '.0ggggghh.', '..000000..'])
        P.put(0, -8.6, ['KK..............KK', '.KKKKKKKKKKKKKKKK.', '.KWWLWWLJGWWLWWLK.', '..KWWLWWGgWWLWWK..', '...KKKKKKKKKKKK...'])
    if e == 1:
        P.put(-8, 3.2, ['..KKKKK..', 'KKKKKKKKK', 'KK.....K.', '.........', '..KKKKK..', '.KK...KK.', 'KK.....KK']); P.put(8, 3.2, ['..KKKKKK..', 'KKKKKKKKKK', '.K......KK', '..........', '..KKKKKK..', '.KK....KK.', 'KK......KK'], 0, 0)
        P.blush(-13, -4, SMALL); P.blush(12.5, -4, SMALL)
        P.put(0, -9.8, ['KK................KK', '.KKKKKKKKKKKKKKKKKK.', '.KWWLWWLJGGLWWLWWWK.', '..KLWWLWGgHLWLWWLK..', '..KMMMMMMMMMMMMMMK..', '..KMMMrOOOOOOrMMMK..', '...KMrOOOOOOOOrMK...', '....KKKKKKKKKKKK....'])
        P.put(-.8, -7.6, ['...W...', '...W...', '.WWJWW.', '...W...', '...W...'], 0, 0)
    if e == 2:
        P.put(-8, 1.4, ['.....KKKK', '..KKKKKKK', 'KKKKKKK..', 'KKK0000..', '.0LWWWW0.', '0LWWKKWW0', '0WWWKKWW0', '0dWWWWCd0', '.0dcCcd0.', '..00000..']); P.put(8, 1.4, ['KKKK......', 'KKKKKKK...', '..KKKKKKKK', '..0000.KKK', '.0WWWWL0..', '0WWKKWWL0.', '0WWKKWWW0.', '0dCWWWWd0.', '.0dcCcd0..', '..00000...'], 0, 0)
        P.put(0, -9, ['...KKKKKKKK...', '.KKWWLJGWWWKK.', 'KMMMMMMMMMMMMK', 'KMKKMrrrrMKKMK', 'KK..KKKKKK..KK'])
        P.put(-12.5, -6.4, ['.D.', 'dCd', 'dcd', '.D.']); P.put(13, -6, ['.D.', 'dCd', 'dcd', '.D.'])
        P.put(12, 11.6, ['.........', 'eEe...eEe', '.eEe.eEe.', '..eEeEe..', '...eEe...', '..eEeEe..', '.eEe.eEe.'], 1, 0) if 0 else None
def beads(P):
    M, r = P.S['anc']['bead']; a, b = at((Matrix(M), (1, .01, 1)), 0, 0, P.H, W=P.W); P.raw(round(a)-2, round(b)-1, ['.HHH.', 'HGgHK', 'HghH.', '.HHH.', '.HGH.', '.HgH.', '..H..', '.HGH.', '.HgH.', '..H..'][:10])
def tiger(P, grp='tiger'):
    """호피: 등줄 무늬를 비스듬히"""
    id, nm = P.S['id'], P.S['name']
    for (x, y), (r, s) in list(P.C.items()):
        if 0 <= x < P.W and 0 <= y < P.H and nm.get(id[y, x]) == grp and s:
            u = (x if x < P.W/2 else P.W-x); t = (u*.9+y*.5+.8*math.sin(y*.8)) % 5.4
            if t < 2.1: P.C[x, y] = ('hair', 1 if s < 4 else 2)
            elif s == 5: P.C[x, y] = (r, 4)
def feat(C, S, n, e): P = Pen(C, S, n); (tiger(P) if n == 'dk4' else None); globals()[n](P, e); (beads(P) if n == 'dk3' else None)
