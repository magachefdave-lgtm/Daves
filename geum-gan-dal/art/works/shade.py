# 조각 그림에 입체와 빛을 넣어 칸 그림(실수 색)으로 뽑는다. N=144 큰 그림, N=32 작은 그림
import json, sys, numpy as np
from pathlib import Path
from scipy import ndimage as nd
from scipy.sparse import diags
from scipy.sparse.linalg import spsolve
HERE = Path(__file__).parent; S = 576; C = 4  # 144칸일 때 한 칸 = 4점
nz = lambda v: v/np.linalg.norm(v)
L1, L2 = nz(np.array([-.56,-.66,.60])), nz(np.array([.80,.42,.30])); H1 = nz(L1+np.array([0,0,1.])); H2 = nz(L2+np.array([0,0,1.]))
KEY, WARM = np.array([1.0,1.0,1.02]), np.array([1.0,.50,.20])
SKY, GND = np.array([.21,.235,.34]), np.array([.135,.13,.22])
lin = lambda c: np.where(c<=.04045, c/12.92, ((c+.055)/1.055)**2.4)
srgb = lambda c: np.where(c<=.0031308, c*12.92, 1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
GLOWING = {(255,122,36),(255,209,92),(255,138,42),(255,224,106),(255,227,58),(255,122,46),(255,177,58),(255,196,61),(84,224,138),(255,233,160),(127,240,224),(156,245,176),(255,243,196),(255,212,94),(242,154,46)} # 스스로 빛나는 색
M1 = np.array([[.4122214708,.2119034982,.0883024619],[.5363325363,.6806995451,.2817188376],[.0514459929,.1073969566,.6299787005]]); M2 = np.array([[.2104542553,1.9779984951,.0259040371],[.7936177850,-2.4285922050,.7827717662],[-.0040720468,.4505937099,-.8086757660]])
oklab_l = lambda c: np.cbrt(np.clip(c,0,None)@M1)@M2
rgb_l = lambda L: np.clip((L@np.linalg.inv(M2))**3@np.linalg.inv(M1),0,None)
def normals(h, k=1.0):
    gy, gx = np.gradient(h); n = np.stack([-gx*k,-gy*k,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
def poisson(m): # 가장자리에서 0, 안쪽으로 부푸는 높이
    h, w = m.shape; ix = -np.ones(m.shape,int); ix[m] = np.arange(m.sum()); n = m.sum()
    if n < 9: return np.zeros(m.shape)
    from scipy.sparse import coo_matrix
    p = np.pad(ix,1,constant_values=-1); R,Cc = [np.arange(n)],[np.arange(n)]; V=[np.full(n,4.)]
    for dy,dx in ((0,1),(0,-1),(1,0),(-1,0)):
        q = p[1+dy:1+dy+h,1+dx:1+dx+w][m]; g = q>=0; R.append(np.arange(n)[g]); Cc.append(q[g]); V.append(np.full(g.sum(),-1.))
    A = coo_matrix((np.concatenate(V),(np.concatenate(R),np.concatenate(Cc))),shape=(n,n)).tocsc()
    o = np.zeros(m.shape); o[m] = np.maximum(0,spsolve(A,np.full(n,4.))); return o
def puff(m, strength=.9):
    f = 3; H,W = m.shape; pad = np.pad(m,((0,-H%f),(0,-W%f))); s = pad.reshape(pad.shape[0]//f,f,pad.shape[1]//f,f).mean((1,3))>.5
    s = np.pad(s,1); phi = poisson(s)*f*f; phi = nd.gaussian_filter(phi,1.2)
    z = nd.zoom(phi,f,order=1)[f:f+H,f:f+W]; hh = np.sqrt(np.maximum(z,0)+16); hh = nd.gaussian_filter(hh,2.5)
    return normals(hh,strength)
def bevel(m, cap):
    d = nd.distance_transform_edt(np.pad(m,1))[1:-1,1:-1]; mx = d.max(); R = max(1.5,min(mx,cap)); t = np.clip(d/R,0,1)
    h = R*np.sqrt(np.maximum(0,1-(1-t)**2)); h = nd.gaussian_filter(np.pad(h,8),.8+R*.12)[8:-8,8:-8]
    return normals(h,.85), mx
def turned(mask): # 물레로 빚은 몸: 옆모습의 반지름으로 정확한 법선
    ys = np.where(mask.any(1))[0]; r = np.zeros(S); cx = 124/248*S
    for y in ys: xs = np.where(mask[y])[0]; r[y] = (xs[-1]-xs[0]+1)/2
    a,b = ys[0],ys[-1]; r[:a]=r[a]; r[b+1:]=r[b]; rr = nd.gaussian_filter1d(r,4); dr = np.gradient(rr); dr[b-14:] = np.minimum(dr[b-14:],0)*.4+dr[b-15]*.6 if b>20 else 0
    u = np.clip((np.arange(S)+.5-cx)[None]/np.maximum(r,1)[:,None],-.999,.999); co = np.sqrt(1-u*u)
    n = np.stack([u,np.repeat(-np.clip(dr,-2.4,2.4)[:,None],S,1),co],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True), r, u, co
class Item:
    def __init__(s, lv, f):
        s.d = json.loads((HERE/f'cache/{lv}-{f}.json').read_text()); raw = np.fromfile(HERE/f'cache/{lv}-{f}.bin',np.uint8)
        for p in s.d['parts']: p['px'] = raw[p['off']:p['off']+p['w']*p['h']*4].reshape(p['h'],p['w'],4)
def render(item, N=144):
    d = item.d; K = S//N; gl = d['gl']; mini = N<100
    A = np.zeros((S,S)); alb = np.zeros((S,S,3)); nrm = np.zeros((S,S,3)); nrm[...,2]=1; wgt = np.ones((S,S)); occ = np.ones((S,S)); glo = np.zeros((S,S)); emi = np.zeros((S,S)); wid = np.zeros((S,S),np.int16); amt = np.ones((S,S)); body = np.zeros((S,S),bool); cut = np.zeros((S,S),np.int16)
    full = lambda p: np.pad(p['px'],((p['y'],S-p['y']-p['h']),(p['x'],S-p['x']-p['w']),(0,0)))
    B = next(p for p in d['parts'] if p['layer']=='body'); bm = full(B)[...,3]>127; flat = d['flat']
    if not d['p']: bn, rad, u, co = turned(bm)
    elif flat: bn,_ = bevel(bm, flat*C)
    else: bn = puff(bm)
    warp = d['warp'] and not d['p'] and not mini
    if warp:
        cx = 124/248*S; X = np.arange(S)+.5; r = np.maximum(rad,1)[:,None]; uu = np.clip(u,-1,1); sx = cx+r*(uu*.62+np.arcsin(uu)*.38*1.0)*1.0-.5; sy = np.arange(S)[:,None]+r*.13*(1-co)
        sx = np.where(np.abs(X[None]-cx)<=r,sx,X[None]-.5); sy = np.clip(sy,0,S-1); sx = np.clip(sx,0,S-1); near = (np.rint(sy).astype(int),np.rint(sx).astype(int))
    big = 0
    def under(m, q=.62): # 앞의 것이 뒤에 드리우는 그늘
        nonlocal occ
        sh = nd.shift(nd.gaussian_filter(m.astype(np.float32),C*.8),(C*1.6,C*1.1),order=1); occ = np.where(A>.5, occ*(1-(1-q)*np.clip(sh*1.25,0,1)), occ)
    for i,p in enumerate(d['parts']):
        px = p['px']; a = px[...,3].astype(float)/255; lay = p['layer']; y0,x0,h,w = p['y'],p['x'],p['h'],p['w']
        opaque = a.max()
        if lay in 'bo' and opaque<.42 : continue
        if lay=='d':
            F = full(p)
            if warp: F = F[near]
            a = F[...,3].astype(float)/255*bm; m = a>.35*opaque
            if not m.any(): continue
            hw = nd.distance_transform_edt(m).max()
            if mini and hw < K*.16: continue
            if mini and hw < K*.42 and p['sw']: # 작은 그림에서는 가는 선을 굵게
                k = int(K*.42-hw)+1; idx = nd.distance_transform_edt(~m,return_distances=True,return_indices=True); g = (idx[0]<=k)&bm; F = F[tuple(idx[1])]; a = np.where(g,np.maximum(F[...,3]/255.,a),0); m = g
            rgb = lin(F[...,:3]/255.); alb = np.where(a[...,None]>0, alb*(1-a[...,None])+rgb*a[...,None], alb)
            wgt[m] = 1.75 if hw<K*.62 else 1.25 if hw<K*1.1 else 1
            if gl<.3 and hw<C*2.2 and opaque>.45: # 흙과 돌에는 새긴 자국
                g = nd.gaussian_filter(m.astype(float),1.6); dk = (rgb[m].mean()<alb[bm].mean()); s = (-1 if dk else 1)*5.; gy,gx = np.gradient(g*s); bump = np.stack([-gx,-gy,np.zeros_like(gx)],-1); near2 = g>.03
                n2 = nrm+bump*1.1; n2/=np.linalg.norm(n2,axis=-1,keepdims=True); nrm = np.where((near2&bm)[...,None],n2,nrm)
            c = tuple(int(v) for v in px[px[...,3]>200][:, :3].mean(0).round()) if (px[...,3]>200).any() else (0,0,0)
            emi[m] = 1. if c in GLOWING and gl>.7 else 0.
            continue
        m = np.zeros((S,S),bool); sm = px[...,3]>max(40,.45*255*opaque) if opaque<1 else px[...,3]>127
        if not sm.any(): continue
        a2 = np.where(sm,max(.0,opaque if opaque<.97 else 1.),0.); rgb0 = px[...,:3]
        if mini and lay=='o':
            hw = nd.distance_transform_edt(np.pad(sm,1)).max(); area = sm.sum()
            if hw < K*.13 or area < K*K*.45: continue
            if hw < K*.4:
                k = int(K*.4-hw)+2; P = lambda z,v=0: np.pad(z,((k,k),(k,k))+((0,0),)*(z.ndim-2),constant_values=v); s2 = P(sm); idx = nd.distance_transform_edt(~s2,return_indices=True); sm = idx[0]<=k; rgb0 = P(rgb0)[tuple(idx[1])]; a2 = np.where(sm,1.,0.); y0-=k; x0-=k; h+=2*k; w+=2*k
                ya,xa = max(0,-y0),max(0,-x0); yb,xb = h-max(0,y0+h-S), w-max(0,x0+w-S); sm,rgb0,a2 = sm[ya:yb,xa:xb],rgb0[ya:yb,xa:xb],a2[ya:yb,xa:xb]; y0+=ya; x0+=xa; h,w = sm.shape
        m[y0:y0+h,x0:x0+w] = sm; sl = np.s_[y0:y0+h,x0:x0+w]
        if lay=='body': n = bn[sl]; mx = 99
        elif lay=='lip': n,mx = bevel(sm,C*1.6)
        elif lay=='hole': n,mx = np.zeros((h,w,3))+[0,0,1],1
        elif p.get('k')=='paint': n,mx = nrm[sl].copy(),1
        else:
            n,mx = bevel(sm,C*(4 if flat or p.get('k')=='flat' else 9))
            if mx>C*7 and not flat and p.get('k')!='flat': n = puff(sm)
        g = np.clip((mx/C-.55)/3.2,0,1) if lay!='body' else 1.
        if lay in ('lip','body') or p.get('k')=='paint': g=1
        if mx>C*1.6 and lay not in ('hole',): under(m,.55 if mx>C*3 else .74)
        a3 = a2[...,None]; rgb = lin(rgb0/255.); prev = A[sl]>0
        a3 = np.where(prev[...,None],a3,np.where(a3>0,1.,0.)); alb[sl] = alb[sl]*(1-a3)+rgb*a3
        op = sm&(a2>.6); A[sl] = np.where(sm,1,A[sl]); nn = np.where(op[...,None],n,nrm[sl]); nrm[sl]=nn; amt[sl] = np.where(op,g,amt[sl]); occ[sl] = np.where(op,1.,occ[sl])
        wgt[sl] = np.where(sm,(1.9 if mx<K*.55 else 1.35 if mx<K*1.1 else 1.) if lay!='body' else 1.,wgt[sl])
        light = rgb0[sm].mean() if sm.any() else 0
        col = tuple(int(v) for v in np.median(rgb0[sm],0)); emi[sl] = np.where(op, 1. if col in GLOWING else 0., emi[sl]); glo[sl] = np.where(op,(gl if lay in('body','lip') else 0 if lay=='hole' else max(.15,gl*.75) if mx>C*2.4 else 0),glo[sl])
        if lay=='body': body = m.copy()
        elif op.any(): body[sl] &= ~op
        if mx>C*1.9 and lay!='hole': cut[sl] = np.where(op,i+1,cut[sl])
    # 빛 셈
    n = nrm*amt[...,None]+np.array([0,0,1.])*(1-amt[...,None]); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    d1 = np.clip((n@L1+.18)/1.18,0,None); d2 = np.clip(n@L2,0,None)
    hemi = (n[...,1]*-.5+.5)[...,None]; amb = SKY*hemi+GND*(1-hemi)
    ys = np.where((A>.5).any(1))[0]; low = 220/248*S+14/248*S; Y = np.arange(S)[:,None]
    base = 1-.26*np.clip((Y-(low-70))/70,0,1)**1.6 # 바닥 쪽 그늘
    rough = 1.0
    if gl<.2: # 유약 없는 흙: 잔잔한 얼룩
        r = np.random.default_rng(d['lv']*9+d['f']); q = nd.gaussian_filter(r.standard_normal((S,S)),5); q/=q.std(); rough = 1+q*.045*(body)
    light = amb*1.0+KEY*(d1**1.25*1.14)[...,None]*np.where(occ<1,occ**1.25,1)[...,None]+WARM*(d2**2.2*np.clip(1.5*(1-n[...,2])-.25,0,1)*.8)[...,None]
    light *= (occ**.45*base*rough)[...,None]
    flatlit = np.array([.98,.97,.98]); light = light*amt[...,None]+(flatlit*np.clip(.35+.65*light.mean(-1,keepdims=True),.55,1.0))*(1-amt[...,None])
    light = np.where(emi[...,None]>0, .74+.32*np.clip(light,0,1), light)
    col = alb*light
    h1 = np.clip(n@H1,0,1); h2 = np.clip(n@H2,0,1); sp = (1 if d.get('win',1) else .3)*glo*(.26*h1**14*glo*(.35+alb.max(-1))+ .75*h1**(30+90*glo)*glo)
    col += (sp*occ**2)[...,None]*np.array([.93,.97,1.0]) + (glo**1.2*.10*h2**60*(.3+alb.max(-1)))[...,None]*np.array([1.,.62,.32])
    fr = (1-np.clip(n[...,2],0,1))**3; col += (fr*glo*.16*np.clip(-n[...,0]*.7-n[...,1]*.7,0,1))[...,None]*np.array([.6,.75,1.])
    if gl>=.65 and d.get('win',1): # 유약에 비친 창
        t = nz(np.cross([0,1,0],H1)); v = np.cross(H1,t); a_,b_ = n@t, n@v; s = .11 if not d['p'] else .09
        win = body&(np.abs(a_+.10)<s)&(np.abs(b_-.02)<s*1.55)&(np.abs(a_+.10)>.014)&(np.abs(b_-.02)>.018)
        if not mini: col = np.where(win[...,None], col*.25+np.array([.95,.98,1.0])*(.72+.2*gl), col)
    # 칸으로 모으기: 칸 안에서 가장 많은 바탕색을 고르고, 그 색을 가진 점들만 평균
    fold = lambda z: z.reshape(N,K,N,K,*z.shape[2:]).swapaxes(1,2).reshape(N,N,K*K,*z.shape[2:])
    q = np.clip(srgb(alb)*255,0,255).astype(int)//20; lab = fold(np.where(A>.5,q[...,0]*400+q[...,1]*20+q[...,2]+1,0)); W = fold(wgt)*(lab>0); cover = (lab>0).mean(-1)
    if mini: lum = fold(srgb(alb).mean(-1)); W = W*np.where(lum<.25,1.25,1)
    best = np.zeros((N,N)); pick = np.zeros((N,N),int); step = 1 if K<=4 else 7
    for j in range(0,K*K,step):
        g = lab[...,j:j+1]; sc = (W*(lab==g)).sum(-1)*(g[...,0]>0); m = sc>best; best = np.where(m,sc,best); pick = np.where(m,g[...,0],pick)
    m = (lab==pick[...,None])&(lab>0); c = (fold(col)*m[...,None]).sum(2)/np.maximum(1,m.sum(-1))[...,None]
    on = cover>=(.44 if not mini else .4)
    part = fold(cut); pid = np.where(m,part,0).max(-1)
    ca = (fold(alb)*m[...,None]).sum(2)/np.maximum(1,m.sum(-1))[...,None]; o1,o2 = oklab_l(c),oklab_l(ca); t = np.clip(1-o1[...,0]/np.maximum(o2[...,0],.05),0,.7); ch = np.hypot(o1[...,1],o1[...,2]); hu = np.degrees(np.arctan2(o1[...,2],o1[...,1]))
    c2 = np.hypot(o2[...,1],o2[...,2]); h2_ = np.degrees(np.arctan2(o2[...,2],o2[...,1])); df = (hu-h2_+180)%360-180; hu = np.where((c2>.05)&(ch>.03),h2_+np.clip(df,-14,14),hu); hu = (hu+180)%360-180
    pull = np.clip((hu-48)/22,0,1)*np.clip((118-hu)/14,0,1)*np.clip(ch/.05,0,1); hu = np.radians(hu-pull*t*34); ch = ch*(1+.42*t*np.clip(ch/.03,0,1)); o1[...,1],o1[...,2] = ch*np.cos(hu),ch*np.sin(hu); c = rgb_l(o1)
    # 톤: 밝은 쪽을 부드럽게 눌러 흰색이 날아가지 않게
    mxc = c.max(-1,keepdims=True); c = np.where(mxc>.80,c*((.80+(1-np.exp(-(mxc-.80)/.34))*.24)/np.maximum(mxc,1e-6)),c)
    out = np.clip(srgb(c),0,1)
    return out, on, pid, item
if __name__=='__main__':
    from PIL import Image
    for a in sys.argv[1:]:
        lv,f = map(int,a.split(':')); rgb,on,pid,_ = render(Item(lv,f)); im = np.zeros((144,144,3),np.uint8)+np.array([26,24,52],np.uint8); im[on]=(rgb[on]*255).astype(np.uint8); Image.fromarray(im).resize((576,576),0).save(HERE/f'cache/t{lv}-{f}.png')
