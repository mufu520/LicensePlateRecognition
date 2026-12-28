import {examples,engineVersion} from './samples.js'
import {countRun} from './policy.js'
import {outlines} from './projected.js'
const assets=new Map()
export const climate={day:'晴天',wet:'雨夜',fog:'大雾',dusk:'傍晚',rain:'雨天',night:'夜晚'}
export const stations={A:'入弯前',B:'转弯处',C:'出弯后',E:'场馆直道',F:'球场拐角',G:'转弯后'}
export const $=q=>document.querySelector(q)
export const shot=name=>{
  const asset=document.getElementById('asset:frames/'+name)
  if(!asset)return new URL('./frames/'+name,import.meta.url).href
  if(!assets.has(name)){
    const binary=Uint8Array.fromBase64?Uint8Array.fromBase64(asset.textContent):Uint8Array.from(atob(asset.textContent),c=>c.charCodeAt(0))
    const type=name.endsWith('mp4')?'video/mp4':name.endsWith('png')?'image/png':'image/webp'
    assets.set(name,URL.createObjectURL(new Blob([binary],{type})))
  }
  return assets.get(name)
}
export const plate=t=>t?(t.length===7?t.slice(0,2)+'·'+t.slice(2):t):'未读出'
export const marks=(run,field='m')=>run[field].map(t=>!t?'empty':t===run.p.plate?'good':'wrong')
export const tag=status=>({empty:'未读出',good:'读对',wrong:'读错'})[status]
export function strip(run,field='m',selected=-1,used=[]){
  const stat=countRun(run,field)
  return '<span class="jStrip" role="img" aria-label="共 '+stat.length+' 帧，读对 '+stat.hits+' 帧，读错 '+stat.misses+' 帧，未读出 '+stat.empty+' 帧">'+
    marks(run,field).map((s,i)=>'<i class="'+s+(i===selected?' active':'')+(used.includes(i)?' used':'')+'" title="第 '+(i+1)+' 帧 · '+(i/5).toFixed(1)+' s · '+tag(s)+(s==='empty'?'':' '+plate(run[field][i]))+'"></i>').join('')+'</span>'
}
export function legend(run,field='m'){
  const n=run?countRun(run,field):null
  return '<span class="jLegend"><span>读对'+(n?' '+n.hits:'')+'</span><span>读错'+(n?' '+n.misses:'')+'</span><span>未读出'+(n?' '+n.empty:'')+'</span></span>'
}
export const jump=(where,title,cls='jGold')=>'<a data-trip="'+where+'" class="'+cls+'" href="#'+where+'">'+title+' <span aria-hidden="true">→</span></a>'
export const rerun=(id,n,label='在三维里复现',view='feed')=>'<button class="jOutline" data-sample="'+id+'" data-frame="'+n+'" data-view="'+view+'">'+label+' <span aria-hidden="true">↗</span></button>'
export function download(name,payload){
  const a=document.createElement('a')
  a.download=name+'.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}))
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function publicData(){
  return {
    title:'下一辆，请进！ · 公开实验记录',
    scope:'苏州大学未来校区三维模拟，仅用于本次课程讨论。单次通行的帧之间相关，不能据此推算真实道路识别率。',
    recordedWith:'Microsoft Edge '+engineVersion+' · WebGL 2 · 桌面画幅 · 原始材质',
    method:'原始画面 1280 × 720，5 帧/秒。共用蓝牌定位器。模型不接收车牌真值。空字符串表示未读出，完整号码逐字相同才算读对。',
    fields:{p:'输入参数，at 为沿路里程（米），z 为高度（米），yaw、pitch、fov 单位为度，speed 为公里/小时，width 为像素，plate 为虚拟真值。',t:'到达参考线所需秒数',m:'逐帧 MLP 读数',o:'逐帧 OCR 读数',boxes:'部分样本附识别框 [左, 上, 宽, 高]，单位为原图像素，从零开始。',time:'数组下标从 0 开始，每帧时间为下标除以 5，单位为秒。'},
    locations:{top:'北岸弯道',gym:'体育馆外',other:'无 road 字段为东门',...stations},weather:climate,examples,
    projectionMethod:'北岸 B 机位六个俯角，每帧四个车牌角点的投影像素，可能超出视野。识别后独立计算，不作为输入。只按外接矩形比较是否入画、是否和候选框有正面积重叠，没有检验遮挡。索引与 examples 中的机位键及帧序一致。',
    projectedCornersPx:outlines
  }
}
export function saveNote(text){
  const key='suda.lane.journal.v1'
  try{
    const b=JSON.parse(localStorage.getItem(key))||{items:[],note:''}
    if(!Array.isArray(b.items)||typeof b.note!=='string')return '旧记录格式异常，请先导出备份。'
    const next=[b.note.trimEnd(),text].filter(Boolean).join('\n\n')
    if(next.length>20000)return '手记已接近字数上限，请先导出。'
    localStorage.setItem(key,JSON.stringify({...b,note:next}))
    return ''
  }catch{return '浏览器未能保存。请用下载按钮保留本次记录。'}
}
