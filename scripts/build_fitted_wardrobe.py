"""Tailor four CC-BY garments to Bob's normalized 1.8 m T-pose.
Run with Blender: blender -b -t 4 --python scripts/build_fitted_wardrobe.py
Source files live in ../asset-work/wardrobe (credits in ASSET_CREDITS.md).
A small named-joint armature carries the garment's skin weights. The browser
binds these weights to Bob's actual skeleton, so no duplicate animated rig.
"""
import bpy, bmesh, math, gzip, hashlib, json, sys
from pathlib import Path
from mathutils import Vector, Matrix
repo=Path(__file__).resolve().parents[1];source=repo.parent/'asset-work/wardrobe'
bpy.ops.wm.read_factory_settings(use_empty=True)
sys.path.insert(0,str(repo/'scripts'))
from build_headwear import build_headwear
def smooth(x,a,b):
 t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def mix(a,b,t):return a*(1-t)+b*t
# Blender coordinate convention: X across shoulders, Z height, -Y forward.
def adapt(id,p):
 x,d,z=p;sign=1 if x>=0 else -1;ax=abs(x)
 if id=='addie':
  x*=1.24;d=(d-.045)*1.02+.018;z=.125+(z-.016)*.847
  x*=1-.06*smooth(.97-z,0,.60)
  z+=.047*smooth(.36-z,0,.24)
  # A puff sleeve should end around the upper arm rather than hang over the ribcage.
  return Vector((x,d,z))
 # Shoulder pivot, cuff, independently scaled torso, and normalized hem.
 specs={
  'mercer':(.145,1.205,.438,.935,1.24,.88,1.27,1.43,.89,.045,.19,.25,.70,.84),
  'ashcroft':(.19,1.465,.565,1.085,1.10,.82,1.618,1.44,.61,.035,.19,.305,.91,1.13),
  'silas':(.156,.65,.93,.10,1.23,.75,.831,1.43,.70,-.015,.17,.32,-.02,.20)
 }
 sx,sz,wx,wz,bodyx,bodyz,top,topout,depth,dc,amin,amax,zmin,zmax=specs[id]
 body=Vector((x*bodyx,(d-dc)*depth+.018,topout+(z-top)*bodyz))
 body.x*=1-.065*smooth(.99-body.z,0,.32)
 if id=='silas' and body.z<.94:body.z=.94+(body.z-.94)*.77
 # Flatten A-pose sleeves to the same shoulder/elbow/wrist line as Bob.
 # Keep the torso and long hems intact; blend the shoulder transition.
 ux=wx-sx;uz=wz-sz;L=math.hypot(ux,uz);ux/=L;uz/=L
 u=(ax-sx)*ux+(z-sz)*uz;v=-(ax-sx)*uz+(z-sz)*ux
 # Compress smoothly toward the wrist without piling vertices onto a flat plane.
 reach=.19+u*.505/L
 if reach>.65:reach=.65+.058*math.tanh((reach-.65)/.058)
 target=Vector((sign*reach,(d-dc)*depth*.76+.025,1.333+v*.67))
 taper=smooth(reach,.59,.708)
 target.y=mix(target.y,-.008+(target.y-.025)*.78,taper)
 target.z=mix(target.z,1.333+(target.z-1.333)*.85,taper)
 # High-x cuff verts are definitely sleeves. At armpit height, gradually
 # blend the two transforms, avoiding a seam between sleeve and torso.
 weight=smooth(ax,amin,amax)*smooth(z,zmin,zmax) if id=="mercer" else smooth(ax,amin,amax)*max(smooth(z,zmin,zmax),smooth(ax,amax,amax+.06))
 return body.lerp(target,weight)
# Named joints in normalized rest pose, taken from the original production rig.
joints={
 'Hips':(0,.002,.994),'Spine':(0,.006,1.071),'Spine1':(0,.010,1.162),'Spine2':(0,.016,1.265),
 'LeftArm':(.190,.033,1.333),'RightArm':(-.190,.033,1.333),
 'LeftForeArm':(.482,.045,1.330),'RightForeArm':(-.481,.045,1.330),
 'LeftUpLeg':(.126,.004,.952),'RightUpLeg':(-.124,.004,.952),
 'LeftLeg':(.105,.016,.488),'RightLeg':(-.104,.013,.488)
}
armdata=bpy.data.armatures.new('WardrobeJointMap');arm=bpy.data.objects.new('WardrobeJointMap',armdata);bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm;arm.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
for name,xyz in joints.items():
 b=armdata.edit_bones.new('mixamorig'+name);b.head=xyz;b.tail=Vector(xyz)+Vector((0,0,.075))
bpy.ops.object.mode_set(mode='OBJECT')
# A per-vertex blend, with independent weights for sleeves and the long dress.
def weights(id,v):
 x,y,z=v;side='Left' if x>=0 else 'Right';a=abs(x)
 if z<.99:
  t=smooth(.99-z,0,.34)*(.92 if id=='addie' else .85) if id in ('addie','silas') else smooth(.99-z,0,.19)
  # Smooth across the centre seam, especially the dress, as legs separate.
  lr=smooth(x,-.12,.12) if id in ('addie','silas') else smooth(x,-.055,.055);k=smooth(.56-z,0,.21) if id=='addie' else 0
  return {'Hips':1-t,'LeftUpLeg':t*lr*(1-k),'RightUpLeg':t*(1-lr)*(1-k),'LeftLeg':t*lr*k,'RightLeg':t*(1-lr)*k}
 torso={}
 levels=[(.99,'Hips'),(1.07,'Spine'),(1.16,'Spine1'),(1.265,'Spine2')]
 for (low,lo),(hi,up) in zip(levels,levels[1:]):
  if z<=hi:
   t=smooth(z,low,hi);torso={lo:1-t,up:t};break
 if not torso:torso={'Spine2':1}
 # Puffed shoulders and sleeves bend with the arm; retain the chest seam.
 armw=smooth(a,.16,.245)*smooth(z,1.09,1.225)
 elbow=smooth(a,.437,.527)
 return {**{n:w*(1-armw) for n,w in torso.items()},side+'Arm':armw*(1-elbow),side+'ForeArm':armw*elbow}
kept=[]
for id,budget in [('mercer',22000),('ashcroft',14000),('addie',18000),('silas',12000)]:
 before=set(bpy.data.objects);images=set(bpy.data.images);materials=set(bpy.data.materials)
 filename=id+('-dress.glb' if id=='addie' else '-coat.glb')
 bpy.ops.import_scene.gltf(filepath=str(source/filename));bpy.context.view_layer.update()
 new=[o for o in bpy.data.objects if o not in before]
 meshes=[o for o in new if o.type=='MESH' and o.data.materials and not (id=='silas' and o.name.endswith('.013'))]
 assert meshes
 total=sum(len(o.data.polygons) for o in meshes)
 for o in meshes:
  mw=o.matrix_world.copy()
  if id=='mercer':mw=Matrix.Identity(4)
  elif id in ('ashcroft','addie'):
   # Imported source world is centimetres.
   mw=Matrix.Diagonal((.01,.01,.01,1))@mw
  o.data=o.data.copy();o.parent=None;o.matrix_world=Matrix.Identity(4)
  for mod in list(o.modifiers):o.modifiers.remove(mod)
  for vg in list(o.vertex_groups):o.vertex_groups.remove(vg)
  o.data.transform(mw)
  # Decimate before non-linear shape changes so source UVs and silhouettes remain.
  n=len(o.data.polygons);cap=max(120,round(budget*n/total))
  if n>cap:
   bpy.context.view_layer.objects.active=o;mod=o.modifiers.new('Mobile wardrobe optimization','DECIMATE');mod.ratio=cap/n;bpy.ops.object.modifier_apply(modifier=mod.name)
  for v in o.data.vertices:v.co=adapt(id,v.co)
  # The downloaded coats have sharply folded, A-pose sleeve panels. Their
  # non-linear remap still leaves intersecting upper-arm panels. Replace just
  # those panels with continuous tailored sleeves; preserve the coat bodies.
  if id!='addie':
   bm=bmesh.new();bm.from_mesh(o.data)
   cut=[v for v in bm.verts if abs(v.co.x)>.255 and (v.co.z>1.10 or (id=='silas' and v.co.z>.93))]
   if cut:bmesh.ops.delete(bm,geom=cut,context='VERTS')
   bm.to_mesh(o.data);bm.free()
  if len(o.data.polygons)==0:
   bpy.data.objects.remove(o,do_unlink=True);continue
  o.name=id+'__'+o.name
  o.data.update()
  groups={name:o.vertex_groups.new(name='mixamorig'+name) for name in joints}
  for v in o.data.vertices:
   ws=sorted(weights(id,v.co).items(),key=lambda x:-x[1])[:4];norm=sum(w for _,w in ws)
   for name,w in ws:
    if w>1e-6:groups[name].add([v.index],w/norm,'REPLACE')
  o.parent=arm;mod=o.modifiers.new('Bob garment skin','ARMATURE');mod.object=arm;kept.append(o)
 for o in new:
  if o not in meshes:bpy.data.objects.remove(o,do_unlink=True)
 # Retain base color texture and fabric, remove expensive secondary maps.
 for m in (set(bpy.data.materials)-materials):
  m.name=id+'__'+m.name
  if not m.use_nodes:continue
  for n in m.node_tree.nodes:
   if n.type!='BSDF_PRINCIPLED':continue
   for key in ['Normal','Metallic','Roughness','Alpha']:
    for l in list(n.inputs[key].links):m.node_tree.links.remove(l)
   n.inputs['Metallic'].default_value=0;n.inputs['Roughness'].default_value=.85;n.inputs['Alpha'].default_value=1
 for i in set(bpy.data.images)-images:
  size=max(i.size)
  if size>512:
   f=512/size;i.scale(max(1,round(i.size[0]*f)),max(1,round(i.size[1]*f)));i.pack()
 print('TAILORED',id,'faces',sum(len(o.data.polygons) for o in kept if o.name.startswith(id+'__')),'bounds',[(o.name,tuple(round(x,3) for x in o.dimensions)) for o in kept if o.name.startswith(id+'__')],flush=True)
# Additional original fitted shirt/waistcoat pieces fill open coats. These
# curved volumes are under the licensed jacket panels, never painted on ribs.
def plain(name,col):
 m=bpy.data.materials.new(name);m.diffuse_color=(*col,1);m.use_nodes=True
 n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=(*col,1);n.inputs['Roughness'].default_value=.83
 return m
def loft(id,name,rings,mat):
 verts=[];faces=[];n=32
 for z,rx,ry,cy in rings:
  for i in range(n):
   t=math.tau*i/n;verts.append((math.cos(t)*rx,cy+math.sin(t)*ry,z))
 for j in range(len(rings)-1):
  for i in range(n):faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
 faces.append(tuple(reversed(range(n))));faces.append(tuple((len(rings)-1)*n+i for i in range(n)))
 data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.materials.append(mat)
 o=bpy.data.objects.new(id+'__'+name,data);bpy.context.collection.objects.link(o)
 for poly in data.polygons:poly.use_smooth=len(poly.vertices)==4
 skin_original(id,o)
def skin_original(id,o):
 o.parent=arm;groups={name:o.vertex_groups.new(name='mixamorig'+name) for name in joints}
 for v in o.data.vertices:
  ws=sorted(weights(id,v.co).items(),key=lambda x:-x[1])[:4];norm=sum(w for _,w in ws)
  for name,w in ws:
   if w>1e-6:groups[name].add([v.index],w/norm,'REPLACE')
 mod=o.modifiers.new('Bob garment skin','ARMATURE');mod.object=arm;kept.append(o)
def button(id,mat,x,y,z,r=.009,scale=(1,.5,1)):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=r,location=(x,y,z));o=bpy.context.object;o.name=id+'__button'
 o.scale=scale;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.data.materials.append(mat);skin_original(id,o)
# Reconstructed long sleeves: an uninterrupted cloth surface follows the
# anatomical shoulder, elbow and wrist, with small folds and no pinched panels.
def sleeves(id,mat):
 for sign in [-1,1]:
  n=32;vertices=[];faces=[]
  rings=[(.155,.074,.081,.026),(.19,.082,.079,.032),(.225,.075,.071,.036),(.273,.061,.065,.039),(.325,.06,.060,.043),(.38,.053,.057,.045),(.431,.055,.053,.045),(.477,.052,.052,.044),(.509,.055,.052,.04),(.56,.047,.049,.026),(.60,.046,.045,.014),(.65,.039,.039,.005),(.69,.034,.032,-.005),(.715,.028,.03,-.008)]
  for j,(x,rz,ry,cy) in enumerate(rings):
   for i in range(n):
    a=math.tau*i/n;fold=1+.045*math.sin(a*5+j*.8)
    vertices.append((sign*x,cy+math.sin(a)*ry*fold,1.333+math.cos(a)*rz*fold))
  for j in range(len(rings)-1):
   for i in range(n):
    q=(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i)
    faces.append(q if sign>0 else tuple(reversed(q)))
  data=bpy.data.meshes.new('tailored sleeve');data.from_pydata(vertices,[],faces);data.materials.append(mat)
  obj=bpy.data.objects.new(id+'__tailored sleeve',data);bpy.context.collection.objects.link(obj)
  for poly in data.polygons:poly.use_smooth=True
  skin_original(id,obj)
# Sew an opaque, double-wall cuff to each long sleeve, overlapping its end
# and reaching the actual wrist. The open ends show the hand, not a blank gap.
def cuffs(id,mat):
 for sign in [-1,1]:
  n=28;verts=[];faces=[]
  # Outer and inner rings give fabric thickness, rather than a transparent plane.
  rings=[(.635,.044,.044,.005),(.673,.040,.039,-.001),(.710,.032,.031,-.008),(.727,.030,.030,-.008)]
  for inner in [False,True]:
   for x,rz,ry,cy in rings:
    for i in range(n):
     a=math.tau*i/n;verts.append((sign*x,cy+math.sin(a)*(ry-(.004 if inner else 0)),1.333+math.cos(a)*(rz-(.004 if inner else 0))))
  for layer in range(2):
   off=layer*len(rings)*n
   for j in range(len(rings)-1):
    for i in range(n):
     q=(off+j*n+i,off+j*n+(i+1)%n,off+(j+1)*n+(i+1)%n,off+(j+1)*n+i)
     faces.append(q if (sign>0)==(layer==0) else tuple(reversed(q)))
  for j in [0,len(rings)-1]:
   for i in range(n):
    a=j*n+i;b=j*n+(i+1)%n;c=len(rings)*n
    faces.append((a,b,b+c,a+c))
  data=bpy.data.meshes.new('solid fitted cuff');data.from_pydata(verts,[],faces);data.materials.append(mat)
  obj=bpy.data.objects.new(id+'__solid cuff',data);bpy.context.collection.objects.link(obj)
  for poly in data.polygons:poly.use_smooth=True
  skin_original(id,obj)
for id,color in [('mercer',(.055,.11,.19)),('ashcroft',(.28,.18,.095)),('silas',(.13,.035,.065))]:
 vest=plain(id+'__original vest',color);shirt=plain(id+'__original linen',(.78,.69,.52));brass=plain(id+'__original button',(.44,.29,.12));dark=plain(id+'__original cravat',(.035,.028,.025))
 sleeves(id,plain(id+'__tailored sleeves',{'mercer':(.044,.067,.105),'ashcroft':(.23,.16,.10),'silas':(.065,.043,.055)}[id]))
 cuffs(id,plain(id+'__solid wrist cuffs',{'mercer':(.045,.075,.12),'ashcroft':(.19,.13,.075),'silas':(.055,.037,.055)}[id]))
 # Waist taper, broad chest, collar taper. Kept closer than jacket fronts.
 if id!='silas':
  loft(id,'tailored waistcoat',[(.99,.133,.084,.014),(1.045,.137,.094,.014),(1.16,.148,.097,.014),(1.265,.154,.092,.013),(1.315,.107,.073,.012)],vest)
 else:
  # The magician's source jacket already has a closed front and buttons.
  # Underlay only a narrow shirt so it doesn't protrude through the lapels.
  loft(id,'inner waistcoat',[(1.00,.098,.061,.018),(1.16,.107,.062,.018),(1.30,.077,.052,.017)],vest)
 loft(id,'linen stand collar',[(1.255,.086,.069,.008),(1.33,.073,.060,.009),(1.385,.048,.048,.011),(1.405,.050,.049,.012)],shirt)
 for i in range(4):
  z=1.27-i*.057
  if id=='mercer':
   for x in [-.047,.047]:button(id,brass,x,-.092,z,.009)
  elif id!='silas':button(id,brass,0,-.099,z,.008)
 if id=='silas':
  button(id,dark,-.026,-.067,1.35,.019,(1.45,.45,.67));button(id,dark,.026,-.067,1.35,.019,(1.45,.45,.67));button(id,brass,0,-.082,1.35,.008)
 elif id=='ashcroft':
  button(id,dark,-.018,-.061,1.345,.015,(1.25,.40,.61));button(id,dark,.018,-.061,1.345,.015,(1.25,.40,.61));button(id,dark,0,-.068,1.345,.008)

# Join same-material pieces, reducing draw calls on phones and the Pi. Skin
# weights and UVs survive; different materials remain individually editable.
batches={}
for o in kept:
 key=(o.name.split('__')[0],tuple(m.name for m in o.data.materials))
 batches.setdefault(key,[]).append(o)
joined=[]
for (id,material),objects in batches.items():
 bpy.ops.object.select_all(action='DESELECT')
 for o in objects:o.select_set(True)
 bpy.context.view_layer.objects.active=objects[0]
 if len(objects)>1:bpy.ops.object.join()
 o=bpy.context.object;o.name=id+'__'+material[0].split('__')[-1];joined.append(o)
kept=joined
headwear=build_headwear()
# Store attribution in the editable Blender checkpoint itself.
credits=bpy.data.texts.new('Wardrobe source credits')
credits.write((source/'SOURCES.md').read_text()+'\nAdapted in Blender: resized/reposed sleeves, fitted, retopologized by decimation, normalized skin weights, added original waistcoats, reduced textures. Runtime tinting is in src/wardrobe.js.\n')
# Source garments are kept independently editable in Blender; only selected
# fitted meshes and the compact joint map go to the browser.
bpy.ops.object.select_all(action='DESELECT');arm.select_set(True)
for o in [*kept,*headwear]:o.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=True,do_recursive=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(source/'Bob_Fitted_Wardrobe.blend'))
f=source/'fitted-wardrobe.glb'
bpy.ops.export_scene.gltf(filepath=str(f),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_skins=True,export_image_format='JPEG',export_jpeg_quality=83)
raw=f.read_bytes();compressed=gzip.compress(raw,compresslevel=9,mtime=0)
parts=[]
for old in (repo/'models').glob('wardrobe.glb.gz.part*'):old.unlink()
for i,offset in enumerate(range(0,len(compressed),480000),1):
 name=f'wardrobe.glb.gz.part{i:02d}';chunk=compressed[offset:offset+480000];(repo/'models'/name).write_bytes(chunk);parts.append({'name':name,'bytes':len(chunk)})
manifest={'bytes':len(raw),'parts':parts,'sha256':hashlib.sha256(raw).hexdigest()}
p=repo/'src'/'extra-pack.js';data=json.loads(p.read_text().removeprefix('export default ').rstrip().removesuffix(';'));data['wardrobe']=manifest;p.write_text('export default '+json.dumps(data,indent=2)+';\n')
print('WARDROBE',len(raw),len(compressed),len(parts),flush=True)
