# 마을을 한 번만 짓고, 집마다 단계마다 그 둘레만 다시 그린다. 결과는 vr/
import sys, time, json, village as V; from kit import *; import kit
from bpy_extras.object_utils import world_to_camera_view as wv
W,Hh,Z=440,760,18.5; os.makedirs('vr',exist_ok=True)
reset(); V.land(); V.scenery(); V.kiln(Kit((.3,-1.0,0),0,1.12)); world('33479a',.72); sun((-.62,.62,-.95),'cfdcff',3.7,.05); sun((.9,-.1,-.45),'a06ad8',.5)
p=math.radians(31); look=Vector((0,11.6,2.0)); c=cam(look-Vector((0,math.cos(p),-math.sin(p)))*40, look, W, Hh, ortho=Hh/Z); sc=bpy.context.scene
bpy.context.view_layer.update() # 카메라 자리를 먼저 반영한다
pt=lambda x,y,z=None:(lambda q:[round(q.x*W),round((1-q.y)*Hh)])(wv(sc,c,Vector((x,y,V.ground(x,y) if z is None else z))))
json.dump({'spot':[pt(*q) for q in V.SPOT],'kiln':pt(.3,-1.0),'way':[pt(*q) for q in V.way(40)]},open('vr/spots.json','w'))
def put(i,s): n=set(sc.objects); V.house(i,s); return [o for o in sc.objects if o not in n]
def drop(L):
    for o in L: bpy.data.objects.remove(o,do_unlink=True)
def shot(name,box=None):
    t=time.time(); sc.render.use_border=bool(box); sc.render.use_crop_to_border=False
    if box: x0,y0,x1,y1=box; sc.render.border_min_x,sc.render.border_max_x,sc.render.border_min_y,sc.render.border_max_y=x0/W,x1/W,1-y1/Hh,1-y0/Hh
    f=os.path.abspath('vr/'+name); render(f+'.png',72); np.save(f+'.npy',depth(f+'.exr')[0]); print(name,'sec',round(time.time()-t,1),flush=True)
P=[put(i,0) for i in range(6)]; which=sys.argv[1]
if which=='base': shot('base')
else:
    for i in map(int,which):
        x,y=pt(*V.SPOT[i]); box=[max(0,x-92),max(0,y-112),min(W,x+92),min(Hh,y+62)]
        for s in (1,2,3,4): drop(P[i]); P[i]=put(i,s); shot(f'{i}{s}',box); json.dump(box,open(f'vr/{i}.json','w'))
        drop(P[i]); P[i]=put(i,0)
if which=='base':
    for i in range(6): drop(P[i]); P[i]=put(i,4)
    shot('all')
