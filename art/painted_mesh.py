"""Batched vertex-painted solids shared by the Skipper and its pilot."""
from math import cos, sin, tau, sqrt
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

def finish(name, metal, rough, emission=0, light=(1, .19, .008, 1)):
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
        shader.inputs['Emission Color'].default_value = light
        shader.inputs['Emission Strength'].default_value = emission
    return mat


materials = [finish('Skipper enamel', .09, .61), finish('Brushed brass', .58, .34),
             finish('Amber running lights', 0, .3, 3.2)]
ivory, edge = 'ebd7b8', 'b79a7b'
iron, dark, trim = '504755', '221e29', '796663'
gold, bronze, amber = 'e4a449', 'a76429', 'ff6708'
hide, welt, russet = '712a23', '97482d', '4b211c'
rubber, tread, dust = '27222b', '493c3e', '514141'
cyan = '59ffff'
materials.append(finish('Vesper signal', .05, .24, 3.5, (.028, .92, 1, 1)))
glass = '100f1b'
materials.append(finish('Obsidian visor', .52, .17))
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
    bpy.context.scene.collection.objects.link(obj)
    colors = [palette[p.material_index] for p in mesh.polygons]
    for m in materials:
        mesh.materials.append(m)
    layer = mesh.color_attributes.new(name='Enamel', type='BYTE_COLOR', domain='CORNER')
    for p, hexcode in zip(mesh.polygons, colors):
        p.material_index = {amber: 2, cyan: 3, glass: 4}.get(hexcode, int(hexcode in (gold, bronze)))
        rgb = tuple(v/255 for v in bytes.fromhex(hexcode))
        for loop in p.loop_indices:
            layer.data[loop].color_srgb = (*rgb, 1)
    return obj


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
            if f.material_index < 2:
                for i in f.loop_indices:
                    c = paint[i].color
                    paint[i].color = (*(v*factors[mesh.loops[i].vertex_index] for v in c[:3]),1)
