"""Marrow, the one-handed relic. Blender +Y is the projectile axis."""
from math import cos, sin, tau
from pathlib import Path
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))
from surfaces import texture


def crystal(mat):
    # Faceted aquamarine with light concentrated in the inclusions.
    n = 256
    y,x = (np.indices((n,n)) + .5)/n*2-1
    rng = np.random.default_rng(83)
    radius = np.hypot(x,y)
    a = np.arctan2(y,x)
    grain = rng.normal(0,.045,x.shape)
    for i in range(24):
        x0,y0 = rng.uniform(-.75,.75,2)
        grain += .035*np.sin(np.hypot(x-x0,y-y0)*rng.uniform(10,48))
    streak = np.exp(-abs(np.sin(3*a+.35))*radius*38)
    value = np.clip(.1+.59*(1-radius)+grain*.7+.42*streak,0,1)
    rgba = np.ones((n,n,4),dtype=np.float32)
    rgba[:,:,0] = value**5
    rgba[:,:,1] = value
    rgba[:,:,2] = np.minimum(value*1.08+.05,1)
    path = str(ART/'textures'/'Marrow_Crystal.png')
    raw = bpy.data.images.new('Crystal',width=n,height=n,alpha=False)
    raw.colorspace_settings.name = 'Non-Color'
    raw.pixels.foreach_set(rgba.ravel())
    raw.filepath_raw = path
    raw.file_format = 'PNG'
    raw.save()
    bpy.data.images.remove(raw)
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = bpy.data.images.load(path)
    node.location = (-500,100)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    mat.node_tree.links.new(node.outputs['Color'],shader.inputs['Emission Color'])


def surface(key, pigment, metal, rough, glow=0, family='Marrow'):
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    m.use_backface_culling = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if not glow:
        return texture(m, pigment, family)
    rgb = tuple((v/255)**2.2 for v in bytes.fromhex(pigment))+(1,)
    p.inputs['Base Color'].default_value = (.002,.02,.025,1)
    p.inputs['Emission Color'].default_value = rgb
    p.inputs['Emission Strength'].default_value = glow
    return m


class Part:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.materials = []

    def face(self, verts, mat, coords, smooth=False):
        if mat not in self.materials:
            self.materials.append(mat)
        face = self.bm.faces.new(verts)
        face.material_index = self.materials.index(mat)
        face.smooth = smooth
        for loop, uv in zip(face.loops, coords):
            loop[self.uv].uv = uv

    def sweep(self, mat, rows, n=8, axis=(1,0,0), smooth=False, phase=0, edge=None):
        # Centreline with two radii at each station. Project a reference
        # vector onto the cross section to keep ridges aligned on bends.
        path = [Vector(r[:3]) for r in rows]
        length = 0
        crystal_uv = mat.name == 'Aquamarine'
        for i, (p, row) in enumerate(zip(path, rows)):
            tangent = (path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
            b = tangent.cross(Vector(axis)).normalized()
            a = b.cross(tangent)
            assert a.length > .99
            circle = [(cos(phase+j*tau/n),sin(phase+j*tau/n)) for j in range(n)]
            disk = [(.5+.47*u*row[3]/rows[0][3],.5+.47*v*row[4]/rows[0][4])
                    for u,v in circle]
            ring = [self.bm.verts.new((p+a*u*row[3]+b*v*row[4])*.001) for u,v in circle]
            if i:
                start = length
                length += (p-path[i-1]).length/160
                for j in range(n):
                    k = (j+1)%n
                    uv = [(j/n,start),((j+1)/n,start),((j+1)/n,length),(j/n,length)]
                    if crystal_uv:
                        uv = [last_disk[j],last_disk[k],disk[k],disk[j]]
                    finish = edge if edge and i in (1,len(path)-1) else mat
                    self.face([prev[j],prev[k],ring[k],ring[j]],finish,uv,smooth)
            if i in (0,len(path)-1):
                self.face(ring,mat,disk if crystal_uv else [(.5+.47*u,.5+.47*v) for u,v in circle])
            prev = ring
            last_disk = disk

    def save(self, name, origin=(0,0,0), parent=None):
        bm = self.bm
        pivot = Vector(origin)*.001
        bmesh.ops.translate(bm, verts=list(bm.verts), vec=-pivot)
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(e.is_manifold for e in bm.edges)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for mat in self.materials:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        obj.location = pivot if parent is None else pivot-parent.location
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        return obj


def build_marrow():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    ivory = surface('Ivory','f2d5af',.03,.54)
    iron = surface('Iron','37303a',.58,.44)
    rim = surface('Patina','a16b46',.52,.38)
    sinew = surface('Sinew','8d2530',.04,.36)
    light = surface('Plasma','0ce4ff',.15,.22,2)
    gem = surface('Aquamarine','09bddd',.28,.25,1.8)
    crystal(gem)
    body, tissue, jaw, crown = Part(), Part(), Part(), Part()
    # Black horn grip and the hook over the shooter's knuckles.
    body.sweep(iron,[(0,22,-23,21,30),(0,12,-46,30,39),(0,-18,-81,29,39),
                     (0,-39,-117,27,34),(0,-43,-161,25,31),(0,-34,-189,22,26),
                     (0,-9,-207,14,14),(0,33,-227,.7,.7)],10)
    body.sweep(iron,[(0,-46,8,22,22),(0,-42,49,21,20),(0,-29,78,18,18),
                     (0,-11,94,15,14),(0,14,102,12,10),(0,43,105,9,7),
                     (0,80,97,5,4),(0,106,82,.6,.6)],7)
    # Drum housing and dark spine below the split ivory mantle.
    body.sweep(iron,[(0,-65,17,25,24),(0,-38,26,37,35),(0,13,39,41,38),
                     (0,77,52,40,31),(0,124,48,35,28),(0,188,30,26,27),
                     (0,219,35,12,16)],10,edge=rim)
    body.sweep(iron,[(0,-22,-58,22,19),(0,59,-61,32,16),(0,110,-55,31,14),
                     (0,164,-36,23,17),(0,208,-37,10,9)])
    # Paired upper blades leave a thin illuminated cleft in the dorsal ridge.
    for s in (-1,1):
        # Worn cheek plates seat the rib ends and frame the rear crystal.
        body.sweep(iron,[(s*19,-68,12,7,18),(s*30,-55,19,10,26),
                         (s*38,-30,18,12,33),(s*44,-8,3,11,38),
                         (s*41,13,-24,8,24),(s*28,41,-47,3,8)],8,edge=rim)
        body.sweep(rim,[(s*23,-67,30,1,1),(s*37,-49,39,2,3),
                        (s*45,-29,40,2,3),(s*53,-8,22,.5,.5)],5)
        body.sweep(iron,[(s*17,-41,-187,4,8),(s*26,-37,-163,8,12),
                         (s*31,-35,-135,6,9),(s*32,-28,-108,2,2)],6,edge=rim)
        body.sweep(rim,[(s*9,13,-217,1,1),(s*20,-18,-197,2,2),
                        (s*23,-37,-179,1,1)],5)
        body.sweep(ivory,[(s*7,-45,77,.5,.5),(s*18,-39,58,8,10),
                          (s*26,-45,39,10,13),(s*26,-62,21,5,9)],6)
        for j in range(3):
            tissue.sweep(sinew,[(s*(12+j*4),-48,26,4,5),(s*(19+j*4),-40,47,5,6),
                                (s*(22+j*4),-24,65,6,6),(s*(24+j*3),-3,74+j*4,5,5),
                                (s*24,23,75,3,3)],7,smooth=True)
        crown.sweep(ivory,[(s*14,-8,63,12,9),(s*20,42,76,19,14),
                           (s*19,94,80,17,13),(s*17,147,72,16,15),
                           (s*16,187,68,17,23),(s*14,223,56,15,19),
                           (s*14,273,54,13,17),(s*11,318,44,10,11),
                           (s*5,356,23,.5,.5)],7)
        crown.sweep(ivory,[(s*18,150,84,.6,.6),(s*22,181,70,12,12),
                           (s*25,206,64,10,11),(s*24,247,56,.6,.6)],6)
        jaw.sweep(ivory,[(s*24,110,-64,.5,.5),(s*23,154,-51,9,10),
                         (s*19,196,-46,15,15),(s*17,222,-54,15,17),
                         (s*16,272,-56,12,12),(s*14,312,-45,9,8),
                         (s*10,349,-17,.5,.5)],7)
        # Exposed bundles follow the housing and twist down the grip.
        for j in range(4):
            tissue.sweep(sinew,[(s*(14+j*2),-38,43+j*4,2,2),
                                (s*(22+j*2),-21,63+j*4,5,5),
                                (s*(21+j*3),-3,73+j*5,6,6),
                                (s*(25+j*3),21,72+j*4,6,6),
                                (s*(31+j*2),49,65+j*4,5,6),
                                (s*(30+j*2),108,56+j*5,6,6),
                                (s*(24+j*2),161,45+j*4,6,6),
                                (s*(13+j*3),210,43+j*4,3,3)],7,smooth=True)
            tissue.sweep(sinew,[(s*14,200,-42+j*3,3,4),(s*30,152,-44-j*4,6,5),
                                (s*34,97,-53-j*4,6,6),(s*(36-j),44,-46-j*6,7,6),
                                (s*33,6,-57-j*7,6,6),(s*31,-17,-73-j*9,6,6),
                                (s*28,-31,-88-j*9,5,6),(s*26,-42+j*3,-112-j*8,5,6),
                                (s*24,-45+j*6,-141-j*7,4,4),(s*14,-25,-186,1,1)],7,smooth=True)
        tissue.sweep(sinew,[(s*18,178,38,3,3),(s*29,147,55,5,5),
                            (s*37,110,66,7,6),(s*39,65,68,6,6),
                            (s*38,36,59,5,6),(s*32,15,38,2,3)],8,smooth=True)
        # Three hooked ribs over each face of the rotor.
        for rib in [
            [(-26,12,7),(0,47,10),(32,70,10),(68,78,8),(100,74,5),(132,56,.6)],
            [(-13,-14,6),(6,21,10),(29,38,10),(62,43,7),(94,34,.5)],
            [(7,-43,5),(17,-17,9),(34,-3,9),(61,4,6),(88,-6,.5)]]:
            body.sweep(ivory,[(s*(42 if i==0 else 59+i),y,z,r*.72,r)
                              for i,(y,z,r) in enumerate(rib)],7)
    crown.sweep(light,[(0,4,68,1,1),(0,51,83,4,5),(0,94,87,4,4),
                       (0,158,78,4,5),(0,208,65,4,4),(0,283,59,.4,.4)],6)
    crown.save('UpperJaw',(0,150,55))
    jaw.save('LowerJaw',(0,150,-46))
    tissue.save('Tendons',(0,68,0))

    # A cut diamond with a narrow glowing centre faces the player.
    def diamond(part, mat, x,z, width,height, y, depth):
        part.sweep(mat,[(x,y,z,width*.78,height*.78),(x,y-depth*.38,z,width,height),
                        (x,y-depth,z,width*.13,height*.32)],4)
    diamond(body,iron,0,16,45,63,-42,35)
    diamond(body,rim,0,16,43,61,-56,26)
    diamond(body,ivory,0,16,40,58,-63,23)
    rear = Part()
    diamond(body,iron,0,16,17,40,-76,14)
    diamond(rear,gem,0,16,13,35,-82,14)
    rear.save('Heart')
    # Revolving six-cell cassette. The ring turns about local X.
    center = (0,76,2)
    drum = Part()
    def disc(part,mat,y,z,levels,n):
        part.sweep(mat,[(x,y,z,r,r) for x,r in levels],n,axis=(0,1,0))
    disc(drum,iron,76,2,[(-43,64),(-39,70),(39,70),(43,64)],32)
    for s in (-1,1):
        disc(drum,rim,76,2,[(s*40,65),(s*43,67),(s*45,64)],32)
        disc(drum,iron,76,2,[(s*44,63),(s*46,62)],32)
        disc(drum,rim,76,2,[(s*46,16),(s*49,14)],6)
        disc(drum,iron,76,2,[(s*49,11),(s*52,8)],6)
    cells = []
    for i in range(6):
        a = i*tau/6
        y,z = 76+40*sin(a),2+40*cos(a)
        cell = Part()
        for s in (-1,1):
            disc(drum,rim,y,z,[(s*45,22),(s*49,21)],6)
            disc(drum,iron,y,z,[(s*49,20),(s*51,18)],6)
            disc(cell,gem,y,z,[(s*51,16),(s*53,14),(s*55,5)],6)
        cells.append(cell)
        # Matching rear gauges remain visible when looking down the spine.
        x,h = (-1 if i<3 else 1)*(24 if i%3==1 else 19),16+(i%3-1)*15
        diamond(body,iron,x,h,6,8,-65,16)
        pip = Part()
        diamond(pip,gem,x,h,4,6,-79,5)
        pip.save('Pip'+str(i))
    rotor = drum.save('Rotor',center)
    for i, cell in enumerate(cells):
        cell.save('Cell'+str(i),center,rotor)
    body.save('Marrow')
    star = Part()
    for r,h in [(19,4),(4,25)]:
        diamond(star,light,0,0,r,h,302,10)
    star.sweep(light,[(0,276,0,.2,.2),(0,297,0,5,5),(0,318,0,.2,.2)],4)
    star.save('Spark',(0,297,0))
    bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Volt.blend'))
    bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/'Volt.glb'),
                              export_format='GLB',use_selection=True,export_tangents=True)


if __name__ == '__main__':
    build_marrow()
