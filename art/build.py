import bpy, bmesh, json
from math import sin, cos, pi, atan2
from mathutils import Matrix, Vector
from pathlib import Path
root=Path(__file__).resolve().parents[1]
import sys
sys.path.insert(0,str(root/'art'))
from surfaces import texture
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
mats=[]
palette=[]
def mat(name,color,light=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    rgba=tuple((c/255)**2.2 for c in bytes.fromhex(color))+(1,)
    p.inputs['Base Color'].default_value=rgba
    p.inputs['Metallic'].default_value=.22
    p.inputs['Roughness'].default_value=.55
    if light:
        p.inputs['Emission Color'].default_value=rgba
        p.inputs['Emission Strength'].default_value=light
    mats.append(m)
    palette.append(color)
for a in [('Carbon','171728'),('Steel','45465a'),('Ash','77788a'),('Oxide','9d3021'),('Gold','efa839'),('Fire','ff4710',3),('Core','ffcc66',4),('Ice','41efff',3),('Bone','e6c997'),('Blood','ea0d36',2)]:
    mat(*a)
bm=bmesh.new()
uv=bm.loops.layers.uv.new('UVMap')
model='Kiln'
def part(pos,size,m,angle=0,kind=0,axis='Y'):
    if not kind: vs=bmesh.ops.create_cube(bm,size=1)['verts']
    elif kind==1: vs=bmesh.ops.create_icosphere(bm,subdivisions=2,radius=.5)['verts']
    else: vs=bmesh.ops.create_cone(bm,cap_ends=True,segments=10,radius1=.5,radius2=.03 if kind==2 else .5,depth=1)['verts']
    # Project in primitive space so panels follow the rotation of each part.
    for f in {face for v in vs for face in v.link_faces}:
        f.material_index=m
        f.normal_update()
        normal=max(range(3),key=lambda j:abs(f.normal[j]))
        if kind>=2 and abs(f.normal.z)<.99:
            angles=[atan2(l.vert.co.y,l.vert.co.x)/(2*pi) for l in f.loops]
            for l,a in zip(f.loops,angles):
                if max(angles)-min(angles)>.5 and a<0: a+=1
                l[uv].uv=(a,l.vert.co.z+.5)
        else:
            i,j=[a for a in range(3) if a!=normal]
            for l in f.loops:
                def coord(k):
                    scale={'Kiln':2,'Volt':.1}.get(model,.56)
                    repeat=size[k]/scale
                    if model=='Kiln' and m in (0,1) and repeat>.72:
                        repeat=max(1,round(repeat))
                    return (l.vert.co[k]+.5)*repeat
                u,v=coord(i),coord(j)
                if model=='Kiln' and normal==2 and size[0]==1.975:
                    for _ in range(int(pos[0]*2+pos[1]*3+pos[0]*pos[1])//2%4):
                        u,v=1-v,u
                l[uv].uv=(u,v)
    t=Matrix.Translation(pos) @ Matrix.Rotation(angle,4,axis) @ Matrix.Diagonal((*size,1))
    for v in vs:
        v.co=t@v.co
def ring(y,h,r,w,d,m,n=32):
    for i in range(n):
        a=i*2*pi/n
        part((r*sin(a),y,h+r*cos(a)),(6.32*r/n,d,w),m,a)
def save(name):
    global bm,uv
    mesh=bpy.data.meshes.new(name)
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    bm.to_mesh(mesh)
    bm.free()
    bm=bmesh.new()
    uv=bm.loops.layers.uv.new('UVMap')
    used={p.material_index for p in mesh.polygons}
    for i,m in enumerate(mats):
        if i in used and i in (0,1,2,3,4,8):
            family='Demon' if name in ('Imp','Warden') else 'Volt' if name=='Aid' else 'Kiln' if name=='Vase' else name
            mesh.materials.append(texture(m,palette[i],family))
        else: mesh.materials.append(m)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'art'/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(root/'assets'/(name+'.glb')),export_format='GLB',use_selection=True,export_tangents=True)
    bpy.data.objects.remove(obj,do_unlink=True)

# Blender +Y is the firing direction, exported as -Z.
part((0,0,-.17),(24,24,.25),0)
for i in range(-6,6):
    for j in range(-6,6):
        x,y=i*2+1,j*2+1
        part((x,y,-.066),(1.975,1.975,.13),1 if (i+j)%3 else 0)
        for s in [-1,1]:
            part((x+s*.88,y+.86,.001),(.09,.07,.01),2)
for s in [-1,1]:
    for x in [2,8]:
        part((s*x,0,.002),(.09,24,.015),5)
        for j in range(-11,12):
            part((s*(x+.22),j,.006),(.16,.42,.015),4,-s*.45,axis='Z')
    for swap in [False,True]:
        def wall(x,y,h,w,d,z,m):
            part((y,x,h) if swap else (x,y,h),(d,w,z) if swap else (w,d,z),m)
        wall(0,s*12.3,3,24,.6,6,0)
        for j in range(-10,11,4):
            wall(j,s*11.96,2.7,3.8,.14,5.3,1)
            for k in range(7): wall(j,s*11.85,1.3+k*.32,2.8,.17,.19,0)
            wall(j,s*11.7,4.6,2.9,.2,.11,5)
            wall(j,s*11.72,.35,3.9,.3,.5,3)
        for j in range(-12,13,4):
            h=7+cos(j*8)
            wall(j,s*11.8,h/2,.77,.75,h,0)
            wall(j,s*11.4,3,.45,.12,5.7,3)
            wall(j,s*11.3,3.6,.09,.08,4,6)
            wall(j,s*11.8,h+.9,.7,.7,1.8,1)
        wall(0,s*11.86,5.8,24,.6,.35,2)
        wall(0,s*11.56,5.7,24,.05,.06,5)
blocks=[]
for x in [-5,5]:
    for y in [-4,4]:
        blocks.append([x,-y])
        for z,w,h,m in [(.25,2.6,.5,0),(.55,2.34,.1,5),(2.3,2.2,3.4,1),(4,2.4,.28,3),(4.25,2.45,.12,6),(4.6,2.6,.55,0),(6,1.75,2.5,0)]:
            part((x,y,z),(w,w,h),m)
        for a in [-1,1]:
            for b in [-1,1]:
                part((x+a,y+b,2.2),(.32,.32,3.5),0)
                part((x+a*1.17,y+b,2.6),(.04,.12,2.1),5)
            for j in range(5): part((x,y+a*1.12,1+j*.21),(1.3,.09,.1),2)
(root/'assets/cover.json').write_text(json.dumps(blocks))
part((0,11.1,3.5),(7,.5,7),0)
for r,w,m,y in [(3.3,.55,1,10.7),(3.1,.09,6,10.45),(2.8,.36,3,10.5),(2.55,.14,5,10.4),(2.3,.04,9,10.4)]:
    ring(y,3.5,r,w,.2,m)
for s in [-1,1]:
    part((s*.78,10.5,3.5),(.25,.2,3.6),5,s*.4)
    part((s*.66,10.5,3.7),(.2,.2,2),6,-s*.72)
save('Kiln')
# Pistol
model='Volt'
part((0,-.04,-.105),(.058,.085,.18),0,-.25,axis='X')
for y,w,h,l,m in [(.1,.085,.089,.37,0),(.13,.092,.057,.25,2),(.08,.095,.044,.18,3),(-.052,.09,.075,.08,1)]:
    part((0,y,0),(w,l,h),m)
for i in range(6): part((0,.04+i*.026,.045),(.073,.013,.012),1)
for s in [-1,1]:
    part((s*.033,-.064,.052),(.012,.045,.02),2)
    part((s*.033,-.087,.052),(.006,.004,.011),7)
    part((s*.048,.084,.005),(.004,.14,.006),7)
for y,r,l,m in [(.268,.09,.09,0),(.305,.091,.012,7),(.332,.095,.04,1),(.354,.068,.01,0),(.36,.042,.005,7)]:
    part((0,y,0),(r,r,l),m,pi/2,3,'X')
part((0,.248,.055),(.009,.014,.019),7)
save('Volt')
model='Demon'
for heavy in [False,True]:
    part((0,.04,0),(1.14,.91,1.12),3 if not heavy else 1,kind=1)
    part((0,-.29,-.04),(.89,.49,.79),0,kind=1)
    for s in [-1,1]:
        part((s*.48,0,.40),(.34,.34,.72),8,s*.72,3)
        part((s*.765,0,.94),(.36,.36,.66),8,s*.24,2)
        part((s*.225,-.486,.085),(.49,.16,.2),3 if heavy else 8,-s*.36)
        part((s*.185,-.547,-.023),(.27,.066,.089),6,-s*.29)
        part((s*.34,-.415,-.22),(.19,.24,.31),8,s*.45,1)
        for j in range(3): part((s*(.047+j*.083),-.49,-.29),(.076,.097,.18+j*.05),8,pi,2)
        if heavy:
            part((s*.62,0,-.2),(.45,.63,.54),3,kind=1)
            part((s*.62,-.3,-.2),(.3,.3,.4),0,pi/2,3,'X')
            part((s*.62,-.51,-.2),(.21,.21,.03),5,pi/2,3,'X')
    part((0,-.455,.29),(.15,.16,.22),9,kind=1)
    part((0,0,-.56),(.51,.52,.33),5,pi,2)
    save('Warden' if heavy else 'Imp')

# Double-sided field kit with a luminous green cross and reinforced corners.
model='Aid'
mat('Recovery','19ff68',2)
mat('Enamel','08763c')
part((0,0,0),(.72,.32,.54),11)
part((0,0,.345),(.32,.08,.05),0)
for s in [-1,1]:
    part((s*.14,0,.30),(.05,.08,.09),0)
    part((0,s*.164,0),(.46,.018,.45),0)
    part((0,s*.18,0),(.13,.04,.39),10)
    part((0,s*.18,0),(.39,.04,.13),10)
    part((s*.366,0,0),(.02,.2,.08),10)
    for z in [-.22,.22]:
        part((s*.317,0,z),(.11,.37,.11),0)
        part((s*.317,0,z),(.07,.38,.027),10)
save('Aid')

# Turned ceramic with a hollow lip, a gold foot and a luminous diamond band.
model='Vase'
mat('Glaze','116c82')
profile=[(.01,-.54),(.24,-.54),(.26,-.5),(.24,-.46),(.355,-.22),
         (.375,-.13),(.375,-.10),(.375,.1),(.375,.13),(.35,.24),
         (.19,.38),(.18,.47),(.235,.48),(.235,.54),(.155,.54),(.155,.32),(.01,.31)]
bands=[4,4,4,12,12,4,12,4,12,12,12,4,4,4,12,12]
segments=20
rows=[[bm.verts.new((r*cos(i*2*pi/segments),r*sin(i*2*pi/segments),z))
       for i in range(segments)] for r,z in profile]
for j,m in enumerate(bands):
    for i in range(segments):
        k=(i+1)%segments
        f=bm.faces.new((rows[j][i],rows[j][k],rows[j+1][k],rows[j+1][i]))
        f.material_index=m
        for loop,u,v in zip(f.loops,[i,i+1,i+1,i],[j,j,j+1,j+1]):
            loop[uv].uv=(u/segments*3,v*.13)
for i in range(10):
    a=(2*i+.5)*2*pi/segments
    for side in (-1,1):
        for top in (-1,1):
            part((.372*cos(a)-side*.036*sin(a),.372*sin(a)+side*.036*cos(a),top*.036),
                 (.013,.112,.016),7,-side*top*pi/4,axis='X')
            # Rotate each inlay around its own center to follow the vessel.
            center=Vector((.372*cos(a)-side*.036*sin(a),.372*sin(a)+side*.036*cos(a),top*.036))
            for v in list(bm.verts)[-8:]:
                v.co=center+Matrix.Rotation(a,3,'Z')@(v.co-center)
save('Vase')
