import {StatefulGamepad,loadInputProfile} from '@iwsdk/xr-input'
let pad
export function readRight(source){
  if(source!==pad?.inputSource){
    try {pad=new StatefulGamepad(loadInputProfile(source))}
    catch {pad={inputSource:source}}
  }
  pad.update?.()
  const {axes,buttons}=source.gamepad
  const stick=pad.getAxesValues?.('xr-standard-thumbstick')
  return {
    x:stick?.x ?? axes.at(-2) ?? 0,
    y:stick?.y ?? axes.at(-1) ?? 0,
    grip:(pad.getButtonValue?.('xr-standard-squeeze') ?? buttons[1]?.value)>.45,
    jump:!!(pad.getButtonPressed?.('a-button') || buttons[4]?.pressed),
    fire:(pad.getButtonValue?.('xr-standard-trigger') ?? buttons[0]?.value)>.35
  }
}
function dead(v){return Math.sign(v)*Math.max(0,Math.abs(v)-.15)/.85}
export function motion({x,y,grip}){
  const strafe=grip?0:dead(x), forward=-dead(y)
  const scale=3.7/Math.max(1,Math.hypot(strafe,forward))
  return {side:strafe*scale,advance:forward*scale,turn:grip?-dead(x)*1.65:0}
}
