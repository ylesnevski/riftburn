"""Corona side mount in Skipper coordinates. +Y forward, +X driver's right."""
from pathlib import Path
import sys
import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
sys.path.insert(0, str(ART))
from painted_mesh import (save, box, rod, beam, loft, occlusion, ivory, iron,
                          dark, trim, gold, bronze, cyan, materials)

materials[3].name = 'Corona plasma'
# Saddle clamp and a stepped telescoping post anchored to the starboard sill.
box(iron, (-.095, 0, -.62), (.36, .21, .14), .022)
box(trim, (0, 0, -.62), (.213, .24, .195), .019)
for y in (-.072, .072):
    rod(gold, (.105, y, -.62), (.119, y, -.62), .021, n=6)
for mat, bottom, top, r in [(dark,-.53,-.462,.1), (gold,-.47,-.45,.094),
                            (iron,-.45,-.245,.071), (dark,-.25,-.183,.083),
                            (bronze,-.186,-.162,.089), (gold,-.163,-.142,.089)]:
    rod(mat, (0,0,bottom), (0,0,top), r, n=12)
base = save('CoronaClamp')
base.location = (.595, .375, 1.20)

# Power loop and forks travel together around the vertical axis.
box(iron, (0,0,-.116), (.23,.138,.068), .017)
for s in (-1,1):
    x = s*.104
    box(dark, (x,0,-.054), (.036,.135,.158), .014)
    for mat, a, b, r in [(iron,.086,.129,.09), (bronze,.128,.139,.074),
                         (gold,.138,.148,.066), (trim,.147,.152,.04)]:
        rod(mat, (s*a,0,0), (s*b,0,0), r, n=12)
beam(dark, [(0,-.04,-.29),(0,-.17,-.29),(0,-.239,-.246),(0,-.258,-.169),
            (0,-.223,-.104),(0,-.126,-.063),(0,0,-.095)], .018)
rod(gold, (0,-.245,-.217), (0,-.253,-.185), .023)
rod(bronze, (0,-.077,-.29), (0,-.112,-.29), .028)
yaw = save('CoronaYaw')
yaw.parent = base

# Narrow waist around the exposed cell, ivory plates above and below.
box(iron, (0,.025,0), (.17,.302,.154), .032)
rod(cyan,(0,.11,0),(0,.342,0),.052,n=10)
for s in (-1,1):
    profile = [(-.095,.046),(-.019,.098),(.235,.098),(.354,.052),
               (.299,.042),(.21,.062),(.048,.062),(-.015,.026)]
    loft([[(x,y,s*z) for y,z in profile] for x in (-.089,.089)], ivory)
    box(dark,(0,.315,s*.041),(.135,.076,.044),.012)
for mat, a, b, r, end in [(iron,.288,.363,.073,.073), (bronze,.357,.373,.08,.08),
                           (gold,.373,.425,.079,.065), (dark,.422,.465,.06,.053),
                           (iron,.463,.708,.052,.04), (dark,.683,.722,.046,.046),
                           (cyan,.71,.793,.026,.015)]:
    rod(mat,(0,a,0),(0,b,0),r,end,n=10)
for s in (-1,1):
    loft([[(x,y,s*z) for y,z in [(.712,.009),(.712,.043),(.836,.032),(.844,.019)]]
          for x in (-.032,.032)], iron)
gun = save('CoronaBarrel')
gun.parent = yaw
tip = bpy.data.objects.new('CoronaMuzzle', None)
bpy.context.scene.collection.objects.link(tip)
tip.parent = gun
tip.location.y = .846
tip.empty_display_size = .02
occlusion([base, yaw, gun])

for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.shading.color_type = 'VERTEX'
        view.overlay.show_overlays = False
        view.region_3d.view_distance = 1.55
        view.region_3d.view_location = (.595,.68,.96)
        view.region_3d.view_rotation = Vector((-5,-3,-1)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Corona.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/'Corona.glb'),
                          export_format='GLB',export_vertex_color='ACTIVE')
