import {weatherNames} from './scene.js'
import {chainage,roads,clamp} from './network.js'

// A portable observation sheet. The bars always use the saved readings.
// Illustrations are regenerated separately and never overwrite measured data.
const style='*{box-sizing:border-box}body{margin:0;font:15px/1.7 system-ui,"Microsoft YaHei",sans-serif;background:#edf2f3;color:#142932}main{max-width:1000px;margin:auto;padding:32px 22px}header{background:#10232d;color:white;padding:36px;border-radius:14px;border-top:5px solid #f5bf3e}header div{color:#ffcf55;font-weight:700;letter-spacing:2px}h1{font-size:clamp(23px,4vw,36px);line-height:1.28;margin:12px 0}h2{font-size:22px;margin:26px 0 10px}h3{margin:0;font-size:17px}p{margin:7px 0}small{color:#536771;font-size:13px}article,section{border-radius:12px;padding:20px;background:white;border:1px solid #dae3e7;margin:12px 0;break-inside:avoid;overflow-wrap:anywhere}.memo{white-space:pre-wrap;border-left:4px solid #e2aa1d;padding-left:13px}figure{margin:0;min-width:0}img{width:100%;display:block;aspect-ratio:16/9;border-radius:8px}figcaption{margin-top:7px;font-size:13px}.flex{display:flex;gap:18px;flex-wrap:wrap;justify-content:space-between}.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:12px}.bar{display:flex;height:13px;gap:1px;margin:8px 0}.bar i{flex:1;border-radius:2px;min-width:0}i.ok{background:#16956d}i.miss{background:#edaa22}i.none{background:#df6362}.legend i{display:inline-block;width:10px;height:10px;border-radius:100%;margin-right:4px}.legend{display:flex;gap:15px;font-size:13px;flex-wrap:wrap;margin:16px 0}.key{font-weight:700;color:#116b54}footer{font-size:13px;margin-top:24px;border-top:1px solid #bac7cc;padding:15px 0;color:#4c6068}table{width:100%;border-collapse:collapse;font-size:13px;margin:12px 0}td,th{border-bottom:1px solid #d5e1e5;padding:6px;text-align:left}thead{background:#eef3f4}tr:last-child td{border:0}@media(max-width:620px){main{padding:12px}article,header,section{padding:14px}.grid{grid-template-columns:1fr}table{font-size:12px}td,th{padding:4px}}@media print{body{background:white;font-size:11pt}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}main{padding:0}h2{break-after:avoid}header{padding:20px}article,section{padding:12px}img{max-height:46mm;width:auto;max-width:100%}}'
const delay=()=>new Promise(r=>requestAnimationFrame(r))
const hit=frames=>frames.filter(r=>r.status==='ok').length
const label={ok:'读对',miss:'读错',none:'未读出'}
export async function createReport(book,sim,esc,viewName,models,progress,active){
  const out=['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>未来校区 · 我的选址研究</title><style>'+style+'</style></head><body><main>']
  const items=book.items||[],studies=book.studies||[],pairs=book.pairs||[]
  const shots=items.length+pairs.length*2+studies.reduce((sum,s)=>sum+(s.trials||[]).filter(t=>t.review).length,0)
  let current=0
  const large=document.createElement('canvas'),thumb=document.createElement('canvas')
  thumb.width=640;thumb.height=360
  const context=thumb.getContext('2d')
  function picture(p,n,at,box){
    sim.camera(p,n,large,at)
    context.drawImage(large,0,0,640,360)
    if(box){
      const [x,y,w,h]=box,f=640/large.width
      context.strokeStyle='#65ffbe';context.lineWidth=2
      context.strokeRect((x-4)*f,(y-4)*f,(w+8)*f,(h+8)*f)
    }
    progress('正在按保存参数重绘画面 '+(++current)+' / '+shots)
    return '<img src="'+thumb.toDataURL('image/jpeg',.84)+'" alt="机位取景重绘">'
  }
  const location=p=>p.road?roads[p.road].name+' · '+(p.rev?'反向 ':'正向 ')+chainage(roads[p.road],p.at,p.rev).toFixed(1)+' m':'东门 · 红棚前'
  const caption=(frames,n)=>'<figcaption>第 '+(n+1)+' 帧 · '+(n/5).toFixed(1)+' s · '+esc(label[frames[n].status])+' '+esc(frames[n].text||'')+'</figcaption>'
  const band=frames=>'<div class="bar">'+frames.map((v,j)=>'<i class="'+(v.status==='ok'?'ok':v.status==='miss'?'miss':'none')+'" title="'+(j/5).toFixed(1)+' 秒 · '+esc(label[v.status])+' '+esc(v.text||'')+'"></i>').join('')+'</div>'
  out.push('<header><div>苏州大学未来校区　/　三维模拟</div><h1>一辆车穿过校园，哪里能看清车牌？</h1><p>选址对比 '+studies.length+' 组　·　同帧对照 '+pairs.length+' 组　·　单机行程 '+items.length+' 趟</p></header>')
  if(book.note?.trim())out.push('<h2>我的观察</h2><section class="memo">'+esc(book.note)+'</section>')
  if(studies.length)out.push('<h2>选址对比</h2>')
  for(const s of studies){
    out.push('<article><div class="flex"><h3>'+esc(s.title)+'</h3><small>'+esc(s.time)+'</small></div>')
    if(s.guess)out.push('<p>实验前的选择　<b>'+esc(s.guess)+'</b></p>')
    out.push('<p class="key">'+esc(s.result)+'</p>')
    if(s.observation?.trim())out.push('<p class="memo">'+esc(s.observation)+'</p>')
    out.push('<table><thead><tr><th>机位</th><th>位置与朝向</th><th>天气</th><th>读对帧数</th><th>连续读对后余时</th></tr></thead><tbody>')
    for(const t of s.trials||[])out.push('<tr><td>'+esc(t.camera)+'</td><td>'+esc(t.location)+'</td><td>'+esc(weatherNames[t.p.weather])+'</td><td>'+t.stats.hits+' / '+t.stats.count+'</td><td>'+esc(t.stats.lead)+'</td></tr>')
    out.push('</tbody></table>')
    const selected=(s.trials||[]).filter(t=>t.review)
    if(selected.length){
      const {p,review}=selected[0]
      out.push('<p><b>选取画面 · '+esc(weatherNames[p.weather])+' · 第 '+(review.n+1)+' 帧（'+(review.n/5).toFixed(1)+' 秒）</b></p><small>按保存参数重绘。绿框是当时定位器选中的区域，可能选中背景。</small><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr))">')
      for(const t of selected){
        if(!active())return
        const v=t.review
        out.push('<figure>'+picture(t.p,v.n,undefined,v.box)+'<figcaption><b>'+esc(t.camera)+'</b> · '+esc(label[v.status])+' '+esc(v.text||'')+'</figcaption></figure>')
        await delay()
      }
      out.push('</div>')
    }
    out.push('</article>')
  }
  if(shots)out.push('<div class="legend"><span><i class="ok"></i>读对</span><span><i class="miss"></i>读错</span><span><i class="none"></i>未读出</span><span>色带从左到右，每格 0.2 秒。图片按保存的参数重绘。</span></div>')
  if(pairs.length)out.push('<h2>同帧对照</h2>')
  for(const s of pairs){
    if(!active())return
    const a=s.trials[0],b=s.trials[1]
    const typical=clamp(Math.round((a.p.road?12.5:7.67)*18/a.p.speed),0,a.frames.length-1)
    const k=a.frames.map((v,i)=>i).filter(i=>a.frames[i].status!==b.frames[i].status).sort((x,y)=>Math.abs(x-typical)-Math.abs(y-typical))[0]??typical
    out.push('<article><div class="flex"><h3>'+esc(s.title)+'</h3><small>'+esc(s.time)+'</small></div><p>'+esc(s.description)+'</p><div class="grid">')
    for(const {p,label,frames} of s.trials){
      const at=s.mode===4?chainage(roads[p.road],s.reference-24+k*p.speed/18,p.rev):undefined
      out.push('<figure><b>'+esc(label)+' · '+esc(weatherNames[p.weather])+'</b><p>读对 '+hit(frames)+' / '+frames.length+' 帧</p>'+picture(p,k,at)+caption(frames,k)+band(frames)+'</figure>')
    }
    out.push('</div><p class="key">'+esc(s.extra||'')+'</p></article>')
    await delay()
  }
  if(items.length)out.push('<h2>单机行程</h2>')
  for(const {p,frames,stats,time} of items){
    if(!active())return
    const n=clamp(Math.round((p.road?12.5:7.67)*18/p.speed),0,frames.length-1)
    const miss=frames.filter(v=>v.status==='miss').length
    out.push('<article><div class="flex"><h3>'+esc(viewName(p))+' · '+esc(weatherNames[p.weather])+'</h3><small>'+esc(time)+'</small></div><div class="grid"><figure>'+picture(p,n)+caption(frames,n)+'</figure><div><b>'+esc(location(p))+'</b><p>'+esc([p.plate,models[p.model],p.speed+' km/h',p.width+' px'].join(' · '))+'</p><small>'+esc(['高度 '+p.z+' m','俯角 '+p.pitch+'°','偏角 '+p.yaw+'°','视场 '+p.fov+'°'].join(' · '))+'</small>'+band(frames)+'<p class="key">读对 '+stats.hits+' / '+frames.length+' 帧</p><p>读错 '+miss+' 帧 · 未读出 '+(frames.length-stats.hits-miss)+' 帧</p><p>首次连续读对 3 帧后余时　'+esc(stats.lead)+'</p></div></div></article>')
    await delay()
  }
  out.push('<footer>本页采用校园三维模型和虚拟车牌，每秒取样 5 帧。校内单机行程沿车道由机位前 24 米至前 2 米，东门入校实验段长 13.25 米。沿路双机用两台相机共同观察一段加长的连续车程。首次连续三帧整牌正确后，余时从第三帧计至参考线。帧之间有关联，单车读对帧数不能代表实际道路识别率。二期为建模示意。</footer></main></body></html>')
  return active()?new Blob(out,{type:'text/html;charset=utf-8'}):null
}
