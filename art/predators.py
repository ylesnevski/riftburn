"""Build the two floating enemies. Run in Blender, alone or from build.py."""
from pathlib import Path
import bpy
import bmesh
import numpy as np

ART = Path(__file__).resolve().parent
SIZE = 1024


def material(name, sheet):
    # The frontal study occupies the first 1024 px of each sheet. Bake its
    # pigment, microrelief and orange light separately for the game shader.
    image = bpy.data.images.load(str(ART / 'concepts' / (sheet + '.png')))
    w, h = image.size
    assert h == SIZE and w >= SIZE
    pixels = np.empty((h, w, 4), dtype=np.float32)
    image.pixels.foreach_get(pixels.ravel())
    rgb = pixels[:, :SIZE, :3].copy()
    bpy.data.images.remove(image)
    r, g, b = rgb.transpose(2, 0, 1)
    heat = np.clip((r - b - .28) * 2.4, 0, 1) * np.clip((r - .38)*2, 0, 1)
    light = rgb * heat[:, :, None]
    height = .35*r + .5*g + .15*b
    dy, dx = np.gradient(height)
    normal = np.stack([-dx*1.6, -dy*1.6, np.ones_like(dx)], axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .58
    shader.inputs['Emission Strength'].default_value = 3.2
    for role, data, y in [('Color', rgb, 440), ('Normal', normal*.5+.5, 40),
                          ('Emission', light, -360)]:
        key = name + '_' + role
        path = str(ART / 'textures' / (key + '.png'))
        raw = bpy.data.images.new(key, width=SIZE, height=SIZE, alpha=False)
        raw.colorspace_settings.name = 'Non-Color'
        rgba = np.ones((SIZE, SIZE, 4), dtype=np.float32)
        rgba[:, :, :3] = data
        raw.pixels.foreach_set(rgba.ravel())
        raw.filepath_raw = path
        raw.file_format = 'PNG'
        raw.save()
        bpy.data.images.remove(raw)
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(path)
        tex.location = (-860, y)
        if role == 'Normal':
            tex.image.colorspace_settings.name = 'Non-Color'
            convert = nodes.new('ShaderNodeNormalMap')
            convert.location = (-490, y)
            link(tex.outputs['Color'], convert.inputs['Color'])
            link(convert.outputs['Normal'], shader.inputs['Normal'])
        else:
            link(tex.outputs['Color'], shader.inputs['Base Color' if role == 'Color' else 'Emission Color'])
    return mat


class Sculpt:
    def __init__(self, bloom):
        self.cx = 535 if bloom else 482
        self.cy = 444
        self.scale = .00196
        self.mat = material('Bloom' if bloom else 'Predator', 'bloom' if bloom else 'shear')
        self.reset()

    def reset(self):
        self.bm = bmesh.new()
        self.layer = self.bm.loops.layers.uv.new('UVMap')
        self.coords = {}

    def face(self, verts, smooth, muscle=False):
        f = self.bm.faces.new(verts)
        f.smooth = smooth
        for loop in f.loops:
            v = loop.vert
            if muscle:
                # The upper thorax sits behind the mask in the study.
                # Unwrap it separately onto a band of exposed tendon.
                x, depth, z = v.co / self.scale
                tx = self.cx + 98 + x*.115 + depth*.045
                ty = 332 - z*.28 - abs(x)*.32
                loop[self.layer].uv = (tx/SIZE, 1-ty/SIZE)
            else:
                loop[self.layer].uv = self.coords[v]

    def loft(self, rows, side=1, soft=False, inset=.045, samples=None, thorax=False):
        # Each station spans two points in the frontal study, followed by
        # centre depth and ridge height. Wrap the UVs around the bevels.
        section = [(0,0),(.07,.45),(.32,.78),(.5,1),(.68,.78),(.93,.45),
                   (1,0),(.89,-.53),(.62,-.89),(.38,-.89),(.11,-.53)]
        if soft:
            section = [(0,0),(.05,.46),(.2,.82),(.36,.96),(.5,1),(.64,.96),
                       (.8,.82),(.95,.46),(1,0),(.9,-.65),(.68,-1),(.32,-1),(.1,-.65)]
        prev = None
        for i, (x0,y0,x1,y1,d,h) in enumerate(rows):
            ring = []
            for t,z in section:
                x = x0 + (x1-x0)*t
                y = y0 + (y1-y0)*t
                if thorax and 390 < y < 410:
                    # The jawline drops to a V beneath the overhang.
                    y = 436 - abs(x)*.46
                v = self.bm.verts.new((side*x*self.scale, -(d+h*z)*self.scale,
                                       (self.cy-y)*self.scale))
                u = t + (.5-t)*inset*2
                tx, ty = side*(x0+(x1-x0)*u), y0+(y1-y0)*u
                if thorax and 390 < ty < 410:
                    ty = y
                # Sample the inside of a single clean bevel on both blades.
                if samples:
                    left, right, ty = samples[i]
                    tx = left+(right-left)*u
                if thorax and ty > 450:
                    tx *= .88
                self.coords[v] = ((self.cx+tx)/SIZE, 1-ty/SIZE)
                ring.append(v)
            if prev is None:
                self.face(ring, False)
            else:
                for j in range(len(ring)):
                    hidden = thorax and (y0 < 410 or j == 0 or j > 8)
                    self.face([prev[j-1],prev[j],ring[j],ring[j-1]], soft, hidden)
            prev = ring
        self.face(prev, False)

    def finish(self, name, pivot=(0,444,0)):
        bm = self.bm
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(e.is_manifold for e in bm.edges)
        x,y,d = pivot
        origin = (x*self.scale, -d*self.scale, (self.cy-y)*self.scale)
        bmesh.ops.translate(bm, verts=list(bm.verts), vec=tuple(-a for a in origin))
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(name, mesh)
        obj.location = origin
        bpy.context.collection.objects.link(obj)
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        self.reset()

    def body(self, bloom):
        # Deep thorax narrows to the incandescent stinger.
        widths = ([(110,8,-85,16),(152,63,-74,86),(205,111,-65,127),
                   (272,149,-54,157),(340,175,-45,162),(398,131,-36,146),
                   (462,91,-27,122),(513,68,-7,91),(566,36,21,59),
                   (651,16,63,28),(785,1,112,1)] if bloom else
                  [(85,8,-94,14),(151,64,-83,93),(210,127,-78,141),
                   (290,189,-64,169),(351,198,-51,165),(401,153,-40,146),
                   (450,102,-29,123),(513,67,-5,96),(580,39,22,61),
                   (654,16,69,32),(752,1,120,1)])
        self.loft([(-w,y,w,y,d,h) for y,w,d,h in widths], soft=True, inset=.012, thorax=True)
        # Chiselled forehead shield projects out over the throat.
        mask = ([(24,1,5,2),(96,29,30,39),(158,63,52,66),(215,106,82,83),
                 (244,125,94,91),(274,88,124,84),(335,42,172,54),(411,1,244,2)]
                if bloom else
                [(1,3,-4,3),(64,24,16,39),(122,59,45,68),(171,103,71,91),
                 (207,141,94,108),(245,99,128,92),(312,55,179,68),(425,1,278,2)])
        self.loft([(-w,y,w,y,d,h) for y,w,d,h in mask], inset=.018)
        for s in [-1,1]:
            if bloom:
                self.loft([(88,188,119,283,-69,41),(145,143,171,234,-91,61),
                           (201,120,204,182,-138,45),(265,122,250,156,-185,27),
                           (320,142,298,161,-232,12),(361,176,359,177,-280,1)],s)
                self.loft([(62,240,54,373,-25,93),(125,188,128,403,-23,109),
                           (168,197,173,399,-22,99),(204,262,203,384,0,66),
                           (235,297,246,360,26,34)],s,True)
                self.loft([(51,412,21,607,-15,64),(84,450,86,578,-8,64),
                           (128,496,144,607,0,63),(189,531,194,587,22,46),
                           (225,535,238,558,47,18)],s,True)
            else:
                self.loft([(116,187,136,281,-65,47),(172,131,206,254,-92,73),
                           (213,95,232,189,-146,51),(260,124,254,163,-202,32),
                           (315,175,303,192,-250,17),(371,246,369,247,-308,1)],s)
                self.loft([(73,206,80,434,-41,103),(131,171,141,414,-30,124),
                           (173,133,188,431,-22,111),(206,181,219,474,-3,96),
                           (226,233,251,421,14,74),(259,289,274,371,39,43)],s,True)
                self.loft([(211,313,231,283,48,21),(210,369,265,299,56,54),
                           (192,407,281,341,69,70),(182,441,272,420,82,62),
                           (154,505,253,527,105,55),(125,547,230,576,129,49),
                           (119,606,202,627,164,45),(96,690,162,713,222,31),
                           (79,780,113,796,290,18),(27,921,29,920,383,1)],s,
                          samples=[(233,256,302),(236,269,330),(191,285,390),
                                   (175,263,450),(150,259,510),(124,228,570),
                                   (123,201,630),(101,171,690),(80,122,780),(53,63,870)])
        self.finish('Bloom' if bloom else 'Predator')

    def blades(self):
        for s, suffix in [(-1,'L'),(1,'R')]:
            self.loft([(135,337,157,369,66,21),(151,304,193,371,76,45),
                       (183,293,211,353,81,39),(242,252,250,386,94,55),
                       (288,232,311,331,111,47),(322,192,345,300,136,41),
                       (354,151,355,209,173,31),(475,83,474,85,239,1)],s,
                      samples=[(143,171,340),(155,212,330),(195,269,300),
                               (205,318,270),(246,333,240),(282,350,210),
                               (354,395,150),(402,423,120)])
            self.finish('Upper'+suffix,(166*s,337,75))
            self.loft([(156,528,138,567,61,26),(207,531,171,592,73,43),
                       (230,527,206,621,86,43),(262,539,269,670,108,57),
                       (313,609,303,701,135,49),(350,680,347,749,166,35),
                       (392,766,387,793,204,20),(439,861,440,863,259,1)],s,
                      samples=[(139,161,540),(159,219,565),(166,277,600),
                               (178,296,630),(221,329,690),(272,347,720),
                               (320,366,750),(361,386,780)])
            self.finish('Lower'+suffix,(173*s,563,75))


def build_enemies():
    for bloom, slot in [(False,'Imp'), (True,'Warden')]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        sculpt = Sculpt(bloom)
        sculpt.body(bloom)
        if bloom:
            sculpt.blades()
        sculpt.bm.free()
        bpy.ops.wm.save_as_mainfile(filepath=str(ART / (slot+'.blend')))
        bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/(slot+'.glb')),
                                  export_format='GLB', use_selection=True, export_tangents=True)


if __name__ == '__main__':
    build_enemies()
