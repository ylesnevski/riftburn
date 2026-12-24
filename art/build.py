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
            family='Volt' if name=='Aid' else 'Kiln' if name=='Vase' else name
            mesh.materials.append(texture(m,palette[i],family))
        else: mesh.materials.append(m)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'art'/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(root/'assets'/(name+'.glb')),export_format='GLB',use_selection=True,export_tangents=True)
    bpy.data.objects.remove(obj,do_unlink=True)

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

from predators import build_enemies
build_enemies()

from marrow import build_marrow
build_marrow()

from ossuary import build_ossuary
build_ossuary()
