import {variant,nameOf,steps,weatherNames} from './scene.js'
import {roads,landmark,chainage,interval,clamp,routeSpan} from './network.js'
import {recognize,prepare} from './vision/index.js'

const makeSwitch=(value,title)=>'<button data-pair="'+value+'">'+title+'</button>'
const tests=[
 ['天气','固定机位，雨夜还看得清吗？','仅切换场景光照、湿路与镜头效果。'],
 ['机位','低位和高位俯拍，哪台先读对？','比较两套安装方案，方向和视场角随预设改变。'],
 ['高度','把镜头升高一米，会发生什么？','同一立杆，分别装在 2.4 m 和 3.4 m 高处，保持镜头方向和视场角相同。'],
 ['清晰度','画面尺寸减半，哪个字符先消失？','保持相同构图，分别以 1280 × 720 和 640 × 360 成像。'],
 ['沿路双机','两台相机前后布设，能接力看清这辆车吗？','沿同一车道前后布设。两边共用一辆车的位置和时间轴。'],
 ['模型','车牌被拍斜了，换个识别模型能补救吗？','两套模型逐帧读取同一张原图，共用蓝牌定位和透视校正。']
]
const weatherOptions=Object.entries(weatherNames).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')
const description={ok:'读对',miss:'读错',none:'未读出'}
const afterPaint=()=>new Promise(r=>requestAnimationFrame(r))

export function openCompare(sim,config,t,adopt,saved=[],savePair){
  const $=s=>document.querySelector(s)
  const dialog=$('#drawer')
  dialog.classList.add('split')
  $('#drawerTitle').textContent='同帧对照'
  const root=$('#drawerContent')
  const route=roads[config.road],distance=p=>chainage(route,p.at,p.rev)
  const here=route?distance(config):0
  const options=saved.filter(v=>route&&v.road===config.road&&v.rev===config.rev&&Math.abs(distance(v)-here)<=45&&Math.abs(distance(v)-here)>1.5)
  root.innerHTML='<div class="switches" id="pairOpts">'+tests.map(([name],i)=>i===4&&!route?'':makeSwitch(i,name)).join('')+'</div>'+
    '<h3 id="question"></h3><p id="constraints"></p><div id="offsets" hidden><label>第二机位<select id="poleB"><option value="-1">沿路平移同款相机</option>'+
    options.map((v,i)=>'<option value="'+i+'">我的机位 · '+distance(v).toFixed(1)+' m · '+nameOf(v)+'</option>').join('')+
    '</select></label><label id="adjustGap">移动距离<input type="range" id="gapMetres" min="-18" max="18" step="0.5" value="8"></label><output id="gapInfo"></output></div><div class="duo">'+[0,1].map(i=>'<section id="side'+i+'">'+
    '<div class="row"><b></b><select aria-label="选择'+(i?'右侧':'左侧')+'天气">'+weatherOptions+'</select></div>'+
    '<canvas aria-label="对照画面" width="1280" height="720"></canvas><div class="row"><strong>—</strong><span></span></div>'+
    '<div class="bar"></div><div class="row"><small></small><button class="subtle">带入实验室 ↗</button></div></section>').join('')+'</div>'+
    '<div class="row sync"><button class="square" id="duoPrev" aria-label="上一帧">‹</button><input type="range" id="tie" min="0" step="1" max="'+steps(config)+'" aria-label="共同的采样时刻"><button id="duoNext" class="square" aria-label="下一帧">›</button><output></output></div>'+
    '<div class="row sum"><div class="pairSave"><button class="gold" id="both">分析两组完整行程</button><button id="savePair" class="secondary" disabled>写入我的研究</button></div><div class="legend"><span>读对</span><span>读错</span><span>未读出</span></div></div><p id="pairedInfo" role="status"></p>'
  const cards=Array.from(root.querySelectorAll('section')).map(el=>({
    el,label:el.querySelector('b'),select:el.querySelector('select'),canvas:el.querySelector('canvas'),read:el.querySelector('strong'),
    result:el.querySelector('span'),bar:el.querySelector('.bar'),count:el.querySelector('small'),take:el.querySelector('button')
  }))
  const tie=$('#tie'), action=$('#both'), msg=$('#pairedInfo'), choices=Array.from(root.querySelectorAll('[data-pair]'))
  let max=steps(config),start=here,offset=0,displacement=''
  let mode=0,version=0,loop=false,settings,rows,recorded=false,extra=''
  cards[0].select.value=config.weather;cards[1].select.value=config.weather==='wet'?'day':'wet'
  tie.value=t
  const gap=$('#gapMetres'),pole=$('#poleB')
  const shared=document.createElement('canvas')
  if(route){
    const limits=interval(route,config.rev).map(v=>chainage(route,v,config.rev)).sort((a,b)=>a-b)
    gap.min=Math.max(-18,Math.ceil((limits[0]-here)*2)/2)
    gap.max=Math.min(18,Math.floor((limits[1]-here)*2)/2)
    gap.value=+gap.max>=8?8:-8
  }
  function pairAt(i){
    const patch=v=>({...config,...v})
    const recipes=v=>i===1?[0,2].map(j=>patch(variant(v,j))):[2.4,3.4].map(z=>patch({...variant(v,route?0:1),z}))
    if(!route)return recipes(config)
    const [lo,hi]=interval(route,config.rev)
    for(let u=0;u<=120;u++)for(const sign of [1,-1]){
      const at=config.at+.125*u*sign
      if(at<lo-.01||at>hi+.01)continue
      const pair=recipes({...config,at})
      if(pair.every(v=>!sim.clearance.reason(v))){
        if(u)displacement='为避开障碍，两个机位一起平移 '+(.125*u).toFixed(1)+' m。'
        return pair
      }
    }
    return null
  }
  const recipes=()=>{
    const patch=(values)=>({...config,...values})
    if(!mode)return cards.map(c=>patch({weather:c.select.value}))
    if(mode===1||mode===2)return pairAt(mode)
    if(mode===5)return ['campus','original'].map(model=>patch({model}))
    if(mode===4){
      const idx=+pole.value
      $('#adjustGap').hidden=idx>=0
      const at=chainage(route,here+(+gap.value),config.rev)
      const target=idx>=0?patch(options[idx]):patch({at:+at.toFixed(2)})
      const fitted=sim.clearance.fit(target)
      if(!fitted.config)return null
      const v=fitted.config
      const delta=distance(v)-here
      $('#gapInfo').textContent=(delta>0?'前方 ':delta<0?'后方 ':'重合 ')+Math.abs(delta).toFixed(1)+' m'+(fitted.obstacle?' · 已避开'+fitted.obstacle:'')
      start=Math.min(here,distance(v))
      max=Math.floor((routeSpan+Math.abs(delta))*18/config.speed+1e-6)
      offset=Math.round((here-start)*18/config.speed)
      return [config,v]
    }
    return [1280,640].map(width=>patch({width}))
  }
  function drawSummary(i){
    const card=cards[i],data=rows[i]
    card.bar.innerHTML=data.map(r=>'<i class="'+(r?.status||'empty')+'"></i>').join('')
    const total=data.filter(Boolean).length,ok=data.filter(r=>r?.status==='ok').length
    const first=data.findIndex(v=>v?.status==='ok')
    card.count.textContent='读对 '+ok+' / '+total+' 帧'+(first>=0&&total===max+1?' · 首次 '+(first/5).toFixed(1)+' s':'')
    card.take.disabled=loop
  }
  function status(){
    const time=+tie.value
    $('.sync output').textContent=(time/5).toFixed(1)+' s'
    $('#duoPrev').disabled=!time;$('#duoNext').disabled=time===max
    action.textContent=loop?'暂停分析':rows.every(a=>a.every(Boolean))?'重新分析两组':'分析两组完整行程'
    $('#savePair').disabled=loop||recorded||!rows.every(a=>a.every(Boolean))
    $('#savePair').textContent=recorded?'已写入我的研究':'写入我的研究'
    cards.forEach((card,i)=>drawSummary(i))
    const k=rows[0].findIndex((r,j)=>r&&rows[1][j]&&r.status!==rows[1][j].status)
    msg.textContent='';extra=''
    if(mode===4&&rows.every(a=>a.every(Boolean))){
      const both=rows[0].filter((r,i)=>r.status==='ok'&&rows[1][i].status==='ok').length
      const union=rows[0].filter((r,i)=>r.status==='ok'||rows[1][i].status==='ok').length
      const single=Math.max(...rows.map(a=>a.filter(r=>r.status==='ok').length))
      extra='合计有 '+union+' / '+(max+1)+' 帧至少一台读对，重叠 '+both+' 帧，比单台最佳多覆盖 '+(union-single)+' 帧。'
      msg.append(extra+' ')
    }
    if(k>=0){
      const jump=document.createElement('button')
      jump.className='subtle';jump.textContent='查看已分析帧中最早的差异 · '+(k/5).toFixed(1)+' s ↗'
      jump.onclick=()=>{tie.value=k;run(false)}
      msg.append(jump)
    }else if(!loop&&rows[0].every(Boolean)&&rows[1].every(Boolean)){
      msg.append('本次两组每帧的判定都相同。')
    }
  }
  async function sample(frame,id){
    await Promise.all([...new Set(settings.map(v=>v.model))].map(model=>prepare(model)))
    if(id!==version)return
    if(mode===5)sim.camera(config,frame,shared)
    for(const [i,card] of cards.entries()){
      const p=settings[i]
      const carAt=mode===4?chainage(route,start-24+frame*p.speed/18,p.rev):undefined
      if(mode===5){
        if(card.canvas.width!==shared.width){card.canvas.width=shared.width;card.canvas.height=shared.height}
        card.canvas.getContext('2d',{willReadFrequently:true}).drawImage(shared,0,0)
      }else sim.camera(p,frame,card.canvas,carAt)
      let r=rows[i][frame]
      if(!r){
        const x=await recognize(card.canvas,{model:p.model})
        if(id!==version)return
        r={box:x.box,text:x.text,status:!x.text?'none':x.text===p.plate?'ok':'miss'}
        rows[i][frame]=r
      }
      if(r.box){
        const c=card.canvas.getContext('2d'),[x,y,w,h]=r.box
        c.save();c.strokeStyle=r.status==='ok'?'#68e6b0':'#ffbc51';c.lineWidth=3
        c.strokeRect(x-5,y-5,w+10,h+10);c.restore()
      }
      card.read.textContent=r.text||'—'
      card.result.textContent=description[r.status]
      card.result.style.color=r.status==='ok'?'#68e6b0':'#ffbc51'
    }
    tie.value=frame; status()
  }
  async function run(full){
    const id=++version
    loop=full
    try{
      if(full){
        recorded=false
        rows=rows.map(a=>a.map(()=>null))
        status()
        for(let j=0;j<=max;j++){
          await afterPaint();if(id!==version)return
          await sample(j,id);if(id!==version)return
        }
        loop=false;status()
      }else await sample(+tie.value,id)
    }catch(e){if(id===version){loop=false;status();msg.textContent=e.message}}
  }
  function activate(i){
    const oldTime=+tie.value-offset
    version++;loop=false;recorded=false
    max=steps(config);start=here;offset=0;displacement=''
    mode=i;settings=recipes()
    $('#offsets').hidden=i!==4
    choices.forEach(b=>b.setAttribute('aria-pressed',i===+b.dataset.pair))
    for(const q of ['.duo','.sync','.sum'])$(q).hidden=!settings
    if(!settings){
      $('#question').textContent='这个位置没有足够的安装空间'
      $('#constraints').textContent='在地图中换一个位置，或选另外的对照条件。'
      msg.textContent='';return
    }
    tie.max=max;tie.value=clamp(oldTime+offset,0,max)
    rows=[0,1].map(()=>Array(max+1).fill(null))
    $('#question').textContent=i===0?'固定机位，从'+weatherNames[settings[0].weather]+'换到'+weatherNames[settings[1].weather]+'还能读对吗？':tests[i][1]
    $('#constraints').textContent=tests[i][2]+displacement+' '+landmark(config)+' · '+config.plate+' · '+config.speed+' km/h'+(i?' · '+weatherNames[config.weather]:'')+(i===5?'':' · '+(config.model==='campus'?'合成字符 MLP':'原站 OCR'))
    for(const [j,c] of cards.entries()){
      const v=settings[j]
      c.label.textContent=(i===4?(j?'B  ':'A  '):'')+nameOf(v)+(i?' · '+(i===2?v.z+' m':i===3?v.width+' px':i===4?distance(v).toFixed(1)+' m':weatherNames[v.weather]):'')
      if(i===5)c.label.textContent=j?'原站 OCR':'合成字符 MLP'
      c.select.hidden=mode!==0
      c.select.onchange=()=>activate(mode)
      c.take.onclick=()=>{
        const local=mode===4?+tie.value-(distance(v)-start)*18/config.speed:+tie.value
        dialog.close();adopt(v,clamp(Math.round(local),0,steps(v)))
      }
    }
    status();run(false)
  }
  gap.oninput=pole.onchange=()=>activate(4)
  for(const b of choices)b.onclick=()=>activate(+b.dataset.pair)
  tie.oninput=()=>run(false)
  $('#duoPrev').onclick=()=>{tie.stepDown();run(false)}
  $('#duoNext').onclick=()=>{tie.stepUp();run(false)}
  action.onclick=()=>run(!loop)
  $('#savePair').onclick=()=>{
    if(loop||!rows.every(a=>a.every(Boolean)))return
    const info={
      title:landmark(config)+' · '+tests[mode][0],description:$('#constraints').textContent,
      mode,reference:mode===4?start:null,extra,
      trials:settings.map((p,i)=>({p,label:cards[i].label.textContent,
        frames:rows[i].map((v,j)=>({t:j/5,status:v.status,text:v.text,box:v.box}))}))
    }
    recorded=savePair(info)
    if(recorded)status()
    else msg.textContent='存储空间不足，请先导出实验记录。'
  }
  dialog.addEventListener('close',()=>{version++;dialog.classList.remove('split')},{once:true})
  activate(0)
  dialog.showModal();dialog.scrollTop=0
}
