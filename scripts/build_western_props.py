import bpy, os, math
from mathutils import Matrix,Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
repo=Path(__file__).resolve().parents[1]; root=repo.parent
src=root/'asset-work/props'
finished=[]
def imported(f):
 before=set(bpy.data.objects)
 bpy.ops.import_scene.gltf(filepath=str(src/(f+'.glb')))
 obs=[o for o in bpy.data.objects if o not in before]
 bpy.context.view_layer.update()
 return obs
def fit(obs,match,name,dims=None,center=(0,0),base=0,rot=0,height=None,decimate=None):
 meshes=[o for o in obs if o.type=='MESH' and match(o.name)]
 assert meshes,name
 r=Matrix.Rotation(rot,4,'Z')
 verts=[]
 for o in meshes:
  o.data=o.data.copy()
  o.data.transform(r@o.matrix_world)
  o.parent=None;o.matrix_world=Matrix.Identity(4)
  verts.extend(v.co.copy() for v in o.data.vertices)
 lo=Vector([min(v[i] for v in verts) for i in range(3)])
 hi=Vector([max(v[i] for v in verts) for i in range(3)])
 span=hi-lo
 scale=Vector([dims[i]/span[i] for i in range(3)]) if dims else Vector([height/span.z]*3)
 empty=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(empty)
 finished.append(empty)
 for o in meshes:
  for v in o.data.vertices:
   v.co.x=(v.co.x-(lo.x+hi.x)/2)*scale.x+center[0]
   v.co.y=(v.co.y-(lo.y+hi.y)/2)*scale.y+center[1]
   v.co.z=(v.co.z-lo.z)*scale.z+base
  o.data.update();o.parent=empty;o.name=name+' mesh';finished.append(o)
  if decimate:
   bpy.context.view_layer.objects.active=o
   mod=o.modifiers.new('Preserve silhouette, reduce triangles','DECIMATE');mod.ratio=decimate
   bpy.ops.object.modifier_apply(modifier=mod.name)
 print('FIT',name,'src',list(span),'target',list(Vector([span[i]*scale[i] for i in range(3)])),flush=True)
 return meshes
o=imported('furniture')
chair=fit(o,lambda n:'SM_Rocking_Chair_M' in n,'RockingChair',(.596,1.04,1.10),base=0,center=(0,.0))
# Match the previous seat height (0.492m) that the existing seated motion uses.
for mesh in chair:
 for v in mesh.data.vertices:
  z=v.co.z; v.co.z=z*.492/.42 if z<=.42 else .492+(z-.42)*(1.10-.492)/(1.10-.42)
 mesh.data.update()
fit(o,lambda n:'SM_Stool_M' in n,'FireBench',(.80,.42,.456))
fit(o,lambda n:'SM_Crate_2_M' in n,'SupplyCrate',(.724,.58,.701))
fit(o,lambda n:'SM_Crate_Open_M' in n,'TrunkBody',(.83,.49,.39))
fit(o,lambda n:'SM_Crate_Lid_M' in n,'TrunkLid',(.865,.525,.086),center=(0,-.245))
# Keep original lamp-post crossarm and hook; kit fence post is tall but not a hanging bracket.
o=imported('fire');fit(o,lambda n:True,'Campfire',(.81,.81,.26))
o=imported('lantern');fit(o,lambda n:True,'Lantern',(.18,.18,.359),base=-.359)
o=imported('kettle');fit(o,lambda n:True,'CoffeePot',(.411,.213,.296),decimate=.22)
o=imported('bedroll');fit(o,lambda n:True,'Bedroll',(.726,.30,.14),rot=math.pi/2)
o=imported('skull');fit(o,lambda n:True,'CowSkull',(.59,.41,.23))
o=imported('cactus');fit(o,lambda n:'Cylinder.004_palette' in n,'SaguaroA',height=1)
fit(o,lambda n:'Cylinder.002_palette' in n,'SaguaroB',height=1)
# Keep the four original assets with no compatible downloaded counterpart.
before=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(repo/'models/campsite.glb'))
for obj in bpy.data.objects:
 if obj in before: continue
 anc=obj
 while anc.parent: anc=anc.parent
 if anc.name.split('.')[0] in ('LanternPost','Mug','SaddleRack','Saddle'):
  finished.append(obj)
# remove scene kit parts not used
for o in list(bpy.data.objects):
 if o not in finished:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=True,do_recursive=True)
for im in bpy.data.images:
 if max(im.size)>512:
  # Preserve UV placement; reduce the source textures to 512 px for Pi and phone.
  f=512/max(im.size);im.scale(round(im.size[0]*f),round(im.size[1]*f));im.pack()
bpy.ops.export_scene.gltf(filepath=str(src/'western-props.glb'),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=84,export_yup=True,export_animations=False)
