import {weatherNames,nameOf,steps,frameT} from './scene.js'
import {kit,chainage,roads,university,landmark,setup,aim,clamp,pathPoint} from './network.js'
import {recognize,prepare} from './vision/index.js'
import {remaining} from './policy.js'
const $=s=>document.querySelector(s)
const env=Object.entries(weatherNames).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r))
const names=['A','B','C']
const presets=[
  ['北岸弯道','车拐过来之前，摄像头放在哪儿更合适？','top',[[40,'入弯前'],[63,'转弯处'],[90,'出弯后']]],
  ['体育馆外','晴天读得最清楚的位置，雨夜也占优吗？','gym',[[87,'场馆直道'],[114,'球场拐角'],[136,'转弯后']]],
  ['林荫路','连续两个转角，中间的短直路看得更久吗？','grove',[[39,'第一个弯'],[58,'中间直道'],[81,'第二个弯']]],
  ['自己选点','如果只能保留一台，你会选哪个机位？']
]
function summary(p,rows){
  const count=rows.filter(Boolean).length,hits=rows.filter(v=>v?.status==='ok').length
  const k=rows.findIndex((v,i)=>i>=2&&[v,rows[i-1],rows[i-2]].every(r=>r?.status==='ok'))
  const lead=k<0?'尚未达成':remaining(frameT(p),k)+' 秒'
  return {count,hits,k,lead}
}
const mark=p=>(p.rev?'反向 ':'正向 ')+chainage(roads[p.road],p.at,p.rev).toFixed(1)+' m'
const label=p=>landmark(p)+' · '+mark(p)+' · '+nameOf(p)
const statusName={ok:'读对',miss:'读错',none:'未读出'}
function routeDiagram(items){
  const canvas=$('#caseMap')
  canvas.hidden=!items.every(t=>t.p.road===items[0].p.road&&t.p.rev===items[0].p.rev)
  if(canvas.hidden)return
  const {road,rev}=items[0].p,r=roads[road]
  const pos=items.map(t=>chainage(r,t.p.at,rev))
  const start=Math.max(0,Math.min(...pos)-15),end=Math.min(r.length,Math.max(...pos)+14)
  const at=s=>pathPoint(r,chainage(r,s,rev))
  const a=at(start),b=at(end),rot=-Math.atan2(b[1]-a[1],b[0]-a[0])
  function flat(s){
    const [x,y]=at(s)
    return [x*Math.cos(rot)-y*Math.sin(rot),-x*Math.sin(rot)-y*Math.cos(rot)]
  }
  const samples=Array.from({length:75},(_,i)=>start+i*(end-start)/74)
  const pts=samples.map(flat),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
  const mid=v=>(Math.max(...v)+Math.min(...v))/2
  const scale=Math.min(405/Math.max(1,Math.max(...xs)-Math.min(...xs)),84/Math.max(1,Math.max(...ys)-Math.min(...ys)))
  const project=s=>{
    const [x,y]=flat(s)
    return [234+(x-mid(xs))*scale,69+(y-mid(ys))*scale]
  }
  const ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,468,138)
  ctx.beginPath()
  samples.forEach((s,i)=>ctx[i?'lineTo':'moveTo'](...project(s)))
  ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=21;ctx.strokeStyle='#435763';ctx.stroke()
  ctx.lineWidth=2;ctx.strokeStyle='#b9cecf';ctx.setLineDash([7,8]);ctx.stroke();ctx.setLineDash([])
  ctx.font='bold 22px Arial';ctx.textBaseline='middle';ctx.textAlign='center'
  const coords=pos.map(project)
  coords.forEach(([x,y],i)=>{
    const overlap=coords.some(([u,v],k)=>k!==i&&Math.hypot(x-u,y-v)<40)
    const cy=overlap?24+i*45:y
    ctx.beginPath();ctx.arc(x,cy,18,0,2*Math.PI)
    ctx.fillStyle='#ffcf55';ctx.fill();ctx.strokeStyle='#102330';ctx.lineWidth=3;ctx.stroke()
    ctx.fillStyle='#102330';ctx.fillText(names[i],x,cy+1)
  })
  const [x,y]=project(start),[u,v]=project(start+1)
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(v-y,u-x))
  ctx.fillStyle='#8ff1d1';ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-11,12);ctx.lineTo(-8,0);ctx.lineTo(-11,-12);ctx.fill();ctx.restore()
}
export function makeStudy({sim,book,adopt,save,modelName,follow,inspectFrame,showNotes}){
  // Measurements belong to the renderer and the browser that made them.
  // Changing a single physical or imaging parameter invalidates its cache entry.
  const cache=new Map(),drafts=new Map()
  let lastPreset=0,climates=['day','wet'],lastCustom=null
  return function study(config,resetCase=false){
    if(resetCase){lastPreset=0;climates=['day','wet']}
    const root=$('#research')
    $('#pageBody').innerHTML='<div class="row studySetup"><div id="studies" class="switches">'+presets.map(([name],i)=>'<button data-case="'+i+'">'+name+'</button>').join('')+
      '</div><div class="studyActions"><button class="subtle" id="tourStudy">跟车看这三处 →</button><button class="gold" id="runStudy"></button></div></div>'+
      '<div class="caseTop"><div><h3 id="theme"></h3><p id="basis"></p></div><canvas width="468" height="138" id="caseMap" aria-label="三处机位相对位置，绿箭头表示来车方向"></canvas></div><div id="sites"></div>'+
      '<progress id="stages" value="0" max="1" aria-label="六组联测进度"></progress>'+
      '<div class="row runStrip"><p id="studyMessage" role="status"></p><div class="legend"><span>读对</span><span>读错</span><span>未读出</span><span>未分析</span></div></div>'+
      '<div id="reflection" hidden><label>补充观察（选填）<textarea maxlength="2200" placeholder="当时我看好这个位置，因为……翻到第几帧时，我发现……"></textarea></label>'+
      '<label class="keepFrame"><input type="checkbox" id="keepFrame"><span></span></label></div>'+
      '<button class="secondary" id="saveStudy" hidden>写入我的研究</button>'+
      '<details id="studyMethod"><summary>怎么比较这三处？</summary><p>每台相机分别观察同一辆虚拟车沿车道从机位前 24 米行驶到前 2 米的片段。以每秒 5 帧采样，逐帧从画面定位车牌并识别。相邻帧有相关性，这些数字仅描述本次模拟。</p>'+
      '<p>三个预设场景都用 2.1 米高的近侧相机，垂直视场角 20°，分别瞄准上游约 11.5 米的车道。自选机位保留各自的安装参数。若要看同一时刻的同一辆车，进入部署实验室，打开「同帧对照」的「沿路双机」。</p>'+
      '<p>稳健性在这里按两种天气中较低的整牌读对帧数比较。该指标只衡量这段路上可用的画面数量。实际选址还需要核实现场障碍、安装条件和拍摄必要性。</p></details>'
    $('#pageTools').innerHTML='<div class="climates"><select id="wxA" aria-label="第一种天气">'+env+'</select><span>对比</span><select id="wxB" aria-label="第二种天气">'+env+'</select></div>'
    const cards=$('#sites'),field=$('#reflection textarea'),msg=$('#studyMessage'),run=$('#runStudy'),saveBtn=$('#saveStudy')
    const weather=[$('#wxA'),$('#wxB')]
    const keep=$('#keepFrame')
    const conditions={speed:config.speed,width:config.width,model:config.model,plate:config.plate}
    const manual=[]
    function add(p,title){
      if(!p?.road)return
      const clean=kit(p),id=JSON.stringify(clean)
      if(!manual.some(item=>item.id===id))manual.push({p:clean,title:(title?title+' · ':'')+label(clean),id})
    }
    function sample(key,at){
      const seed=setup(key,at)
      const fit=sim.clearance.fit(seed)
      return fit.config?{...fit.config,...aim(fit.config)}:null
    }
    add(config,'当前')
    for(const p of book.list())add(p,'已存')
    for(const u of university)if(u.road)add(sample(u.road,u.at))
    for(const r of Object.values(roads))add(sample(r.key,r.anchor))
    let custom=[0,1,2].map((i)=>{
      const pos=manual.findIndex(v=>v.id===lastCustom?.[i])
      return pos>=0?pos:i
    })
    const optionText=manual.map((v,i)=>'<option value="'+i+'">'+v.title+'</option>').join('')
    const count=steps({...config,road:'top'})+1
    let items=[],batch=[],guess='',result='',working=false,epoch=0,draft,justSaved=false
    const n0=clamp(Math.round(12.5*18/conditions.speed),0,count-1)
    function freshRows(p){
      const id=JSON.stringify(p)
      if(!cache.has(id)){
        if(cache.size>=80)cache.delete(cache.keys().next().value)
        cache.set(id,Array(count).fill(null))
      }
      return cache.get(id)
    }
    function setFrame(item,trial,n,redraw=true){
      item.active=trial;item.n=n
      if(redraw)sim.camera(trial.p,n,item.canvas)
      const v=trial.rows[n]
      item.note.textContent=weatherNames[trial.p.weather]+' · '+(n/5).toFixed(1)+' s · '+(v?statusName[v.status]+(v.text?' '+v.text:''):'取景预览')
      item.note.style.color=!v?'':v.status==='ok'?'#68e6b0':v.status==='none'?'#ff928b':'#ffbc51'
      if(v?.box){
        const c=item.canvas.getContext('2d'),[x,y,w,h]=v.box
        c.strokeStyle=item.note.style.color;c.lineWidth=3;c.strokeRect(x-4,y-4,w+8,h+8)
      }
      for(const a of item.series){
        a.el.classList.toggle('current',a===trial)
        a.el.querySelector('input').value=n
      }
    }
    function previewSelection(){
      keep.checked=draft.keep
      keep.disabled=justSaved
      keep.parentElement.hidden=justSaved&&!draft.keep
      const {j,n}=justSaved&&draft.recorded?draft.recorded:{j:draft.weather,n:draft.frame}
      keep.nextElementSibling.textContent=(justSaved?'已保存三处取景':'同时保留三处取景')+' · '+weatherNames[climates[j]]+' · 第 '+(n+1)+' 帧（'+(n/5).toFixed(1)+' 秒）'
    }
    function together(j,n,manual=true){
      for(const item of items)setFrame(item,item.series[j],n)
      draft.frame=n;draft.weather=j
      if(manual&&!justSaved&&!draft.optedOut)draft.keep=true
      previewSelection()
    }
    function paintBar(trial){
      const data=trial.rows
      const stats=summary(trial.p,data)
      trial.stats=stats
      trial.total.textContent=stats.count?stats.hits+' / '+stats.count+' 帧':'—'
      const band=trial.bar
      for(let i=0;i<count;i++)band.children[i].className=data[i]?.status||'empty'
      const first=stats.k<0?'未连续读对 3 帧':'连续 3 帧后余 '+stats.lead
      trial.el.title=stats.count===count?first:'点击或拖动色带回看画面'
    }
    function choose(name){
      guess=name
      for(const item of items){
        const b=item.el.querySelector('.vote')
        b.setAttribute('aria-pressed',guess===item.name)
        b.textContent=guess===item.name?'我的预判 ✓':'我看好这里'
      }
      draft.guess=guess
    }
    function update(){
      const size=batch.length*count
      const done=batch.reduce((x,t)=>x+t.stats.count,0)
      const full=done===size
      $('#stages').max=size;$('#stages').value=done
      const duplicates=new Set(items.map(t=>JSON.stringify(t.p))).size<3
      $('#tourStudy').hidden=duplicates||!items.every(v=>v.p.road===items[0].p.road&&v.p.rev===items[0].p.rev)
      $('#tourStudy').disabled=working
      run.disabled=duplicates
      saveBtn.hidden=!full
      saveBtn.disabled=working||duplicates
      saveBtn.textContent=justSaved?'查看我的研究 →':'写入我的研究'
      run.textContent=working?'暂停联测 · '+Math.floor(100*done/size)+'%':full?'重新联测':done?'继续联测':'开始六组联测'
      field.disabled=justSaved
      for(const w of weather)w.disabled=working
      for(const b of root.querySelectorAll('[data-case],.stationChoice,.frameActions button,.reading button'))b.disabled=working
      for(const item of items)item.canvas.setAttribute('aria-disabled',working)
      for(const b of root.querySelectorAll('.vote'))b.disabled=working||done>0
      for(const b of root.querySelectorAll('.reading input'))b.disabled=working
      $('#reflection').hidden=!full
      if(full)previewSelection()
      if(duplicates){msg.textContent='有两个选项是同一机位。请换一个，或在部署实验室里先加入新机位。';return}
      if(full){
        const scores=items.map(item=>Math.min(...item.series.map(s=>s.stats.hits)))
        const best=Math.max(...scores)
        const choice=items.filter((item,i)=>scores[i]===best).map(item=>item.name).join('、')
        result='按两种天气中较少的读对帧数比较，'+names.map((n,i)=>n+' 为 '+scores[i]+' 帧').join('，')+'。'+(best?choice+' 最高。':'三处至少有一种天气未能读对。')
        msg.textContent=(guess?'你的预判是 '+guess+'。':'')+result+' 拖动任一色带可同步回看三处画面。'
      }else{
        msg.textContent=done?'已分析 '+done+' / '+size+' 帧。'+(working?'正在逐帧读取相机画面…':'可继续或拖动色带回看。'):'先选一个你看好的位置，再跑六趟。每个位置取两种天气中较低的读对帧数，看看哪一处表现更稳定。'
      }
    }
    function build(){
      epoch++;working=false;justSaved=false
      batch=[];items=[]
      const data=presets[lastPreset],isCustom=lastPreset===3
      $('#theme').textContent=data[1]
      for(const b of root.querySelectorAll('[data-case]'))b.setAttribute('aria-pressed',+b.dataset.case===lastPreset)
      for(let i=0;i<2;i++)weather[i].value=climates[i]
      $('#basis').textContent=(isCustom?'可选当前、已保存或校园预设机位。':'相同安装规格，各自瞄准来车。')+' 各取机位前 24 至 2 米 · '+conditions.plate+' · '+conditions.speed+' km/h · '+conditions.width+' px · '+modelName[conditions.model]+' · 每趟 '+count+' 帧'
      cards.replaceChildren()
      names.forEach((name,i)=>{
        const p=kit(isCustom?manual[custom[i]].p:sample(data[2],data[3][i][0]))
        const el=document.createElement('article')
        const title=isCustom?landmark(p):data[3][i][1]
        el.innerHTML='<div class="row"><b><em>'+name+'</em>'+title+'</b><button class="subtle vote">我看好这里</button></div>'+
          (isCustom?'<select class="stationChoice" aria-label="选择机位 '+name+'">'+optionText+'</select>':'<small>'+roads[p.road].name+' · '+mark(p)+'</small>')+
          '<canvas width="1280" height="720" tabindex="0" role="button" title="放大这帧" aria-label="放大机位 '+name+' 的画面"></canvas><div class="frameNote"></div>'+
          climates.map((wx,j)=>'<div class="reading"><div class="row"><button class="subtle" title="查看该天气的画面">'+weatherNames[wx]+'</button><strong>—</strong></div><div class="seekWeather"><div class="bar">'+'<i class="empty"></i>'.repeat(count)+'</div><input aria-label="机位 '+name+' '+weatherNames[wx]+' 的采样帧" type="range" min="0" max="'+(count-1)+'" step="1"></div></div>').join('')+
          '<div class="row frameActions"><button class="inspectSite subtle">调整机位 ↗</button><button class="inspectModel subtle">对比模型读数 ↗</button></div>'
        cards.append(el)
        const item={el,p,name,title,canvas:el.querySelector('canvas'),note:el.querySelector('.frameNote'),series:[],n:n0}
        if(isCustom){
          const select=el.querySelector('select')
          select.value=custom[i]
          select.onchange=()=>{
            custom[i]=+select.value
            lastCustom=custom.map(k=>manual[k].id)
            build()
          }
        }
        el.querySelector('.vote').onclick=()=>choose(guess===name?'':name)
        el.querySelector('.inspectSite').onclick=()=>adopt(item.active.p,item.n,'lab')
        el.querySelector('.inspectModel').onclick=()=>{
          if(!justSaved&&!draft.optedOut)draft.keep=true
          inspectFrame(item.active.p,item.n,item.name+' · '+item.title)
        }
        item.canvas.onclick=()=>{if(!working)adopt(item.active.p,item.n,'feed')}
        item.canvas.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();item.canvas.click()}}
        for(const [j,e] of [...el.querySelectorAll('.reading')].entries()){
          const params={...p,...conditions,weather:climates[j]}
          const trial={p:params,el:e,item,rows:freshRows(params),total:e.querySelector('strong'),bar:e.querySelector('.bar')}
          item.series.push(trial);batch.push(trial)
          e.querySelector('input').oninput=ev=>together(j,+ev.target.value)
          e.querySelector('button').onclick=()=>{if(!working)together(j,item.n)}
          paintBar(trial)
        }
        items.push(item);setFrame(item,item.series[0],n0)
      })
      routeDiagram(items)
      const round=JSON.stringify(batch.map(t=>t.p))
      if(!drafts.has(round)){
        if(drafts.size>=32)drafts.delete(drafts.keys().next().value)
        drafts.set(round,{guess:'',observation:'',weather:0,frame:n0,saved:false,keep:false})
      }
      draft=drafts.get(round)
      field.value=draft.observation
      justSaved=draft.saved&&batch.every(v=>v.stats.count===count)
      if(draft.weather||draft.frame!==n0)together(draft.weather,draft.frame,false)
      choose(draft.guess);update()
    }
    async function compute(){
      if(working){epoch++;working=false;update();return}
      const token=++epoch
      if(batch.every(v=>v.stats.count===count)){
        for(const v of batch){v.rows.fill(null);paintBar(v)}
        draft.saved=justSaved=false
      }
      working=true;update()
      try{
        await prepare(conditions.model)
        for(let j=0;j<2;j++)for(let n=0;n<count;n++){
          await nextFrame()
          if(token!==epoch||!cards.isConnected)return
          for(const item of items){
            const trial=item.series[j]
            if(trial.rows[n])continue
            const p=trial.p
            sim.camera(p,n,item.canvas)
            const v=await recognize(item.canvas,{model:p.model})
            if(token!==epoch||!cards.isConnected)return
            trial.rows[n]={status:!v.text?'none':v.text===p.plate?'ok':'miss',text:v.text,box:v.box}
            setFrame(item,trial,n,false);paintBar(trial)
          }
          update()
        }
        working=false
        together(draft.weather,draft.frame,false)
        update()
      }catch(err){
        if(token!==epoch||!cards.isConnected)return
        working=false;update();msg.textContent='无法完成识别。'+err.message
      }
    }
    run.onclick=compute
    $('#tourStudy').onclick=()=>{
      const group=items.map(item=>({name:item.name,title:item.title,p:item.active.p}))
      follow(group)
    }
    saveBtn.onclick=()=>{
      if(justSaved){showNotes();return}
      const record={title:presets[lastPreset][0],guess,result,observation:field.value,
        trials:batch.map(t=>({camera:t.item.name,location:label(t.p),p:t.p,stats:t.stats,
          review:draft.keep&&t.p.weather===climates[draft.weather]?{n:draft.frame,...t.rows[draft.frame]}:undefined}))}
      if(save(batch,record)){
        draft.saved=justSaved=true
        if(draft.keep)draft.recorded={n:draft.frame,j:draft.weather}
        update();msg.textContent='已把这次选择、手记和六趟实验写入「我的研究」。'+result
      }
      else msg.textContent='浏览器未能写入本地记录，请检查存储空间。'
    }
    for(const b of root.querySelectorAll('[data-case]'))b.onclick=()=>{lastPreset=+b.dataset.case;build()}
    field.oninput=()=>{draft.observation=field.value}
    keep.onchange=()=>{draft.keep=keep.checked;draft.optedOut=!keep.checked}
    for(const [j,w] of weather.entries())w.onchange=()=>{
      const other=1-j
      if(w.value===climates[other])climates[other]=climates[j]
      climates[j]=w.value;build()
    }
    build()
  }
}
