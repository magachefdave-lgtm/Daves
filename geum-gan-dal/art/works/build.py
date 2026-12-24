# 밑그림 조각(cache/) → 색 번호 그림. 실행: node extract.mjs && python build.py
# 내놓는 것: works.png(144칸×9×31), mini.png(32칸), data.js(WORKS 상수). 눈으로 볼 때는 view.py
# 색은 255가지다. 앞의 199색은 +12까지의 작품이 쓰고 바꾸지 않는다(pal199.txt). 뒤의 56색은 +13부터의 작품에 맞춰 더한 것이다.
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import json, re, pickle, hashlib, sys, base64, zlib, struct, numpy as np
from pathlib import Path
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
import shade
from pixel import oklab, kmeans, tidy
HERE = Path(__file__).parent; FONT = HERE/'../../font/package/dist'
ART = (HERE/'artpal.txt').read_text().strip() # 본디 ART.pal 66색
OLD = np.array([[int(ART[i+j:i+j+2],16) for j in (0,2,4)] for i in range(0,len(ART),6)]); hx = lambda s: [int(s[i:i+2],16) for i in (0,2,4)]
# 모습(눈, 불, 얼음, 밤하늘, 먹, 보자기 …)에 쓰는 색
WEAR = 'f4f8ff dfe9f8 b9cdea 8fa9d6 0f1233 1a1f52 2a2c78 463c9c 6d55bd 9b7bd8 c9a8ee ffe9a8 fff6d6 c8f0ff 9fdcf5 6bbbe4 3f8fc8 2a6399 ffd23c ffa21e ff6a1c d93a1a 8a1f1c ffc2dc ff8fbe d65f9a 3f6f3a 5f9440 8cbf54 24472c efe6d2 cfc4ae 9c9384 6a6560 3c3a40 1f1e28 f0a08c c85a72 7a3a7a'.split()
MAX, OLDN, ROWS, LAST = 255, 199, 31, 13; FIX = json.loads((HERE/'fix.json').read_text())
TALK = {} # 말풍선 자리(모습을 입힐 때 건드리지 않는다)
KEYS = sorted(tuple(map(int,p.stem.split('-'))) for p in (HERE/'cache').glob('*.json') if re.match(r'\d+-\d$',p.stem))
def work(k): # 밑그림과 셈이 그대로면 지난 결과를 쓴다
    n = HERE/f'cache/{k[0]}-{k[1]}'; h = hashlib.md5((HERE/'shade.py').read_bytes()+n.with_suffix('.json').read_bytes()+n.with_suffix('.bin').read_bytes()).hexdigest(); c = Path(f'{n}.pkl')
    if c.exists():
        o = pickle.loads(c.read_bytes())
        if o[0]==h: return o[1:]
    _ = 0; it = shade.Item(*k); a = shade.render(it,144)[:3]; b = shade.render(it,32)[:3]; o = (a,b,own(a[0],a[1],30),own(b[0],b[1],20)); c.write_bytes(pickle.dumps((h,)+o)); return o
def lab2rgb(L):
    m = L@np.array([[1,1,1],[.3963377774,-.1055613458,-.0894841775],[.2158037573,-.0638541728,-1.2914855480]]); m = m**3
    r = m@np.array([[4.0767416621,-1.2684380046,-.0041960863],[-3.3077115913,2.6097574011,-.7034186147],[.2309699292,-.3413193965,1.7076147010]]); return np.clip(shade.srgb(np.clip(r,0,1)),0,1)*255
CW = 3.4 # 색조가 튀지 않게 밝기보다 색조를 더 무겁게 잰다
def near(L, P, w=(1.,CW,CW)): w = np.array(w)**.5; L = L*w; P = P*w; return np.concatenate([((L[i:i+4096,None]-P[None])**2).sum(2).argmin(1) for i in range(0,len(L),4096)]) if len(L) else np.zeros(0,int)
def own(rgb, on, n): # 작품 하나를 몇 색으로만 모은다
    px = (rgb[on]*255).round().astype(np.uint8); return kmeans(px, n, 14)
def font(n, bold=False): return ImageFont.truetype(str(FONT/f'Galmuri{n}{"-Bold" if bold else ""}.ttf'), {7:8,9:10,11:12,14:15}[n])
def stamp(s, n, bold=False): # 글자 → 0/1 배열(여백 없이)
    f = font(n,bold); im = Image.new('1',(200,40)); d = ImageDraw.Draw(im); d.fontmode='1'; d.text((4,8),s,1,font=f); a = np.array(im); ys,xs = np.where(a); return a[ys.min():ys.max()+1,xs.min():xs.max()+1]
def finish(k, big, pal, plab, C):
    rgb,on,pid = big; N = on.shape[0]; d = json.loads((HERE/f'cache/{k[0]}-{k[1]}.json').read_text())
    ix = np.zeros((N,N),int); L = oklab(rgb[on]*255); ci = near(L,oklab(C)); snap = near(oklab(C),plab); ix[on] = snap[ci]+1
    lab = np.zeros((N,N,3)); lab[on] = oklab(pal[ix[on]-1])
    # 앞뒤로 겹친 조각의 경계: 뒤쪽 칸을 한 단 어둡게
    if N>100:
        p = np.pad(pid,1,mode='edge'); front = np.maximum.reduce([p[:-2,1:-1],p[1:-1,:-2],p[2:,1:-1],p[1:-1,2:]]); e = on&(front>pid); q = lab[e].copy(); q[:,0]*=.66; q[:,1:]=q[:,1:]*.85+np.array([.004,-.022]); ix[e] = near(q,plab)+1
    ex = on&~nd.binary_erosion(np.pad(on,1),iterations=1)[1:-1,1:-1]
    if N>100 or np.median(oklab(pal[ix[ex]-1])[:,0])<.42:
        ins = nd.binary_erosion(np.pad(on,1),iterations=1)[1:-1,1:-1]; e = on&~ins; q = np.zeros((N,N,3)); q[on] = oklab(pal[ix[on]-1]); e &= q[...,0]<.40; v = q[e]; v[:,0] = v[:,0]*.6+.26; v[:,2] -= .035; ix[e] = near(v,plab)+1
    t = np.where(on,ix,-1); t = tidy(t,1); ix = np.where(on,np.maximum(t,1),0)
    if N>100: # 비슷한 색 속에 낀 작은 얼룩(세 칸 아래)은 둘레 색으로
        for v in np.unique(ix[ix>0]):
            lb,n = nd.label(ix==v); 
            if not n: continue
            for j,sl in enumerate(nd.find_objects(lb)):
                if (sl[0].stop-sl[0].start)*(sl[1].stop-sl[1].start)>9: continue
                y0,x0 = max(0,sl[0].start-1),max(0,sl[1].start-1); w = np.s_[y0:sl[0].stop+1,x0:sl[1].stop+1]; m = lb[w]==j+1
                if m.sum()>4: continue
                nb = ix[w][nd.binary_dilation(m)&~m]; nb = nb[nb>0]
                if not len(nb): continue
                t = np.bincount(nb).argmax()
                if ((plab[t-1]-plab[v-1])**2*[1,2,2]).sum()**.5<.085: ix[w][m]=t
    # 외톨이로 떠 있는 칸 지우기
    lb,n = nd.label(ix>0,np.ones((3,3))); sz = nd.sum(ix>0,lb,range(1,n+1)) if n else []; 
    for j,z in enumerate(sz):
        if z < (5 if N>100 else 3): ix[lb==j+1]=0
    # 테두리: 안쪽 색을 어둡게 한 한 줄. 빛 드는 왼쪽 위는 조금 밝게
    lab = np.zeros((N+2,N+2,3)); o = np.pad(ix>0,1); lab[1:-1,1:-1][ix>0] = oklab(pal[ix[ix>0]-1]); cnt = np.zeros((N+2,N+2)); acc = np.zeros((N+2,N+2,3)); lit = np.zeros((N+2,N+2))
    for dy,dx in ((1,0),(0,1),(-1,0),(0,-1)):
        m = np.roll(o,(-dy,-dx),(0,1))&~o; acc[m]+=np.roll(lab,(-dy,-dx),(0,1))[m]; cnt[m]+=1
        if dy+dx>0: lit[m]=1
    m = cnt>0; q = acc[m]/cnt[m][:,None]; li = lit[m]; q[:,0] = np.where(li>0,.16+q[:,0]*.26,.12+q[:,0]*.17); q[:,1:] = q[:,1:]*.7+np.array([.006,-.03]); r = np.zeros((N+2,N+2),int); r[m] = near(q,plab)+1; r = r[1:-1,1:-1]; ix = np.where(ix>0,ix,r)
    if N<100: return ix
    fx = FIX.get(f'{k[0]}:{k[1]}',[])
    for j,t in enumerate(d['texts']):
        s,x,y = t['s'],t['x']/4,t['y']/4; f = fx[j] if j<len(fx) and fx[j] else []; s = f[0] if len(f) else s
        if len(f)>1: x,y = f[1],f[2] # 144칸 기준 자리
        if not s: continue
        c = [int(v) for v in re.findall(r'\d+',t['fill'])[:3]]; col = near(oklab(np.array([c])),plab)[0]+1
        opt = f[3] if len(f)>3 else {}
        if t['talk']:
            g = stamp(s,opt.get('n',11)); h,w = g.shape; W,H = w+9,max(h,10)+8; l = int(np.clip(round(x-W/2),1,N-W-1)); top = int(max(1,round(y-H+2)))
            TALK[f'{k[0]}:{k[1]}'] = [l,top,W,H+4]
            box = np.ones((H,W),bool); box[[0,0,-1,-1],[0,-1,0,-1]]=0; box2 = box.copy(); inn = np.zeros((H,W),bool); inn[1:-1,1:-1]=1; inn[[1,1,-2,-2],[1,-2,1,-2]]=0
            ix[top:top+H,l:l+W][box]=1; ix[top:top+H,l:l+W][inn]=10; sh = near(oklab(np.array([hx('c7dcd0')])),plab)[0]+1; ix[top+H-2,l+2:l+W-2]=9
            q = int(np.clip(round(x)-2,l+4,l+W-10)); 
            for r,(a,b) in enumerate(((0,6),(0,5),(1,4),(1,2))):
                yy = top+H-1+r
                for i in range(a,b+1):
                    if yy<N: ix[yy,q+i] = 1 if i in (a,b) else 10
            if top+H+3<N: ix[top+H+3,q+1]=1
            ty = top+4+(max(h,10)-h)//2; ix[ty:ty+h,l+5-(0):l+5+w][g]=1
        else:
            n = opt.get('n') or (14 if t['size']>=26 else 11 if t['size']>=15 else 9); bold = opt.get('b',n==11 and not re.search('[一-鿿]',s)); cx = x
            gl = [stamp(ch,n,bold) if ch!=' ' else np.zeros((1,3),bool) for ch in s]
            whole = stamp(s,n,bold); H,W = whole.shape
            x0 = round(x-W/2) if t['mid'] else round(x); cy = y-t['size']*.36/1.722 if not len(f)>1 else y; y0 = round(cy-H/2); tan = t['tan']
            step = np.round((np.arange(W)-W/2)*tan).astype(int)
            if abs(tan)>.01: # 기운 판의 글자는 글자마다 한 칸씩 밀어 따라가게
                gap = np.where(~whole.any(0))[0]; seg = np.zeros(W,int); s0=0
                for g0 in list(gap)+[W]:
                    if g0>s0: seg[s0:g0] = round(((s0+g0)/2-W/2)*tan)
                    s0=g0+1
                step = seg
            for yy,xx in zip(*np.where(whole)):
                Y,X = y0+yy+step[xx],x0+xx
                if 0<=Y<N and 0<=X<N: ix[Y,X]=col
    return ix
def png(ix, pal):
    H,W = ix.shape; raw = np.zeros((H,W+1),np.uint8); raw[:,1:] = ix; ch = lambda t,d: struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',W,H,8,3,0,0,0))+ch(b'PLTE',bytes([0,0,0])+pal.astype(np.uint8).tobytes())+ch(b'tRNS',b'\0')+ch(b'IDAT',zlib.compress(raw.tobytes(),9))+ch(b'IEND',b'')
if __name__=='__main__':
    only = [tuple(map(int,a.split(':'))) for a in sys.argv[1:]]; palf = HERE/'pal.npy'; big = np.zeros((ROWS*144,9*144),int); mini = np.zeros((ROWS*32,9*32),int)
    ks = only or KEYS
    with Pool(3) as p: got = p.map(work, ks, chunksize=2)
    CS = [g[2:] for g in got]; got = [g[:2] for g in got]
    if only:
        pal = np.load(palf); big[:] = np.array(Image.open(HERE/'works.png')); mini[:] = np.array(Image.open(HERE/'mini.png'))
    else:
        old = (HERE/'pal199.txt').read_text().split(); base = np.array([hx(c) for c in old]); more = [i for i,k in enumerate(ks) if k[0]>=LAST]
        al = np.vstack([CS[i][0] for i in more]).astype(float); wt = np.concatenate([np.sqrt(np.bincount(near(oklab(got[i][0][0][got[i][0][1]]*255),oklab(CS[i][0])),minlength=len(CS[i][0]))+1.) for i in more]); L = oklab(al); w = np.array([1,CW,CW])**.5
        need = MAX-len(base); K = oklab(base)*w; Lw = L*w; d2 = ((Lw[:,None]-K[None])**2).sum(2).min(1); ext=[]
        for _ in range(need): j = np.argmax(d2*wt); ext.append(Lw[j]); d2 = np.minimum(d2,((Lw-Lw[j])**2).sum(1))
        ext = np.array(ext)
        for _ in range(40):
            A = np.vstack([K,ext]); a = ((Lw[:,None]-A[None])**2).sum(2).argmin(1)
            for j in range(need):
                m = a==len(K)+j
                if m.any(): ext[j] = np.average(Lw[m],axis=0,weights=wt[m])
        pal = np.vstack([base,lab2rgb(ext/w).round()]).round().astype(int); np.save(palf,pal)
    plab = oklab(pal)
    for k,(a,b),(ca,cb) in zip(ks,got,CS):
        n = OLDN if k[0]<LAST else MAX; P,Q = pal[:n],plab[:n]; y,x = k; big[y*144:y*144+144,x*144:x*144+144] = finish(k,a,P,Q,ca); mini[y*32:y*32+32,x*32:x*32+32] = finish(k,b,P,Q,cb)
    for n,im in (('works',big),('mini',mini)): (HERE/f'{n}.png').write_bytes(png(im,pal))
    hexs = ''.join('%02x%02x%02x'%tuple(c) for c in pal); b64 = lambda n: 'data:image/png;base64,'+base64.b64encode((HERE/n).read_bytes()).decode()
    (HERE/'data.js').write_text(f"// build.py가 만든다. 직접 고치지 않는다.\nconst WORKS = {json.dumps({'pal':hexs})};\nWORKS.src = '{b64('works.png')}';\nWORKS.mini = '{b64('mini.png')}';\n")
    if not only: (HERE/'talk.json').write_text(json.dumps(TALK).replace(' ',''))
    print('작품',len(ks),'색',len(pal),'works',(HERE/'works.png').stat().st_size//1024,'KB mini',(HERE/'mini.png').stat().st_size//1024,'KB')
