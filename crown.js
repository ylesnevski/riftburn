import { chambers, magazineSize, starCharge } from './marrow.js'

// Living Crown. One logical coordinate system for the desktop and XR texture.
// The fixed frame is painted once. The live layer updates only on change.
export const healthGreen = '#24ff66'

export function createCrown(canvas) {
  canvas.width = 1800
  canvas.height = 306
  const frame = document.createElement('canvas')
  frame.width = canvas.width
  frame.height = canvas.height
  let c = frame.getContext('2d')
  c.scale(1.5, 1.5)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const tau = Math.PI * 2
  const clamp = (x) => Math.min(1, Math.max(0, x))

  function gradient(y, end, colors) {
    const g = c.createLinearGradient(0, y, 0, end)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  function path(d, fill, stroke, width = 1) {
    const p = new Path2D(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke(p)
    }
  }
  function circle(x, y, r, color, width = 1) {
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  function glow(x, y, radius, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.fillRect(x-radius, y-radius, radius*2, radius*2)
  }
  function text(value, x, y, size, max, color = '#fff2d6', font = 'Anton') {
    c.font = (font === 'Anton' ? '400 ' : '600 ') + size + 'px "' + font + '", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(value, x, y, max)
  }
  const gold = gradient(82, 185, ['#ab6938','#ffebac','#9d5626','#ffdb84','#855025'])
  const bone = gradient(65, 186, ['#fff0ce','#a66c4e','#ffedc8','#a97451','#ffebc1'])
  const oxblood = gradient(78,180,['#5a221b','#220e10','#11090c','#3e1618'])
  const outline = 'M64 133 L103 89 H540 L600 65 660 89 H1097 L1136 133 1090 173 H660 L600 194 540 173 H110 Z'
  path(outline, oxblood, '#150707', 10)
  path(outline, null, bone, 5)
  path('M105 95H1095M110 167H1090', null, '#b67744', 1.6)
  const tendon = 'M62 128 C82 229 206 155 350 181 Q465 196 572 168'
  for (const flip of [false,true]) {
    c.save()
    if (flip) {
      c.translate(1200,0)
      c.scale(-1,1)
    }
    path(tendon,null,'#17080b',15)
    path(tendon,null,gradient(140,193,['#c35336','#471015','#922e27','#31070a']),10)
    path('M59 128 Q90 202 205 179 T384 184',null,'#e1744f',1.8)
    path('M12 146 Q37 92 125 64 Q76 99 93 131 Q108 159 210 184 Q99 183 64 148 Q45 132 12 146Z',bone,'#371815',4)
    path('M14 144 Q44 97 120 67 L66 119 48 124Z','#ffebc9')
    path('M17 143 L50 122 67 118 91 134 63 130Z','#8c513a')
    path('M65 120 Q106 164 203 183 Q88 172 65 120','#fff2ce')
    path('M55 131L68 105 85 120 72 146Z','#582818',gold,2)
    path('M58 129L69 113 76 126 71 137Z','#f3c58e')
    path('M96 167 Q117 202 174 182 M111 171 Q117 196 160 185 M217 179 Q346 172 443 188',null,'#9b3930',3)
    path('M89 131 Q108 159 210 184 L179 172 181 177 Q110 151 89 131',bone,'#431b10',1)
    c.restore()
  }

  c = canvas.getContext('2d')
  c.scale(1.5,1.5)
  const ink = '#100a0d'
  function gem(x,y,w,h,charge,cyan) {
    c.save()
    c.translate(x,y)
    c.scale(w,h)
    const shape = 'M0 -1 L1 0 0 1 -1 0Z'
    path(shape, '#192127', cyan ? '#4d8793' : '#f5bc70', .09)
    if (charge > 0) {
      c.save()
      c.beginPath()
      c.rect(-1,1-2*charge,2,2*charge)
      c.clip()
      path(shape, cyan ? '#08b7d4' : '#f67b0a')
      path('M0 -1L0 0 -1 0Z',cyan ? '#aefbff' : '#fff3a0')
      path('M1 0L0 1 0 0Z',cyan ? '#086995' : '#af2906')
      path('M0 -.84 L.4 0 0 .84 -.38 0Z',cyan ? '#66fcff' : '#ffdd40')
      path('M0 -.84 L.15 0 0 .4 -.18 0Z','#fff8dc')
      c.restore()
    }
    c.restore()
  }
  function eclipse(t, wave, win, loss, motion) {
    c.save()
    c.translate(600,131)
    const flare = wave ? .5+.5*Math.cos(t*6*motion) : 0
    glow(0,0,65+flare*10,win?'#fff192':'#ff6600')
    circle(0,0,46,gold,2)
    circle(0,0,40,'#ffb254',1)
    c.save()
    c.rotate(motion*t*.09)
    for (let i=0;i<36;i++) {
      c.rotate(tau/36)
      path('M0 -47V'+(i%3 ? '-50' : '-55'),null,'#fbd08f',i%3?1:2)
    }
    c.restore()
    if (win) {
      const bloom = motion ? clamp(t * 1.5) : 1
      glow(0,0,55 + 40*bloom,'#ffb000')
      c.scale(.55+.45*bloom,.55+.45*bloom)
      for(let i=0;i<18;i++) {
        c.rotate(tau/18)
        path('M-3 -29L0 -61 3 -29Z','#ffd15d')
      }
      circle(0,0,16,'#fff6bb',32)
    } else if (loss) {
      const breakApart = clamp(t*1.6)*motion
      c.globalAlpha = 1-.64*breakApart
      for (const s of [-1,1]) {
        c.save()
        c.scale(s,1)
        c.translate(10*breakApart,7*breakApart)
        c.rotate(.28*breakApart)
        path('M0 -47L24 0 0 46 7 11 0 -4 5 -19Z','#b33422','#ff995c',2)
        c.restore()
      }
    } else {
      gem(0,0,24,55,1,false)
      if (wave) {
        glow(0,0,50+flare*15,'#ff9900')
        text(wave,0,2,35,28,ink)
      }
    }
    c.restore()
  }

  let previous, changedAt = 0, previousMode, lastPaint = -Infinity
  document.fonts.load('400 40px Anton').then(() => { previous = null })
  return function paint({message, mode, hp, wave, kills, mounted, ammo, capacity = magazineSize, reload, heal, damage, countdown, vr}) {
    const now = performance.now() / 1000
    if (mode !== previousMode) {
      changedAt = now
      previousMode = mode
    }
    const age = now-changedAt
    const end = mode === 'win' || mode === 'loss'
    const motion = reduced.matches ? 0 : vr ? .45 : 1
    const key = [message,mode,wave,kills,mounted,ammo,hp,!!reload,!!heal,!!damage,vr].join('|')
    const animated = end ? motion && age < 1.6 :
      mode === 'playing' && (reload || heal || damage || (motion && (hp <= 25 || countdown)))
    if (key === previous && (!animated || now-lastPaint < 1/(vr?20:36))) return false
    previous = key
    lastPaint = now
    c.clearRect(0,0,1200,204)
    c.drawImage(frame,0,0,1200,204)
    if (mode === 'info') {
      text(message,600,131,40,982,'#ffe7c0','Barlow Condensed')
      return true
    }
    eclipse(end ? age : now, countdown && !end ? wave : 0,mode==='win',mode==='loss',motion)
    if (end) {
      const [title,score,retry] = message.split('  /  ')
      text(title,329,131,42,390,mode==='win'?'#ffde87':'#ff9078')
      text(score,867,131,40,340)
      path('M389 34L412 9H788L811 34 788 58H412Z',ink,gold,2)
      text(retry,600,34,32,356,'#ffe7c0','Barlow Condensed')
      return true
    }
    const hint = message.split('\n')[1]
    for (const x of [338,862]) {
      path('M'+x+' 103v55',null,gold,2)
      path('M'+x+' 122l6 9 -6 9 -6 -9Z','#d58e43')
    }
    const notice = countdown ? 'WAVE '+wave+' STARTS IN '+countdown+'s' :
      heal ? message.match(/HEALTH \+\d+/)?.[0] : ''
    const banner = [notice,hint].filter(Boolean).join('   ·   ')
    if (banner) {
      const w = Math.min(550, Math.max(170,banner.length*8.6+46))
      path('M'+(600-w)+' 33l22 -24h'+(2*w-44)+'l22 24 -22 24h-'+(2*w-44)+'Z',ink,'#cf985b',2)
      text(banner,600,34,32,2*w-46,heal?'#88ffb6':'#ffda8b','Barlow Condensed')
    }
    if (damage) {
      const travel = 1-clamp(damage/.85)
      c.save()
      c.globalAlpha = clamp(damage*1.8)
      for (const flip of [false,true]) {
        c.save()
        if (flip) { c.translate(1200,0); c.scale(-1,1) }
        const x = motion ? 560-510*travel : 300
        const surge = c.createLinearGradient(x-200,0,x+200,0)
        surge.addColorStop(0,'transparent')
        surge.addColorStop(.5,'#ff4433')
        surge.addColorStop(1,'transparent')
        path(tendon,null,surge,10)
        c.restore()
      }
      c.restore()
    }
    const low = hp<=25
    const pulse = motion*Math.pow(Math.max(0,Math.sin(now*7)),4)
    const health = healthGreen
    c.save()
    c.translate(169,124)
    if (low) c.scale(1+.18*pulse,1+.18*pulse)
    glow(0,0,low?38+22*pulse:34,'#168547')
    path('M-7 -18H7V-7H18V7H7V18H-7V7H-18V-7H-7Z',health)
    c.restore()
    text(hp,257,124,44,92,health)
    c.fillStyle='#16362b'
    c.fillRect(143,151,154,9)
    const length = 154*clamp(hp/100)
    c.fillStyle = gradient(150,161,[health,'#018956'])
    c.fillRect(143,151,length,9)
    if (heal) {
      const x = 143+length*(1-clamp(heal/1.2))
      glow(x,155,47,'#42ffac')
      c.fillStyle='#bfffd9'
      c.fillRect(x,148,3,14)
    }
    text('WAVE '+wave+'/3',448,131,36,173)
    text('KILLS '+kills,751,131,36,178)
    if (mounted) {
      text('CORONA  ∞',995,131,34,205,'#6dfbff')
      return true
    }
    for(let i=0;i<chambers;i++) {
      const charge = starCharge(ammo, reload, i, capacity)
      const x = 895+i*24
      if (charge) glow(x,131,21,'#00cbdb77')
      gem(x,131,9,21,charge,true)
    }
    text(ammo+'/'+capacity,1062,131,34,84,ammo?'#fff2dc':'#ff8555')
    return true
  }
}
