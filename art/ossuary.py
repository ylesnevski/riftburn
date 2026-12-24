"""Build the Ossuary in the Kiln slot. Coordinates are metres, Z up."""
import sys
import json
from pathlib import Path
from math import sin, cos, pi, tau
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ART = Path(__file__).resolve().parent
sys.path.insert(0,str(ART))
from marrow import Part
from surfaces import texture, cache


def bake_crevices(mesh):
    # Short hemisphere rays darken the contact between interlocking bones.
    # Store this once in vertex colours, avoiding a runtime SSAO pass.
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],
                               [p.vertices[:] for p in mesh.polygons], all_triangles=True)
    colors = mesh.color_attributes.new(name='Occlusion',type='BYTE_COLOR',domain='POINT')
    directions = []
    for i in range(16):
        z = (i+.5)/8-1
        r = (1-z*z)**.5
        directions.append(Vector((r*cos(2.4*i),r*sin(2.4*i),z)))
    for v in mesh.vertices:
        start = v.co + .012*v.normal
        total = shade = 0
        for d in directions:
            w = v.normal.dot(d)
            if w <= 0:
                continue
            total += w
            dist = tree.ray_cast(start,d,1.3)[3]
            if dist is not None:
                shade += w*(1-dist/1.3)
        light = 1-.86*shade/max(.01,total)
        colors.data[v.index].color = (light,light,light,1)


def build_ossuary():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    cache.clear()

    def material(name, pigment, metal=0, rough=.66, power=0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = True
        p = m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Metallic'].default_value = metal
        p.inputs['Roughness'].default_value = rough
        if not power:
            return texture(m,pigment,'Ossuary')
        color = tuple((v/255)**2.2 for v in bytes.fromhex(pigment))+(1,)
        p.inputs['Base Color'].default_value = color
        p.inputs['Emission Color'].default_value = color
        p.inputs['Emission Strength'].default_value = power
        return m

    stone = material('Limestone','988c89')
    fossil = material('Fossil','988c89')
    bone = material('Ivory','ebd1b3')
    basalt = material('Basalt','443741')
    muscle = material('Sinew','75252b',0,.43)
    gold = material('Brass','d59c54',.43,.39)
    amber = material('Amber','ff771d',power=2.2)
    hot = material('Sun','ffbd59',power=2.4)
    pit = material('Rift','86332c')
    a = Part()
    panels = []

    # Build at 1:16 scale to give the shared sweep tool a 2.56 m UV repeat.
    def sweep(m, rows, axis=(1,0,0), n=8, smooth=False):
        a.sweep(m, [tuple(v*62.5 for v in row) for row in rows], n, axis, smooth)

    def quad(m, points, rotation=0):
        uv = [(0,0),(1,0),(1,1),(0,1)]
        panels.append((m,points,uv[rotation:]+uv[:rotation]))

    def ring(m, r, w, depth, horizontal=False, count=96):
        def point(i,radius):
            x,h = radius*cos(i*tau/count),radius*sin(i*tau/count)
            return (x,h,depth) if horizontal else (x,depth,3.5+h)
        for i in range(count):
            quad(m,[point(i,r-w),point(i,r),point(i+1,r),point(i+1,r-w)])

    for i in range(-6,6):
        for j in range(-6,6):
            x,y = 2*i,2*j
            relic = (i,j) in [(1,-3),(-2,-3),(3,0),(-4,1),(0,3),(-1,-5),(4,-4),(-5,4)]
            quad(fossil if relic else stone,[(x,y,0),(x+2,y,0),(x+2,y+2,0),(x,y+2,0)],
                 (3*i+j+i*j)%4)
    for x in range(-10,11,2):
        for swap in (True,False):
            w = .032 if x%4==0 else .015
            pts = [(x-w,-12,.003),(x+w,-12,.003),(x+w,12,.003),(x-w,12,.003)]
            quad(gold,[(v,-u,h+.001) for u,v,h in pts] if swap else pts)
    for r,w in [(3.5,.065),(3.36,.018),(1.24,.04),(.38,.095)]:
        ring(gold,r,w,.006,True)
    for k in range(16):
        t = k*tau/16
        quad(gold,[(u*cos(t)-v*sin(t),u*sin(t)+v*cos(t),.007)
                   for u,v in [(1.24,0),(3.05,-.036),(3.36,0),(3.05,.036)]])

    # Local X runs along a face, local Y points into the support.
    def facade(cx,cy,angle):
        u,v = cos(angle),sin(angle)
        def curve(m, rows, n=7, smooth=False):
            sweep(m,[(cx+u*x-v*y,cy+v*x+u*y,h,d,w) for x,y,h,d,w in rows],
                  (-v,u,0),n,smooth)
        return curve

    for k in range(4):
        t = k*pi/2
        wall = facade(12*sin(t),-12*cos(t),t)
        # Recessed, pointed arcade with full-height buttresses.
        for j in range(-12,12,4):
            x = j+2
            wall(basalt,[(j,-.49,2.9,.63,2.9),(j+4,-.49,2.9,.63,2.9)],8)
            wall(basalt,[(x,-.27,-.1,.55,2.9),(x,-.27,5.75,.55,2.9)],8)
            for s in (-1,1):
                wall(bone,[(x+s*1.35,.46,.15,.13,.22),(x+s*1.14,.42,1.12,.13,.16),
                           (x+s*1.17,.48,3.04,.12,.095),(x+s*.91,.48,4.15,.09,.11),
                           (x,.51,4.88,.04,.05)],6,True)
                wall(bone,[(x+s*1.05,.43,1.04,.13,.18),(x+s*.6,.44,1.5,.1,.115),
                           (x,.45,1.73,.02,.025)],6)
                wall(muscle,[(x+s*1.35,.37,0,.15,.26),(x+s*1.2,.39,3.3,.16,.34),
                             (x+s*.82,.42,4.1,.19,.3),(x,.42,5,.11,.14)])
                wall(bone,[(x+s*1.92,.48,5.84,.34,.5),(x+s*1.3,.48,5.57,.32,.38),
                           (x+s*.56,.49,5.17,.23,.27),(x,.49,4.55,.08,.04)])
                wall(bone,[(x+s*1.43,.52,.02,.22,.46),(x+s*1.69,.55,.88,.18,.2),
                           (x+s*1.7,.56,3.15,.22,.25),(x+s*1.52,.55,4.25,.25,.3),
                           (x+s*.93,.53,4.99,.25,.31),(x,.52,5.56,.23,.16)],8,True)
            wall(bone,[(j,.39,0,.42,.68),(j,.45,.56,.4,.44),(j,.45,1.3,.34,.32),
                       (j,.44,4.8,.41,.42),(j,.4,5.83,.5,.49),(j,.3,7.05,.02,.02)])
            wall(basalt,[(j,.76,.53,.06,.12),(j,.76,4.9,.09,.16),(j,.76,5.3,.01,.01)])
            wall(amber,[(j,.83,.76,.02,.016),(j,.84,1.1,.035,.065),
                        (j,.85,4.73,.035,.075),(j,.85,5.03,.01,.01)],5)
            wall(bone,[(j,.53,.12,.26,.15),(j+4,.53,.12,.26,.15)])
            wall(bone,[(j,.3,5.83,.32,.22),(x,.3,5.57,.31,.16),(j+4,.3,5.83,.32,.22)])

    blocks = []
    for x in (-5,5):
        for y in (-4,4):
            blocks.append([x,-y])
            # Octagonal fluted pier, with paired ivory flanges and vertebrae.
            sweep(basalt,[(x,y,0,1.32,1.32),(x,y,.45,1.27,1.27),(x,y,3.9,1.1,1.1),
                          (x,y,5.7,1.24,1.24),(x,y,6.6,1.1,1.1)],n=12)
            for k in range(4):
                face = facade(x,y,k*pi/2)
                for s in (-1,1):
                    face(bone,[(s*1,-.97,.01,.36,.48),(s*.88,-.85,.48,.36,.35),
                               (s*.76,-.8,1.18,.27,.25),(s*.73,-.78,2.4,.22,.2),
                               (s*.81,-.83,4.6,.24,.21),(s*.98,-.97,5.66,.35,.37),
                               (s*.79,-.85,6.36,.34,.35),(s*.45,-.66,6.96,.07,.07)],8,True)
                    face(bone,[(s*.99,-1,.21,.23,.35),(s*.7,-1.03,.84,.21,.26),
                               (s*.46,-1.11,1.62,.16,.2),(s*.23,-1.14,2.55,.02,.02)])
                    for offset in (0,.16):
                        face(muscle,[(s*(.22+offset),-1.08,.24,.13,.14),
                                     (s*(.45+offset),-.97,2.1,.16,.16),
                                     (s*(.24+offset),-1.01,3.75,.17,.13),
                                     (s*(.67+offset),-.91,5.8,.12,.19)],6,True)
                    face(bone,[(s*.68,-1,3.91,.02,.02),(s*.73,-1,4.77,.16,.21),
                               (s*1.04,-.96,5.42,.25,.33),(s*.75,-1,5.97,.27,.26),
                               (s*.09,-1.1,6.42,.17,.2)])
                face(bone,[(0,-1.27,.14,.18,.4),(0,-1.23,1,.16,.18),
                           (0,-1.08,3.42,.16,.11),(0,-1.04,6.72,.19,.29)])
                if k%2==0:
                    for h,w in [(2.66,.4),(3.43,.49),(4.2,.56),(5.02,.68),(5.88,.8)]:
                        face(bone,[(0,-1.14,h,.08,w),(0,-1.18,h+.12,.2,w*.78),
                                   (0,-1.15,h+.41,.16,w*.34),(0,-1.13,h+.8,.12,w*.39)],8,True)
                        for s in (-1,1):
                            face(bone,[(0,-1.17,h+.36,.17,.17),(s*w*.49,-1.17,h+.17,.15,.12),
                                       (s*w,-1.15,h-.012,.048,.03)],6,True)
                else:
                    face(amber,[(0,-1.4,1,.01,.01),(0,-1.4,1.36,.036,.067),
                                (0,-1.34,5.3,.04,.074),(0,-1.34,5.61,.01,.01)])
            for h,r,m in [(.1,1.36,bone),(.26,1.29,gold),(6.28,1.26,bone)]:
                sweep(m,[(x,y,h-.08,r,r),(x,y,h+.08,r,r)],n=12)

    # The long ribs spring from outside the solid perimeter. The centre
    # stays open to the eclipse, including when viewed from the spawn.
    for y in range(-10,12,4):
        for s in (-1,1):
            def rib(rows):
                sweep(bone,[(s*u,y+v,z,w,d) for u,v,z,w,d in rows],(0,1,0),10,True)
            rib([(11.44,0,2.72,.035,.035),(11.64,0,3.68,.46,.39),
                 (11.5,0,5.5,.84,.82),(10.1,.06,7.25,.72,.68),
                 (8.3,.18,8.85,.59,.56),(6.1,.36,10.22,.44,.41),
                 (4.57,.63,11.02,.26,.24),(3.55,.99,11.47,.012,.012)])
            for u,z in [(10.45,6.7),(8.62,8.48),(6.52,9.96)]:
                rib([(u,.16,z+.23,.44,.48),(u-.44,.17,z-.13,.27,.28),
                     (u-.66,.24,z-1.13,.01,.01)])
            rib([(11.6,.22,5.75,.4,.42),(10.28,.97,6.57,.28,.35),
                 (9.13,1.74,7.65,.18,.23),(8.58,2.78,8.41,.01,.01)])

    # Rift disc, concentric metal and fire bands, original twin chevrons.
    sweep(pit,[(0,10.72,3.5,3.43,3.43),(0,11.55,3.5,3.43,3.43)],n=80)
    for r,w,d,m in [(3.49,.38,10.68,bone),(3.17,.43,10.64,gold),(3.06,.12,10.61,hot),
                    (2.91,.22,10.6,basalt),(2.72,.13,10.57,amber),(2.52,.04,10.55,gold)]:
        ring(m,r,w,d)
    for s in (-1,1):
        sweep(amber,[(0,10.49,1.44,.115,.115),(s*1.6,10.49,5.55,.115,.115)],(0,1,0),6)
        sweep(hot,[(0,10.4,4.45,.14,.14),(s*1.33,10.4,3.06,.14,.14)],(0,1,0),6)
        def gate(m,rows):
            sweep(m,[(s*x,y,h,d,w) for x,y,h,d,w in rows],(0,1,0),9,True)
        gate(muscle,[(3.89,11.17,.1,.43,.63),(3.83,11,4.3,.47,.63),
                     (2.95,11,6.14,.47,.68),(1.7,11,7.08,.47,.58),(0,11,7.42,.46,.59)])
        gate(bone,[(4.46,10.96,.02,.47,.79),(3.98,10.94,1.11,.48,.51),
                   (3.63,10.89,3.44,.4,.32),(3.34,10.87,5.03,.44,.37),
                   (2.66,10.77,6.12,.47,.44),(1.46,10.72,7.11,.41,.43),(0,10.69,7.79,.28,.36)])
        gate(muscle,[(.04,10.64,7.93,.36,.52),(1.2,10.6,7.18,.39,.58),
                     (2.63,10.56,6.43,.34,.38),(3.24,10.69,5.46,.21,.23)])
        gate(bone,[(.01,10.43,8.94,.04,.02),(.32,10.35,8.14,.3,.32),
                   (1.13,10.34,7.55,.31,.33),(2.31,10.42,6.96,.28,.29),
                   (3.17,10.51,6.14,.23,.27),(3.73,10.57,4.76,.04,.02)])
        gate(bone,[(.16,10.43,7.48,.21,.22),(1.15,10.44,7.45,.31,.27),
                   (2.28,10.51,7.29,.33,.31),(2.94,10.67,6.72,.04,.02)])
        gate(bone,[(3.09,10.62,5.98,.2,.26),(3.67,10.64,5.24,.32,.41),
                   (3.98,10.77,4.21,.22,.21),(4.13,10.82,3.04,.02,.02)])
        gate(basalt,[(1.52,10.92,7.15,.36,.32),(2.47,11,7.39,.31,.38),
                     (3.16,11,7.35,.27,.26),(4.22,11,6.54,.01,.01)])
        gate(bone,[(2.25,10.72,7,.25,.27),(2.71,10.8,7.59,.16,.22),
                   (2.85,10.91,8.24,.01,.01)])
    for m,y,w,h in [(bone,10.25,.68,1.49),(gold,10.02,.26,.99),(hot,9.92,.125,.68)]:
        sweep(m,[(0,y,7.56-h,.012,.012),(0,y,7.56,w,.33*w),(0,y,7.56+h,.012,.012)],n=4)
    obj = a.save('Ossuary')
    obj.data.transform(Matrix.Scale(16,4))
    obj.data.update()
    bake_crevices(obj.data)
    # Inlays and floor tiles are single-sided, with explicit winding.
    plates = bpy.data.meshes.new('Inlays')
    plates.from_pydata([v for _,points,_ in panels for v in points],[],
                       [(i,i+1,i+2,i+3) for i in range(0,4*len(panels),4)])
    layer = plates.uv_layers.new()
    materials = list(dict.fromkeys(m for m,_,_ in panels))
    for m in materials:
        plates.materials.append(m)
    for p,(m,_,uv) in zip(plates.polygons,panels):
        p.material_index = materials.index(m)
        for i,coords in zip(p.loop_indices,uv):
            layer.data[i].uv = coords
    trim = bpy.data.objects.new('Inlays',plates)
    bpy.context.collection.objects.link(trim)
    trim.select_set(True)
    (ART.parent/'assets'/'cover.json').write_text(json.dumps(blocks))
    bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Kiln.blend'))
    bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/'Kiln.glb'),
                              export_format='GLB',use_selection=True,export_tangents=True,
                              export_vertex_color='ACTIVE')


if __name__ == '__main__':
    build_ossuary()
