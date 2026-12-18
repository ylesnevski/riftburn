// Ordered starting lanes keep the first encounter ahead of the player.
const lanes=[[0,-9],[-4,-9],[4,-9],[-8,-7],[8,-7],[-9,0],[9,0],
  [-9,7],[9,7],[-4,9],[4,9],[0,9],[-9,-3],[9,-3],[-9,3],[9,3]]
export function spawnSites(head,wave){
  return lanes.filter(([x,z])=>Math.hypot(head.x-x,head.z-z)>=9).slice(0,2*wave+1)
}

export function collect(kit,head,hp){
  if(kit.used || hp>=100 || Math.hypot(head.x-kit.x,head.z-kit.z)>1.15)return hp
  kit.used=true
  return Math.min(100,hp+40)
}
