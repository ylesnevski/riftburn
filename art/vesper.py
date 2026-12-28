"""Vesper, the self-printed cosmonaut. +Y forward, dimensions in meters."""
from math import sin, cos, tau, pi
from pathlib import Path
import sys
import bpy
from mathutils import Matrix, Vector

ART = Path(__file__).resolve().parent
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sys.path.insert(0, str(ART))

from painted_mesh import box, rod, beam, loft, save, occlusion, gold, bronze, cyan, ivory, glass

cloth, seam, rubber = '422739', '603747', '201923'
plate, facet, strap = '51404a', '806361', '32242b'
inset, copper = '29202b', 'c05a23'


def form(color, profile, n=12):
    """Elliptical cross sections from waist to shoulders, helmet and boots."""
    loft([[(x+w*sin(tau*i/n),y+d*cos(tau*i/n),z) for i in range(n)]
          for x,y,z,w,d in profile],color)


def shield(color, outline, y, depth, cut=.82):
    center = sum(z for x,z in outline)/len(outline)
    loft([[(x*k,y+dy,center+(z-center)*k) for x,z in outline]
          for k,dy in [(1,0),(1,depth*.52),(cut,depth)]],color)


def helmet():
    form(plate,[(0,.018,-.115,.084,.093),(0,0,-.077,.116,.125),
                (0,-.016,.005,.14,.132),(0,-.013,.071,.121,.121),
                (0,-.024,.112,.081,.082),(0,-.023,.124,.044,.058)])
    # Swept brow and a continuous band of black glass around the face.
    def band(color,rows):
        loft([[(x*w,y-d*abs(x)**2,z+h*abs(x)) for x in (-1,-.77,-.44,0,.44,.77,1)]
              + [(w,-.006,z+h),(-w,-.006,z+h)] for w,y,d,z,h in rows],color)
    band(facet,[(.075,.119,.067,-.133,.033),(.104,.153,.104,-.107,.046),
                (.117,.144,.118,-.083,.062)])
    band(glass,[(.098,.154,.108,-.106,.054),(.123,.167,.132,-.031,.024),
                (.113,.167,.126,.041,.013),(.107,.145,.116,.062,.007)])
    band(plate,[(.123,.174,.144,.05,.01),(.119,.155,.132,.071,.011),
                (.079,.073,.077,.111,.002),(.044,.018,.039,.126,-.002)])
    band(cyan,[(.111,.17,.118,.012,.014),(.111,.17,.118,.024,.014)])
    box(copper,(0,-.024,.124),(.058,.115,.008),.003)
    for s in (-1,1):
        rod(rubber,(s*.08,.061,-.075),(s*.117,.061,-.075),.029,n=12)
        rod(gold,(s*.116,.061,-.075),(s*.123,.061,-.075),.022,n=12)
        rod(bronze,(s*.123,.061,-.075),(s*.126,.061,-.075),.016,n=12)
        beam(facet,[(s*.103,.056,-.069),(s*.135,.024,.013),(s*.107,-.057,.069)],.015)
    shield(inset,[(-.07,.062),(.07,.062),(.081,-.015),(.05,-.068),(-.05,-.068),(-.081,-.015)],-.124,-.03)
    for z in (.018,-.018):
        beam(cyan,[(-.041,-.156,z+.012),(0,-.157,z-.01),(.041,-.156,z+.012)],.006)
    return save('VesperHelmet')


def processor():
    # The exposed package is 38 cm across, including 32 bent gold leads.
    box(inset,(0,-.136,0),(.352,.066,.352),.026)
    box(plate,(0,-.171,0),(.329,.024,.329),.011)
    box(gold,(0,-.184,0),(.266,.014,.266),.006)
    box(rubber,(0,-.191,0),(.252,.008,.252),.003)
    for s in (-1,1):
        for t in (-1,1):
            rod(facet,(s*.144,-.183,t*.144),(s*.144,-.195,t*.144),.011)
            rod(rubber,(s*.144,-.195,t*.144),(s*.144,-.197,t*.144),.005,n=6)
    for i in range(4):
        rot = Matrix.Rotation(i*pi/2,3,'Y')
        for j in range(8):
            x = (j-3.5)*.029
            # Chamfered lead over the edge of the housing.
            loft([[rot @ Vector((x+dx,y,z)) for y,z in
                   [(-.137,.17),(-.137,.192),(-.177,.192),(-.199,.178),
                    (-.199,.142),(-.186,.142),(-.186,.169),(-.17,.179)]]
                   for dx in (-.009,.009)],gold)
            u = (j-3.5)*.009
            points = [rot @ Vector((a,-.197,b)) for a,b in
                      [(u,.036),(u,.059-abs(u)*.46),(x,.088),(x,.124)]]
            beam(bronze if j%2 else gold,points,.0021)
    # Iridescent fields beneath the traces, with a luminous square die.
    for i in range(8):
        for j in range(8):
            tone = ('282136','242d44','352039','163338','322238')[(i*5+j*3+i*j)%5]
            box(tone,((i-3.5)*.031,-.195,(j-3.5)*.031),(.03,.001,.03))
    box(inset,(0,-.199,0),(.092,.012,.092),.004)
    box(cyan,(0,-.207,0),(.079,.005,.079))
    box('102332',(0,-.211,0),(.061,.005,.061))
    return save('VesperCPU')


def torso():
    form(cloth,[(0,0,-.082,.128,.09),(0,0,.026,.173,.119),
                (0,0,.169,.135,.099),(0,0,.276,.157,.111),
                (0,0,.419,.197,.13),(0,0,.502,.207,.106),(0,0,.544,.101,.089)])
    for i in range(4):
        rod(rubber if i%2 else cloth,(0,0,.535+i*.022),(0,0,.559+i*.022),.093)
    form(strap,[(0,0,.501,.158,.113),(0,0,.548,.123,.119),(0,0,.565,.104,.104)])
    for i in range(5):
        z = .167+i*.027
        form(cloth,[(0,0,z,.138+i*.005,.102+i*.003),
                    (0,0,z+.022,.141+i*.005,.106+i*.003)])
    form(strap,[(0,0,.099,.163,.119),(0,0,.151,.154,.115)])
    box(gold,(0,.119,.125),(.083,.017,.05),.006)
    box(plate,(0,.13,.125),(.06,.009,.038))
    for s in (-1,1):
        loft([[(s*x+dx,y+dy,z) for dx,dy in [(-.018,0),(.018,0),(.018,.014),(-.018,.014)]]
              for x,y,z in [(.102,-.127,.126),(.136,-.105,.461),(.149,-.04,.544),
                            (.141,.05,.543),(.137,.103,.461),(.12,.111,.347),
                            (.151,.067,.281),(.151,-.025,.257)]],strap)
        for z,y in [(.463,.123),(.327,.119)]:
            box(gold,(s*.134,y,z),(.054,.015,.039),.004)
            box(strap,(s*.134,y+.009,z),(.037,.006,.02))
        beam(seam,[(s*.056,.102,.151),(s*.069,.104,.266),(s*.093,.115,.344)],.011)
        beam(strap,[(s*.136,.104,.331),(s*.179,.049,.297),(s*.17,-.078,.27)],.019)
        beam(strap,[(s*.09,-.103,.133),(s*.113,-.121,.208)],.016)
    shield(plate,[(-.092,.462),(.092,.462),(.125,.399),(.088,.334),(-.088,.334),(-.125,.399)],.105,.046)
    shield(inset,[(-.063,.439),(.063,.439),(0,.345)],.15,.011)
    beam(cyan,[(-.04,.163,.423),(.04,.163,.423),(0,.163,.36),(-.04,.163,.423)],.004)
    return save('PressureSuit')


def segment(a,b,profile):
    start,end = Vector(a),Vector(b)
    for color,t,u,r,w in profile:
        rod(color,start.lerp(end,t),start.lerp(end,u),r,w,n=10)


def arm(s,shoulder,seated):
    elbow = (s*.276,-.227,.992) if seated else (s*.295,-.005,1.178)
    wrist = (s*.218,.013,1.004) if seated else (s*.335,.052,.912)
    segment(shoulder,elbow,[(cloth,-.045,1.02,.084,.051),(plate,-.04,.212,.072,.106),
        (ivory if s==1 else plate,.212,.309,.106,.102),(plate,.309,.455,.102,.079),
        (strap,.47,.51,.076,.073)])
    segment(elbow,wrist,[(cloth,-.03,1,.057,.046),(inset,.13,.28,.061,.068),
        (plate,.27,.68,.07,.054),(ivory if s==1 else plate,.68,.76,.054,.051),
        (strap,.85,.98,.054,.052),(bronze,.98,1,.053,.051)])
    for i in range(4):
        t = .77 + i*.068
        segment(shoulder,elbow,[(rubber,t,t+.044,.065-i*.002,.064-i*.002)])
    palm = Vector((s*.205,.072,1.01) if seated else (s*.339,.067,.849))
    rod(rubber,wrist,palm,.044,.042)
    box(rubber,palm,(.078,.097,.097),.021)
    box(plate,palm+Vector((s*.036,0,0)),(.019,.074,.065),.008)
    for k in range(4):
        offset = (k-1.5)*.019
        if seated:
            p = palm + Vector((0,.027,offset))
            beam(rubber,[p,p+Vector((0,.039,0)),p+Vector((-s*.043,.043,0))],.011)
        else:
            p = palm + Vector((0,offset,-.032))
            beam(rubber,[p,p+Vector((0,0,-.05)),p+Vector((-s*.023,0,-.083+abs(offset)))],.011)
    beam(rubber,[palm,palm+Vector((-s*.026,.057,-.012)),
                 palm+Vector((-s*.044,.062,-.046))],.018)
    return save('RightArm' if s==-1 else 'LeftArm')


def leg(s,seated):
    hip = (s*.096,-.25,.802) if seated else (s*.092,0,.974)
    knee = (s*.133,.134,.82) if seated else (s*.139,.023,.541)
    ankle = (s*.127,.244,.51) if seated else (s*.177,0,.126)
    segment(hip,knee,[(cloth,-.07,.35,.091,.109),(cloth,.35,1.04,.109,.066),
        (strap,.25,.337,.111,.111),(seam,.82,.863,.083,.081),(rubber,.91,1.1,.081,.073)])
    segment(knee,ankle,[(rubber,-.04,1,.068,.052),(cloth,.11,.4,.072,.089),
        (plate,.39,.81,.091,.054),(strap,.83,.94,.06,.055),(bronze,.94,.966,.055,.055)])
    box(inset,Vector(knee)+Vector((0,.045,.006)),(.14,.08,.19),.035)
    box(facet,Vector(knee)+Vector((0,.069,.006)),(.11,.065,.149),.031)
    for i in range(3):
        segment(knee,ankle,[(strap,.04+i*.061,.079+i*.061,.077,.075)])
    if not seated:
        beam(strap,[(s*.061,.114,1.096),(s*.131,.096,.982),(s*.193,.052,.916),
                    (s*.194,-.062,.913),(s*.086,-.113,1.084)],.019)
        box(gold,(s*.164,.088,.944),(.053,.019,.049),.005)
        box(strap,(s*.164,.099,.944),(.034,.009,.031))
    x,y,z = ankle
    form(plate,[(x,y+.043,z-.103,.078,.144),(x,y+.045,z-.047,.076,.142),
                (x,y,z+.035,.062,.081)],10)
    box(rubber,(x,y+.042,z-.105),(.155,.287,.04),.015)
    box(strap,(x,y+.083,z-.018),(.137,.044,.039),.01,.26)
    box(bronze,(x+s*.065,y+.078,z-.017),(.016,.052,.037),.005)
    box(facet,(x,y+.139,z-.069),(.129,.099,.066),.024)
    return save('RightLeg' if s==-1 else 'LeftLeg')


def build_vesper(seated=False):
    hip = Vector((0,-.235,.817) if seated else (0,0,.974))
    rotation = Matrix.Rotation(.197 if seated else 0,3,'X')
    suit,head,chip = torso(),helmet(),processor()
    suit.data.transform(Matrix.Translation(hip) @ rotation.to_4x4())
    head.data.transform(Matrix.Translation(hip+rotation @ Vector((0,.019,.728))))
    chip.data.transform(Matrix.Translation(hip+rotation @ Vector((0,0,.348))) @ rotation.to_4x4())
    parts = [suit,head]
    for s in (-1,1):
        parts.append(arm(s,hip+rotation @ Vector((s*.196,0,.493)),seated))
        parts.append(leg(s,seated))
    occlusion(parts+[chip])
    if seated:
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = suit
        bpy.ops.object.join()
        suit.name = 'Driver'
        chip.parent = suit
        suit.hide_set(True)
        chip.hide_set(True)


if __name__ == '__main__':
    bpy.context.preferences.filepaths.save_version = 0
    build_vesper()
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_distance = 3.3
            view.region_3d.view_location = (0,0,.96)
            view.region_3d.view_rotation = Vector((1,3,-.4)).to_track_quat('-Z','Y')
    bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Vesper.blend'),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(ART/'Vesper.glb'),export_format='GLB',export_vertex_color='ACTIVE')
