# 렌더 자료(tmp/*.pkl)와 칸 그림을 모아 people.png(색 번호), people.json, sheet.png, intown.png 를 만든다.
import pickle, json; from px import *; from PIL import Image
import icons; from feat import face, extra; from folkeye import eyes, hat, clean
D = os.path.dirname(os.path.abspath(__file__)); IM = {}; PEOPLE = ['sunbi', 'aunt', 'boy', 'lady', 'sir']; FR = ['w0', 'w1', 'w2', 'w3', 's0', 's1']; load = lambda n: pickle.load(open(f'{D}/tmp/{n}.pkl', 'rb'))
for n in 'ABCD':
    for e in range(3): S = load('face'+n); C = outline(paint(S), 64, 64); extra(C, S, n); face(C, n, e); IM[f'face{n}{e}'] = image(C, 64, 64)
for n in PEOPLE:
    for f in FR: S = clean(load(f'{n}_{f}'), mid=n in ('sunbi', 'aunt') and f in ('w1', 'w3')); C = paint(S, gap=1.0); hat(C, S, n, f); C = outline(C, 28, 34); eyes(C, S, n, f); IM[f'{n}_{f}'] = image(C, 28, 34)
for n, (w, h) in icons.SIZE.items(): IM[n] = image(getattr(icons, n)(), w, h)
rows = [[f'face{n}{e}' for n in g for e in range(3)] for g in ('AB', 'CD')]+[[f'{n}_{f}' for n in g for f in FR] for g in (PEOPLE[:2], PEOPLE[2:4])]+[[f'sir_{f}' for f in FR]+['brush', 'glue', 'broom', 'hut', 'shard'], ['coin', 'nugget', 'flame', 'lock', 'check', 'bang', 'arrow', 'star', 'lamp', 'moonbit']]
W = 384; y = 0; J = {}; sheet = np.zeros((400, W, 4), np.uint8)
for r in rows:
    x = 0
    for n in r: h, w = IM[n].shape[:2]; assert x+w <= W, n; sheet[y:y+h, x:x+w] = IM[n]; J[n] = [x, y, w, h]; x += w+(0 if n[:4] == 'face' else 2)
    y += max(IM[n].shape[0] for n in r)+1
sheet = sheet[:y]; op = sheet[..., 3] > 0; col, inv = np.unique(sheet[op][:, :3], axis=0, return_inverse=True); ix = np.zeros(sheet.shape[:2], np.uint8); ix[op] = inv.ravel()+1; assert len(col) <= 120
P = Image.fromarray(ix, 'P'); P.putpalette([255, 0, 255]+col.ravel().tolist()); P.save(f'{D}/people.png', transparency=0, optimize=True); json.dump(J, open(f'{D}/people.json', 'w')); print('색', len(col), '크기', P.size, os.path.getsize(f'{D}/people.png'), '바이트', len(J), '개')
back = Image.open(f'{D}/people.png').convert('RGBA'); b = Image.new('RGBA', back.size, '#1f2350'); b.alpha_composite(back); b.resize((b.width*6, b.height*6), 0).save(f'{D}/sheet.png')
get = lambda n, flip=False: (lambda c: c.transpose(0) if flip else c)(back.crop((J[n][0], J[n][1], J[n][0]+J[n][2], J[n][1]+J[n][3])))
T = Image.open(f'{D}/../scene/v444444-c.png').convert('RGBA')
for n, fx, fy, fl in [('sunbi_w0', 206, 432, 0), ('lady_s0', 172, 402, 0), ('boy_w0', 222, 470, 1), ('boy_s1', 262, 556, 0), ('aunt_w2', 236, 463, 0), ('sir_w0', 196, 345, 0), ('sir_s0', 150, 560, 0), ('sunbi_s0', 178, 560, 0), ('aunt_s1', 290, 566, 0), ('lady_w0', 232, 330, 1)]:
    # 발밑 그늘
    for dx in range(-7, 8):
        for dy in range(-1, 2):
            if (dx/7.5)**2+(dy/1.8)**2 < 1: q = T.getpixel((fx+dx, fy+dy)); T.putpixel((fx+dx, fy+dy), (q[0]//2+10, q[1]//2+10, q[2]//2+22, 255))
    T.alpha_composite(get(n, fl), (fx-14, fy-33))
T = T.crop((85, 230, 355, 600)); T.resize((T.width*3, T.height*3), 0).save(f'{D}/intown.png')
