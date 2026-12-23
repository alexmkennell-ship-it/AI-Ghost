"""Pack free CC0 Grab3D hand props into one compact local GLB.
Run from the project with Blender: blender -b -t 4 --python scripts/build_character_props.py
Sources: ../asset-work/character-props and ../asset-work/grab3d.
"""
import bpy, math, bmesh
from mathutils import Matrix, Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
repo=Path(__file__).resolve().parents[1]; source=repo.parent/'asset-work'
specs=[
 ('horseshoe','Horseshoe',.18,'grab3d'),
 ('compass','Compass',.13,'character-props'),
 ('spyglass','Spyglass',.34,'character-props'),
 ('magnifying-glass','Magnifier',.24,'character-props'),
 ('gold-nuggets','Nuggets',.095,'grab3d'),
 ('witch-broom','Broom',1.18,'character-props'),
 ('cowboy-coffee-pot','CoffeePot',.21,'grab3d'),
 ('playing-card-stack','Cards',.11,'character-props'),
 ('coin-stack','Coins',.075,'character-props'),
]
def isolate_handheld(mesh,name):
 # The display copies of these props include little scenery stands in the
 # same mesh. Weld positions logically (without modifying UV seams), select
 # complete connected pieces by their documented source-space bounds, then
 # remove the scenery vertices before normalizing the actual handheld item.
 points=[mesh.matrix_world@v.co for v in mesh.data.vertices]
 parent=list(range(len(points)));weld={}
 def find(i):
  while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
  return i
 def join(a,b):parent[find(a)]=find(b)
 for i,p in enumerate(points):
  key=tuple(round(v,5) for v in p)
  if key in weld:join(i,weld[key])
  else:weld[key]=i
 for edge in mesh.data.edges:join(*edge.vertices)
 groups={}
 for i in range(len(points)):groups.setdefault(find(i),[]).append(i)
 keep=set()
 for ids in groups.values():
  ps=[points[i] for i in ids];lo=[min(p[k] for p in ps) for k in range(3)];hi=[max(p[k] for p in ps) for k in range(3)]
  good=(lo[2]>=.153 if name=='CoffeePot' else lo[2]>=.050 if name=='Spyglass' else lo[2]>=.125 and max(abs(lo[1]),abs(hi[1]))<.013)
  if good:keep.update(ids)
 if not keep: return False
 if len(keep)==len(points):return True
 bm=bmesh.new();bm.from_mesh(mesh.data);bm.verts.ensure_lookup_table()
 bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index not in keep],context='VERTS')
 bm.to_mesh(mesh.data);bm.free();mesh.data.update()
 return bool(mesh.data.polygons)

for slug,name,length,folder in specs:
 before=set(bpy.data.objects); previmg=set(bpy.data.images)
 bpy.ops.import_scene.gltf(filepath=str(source/folder/(slug+'.glb')))
 bpy.context.view_layer.update()
 new=[o for o in bpy.data.objects if o not in before]
 meshes=[o for o in new if o.type=='MESH']; assert meshes,name
 if name in ('CoffeePot','Spyglass','Horseshoe'):
  meshes=[o for o in meshes if isolate_handheld(o,name)]
  assert meshes,name
 points=[o.matrix_world@v.co for o in meshes for v in o.data.vertices]
 mn=Vector([min(v[i] for v in points) for i in range(3)])
 mx=Vector([max(v[i] for v in points) for i in range(3)])
 span=mx-mn
 print('SOURCE',name,list(span),[(m.name,len(m.data.polygons)) for m in meshes],flush=True)
 # Long tools have a known axis: broom upright, telescope forwards (+glTF Z).
 longest=max(range(3),key=lambda i:span[i])
 orient=Matrix.Identity(3)
 if name in ('Broom','Spyglass'):
  desired=Vector((0,0,1)) if name=='Broom' else Vector((0,-1,0))
  axis=Vector([int(i==longest) for i in range(3)])
  orient=axis.rotation_difference(desired).to_matrix()
 mat=Matrix.Scale(length/max(span),4)@orient.to_4x4()@Matrix.Translation(-(mn+mx)/2)
 total=sum(len(o.data.polygons) for o in meshes)
 empty=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(empty)
 for mesh in meshes:
  world=mesh.matrix_world.copy()
  mesh.data=mesh.data.copy();mesh.data.transform(mat@world)
  mesh.parent=None;mesh.matrix_world=Matrix.Identity(4);mesh.parent=empty
  mesh.name=name+'__'+mesh.name;mesh.data.update()
  count=len(mesh.data.polygons);target=max(100,int(4500*count/total))
  if count>target:
   bpy.context.view_layer.objects.active=mesh
   mod=mesh.modifiers.new('Game mesh optimization','DECIMATE');mod.ratio=target/count
   bpy.ops.object.modifier_apply(modifier=mod.name)
  for material in mesh.data.materials:
   if not material or not material.use_nodes:continue
   for node in material.node_tree.nodes:
    if node.type=='BSDF_PRINCIPLED':
     for key in ['Normal','Roughness','Metallic']:
      for link in list(node.inputs[key].links):material.node_tree.links.remove(link)
     node.inputs['Roughness'].default_value=.68
     node.inputs['Metallic'].default_value=.15
 for image in bpy.data.images:
  if image in previmg:continue
  largest=max(image.size)
  if largest>256:
   f=256/largest;image.scale(max(1,round(image.size[0]*f)),max(1,round(image.size[1]*f)));image.pack()
 for o in new:
  if o not in meshes:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=True,do_recursive=True)
bpy.ops.export_scene.gltf(filepath=str(source/'character-props.glb'),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=80,export_yup=True,export_animations=False)
