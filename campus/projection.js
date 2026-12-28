// Evaluate saved predictions separately from recognition. A visible projection
// may still be occluded. We test axis-aligned bounding rectangles, not legibility.
import {outlines} from './projected.js'
export const categories=[
  ['out','车牌在画外仍报号'],
  ['apart','投影入画，框却错开'],
  ['overlap','两框重叠仍读错'],
  ['good','整牌读对'],
  ['empty','没有读数']
]
export function inspectRun(key,run){
  const sequence=outlines[key].map((corners,i)=>{
    const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1])
    const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys)
    const width=run.p.width,height=width*9/16
    const outside=right<=0||left>=width||bottom<=0||top>=height
    const clipped=!outside&&(left<0||top<0||right>width||bottom>height)
    const [x,y,w,h]=run.boxes[i]||[0,0,0,0]
    const overlap=!!run.boxes[i]&&Math.max(left,x)<Math.min(right,x+w)&&Math.max(top,y)<Math.min(bottom,y+h)
    const group=!run.m[i]?'empty':run.m[i]===run.p.plate?'good':outside?'out':overlap?'overlap':'apart'
    return {corners,outside,clipped,overlap,group}
  })
  const groups=Object.fromEntries(categories.map(([key])=>[key,[]]))
  sequence.forEach(({group},i)=>groups[group].push(i))
  return {sequence,groups}
}
export function frameDescription(frame,detected,shared){
  if(!detected)return frame.outside?'车牌投影在画外，未找到候选框':'没有找到候选框'
  if(frame.outside)return '车牌投影在画外，仍有候选框'
  if(!frame.overlap)return frame.clipped?'车牌部分入画，框偏离车牌':'定位框偏离了车牌'
  return shared?'两框重叠，两种读数不同':'定位框与车牌投影重叠'
}

