"""Run in background Blender 5.2 with --factory-startup -P, then -- OUTPUT_DIR."""
import bpy as b, math, numpy as np, os, sys
from mathutils import Matrix
from mathutils import Vector
from pathlib import Path
assert b.app.background
tmp=Path(sys.argv[sys.argv.index('--')+1]).resolve()
tmp.mkdir(exist_ok=True,parents=True)
proof_only='--proof' in sys.argv[sys.argv.index('--')+2:]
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
    s.render.filepath=os.path.join(tmp,'rig-'+name+'.png')
    b.ops.render.render(write_still=True)
from math import sin,cos,pi
angle(-1.15)
s.view_settings.exposure=1.55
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
reference_arm=(arm+(ramp(8,16,lateral)-arm)*ramp(74,80,z))*ramp(95,86,z)*ramp(-1,2,y)
arm+=(ramp(8,15.5,lateral)-arm)*ramp(74,81,z)
arm*=ramp(94,85,z)*ramp(-2,1,y)
cape=soften(cape)*ramp(76,55,z)

# Coordinates follow the source mesh in hundredths of a unit, +Y forward.
def vec(*args): return np.array(args, float)
def X(t): return np.array([[1,0,0],[0,cos(t),-sin(t)],[0,sin(t),cos(t)]])
def Y(t): return np.array([[cos(t),0,sin(t)],[0,1,0],[-sin(t),0,cos(t)]])
def Z(t): return np.array([[cos(t),-sin(t),0],[sin(t),cos(t),0],[0,0,1]])

I=np.eye(3)
bones={}
total=np.zeros(len(p),'f')
def bone(name,h,t,parent=None,w=None):
    bones[name]=(h,t,parent)
    if w is None: return
    group=o.vertex_groups.new(name=name)
    ids=np.flatnonzero(w>.001)
    # Batch equal weights to avoid millions of individual Blender updates.
    vals=np.rint(w[ids]*512).astype(np.int16)
    order=vals.argsort(kind='stable')
    levels,starts=np.unique(vals[order],return_index=True)
    ids=ids[order]
    assert len(ids),name
    for value,part in zip(levels,np.split(ids,starts[1:])):
        group.add(part.tolist(),float(value)/512,'REPLACE')
        total[part]+=value/512

hip=vec(0,5,56)
chest=vec(0,5,74)
neck=vec(0,6,93)
head=vec(0,6,98)
leg=(g!=labels[-1])*(1-arm)*ramp(61,49,z)
body=1-cape-leg-arm
waist=ramp(54,65,z)
ribs=ramp(64,78,z)
collar=ramp(91,96,z)
jaw=ramp(95,99,z)
clav=body*ramp(79,88,z)*ramp(95,90,z)*ramp(4,13,a)*ramp(-2,3,y)
bone('root',vec(0,0,0),vec(0,0,5))
bone('pelvis',hip,vec(0,5,62),'root',body*(1-waist))
bone('spine',vec(0,5,62),chest,'pelvis',body*waist*(1-ribs))
bone('chest',chest,neck,'spine',body*ribs*(1-collar)-clav)
bone('neck',neck,head,'chest',body*collar*(1-jaw))
bone('head',head,vec(0,6,111),'neck',body*collar*jaw)
digits=['index','middle','ring','little']
for sign,suffix in [(-1,'.R'),(1,'.L')]:
    left=sign>0
    half=(x>=0) if left else (x<0)
    h=vec(sign*6,5,56)
    knee=vec(sign*7,6,35)
    ankle=vec(sign*8,3,7)
    ball=vec(sign*9,9,2)
    calf=ramp(41,30,z)
    boot=ramp(15,6,z)
    toes=ramp(8,13,y)
    w=leg*half
    bone('thigh'+suffix,h,knee,'pelvis',w*(1-calf))
    bone('shin'+suffix,knee,ankle,'thigh'+suffix,w*calf*(1-boot))
    bone('foot'+suffix,ankle,ball,'shin'+suffix,w*boot*(1-toes))
    bone('toes'+suffix,ball,ball+vec(0,4,0),'foot'+suffix,w*boot*toes)
    shoulder=vec(15.8 if left else -13.3,5,85.8)
    elbow=vec(19 if left else -15,6,75)
    wrist=vec(20 if left else -15.5,11.8,60.7)
    fore=ramp(79,71,z)
    palm=ramp(63,59,z)
    w=arm*half
    bone('clavicle'+suffix,vec(sign*3,5,89),shoulder,'chest',clav*half)
    bone('upper_arm'+suffix,shoulder,elbow,'clavicle'+suffix,w*(1-fore))
    bone('forearm'+suffix,elbow,wrist,'upper_arm'+suffix,w*fore*(1-palm))
    w=w*fore*palm
    thumb=ramp(12.8,14.8,y)*ramp(19 if left else 14.5,17 if left else 12,a)*ramp(60,57,z)*ramp(52.8,54.5,z)
    knuckle=56 if left else 56.7
    fingers=ramp(knuckle+1,knuckle-1,z)*(1-thumb)
    bone('hand'+suffix,wrist,wrist-vec(0,0,4.5),'forearm'+suffix,w*(1-thumb-fingers))
    def chain(key,start,end,weights,phases):
        parent='hand'+suffix
        for i in range(3):
            name=key+str(i+1)+suffix
            bone(name,start+(end-start)*i/3,start+(end-start)*(i+1)/3,parent,
                 weights*(phases[i]-phases[i+1]))
            parent=name
    th=vec(18 if left else -13,14,58)
    chain('thumb',th,th+vec(-sign*2,0,-4),w*thumb,[1,ramp(58,56,z),ramp(56,54,z),0])
    row=(14.5-y)/1.42
    for d,key in enumerate(digits):
        f=np.maximum(0,1-abs(np.clip(row,0,3)-d))
        start=vec(20 if left else -15,14.5-d*1.42,knuckle)
        fold=(knuckle-z)+.35*np.maximum(0,abs(start[0])-a)
        chain(key,start,start+vec(-sign*2,0,-4),w*fingers*f,
              [1,ramp(1,2.4,fold),ramp(2.6,3.7,fold),0])

# Grid skinning preserves the detailed folds of the original cape.
rows,cols=9,5
grid=np.empty((rows,cols,3))
u=np.clip((76-z)/66,0,1)
vcoord=np.clip(.5+x/(2*(17+14*u**2)),0,1)
for r in range(rows):
    for k in range(cols):
        f=r/(rows-1)
        pt=vec((k/2-1)*(17+14*f*f),-4-10*f,76-66*f)
        grid[r,k]=pt
        w=cape*np.maximum(0,1-abs(u*(rows-1)-r))*np.maximum(0,1-abs(vcoord*(cols-1)-k))
        bone(f'cape.{r}.{k}',pt,pt-vec(0,0,3),'chest' if not r else f'cape.{r-1}.{k}',w)
print('weight range',total.min(),total.max(),flush=True)
assert np.max(abs(total-1))<.015
# Local corrective for the partially curled fingertips of the scanned mesh.
o.shape_key_add(name='Basis')
curl=o.shape_key_add(name='Fingertip tuck')
corrected=p.copy()
tip=arm*ramp(55.8,51.7,z)
corrected[:,2]+=1.6*tip
corrected[:,0]+=.55*tip*np.sign(x)
curl.data.foreach_set('co',(corrected/scale).ravel())
curl.value=1
data=b.data.armatures.new('Superman')
rig=b.data.objects.new('Superman rig',data)
s.collection.objects.link(rig)
o.parent=rig
mod=o.modifiers.new('Skin','ARMATURE')
mod.object=rig
mod.use_deform_preserve_volume=True
b.ops.object.select_all(action='DESELECT')
rig.select_set(True)
b.context.view_layer.objects.active=rig
b.ops.object.mode_set(mode='EDIT')
for name,(h,t,parent) in bones.items():
    eb=data.edit_bones.new(name)
    eb.head=h/scale
    eb.tail=t/scale
    if parent:
        eb.parent=data.edit_bones[parent]
        eb.use_connect=bool(np.linalg.norm(bones[parent][1]-h)<.0001)
    else: eb.use_deform=False
b.ops.object.mode_set(mode='OBJECT')
for group,prefix in [('Cape','cape.'),('Fingers',tuple(digits+['thumb'])),('Body',None)]:
    coll=data.collections.new(group)
    for bn in data.bones:
        if (prefix and bn.name.startswith(prefix)) or (not prefix and not bn.collections):
            coll.assign(bn)
data.display_type='STICK'
rig.show_in_front=True
rest={n:data.bones[n].matrix_local.copy() for n in bones}
s.render.fps=60
s.frame_start=1
s.frame_end=192

jab_curve=[0,-.07,.09,.54,.94,1,.985,.90,.74,.53,.32,.16,.05,0]
def motion(frame):
    tick=(frame-1)%192
    t=tick*2*pi/96
    walk=ramp(42,56,tick)*ramp(146,134,tick)
    step=(tick-46)*2*pi/44
    j=jab_curve[tick-152] if 152<=tick<166 else 0
    bth=sin(t)
    lift=.56*bth+walk*(.5-.8*cos(step*2))
    root=vec(.7*walk*sin(step),2.5*j,-4.7+lift)
    turn=.26+.31*j+.065*walk*sin(step)
    lean=-.07-.065*j
    torso=Z(turn)@X(lean)
    # Absolute rotations, with each child anchored to its parent's posed joint.
    pose={}
    def put(name,rot,pos=None):
        h,_,parent=bones[name]
        if pos is None:
            pr,ph=pose[parent]
            pos=ph+pr@(h-bones[parent][0])
        pose[name]=(rot,pos)
    put('root',I,root)
    put('pelvis',Z(.1+.035*j))
    put('spine',Z(turn*.65)@X(lean*.7))
    put('chest',torso)
    put('neck',Z(.11)@X(.035))
    put('head',Z(.025)@X(.14+.06*j))
    for side,suf in [(-1,'.R'),(1,'.L')]:
        lead=side==1
        hit=j if lead else 0
        swing=.055*bth+.065*walk*side*sin(step)
        put('clavicle'+suf,torso@Z(.16*hit)@Y(-side*(.045+.08*hit)))
        put('upper_arm'+suf,Z(side*(.05+.08*hit))@X((.52 if lead else .32)+swing+.87*hit))
        fore=Z(side*(.31-.15*hit))@X((2.13 if lead else 2.26)+swing*.6-.91*hit)
        put('forearm'+suf,fore)
        hand=Z(side*(.21-.09*hit))@X((2.43 if lead else 2.57)+swing*.55-.68*hit)@Z(side*1.43*hit)
        put('hand'+suf,hand)
        for key in digits+['thumb']:
            for idx,angle in enumerate([.61,.98,1.24] if key!='thumb' else [.16,.27,.4]):
                put(key+str(idx+1)+suf,hand@(Y(side*angle) if key!='thumb' else X(-angle*2.3)@Y(-side*angle*1.25)))
        # Analytic triangle solution keeps both boot soles at the same height.
        a1,a2,_=bones['thigh'+suf]
        a3=bones['foot'+suf][0]
        put('thigh'+suf,I)
        h=pose['thigh'+suf][1]
        target=vec(side*8,3+side*(16+walk*(6*cos(step)-2)),7+walk*max(0,-side*sin(step))**2*4)
        d=target-h
        def pitch(v): return math.atan2(v[1],-v[2])
        def length(v): return math.hypot(v[1],v[2])
        l1,l2,dist=length(a2-a1),length(a3-a2),length(d)
        bend=math.acos(np.clip((dist**2+l1**2-l2**2)/(2*dist*l1),-1,1))
        thigh=X(pitch(d)+bend-pitch(a2-a1))
        put('thigh'+suf,thigh)
        knee=h+thigh@(a2-a1)
        put('shin'+suf,X(pitch(target-knee)-pitch(a3-a2)))
        put('foot'+suf,Z(-.09 if lead else .38))
        put('toes'+suf,Z(-.09 if lead else .38))
    return pose,walk

# Verlet integration, pinned yoke, edge/shear/bending constraints and leg proxies.
ids=np.arange(rows*cols).reshape(rows,cols)
edges=[]
for dr,dk,stiff in [(1,0,.92),(0,1,.88),(1,1,.55),(1,-1,.55),(2,0,.22),(0,2,.18)]:
    for r,k in np.ndindex(rows,cols):
        if r+dr<rows and 0<=k+dk<cols:
            edges.append((ids[r,k],ids[r+dr,k+dk],stiff))
ii,jj,ks=np.array(edges).T
ii,jj=ii.astype(int),jj.astype(int)
flat=grid.reshape(-1,3)
dist0=np.linalg.norm(flat[ii]-flat[jj],axis=1)
def simulate():
    q=flat.copy()
    old=q.copy()
    for f in range(-191,217):
        pose,walk=motion(f)
        rot,origin=pose['chest']
        pins=(grid[0]-chest)@(Z(.45*math.atan2(rot[1,0],rot[0,0]))).T+origin
        # Limit yoke twist to keep the lower fabric clear of the waist.
        time=2*pi*(f-1)/192
        gust=84*sin(3*time)+53*sin(5*time)
        for sub in range(2):
            acc=vec(24*cos(time*2),-246-gust-135*walk,-510)
            q,old=q+.976*(q-old)+acc/120**2,q
            for _ in range(10):
                q[:cols]=pins
                diff=q[jj]-q[ii]
                corr=diff*(ks*.24*(1-dist0/np.maximum(.001,np.linalg.norm(diff,axis=1))))[:,None]
                np.add.at(q,ii,corr)
                np.add.at(q,jj,-corr)
                for suf in ['.R','.L']:
                    for name,radius in [('thigh',8),('shin',6)]:
                        n=name+suf
                        mat,a=pose[n]
                        line=mat@(bones[n][1]-bones[n][0])
                        closest=a+np.clip((q-a)@line/(line@line),0,1)[:,None]*line
                        dx=q-closest
                        clearance=radius**2-dx[:,0]**2-dx[:,2]**2
                        valid=clearance>0
                        q[valid,1]=np.minimum(q[valid,1],closest[valid,1]-np.sqrt(clearance[valid]))
                q[:,2]=np.maximum(q[:,2],1)
            q[:cols]=pins
        if f>0:
            for r,k in np.ndindex(rows,cols):
                pose[f'cape.{r}.{k}']=(I,q[ids[r,k]].copy())
            yield f,pose

flip=np.diag([1,-1,1])
def key(f,pose):
    absolute={}
    for name,(rot,h) in pose.items():
        mat=Matrix(flip@rot@flip).to_4x4()
        mat.translation=Vector((h-rot@bones[name][0])/scale)
        absolute[name]=mat
        parent=bones[name][2]
        local=absolute[parent].inverted()@mat if parent else mat
        pb=rig.pose.bones[name]
        prev=pb.rotation_quaternion.copy()
        pb.matrix_basis=rest[name].inverted()@local@rest[name]
        if pb.rotation_quaternion.dot(prev)<0:
            pb.rotation_quaternion.negate()
        if name.startswith('cape.') or name=='root':
            pb.keyframe_insert(data_path='location',frame=f,group=name)
        if not name.startswith('cape.') or name.startswith('cape.0.'):
            pb.keyframe_insert(data_path='rotation_quaternion',frame=f,group=name)

samples=dict(simulate())
for f in range(1,193):
    pose=samples[f]
    # Blend the extra simulated tail through the first 24 ticks of the loop.
    if f<=24:
        for name,(rot,point) in pose.items():
            if name.startswith('cape.'):
                point+=(samples[f+192][name][1]-point)*ramp(24,1,f)
    key(f,pose)
key(193,samples[1])

def correct_jab_shoulder():
    # Match the approved upper-arm contour at extension. Fade out through
    # the chest, back of the collar and elbow so the skeleton still drives them.
    s.frame_set(158)
    mask=(x>7)&(z>70)&(z<97)&(g!=labels[-1])
    x0,y0,z0=p[mask].T
    pts=p[mask]
    pelvis=vec(0,5,56)
    turn=Z(.66)@X(-.14)
    torso=(pts-pelvis)@turn.T+pelvis+vec(0,2,-4)
    shoulder=vec(16,5,87)
    elbow=vec(19,7,76)
    upper=X(1.37)
    fore=Z(.12)@X(1.21)
    joint=(shoulder-pelvis)@turn.T+pelvis+vec(0,2,-4)
    upper_pts=(pts-shoulder)@upper.T+joint
    elbow_pos=upper@(elbow-shoulder)+joint
    fore_pts=(pts-elbow)@fore.T+elbow_pos
    limb=upper_pts+(fore_pts-upper_pts)*ramp(80,72,z0)[:,None]
    target=torso+(limb-torso)*reference_arm[mask,None]
    fade=ramp(7,13,x0)*ramp(70,76,z0)*ramp(96,89,z0)*ramp(-4,-.5,y0)

    def evaluated_positions():
        b.context.view_layer.update()
        evaluated=o.evaluated_get(b.context.evaluated_depsgraph_get())
        coordinates=np.empty(len(p)*3,'f')
        evaluated.data.vertices.foreach_get('co',coordinates)
        return coordinates.reshape(-1,3)[mask]

    baseline=evaluated_positions()
    shape=o.shape_key_add(name='Jab shoulder')
    shape.value=1
    rest_positions=p/scale
    # Each vertex has an affine skin transform. Probe its three axes to
    # map the desired change in posed space back to a local shape key.
    axes=[]
    for axis in range(3):
        offset=rest_positions.copy()
        offset[mask,axis]+=.01
        shape.data.foreach_set('co',offset.ravel())
        o.data.update()
        axes.append((evaluated_positions()-baseline)/.01)
    local_change=np.linalg.solve(np.stack(axes,axis=-1),(target/scale-baseline)[...,None])[...,0]
    rest_positions[mask]+=local_change*fade[:,None]
    shape.data.foreach_set('co',rest_positions.ravel())
    o.data.update()
    for frame,amount in [(1,0),*enumerate(jab_curve,153),(193,0)]:
        shape.value=float(np.clip(amount,0,1))
        shape.keyframe_insert(data_path='value',frame=frame)

correct_jab_shoulder()
rig.animation_data.action.name='Guard - Footwork - Jab'
for label,f in [('Guard',1),('Step',47),('Jab',153),('Contact',157),('Recover',160)]:
    s.timeline_markers.new(label,frame=f)
s.frame_set(1)
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='TEXTURE'
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=13
b.ops.file.pack_all()
print('BONES',len(bones),'textures',sum(bool(i.packed_file) for i in b.data.images),flush=True)
b.context.preferences.filepaths.save_version=0
if not proof_only:
    b.ops.wm.save_as_mainfile(filepath=str(tmp/'Superman-Rig.blend'),compress=True)
for f in ([1,155,157,158,160,163] if proof_only else range(1,193)):
    s.frame_set(f)
    render(str(f))
