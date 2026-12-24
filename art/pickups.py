"""Ossuary reliquaries. Dimensions in millimetres, Z up, fronts toward -Y."""
from math import cos, sin, tau, pi
from pathlib import Path
import sys
import bpy
import numpy as np

ART = Path(__file__).resolve().parent
sys.path.insert(0,str(ART))
from functools import partial
from marrow import Part, surface as make_surface
from ossuary import bake_crevices
from surfaces import cache, texture

surface = partial(make_surface, family='Relic')


def glaze(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value = .235
    p.inputs['Metallic'].default_value = .1
    return texture(m,color,'Relic')


def export(part, name):
    obj = part.save(name)
    bake_crevices(obj.data)
    bpy.ops.wm.save_as_mainfile(filepath=str(ART/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(ART.parent/'assets'/(name+'.glb')),
                              export_format='GLB',use_selection=True,export_tangents=True,
                              export_vertex_color='ACTIVE')


def amber_map():
    # Each facet runs a quarter of the way around the texture. V follows
    # the cut from the bezel to the tip, 32 mm along a 160 mm UV repeat.
    n = 128
    y,x = np.indices((n,n))/n
    edge = np.abs((x*4)%1-.5)*2
    flare = np.exp(-((y-.18)/.047)**2)
    grain = np.random.default_rng(42).normal(0,.046,x.shape)
    rgba = np.ones((n,n,4),dtype=np.float32)
    rgba[:,:,0] = .83+.11*edge+grain
    rgba[:,:,1] = .21+.2*edge+.41*flare+.19*y+.07*np.sin(tau*x)+grain
    rgba[:,:,2] = .055+.14*flare+grain
    path = str(ART/'textures'/'Relic_Amber.png')
    raw = bpy.data.images.new('Amber',width=n,height=n,alpha=False)
    raw.colorspace_settings.name = 'Non-Color'
    raw.pixels.foreach_set(np.clip(rgba,0,1).ravel())
    raw.filepath_raw = path
    raw.file_format = 'PNG'
    raw.save()
    bpy.data.images.remove(raw)
    return bpy.data.images.load(path)


def urn(a, ivory, brass):
    teal = glaze('Turquoise','08798a')
    # Radius, height, material of the next band. The last rows turn inward
    # to form the hollow neck and the dark interior of the vessel.
    rows = [(228,-540,brass),(244,-528,brass),(243,-505,ivory),
            (224,-498,ivory),(194,-456,ivory),(182,-417,ivory),(191,-389,brass),
            (207,-383,brass),(205,-361,teal),(262,-307,teal),(311,-245,teal),
            (350,-165,teal),(373,-82,teal),(377,-32,brass),(384,-26,brass),
            (384,-7,brass),(377,0,teal),(370,78,teal),(347,141,teal),
            (310,192,teal),(243,245,teal),(174,284,teal),(146,315,teal),
            (132,367,teal),(135,422,brass),(213,439,brass),(253,481,brass),
            (245,500,brass),(217,535,brass),(194,540,brass),(177,530,teal),
            (172,501,teal),(107,420,teal),(109,322,teal),(154,265,teal),
            (295,155,teal),(325,0,teal),(282,-205,teal),(140,-345,teal)]
    count = 48
    rings = []
    for r,z,m in rows:
        ring = []
        for i in range(count):
            angle = tau*i/count
            radius = r + (9*cos(16*angle) if -505 < z < -383 else 0)
            ring.append(a.bm.verts.new((radius*cos(angle)*.001,radius*sin(angle)*.001,z*.001)))
        rings.append(ring)
    for j,(r,z,m) in enumerate(rows[:-1]):
        bottom,top = rings[j:j+2]
        for i in range(count):
            k = (i+1)%count
            u,v = 2*i/count,2*(i+1)/count
            b,t = z/1060,rows[j+1][1]/1060
            a.face([bottom[i],bottom[k],top[k],top[i]],m,[(u,b),(v,b),(v,t),(u,t)],m==teal)
    for ring,m in [(rings[0],brass),(rings[-1],teal)]:
        a.face(ring,m,[(.5+.45*cos(tau*i/count),.5+.45*sin(tau*i/count)) for i in range(count)])

    # Fine gold repairs travel over the curved glaze from shoulder to foot.
    for k in range(6):
        points = []
        for r,z,_ in rows[7:24]:
            t = k*tau/6 + .22*sin(z*.014+k) + .038*sin(z*.18+k)
            points.append(((r+1)*sin(t),-(r+1)*cos(t),z,2.4,2.1))
        a.sweep(brass,points,5,axis=(cos(k*tau/6),sin(k*tau/6),0))

    for s in (-1,1):
        for profile in [
            [(124,391,29),(170,418,41),(222,422,36),(278,398,30),
             (324,351,26),(343,302,17),(312,252,1)],
            [(218,218,2),(209,257,16),(222,302,30),(266,334,39),
             (326,332,42),(379,291,39),(419,232,44),(434,155,37),
             (438,74,30),(430,-20,23),(410,-120,16),(373,-216,9),(330,-282,1)]]:
            a.sweep(ivory,[(s*x,0,z,w*1.14,w) for x,z,w in profile],
                    n=8,axis=(0,1,0))
    # One amber inlay per remaining hit, repeated on the reverse face.
    jewel = amber_map()
    for i in range(4):
        amber = surface('Seal'+str(i),'ff6708',.06,.22,2.1)
        shader = amber.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (.21,.045,.005,1)
        tex = amber.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = jewel
        amber.node_tree.links.new(tex.outputs['Color'],shader.inputs['Emission Color'])
        for side in (0,pi):
            t = side+(i-1.5)*.505
            for m,levels in [(brass,[(364,48,80),(392,52,84),(411,35,60)]),
                             (amber,[(407,32,55),(425,24,39),(439,2,6)])]:
                a.sweep(m,[(sin(t)*r,-cos(t)*r,-16,w,h) for r,w,h in levels],
                        n=4,axis=(cos(t),sin(t),0))


def shrine(a, ivory, brass):
    emerald = glaze('Emerald','075423')
    backing = emerald.node_tree.nodes.get('Principled BSDF')
    backing.inputs['Emission Color'].default_value = (.001,.021,.008,1)
    backing.inputs['Emission Strength'].default_value = 1
    red = surface('Sinew','83222b',.05,.42)
    recovery = surface('Recovery','3cff72',0,.22,1.45)
    shader = recovery.node_tree.nodes.get('Principled BSDF')
    tex = recovery.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = next(n.image for n in emerald.node_tree.nodes
                     if n.type == 'TEX_IMAGE' and 'Color' in n.image.name)
    recovery.node_tree.links.new(tex.outputs['Color'],shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = 13
    shader.inputs['Base Color'].default_value = (.07,.47,.064,1)
    ember = surface('Crown','ffa227',.12,.28,2.2)
    # Extrude flat symbols and arched panels with a chamfer around the rim.
    def relief(mat,outline,depth,bevel,offset=0):
        rings = []
        for y,scale in [(-depth,.95),(-depth+bevel,1),(depth-bevel,1),(depth,.95)]:
            rings.append([a.bm.verts.new((x*scale*.001,(offset+y)*.001,z*scale*.001))
                          for x,z in outline])
        for ring in [rings[0],rings[-1]]:
            a.face(ring,mat,[(x/540+.5,z/540+.5) for x,z in outline])
        for front,back in zip(rings,rings[1:]):
            for i in range(len(front)):
                a.face([front[i-1],front[i],back[i],back[i-1]],mat,
                       [(0,0),(.3,0),(.3,.4),(0,.4)])

    relief(emerald,[(-267,-285),(267,-285),(267,86),(241,159),(181,205),
                    (78,238),(0,281),(-78,238),(-181,205),(-241,159),(-267,86)],109,12)
    def curve(m, rows, y, depth=1, smooth=False):
        a.sweep(m,[(x,y,z,w*depth,w) for x,z,w in rows],8,(0,1,0),smooth)
    for s in (-1,1):
        curve(ivory,[(s*317,-342,55),(s*310,-281,45),(s*301,-228,32),
                     (s*299,40,33),(s*315,99,51),(s*278,160,40),
                     (s*231,196,26),(s*197,247,2)],0,3.3)
        curve(ivory,[(s*349,-304,43),(s*214,-297,43),(s*61,-283,47),(0,-281,48)],0,3.1)
    for d in (-1,1):
        y = 110*d
        for s in (-1,1):
            curve(red,[(s*298,76,15),(s*260,176,32),(s*183,232,29),
                       (s*75,277,25),(0,322,19)],y*.72,1.5,True)
            curve(ivory,[(0,384,4),(s*34,341,24),(s*99,289,25),(s*174,254,26),
                         (s*241,231,25),(s*286,151,1)],y*.64,2.1)
            curve(ivory,[(0,312,18),(s*91,235,24),(s*201,189,25),
                         (s*248,141,27),(s*269,85,33),(s*271,-102,21),
                         (s*265,-236,21),(s*282,-318,39)],y,1.45)
            curve(ivory,[(s*333,-344,24),(s*308,-270,22),(s*311,-132,14),
                         (s*311,-68,26),(s*311,-1,14),(s*312,67,24),(s*314,146,1)],y*1.19)
            curve(brass,[(s*196,-262,6),(s*218,-219,6),(s*218,38,7),
                         (s*189,117,6),(s*135,164,6),(0,225,6)],y*1.03)
            curve(brass,[(s*218,43,6),(s*183,64,5),(s*153,61,1)],y*1.05)
            curve(ivory,[(s*350,-316,35),(s*233,-297,34),(s*131,-293,28),
                         (s*70,-252,22),(0,-240,17)],y*1.15)
        for m,width,height,r in [(ivory,78,129,130),(brass,39,84,157),(ember,24,61,178)]:
            a.sweep(m,[(0,d*r,262,width,height),(0,d*(r+18),262,width*.75,height*.8),
                       (0,d*(r+33),262,1,5)],4)
        l,w = 146,48
        relief(recovery,[(x,z-35) for x,z in [(-w,l),(w,l),(w,w),(l,w),(l,-w),(w,-w),
               (w,-l),(-w,-l),(-w,-w),(-l,-w),(-l,w),(-w,w)]],14,5,116*d)
        # Fossil boss at the foot of the arch.
        a.sweep(brass,[(0,122*d,-288,69,69),(0,158*d,-288,64,64)],24)
        a.sweep(ivory,[(0,157*d,-288,61,61),(0,166*d,-288,56,56)],24)
        for i in range(14):
            angle=tau*i/14
            curve(brass,[(cos(angle)*r,-288+sin(angle)*r,w) for r,w in
                         [(12,1),(38,3),(56,1)]],167*d)
        curve(brass,[(cos(i*.38)*(2+i*.74),-288+sin(i*.38)*(2+i*.74),2.6)
                     for i in range(22)],169*d)


def build_pickups():
    for name, sculpt in [('Vase',urn),('Aid',shrine)]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        cache.clear()
        part = Part()
        sculpt(part,surface('Ivory','f2d5af',.03,.54),surface('Patina','dea54a',.48,.36))
        export(part,name)


if __name__ == '__main__':
    build_pickups()
