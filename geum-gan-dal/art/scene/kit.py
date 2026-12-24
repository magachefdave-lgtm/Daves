# 집·가마·나무를 입체로 빚는 도구. bpy(블렌더)로 만들고 render()가 색·물체번호·깊이를 넘긴다.
import bpy, math, random, numpy as np, os
from mathutils import Vector, Matrix
R = random.Random(7)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global MATS, OID; MATS = {}; OID = [0]
MATS = {}; OID = [0]
def lin(h):
    v = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in v) + (1,)
def mat(c, glow=0, rough=.85, noise=0, scale=6, c2=None, metal=0):
    k = (c, glow, rough, noise, scale, c2, metal)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new(str(k)); m.use_nodes = True; t = m.node_tree; b = t.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = lin(c); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if noise:
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 3
        g = t.nodes.new('ShaderNodeNewGeometry'); t.links.new(g.outputs['Position'], n.inputs['Vector'])
        r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .5-noise/2; r.color_ramp.elements[1].position = .5+noise/2
        r.color_ramp.elements[0].color = lin(c); r.color_ramp.elements[1].color = lin(c2 or c); t.links.new(n.outputs['Fac'], r.inputs['Fac']); t.links.new(r.outputs['Color'], b.inputs['Base Color'])
    if glow: b.inputs['Emission Color'].default_value = lin(c); b.inputs['Emission Strength'].default_value = glow
    MATS[k] = m; return m
class Kit:
    """한 덩어리(집 한 채)를 모으는 틀. at으로 놓을 자리와 돌림을 준다."""
    def __init__(s, at=(0,0,0), rot=0, scale=1): s.M = Matrix.Translation(at) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(scale, 4); s.obs = []
    def add(s, V, F, m, M=Matrix(), smooth=False):
        me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); me.materials.append(m); me.update()
        if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
        o = bpy.data.objects.new('o', me); o.matrix_world = s.M @ M; bpy.context.scene.collection.objects.link(o); OID[0] += 1; o.pass_index = OID[0]; s.obs.append(o); return o
    def box(s, c, d, m, rz=0, rx=0, ry=0, bevel=0):
        x, y, z = [q/2 for q in d]; V = [(a*x, b*y, e*z) for a in (-1,1) for b in (-1,1) for e in (-1,1)]
        F = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
        o = s.add(V, F, m, Matrix.Translation(c) @ Matrix.Rotation(rz,4,'Z') @ Matrix.Rotation(rx,4,'X') @ Matrix.Rotation(ry,4,'Y'))
        if bevel: b = o.modifiers.new('b','BEVEL'); b.width = bevel; b.segments = 2
        return o
    def cyl(s, c, r, h, m, r2=None, n=12, M=None, smooth=True):
        r2 = r if r2 is None else r2; V = [(r*math.cos(a), r*math.sin(a), 0) for a in [i*2*math.pi/n for i in range(n)]] + [(r2*math.cos(a), r2*math.sin(a), h) for a in [i*2*math.pi/n for i in range(n)]]
        F = [(i, (i+1)%n, n+(i+1)%n, n+i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2*n))]
        o = s.add(V, F, m, Matrix.Translation(c) @ (M or Matrix())); 
        if smooth: o.data.polygons.foreach_set('use_smooth', [True]*n+[False]*2)
        return o
    def beam(s, a, b, r, m, n=8):
        a, b = Vector(a), Vector(b); d = b-a; return s.cyl(a, r, d.length, m, n=n, M=d.to_track_quat('Z','Y').to_matrix().to_4x4())
    def ball(s, c, r, m, sub=3, sq=(1,1,1), bump=0, seed=0, freq=1.6):
        bm = bpy.data.meshes.new('b'); import bmesh; q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=sub, radius=1); 
        from mathutils import noise
        for v in q.verts:
            f = 1 + bump*noise.noise(v.co*freq + Vector((seed*3.1, seed*1.7, seed))) if bump else 1; v.co = Vector((v.co.x*r*sq[0]*f, v.co.y*r*sq[1]*f, v.co.z*r*sq[2]*f))
        V = [tuple(v.co) for v in q.verts]; F = [[v.index for v in f.verts] for f in q.faces]; q.free(); return s.add(V, F, m, Matrix.Translation(c), smooth=True)
    def grid(s, fn, nu, nv, m, smooth=True, thick=0):
        V = [fn(u/nu, v/nv) for u in range(nu+1) for v in range(nv+1)]; k = nv+1
        o = s.add(V, [(u*k+v, (u+1)*k+v, (u+1)*k+v+1, u*k+v+1) for u in range(nu) for v in range(nv)], m, smooth=smooth)
        if thick: d = o.modifiers.new('s','SOLIDIFY'); d.thickness = thick; d.offset = -1
        return o
    def lathe(s, c, prof, m, n=24):
        V = [(r*math.cos(a), r*math.sin(a), z) for z, r in prof for a in [i*2*math.pi/n for i in range(n)]]
        return s.add(V, [(j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i) for j in range(len(prof)-1) for i in range(n)], m, Matrix.Translation(c), smooth=True)
    def light(s, c, col, w, r=.25):
        l = bpy.data.lights.new('l','POINT'); l.energy = w; l.color = lin(col)[:3]; l.shadow_soft_size = r; o = bpy.data.objects.new('l', l); o.matrix_world = s.M @ Matrix.Translation(c); bpy.context.scene.collection.objects.link(o); return o
    # 팔작지붕: 휘어 내려오는 앞뒤 면과 옆면, 들린 처마 끝, 기왓골. X·Y는 처마까지의 반길이, h는 높이
    def roof(s, c, X, Y, h, tile='3b4a6b', gable=.62, lift=.32, pitch=.2, tile2='56688f', trim='d9d3c4', amp=.035, wood='8a4a32'):
        T = mat(tile, rough=.55, noise=.5, scale=3, c2=tile2); W = mat(trim); cx, cy, cz = c
        f = lambda t: h*(1-t)**1.0*(.62+.38*(1-t)) # 오목한 물매
        def z(x, y):
            a, b = abs(x)/X, abs(y)/Y; q = f(min(1,b)); up = lift*(a**3*.5+a**2.4*b**2.4*.9+b**4*.12)
            side = f(gable)*1.0 if False else None
            e = max(0,(a-gable)/(1-gable)); hip = f(.45+.55*e)
            return (q if a < gable else min(q, hip)) + up
        nx, ny = 260, 170; V=[]; 
        for i in range(nx+1):
            for j in range(ny+1):
                a, b = 2*i/nx-1, 2*j/ny-1; ex = 1+.05*abs(b)**3; ey = 1+.06*abs(a)**3; x, y = a*X, b*Y; zz = z(x, y); e = max(0,(abs(a)-gable)/(1-gable)); isside = abs(a) >= gable and f(.45+.55*e) < f(min(1,abs(b)))
                p = (y if isside else x)/pitch; zz += amp*(abs(math.cos(math.pi*p))**.6)
                V.append((x*ex, y*ey, zz))
        k = ny+1; F=[(i*k+j,(i+1)*k+j,(i+1)*k+j+1,i*k+j+1) for i in range(nx) for j in range(ny)]
        o = s.add(V, F, T, Matrix.Translation(c), smooth=True); d = o.modifiers.new('s','SOLIDIFY'); d.thickness = .09; d.offset = -1
        # 마루(용마루, 내림마루, 추녀마루)
        ridge = [( -gable*X*1.04 + 2*gable*X*1.04*i/14, 0) for i in range(15)]
        def tube(P, r, m, up=.05):
            for (x1,y1),(x2,y2) in zip(P, P[1:]): s.beam((cx+x1,cy+y1,cz+z(x1,y1)+up),(cx+x2,cy+y2,cz+z(x2,y2)+up), r, m, 6)
        tube(ridge, .085, mat('2b3350'), .1); tube(ridge, .05, W, .19)
        for sx in (-1,1):
            s.ball((cx+sx*gable*X*1.05, cy, cz+z(gable*X*1.04,0)+.24), .11, W, 2)
            for sy in (-1,1):
                tube([(sx*gable*X*.98, sy*Y*t) for t in [0,.12,.24,.36,.45]], .06, mat('2b3350'), .08)
                tube([(sx*X*(gable+(1-gable)*t)*.99, sy*Y*(.45+.55*t)*.99) for t in [i/8 for i in range(9)]], .06, mat('2b3350'), .09)
        # 박공(합각) 삼각 벽
        for sx in (-1,1):
            x = sx*gable*X*1.0; s.add([(x,-Y*.42,f(.45)),(x,Y*.42,f(.45)),(x,0,h*.97)],[(0,1,2)], mat('c98a5a'), Matrix.Translation(c))
        # 서까래
        n = int(2*X/.22)
        for i in range(n+1):
            x = -X*.93+1.86*X*i/n; zz = z(x, Y*.97)-.13
            for sy in (-1,1): s.beam((cx+x, cy+sy*Y*.62, cz+z(x,Y*.62)-.2), (cx+x*1.03, cy+sy*Y*1.02, cz+zz), .045, mat('b8603a'), 6); s.ball((cx+x*1.03, cy+sy*Y*1.03, cz+zz), .05, mat('e8c9a0'), 1)
        return z
    def door(s, c, w, h, lit, rz=0, wood='7a3f2a', bars=3):
        M = Matrix.Translation(c) @ Matrix.Rotation(rz,4,'Z'); p = lambda x,z,y=0: M @ Vector((x,y,z)); q=s.M; s.M = q @ M
        s.box((0,0,h/2),(w,.04,h), mat('ffc56b', glow=lit) if lit else mat('8b8794'))
        m = mat(wood)
        for x in [-w/2, w/2]: s.box((x,-.03,h/2),(.06,.06,h+.06), m)
        for z in [0, h]: s.box((0,-.03,z),(w,.06,.06), m)
        for i in range(1,bars): s.box((-w/2+w*i/bars,-.03,h*.6),(.03,.04,h*.75), m)
        for i in range(1,4): s.box((0,-.03,h*.25+h*.7*i/4),(w,.04,.03), m)
        s.box((0,-.03,h*.12),(w,.05,h*.22), m); s.M = q
    def lantern(s, c, r=.13, on=True, w=22, col='ff9a3c'):
        s.lathe(c, [(-r*1.2,r*.45),(-r*.8,r*.9),(0,r),(r*.8,r*.9),(r*1.2,r*.45)], mat('ffb347' if on else '6b5a63', glow=4.5 if on else 0), 10); s.cyl((c[0],c[1],c[2]+r*1.1), r*.5, .04, mat('2e222f')); s.cyl((c[0],c[1],c[2]-r*1.4), r*.45, .05, mat('2e222f'))
        if on: s.light((c[0],c[1]-.12,c[2]-.25), col, w, .15)
def pine(at, s=1, seed=0, dark='1f4a4a', lite='2f7a63'):
    r = random.Random(seed); k = Kit(at, r.random()*6, s); T = mat('5a3a3c', noise=.6, scale=8, c2='3e2a33'); p = Vector((0,0,0)); P=[p.copy()]
    for i in range(6): p = p+Vector((.16*math.sin(i*1.3+seed), .1*math.cos(i*1.7+seed), .42)); P.append(p.copy())
    for i,(a,b) in enumerate(zip(P,P[1:])): k.beam(a,b,.13-.015*i,T)
    for i in range(7):
        a = i*2.4+seed; z = 1.1+i*.24; d = .72-.07*i; c = Vector((P[-1].x*z/2.6+d*math.cos(a), P[-1].y+d*math.sin(a), z)); k.beam(P[min(5,2+i//2)], c, .045, T)
        for j in range(3): k.ball(c+Vector((r.uniform(-.25,.25), r.uniform(-.25,.25), r.uniform(0,.14))), r.uniform(.32,.46), mat(dark, noise=.35, scale=9, c2=lite), 4, (1,1,.42), .55, i*7+j+seed, 4)
    return k
def bush(at, s=1, seed=0, dark='24514c', lite='3d8a66', flower=None):
    r = random.Random(seed); k = Kit(at, 0, s)
    for j in range(4): k.ball((r.uniform(-.3,.3), r.uniform(-.2,.2), .16+r.uniform(0,.12)), r.uniform(.2,.32), mat(dark, noise=.35, scale=11, c2=lite), 4, (1,1,.8), .5, j+seed, 4)
    if flower:
        for j in range(9): a=r.uniform(3.3,6.1); k.ball((.42*math.cos(a), .32*math.sin(a), .2+r.uniform(0,.3)), .045, mat(flower), 1)
def rock(k, c, r, seed=0, col='6f7590', c2='8d94ad'): return k.ball(c, r, mat(col, noise=.6, scale=5, c2=c2), 2, (1,.85,.7), .5, seed, 1.4)
def cam(loc, look, W, H, lens=None, ortho=None):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); o.location = loc; o.rotation_euler = (Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.collection.objects.link(o); s = bpy.context.scene; s.camera = o
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    else: c.lens = lens; c.sensor_width = 36; c.sensor_fit = 'HORIZONTAL'
    s.render.resolution_x, s.render.resolution_y = W, H; s.render.resolution_percentage = 100; return o
def sun(d, col, e, soft=.05):
    l = bpy.data.lights.new('s','SUN'); l.energy = e; l.color = lin(col)[:3]; l.angle = soft; o = bpy.data.objects.new('s', l); o.rotation_euler = Vector(d).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o
def world(c, e):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes.get('Background'); b.inputs[0].default_value = lin(c); b.inputs[1].default_value = e
def render(out, spp=48, clear=True, bounces=4):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.max_bounces = bounces; s.cycles.pixel_filter_type = 'BOX'; s.cycles.filter_width = .01; s.render.film_transparent = clear; s.cycles.use_adaptive_sampling = True
    s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('T','4')); s.render.filepath = out; bpy.ops.render.render(write_still=True)
def depth(out):
    """깊이와 물체 번호를 담은 그림(색 관리 없음, 칸 가운데 한 번만 본다)"""
    s = bpy.context.scene; m = bpy.data.materials.new('dz'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); c = t.nodes.new('ShaderNodeCameraData'); i = t.nodes.new('ShaderNodeObjectInfo'); k = t.nodes.new('ShaderNodeCombineColor')
    t.links.new(c.outputs['View Z Depth'], k.inputs[0]); t.links.new(i.outputs['Object Index'], k.inputs[1]); t.links.new(k.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], o.inputs[0])
    v = bpy.context.view_layer; v.material_override = m; q = (s.cycles.samples, s.cycles.use_denoising, s.view_settings.view_transform, s.render.film_transparent); s.cycles.samples = 1; s.cycles.use_denoising = False; s.view_settings.view_transform = 'Raw'; s.render.film_transparent = True
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.filepath = out; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(out); W, H = im.size; a = np.array(im.pixels[:], np.float32).reshape(H, W, 4)[::-1]; v.material_override = None; s.cycles.samples, s.cycles.use_denoising, s.view_settings.view_transform, s.render.film_transparent = q
    z = np.where(a[...,3] > .5, a[...,0], np.inf); return z, a[...,1].round().astype(int)
