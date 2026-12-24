# 확인용: python view.py 배율 출력 lv:f …   (줄당 개수는 환경변수 W)
import sys, os, numpy as np
from PIL import Image
k, out, ks = int(sys.argv[1]), sys.argv[2], sys.argv[3:]; W = int(os.environ.get('W',4)); im = Image.open(os.environ.get('SRC','works.png')); n = im.width//9; im = np.array(im.convert('RGBA'))
if len(ks)==1 and ks[0].startswith('r'): ks = [f'{l}:{f}' for l in map(int,ks[0][1:].split(',')) for f in range(9)]
o = np.zeros((-(-len(ks)//W)*n,W*n,3),np.uint8)+np.array([24,26,58],np.uint8)
for i,a in enumerate(ks):
    l,f = map(int,a.split(':')); t = im[l*n:l*n+n,f*n:f*n+n]; s = o[i//W*n:i//W*n+n,i%W*n:i%W*n+n]; m = t[...,3]>0; s[m] = t[...,:3][m]
Image.fromarray(o).resize((o.shape[1]*k,o.shape[0]*k),0).save(out)
