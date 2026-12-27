"""Breacher launcher and removable first-person leather gloves. +Y forward."""
from math import cos, sin, tau
from pathlib import Path
import sys
import bpy

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))
from marrow import Part, surface
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(str(ART / 'Volt.blend')) as (_, dst):
    dst.materials = ['Marrow_Iron', 'Marrow_Patina', 'Marrow_Ivory', 'Marrow_Sinew', 'Aquamarine', 'Plasma']
iron, brass, bone, red, gem, glow = dst.materials
body, drum, barrel = Part(), Part(), Part()


def tube(part, mat, y, end, r, x=0, z=0, n=16, bevel=2):
    b = min(bevel, abs(end-y)*.3, r*.3)
    part.sweep(mat, [(x, v, z, w, w) for v, w in
                     [(y, r-b), (y+b, r), (end-b, r), (end, r-b)]], n)


def plate(part, mat, x, y, z, w, length, h, cut=3):
    bpy.ops.mesh.primitive_cube_add(size=.002, location=(x*.001, y*.001, z*.001))
    obj = bpy.context.object
    obj.scale = (w/2, length/2, h/2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new('Chamfer', 'BEVEL')
    mod.width = cut*.001
    mod.segments = 1
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh = obj.data
    verts = [part.bm.verts.new(v.co + obj.location) for v in mesh.vertices]
    for face in mesh.polygons:
        axes = sorted(range(3), key=lambda k: abs(face.normal[k]))[:2]
        part.face([verts[i] for i in face.vertices], mat,
                  [tuple(verts[i].co[k]*6 for k in axes) for i in face.vertices])
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)


# Short shoulder brace and wrapped grips.
plate(body, iron, 0, -184, -90, 47, 33, 135, 9)
plate(body, red, 0, -200, -90, 44, 13, 121)
tube(body, iron, -182, -30, 16, z=-46)
tube(body, brass, -120, -93, 18, z=-46)
body.sweep(bone, [(0,-181,-143,16,16),(0,-155,-126,14,12),(0,-90,-46,13,10)])
for y in [0, 390]:
    body.sweep(iron, [(0,y,-21,23,29),(0,y-6,-90,24,31),(0,y-25,-185,22,29)])
    for j in range(8):
        plate(body, red, 0, y-7-j*2, -79-j*13, 45, 54, 12)
    plate(body, brass, 0, y-24, -182, 50, 62, 12)
plate(body, iron, 0, 390, -68, 51, 53, 38, 6)
plate(body, iron, 0, 44, -80, 14, 86, 10)
plate(body, iron, 0, 81, -52, 14, 12, 61)
plate(body, brass, 0, 41, -52, 9, 12, 31)

# Octagonal receiver with a channel of light between the bone rails.
plate(body, iron, 0, 81, 3, 104, 282, 102, 16)
plate(body, brass, 0, 144, 48, 62, 400, 14)
plate(body, iron, 0, 155, 55, 55, 419, 14)
plate(body, glow, 0, 155, 62, 6, 398, 3)
for side in [-1, 1]:
    for j in range(3):
        y = -53+j*133
        body.sweep(bone, [(side*x,y+d,z,w,h) for x,d,z,w,h in
                          [(32,0,41,7,9),(28,14,51,17,14),(24,94,54,14,12),
                           (16,156,58,1,1)]], 7)
    for j in range(3):
        tube(body, red, -43, 325, 6, side*(48-j*3), 24+j*9, 8)
    plate(body, bone, side*51, 22, 0, 10, 134, 47)
    for j in range(5):
        plate(body, iron, side*56, -19+j*19, 0, 5, 10, 29)
    for j in range(7):
        plate(body, iron, side*51, 237+j*22, 13, 15, 14, 58)

# Wide, recessed muzzle with a dark bore.
tube(barrel, iron, 196, 408, 54, n=32)
tube(barrel, brass, 356, 374, 59, n=32)
for j in range(16):
    a = tau*j/16
    tube(barrel, iron, 379, 465, 11, 51*cos(a), 51*sin(a), 8)
for y, mat in [(380, brass), (392, bone), (450, brass), (461, iron)]:
    for j in range(24):
        a = tau*j/24
        barrel.sweep(mat, [(53*cos(v),y,53*sin(v),7,12)
                           for v in [a,a+tau/24]], 8, axis=(0,1,0))
plate(barrel, brass, 0, 399, 65, 16, 29, 21)
plate(barrel, glow, 0, 397, 72, 5, 28, 8)

# Six longitudinal pods turn together below the spine.
tube(drum, iron, 95, 303, 98, z=-65, n=36)
for y in [96, 266]:
    tube(drum, brass, y, y+28, 107, z=-65, n=36)
    tube(drum, red, y+6, y+22, 109, z=-65, n=36)
pods = []
for j in range(6):
    a = tau*j/6
    x, z = 78*sin(a), -65+78*cos(a)
    tube(drum, iron, 88, 309, 37, x, z, 12)
    tube(drum, brass, 84, 95, 34, x, z, 12)
    tube(drum, iron, 81, 86, 28, x, z, 12)
    pods.append(Part())
    pods[-1].sweep(gem, [(x,74,z,8,8),(x,80,z,20,20),(x,84,z,21,21)], 6)
    tube(drum, bone, 124, 266, 39, x, z, 10, 10)
    tube(drum, brass, 177, 205, 40, x, z, 10)
    tube(drum, glow, 187, 194, 41, x, z, 10)

# Marrow's rear diamond and paired charge indicators.
tube(body, brass, -70, -47, 59, n=8)
tube(body, iron, -74, -68, 54, n=8)
for mat, w, h, y in [(bone,38,53,-80),(iron,25,41,-85),(gem,17,33,-92)]:
    body.sweep(mat, [(0,y,0,w*.5,h*.6),(0,y+6,0,w,h),(0,y+12,0,w,h)], 4)
for side in [-1, 1]:
    for j in [-1,0,1]:
        x = side*(42-abs(j)*6)
        tube(body, brass, -80, -73, 9, x, j*19, 6)
        pip = Part()
        tube(pip, glow, -83, -79, 6, x, j*19, 6)
        pip.save('Charge' + str(j + (1 if side < 0 else 4)))
body.save('Breacher')
barrel.save('Barrel', (0,196,0))
rotor = drum.save('Drum', (0,199,-65))
for j, pod in enumerate(pods):
    pod.save('Pod' + str(j), (0,199,-65), rotor)

# One removable mesh per hand keeps the dropped weapon and tracked VR pose clear.
leather = surface('Leather', '595659', 0, .43, family='Breacher')
skin = surface('Skin', 'e0a37c', 0, .64, family='Breacher')
cuff = surface('Cuff', '4c494d', 0, .47, family='Breacher')


def arm(hand, start, direction):
    # Elliptical sections broaden from wrist to forearm. Keep the strap on
    # the same local axes as the wrist, independent of the grip angle.
    axis = Vector(direction).normalized()
    u = axis.cross(Vector((0,0,1))).normalized()
    v = axis.cross(u)

    def wrap(mat, profile, angle=0, arc=tau, segments=24):
        closed = arc == tau
        rows = []
        for d, w, h in profile:
            ring = []
            for j in range(segments + (not closed)):
                a = angle + arc*j/segments
                point = start + axis*d + u*(w*cos(a)) + v*(h*sin(a))
                ring.append(hand.bm.verts.new(point*.001))
            rows.append(ring)
        span = profile[-1][0]-profile[0][0]
        for i in range(1,len(rows)):
            prev, cur = rows[i-1:i+1]
            y0, y1 = [(p[0]-profile[0][0])/span for p in profile[i-1:i+1]]
            for j in range(segments):
                k = (j+1)%len(cur)
                x0, x1 = j/segments, (j+1)/segments
                hand.face([prev[j],prev[k],cur[k],cur[j]],mat,
                          [(x0,y0),(x1,y0),(x1,y1),(x0,y1)],True)
            if not closed:
                hand.face([prev[-1],prev[0],cur[0],cur[-1]],mat,[(0,0),(1,0),(1,1),(0,1)])
        for ring in [rows[0],rows[-1]]:
            hand.face(ring,mat,[(.5+.47*cos(tau*j/len(ring)),.5+.47*sin(tau*j/len(ring)))
                                for j in range(len(ring))])

    wrap(skin, [(57,32,28),(91,37,32),(125,41,36),(170,47,41),(217,51,46),
                (260,51,47),(305,48,44),(350,43,42),(685,46,46)])
    wrap(leather, [(-15,33,28),(8,40,34),(19,39,33),(25,41,34),(31,38,32),
                   (36,39,33),(40,38,31),(63,37,32)])
    wrap(cuff, [(39,38,32),(42,41,35),(82,45,39),(87,46,40),(90,45,39),(91,40,35)])
    for a in [0,tau/2]:
        wrap(cuff, [(48,40,35),(51,46,41),(74,48,42),(77,41,35)], a-.18, 1.38, 10)


def shade_hand(mesh):
    # Short contact shadows between curled fingers, plus a soft edge light
    # to keep dark leather legible when the launcher shades the hand.
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],
                                [p.vertices[:] for p in mesh.polygons], all_triangles=True)
    colors = mesh.color_attributes.new(name='GloveShade', type='BYTE_COLOR', domain='POINT')
    key = Vector((-.55,-.4,.74)).normalized()
    directions = []
    for i in range(48):
        z = (i+.5)/24-1
        radius = (1-z*z)**.5
        directions.append(Vector((radius*cos(2.4*i),radius*sin(2.4*i),z)))
    for vertex in mesh.vertices:
        normal = vertex.normal
        start = vertex.co+.0006*normal
        shade = 0
        for direction in directions:
            weight = direction.dot(normal)
            if weight <= 0:
                continue
            distance = tree.ray_cast(start,direction,.04)[3]
            if distance is not None:
                shade += weight*(1-distance/.04)
        facing = max(0, key.dot(normal))
        fill = .72+.28*facing if vertex.co.z < -.2 else .21+.45*facing+.34*facing**6
        light = fill*max(.12, 1-shade/12)
        colors.data[vertex.index].color = (light,light,light,1)


def glove(side, y, name):
    hand = Part()
    support = side < 0

    def shape(rows):
        hand.sweep(leather, [(side*x,y+d,z,w,h) for x,d,z,w,h in rows], 12, smooth=True)

    # Palm, heel and thumb pad. The finger tips curl behind the grip.
    shape([(30,0,-58,11,17),(34,-6,-73,20,34),(35,-10,-92,23,43),
           (33,-17,-118,23,44),(31,-27,-139,22,36),(29,-37,-153,16,24)])
    shape([(27,-27,-145,25,22),(8,-42,-134,30,26),(-13,-49,-113,29,25),
           (-20,-48,-91,25,24),(-24,-40,-78,21,19),(-34,-26,-72,17,17),
           (-41,-8,-76,16,15),(-44,6,-80,14,14),(-44,15,-84,11,11),(-42,20,-86,5,5)])
    for j in range(4):
        z = -76-j*22 if support else [-57,-96,-119,-140][j]
        offset = (8 if not support and j == 0 else 0)-j*4
        r = [11,13,12.5,11][j]
        shape([(x,d+offset,z+h,r*f,r*f) for x,d,h,f in [
            (35,-6,-4,1.15),(34,14,0,1.2),(27,28,2,1.1),(16,35,2,1),
            (0,38,1,1),(-17,35,0,1.03),(-27,29,-1,1),(-32,20,-2,.96),
            (-36,6,-4,1),(-36,-12,-4,.96),(-34,-21,-4,.8),(-31,-28,-4,.45)]])
    if support:
        shape([(31,-32,-132,18,25),(41,-33,-110,22,29),(45,-25,-86,18,28),
               (42,-17,-74,13,18)])
    arm(hand, Vector((side*29,y-34,-128)), (-.9,-.64,-.91) if support else (.77,-1,-.65))
    shade_hand(hand.save(name).data)


glove(-1,390,'Support')
glove(1,0,'TriggerHand')

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Breacher.blend'))
bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/'Breacher.glb'),
                          export_format='GLB', export_tangents=True, export_vertex_color='ACTIVE')
