"""Tileable albedo and OpenGL tangent-space normal fields for Blender and glTF."""
from pathlib import Path
import bpy
import numpy as np

folder=Path(__file__).parent/'textures'
folder.mkdir(exist_ok=True)
cache={}

def fields(family,material,color):
    plate=family=='Kiln' and material in ('Steel','Carbon')
    n=512 if plate or family in ('Marrow','Ossuary','Relic') else 256
    rng=np.random.default_rng(sum(map(ord,family+material)))
    y,x=(np.indices((n,n))+.5)/n
    def noise(w,h=None):
        h=h or w
        grid=rng.standard_normal((h,w))
        i,j=(x*w).astype(int),(y*h).astype(int)
        a,b=x*w-i,y*h-j
        a,b=a*a*(3-2*a),b*b*(3-2*b)
        right,above=(i+1)%w,(j+1)%h
        return (1-b)*((1-a)*grid[j,i]+a*grid[j,right])+b*((1-a)*grid[above,i]+a*grid[above,right])
    def ramp(v): return np.clip(v,0,1)
    def wave(t): return np.sin(2*np.pi*t)
    grit=noise(n//2)
    cloudy=.5*noise(5)+.28*noise(12)+.19*noise(35)+.12*noise(80)
    grain=noise(6,n//2)
    base=np.array(list(bytes.fromhex(color)))/255
    value=1.09+.18*cloudy+.055*grit
    height=.27*cloudy+.055*grit
    rust=np.zeros_like(x)
    wear=np.zeros_like(x)
    if family=='Skipper':
        # Near-white maps multiply the per-corner paint and contact shadows.
        score=ramp((noise(8,n)-1.65)*2)*ramp(cloudy+.52)
        if material=='Rubber':
            dust=ramp(.45+.5*cloudy+.17*grit)
            pits=ramp(noise(87)+.3*grit-1.42)
            value=.84+.15*dust+.059*grit-.27*pits
            height=.11*cloudy+.075*grit-.31*pits
            # One tread block spans the bottom half. Reserve the top for sidewalls.
            groove=ramp((.023-abs(abs(y-.25)-.23))*105)
            value-=.52*groove
            height-=1.5*groove
        elif material=='Leather':
            pebble=np.tanh(1.7*noise(78,98))
            creases=ramp(1-abs(noise(5,22)+.19*noise(15,27))*4)*ramp(cloudy+.6)
            value=.92+.065*cloudy+.07*pebble-.24*creases
            height=.095*pebble+.03*grit-.23*creases
        elif material=='Enamel':
            flecks=ramp(noise(82)+.45*grit-1.86)
            value=.97+.042*cloudy+.012*grit-.17*score-.14*flecks
            height=.012*grit-.15*score-.11*flecks
            rust=.09*ramp(-cloudy-.32)
        else:
            value=.92+.068*cloudy+.063*grain-.21*score
            height=.053*grain-.19*score+.018*grit
    elif family=='Breacher' and material=='Skin':
        vein=ramp(1-abs(noise(6,2)+.18*noise(10,4)+.04*noise(20))*6)
        hair=ramp((noise(128,18)-1.75)*1.6)
        value=.98+.052*cloudy+.024*grit-.024*vein-.12*hair
        height=.018*grit+.18*vein-.024*hair
    elif family=='Breacher':
        # Broken pebble grain and shallow compression folds in black leather.
        pebble=np.tanh(1.7*noise(85,106))
        folds=ramp(1-abs(noise(5,21)+.2*noise(15,26))*3)*ramp(cloudy+.65)
        value=1+.14*cloudy+.085*grit+.09*pebble-.22*folds
        height=.08*pebble+.034*grit-.24*folds
        if material=='Cuff':
            hem=np.minimum(y,1-y)
            thread=ramp(1-abs(hem-.105)*27)*ramp(5*(wave(x*32)+.33))
            height+=.35*thread-.12*ramp(1-abs(hem-.15)*65)
            wear=.68*thread
    elif family=='Relic' and material in ('Turquoise','Emerald'):
        # Hairline crazing in the fired glaze. Wrap seed indices across
        # texture boundaries so the field closes around the turned vessel.
        ncell=21
        seeds=rng.uniform(.09,.91,(ncell,ncell,2))
        u=x*ncell+.05*noise(48)
        v=y*ncell+.05*noise(48)
        first,second=np.full_like(x,10),np.full_like(x,10)
        for i in (-1,0,1):
            for j in (-1,0,1):
                a,b=np.floor(u).astype(int)+i,np.floor(v).astype(int)+j
                p=seeds[a%ncell,b%ncell]
                dist=np.hypot(u-a-p[:,:,0],v-b-p[:,:,1])
                second=np.minimum(second,np.maximum(first,dist))
                first=np.minimum(first,dist)
        seam=ramp(1-(second-first)*16)
        value=.94+.24*cloudy+.06*grit-.28*seam
        height=.08*cloudy-.11*seam+.013*grit
        wear=seam*ramp(cloudy+.15)*.29
        if material=='Turquoise':
            line=abs(noise(3)+.085*noise(13)+.024*noise(46))
            wear+=ramp(1-line*52)*ramp(noise(4)+.43)
    elif family=='Ossuary' and material in ('Limestone','Fossil'):
        fissure=ramp(1-abs(noise(5)+.1*noise(30)+.021*noise(103))*34)*ramp(noise(5)+.4)
        edge=np.minimum(np.minimum(x,1-x),np.minimum(y,1-y))
        bevel=ramp(1-edge*68+.13*noise(96))
        pits=ramp(noise(95)+.55*grit-1.6)
        value=.98+.13*cloudy+.055*noise(48)+.043*grit-.28*pits-.32*fissure-.24*bevel
        height=.31*cloudy+.083*grit-.41*pits-.54*fissure-1.35*bevel
        if material=='Fossil':
            # A logarithmic ammonite with septa across the spiral.
            dx,dy=x-.49,y-.52
            radius=np.hypot(dx,dy)+.001
            angle=np.arctan2(dy,dx)
            spiral=np.log(radius/.26)*.82-angle/(2*np.pi)
            shell=ramp((.24+.036*angle-radius)*150)
            ribs=np.cos(29*angle+5*spiral+np.sin(angle*5))
            line=ramp((.063-abs((spiral+.5)%1-.5))*25)
            relief=shell*(.22*ribs-.75*line+.25*np.sin(spiral*2*np.pi))
            value+=.34*relief-.21*shell
            height+=relief-.65*shell
    elif family in ('Marrow','Ossuary','Relic'):
        # UVs wrap across the part in X and follow its length in Y.
        if material=='Sinew':
            strand=x+.012*noise(4,3)+.003*noise(16,6)
            fibre=.24*wave(26*strand)+.14*wave(71*strand)+.15*noise(100,5)
            value=.87+fibre+.2*cloudy
            height=fibre+.04*grit
        elif material=='Ivory':
            vein=abs(noise(7)+.09*noise(33)+.025*noise(129))
            crack=ramp(1-vein*33)*ramp(1.1*noise(4)+.25)
            pits=ramp(noise(92,43)+.4*grit-1.6)
            value=.96+.087*cloudy+.05*grit+.035*noise(96,6)-.42*crack-.25*pits
            height=.08*cloudy+.04*grit-.38*crack-.22*pits
        else:
            chips=noise(52)+.35*grit
            rust=.46*ramp(1.4*cloudy+.3*chips-.76)
            wear=.45*ramp(chips-1.62)
            value=.94+.2*cloudy+.09*grain+.07*grit
            height=.12*cloudy+.08*grit-.34*rust+.15*wear
    elif material=='Bone':
        # Transverse growth rings intersect long, irregular flutes.
        rings=wave(14*y+.24*noise(4)+.04*noise(28))
        grooves=noise(72,5)
        pits=ramp((-grooves-1.1)*2)
        value=.89+.09*rings+.11*grooves-.22*pits+.14*cloudy
        height=.39*rings+.24*grooves-.46*pits+.07*grit
    elif family=='Demon':
        # Staggered scales with rough seams.
        v=10*y+.23*noise(5)
        u=12*x+.5*np.floor(v)+.23*noise(6)
        dx=abs(u%1-.5)*2
        ridge=np.minimum(1-dx,1-abs(2*(v%1)-1))
        scale=ramp(ridge*5+grit*.08)
        value=1.13+.32*cloudy+.09*grit-.51*(1-scale)+.18*ridge
        height=1.18*scale+.74*ridge+.18*cloudy+.1*grit
        rust=ramp(-cloudy-.55)*.32
    else:
        value+=.07*grain
        height+=.075*grain
        chips=noise(45)+.42*grit
        rust=ramp(1.65*(cloudy+.27*chips-.77))*.39
        wear=ramp((chips-1.4)*1.5)*.24
        if plate:
            # Recessed octagonal plate, machined lip, fasteners and hazard paint.
            a,b=np.minimum(x,1-x),np.minimum(y,1-y)
            edge=np.minimum(np.minimum(a,b),(a+b-.105)*.707)
            lip=ramp((edge-.022)*140)-ramp((edge-.033)*140)
            seam=1-ramp((edge-.012)*110)
            channel=1-ramp((abs(edge-.059)-.002)*260)
            bolt=np.hypot(a-.068,b-.068)
            recess=1-ramp((bolt-.022)*200)
            cap=1-ramp((bolt-.014)*230)
            slot=cap*ramp((.0035-abs(a-b))*500)
            value*=1-.56*seam-.58*channel
            value+=.23*lip-.5*recess+.92*cap-.63*slot
            height+=-3*seam+1.6*lip-1.6*channel-2*recess+3*cap-slot
            wear+=ramp(lip*(.55+.45*chips))*.58
            if material=='Carbon':
                stripe=(b>.077)&(b<.105)&(a>.27)&((x*14+y*14)%1<.52)
                rust=np.where(stripe,ramp(.86+.24*chips),rust)
            else:
                vent=(a>.31)&(a<.45)&(b>.102)&(b<.172)&((x*32+y*6)%1<.49)
                height-=1.4*vent
                value-=.42*vent
        elif family=='Volt':
            rust*=.23
            if material=='Carbon':
                knurl=wave((x+y)*14)*wave((x-y)*14)
                value+=knurl*.31+.21
                height+=.53*knurl
            else:
                line=ramp((.055-abs((y*4)%1-.5))*32)
                height-=line*.86
                value-=.24*line
            wear+=.25*ramp(-grain-1.25)
        # Directional scoring in painted metal.
        scratches=ramp((noise(8,n)-1.5)*2)*ramp(cloudy+.65)
        height-=.45*scratches+.28*rust
        wear+=.27*scratches
    rgb=value[:,:,None]*base
    rgb+=rust[:,:,None]*(np.array([.78,.355,.11])-rgb)
    rgb+=wear[:,:,None]*(np.array([.81,.81,.82])-rgb)
    def grad(axis):
        return .5*(np.roll(height,1,axis)-np.roll(height,-1,axis))
    norm=np.stack([grad(1),grad(0),np.ones_like(x)],axis=-1)
    norm/=np.linalg.norm(norm,axis=-1,keepdims=True)
    return ramp(rgb),norm*.5+.5

def texture(source,color,family):
    key=family+'_'+source.name
    if key in cache:return cache[key]
    m=source.copy()
    m.name=key
    cache[key]=m
    nodes=m.node_tree.nodes
    link=m.node_tree.links.new
    shader=nodes.get('Principled BSDF')
    shader.location=(120,260)
    if family=='Demon':
        shader.inputs['Metallic'].default_value=.03
        shader.inputs['Roughness'].default_value=.69
    for role,field in zip(('Color','Normal'),fields(family,source.name,color)):
        name=key+'_'+role
        path=str(folder/(name+'.png'))
        n=field.shape[0]
        # Write the computed channel bytes unchanged, then assign the sampling color space.
        raw=bpy.data.images.new(name,width=n,height=n,alpha=False)
        raw.colorspace_settings.name='Non-Color'
        pixels=np.ones((n,n,4),dtype=np.float32)
        pixels[:,:,:3]=field
        raw.pixels.foreach_set(pixels.ravel())
        raw.filepath_raw=path
        raw.file_format='PNG'
        raw.save()
        bpy.data.images.remove(raw)
        node=nodes.new('ShaderNodeTexImage')
        node.image=bpy.data.images.load(path)
        node.location=(-680,340 if role=='Color' else -60)
        if role=='Color':
            node.image.colorspace_settings.name='sRGB'
            link(node.outputs['Color'],shader.inputs['Base Color'])
        else:
            node.image.colorspace_settings.name='Non-Color'
            convert=nodes.new('ShaderNodeNormalMap')
            convert.location=(-260,-60)
            link(node.outputs['Color'],convert.inputs['Color'])
            link(convert.outputs['Normal'],shader.inputs['Normal'])
    return m
