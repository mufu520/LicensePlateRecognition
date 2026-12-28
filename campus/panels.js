import {roads,chainage,anchor} from './network.js'
import {coords} from './scene.js'
import {createReport} from './report.js'
const $=s=>document.querySelector(s)
export function locationInfo(p){
  const r=roads[p.road]
  return {route:r?r.name:'东门入校车道',direction:p.rev?'反向':'正向',
    chainageMetres:r?+chainage(r,p.at,p.rev).toFixed(2):null,
    sceneXYZ:coords(p).map(n=>+n.toFixed(3)),headingDegrees:r?+anchor(p).heading.toFixed(3):p.yaw,
    reference:r?'沿车道至机位前 2 m':'红棚前参考线',illustrative:!!r?.west}
}
const station=p=>{
  const info=locationInfo(p)
  return p.road?info.direction+' '+info.chainageMetres.toFixed(1)+' m':'东门入口'
}
const text=(el,t)=>el.textContent=t
const mark=(str)=>String(str).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const key='suda.lane.journal.v1'
const load=()=>{try{return JSON.parse(localStorage.getItem(key))||{items:[],note:''}}catch{return {items:[],note:''}}}
const write=(book)=>{try{localStorage.setItem(key,JSON.stringify(book));return true}catch{return false}}
const desc={campus:'将矫正后的车牌按版式切成 7 个字符，用合成字符训练的多层感知机逐字分类。',original:'将同一个车牌区域送入原作业的 OCR 网络，按 CTC 规则合并重复字符并去掉空白。'}
export function panels({film,sim,toast,prepare,recognize,modelName,weatherNames,viewName,toPlate,context,useModel,restore,randomPlate,generate,navigate}){
  const drawer=$('#drawer'),content=$('#pageBody'),tools=$('#pageTools')
  let filter='all',studyFrame=null,example=null
  $('#exitDrawer').onclick=()=>drawer.close()
  drawer.onclick=e=>{if(e.target===drawer&&e.clientX<drawer.getBoundingClientRect().left)drawer.close()}
  function open(type){
    if(type==='notes')journal()
    else workshop(example||studyFrame)
  }
  function clearFrame(){studyFrame=null;example=null}
  function inspectFrame(p,n,caption,noteIndex=null){
    // The comparison canvas may carry a detection box. Redraw a clean input
    // for both readers, without overwriting the scene we came from.
    const source=document.createElement('canvas')
    sim.camera(p,n,source)
    example=null
    studyFrame={p:{...p},n,source,noteIndex,liveLabel:caption+' · '+(n/5).toFixed(1)+' s'}
    navigate('model')
  }
  function workshop(sample){
    const {p,n,source=film,truth,liveLabel}=sample||context()
    const fromNote=studyFrame?.noteIndex!=null
    tools.innerHTML=(truth?'<button id="homeFrame" class="subtle">← '+(studyFrame?'选址帧':'当前监控帧')+'</button><button id="sampleOut" class="secondary">导出画面和标注 ↓</button>':studyFrame?'<button id="backToStudy" class="subtle">← 返回'+(fromNote?'我的研究':'选址对比')+'</button>':'')+
      '<button id="synth" class="gold">随机生成校园样本 ↻</button>'
    content.innerHTML='<div class="modelGrid"><section class="modelInput"><div class="row modelHead"><h2>'+mark(viewName(p))+'</h2><span>'+[p.road?station(p):'',weatherNames[p.weather],liveLabel||'第 '+(n+1)+' 帧'].filter(Boolean).join(' · ')+'</span></div>'+
     '<canvas id="still" aria-label="用于识别的摄像头原始帧及车牌位置" width="'+source.width+'" height="'+source.height+'"></canvas>'+
     '<div class="cropRow"><canvas hidden id="rectified" width="220" height="70" aria-label="透视校正后的车牌"></canvas><div><h3>车牌定位与校正</h3><p id="region" role="status">正在从完整画面中定位蓝色车牌…</p></div></div>'+
     (truth?'<p class="sampleHint">黄色虚线为三维投影，未扣除遮挡。绿色实线为图像检测结果。模型读取的是无标记原图。</p>':'')+'</section>'+
     '<section class="modelOut"><div class="row modelHead"><h2>识别结果</h2><span>虚拟车牌 <strong>'+mark(toPlate(p.plate))+'</strong></span></div>'+
     '<div class="spec">'+Object.keys(desc).map(id=>'<div data-method="'+id+'" class="'+(p.model===id?'chosen':'')+'"><div class="row"><h3>'+modelName[id]+'</h3><span class="methodTag">'+(p.model===id?'当前模型':'')+'</span></div><div class="row resultLine" aria-live="polite"><b>正在读图…</b><span></span></div><p>'+desc[id]+'</p><button class="secondary wide">'+(p.model===id?'用当前模型查看监控 →':'切换到此模型 →')+'</button></div>').join('')+
     '</div></section></div><details id="modelMethod"><summary>训练数据与识别边界</summary><p>两条路径都从完整图像查找蓝色区域，再做角点估计与透视校正。检测器看不到三维坐标或车牌号码。只适用于单行蓝牌，反光、密雾、出画和透视压缩都可能导致漏检或误读。</p><p>合成模型使用 33,280 个独立生成的字符训练，输入 12 × 16 像素，隐藏层 96 个单元，输出 65 类。在同字体的 4,160 个留出字符中，读对 4,130 个。该指标不代表整牌识别率或真实道路表现。</p><p>原站 OCR 使用现成权重。两套模型均在此浏览器本地运行。颜色定位与字符识别分开，定位失败时两者都没有可读的车牌。</p></details>'
    const still=$('#still'),c=still.getContext('2d')
    c.drawImage(source,0,0,still.width,still.height)
    const image=document.createElement('canvas');image.width=source.width;image.height=source.height
    image.getContext('2d',{willReadFrequently:true}).drawImage(source,0,0)
    $('#synth').onclick=()=>{example=generate(randomPlate());workshop(example)}
    if($('#backToStudy'))$('#backToStudy').onclick=()=>navigate(fromNote?'notes':'study')
    if(truth){
      c.save();c.strokeStyle='#ffcf55';c.setLineDash([6,4]);c.lineWidth=2.8
      c.beginPath()
      truth.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](x*still.width/image.width,y*still.height/image.height))
      c.closePath();c.stroke();c.restore()
      $('#homeFrame').onclick=()=>{example=null;workshop(studyFrame)}
      $('#sampleOut').onclick=()=>{
        const sample={scene:'苏州大学未来校区三维模拟',location:locationInfo(p),parameters:p,t:n/5,width:image.width,height:image.height,projectedCornersPx:truth,occlusionChecked:false,image:image.toDataURL('image/png')}
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob([JSON.stringify(sample)],{type:'application/json'}));link.download=p.plate+'-模拟样本.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
      }
    }
    const region=$('#region'),rect=$('#rectified')
    for(const cell of content.querySelectorAll('[data-method]')){
      const model=cell.dataset.method
      cell.querySelector('button').onclick=()=>{if(sample)restore({...p,model},n);else useModel(model)}
      prepare(model).then(()=>recognize(image,{model})).then(r=>{
        if(!content.contains(still))return
        text(cell.querySelector('b'),r.text?toPlate(r.text):'未读出')
        cell.querySelector('.resultLine').style.color=r.text===p.plate?'#68e6b0':'#ffcf55'
        text(cell.querySelector('.resultLine span'),r.text===p.plate?'整牌读对':r.text?'与虚拟车牌不符':r.box?'字符识别失败':'未定位')
        if(!r.box){text(region,'没有定位到蓝色车牌。可尝试把车开近一些，或重新调整机位。');return}
        const [x,y,w,h]=r.box,k=still.width/image.width
        c.strokeStyle='#65ffbe';c.lineWidth=2.8;c.strokeRect((x-4)*k,(y-4)*k,(w+8)*k,(h+8)*k)
        text(region,'蓝色区域定位　'+Math.round(w)+' × '+Math.round(h)+' px　→　透视校正　→　字符识别')
        if(r.crop){rect.hidden=false;rect.getContext('2d').drawImage(r.crop,0,0,220,70)}
      }).catch(e=>{if(!still.isConnected)return;text(cell.querySelector('b'),'模型未加载');text(cell.querySelector('p'),e.message);if(region.textContent.startsWith('正在'))text(region,'等待可用的识别结果。')})
    }
  }
  function saveMany(experiments,study=null){
    const book=load()
    const time=new Date().toLocaleString('zh-CN',{hour12:false})
    for(const {p,rows,stats} of experiments.slice().reverse()){
      if(!rows.length||stats.count!==rows.length)return false
      const match=book.items.findIndex(a=>Object.keys(p).every(k=>a.p[k]===p[k]))
      if(match!==-1)book.items.splice(match,1)
      book.items.unshift({time,p,location:locationInfo(p),stats,frames:rows.map((v,i)=>({t:i/5,status:v.status,text:v.text,box:v.box}))})
    }
    if(study){
      book.studies=book.studies||[]
      book.studies.unshift({...study,time})
    }
    const ok=write(book)
    if(ok)filter='all'
    return ok
  }
  function save(){
    if(saveMany([context()]))navigate('notes')
    else toast('浏览器无法写入记录，请检查本地存储空间。')
  }
  function savePair(record){
    const book=load()
    book.pairs=book.pairs||[]
    book.pairs.unshift({...record,time:new Date().toLocaleString('zh-CN',{hour12:false})})
    const ok=write(book)
    if(ok)filter='all'
    return ok
  }
  function journal(){
    const book=load()
    const counts={studyLog:book.studies?.length||0,pairLog:book.pairs?.length||0,trialLog:book.items.length}
    tools.innerHTML='<div class="row bookTools"><button class="gold" id="tryOne">去做实验 →</button><button id="downloadPage" class="secondary">导出展示页 ↓</button><button id="downloadBook" class="subtle">导出原始记录 ↓</button></div>'
    content.innerHTML='<div class="notesGrid"><section id="memo"><h2>观察手记</h2><p>同一辆车，在哪一段路更容易被看清？如果模型读错了车牌，你会先换机位、调镜头，还是换模型？</p>'+
      '<textarea maxlength="20000" aria-label="观察手记" placeholder="我想比较哪两处？我猜……&#10;&#10;回看第几帧时，我发现……&#10;&#10;如果去现场验证，我还需要看……"></textarea><p id="stored" role="status">手记只保存在当前浏览器，输入时自动保存。</p>'+
      '<p id="reportStatus" role="status">导出的展示页包含手记、图表与按实验参数重绘的画面，可以离线打开。</p>'+
      '<div class="publicShelf"><strong>公开研究案例</strong><p>这里的手记属于你。另有三组公开模拟记录，可以先回看，再试着复算。</p><button class="subtle" data-trip="findings">看北岸弯道误读 →</button><button class="subtle" data-trip="decision">试试门岗规则 →</button></div></section>'+
      '<section class="logbook"><div class="logHead row"><h2>实验记录</h2><div class="switches" id="filters"><button data-filter="all">全部</button><button data-filter="studyLog">选址对比 '+counts.studyLog+'</button><button data-filter="pairLog">同帧对照 '+counts.pairLog+'</button><button data-filter="trialLog">单机实验 '+counts.trialLog+'</button></div></div>'+
      '<div id="studyLog"></div><div id="pairLog"></div><div id="trialLog"><h3>单机实验 · '+book.items.length+'</h3>'+
      '<p>点色带查看当时的读数。校内机位取前方 24 至 2 米，东门取门岗前 13.25 米。参考线不同，请分开比较。以下均为三维模拟结果。</p>'+
      '<div class="legend"><span>读对</span><span>读错</span><span>未读出</span></div><div id="history"></div></div>'+
      '<div id="emptyBook"><svg><use href="#cam"/></svg><h3></h3><p></p><button class="secondary"></button></div></section></div>'
    if(book.studies?.length){
      $('#studyLog').innerHTML='<h3>选址对比 · '+book.studies.length+'</h3>'+book.studies.map(s=>
        '<details class="journal"><summary>'+mark(s.title)+' · '+mark(s.time)+'</summary><p>'+mark(s.guess?'实验前选择了 '+s.guess+'。':'实验前未做选择。')+mark(s.result)+'</p>'+
        (s.trials||[]).map(t=>'<p>'+mark([t.camera,t.location,weatherNames[t.p.weather],t.stats.hits+' / '+t.stats.count+' 帧'].join(' · '))+'</p>').join('')+
        '<p>'+mark(s.observation||'当时未填写补充观察。')+'</p></details>').join('')
      $('#studyLog').querySelectorAll('details').forEach((detail,index)=>{
        const picks=(book.studies[index].trials||[]).filter(t=>t.review)
        if(!picks.length)return
        const {p,review}=picks[0]
        const selected=document.createElement('div')
        selected.className='savedViews'
        selected.innerHTML='<span>回看三处取景 · '+weatherNames[p.weather]+' · 第 '+(review.n+1)+' 帧（'+(review.n/5).toFixed(1)+' 秒）</span>'
        for(const t of picks){
          const b=document.createElement('button')
          b.textContent=t.camera+' · '+({ok:'读对',miss:'读错',none:'未读出'}[t.review.status]||'回看')+' ↗'
          b.title='按当时参数重绘，比较两套模型的读数'
          b.onclick=()=>inspectFrame(t.p,t.review.n,'记录 '+t.camera,index)
          selected.append(b)
        }
        detail.append(selected)
        if(studyFrame?.noteIndex===index)detail.open=true
      })
    }
    if(book.pairs?.length){
      $('#pairLog').innerHTML='<h3>同帧对照 · '+book.pairs.length+'</h3>'+book.pairs.map(s=>
        '<details class="journal"><summary>'+mark(s.title)+' · '+mark(s.time)+'</summary><p>'+mark(s.description)+'</p>'+
        s.trials.map(t=>'<div class="row"><b>'+mark(t.label)+' · '+mark(weatherNames[t.p.weather])+'</b><span>读对 '+t.frames.filter(f=>f.status==='ok').length+' / '+t.frames.length+' 帧</span></div>'+
        '<div class="bar">'+t.frames.map(f=>'<i class="'+(['ok','miss'].includes(f.status)?f.status:'none')+'"></i>').join('')+'</div>').join('')+
        '<p>'+mark(s.extra)+'</p></details>').join('')
    }
    const root=$('#history')
    function showLog(id){
      filter=id
      for(const b of content.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',b.dataset.filter===id)
      for(const [part,count] of Object.entries(counts))$('#'+part).hidden=!count||(id!=='all'&&part!==id)
      const empty=$('#emptyBook')
      empty.hidden=id==='all'?Object.values(counts).some(Boolean):!!counts[id]
      if(empty.hidden)return
      const compare=id==='all'||id==='studyLog'
      const title={all:'从一次选址开始',studyLog:'还没有选址对比',pairLog:'还没有同帧对照',trialLog:'还没有单机实验'}
      text(empty.querySelector('h3'),title[id])
      text(empty.querySelector('p'),compare?'选出你看好的位置，比较两种天气下的六趟来车。联测结束后，点「写入我的研究」就能在这里回看。':id==='pairLog'?'在部署实验室打开「同帧对照」，保存一组对照后就能在这里回看。':'在部署实验室完成一趟来车分析，点击「保存到我的研究」。')
      text(empty.querySelector('button'),compare?'去选址对比 →':'去部署实验室 →')
      empty.querySelector('button').onclick=()=>navigate(compare?'study':'lab')
    }
    for(const b of content.querySelectorAll('[data-filter]'))b.onclick=()=>showLog(b.dataset.filter)
    showLog(filter)
    for(const entry of book.items){
      const {p,frames,stats}=entry
      const el=document.createElement('article');el.className='journal'
      el.innerHTML='<div class="row"><h3>'+mark(viewName(p))+' · '+mark(weatherNames[p.weather])+'</h3><b>读对 '+mark(stats.hits)+' / '+frames.length+' 帧</b></div>'+
      '<p>'+mark([locationInfo(p).route,station(p),toPlate(p.plate),modelName[p.model],p.width+' px',p.speed+' km/h','高 '+p.z+' m','俯角 '+p.pitch+'°','偏角 '+p.yaw+'°','视场 '+p.fov+'°'].join(' · '))+'</p>'+
      '<div class="bar"></div><div class="row"><span>连续 3 帧读对后余时　'+mark(stats.lead)+'</span><button>复现这次实验 ↗</button></div><p class="log"></p>'
      root.append(el)
      const log=el.querySelector('.log')
      const details=i=>{const f=frames[i];text(log,f.t.toFixed(1)+' s　'+(f.text?toPlate(f.text):'未读出')+'　·　'+entry.time)}
      details(stats.k<0?0:stats.k)
      frames.forEach((f,i)=>{
        const b=document.createElement('button')
        b.className=['ok','miss','none'].includes(f.status)?f.status:'none'
        b.style.flex='1';b.style.borderRadius='2px';b.style.height='14px'
        b.setAttribute('aria-label',f.t+' 秒，'+(f.text||'未读出'))
        b.onclick=b.onfocus=b.onmouseenter=()=>details(i)
        el.querySelector('.bar').append(b)
      })
      el.querySelector('.row button').onclick=()=>restore(p,stats.k<0?0:stats.k)
    }
    const field=content.querySelector('textarea');field.value=book.note
    field.oninput=()=>{book.note=field.value;text($('#stored'),write(book)?'已保存在此浏览器。':'本地存储不可用，请导出备份。')}
    $('#tryOne').onclick=()=>navigate('lab')
    const dl=$('#downloadPage'),status=$('#reportStatus')
    dl.onclick=async()=>{
      if(!book.items.length&&!book.pairs?.length&&!book.note.trim()){
        text(status,'先写一条观察，或把完成的实验存到「我的研究」。');return
      }
      dl.disabled=true
      try{
        const file=await createReport(book,sim,mark,viewName,modelName,line=>text(status,line),()=>dl.isConnected)
        if(!file)return
        const link=document.createElement('a')
        link.href=URL.createObjectURL(file);link.download='未来校区-我的选址研究.html';link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),2500)
        text(status,'已生成离线展示页。分享前请检查自己的手记内容。')
      }catch(e){text(status,'导出失败。'+e.message)}
      finally{dl.disabled=false}
    }
    $('#downloadBook').onclick=()=>{
      const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({experiment:'未来校区车道三维模拟',samplingHz:5,...book},null,2)],{type:'application/json'}))
      a.href=url;a.download='未来校区车牌实验记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
    }
  }
  return {open,save,saveMany,savePair,randomPlate,inspectFrame,clearFrame}
}
