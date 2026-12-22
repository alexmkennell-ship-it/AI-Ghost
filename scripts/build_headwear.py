"""Original fitted headwear for the possession costumes, in metre-scale
coordinates relative to a seat just above Bob's brow. X width, -Y forward,
Z up. No third-party artwork or external downloads are needed."""
import bpy, math, random
from mathutils import Vector

def build_headwear():
    objects=[]
    def fabric(name, rgb, grain=.11, metallic=0):
        m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*rgb,1)
        bs=m.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Base Color'].default_value=(*rgb,1)
        bs.inputs['Roughness'].default_value=.88 if not metallic else .42
        bs.inputs['Metallic'].default_value=metallic
        if grain:
            # Small, baked weave/nap texture. Repeat seamlessly, gloss-free.
            size=128;im=bpy.data.images.new(name+' woven cloth',width=size,height=size,alpha=False)
            rng=random.Random(name);pixels=[]
            for j in range(size):
                for i in range(size):
                    noise=rng.uniform(-grain,grain)+.025*math.sin(i*math.pi*.5)*math.sin(j*math.pi*.5)
                    pixels.extend([max(0,min(1,c*(1+noise))) for c in rgb]+[1])
            im.pixels.foreach_set(pixels);im.pack()
            tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=im;tex.extension='REPEAT'
            m.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
        return m
    navy=fabric('Captain • weathered midnight wool',(.053,.089,.143))
    navyEdge=fabric('Captain • bound navy edge',(.024,.036,.054))
    gold=fabric('Aged braid',(.50,.32,.105),.03,.35)
    felt=fabric('Professor • warm brown felt',(.18,.117,.072))
    feltEdge=fabric('Professor • dark grosgrain',(.072,.049,.035))
    metal=fabric('Professor • patinated brass',(.38,.30,.18),0,.72)
    straw=fabric('Addie • natural woven straw',(.68,.51,.30),.16)
    liner=fabric('Addie • cream fabric lining',(.69,.57,.43))
    rose=fabric('Addie • muted wine silk',(.39,.10,.15))
    ebony=fabric('Silas • charcoal beaver felt',(.049,.036,.052))
    wine=fabric('Silas • deep burgundy grosgrain',(.22,.036,.059))
    def surface(id,name,verts,faces,material,smooth=True,uv=None):
        d=bpy.data.meshes.new(name);d.from_pydata(verts,[],faces);d.update()
        o=bpy.data.objects.new('Hat_'+id+'__'+name,d);bpy.context.collection.objects.link(o)
        d.materials.append(material)
        layer=d.uv_layers.new(name='Fabric UV')
        for poly in d.polygons:
            poly.use_smooth=smooth
            for li in poly.loop_indices:
                vi=d.loops[li].vertex_index
                point=verts[vi]
                layer.data[li].uv=uv[vi] if uv else (point[0]*9+.5,(point[1]+point[2])*9+.5)
        objects.append(o);return o
    def ring_surface(id,name,rings,material,segments=64,cap=False):
        # Rings of x radius, y radius, Z height, center y, side curl amplitude.
        verts=[];uv=[];faces=[]
        for j,(rx,ry,z,cy,curve) in enumerate(rings):
            for i in range(segments):
                a=math.tau*i/segments
                verts.append((rx*math.cos(a),cy+ry*math.sin(a),z+curve*math.cos(2*a)))
                uv.append((i/segments*3,j/max(1,len(rings)-1)*2))
        for j in range(len(rings)-1):
            for i in range(segments):
                ni=(i+1)%segments
                faces.append((j*segments+i,j*segments+ni,(j+1)*segments+ni,(j+1)*segments+i))
        if cap:faces.append(tuple(range((len(rings)-1)*segments,len(rings)*segments)))
        return surface(id,name,verts,faces,material,uv=uv)
    def cord(id,name,points,radius,material):
        # Actual low-poly rolled trim/tubular metal, not a flat line.
        d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.resolution_u=1;d.bevel_depth=radius;d.bevel_resolution=2
        path=d.splines.new('POLY');path.points.add(len(points)-1)
        for p,xyz in zip(path.points,points):p.co=(*xyz,1)
        o=bpy.data.objects.new('Hat_'+id+'__'+name,d);bpy.context.collection.objects.link(o);o.data.materials.append(material)
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
        o=bpy.context.object;objects.append(o);return o
    def ellipse(id,name,rx,ry,z,cy,radius,mat,curve=0):
        pts=[(rx*math.cos(a),cy+ry*math.sin(a),z+curve*math.cos(2*a)) for a in [math.tau*i/64 for i in range(65)]]
        return cord(id,name,pts,radius,mat)
    # MERCER: weathered naval bicorne with the two folded felt panels.
    id='mercer'
    ring_surface(id,'low shaped crown',[(.071,.096,-.006,0,0),(.081,.104,.012,0,0),(.075,.098,.055,0,0),(.054,.075,.080,0,0),(.018,.024,.084,0,0),(.002,.002,.085,0,0)],navy,cap=True)
    for side in (-1,1):
        verts=[];uv=[];faces=[];top=[]
        # Broad lateral tips and a restrained central arch; front and rear
        # folds meet rather than being a giant horizontal board.
        for j in range(6):
            t=j/5
            for i in range(49):
                u=2*i/48-1;arch=max(0,1-u*u)
                x=u*(.094+.057*t)
                y=side*(.064+.038*arch+.002*math.sin(math.pi*t))*(1-.17*t)+.002
                z=-.010+.020*abs(u)+t*(.040+.080*arch**.75)
                verts.append((x,y,z));uv.append((i/16,t*2))
                if j==5:top.append((x,y,z))
                if j and i:
                    a=j*49+i;faces.append((a-50,a-49,a,a-1))
        o=surface(id,'front folded felt' if side==-1 else 'rear folded felt',verts,faces,navy,uv=uv)
        solid=o.modifiers.new('Bound wool thickness','SOLIDIFY');solid.thickness=.005
        bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=solid.name)
        cord(id,'aged upper braid',top,.0023,gold)
    # Small embroidered-looking cockade: simple loops sewn into the left
    # front fold, sized to the head instead of a giant shiny logo.
    x=-.065;y=-.091;z=.069
    cord(id,'cockade outer',[(x+.012*math.cos(a),y,z+.012*math.sin(a)) for a in [math.tau*i/28 for i in range(29)]],.002,gold)
    cord(id,'cockade stitch',[(x,y-.002,z-.009),(x,y-.002,z+.009)],.002,gold)
    # ASHCROFT: proper rounded derby with a turned, narrow brim.
    id='ashcroft'
    ring_surface(id,'rolled derby brim',[(.077,.102,-.006,0,0),(.100,.122,-.006,0,.001),(.122,.141,-.002,0,.006),(.123,.142,.004,0,.006),(.117,.137,.008,0,.005),(.093,.118,.007,0,.001),(.078,.102,.005,0,0)],felt)
    ellipse(id,'stitched brim edge',.121,.140,.004,0,.002,feltEdge,.006)
    ring_surface(id,'rounded crown',[(.079,.104,.001,0,0),(.084,.107,.019,0,0),(.082,.104,.043,0,0),(.071,.092,.067,0,0),(.052,.069,.083,0,0),(.025,.035,.091,0,0),(.002,.003,.092,0,0)],felt,cap=True)
    ring_surface(id,'grosgrain ribbon',[(.085,.108,.008,0,0),(.085,.108,.027,0,0)],feltEdge)
    # Fitted wire spectacles. The seat anchor puts the eyes at Z=-.064,
    # front at Y=-.09. No opaque lenses across the glowing eyes.
    for x in (-.031,.031):
        cord(id,'spectacle rim',[(x+.025*math.cos(a),-.092,-.064+.022*math.sin(a)) for a in [math.tau*i/40 for i in range(41)]],.0017,metal)
        s=1 if x>0 else -1
        cord(id,'spectacle temple',[(x+s*.024,-.092,-.064),(s*.064,-.045,-.061),(s*.065,.029,-.067)],.0016,metal)
    cord(id,'spectacle bridge',[(-.007,-.092,-.064),(0,-.096,-.060),(.007,-.092,-.064)],.0018,metal)
    # ADDIE: open face straw bonnet, small wine ribbon, shaped shell and
    # flared rim around temples; no broad flat disc or hanging square blocks.
    id='addie'
    def bonnet_strip(name,sections,mat):
        v=[];uv=[];faces=[];N=57
        for j,(y,rx,rz,cz) in enumerate(sections):
            for i in range(N):
                a=-.38+(math.pi+.76)*i/(N-1)
                v.append((rx*math.cos(a),y+.013*abs(math.cos(a))**2,cz+rz*math.sin(a)))
                uv.append((i/(N-1)*3,j/max(1,len(sections)-1)*2))
                if j and i:
                    k=j*N+i;faces.append((k-N-1,k-N,k,k-1))
        o=surface(id,name,v,faces,mat,uv=uv);solid=o.modifiers.new('Woven shell thickness','SOLIDIFY');solid.thickness=.003
        bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=solid.name)
        return v[-N:]
    bonnet_strip('shaped rear crown',[(.096,.018,.028,-.019),(.083,.059,.062,-.017),(.045,.081,.087,-.019),(-.013,.084,.091,-.020),(-.059,.086,.089,-.022)],straw)
    trim=bonnet_strip('curved flared brim',[(-.058,.086,.088,-.022),(-.082,.098,.098,-.026),(-.111,.114,.111,-.027),(-.123,.119,.114,-.028)],straw)
    cord(id,'wine bound brim',trim,.0032,rose)
    # A soft folded ribbon accent sits flush at one temple.
    for direction in (-1,1):
        v=[];f=[]
        for j in range(9):
            t=j/8;span=math.sin(math.pi*t)
            x=.096+.028*span;z=.034+direction*.022*span;y=-.080+.013*math.sin(math.tau*t)
            v.extend([(x-.003,y-.006*span,z),(x+.003,y+.006*span,z)])
            if j:f.append((2*j-2,2*j-1,2*j+1,2*j))
        surface(id,'folded ribbon loop',v,f,rose)
    cord(id,'ribbon knot',[(.098,-.088,.029),(.101,-.086,.039)],.004,rose)
    band=bonnet_strip('bonnet grosgrain band',[(-.023,.085,.092,-.019),(-.039,.087,.092,-.020)],rose)
    # Ribbon folds hug the side of the bonnet rather than floating.
    for s in (-1,1):
        cord(id,'side ribbon',[(s*.086,-.042,-.029),(s*.090,-.059,-.048),(s*.080,-.055,-.079)],.006,rose)
    # SILAS: shorter flared silk top hat, curved brim, narrow ribbon.
    id='silas'
    ring_surface(id,'curved top hat brim',[(.078,.102,-.006,0,0),(.102,.129,-.007,0,.003),(.131,.149,-.003,0,.008),(.133,.151,.002,0,.008),(.125,.142,.007,0,.006),(.096,.120,.007,0,.002),(.081,.105,.004,0,0)],ebony)
    ellipse(id,'rolled brim edge',.132,.150,.002,0,.0018,ebony,.008)
    ring_surface(id,'flared silk crown',[(.081,.106,.001,0,0),(.085,.108,.014,0,0),(.082,.105,.041,0,0),(.087,.108,.094,0,0),(.099,.113,.144,0,0),(.098,.112,.157,0,0),(.093,.106,.161,0,0),(.003,.003,.161,0,0)],ebony,cap=True)
    ring_surface(id,'burgundy grosgrain',[(.086,.110,.009,0,0),(.085,.109,.042,0,0)],wine)
    # A plain metal slide buckle off center, deliberately tiny.
    cord(id,'ribbon slide',[(-.061,-.089,.015),(-.061,-.089,.033),(-.039,-.102,.033),(-.039,-.102,.015),(-.061,-.089,.015)],.0017,gold)
    return objects
