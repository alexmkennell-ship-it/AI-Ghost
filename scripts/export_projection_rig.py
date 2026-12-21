# Run with Blender 4.3+: blender -b --python scripts/export_projection_rig.py -- /path/to/Bob_Graves_Blender.blend
# This creates a browser-only copy. The editable .blend is never modified.
import bpy, sys, math
from pathlib import Path
from mathutils import Matrix, Vector
repo=Path(__file__).resolve().parents[1]
source=Path(sys.argv[sys.argv.index('--')+1])
bpy.ops.wm.open_mainfile(filepath=str(source))
s=bpy.context.scene
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE')
arm.animation_data_clear()
for p in arm.pose.bones:p.matrix_basis=Matrix.Identity(4)
bpy.context.view_layer.update()
# Remove cinematic objects and pieces intentionally hidden beneath the clothing.
studio=set(bpy.data.collections['Cinematic studio'].all_objects)
keepers=[]
for o in list(bpy.data.objects):
    if o==arm or o==arm.parent: continue
    if o in studio or o.type not in {'MESH','CURVE'} or o.hide_render:
        bpy.data.objects.remove(o,do_unlink=True)
    else:keepers.append(o)
bpy.context.view_layer.update()
# A single shared skinned mesh drastically lowers the number of GPU draw calls.
# Preserve rigid bone attachments as vertex groups, including mandible/teeth.
prepared=[]
for o in keepers:
    mw=o.matrix_world.copy()
    attach=o.parent_bone if o.parent_type=='BONE' and o.parent==arm else None
    if not attach and not any(m.type=='ARMATURE' and m.object==arm for m in o.modifiers):
        raise RuntimeError('Unbound visible mesh: '+o.name)
    bpy.ops.object.select_all(action='DESELECT');o.hide_set(False);o.select_set(True);bpy.context.view_layer.objects.active=o
    for m in list(o.modifiers):
        if m.type=='ARMATURE':o.modifiers.remove(m)
        else:bpy.ops.object.modifier_apply(modifier=m.name)
    if o.type=='CURVE':
        bpy.ops.object.convert(target='MESH');o=bpy.context.object
    # Simplify only the browser copy. Small details are kept intact, while
    # high-density sculpts and garment surfaces receive a conservative cap.
    if len(o.data.polygons)>9000:
        reduce=o.modifiers.new('Web mesh reduction','DECIMATE')
        reduce.ratio=min(.65,9000/len(o.data.polygons))
        bpy.ops.object.modifier_apply(modifier=reduce.name)
    o.data.transform(arm.matrix_world.inverted()@mw)
    if attach:
        o.vertex_groups.clear();g=o.vertex_groups.new(name=attach);g.add(list(range(len(o.data.vertices))),1,'REPLACE')
    o.parent=arm;o.parent_type='OBJECT';o.matrix_parent_inverse=Matrix.Identity(4);o.matrix_basis=Matrix.Identity(4)
    prepared.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in prepared:o.select_set(True)
bpy.context.view_layer.objects.active=prepared[0]
bpy.ops.object.join()
mesh=bpy.context.object;mesh.name='Bob • fitted outfit, rigid bones, hinged jaw'
mod=mesh.modifiers.new('Bob skin','ARMATURE');mod.object=arm
# glTF does not carry procedural Blender shader nodes; approximate the palette.
# Keep the eye emissive materials and metal/roughness values.
for mat in mesh.data.materials:
    if not mat or not mat.use_nodes:continue
    p=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if not p:continue
    bc=p.inputs['Base Color']
    if bc.is_linked:
        n=bc.links[0].from_node
        if n.type=='VALTORGB':
            a,b=n.color_ramp.elements[0].color,n.color_ramp.elements[-1].color
            col=tuple((x*.36+y*.64) for x,y in zip(a,b))
        else:col=tuple(mat.diffuse_color)
        mat.node_tree.links.remove(bc.links[0]);bc.default_value=col
    for link in list(p.inputs['Normal'].links):mat.node_tree.links.remove(link)
print('OPTIMIZED',len(mesh.data.vertices),'vertices',len(mesh.data.materials),'materials',len(arm.data.bones),'bones',flush=True)
# Each Mixamo animation has a different bind transform. Transfer world-relative
# rest rotations into the refitted bones, maintaining their corrected pivots.
files={'Idle':'idle','Walking':'walking','Sitting':'sitting','Sleeping Idle':'sleeping-idle','Waking':'waking','Talking':'talking','Scared':'scared','Looking Around':'looking-around','Shrugging':'shrugging','Breathing Idle':'breathing-idle','Laughing':'laughing','Shaking Head No':'shaking-head-no','Annoyed Head Shake':'annoyed-head-shake','Silly Dancing':'silly-dancing','Waving':'bob'}
tracks=[]
for name,stem in files.items():
    existing=set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(repo/'models'/f'{stem}.fbx'))
    new=set(bpy.data.objects)-existing
    src=next(o for o in new if o.type=='ARMATURE')
    act=src.animation_data.action
    start,end=map(int,act.frame_range)
    action=bpy.data.actions.new(name)
    arm.animation_data_create();arm.animation_data.action=action
    poses=[p for p in arm.pose.bones if p.name in src.pose.bones]
    src_rest={p.name:src.data.bones[p.name].matrix_local.to_quaternion().inverted() for p in poses}
    target_rest={p.name:p.bone.matrix_local.to_quaternion() for p in poses}
    rel_rest={p.name: (p.parent.bone.matrix_local.inverted()@p.bone.matrix_local if p.parent else p.bone.matrix_local).to_quaternion() for p in poses}
    previous={}
    for f in list(range(start,end,2))+[end]:
        s.frame_set(f)
        desired={p.name:src.pose.bones[p.name].matrix.to_quaternion() @ src_rest[p.name] @ target_rest[p.name] for p in poses}
        for p in poses:
            q=rel_rest[p.name].inverted() @ (desired[p.parent.name].inverted() if p.parent else Matrix.Identity(4).to_quaternion()) @ desired[p.name]
            if p.name in previous and previous[p.name].dot(q)<0:q.negate()
            previous[p.name]=q.copy()
            p.rotation_mode='QUATERNION';p.rotation_quaternion=q
            p.keyframe_insert('rotation_quaternion',frame=f-start+1,group=p.name)
            if p.name.endswith(':Hips'):
                # FBX origin is above the head, so remove the standing animation offset.
                p.location=(0,src.pose.bones[p.name].location.y-8.07699585,0)
                p.keyframe_insert('location',frame=f-start+1,group=p.name)
    arm.animation_data.action=None
    track=arm.animation_data.nla_tracks.new();track.name=name
    strip=track.strips.new(name,1,action);strip.name=name
    track.mute=True;tracks.append(track)
    for o in new:bpy.data.objects.remove(o,do_unlink=True)
    if act.users==0:bpy.data.actions.remove(act)
    print('BAKED',name, start,end,flush=True)
for track in tracks:track.mute=False
s.render.fps=30;s.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
for o in [arm,arm.parent,mesh]:o.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=str(Path(sys.argv[sys.argv.index('--')+2]) if len(sys.argv)>sys.argv.index('--')+2 else repo/'models'/'bob-projection.glb'),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_frame_range=False,export_force_sampling=True,export_optimize_animation_size=True,export_skins=True,export_morph=False,export_cameras=False,export_lights=False)
print('EXPORTED',flush=True)
