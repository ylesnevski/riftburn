"""Three Breacher projectile skins. Local +Y follows the direction of flight."""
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
iron, brass, bone, red, crystal, light = dst.materials


def lathe(part, mat, profile, n=16, phase=0):
    if mat != crystal:
        part.sweep(mat, [(0,y,0,r,r) for y,r in profile], n, phase=phase)
        return
    # Map each half of a tapered gem from its widest section to avoid
    # repeating the central inclusion across every facet.
    peak = max(range(len(profile)), key=lambda i: profile[i][1])
    for half in [profile[:peak+1][::-1], profile[peak:]]:
        if len(half) > 1:
            part.sweep(mat, [(0,y,0,r,r) for y,r in half], n, phase=phase)


def rib(part, mat, angle, profile):
    # Radial profile with flat shoulders and a bevel along each edge.
    rings = []
    for y, radius, width, depth in profile:
        ring = []
        for u,v in [(-.72,-1),(.72,-1),(1,-.55),(1,.55),(.72,1),(-.72,1),(-1,.55),(-1,-.55)]:
            x, z = radius+v*depth, u*width
            point = (x*cos(angle)-z*sin(angle), y, z*cos(angle)+x*sin(angle))
            ring.append(part.bm.verts.new(tuple(c*.001 for c in point)))
        rings.append(ring)
    for i in range(1,len(rings)):
        a,b = rings[i-1:i+1]
        h,k = profile[i-1][0]/180, profile[i][0]/180
        for j in range(8):
            m = (j+1)%8
            part.face([a[j],a[m],b[m],b[j]],mat,
                      [(j/8,h),((j+1)/8,h),((j+1)/8,k),(j/8,k)])
    for ring in [rings[0],rings[-1]]:
        part.face(ring,mat,[(.5+.45*cos(j*tau/8),.5+.45*sin(j*tau/8)) for j in range(8)])


def reliquary():
    p = Part()
    lathe(p,iron,[(-151,80),(-143,102),(66,102),(105,92),(142,60),(156,18)])
    lathe(p,brass,[(-148,96),(-140,112),(-119,112),(-113,103)])
    lathe(p,light,[(-156,80),(-149,91),(-141,91)])
    lathe(p,iron,[(-160,67),(-154,76),(-149,76)])
    lathe(p,brass,[(-166,40),(-157,52)],6)
    lathe(p,crystal,[(-174,12),(-164,36),(-161,36)],6)
    lathe(p,red,[(-105,104),(-74,105)])
    lathe(p,brass,[(43,106),(51,111),(66,111),(72,102)])
    lathe(p,light,[(75,99),(87,99)])
    lathe(p,bone,[(91,97),(111,93),(143,65),(158,34),(161,12)])
    for i in range(8):
        a = i*tau/8
        rib(p,bone,a,[(-82,100,26,4),(-67,102,36,13),(24,102,36,13),(46,101,22,6)])
        rib(p,iron,a,[(-53,114,6,2),(4,114,6,2)])
    return p.save('Reliquary')


def eclipse():
    p = Part()
    lathe(p,iron,[(-116,46),(-92,85),(-51,112),(0,123),(51,112),(92,85),(116,46)],20)
    lathe(p,light,[(-124,51),(-112,70),(-101,73)])
    lathe(p,iron,[(-133,26),(-126,47),(-113,53)])
    lathe(p,brass,[(-109,76),(-98,88),(-89,90)])
    lathe(p,red,[(-23,124),(-14,131),(14,131),(23,124)],24)
    lathe(p,light,[(-6,132),(6,132)],24)
    lathe(p,crystal,[(101,65),(119,49),(137,14)],10)
    for i in range(10):
        a = i*tau/10
        for side in (-1,1):
            rib(p,brass,a,[(side*y,r,w,d) for y,r,w,d in
                           [(21,120,31,5),(39,119,33,12),(73,102,26,12),(97,81,12,8)]])
        rib(p,light,a,[(-106,81,3,3),(-78,103,7,5),(-47,118,2,3)])
    return p.save('Eclipse')


def thorn():
    p = Part()
    lathe(p,crystal,[(-177,7),(-117,67),(-57,86),(44,84),(117,54),(198,4)],8)
    lathe(p,iron,[(-84,83),(-64,96),(-20,94),(13,84)],8)
    lathe(p,brass,[(-58,97),(-39,99)],8)
    for i in range(4):
        a = i*tau/4
        rib(p,red,a,[(-133,107,6,5),(-68,94,34,12),(16,84,24,11),(96,66,2,2)])
        rib(p,bone,a,[(-166,138,2,2),(-103,119,22,10),(-46,104,39,16),
                      (27,88,31,17),(103,66,18,11),(157,40,1,1)])
        rib(p,brass,a,[(-63,121,15,3),(-44,122,17,5),(-24,117,6,2)])
        rib(p,light,a+tau/8,[(-135,57,1,2),(-76,91,9,4),(-38,102,6,6),(72,78,1,3)])
    return p.save('Thorn')


models = [reliquary(), eclipse(), thorn()]
for i, obj in enumerate(models):
    obj.location.x = (i-1)*.39
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Grenades.blend'))
# Keep high-resolution originals packed in the source. Shots only need small maps.
for image in bpy.data.images:
    if image.source == 'FILE' and image.size[0] > 128:
        image.scale(128,128)
        image.pack()
bpy.ops.object.select_all(action='DESELECT')
models[0].select_set(True)
models[0].location.x = 0
bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/'Grenades.glb'),
                          export_format='GLB', use_selection=True, export_tangents=True)
