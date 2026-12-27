"""Breacher art study. +Y forward, optional posed gauntlets for first-person previews."""
from math import cos, sin, tau
from pathlib import Path
import sys
import bpy

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))
from marrow import Part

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

# Left support hand and right firing hand are removable preview meshes.
for s, y, name in [(-1,390,'Support'), (1,0,'TriggerHand')]:
    hand = Part()
    hand.sweep(iron, [(s*29,y-4,-75,23,35),(s*33,y-16,-107,29,44),
                      (s*32,y-34,-140,28,33),(s*43,y-61,-153,29,29)], 12, smooth=True)
    for j in range(4):
        z = -73-j*21 if s < 0 else [-57,-96,-117,-138][j]
        v = y-j*4 + (8 if s > 0 and j == 0 else 0)
        hand.sweep(iron, [(s*x,v+d,z+h,r,r) for x,d,h,r in
                          [(36,1,-5,13),(27,26,0,12),(10,36,1,11),
                           (-15,35,0,10),(-30,20,-4,9),(-32,5,-6,7)]], 9, smooth=True)
        plate(hand, brass, s*36, v+19, z, 17, 20, 16)
    hand.sweep(red, [(s*25,y-45,-114,21,24),(0,y-47,-84,18,19),
                     (-s*29,y-34,-70,15,16),(-s*38,y-4,-63,12,13),
                     (-s*36,y+17,-62,9,10)], 10, smooth=True)
    plate(hand, bone, s*56, y-19, -108, 16, 54, 65, 7)
    for j in range(3):
        plate(hand, brass, s*64, y-25, -127+j*18, 5, 29, 6)
    def wrist(d, r):
        return (s*(41+d*(.79 if s<0 else .44)),y-53-d,-151-d*.42,r,r)
    hand.sweep(red, [wrist(0,28),wrist(64,39),wrist(435,67)], 12)
    for d, mat in [(14,brass),(25,iron),(36,bone),(48,iron),(60,brass)]:
        hand.sweep(mat, [wrist(d,42),wrist(d+11,43)], 12)
    hand.save(name)

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Breacher.blend'))
bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/'Breacher.glb'),
                          export_format='GLB', export_tangents=True)
