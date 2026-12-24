# 차림표에 쓰는 작은 그림 둘(책, 나팔). 글자 하나가 칸 하나.
import base64, io, json, sys
from PIL import Image
P={'.':None,'k':'2e222f','p':'6b3e75','P':'905ea9','l':'a884f3','w':'ffffff','c':'f6e6c8','d':'d8bb8e','y':'f9c22b','Y':'fbff86','o':'f79617','g':'9babb2','G':'c7dcd0','s':'7f708a','m':'cd683d','M':'e6904e','n':'9e4539'}
BOOK='''
....................
....................
...kkkkkkkkkkkk.....
..kPlllllllllllk....
..kPlPPPPPPPPPPkk...
..kpPPPPyyPPPPpkck..
..kpPPPyYYyPPPpkck..
..kpPPyYYYYyPPpkck..
..kpPPyYYYYyPPpkck..
..kpPPPyYYyPPPpkck..
..kpPPPPyyPPPPpkck..
..kpPPPPPPPPPPpkck..
..kpPyyyyyyyyPpkck..
..kpPPPPPPPPPPpkck..
..kPppppppppppkkck..
..kPkkkkkkkkkkcdck..
..kPccccccccccccdk..
...kddddddddddddk...
....kkkkkkkkkkkk....
....................'''
HORN='''
....................
....................
..............kk....
............kkyk....
..........kkyYyk..k.
........kkyyYYyk..kk
..kkkkkkyyyYYYyk...k
.knmmMMMyyYYYYyk.k.k
.knmMMMMyyYYYyyk.kk.
.knmMMMmyyyYyyyk..k.
.knmmMMmyyyyyyok..k.
.knmmmmmoyyyyook.kk.
.knnmmmmooyyoook.k.k
..kkkknnkkooooook..k
....kmMnk.kkoook..kk
....kmMnk...kkok..k.
....kmMnk.....kk....
....kmmnk...........
.....kkk............
....................'''
def png(t):
    r=t.strip('\n').split('\n'); im=Image.new('RGBA',(20,20))
    for y,l in enumerate(r):
        for x,c in enumerate(l[:20]):
            if P[c]: im.putpixel((x,y),tuple(int(P[c][i:i+2],16) for i in (0,2,4))+(255,))
    b=io.BytesIO(); im.save(b,'PNG'); return base64.b64encode(b.getvalue()).decode(), im
f=sys.argv[1]; d=json.load(open(f)); o=Image.new('RGB',(320,160),'#3a2850')
for i,(k,t) in enumerate((('tome',BOOK),('horn',HORN))): d[k],im=png(t); im=im.resize((160,160),0); o.paste(im,(i*160,0),im)
json.dump(d,open(f,'w')); o.save('ic.png')
