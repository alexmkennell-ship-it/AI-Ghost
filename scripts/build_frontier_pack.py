"""Build a compact, self-contained town pack from the licensed Grab3D source GLBs.
Run: blender -b -t 4 --python scripts/build_frontier_pack.py
Source copies: ../asset-work/grab3d/ (see Bob_Wild_West_Asset_Collection.zip).
"""
import bpy, math
from mathutils import Matrix, Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
repo=Path(__file__).resolve().parents[1]; source=repo.parent/'asset-work/grab3d'
# Foreground items preserve the existing collision sizes. Tumbleweed pivots at
# its center so the local rolling animation stays on the ground.
specs=[
 ('saddle','SaddleAssembly',(.67,.58,.84),False,9500,512),
 ('bedroll','RolledBedroll',(.73,.38,.26),False,6500,512),
 ('tumbleweed','Tumbleweed',(.56,.56,.56),True,6500,512),
 ('saloon','Saloon',None,False,8000,256),
 ('general-store','GeneralStore',None,False,8000,256),
 ('sheriff-office','SheriffOffice',None,False,7000,256),
 ('western-bank','Bank',None,False,7000,256),
 ('western-barbershop','Barbershop',None,False,6500,256),
 ('western-hotel','Hotel',None,False,8500,256),
 ('western-jail','Jail',None,False,6500,256),
 ('western-storefront','Storefront',None,False,6500,256),
 ('covered-wagon','CoveredWagon',None,False,8000,384),
 ('stagecoach','Stagecoach',None,False,8000,384),
 ('wooden-boardwalk','Boardwalk',None,False,3800,256),
 ('western-signpost','Signpost',None,False,4500,384),
 ('desert-rock-arch','RockArch',None,False,6500,256),
 ('mine-entrance','MineEntrance',None,False,6000,256),
 ('saddlebags','Saddlebags',None,False,5000,384),
 ('cowboy-boots','Boots',None,False,4000,256),
 ('lasso','Lasso',None,False,4000,256),
 ('gold-pan','GoldPan',None,False,4500,256),
]
keep=[]
for slug,name,dims,center_z,budget,pixels in specs:
 before=set(bpy.data.objects); previmg=set(bpy.data.images)
 bpy.ops.import_scene.gltf(filepath=str(source/(slug+'.glb')))
 bpy.context.view_layer.update()
 new=[o for o in bpy.data.objects if o not in before]
 meshes=[o for o in new if o.type=='MESH']; assert meshes,name
 points=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
 mn=Vector([min(v[i] for v in points) for i in range(3)])
 mx=Vector([max(v[i] for v in points) for i in range(3)])
 span=mx-mn
 shift=Vector(((mx.x+mn.x)/2,(mx.y+mn.y)/2,(mx.z+mn.z)/2 if center_z else mn.z))
 scale=Vector([dims[i]/span[i] for i in range(3)]) if dims else Vector((1,1,1))
 mat=Matrix.Diagonal((*scale,1))@Matrix.Translation(-shift)
 total=sum(len(o.data.polygons) for o in meshes)
 empty=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(empty);keep.append(empty)
 for mesh in meshes:
  world=mesh.matrix_world.copy()
  # Preserve source component names (wheels, windows etc.) for future rigs.
  mesh.data=mesh.data.copy();mesh.data.transform(mat@world)
  mesh.parent=None;mesh.matrix_world=Matrix.Identity(4);mesh.parent=empty
  mesh.name=name+'__'+mesh.name
  mesh.data.update();keep.append(mesh)
  count=len(mesh.data.polygons);target=max(120,int(budget*count/total))
  if count>target:
   bpy.context.view_layer.objects.active=mesh
   mod=mesh.modifiers.new('Game mesh optimization','DECIMATE');mod.ratio=target/count
   bpy.ops.object.modifier_apply(modifier=mod.name)
  # Far scenery only needs its base color. Keep the detailed foreground PBR maps.
  if pixels<512:
   for material in mesh.data.materials:
    if not material or not material.use_nodes:continue
    for node in material.node_tree.nodes:
     if node.type=='BSDF_PRINCIPLED':
      for key in ['Normal','Roughness','Metallic']:
       for link in list(node.inputs[key].links):material.node_tree.links.remove(link)
      node.inputs['Roughness'].default_value=.83
      node.inputs['Metallic'].default_value=0
      if 'glass' in mesh.name.lower():
       node.inputs['Emission Color'].default_value=(.95,.39,.09,1)
       node.inputs['Emission Strength'].default_value=.27
 for image in bpy.data.images:
  if image in previmg:continue
  largest=max(image.size)
  if largest>pixels:
   f=pixels/largest;image.scale(max(1,round(image.size[0]*f)),max(1,round(image.size[1]*f)));image.pack()
 for o in new:
  if o not in meshes:bpy.data.objects.remove(o,do_unlink=True)
 print('BUILT',name,'triangles',sum(len(o.data.polygons) for o in meshes),'size',list(span),flush=True)
bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=True,do_recursive=True)
bpy.ops.export_scene.gltf(filepath=str(source/'frontier.glb'),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=80,export_yup=True,export_animations=False)
