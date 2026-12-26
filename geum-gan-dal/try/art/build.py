# 렌더 자료(GOB_TMP/*.pkl)와 칸 그림을 모아 goblins.png(색 번호), goblins.json 을 만든다. 없는 그림은 건너뛴다.
import pickle, json, sys; from gob import *; from PIL import Image
import gobfeat; from gobfeat import feat
try: import gobwalk
except ImportError: gobwalk = None
IM = {}; have = lambda n: os.path.exists(f'{TMP}/{n}.pkl'); load = lambda n: pickle.load(open(f'{TMP}/{n}.pkl', 'rb'))
for n in ('dk0', 'dk1', 'dk2', 'dk3', 'dk4'):
    for e in range(3):
        if have(f'{n}_{e}'): S = load(f'{n}_{e}'); C = outline(paint(S), 64, 64); feat(C, S, n, e); IM[f'{n}_{e}'] = image(C, 64, 64)
if gobwalk:
    for n in ('dw0', 'dw1', 'dw2', 'dw3', 'dw4', 'dw5'):
        for f in range(4):
            if have(f'{n}_{f}'): IM[f'{n}_{f}'] = gobwalk.draw(load(f'{n}_{f}'), n, f)
W = 384; x = y = hh = 0; J = {}; sheet = np.zeros((640, W, 4), np.uint8)
for n, a in IM.items():
    h, w = a.shape[:2]
    if x+w > W: x = 0; y += hh; hh = 0
    sheet[y:y+h, x:x+w] = a; J[n] = [x, y, w, h]; x += w; hh = max(hh, h)
sheet = sheet[:y+hh]; op = sheet[..., 3] > 0; col, inv = np.unique(sheet[op][:, :3], axis=0, return_inverse=True); ix = np.zeros(sheet.shape[:2], np.uint8); ix[op] = inv.ravel()+1; assert len(col) < 200
out = os.path.join(HERE, '..', 'goblins'); P = Image.fromarray(ix, 'P'); P.putpalette([255, 0, 255]+col.ravel().tolist()); P.save(out+'.png', transparency=0, optimize=True); json.dump({'spots': J}, open(out+'.json', 'w')); print('색', len(col), '크기', P.size, os.path.getsize(out+'.png'), '바이트', len(J), '개')
back = Image.open(out+'.png').convert('RGBA')
def show(names, f, k=4, c=6, bg='#1f2350'):
    ims = [back.crop((J[n][0], J[n][1], J[n][0]+J[n][2], J[n][1]+J[n][3])) for n in names if n in J]
    if not ims: return
    w, h = ims[0].size; o = Image.new('RGBA', (w*c, h*-(-len(ims)//c)), bg)
    for i, m in enumerate(ims): o.alpha_composite(m, (i%c*w, i//c*h))
    o.resize((o.width*k, o.height*k), 0).save(f'{TMP}/{f}.png')
F = [f'dk{n}_{e}' for n in range(5) for e in range(3)]; show([f'dk{n}_{e}' for e in range(3) for n in range(5)], 'faces', 5, 5); show(F, 'faces_paper', 4, 6, '#f3e6c8'); show([f'dw{n}_{f}' for n in range(5) for f in range(4)], 'walk', 6, 8); show([f'dw{n}_{f}' for f in (0, 1) for n in range(5)], 'walkbig', 10, 5); show([f'dw5_{f}' for f in range(4)], 'boss', 6, 4)
for g, b in (('night', '#1f2350'), ('paper', '#f3e6c8')): o = Image.new('RGBA', back.size, b); o.alpha_composite(back); o.resize((o.width*4, o.height*4), 0).save(f'{TMP}/sheet4_{g}.png')

ppl = Image.open(f'{HERE}/../../art/pics/people.png').convert('RGBA'); pj = json.load(open(f'{HERE}/../../art/pics/people.json'))
o = Image.new('RGBA', (384, 176), '#1f2350'); o.paste('#f3e6c8', (0, 88, 384, 176)); A = ['faceA0', 'dk0_0', 'faceB1', 'dk3_1', 'faceD2', 'dk4_0']; B = ['sunbi_w0', 'dw0_0', 'dw1_1', 'aunt_w0', 'dw2_2', 'dw3_0', 'boy_w2', 'dw4_0']   # 지금 손님과 나란히
def g(n): s, j = (ppl, pj) if n in pj else (back, J); x, y, w, h = j[n]; return s.crop((x, y, x+w, y+h))
for i, n in enumerate(A): o.alpha_composite(g(n), (i*64, 4))
x = 4
for n in ['dk2_0', 'faceC0', 'dw5_0']: m = g(n); o.alpha_composite(m, (x, 172-m.height)); x += m.width
for n in B: m = g(n); o.alpha_composite(m, (x, 172-m.height)); x += m.width-9
o.resize((o.width*4, o.height*4), 0).save(f'{TMP}/pair.png')
