# 렌더 결과를 픽셀 그림으로: 윤곽 긋기, 정해진 색으로 모으기, 외톨이 점 지우기
import numpy as np
from PIL import Image
def oklab(c):
    c = np.asarray(c, float)/255; l = np.where(c<=.04045, c/12.92, ((c+.055)/1.055)**2.4)
    m = l@np.array([[.4122214708,.2119034982,.0883024619],[.5363325363,.6806995451,.2817188376],[.0514459929,.1073969566,.6299787005]]); m = np.cbrt(m)
    return m@np.array([[.2104542553,1.9779984951,.0259040371],[.7936177850,-2.4285922050,.7827717662],[-.0040720468,.4505937099,-.8086757660]])
def kmeans(px, k, it=30, seed=1, keep=()):
    r = np.random.default_rng(seed); q, n = np.unique(px.reshape(-1,3)//3*3, axis=0, return_counts=True); L = oklab(q); w = n**.5; C = [L[np.argmax(w)]]
    d = ((L-C[0])**2).sum(1)
    for _ in range(k-1): C.append(L[np.argmax(d*w)]); d = np.minimum(d, ((L-C[-1])**2).sum(1))
    C = np.array(C)
    for _ in range(it):
        a = ((L[:,None]-C[None])**2).sum(2).argmin(1)
        for j in range(k):
            m = a==j
            if m.any(): C[j] = (L[m]*w[m,None]).sum(0)/w[m].sum()
    a = ((L[:,None]-C[None])**2).sum(2).argmin(1); P = np.array([np.average(q[a==j], axis=0, weights=w[a==j]) if (a==j).any() else [0,0,0] for j in range(k)])
    return np.clip(P+1,0,255).astype(np.uint8)
def snap(rgb, pal):
    L = oklab(rgb.reshape(-1,3)); P = oklab(pal); out = np.empty(len(L), int)
    for i in range(0, len(L), 60000): out[i:i+60000] = ((L[i:i+60000,None]-P[None])**2).sum(2).argmin(1)
    return out.reshape(rgb.shape[:2])
def tidy(ix, n=1): # 둘레와 다른 외톨이 점은 가장 많은 이웃 색으로
    for _ in range(n):
        p = np.pad(ix,1,mode='edge'); nb = np.stack([p[:-2,1:-1],p[2:,1:-1],p[1:-1,:-2],p[1:-1,2:]]); same = (nb==ix).sum(0)
        a = nb[0]; best = np.where((nb[1]==nb[0])|(nb[2]==nb[0])|(nb[3]==nb[0]), nb[0], np.where((nb[2]==nb[1])|(nb[3]==nb[1]), nb[1], np.where(nb[3]==nb[2], nb[2], -1)))
        ix = np.where((same==0)&(best>=0), best, ix)
    return ix
def edge(rgb, z, amt=.5, gap=.45, both=False): # 앞 물체에 가려지는 쪽 칸을 어둡게: 물체 둘레의 선
    z = np.where(np.isfinite(z), z, 1e3); p = np.pad(z,1,mode='edge'); near = np.minimum.reduce([p[:-2,1:-1],p[2:,1:-1],p[1:-1,:-2],p[1:-1,2:]])
    m = (z-near) > gap; o = rgb.astype(float); o[m] = o[m]*(1-amt)+np.array([22,20,44])*amt*.6; return o.clip(0,255).astype(np.uint8), m
def big(im, k): return im.resize((im.width*k, im.height*k), 0)
def grade(rgb, gain=1.18, con=1.12, sat=1.18): # 밝기, 대비, 채도
    x = rgb.astype(float)/255; x = np.clip(x*gain,0,1.4); x = x/(1+np.maximum(0,x-.75)*.55); g = (x@[.3,.59,.11])[...,None]; x = g+(x-g)*sat; x = np.where(x>0, np.clip(x,0,1),0); x = (x-.32)*con+.32
    return (np.clip(x,0,1)*255).astype(np.uint8)
