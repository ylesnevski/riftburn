"""Build Skipper in meters. Blender +Y is the nose, +Z is up."""
from math import cos, sin, tau, pi, sqrt
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ART = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new('Caldera')
scene.world.color = (.32, .24, .26)
bpy.context.preferences.filepaths.save_version = 0


def finish(name, metal, rough, emission=0):
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    paint = nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'Enamel'
    paint.location = (-350, 240)
    mat.node_tree.links.new(paint.outputs['Color'], shader.inputs['Base Color'])
    if emission:
        shader.inputs['Emission Color'].default_value = (1, .19, .008, 1)
        shader.inputs['Emission Strength'].default_value = emission
    return mat


materials = [finish('Skipper enamel', .09, .61), finish('Brushed brass', .58, .34),
             finish('Amber running lights', 0, .3, 3.2)]
ivory, edge = 'ebd7b8', 'b79a7b'
iron, dark, trim = '504755', '221e29', '796663'
gold, bronze, amber = 'e4a449', 'a76429', 'ff6708'
hide, welt, russet = '712a23', '97482d', '4b211c'
rubber, tread, dust = '27222b', '493c3e', '514141'
palette = []
bm = bmesh.new()


def face(points, color):
    if color not in palette:
        palette.append(color)
    bm.faces.new(points).material_index = palette.index(color)


def loft(rows, color, closed=False):
    rings = [[bm.verts.new(p) for p in row] for row in rows]
    if closed:
        rings.append(rings[0])
    else:
        face(rings[0], color)
        face(rings[-1], color)
    for a, b in zip(rings, rings[1:]):
        for i in range(len(a)):
            face([a[i-1], a[i], b[i], b[i-1]], color)


def box(color, center, size, bevel=0, angle=0):
    rot = Matrix.Rotation(angle, 3, 'X')
    origin = Vector(center)
    verts = bmesh.ops.create_cube(bm, size=1)['verts']
    for v in verts:
        v.co = origin + rot @ Vector([u*d for u, d in zip(v.co, size)])
    if color not in palette:
        palette.append(color)
    index = palette.index(color)
    for v in verts:
        for f in v.link_faces:
            f.material_index = index
    if bevel:
        edges = {e for v in verts for e in v.link_edges}
        bmesh.ops.bevel(bm, geom=list(edges), offset=bevel, segments=1, affect='EDGES', material=index)


def rod(color, a, b, r, end=None, n=8):
    axis = Vector(b) - Vector(a)
    rot = axis.to_track_quat('Z', 'Y').to_matrix()
    loft([[Vector(p) + rot @ Vector((w*cos(i*tau/n), w*sin(i*tau/n), 0))
           for i in range(n)] for p, w in [(a, r), (b, end or r)]], color)


def beam(color, points, radius):
    for a, b in zip(points, points[1:]):
        rod(color, a, b, radius)


def save(name):
    global bm
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    bm = bmesh.new()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    colors = [palette[p.material_index] for p in mesh.polygons]
    for m in materials:
        mesh.materials.append(m)
    layer = mesh.color_attributes.new(name='Enamel', type='BYTE_COLOR', domain='CORNER')
    for p, hexcode in zip(mesh.polygons, colors):
        p.material_index = 2 if hexcode == amber else int(hexcode in (gold, bronze))
        rgb = tuple(v/255 for v in bytes.fromhex(hexcode))
        for loop in p.loop_indices:
            layer.data[loop].color_srgb = (*rgb, 1)
    return obj


# Long-travel chassis. The cockpit stays human-sized between the outriggers.
track = 1.08  # Half the wheel track
axle = 1.04   # Half the wheelbase
radius = .462
box(dark, (0, 0, .424), (.66, 2.65, .178), .054)
box(iron, (0, 0, .518), (.843, 2.1, .108), .033)
box(dark, (0, -.06, .567), (.78, 1.24, .061), .02)


def panel(color, side, x, depth, profile):
    loft([[(side*u, y, z) for y,z in profile] for u in (x, x+depth)], color)


for s in (-1, 1):
    panel(iron,s,.358,.103,[(-1.22,.55),(-.95,.389),(.83,.379),(1.2,.56),
                            (.54,.669),(.28,.65),(-.16,.65),(-.55,.783),(-.88,.8)])
    panel(dark,s,.462,.02,[(-.74,.424),(.634,.425),(.489,.565),(-.571,.568)])
    panel(ivory,s,.463,.047,[(-1.25,.78),(-.933,.55),(-.388,.586),(-.484,.713),
                               (-.671,.797),(-.866,1.016),(-1.139,1.018)])
    panel(trim,s,.42,.053,[(-.681,.686),(-.37,.664),(-.259,.598),(.405,.6),
                           (.51,.768),(-.015,.681),(-.535,.815)])
    for y in (-.58,.33):
        rod(trim,(s*.478,y,.488),(s*.492,y,.488),.018,n=6)
save('Keel')


def shell(color, rows):
    loft([[(-w+.06,y,low),(w-.06,y,low),(w,y,low+.055),
           (w,y,high-.07),(w*.73,y,high),(-w*.73,y,high),
           (-w,y,high-.07),(-w,y,low+.055)] for y,w,low,high in rows], color)


# Pointed central skid with a split chamfered bonnet and inset running lights.
shell(iron,[(.37,.374,.41,.83),(.97,.38,.378,.791),(1.45,.31,.39,.66),(1.705,.164,.473,.655)])
shell(dark,[(.448,.471,.589,.889),(1.09,.466,.57,.807),(1.51,.324,.456,.675),(1.712,.136,.492,.611)])
for s in (-1,1):
    loft([[(s*x,y,h+dz) for x,dz in [
        (.006,0),(.62*w,-.016),(w,-.118),(w,-.193),(.006,-.177)]]
        for y,w,h in [(.385,.406,.895),(.586,.487,.97),(.99,.48,.914),
                      (1.372,.396,.798),(1.586,.297,.736),(1.72,.133,.66)]],ivory)
    for color,offset,h,w in [(dark,0,.098,.253),(bronze,.008,.049,.217),(amber,.014,.027,.184)]:
        loft([[(s*(.237+x),1.645-x*.74+offset+d,.573+x*.37+dz)
               for d,dz in [(-.078,-h/2),(0,-h/2),(0,h/2),(-.078,h/2)]]
              for x in (-w/2,w/2)],color)
    panel(dark,s,.443,.042,[(.386,.655),(.874,.666),(.781,.861),(.414,.91)])
shell(trim,[(1.668,.157,.471,.667),(1.744,.126,.509,.639)])
# Raised brass spine and black instrument cowl.
shell(iron,[(.353,.292,.787,.968),(.482,.267,.818,1.034),(.872,.198,.827,.936)])
box(bronze,(0,.88,.956),(.188,.832,.084),.013,-.225)
box(gold,(0,.871,1.003),(.146,.821,.018),.007,-.225)
for s in (-1,1):
    box(edge,(s*.207,1.16,.863),(.016,.413,.023),.005,-.29)
save('Prow')

# Rear deck with separate armored cheek pieces.
shell(iron,[(-1.466,.399,.485,.744),(-1.25,.455,.424,.941),(-.836,.469,.472,.949)])
shell(ivory,[(-1.409,.42,.706,.863),(-1.237,.49,.73,.975),(-.816,.451,.769,.998)])
box(dark,(0,-1.123,.976),(.63,.409,.068),.023)
for i in range(-5,6):
    box(trim,(i*.051,-1.123,1.013),(.027,.32,.014))
for s in (-1,1):
    box(dark,(s*.283,-1.448,.677),(.181,.05,.083),.015)
    box(amber,(s*.283,-1.476,.68),(.114,.012,.024))
    box(iron,(s*.481,-1.236,.882),(.119,.345,.148),.026)
    box(amber,(s*.544,-1.25,.902),(.014,.179,.032))
rod(iron,(-.35,-1.283,.91),(-.35,-1.283,1.096),.067,.041)
rod(gold,(-.35,-1.283,1.093),(-.35,-1.283,1.157),.031)
rod(trim,(-.35,-1.283,1.151),(-.35,-1.371,1.941),.01,.005)
rod(amber,(-.35,-1.371,1.941),(-.35,-1.376,1.989),.015)
save('Powerpack')

# Raked roll hoop with a broad crown, sleeved uprights and rear bracing.
path = [(-.458,-.608,.622),(-.458,-.886,1.405),(-.418,-.913,1.489),
        (-.311,-.948,1.594),(-.166,-.962,1.646)]
path += [(-x,y,z) for x,y,z in reversed(path)]
rings = []
for i,p in enumerate(path):
    axis = Vector(path[min(i+1,len(path)-1)]) - Vector(path[max(i-1,0)])
    side = axis.cross(Vector((0,1,0))).normalized()
    front = side.cross(axis).normalized()
    rings.append([Vector(p)+.035*(side*cos(j*tau/8)+front*sin(j*tau/8)) for j in range(8)])
loft(rings,gold)
for s in (-1,1):
    rod(iron,(s*.458,-.607,.623),(s*.458,-.744,1.002),.067,.057)
    rod(bronze,(s*.458,-.744,1.002),(s*.458,-.754,1.025),.058)
    rod(iron,(s*.45,-.856,1.328),(s*.38,-1.32,.904),.025)
save('Rollbar')

# A single molded shell. Sections are measured along the inclined seat
# back, with short hip wings and narrower shoulders below the head pad.
def bucket(color,rows):
    loft([[(-w+.029,y,z),(w-.029,y,z),(w,y+.019,z),(w,y+d-.016,z),
           (w-.022,y+d,z),(-w+.022,y+d,z),(-w,y+d-.016,z),(-w,y+.019,z)]
          for z,y,w,d in rows],color)


box(dark,(0,-.335,.617),(.493,.537,.064),.021)
box(russet,(0,-.321,.667),(.455,.483,.082),.029,.087)
bucket(dark,[(.617,-.514,.226,.104),(.733,-.581,.26,.131),
             (1.022,-.698,.261,.119),(1.19,-.759,.189,.122),
             (1.358,-.782,.137,.098)])
bucket(russet,[(.69,-.487,.192,.094),(.813,-.52,.194,.101),
               (1.113,-.645,.173,.092),(1.197,-.672,.149,.081)])
for i in range(-1,2):
    x = i*.109
    box(hide,(x,-.282,.711),(.105,.383,.041),.011,.088)
    for z,h in [(.779,.142),(.92,.183),(1.082,.187)]:
        box(hide,(x,-.392-(z-.707)*.405,z),(.107,.044,h),.012,.385)
for s in (-1,1):
    panel(hide,s,.172,.074,[(-.639,.98),(-.678,1.144),(-.627,1.156),
                            (-.503,1.043),(-.312,.755),(-.406,.685),(-.512,.729)])
    panel(russet,s,.194,.065,[(-.451,.657),(-.076,.65),(-.061,.728),
                             (-.24,.761),(-.398,.802)])
    beam(welt,[(s*.185,-.313,.751),(s*.185,-.501,1.045),(s*.185,-.626,1.157)],.003)
    rod(iron,(s*.246,-.457,.689),(s*.27,-.457,.689),.035)
    rod(bronze,(s*.27,-.457,.689),(s*.276,-.457,.689),.018,n=6)
bucket(hide,[(1.178,-.691,.133,.11),(1.204,-.71,.155,.137),
             (1.345,-.756,.14,.132),(1.375,-.761,.119,.099)])
for s in (-1,1):
    beam(russet,[(s*.109,-.574,1.21),(s*.103,-.624,1.343)],.004)
save('Saddle')

# Raised, open yoke with hooked grips.
rod(iron,(0,.489,.824),(0,.207,1.107),.054,.043)
box(iron,(0,.207,1.113),(.178,.115,.084),.018)
box(bronze,(0,.145,1.114),(.103,.016,.041),.006)
for s in (-1,1):
    beam(iron,[(s*.051,.2,1.098),(s*.143,.2,1.072),(s*.212,.2,1.115)],.03)
    beam(dark,[(s*.201,.2,1.1),(s*.221,.2,1.194),(s*.183,.2,1.24),(s*.135,.2,1.24)],.029)
    rod(trim,(s*.135,.2,1.24),(s*.122,.2,1.24),.029)
    for i in range(3):
        box(amber,(s*(.021+i*.017),.136,1.119),(.009,.007,.008))
save('Yoke')

# Wide, triangulated suspension with separate axle pins and coilovers.
for s in (-1,1):
    for y in (-axle,axle):
        for h in (.344,.492):
            for d in (-.218,.218):
                rod(iron,(s*.266,y+d,h),(s*1.025,y,h+.037),.049)
                rod(trim,(s*.405,y+d*.82,h+.006),(s*.461,y+d*.75,h+.009),.057)
        rod(dark,(s*.806,y,.459),(s*1.08,y,.459),.099)
        rod(trim,(s*.848,y-.092,.445),(s*.848,y+.092,.445),.064)
        rod(bronze,(s*.848,y+.092,.445),(s*.848,y+.109,.445),.034)
        a,b = Vector((s*.836,y+.042,.406)),Vector((s*.592,y+.042,.932))
        def damper(color, low, high, width):
            rod(color,a.lerp(b,low),a.lerp(b,high),width,n=10)
        damper(trim,0,1,.032)
        damper(dark,.32,.96,.052)
        for i in range(5):
            damper(gold,.372+i*.119,.426+i*.119,.063)
        damper(iron,.915,1.04,.074)
        rod(iron,(s*.29,y+.042,.766),(s*.61,y+.042,.931),.057)
        rod(bronze,(s*.552,y+.042,.899),(s*.597,y+.042,.927),.06)
        box(iron,(s*.39,y+.038,.75),(.173,.238,.126),.029)
        rod(dark,(s*.602,y,.911),(s*.905,y,.94),.026)
save('Wishbones')

# Deep concave hubs with chunky, dark radial vanes.
def lathe(color, profile, n=16):
    loft([[(x,r*cos(i*tau/n),r*sin(i*tau/n)) for x,r in profile]
          for i in range(n)],color,closed=True)


lathe(rubber,[(-.183,.245),(-.183,.323),(-.133,.38),(.133,.38),(.183,.323),
              (.183,.245),(.12,.21),(-.12,.21)])
lathe(iron,[(-.177,.254),(-.096,.209),(.096,.209),(.177,.254),(.102,.161),(-.102,.161)])
rod(dark,(-.095,0,0),(.095,0,0),.216,n=16)
for side in (-1,1):
    for i in range(8):
        a = i*tau/8
        loft([[(side*x,r*cos(a+t),r*sin(a+t)) for x,t in
               [(.087,-.116),(end,-.086),(end,.086),(.087,.116)]]
              for r,end in [(.084,.132),(.206,.146)]], rubber)
    rod(iron,(side*.102,0,0),(side*.154,0,0),.115,.096)
    rod(dark,(side*.154,0,0),(side*.162,0,0),.081,.073)
for i in range(18):
    rows = []
    for x,r in [(-.189,.331),(-.147,.427),(0,radius),(.147,.427),(.189,.331)]:
        a = i*tau/18 + .152*(1-abs(x)/.189)
        rows.append([(x,(r-dr)*cos(a+t),(r-dr)*sin(a+t)) for t,dr in
                     [(-.17,.065),(-.167,0),(.167,0),(.17,.065)]])
    loft(rows, dust if i%5==0 else tread)
tire = save('Tire')

# Thin, chamfered mudguards follow just the top of each tire.
for color,r,width in [(dark,.493,.199),(ivory,.525,.214)]:
    rows = []
    for a in (-.915,-.46,0,.46,.915):
        rows.append([(x,(r+dr)*sin(a),(r+dr)*cos(a)) for x,dr in
                     [(-width,-.036),(-width,-.012),(-width+.064,.03),
                      (width-.064,.03),(width,-.012),(width,-.036)]])
    loft(rows,color)
guard = save('Fender')

# Bake short-range ambient occlusion into the color layer. Shade the
# animated pieces in local space so the lighting still works as they roll.
def occlusion(objects):
    points, faces = [], []
    for obj in objects:
        base = len(points)
        points.extend(v.co for v in obj.data.vertices)
        faces.extend([base+i for i in f.vertices] for f in obj.data.polygons)
    tree = BVHTree.FromPolygons(points,faces)
    for obj in objects:
        mesh = obj.data
        paint = mesh.color_attributes['Enamel'].data
        factors = []
        for v in mesh.vertices:
            normal = v.normal
            q = normal.to_track_quat('Z','Y')
            shade = 0
            for i in range(16):
                z = (i+.5)/16
                r = sqrt(1-z*z)
                d = q @ Vector((r*cos(i*2.4),r*sin(i*2.4),z))
                distance = tree.ray_cast(v.co + normal*.002,d,.21)[3]
                if distance is not None:
                    shade += 1 - distance/.21
            factors.append(1 - .76*shade/16)
        for f in mesh.polygons:
            if f.material_index != 2:
                for i in f.loop_indices:
                    c = paint[i].color
                    paint[i].color = (*(v*factors[mesh.loops[i].vertex_index] for v in c[:3]),1)


body = [o for o in scene.objects if o not in (guard,tire)]
occlusion(body)
occlusion([guard])
occlusion([tire])
# Use the base of the column as the pivot for the lower driving position.
yoke = bpy.data.objects['Yoke']
body.remove(yoke)
yoke.location = (0,.489,.824)
yoke.data.transform(Matrix.Translation(-yoke.location))
for s,side in [(-1,'Left'),(1,'Right')]:
    for y,end in [(axle,'Front'),(-axle,'Rear')]:
        name = end+side
        hub = bpy.data.objects.new(name,None)
        hub.empty_display_size = .08
        scene.collection.objects.link(hub)
        hub.location = (s*track,y,radius)
        for template in (tire,guard):
            part = bpy.data.objects.new(name+template.name,template.data)
            scene.collection.objects.link(part)
            part.parent = hub
for obj in (tire,guard):
    bpy.data.objects.remove(obj,do_unlink=True)

for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.shading.color_type = 'VERTEX'
        view.overlay.show_overlays = False
        view.region_3d.view_distance = 4.7
        view.region_3d.view_location = (0,0,.8)
        view.region_3d.view_rotation = Vector((4,-5,-1.7)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Skipper.blend'),compress=True)

# Combine static parts only for delivery, retaining linked wheel geometry.
for obj in body:
    obj.select_set(True)
bpy.context.view_layer.objects.active = body[0]
bpy.ops.object.join()
bpy.context.object.name = 'Chassis'
bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/'Skipper.glb'),
                          export_format='GLB',export_vertex_color='ACTIVE')
