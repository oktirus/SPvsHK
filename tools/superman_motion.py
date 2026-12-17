"""Run in background Blender 5.2 with --factory-startup -P, then -- OUTPUT_DIR."""
import bpy as b, math, numpy as np, os, sys
from mathutils import Vector
from pathlib import Path
assert b.app.background
tmp=Path(sys.argv[sys.argv.index('--')+1]).resolve()
tmp.mkdir(exist_ok=True,parents=True)
glb=Path(__file__).resolve().parents[1]/'3Dmodels'/'20261213084513_bce6df6e.glb'
b.ops.wm.read_factory_settings(use_empty=True)
b.ops.import_scene.gltf(filepath=str(glb))
s=b.context.scene
o=b.context.object
b.ops.object.transform_apply(location=True,rotation=True,scale=True)
m=o.data
cam=b.data.cameras.new('Side')
c=b.data.objects.new('Side',cam)
s.collection.objects.link(c)
s.camera=c
cam.type='ORTHO'
cam.ortho_scale=1.38
def angle(a):
    c.location=(3*math.sin(a),-3*math.cos(a),.55)
    c.rotation_euler=(Vector((0,0,.55))-c.location).to_track_quat('-Z','Y').to_euler()
s.render.engine='BLENDER_WORKBENCH'
s.display.shading.color_type='TEXTURE'
s.display.shading.light='STUDIO'
s.display.render_aa='8'
s.view_settings.view_transform='Standard'
s.render.film_transparent=True
s.render.resolution_x=s.render.resolution_y=512
s.render.resolution_percentage=100
for node in o.active_material.node_tree.nodes:
    if node.type=='TEX_IMAGE' and node.image.colorspace_settings.name=='sRGB':
        o.active_material.node_tree.nodes.active=node
def render(name):
    s.render.filepath=os.path.join(tmp,'svh13-'+name+'.png')
    b.ops.render.render(write_still=True)
from math import sin,cos,pi
angle(-1.15)
s.view_settings.exposure=1.35
if m.has_custom_normals:
    b.ops.mesh.customdata_custom_splitnormals_clear()
v=np.empty(len(m.vertices)*3,'f')
m.vertices.foreach_get('co',v)
scale=np.array([100,-100,100],'f')
p=v.reshape(-1,3)*scale
x,y,z=p.T
a=abs(x)
def smooth(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)
def ramp(l,h,t):return smooth((t-l)/(h-l))
indices=np.empty(len(m.edges)*2,np.int32)
m.edges.foreach_get('vertices',indices)
_,weld=np.unique(p.view('V12').ravel(),return_inverse=True)
def components(valid):
    i,j=weld[indices].reshape(-1,2).T
    ok=valid[indices].reshape(-1,2).all(axis=1)
    i,j=i[ok],j[ok]
    group=np.arange(len(p))
    while len(i):
        np.minimum.at(group,np.maximum(i,j),np.minimum(i,j))
        for _ in range(5): group=group[group]
        i,j=group[i],group[j]
        ok=i!=j
        i,j=i[ok],j[ok]
    return group[weld]
g=components(z<76)
labels=np.argsort(np.bincount(g))[-4:]
cape=(g==labels[-1])|((z>=76)&(y<0)&(z<88))
arm=np.isin(g,labels[:2])|((z>=76)&(z<94)&(a>11+(x>0)*1.7)&~cape)
# Diffuse boundary weights along mesh edges.
e=np.empty(len(m.edges)*2,np.int32)
m.edges.foreach_get('vertices',e)
i,j=e.reshape(-1,2).T
def soften(w):
    w=w.astype('f')
    for _ in range(12):
        d=w[i]!=w[j]
        l=np.concatenate((i[d],j[d]))
        r=np.concatenate((j[d],i[d]))
        w+=np.bincount(l,w[r]-w[l],len(w)).astype('f')*.095
        np.clip(w,0,1,out=w)
    return w
arm=soften(arm)
# Feather shoulders over a wider area than the sleeve.
lateral=a-np.where(x>0,2.5,0)
arm+=(ramp(8,16,lateral)-arm)*ramp(74,80,z)
arm*=ramp(95,86,z)*ramp(-1,2,y)
cape=soften(cape)*ramp(76,57,z)
leg=(1-cape)*(1-arm)*ramp(62,49,z)
head=ramp(91,98,z)
def X(t):
    c,h=cos(t),sin(t)
    return np.array([[1,0,0],[0,c,-h],[0,h,c]],'f')
def Z(t):
    c,h=cos(t),sin(t)
    return np.array([[c,-h,0],[h,c,0],[0,0,1]],'f')
def mix(u,w,f):return u+(w-u)*f[:,None]
def V(*args):return np.array(args,'f')
def pose(t,walk=0,jab=0):
    breath=sin(t)
    lift=walk*(1-cos(2*t))*.65
    base=V(0,5,56)
    root=base+V(0,2*jab,-4+.65*breath+lift)
    rot=Z(.27+.39*jab+.055*walk*sin(t))@X(-.06-.08*jab)
    def chest(points):return (points-base)@rot.T+root
    q=mix(p-base+root,chest(p),ramp(53,81,z))
    neck=V(0,6,94)
    q=mix(q,(p-neck)@X(.08).T+chest(neck),head)
    drop=(88-z)/80
    cloth=p.copy()
    cloth[:,1]-=drop*(14+6*walk+4*np.sin(t-5*drop)+6*jab)
    cloth[:,2]+=drop*(3+2*np.cos(t-5*drop))
    q=mix(q,cloth,cape)
    for side in [-1,1]:
        mask=(arm>0)&(x*side>=0)
        lead=side>0
        shoulder=V(16 if lead else -13,5,87)
        elbow=V(19 if lead else -15,7,76)
        hit=jab if lead else 0
        upper=X((.54 if lead else .27)+.09*breath+hit*.83+.08*walk*side*cos(t))
        fore=Z(side*(.21-.09*hit))@X((2.17 if lead else 2.28)-.96*hit+.05*breath)
        h=chest(shoulder)
        k=upper@(elbow-shoulder)+h
        pts=p[mask].copy()
        fingers=ramp(60,52,pts[:,2])
        pts[:,2]+=fingers*2.6
        pts[:,0]-=side*fingers*1.0
        u=(pts-shoulder)@upper.T+h
        w=(pts-elbow)@fore.T+k
        q[mask]=mix(q[mask],mix(u,w,ramp(80,72,z[mask])),arm[mask])
        mask=(leg>0)&(x*side>=0)
        hip=V(side*6,5,56)
        knee=V(side*7,6,35)
        foot=V(side*8,3,7)
        stride=side*(16+walk*(7*cos(t)-1))
        rise=walk*max(0,-side*sin(t))*4
        target=V(side*10,3+stride,7+rise)
        h=hip-base+root
        dy,dz=(target-h)[1:]
        length=math.hypot(dy,dz)
        bend=math.acos(np.clip((length**2+21**2-28**2)/(42*length),-1,1))
        thigh=X(math.atan2(dy,-dz)+bend-.048)
        k=thigh@(knee-hip)+h
        shin=X(math.atan2(target[1]-k[1],k[2]-target[2])+.107)
        pts=p[mask]
        u=(pts-hip)@thigh.T+h
        w=(pts-knee)@shin.T+k
        shoe=(pts-foot)@Z(.18 if not lead else -.08).T+target
        part=mix(mix(u,w,ramp(40,30,z[mask])),shoe,ramp(15,6,z[mask]))
        q[mask]=mix(q[mask],part,leg[mask])
    m.vertices.foreach_set('co',(q/scale).ravel())
    m.update()
    o.update_tag()

# 60 Hz simulation. Hold each idle sample 4 ticks and each step sample 2.
for n in range(24):
    pose(2*pi*n/24)
    render(str(n))
for n in range(26):
    pose(2*pi*n/26,1)
    render(str(n+24))
for n,f in enumerate([0,-.045,.12,.55,.94,1,.98,.88,.7,.48,.29,.13,.04,0]):
    pose(0,0,f)
    render(str(n+50))
