import sys; from gob import *; import pickle; from PIL import Image
names = sys.argv[2].split(','); K = int(sys.argv[3]) if len(sys.argv) > 3 else 5; ims = []
for n in names:
    S = pickle.load(open(f'{TMP}/{n}.pkl', 'rb')); H, W = S['id'].shape; ims.append(Image.fromarray(image(outline(paint(S), W, H), W, H)))
w, h = ims[0].size; c = int(sys.argv[4]) if len(sys.argv) > 4 else 5; o = Image.new('RGBA', (w*c, h*-(-len(ims)//c)), '#1f2350')
for i, m in enumerate(ims): o.alpha_composite(m, (i%c*w, i//c*h))
o.resize((o.width*K, o.height*K), 0).save(sys.argv[1])
