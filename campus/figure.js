// A printable, same-instant comparison assembled locally from the recorded evidence.
import {examples,pitches} from './samples.js'
import {plate,marks,shot} from './evidence.js'
import {countRun} from './policy.js'
import {inspectRun} from './projection.js'

const W=1920,H=1080
const colours={good:'#70e2b5',wrong:'#ff9986',empty:'#526875'}
const ink='#f5f9fc',muted='#b5c9d7',gold='#ffd25d',cyan='#70eeff'
const image=async name=>{
  const img=new Image()
  img.src=shot(name)
  await img.decode()
  return img
}
function still(key,n){
  if(n===19)return image(key+'.webp')
  return new Promise((resolve,reject)=>{
    const video=document.createElement('video')
    video.muted=true;video.playsInline=true
    const timeout=setTimeout(()=>finish(false),15000)
    function finish(ok){
      clearTimeout(timeout)
      video.onloadedmetadata=video.onseeked=video.onerror=null
      if(ok)resolve(video)
      else{video.removeAttribute('src');video.load();reject(Error('无法调取这帧画面'))}
    }
    video.onloadedmetadata=()=>{video.currentTime=n/5+.055}
    video.onseeked=()=>finish(video.readyState>=2&&Math.abs(video.currentTime-n/5-.055)<.05)
    video.onerror=()=>finish(false)
    video.preload='auto';video.src=shot(key+'.mp4')
    video.load()
  })
}
async function capture(key,n){
  const run=examples[key]
  const [wide,crop]=await Promise.all([still(key,n),run.boxes[n]?image(key+(n===19?'-crop.png':'-inputs.webp')):null])
  return {run,wide,crop,frame:inspectRun(key,run).sequence[n]}
}
export const otherAngle=tilt=>tilt===1?3:tilt
export const angles=tilt=>[examples.Bwet.p.pitch,examples[pitches[otherAngle(tilt)]].p.pitch]
export async function drawComparison(tilt,n,note){
  const keys=['Bwet',pitches[otherAngle(tilt)]]
  const parts=await Promise.all(keys.map(key=>capture(key,n)))
  const page=document.createElement('canvas')
  page.width=W;page.height=H
  const c=page.getContext('2d',{alpha:false})
  const font=(size,bold)=> (bold?'650 ':'400 ')+size+'px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",Arial,sans-serif'
  function label(t,x,y,size,color=ink,weight=false,align='left',limit=Infinity){
    c.fillStyle=color;c.font=font(size,weight);c.textAlign=align;c.textBaseline='middle'
    if(isFinite(limit))c.fillText(t,x,y,limit)
    else c.fillText(t,x,y)
  }
  function block(x,y,w,h,colour,r=0){
    c.fillStyle=colour
    if(!r){c.fillRect(x,y,w,h);return}
    c.beginPath()
    if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h)
    c.fill()
  }
  function outline(x,y,w,h,color){
    c.lineWidth=4;c.strokeStyle=color;c.strokeRect(x,y,w,h)
  }
  const head=parts[0].run.p
  block(0,0,W,H,'#0c1820')
  block(72,47,41,5,gold,2)
  label('下一辆，请进！    /    苏州大学未来校区    /    北岸弯道 B',132,50,24,muted,true)
  label('模拟记录      第 '+(n+1)+' 帧  ·  '+(n/5).toFixed(1)+' s',1848,50,25,gold,true,'right')
  label('同一时刻，改变镜头俯角',72,111,48,ink,true)
  label('雨夜   /   '+head.speed+' km/h   /   虚拟车牌 '+plate(head.plate),1848,115,29,ink,true,'right')
  for(const [i,{run,wide,crop,frame}] of parts.entries()){
    const x=72+i*912,top=224,w=864,h=486
    const results=marks(run),r=countRun(run)
    const paint=status=>status==='empty'?muted:colours[status]
    const value=field=>paint(marks(run,field)[n])
    block(x,164,w,755,'#192b36',20)
    label((i?'调整后':'原机位')+'    '+run.p.pitch+'°',x+24,195,29,i?gold:ink,true)
    label('整段读对 '+r.hits+' / '+r.length+' 帧',x+w-24,195,24,ink,true,'right')
    c.drawImage(wide,x,top,w,h)
    if(wide.tagName==='VIDEO'){wide.removeAttribute('src');wide.load()}
    c.save()
    c.beginPath();c.rect(x,top,w,h);c.clip()
    c.shadowColor='#05121e';c.shadowBlur=4
    const box=run.boxes[n],scale=w/1280
    if(box)outline(x+box[0]*scale,top+box[1]*scale,box[2]*scale,box[3]*scale,paint(results[n]))
    if(!frame.outside){
      c.strokeStyle=cyan;c.lineWidth=3;c.setLineDash([7,4]);c.beginPath()
      frame.corners.forEach(([a,b],k)=>k?c.lineTo(x+a*scale,top+b*scale):c.moveTo(x+a*scale,top+b*scale))
      c.closePath();c.stroke()
    }
    c.restore()
    label('定位器裁剪',x+24,740,20,muted)
    if(crop){
      const col=n===19?0:n%5,row=n===19?0:Math.floor(n/5)
      c.drawImage(crop,col*220,row*70,220,70,x+24,756,165,52.5)
    }else label('无候选区域',x+24,785,24,muted)
    for(const [field,title,dx] of [['m','合成字符 MLP',245],['o','原站 OCR',554]]){
      label(title,x+dx,740,20,muted)
      label(plate(run[field][n]),x+dx,786,33,value(field),true,'left',272)
    }
    results.forEach((status,j)=>{
      const xx=x+24+j*20.5
      block(xx,833,16.5,24,colours[status],3)
      if(j===n)outline(xx-2,828,20,34,ink)
    })
    label('MLP 读对 '+r.hits,x+24,888,21,colours.good,true)
    label('读错 '+r.misses,x+195,888,21,colours.wrong,true)
    label('未读出 '+r.empty,x+325,888,21,muted,true)
    const status=frame.outside?'车牌投影在画外':!box?'无定位框':frame.overlap?'定位框与投影重叠':'定位框与投影错开'
    label(status,x+w-24,888,21,cyan,false,'right')
  }
  if(note.trim()){
    label('我的观察',72,966,26,gold,true)
    label(note.trim(),216,966,27,ink,false,'left',1620)
  }else{
    label('同一机位与车速，只改俯角。两种识别方法使用相同的候选区域，逐帧统计以整牌完全正确为准。',72,966,26,ink)
  }
  block(72,1003,1776,1,'#38505e')
  label('实线为定位框，青色虚线为识别后标出的车牌投影。投影未检查遮挡。',72,1037,21,muted)
  label('1280 × 720 原始取景   /   5 帧每秒   /   三维模拟，非现场实测',1848,1037,21,muted,false,'right')
  return await new Promise((resolve,reject)=>page.toBlob(blob=>blob?resolve(blob):reject(Error('图片未生成')),'image/png'))
}

