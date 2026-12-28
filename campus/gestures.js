// Two fingers zoom and translate the view. Once a second contact arrives,
// consume the whole sequence, so lifting either finger cannot place a camera.
export function twoFingers(element,accept,begin,transform){
  const touches=new Map()
  let multiple=false,last=null,pending=0
  function pair(){
    const [a,b]=touches.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.max(10,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  const point=e=>({x:e.clientX,y:e.clientY})
  function draw(){
    pending=0
    if(!last||touches.size<2||!element.isConnected)return
    const next=pair()
    const scale=next.dist/last.dist
    const dx=next.x-last.x,dy=next.y-last.y
    if(dx||dy||scale!==1)transform({scale,dx,dy,x:next.x,y:next.y})
    last=next
  }
  function consume(e){
    e.stopImmediatePropagation()
    if(e.cancelable)e.preventDefault()
  }
  element.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'||!accept(e))return
    touches.set(e.pointerId,point(e))
    if(touches.size<2&&!multiple)return
    if(!multiple)begin()
    multiple=true
    last=pair()
    if(element.hasPointerCapture&&element.isConnected)element.setPointerCapture(e.pointerId)
    consume(e)
  },true)
  element.addEventListener('pointermove',e=>{
    if(!touches.has(e.pointerId))return
    touches.set(e.pointerId,point(e))
    if(!multiple)return
    consume(e)
    if(touches.size>=2&&!pending)pending=requestAnimationFrame(draw)
  },true)
  function release(e){
    if(!touches.has(e.pointerId))return
    if(multiple){
      consume(e)
      if(pending){cancelAnimationFrame(pending);draw()}
    }
    touches.delete(e.pointerId)
    last=touches.size>=2?pair():null
    if(!touches.size)multiple=false
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(ev,release,true)
}

