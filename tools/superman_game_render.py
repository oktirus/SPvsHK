"""Blender background entry point. Pass -- SHOT_LIST OUTPUT_DIRECTORY [--proof]."""
import bpy
import numpy as np
from mathutils import Vector, Quaternion, Matrix
from math import floor, pi, radians, sin, sqrt
import json
from pathlib import Path
import sys

shot_list, output_dir, *flags = sys.argv[sys.argv.index('--')+1:]
output_dir = Path(output_dir)
output_dir.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root / '3Dmodels/Superman-Rig.blend'))
shots = json.loads(Path(shot_list).read_text())
scene = bpy.context.scene
rig = bpy.data.objects['Superman rig']
mesh = rig.children[0]
camera = scene.camera
bpy.context.view_layer.update()
right = camera.matrix_world.to_3x3().col[0].normalized()
depth = camera.matrix_world.to_3x3().col[2].normalized()
up = Vector((0, 0, 1))
scene.render.resolution_x = scene.render.resolution_y = 384
camera.data.ortho_scale = 1.80
camera.location.z = .60
origin = (192, 320)
unit = 4 * camera.data.ortho_scale / 384
scene.display.render_aa = '5'
scene.view_settings.exposure += .10

def position(x, y, z):
    return right*x + depth*y + up*z

def rotate(axis, degrees):
    return Quaternion(axis, radians(degrees)).to_matrix().to_4x4()

def translate(delta):
    return Matrix.Translation(delta)

def rotated(matrix, rotation, at=None):
    result = rotation @ matrix
    result.translation = matrix.translation if at is None else at
    return result

rest = {b.name:b.bone.matrix_local.copy() for b in rig.pose.bones}
finger_tuck = mesh.data.shape_keys.key_blocks['Fingertip tuck']
jab_shoulder = mesh.data.shape_keys.key_blocks['Jab shoulder']

# Evaluate the original actions once. Reattaching an action mid-render can
# leave procedural matrices in the dependency graph, especially on the cape.
source_poses = {}
for frame in sorted(set(range(1,43)) | {s['source'] for s in shots['frames'] if 'source' in s}):
    scene.frame_set(floor(frame), subframe=frame-floor(frame))
    bpy.context.view_layer.update()
    source_poses[frame] = ({bone.name: bone.matrix.copy() for bone in rig.pose.bones}, jab_shoulder.value)
neutral = source_poses[1][0]
rig.animation_data_clear()
mesh.data.shape_keys.animation_data_clear()
bpy.context.view_layer.update()

vertices = np.empty(len(mesh.data.vertices)*3,dtype=np.float32)
mesh.data.vertices.foreach_get('co', vertices)
sole_vertices = vertices[2::3] < .035
front_body_vertices = vertices[1::3] < .012

def bone_direction(matrix):
    return matrix.to_3x3().col[1].normalized()

def limbs(mats, keys, target, pole, tip_rotation):
    upper, lower, tip = keys
    start = mats[upper].translation
    # Use the joint-to-joint lengths since the mesh has slightly bent rest limbs.
    a = (rest[lower].translation-rest[upper].translation).length
    b = (rest[tip].translation-rest[lower].translation).length
    direct = (target-start).normalized()
    distance = max(abs(a-b)+.001, min((target-start).length, (a+b)*.994))
    projected = (a*a-b*b+distance*distance)/(2*distance)
    along = pole-start
    bend = (along-direct*along.dot(direct)).normalized()
    if bend.length_squared < .001:
        bend = direct.cross(depth).normalized()
    elbow = start + direct*projected + bend*sqrt(max(0, a*a-projected*projected))
    end = start+direct*distance
    for name, tail, head in [(upper, elbow, start), (lower, end, elbow)]:
        aimed = (tail-head).normalized()
        reference = bone_direction(mats[name])
        correction = reference.rotation_difference(aimed).to_matrix().to_4x4()
        mats[name] = rotated(mats[name], correction, head)
    mats[tip] = tip_rotation.copy()
    mats[tip].translation = end

def game_pose(sample, idle_mats):
    pose, joints = sample['pose'], sample['joints']
    turn = sample.get('turn', 0)
    lean = pose['lean'] - 6
    hips = neutral['pelvis'].translation
    target_hips = position(pose['hip'][0]*unit, hips.dot(depth), pose['hip'][1]*unit+.025)
    roll = pose['rot']
    tilt = translate(target_hips) @ rotate(depth, -roll) @ translate(-target_hips)
    pelvis_shift = target_hips-hips
    body_turn = rotate(up, turn*58)
    torso_bend = rotate(depth, -lean*.82) @ body_turn
    spine = translate(target_hips) @ torso_bend @ translate(-hips)
    mats = {}
    for name, mat in neutral.items():
        torso = not name.startswith(('root','pelvis','thigh','shin','foot','toes'))
        mats[name] = (spine if torso else translate(pelvis_shift)) @ mat
    mats['head'] = rotated(mats['head'], rotate(depth, -pose['hd']*.84))
    for suffix, end in [('.L','F'),('.R','B')]:
        side = 1 if end == 'F' else -1
        hand = neutral['hand'+suffix]
        foot = neutral['foot'+suffix]
        wrist = pose['h'+end]
        arm_depth = hand.translation.dot(depth)
        arm_depth += side*.024 + turn*.03 + sample.get('armDepth'+end,0)
        aim = position((wrist[0]-1.5)*unit, arm_depth, (wrist[1]-1.1)*unit)
        support = sample.get('support',0)
        if end=='B' and support:
            palm_on_floor = position(target_hips.dot(right)-.28,arm_depth,.035)
            aim = aim.lerp(tilt.inverted() @ palm_on_floor,support)
        jx, jy = joints['el'+end]
        pole = position(jx*unit, arm_depth+side*.085, jy*unit-.06)
        arm_keys = tuple(name+suffix for name in ('upper_arm','forearm','hand'))
        reach = sample.get('reach'+end,0)
        if reach:
            # Rotate the clavicle toward the strike and carry its shoulder joint.
            clavicle = 'clavicle'+suffix
            anchor = mats[clavicle].translation
            shoulder = mats[arm_keys[0]].translation
            turn_to_target = (shoulder-anchor).rotation_difference(shoulder-anchor+right*reach)
            advance = translate(anchor) @ turn_to_target.to_matrix().to_4x4() @ translate(-anchor)
            mats[clavicle] = advance @ mats[clavicle]
            mats[arm_keys[0]] = advance @ mats[arm_keys[0]]
        reference_wrist = neutral[arm_keys[1]].inverted() @ hand
        limbs(mats, arm_keys, aim, pole, hand)
        wrist_rotation = mats[arm_keys[1]] @ reference_wrist
        wrist_rotation.translation = mats['hand'+suffix].translation
        mats['hand'+suffix] = wrist_rotation
        for bone in rig.pose.bones:
            if bone.name.startswith(('thumb','index','middle','ring','little')) and bone.name.endswith(suffix):
                relative = hand.inverted() @ neutral[bone.name]
                curl = sample.get('curl', 1)
                if curl < 1:
                    rest_relative = rest['hand'+suffix].inverted() @ rest[bone.name]
                    if not bone.name.startswith('thumb'):
                        # Straighten the curved fingertips of the source scan
                        # about each knuckle, then fan them out for the grab.
                        digit = next(i for i, key in enumerate(('index','middle','ring','little'))
                                     if bone.name.startswith(key))
                        hinge = rest[bone.name[:-3]+'1'+suffix].translation
                        opening = rotate((0,1,0), -side*30) @ rotate((1,0,0), (digit-1.5)*9)
                        spread = translate(hinge) @ opening @ translate(-hinge)
                        rest_relative = rest['hand'+suffix].inverted() @ spread @ rest[bone.name]
                    relative = relative.lerp(rest_relative, 1-curl)
                mats[bone.name] = wrist_rotation @ relative

        fx, fy = pose['f'+end]
        foot_depth = foot.translation.dot(depth) + side*.018
        ankle = position(fx*unit, foot_depth, fy*unit+foot.translation.z)
        leg_keys = tuple(name+suffix for name in ('thigh','shin','foot'))
        stretch = sample.get('extendLegs',0)
        if stretch:
            hip = mats[leg_keys[0]].translation
            leg_length = sum((rest[b].translation-rest[a].translation).length
                             for a,b in zip(leg_keys,leg_keys[1:]))
            extension = position(hip.dot(right)+side*.034,foot_depth,hip.z-leg_length*.95)
            ankle = ankle.lerp(extension,stretch)
        kx, ky = joints['kn'+end]
        knee = position(kx*unit+.08, foot_depth+side*.05, ky*unit)
        lift = max(0, min(1, (fy-7)/22))
        bend = sample.get('bootBend', 1)
        boot = rotated(foot, rotate(depth, bend*lift*min(82, max(-35, (fx-pose['hip'][0])*2.75))-20*stretch))
        limbs(mats, leg_keys, ankle, knee, boot)
        mats['toes'+suffix] = mats['foot'+suffix] @ foot.inverted() @ neutral['toes'+suffix]

    cape_transform = mats['chest'] @ idle_mats['chest'].inverted()
    cape_flow = sample.get('cape', 0)
    cape_phase = sample.get('capePhase', sample.get('t',0)*.17)
    for name, mat in mats.items():
        if name.startswith('cape.'):
            _, row_id, column = name.split('.')
            row = int(row_id)/8
            swaying_cape = tilt @ cape_transform @ idle_mats[name]
            top = idle_mats['cape.0.'+column]
            pin = (tilt @ cape_transform @ top).translation
            offset = idle_mats[name].translation-top.translation
            fall = max(0, .90*pin.z-.055)
            length = min(1,fall/.64)
            normal = pin+offset
            normal += right*(offset.z*(1-length)*.5-.09*cape_flow*row)
            normal.z = pin.z+offset.z*length
            wave = sin(cape_phase-row*pi)*row
            normal += up*(wave*.027*(.45+abs(cape_flow))) + depth*(wave*.028)
            flight = max(0,min(1,(roll-30)/36))
            tail = pin-right*(.57*row)+up*((.09+cape_flow*.10)*row+.037*wave)
            tail += depth*(int(column)-2)*.075*row
            if roll > 90:
                tail += (up*.13-depth*.075)*row*min(1,(roll-90)/22)
            normal = normal.lerp(tail,flight)
            if roll < -30:
                flatten = min(1, (-roll-30)/60) * min(1, row*1.8)
                normal = normal.lerp(pin+position(.54*row, offset.dot(depth),.035-pin.z),flatten)
            cloth_orientation = idle_mats[name].lerp(swaying_cape, max(1-row*3, flight*.85))
            cloth_orientation.translation = normal
            swaying_cape = cloth_orientation
            mats[name] = swaying_cape
        else:
            mats[name] = tilt @ mat
    # The fall uses the hip as its hinge, but the side of the body rests at ground level.
    if roll <= -70:
        drop = min(.027, max(0, (abs(roll)-70)*.00135))
        for name, mat in mats.items():
            if not name.startswith('cape.'):
                mat.translation.z += drop

    gain = sample.get('gain', 1)
    result = {name: idle_mats[name].lerp(mat, gain) if gain < 1 else mat for name, mat in mats.items()}
    if sample.get('yaw'):
        turn = rotate(up, sample['yaw'])
        result = {name: turn @ mat for name, mat in result.items()}
    return result

def apply(mats):
    for bone in rig.pose.bones:
        name = bone.name
        parent = bone.parent
        bone.matrix_basis = bone.bone.convert_local_to_pose(
            mats[name], rest[name],
            **({'parent_matrix': mats[parent.name], 'parent_matrix_local': rest[parent.name]} if parent else {}),
            invert=True,
        )
    bpy.context.view_layer.update()

def set_floor(sample):
    blend = 1 if sample.get('ground') else sample.get('floorBlend', 0)
    if not blend:
        return
    evaluated = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    evaluated.data.vertices.foreach_get('co',vertices)
    heights = vertices[2::3]
    lowest = float(heights[sole_vertices].min())
    flat = sample.get('flat', 0)
    if flat or sample.get('pitchedFloor'):
        body = float(heights[front_body_vertices].min())
        lowest = min(lowest, body) if sample.get('pitchedFloor') else lowest+(body-lowest)*flat
    limit = .46 if sample.get('pitchedFloor') else .13
    shift = blend*max(-limit,min(limit,.004-lowest))
    if abs(shift) > .001:
        root_bone = rig.pose.bones['root']
        root_bone.location += rest['root'].to_3x3().inverted() @ (up*shift)
        bpy.context.view_layer.update()

def point_to_game(point):
    return [round(point.dot(right)/unit, 2), round(point.z/unit, 2)]

proof = set()
if '--proof' in flags:
    for id, clip in shots['clips'].items():
        for factor in (.19,.42,.68):
            proof.add(clip['frames'][round((len(clip['frames'])-1)*factor)][1])
only = {flag.removeprefix('--clip=') for flag in flags if flag.startswith('--clip=')}
if only:
    proof = {i for name in only for _,i in shots['clips'][name]['frames']}
socket_file = output_dir/'sockets.json'
sockets = json.loads(socket_file.read_text())['sockets'] if (only or '--resume' in flags) and socket_file.exists() else {}
for i, sample in enumerate(shots['frames']):
    if proof and i not in proof:
        continue
    path = output_dir / f'{i:04}.png'
    if '--resume' in flags and str(i) in sockets and path.exists():
        continue
    if 'source' in sample:
        baked, shoulder = source_poses[sample['source']]
        apply(baked)
        finger_tuck.value = 1
        jab_shoulder.value = shoulder
    else:
        idle_mats = source_poses[sample.get('restFrame',1)][0]
        apply(game_pose(sample,idle_mats))
        finger_tuck.value = sample.get('curl', 1)
        jab_shoulder.value = 0
    set_floor(sample)
    head = rig.pose.bones['head'].matrix @ neutral['head'].inverted()
    sockets[str(i)] = [point_to_game(head @ Vector((0,-.109,1.026))),
                       point_to_game(head @ Vector((0,-.125,.982)))]
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    if proof:
        print(i, next(name for name, clip in shots['clips'].items() if any(k==i for _,k in clip['frames'])), flush=True)
socket_file.write_text(json.dumps({'origin': origin,'sockets': sockets}))
