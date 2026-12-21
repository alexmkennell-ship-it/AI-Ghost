"""Hand-built, meter-scale Old West props. No external models or textures.
Run: blender -b -t 4 --python scripts/build_campsite.py -- [preview.png]
Editable source in art/, merged game asset in models/.
"""
import bpy, math, random, sys
import numpy as np
from mathutils import Vector
from pathlib import Path
from math import sin,cos,pi
random.seed(126)
rng=np.random.default_rng(126)
repo=Path(__file__).resolve().parents[1]
preview=Path(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else None
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
assets={};pieces={};group=None
def asset(name):
 global group
 group=bpy.data.objects.new(name,None);scene.collection.objects.link(group);group.empty_display_size=.14
 assets[name]=group;pieces[name]=[]
 return group
def parent(o,name,mat=None,smooth=False):
 o.name=name
 if mat:o.data.materials.append(mat)
 if smooth and o.type=='MESH':
  for p in o.data.polygons:p.use_smooth=True
 if group:
  o.parent=group;pieces[group.name].append(o)
 return o
def texture(name,base,kind):
 n=256
 yy,xx=np.mgrid[0:n,0:n]/n
 def noise(gx,gy):
  a=rng.random((gy,gx));x=xx*gx;y=yy*gy;ix=x.astype(int);iy=y.astype(int);fx=x-ix;fy=y-iy
  fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
  return (a[iy%gy,ix%gx]*(1-fx)+a[iy%gy,(ix+1)%gx]*fx)*(1-fy)+(a[(iy+1)%gy,ix%gx]*(1-fx)+a[(iy+1)%gy,(ix+1)%gx]*fx)*fy
 grain=noise(13,13)*.4+noise(37,37)*.3+noise(100,100)*.3
 if kind=='wood':
  warp=noise(5,4)*.14+np.sin(yy*4*pi)*.014
  stripe=.5+.5*np.sin((xx+warp)*pi*94)
  grain=noise(85,6)*.52+noise(17,3)*.20+stripe*.18+grain*.10
 elif kind=='cloth':
  weave=(np.sin(xx*2*pi*95)*np.sin(yy*2*pi*95)+1)*.5
  grain=grain*.7+weave*.3
 elif kind=='metal':
  grain=noise(18,18)*.55+grain*.45
 c=np.array(base,dtype=float)[None,None,:]*(.67+.66*grain[...,None])
 rgba=np.concatenate([np.clip(c,0,1),np.ones((n,n,1))],axis=2).astype(np.float32)
 img=bpy.data.images.new(name,width=n,height=n,alpha=True);img.colorspace_settings.name='sRGB'
 img.pixels.foreach_set(rgba.ravel());img.pack();return img
def material(name,c,rough=.8,metal=0,kind=None,alpha=1):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,alpha);m.use_nodes=True
 n=m.node_tree.nodes;p=n.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;p.inputs['Alpha'].default_value=alpha
 if kind:
  im=n.new('ShaderNodeTexImage');im.image=texture(name+' | baked color',c,kind);m.node_tree.links.new(im.outputs['Color'],p.inputs['Base Color'])
 if alpha<1:m.surface_render_method='DITHERED'
 return m
wood=material('Sun-cracked oak',(.39,.24,.125),.89,kind='wood')
wood2=material('Weathered silver-brown oak',(.48,.36,.24),.86,kind='wood')
woodDark=material('Dark bark and knots',(.20,.12,.066),.94,kind='wood')
end=material('Fresh end grain',(.55,.37,.20),.9,kind='wood')
iron=material('Blackened iron',(.145,.137,.12),.61,.58,'metal')
rust=material('Brown oxidized iron',(.32,.17,.094),.82,.38,'metal')
brass=material('Worn brass',(.50,.34,.14),.42,.68,'metal')
stone=material('Weathered granite',(.36,.32,.27),.98,kind='stone')
stone2=material('Sandstone',(.49,.41,.30),.99,kind='stone')
ash=material('Charcoal and ash',(.10,.083,.068),.99,kind='stone')
leather=material('Oxblood saddle leather',(.31,.115,.047),.8,kind='metal')
leatherDark=material('Soot-brown leather',(.15,.068,.03),.88,kind='metal')
thread=material('Saddle stitch',(.70,.51,.27),.86)
canvas=material('Sage wool bedroll',(.30,.36,.26),.95,kind='cloth')
canvasEnd=material('Natural wool',(.55,.50,.35),.95,kind='cloth')
enamel=material('Midnight cobalt speckled enamel',(.10,.22,.30),.30,.28,'metal')
enamel2=material('Ivory enamel',(.75,.68,.52),.36,.15,'metal')
glass=material('Amber lantern glass',(.70,.51,.28),.17,.02,alpha=.24)
coffee=material('Dark coffee',(.058,.029,.012),.20)
def bevel(o,w=.006):
 if w:
  m=o.modifiers.new('Worn edges','BEVEL');m.width=w;m.segments=2
  n=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 return o
def box(name,pos,dim,mat,w=.004,rot=None):
 bpy.ops.mesh.primitive_cube_add(size=1,location=pos);o=bpy.context.object;o.dimensions=dim
 if rot:o.rotation_euler=rot
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);parent(o,name,mat)
 return bevel(o,w)
def ball(name,pos,scale,mat,ico=False):
 if ico:bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=pos)
 else:bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=1,location=pos)
 o=bpy.context.object;o.scale=scale;parent(o,name,mat,True);return o
def tube(name,a,b,r,mat,r2=None,verts=12):
 a,b=Vector(a),Vector(b);d=b-a
 if r2 is None:r2=r
 bpy.ops.mesh.primitive_cone_add(vertices=verts,radius1=r,radius2=r2,depth=d.length,location=(a+b)*.5)
 o=bpy.context.object;o.rotation_mode='QUATERNION';o.rotation_quaternion=d.to_track_quat('Z','Y');return parent(o,name,mat,True)
def beam(name,a,b,w,h,mat):
 a,b=Vector(a),Vector(b);d=b-a
 o=box(name,(a+b)*.5,(w,h,d.length),mat,.004)
 o.rotation_mode='QUATERNION';o.rotation_quaternion=d.to_track_quat('Z','Y');return o
def curve(name,points,r,mat,cyclic=False):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=8;cu.bevel_depth=r;cu.bevel_resolution=2
 sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(points)-1);sp.use_cyclic_u=cyclic
 for p,v in zip(sp.bezier_points,points):
  p.co=v;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 o=bpy.data.objects.new(name,cu);scene.collection.objects.link(o);return parent(o,name,mat)
def torus(name,pos,r,minor,mat,axis=(0,0,1)):
 bpy.ops.mesh.primitive_torus_add(major_segments=24,minor_segments=8,major_radius=r,minor_radius=minor,location=pos)
 o=bpy.context.object;o.rotation_mode='QUATERNION';o.rotation_quaternion=Vector(axis).to_track_quat('Z','Y');return parent(o,name,mat,True)
def lathe(name,profile,mat,segments=32):
 vs=[];fs=[]
 for z,r in profile:
  for i in range(segments):
   a=i*2*pi/segments;vs.append((r*cos(a),r*sin(a),z))
 for j in range(len(profile)-1):
  for i in range(segments):
   k=j*segments+i;l=j*segments+(i+1)%segments;fs.append((k,l,l+segments,k+segments))
 me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new(name,me);scene.collection.objects.link(o)
 uv=me.uv_layers.new(name='UVMap')
 for f in me.polygons:
  i=f.index%segments;j=f.index//segments
  for k,l in enumerate(f.loop_indices):
   uv.data[l].uv=((i+(k in (1,2)))/segments,(j+(k in (2,3)))/max(1,len(profile)-1))
 return parent(o,name,mat,True)
def log(name,a,b,r,material=woodDark,ends=True):
 a,b=Vector(a),Vector(b);d=(b-a).normalized();u=d.cross(Vector((0,0,1)))
 if u.length<.1:u=Vector((1,0,0))
 u.normalize();v=d.cross(u)
 tube(name,a,b,r,material,r*random.uniform(.88,1.08),16)
 for i in range(11):
  ang=i*2*pi/11;vec=u*cos(ang)+v*sin(ang)
  start=a+d*.025+vec*r*.98;finish=b-d*.025+vec*r*.91
  curve('Raised weathered bark ridge',[start,start.lerp(finish,.50)+vec*r*.06,finish],r*.045,woodDark if i%3 else wood2)
 if ends:
  for p,n in [(a,-d),(b,d)]:
   tube('Exposed end grain',p,p+n*.003,r*.87,end,verts=20)
   for k in (1,2,3):torus('Growth ring',p+n*.004,r*(.2+k*.18),r*.012,woodDark,n)
   curve('Split in end grain',[p+n*.006,p+u*r*.32+n*.007,p+u*r*.78+v*r*.13+n*.007],r*.016,woodDark)
def nail(pos):
 ball('Hammered square nail',pos,(.007,.007,.0035),iron,True)

# Fire ring: individually shaped stones and layered burnt logs. Flames stay in JS.
asset('Campfire')
ball('Ash hearth',(0,0,.008),(.365,.31,.013),ash)
for i in range(12):
 a=i*2*pi/12;r=.30+random.uniform(-.024,.024)
 o=ball('Uneven river stone',(r*cos(a),r*sin(a),.055),(.105+random.random()*.03,.075+random.random()*.025,.06+random.random()*.04),stone if i%3 else stone2,True);o.rotation_euler=(random.random()*.4,random.random()*.4,a+.4)
for i,(a,b,r) in enumerate([((-.23,-.12,.10),(.20,.10,.21),.055),((.16,-.20,.11),(-.12,.19,.20),.061),((-.19,.14,.12),(.18,-.11,.14),.048),((-.09,-.19,.15),(.10,.19,.19),.036)]):log('Charred split log',a,b,r,ash)
for i in range(17):
 a=random.random()*2*pi;r=random.random()*.21;ball('Cold charcoal',(r*cos(a),r*sin(a),.045),(.025,.032,.022),ash,True)

# Stout cedar post with forged hanging hook, hardware, and separate lamp pivot.
asset('LanternPost')
box('Squared, hand-hewn cedar upright',(0,0,.84),(.105,.10,1.68),wood2,.010)
box('End grain top',(0,0,1.68),(.112,.11,.030),end,.007)
box('Cross arm',(-.18,0,1.59),(.46,.078,.081),wood,.006)
beam('Diagonal brace',(-.033,0,1.27),(-.29,0,1.55),.052,.059,wood2)
for z in (.18,1.46,1.60):
 box('Forged binding strap',(0,0,z),(.117,.113,.027),iron,.004)
for z in (.24,.50,.77,1.05,1.28):
 x=random.uniform(-.032,.03)
 curve('Lengthwise split',[(x,-.051,z),(x+.006,-.053,z+.075),(x-.003,-.051,z+.16)],.0016,woodDark)
for x,z in [(0,1.59),(-.13,1.59),(-.30,1.59),(0,1.28)]:
 ball('Iron bolt head',(x,-.052,z),(.011,.008,.011),iron,True)
curve('Hand-forged hanging hook',[(-.32,0,1.57),(-.32,0,1.62),(-.32,-.024,1.64),(-.32,-.049,1.61),(-.32,-.026,1.58)],.007,iron)

asset('Lantern')
torus('Suspension ring',(0,0,-.021),.021,.005,iron,axis=(0,1,0))
curve('Hinged bail',[(-.062,0,-.14),(-.054,0,-.07),(0,0,-.035),(.054,0,-.07),(.062,0,-.14)],.006,iron)
lathe('Vented metal chimney',[(-.17,.081),(-.155,.085),(-.133,.060),(-.11,.045),(-.102,.035),(-.095,0)],iron,24)
for i in range(8):
 a=i*2*pi/8;ball('Cap rivet',(.055*cos(a),.055*sin(a),-.149),(.006,.006,.005),brass,True)
lathe('Pressed oil reservoir',[(-.359,0),(-.359,.064),(-.345,.077),(-.327,.078),(-.316,.064),(-.309,.048),(-.309,0)],iron)
lathe('Blown amber globe',[(-.315,.044),(-.302,.054),(-.264,.061),(-.220,.060),(-.183,.044),(-.17,.041)],glass)
for z,r in [(-.178,.060),(-.316,.063),(-.338,.073)]:torus('Brass globe collar',(0,0,z),r,.005,brass)
for i in range(4):
 a=pi/4+i*pi/2
 curve('Protective iron cage',[(.058*cos(a),.058*sin(a),-.337),(.074*cos(a),.074*sin(a),-.27),(.065*cos(a),.065*sin(a),-.18)],.0048,iron)
tube('Wick control shaft',(.047,0,-.311),(.090,0,-.311),.006,brass)
tube('Knurled wick knob',(.088,0,-.311),(.100,0,-.311),.013,brass,verts=10)

# Fire-side seat at matching sitting height.
asset('FireBench')
for x in (-.27,.27):log('Stump trestle',(x,0,.015),(x,0,.392),.105,wood,True)
for y in (-.105,.105):
 box('Split-log seat plank',(0,y,.416),(.80,.212,.067),wood2,.011)
 for x in (-.27,.27):nail((x,y,.452))
beam('Low cross stretcher',(-.27,0,.16),(.27,0,.16),.07,.06,wood)
for x in (-.34,.17):
 curve('Seat check',[(x,-.20,.451),(x+.015,-.13,.452),(x-.01,-.04,.452)],.0015,woodDark)

# Crate with planked lid, recessed handle and steel nail heads; sits at coffee table height .67.
asset('SupplyCrate')
W,D,H=.66,.49,.66
for y in (-D/2,D/2):
 for i in range(5):box('Rough-sawn front board',(0,y,.06+i*.128),(W,.029,.125),wood if i%2 else wood2,.005)
for x in (-W/2,W/2):
 for i in range(5):box('Rough-sawn end board',(x,0,.06+i*.128),(.028,D-.02,.125),wood2 if i%2 else wood,.006)
for x in (-.277,.277):
 for y in (-.262,.262):
  box('Corner cleat',(x,y,.33),(.067,.036,.66),woodDark,.006)
  for z in (.075,.25,.42,.59):ball('Square nail head',(x,y+(.021 if y>0 else -.021),z),(.006,.003,.006),iron,True)
for x in (-.25,-.125,0,.125,.25):box('Lid board',(x,0,.653),(.127,.50,.037),wood2,.004)
for y in (-.19,.19):box('Lid reinforcing batten',(0,y,.676),(.65,.050,.032),wood,.005)
beam('Diagonal front brace',(-.27,-.272,.08),(.27,-.272,.61),.045,.048,woodDark)
for x in (-.347,.347):
 curve('Worn rope handle',[(x,-.12,.50),(x,-.085,.40),(x,.085,.40),(x,.12,.50)],.008,thread)
 for y in (-.12,.12):ball('Rope anchor pin',(x,y,.50),(.016,.017,.015),iron,True)

# Authentic enamel coffee pot with tapered body, spout, lid and loop handle.
asset('CoffeePot')
lathe('Enamel coffee boiler',[(.0,0),(.005,.083),(.02,.098),(.06,.104),(.17,.082),(.225,.063),(.231,.069),(.235,.062)],enamel)
torus('Rolled rim',(0,0,.235),.065,.004,iron)
lathe('Domed lid',[(.235,.065),(.251,.058),(.264,.037),(.267,0)],enamel)
ball('Lid wooden knob',(0,0,.282),(.020,.020,.014),woodDark)
curve('Tapered pouring spout',[(.082,0,.08),(.135,0,.097),(.17,0,.145),(.187,0,.213)],.026,enamel)
# hollow-looking mouth on the spout.
tube('Open spout lip',(.187,0,.211),(.191,0,.226),.022,iron,r2=.025)
ball('Dark spout opening',(.191,0,.227),(.017,.017,.004),ash)
curve('Loop handle',[(-.070,0,.221),(-.155,0,.251),(-.169,0,.132),(-.092,0,.052)],.014,iron)
for i in range(12):
 a=random.random()*pi*2;z=random.uniform(.025,.18);r=.103-(z-.06)*.18
 ball('Chipped enamel',((r+.001)*cos(a),(r+.001)*sin(a),z),(.004,.004,.003),rust,True)

asset('Mug')
lathe('Rolled enamel mug',[(.0,0),(.004,.053),(.015,.059),(.107,.062),(.113,.061),(.114,.054),(.101,.053),(.011,.049),(.009,0)],enamel2)
torus('Black rolled lip',(0,0,.111),.060,.0035,iron)
lathe('Coffee surface',[(.093,0),(.093,.051)],coffee)
curve('C-shaped mug handle',[(.058,0,.095),(.103,0,.096),(.111,0,.059),(.098,0,.023),(.058,0,.027)],.008,enamel2)
for i in range(5):
 a=random.random()*2*pi;ball('Enamel chip',(.061*cos(a),.061*sin(a),random.uniform(.025,.095)),(.003,.003,.002),rust,True)

# Rolled wool blanket with straps, spiral rolled ends and buckled leather.
asset('Bedroll')
tube('Wool blanket roll',(-.35,0,.15),(.35,0,.15),.146,canvas,verts=32)
for x in (-.352,.352):
 sign=1 if x>0 else -1
 tube('End of folded wool',(x,0,.15),(x+sign*.003,0,.15),.139,canvasEnd,verts=32)
 pts=[]
 for i in range(88):
  t=i/87;r=.007+t*.128;a=t*pi*7;pts.append((x+sign*.007,r*cos(a),.15+r*sin(a)))
 curve('Rolled fabric spiral',pts,.004,canvas)
for x in (-.23,.23):
 tube('Leather bedroll tie',(x-.019,0,.15),(x+.019,0,.15),.150,leatherDark,verts=32)
 box('Bedroll buckle',(x,-.016,.302),(.047,.042,.009),brass,.004)
 box('Buckle inner',(x,-.016,.307),(.025,.022,.004),leatherDark,.003)
 for i in range(4):ball('Leather belt hole',(x,-.065+i*.018,.301),(.003,.003,.002),ash)

# Working saddle on low wooden rack. Stylized shaped leather, trimmed with brass and stitches.
asset('SaddleRack')
for y in (-.205,.205):
 beam('Saddle trestle',(-.25,y,.0),(0,y,.48),.062,.062,wood2)
 beam('Saddle trestle',(.25,y,.0),(0,y,.48),.062,.062,wood)
 beam('Trestle stretcher',(-.16,y,.17),(.16,y,.17),.046,.041,woodDark)
beam('Saddle rack ridge',(0,-.28,.49),(0,.28,.49),.09,.09,woodDark)
# saddle seat surface is a split leather patch with shaped curvature, local front is -Y.
asset('Saddle')
def saddle_patch(name,side,material):
 vs=[];fs=[];nx,ny=12,18
 for i in range(nx+1):
  u=i/nx
  for j in range(ny+1):
   v=j/ny;y=-.25+.50*v
   x=side*(.025+u*(.20+.025*sin(pi*v)))
   z=.21-.22*u**1.7+.04*cos((v-.15)*2*pi)+.035*sin(v*pi)
   vs.append((x,y,z))
 for i in range(nx):
  for j in range(ny):
   k=i*(ny+1)+j;fs.append((k,k+1,k+ny+2,k+ny+1))
 me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new(name,me);scene.collection.objects.link(o);parent(o,name,material,True)
 uv=me.uv_layers.new()
 for f in me.polygons:
  i=f.index//ny;j=f.index%ny
  for k,loop in enumerate(f.loop_indices):uv.data[loop].uv=((i+(k>=2))/nx,(j+(k in (1,2)))/ny)
 m=o.modifiers.new('Leather thickness','SOLIDIFY');m.thickness=.012
for side in (-1,1):
 saddle_patch('Shaped leather skirt',side,leather)
 curve('Burnished skirt piping',[(side*.035,-.25,.23),(side*.19,-.25,.07),(side*.24,0,.01),(side*.19,.25,.07),(side*.04,.25,.22)],.009,leatherDark)
 for i in range(15):
  y=-.215+i*.031;ball('Saddle stitch',(side*.224,y,.034+.03*cos(y*12)),(.004,.003,.0025),thread)
 box('Hanging fender',(side*.205,.02,-.066),(.031,.16,.22),leatherDark,.010)
 beam('Stirrup strap',(side*.19,.02,-.11),(side*.235,.02,-.25),.033,.014,leather)
 curve('Iron stirrup',[(side*.24,-.056,-.22),(side*.25,-.075,-.29),(side*.26,.075,-.29),(side*.24,.056,-.22)],.011,iron,True)
 ball('Concho',(side*.205,-.12,.10),(.012,.023,.023),brass)
ball('Curved saddle seat',(0,.005,.215),(.145,.205,.061),leatherDark)
ball('Raised cantle',(0,.185,.255),(.147,.07,.086),leather)
ball('Front pommel',(0,-.20,.24),(.14,.073,.08),leather)
tube('Saddle horn',(0,-.20,.27),(0,-.20,.345),.027,leatherDark,r2=.032)
ball('Brass horn cap',(0,-.20,.352),(.044,.037,.018),brass)

# Ladder-back rocking chair: genuinely curved rockers and separate rails.
asset('RockingChair')
for x in (-.26,.26):
 curve('Steam-bent rocker',[(x,-.48,.11),(x,-.33,.045),(x,0,.018),(x,.33,.045),(x,.46,.11)],.038,wood2)
 beam('Front leg',(x,-.23,.06),(x,-.20,.46),.052,.052,wood)
 beam('Rear upright',(x,.25,.065),(x,.30,1.00),.053,.053,wood2)
 beam('Side seat rail',(x,-.23,.435),(x,.25,.435),.042,.055,woodDark)
 beam('Lower stretcher',(x,-.22,.22),(x,.25,.22),.025,.033,wood)
 beam('Arm support',(x,-.15,.46),(x,-.19,.68),.034,.034,wood)
 curve('Rounded arm rest',[(x,-.32,.685),(x,-.15,.69),(x,.10,.67),(x,.28,.68)],.036,wood2)
for y in (-.185,-.095,-.005,.085,.175):box('Saddle-seat slat',(0,y,.47),(.54,.091,.043),wood2,.008)
for z in (.60,.76,.91):
 curve('Curved ladder-back slat',[(-.25,.27,z),(0,.30,z+.015),(.25,.27,z)],.035,wood)
for y in (-.20,.22):beam('Cross stretcher',(-.26,y,.26),(.26,y,.26),.035,.035,woodDark)
for x in (-.26,.26):
 ball('Turned finial',(x,.30,1.017),(.036,.036,.037),wood2)
 for z in (.60,.76,.91):ball('Oak dowel',(x,.239,z),(.009,.005,.009),end,True)

# Place assets in a campsite for the editable Blender scene and asset showcase.
places={
 'Campfire':(-1.45,-.22,0),'FireBench':(-.57,-.20,0),'LanternPost':(.60,.84,0),
 'Lantern':(.28,.84,1.60),'SupplyCrate':(1.28,-.16,0),'CoffeePot':(1.15,-.16,.70),'Mug':(1.49,-.19,.70),
 'Bedroll':(-1.43,1.16,0),'SaddleRack':(1.56,1.12,0),'Saddle':(1.56,1.12,.53),'RockingChair':(-.49,1.15,0)
}
for k,p in places.items():assets[k].location=p
assets['FireBench'].rotation_euler.z=pi/2
assets['RockingChair'].rotation_euler.z=-.20
assets['Saddle'].rotation_euler.z=.20
group=None
bpy.context.view_layer.update()
# Studio preview (not exported). A copper-blue night set with warm pools of light.
ground=material('Dusty campsite floor',(.112,.089,.066),.96,kind='stone')
box('Preview only • desert floor',(0,0,-.06),(200,200,.1),ground,0)
world=bpy.data.worlds.new('Twilight') if not scene.world else scene.world
scene.world=world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.07,.10,.17,1);world.node_tree.nodes['Background'].inputs[1].default_value=.38
def area(name,pos,power,col,size,target=(0,0,.6)):
 bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.name=name;o.data.energy=power;o.data.color=col;o.data.shape='DISK';o.data.size=size;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Warm key',(-3,-4,4),520,(1,.74,.48),4)
area('Cool sky rim',(3,2,4),650,(.46,.66,1),4)
area('Soft front fill',(1,-6,3),350,(.84,.90,1),5)
area('Campfire glow',(-1.45,-.22,.30),28,(1,.25,.055),.4,target=(-.57,-.2,.3))
area('Lantern glow',(.28,.84,1.35),10,(1,.55,.22),.16,target=(.6,.84,0))
bpy.ops.object.camera_add(location=(3.6,-6.9,4.6));cam=bpy.context.object;cam.name='Campsite showcase';cam.rotation_euler=(Vector((0,.40,.64))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=5.25;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=False;scene.cycles.adaptive_threshold=.045;scene.render.resolution_x=1440;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
# Set the easy-to-edit studio camera composition and pack all textures.
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(repo/'art'/'Bob_Campsite_Props.blend'),compress=True)
print('SOURCE SAVED',len(assets),'assets',sum(len(v) for v in pieces.values()),'editable pieces',flush=True)
# Render before the asset groups are merged so preview exactly matches source.
if preview:
 scene.render.filepath=str(preview);bpy.ops.render.render(write_still=True)
# Keep group origin and separate interactive assets; merge each one's mesh pieces by
# material into one glTF mesh. This reduces browser draw calls dramatically.
for name,root in assets.items():
 root.location=(0,0,0);root.rotation_euler=(0,0,0)
 bpy.context.view_layer.update()
 objs=[]
 for o in pieces[name]:
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
  if o.type=='CURVE':bpy.ops.object.convert(target='MESH');o=bpy.context.object
  for m in list(o.modifiers):
   try:bpy.ops.object.modifier_apply(modifier=m.name)
   except RuntimeError:pass
  objs.append(o)
 bpy.ops.object.select_all(action='DESELECT')
 for o in objs:o.select_set(True)
 bpy.context.view_layer.objects.active=objs[0]
 bpy.ops.object.join();mesh=bpy.context.object;mesh.name=name+' • geometry'
 root.location=(0,0,0)
 bpy.context.view_layer.update()
 print('ASSET',name,len(mesh.data.vertices),len(mesh.data.polygons),flush=True)
bpy.ops.object.select_all(action='DESELECT')
for root in assets.values():
 root.select_set(True)
 for o in root.children:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(repo/'models'/'campsite.glb'),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False,export_image_format='AUTO')
print('CAMP PACK EXPORTED',flush=True)
