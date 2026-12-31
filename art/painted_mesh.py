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
hide, welt, russet = 'ac392a', 'ce6542', '66221e'
rubber, tread, dust = '302532', '57454b', '604b4b'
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


def rover_finish(name, metal, rough):
    from surfaces import texture
    mat = texture(finish(name, metal, rough), 'ffffff', 'Skipper')
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    base = nodes.get('Principled BSDF').inputs['Base Color']
    paint = next(node for node in nodes if node.type == 'VERTEX_COLOR')
    paint.location = (-640, 570)
    mix = nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.location = (-260, 340)
    link(base.links[0].from_socket, mix.inputs[1])
    link(paint.outputs['Color'], mix.inputs[2])
    link(mix.outputs[0], base)
    return mat


def save_rover(name, tread_uv=None):
    return save(name, lambda mesh, colors: rover_paint(mesh, colors, tread_uv))


def rover_paint(mesh, colors, tread_uv):
    finishes = {
        'Enamel': (.12, .37, .68),
        'Alloy': (.36, .46, .42),
        'Brass': (.39, .31, .32),
        'Rubber': (0, .87, .39),
        'Leather': (0, .56, .24),
    }
    groups = {ivory: 'Enamel', edge: 'Enamel', gold: 'Brass', bronze: 'Brass',
              rubber: 'Rubber', tread: 'Rubber', dust: 'Rubber',
              hide: 'Leather', welt: 'Leather', russet: 'Leather',
              amber: 'Amber', cyan: 'Plasma'}
    lights = {'Amber': materials[2], 'Plasma': materials[3]}
    uv = mesh.uv_layers.new()
    slots = {}
    for p, color in zip(mesh.polygons, colors):
        kind = groups.get(color, 'Alloy')
        if kind not in slots:
            mat = lights.get(kind) or bpy.data.materials.get('Skipper_'+kind)
            slots[kind] = len(mesh.materials)
            mesh.materials.append(mat or rover_finish(kind, *finishes[kind][:2]))
        p.material_index = slots[kind]
        if kind in lights:
            continue
        # Local box projection keeps the grain fixed on spinning wheels.
        scale = finishes[kind][2]
        axis = max(range(3), key=lambda i: abs(p.normal[i]))
        u, v = ((1, 2), (0, 2), (1, 0))[axis]
        for i in p.loop_indices:
            co = mesh.vertices[mesh.loops[i].vertex_index].co
            if color == rubber:
                uv.data[i].uv = (co[u]/scale, .75 + .2*sin(co[v]*14))
            else:
                uv.data[i].uv = (co[u]/scale, co[v]/scale)


def export_rover(path):
    # Blender requires triangles or quads to calculate glTF tangents.
    # Run after saving the editable scene, once per linked mesh.
    for mesh in bpy.data.meshes:
        if mesh.users and mesh.uv_layers:
            data = bmesh.new()
            data.from_mesh(mesh)
            bmesh.ops.triangulate(data, faces=[f for f in data.faces if len(f.verts) > 4])
            data.to_mesh(mesh)
            data.free()
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB',
                              export_tangents=True, export_vertex_color='ACTIVE')


def pilot_paint(mesh, colors):
    for m in materials:
        mesh.materials.append(m)
    for p, color in zip(mesh.polygons, colors):
        p.material_index = {cyan: 3, glass: 4}.get(color, int(color in (gold, bronze)))


def save(name, paint=pilot_paint):
    global bm
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    bm = bmesh.new()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    colors = [palette[p.material_index] for p in mesh.polygons]
    paint(mesh, colors)
    layer = mesh.color_attributes.new(name='Enamel', type='BYTE_COLOR', domain='CORNER')
    for p, hexcode in zip(mesh.polygons, colors):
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
            if mesh.materials[f.material_index] not in materials[2:]:
                for i in f.loop_indices:
                    c = paint[i].color
                    paint[i].color = (*(v*factors[mesh.loops[i].vertex_index] for v in c[:3]),1)
