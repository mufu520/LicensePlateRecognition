import {examples,pitches} from './samples.js'
import {$,shot,plate,stations,marks,tag,strip,legend,jump,rerun,download,publicData} from './evidence.js'
import {countRun} from './policy.js'
import {categories,inspectRun,frameDescription} from './projection.js'
import {drawComparison,angles} from './figure.js'
import {gateExperiment} from './gate.js'
import {gymStudy,gymShot,gymPlate,ids,gymKey,gymCounts,highest,pairs} from './gym.js'
import {climate} from './evidence.js'
export const chapters={guide:'选址挑战',findings:'北岸弯道',weather:'体育馆外',timing:'东门通行',decision:'门岗决策'}
const names=['guide','findings','weather','timing']
const pic=(k,alt)=>`<img class="jPicture" width="800" height="450" src="${shot(k+'.webp')}" alt="${alt}" decoding="async">`
const info=(copy)=>`<p class="jInfo"><span aria-hidden="true">i</span>${copy}</p>`
const title=(eyebrow,h1,desc)=>`<div class="jIntro"><div class="jKicker"><i></i>${eyebrow}</div><h1 tabindex="-1">${h1}</h1><p>${desc}</p></div>`
const next=(heading,explanation,action)=>`<div class="jNext"><div><h2>${heading}</h2><p>${explanation}</p></div><div class="jAction">${action}</div></div>`
const time=n=>(n/5).toFixed(1)
const shareButton=location.protocol==='file:'?'':'<button class="jText jCopy" aria-label="复制实验链接" title="复制实验链接" data-share><span>复制实验链接</span></button>'
const siteTabs=current=>`<div class="jCases jTopics" role="navigation" aria-label="研究发现中的实验">${names.map((key,i)=>`<a href="#${key}" data-trip="${key}" ${key===current?'aria-current="page"':''}>${i?'<small>0'+i+'</small> ':''}${chapters[key]}</a>`).join('')}${current==='guide'?'':shareButton}</div>`
const source='三维模拟回放 · 合成字符 MLP'
const noGuessTitle='如果只能装一台摄像头，<em>你选哪儿？</em>'
export function researchPath({visit,explore,notify}){
  const root=$('#jContent')
  let chapter,guess='',gymWeather='day',tilt=1,n=19,focusKey=null,exitScreen=null,showPlate=true
  let gymIndex=0,gymMethod='m',figureText='',pair=pairs[0]
  const opts={notify,getGuess:()=>guess}
  const gate=gateExperiment(opts)
  let ownRun=null,myGate=null,useOwn=false
  function addRun(run){
    ownRun=run
    myGate=gateExperiment({...opts,sample:run})
    useOwn=true
  }
  function decisions(){
    const unmount=(useOwn&&myGate?myGate:gate)(root)
    if(ownRun)root.insertAdjacentHTML('afterbegin','<div class="jCases jDatasets" aria-label="选择门岗实验来源"><button class="jOutline" data-run="my" aria-pressed="'+useOwn+'">我的机位 · 本次复算</button><button class="jOutline" data-run="east" aria-pressed="'+(!useOwn)+'">东门 · 12 次回放</button></div>')
    return unmount
  }
  $('#exportExamples').onclick=()=>download('未来校区-公开实验参数与逐帧读数',publicData())
  function leave(){
    exitScreen?.()
    exitScreen=null
  }
  async function share(){
    const args=new URLSearchParams()
    if(chapter==='findings'){args.set('angle',examples[pitches[tilt]].p.pitch);args.set('frame',n+1)}
    if(chapter==='weather'){
      args.set('plate',gymIndex+1);args.set('weather',gymWeather);args.set('model',gymMethod)
      if(pair!==pairs[0])args.set('pair',pair.id)
    }
    const link=location.origin+location.pathname+'#'+chapter+(args.toString()?'?'+args:'')
    try{
      await navigator.clipboard.writeText(link)
      notify('已复制这组公开实验的链接，手记不会随链接分享。')
    }catch{
      if(!$('.jCopy'))return
      if(!$('#readLink'))$('.jCopy').parentNode.insertAdjacentHTML('afterend','<label class="jReadLink">选中并复制当前实验链接<input id="readLink" readonly></label>')
      const field=$('#readLink')
      field.value=link;field.focus();field.select()
    }
  }
  function vote(){
    const selected=guess?countRun(examples[guess+'wet']).hits:null
    const best= Math.max(...['A','B','C'].map(id=>countRun(examples[id+'wet']).hits))
    root.innerHTML=siteTabs('guide')+title('苏州大学未来校区　/　北岸弯道　·　约 2 分钟',
      !guess?noGuessTitle:'雨夜里，<em>入弯前</em>读对的帧数最多。',
      !guess?'下面是晴天的取景。假如换成雨夜，你猜哪台相机会读对最多帧？选一处，看看结果。':
      `你选了 ${guess} · ${stations[guess]}，读对 ${selected} 帧。${selected===best?'这次猜中了。':'比 A 少 '+(best-selected)+' 帧。'}每处各拍 40 帧，整块车牌完全相同才算对。`)+
      `<div class="jMetaLine"><div><b>${guess?'雨夜':'晴天'}</b><span>同一辆车</span><span>10 km/h</span><span>每秒 5 帧</span></div><span>${guess?source:'模拟取景 · 同一相对时刻'}</span></div>
      <div class="jChoices">${['A','B','C'].map((id,i)=>{
        const run=examples[id+'wet'],r=countRun(run),me=guess===id,win=guess&&r.hits===best
        const top=`<div class="jWindow">${pic(id+(guess?'wet':'day'),stations[id]+'的'+(guess?'雨夜':'晴天')+'取景')}<span class="jCamera">CAM　0${i+1}</span>${me?'<span class="jPick">我的选择</span>':''}</div>
        <div class="jSite"><div class="jSiteName"><strong>${id}</strong><div><h2>${stations[id]}</h2><span>沿路 ${run.p.at} m</span></div></div>
        ${guess?`<b class="jScore">${r.hits}<small> / 40</small></b>`:'<span class="jChoose">选这里　↗</span>'}</div>`
        if(!guess)return `<button class="jCameraCard" data-vote="${id}" aria-label="选择 ${id}，${stations[id]}">${top}</button>`
        return `<article class="jCameraCard ${win?'best':''}">${top}<div class="jSiteResult">${strip(run)}<div>${legend(run)}</div></div></article>`
      }).join('')}</div>`+
      (guess?next('B 给出了 39 次答案，却一次也没读对。','把画面停在第 20 帧。车就在镜头里，模型框住的又是什么？',`<button class="jText" data-again>重新选</button>${jump('findings','检查第 20 帧')}`):
      `<div class="jInvite"><div class="jRoute"><b>A</b><i></i><b>B</b><i></i><b>C</b></div><div><strong>沿同一条路，依次入弯、转弯、出弯。</strong><p>每台相机单独记录车辆接近的过程。三张图均取自各自开始计时后的 3.8 秒。</p></div>${jump('findings','直接看发现','jText')}</div>`)+
      `<div class="jExtras"><span>想自己跑一遍？</span><button class="jText" data-preset="0">去三维校园做六组联测 ↗</button></div>`
    if(guess){
      const el=$('#jContent h1');el.focus({preventScroll:true})
      if(innerWidth<760)scrollTo(0,0)
    }
  }
  function analyze(){
    root.innerHTML=siteTabs('findings')+title('案例 01　/　镜头俯角','给了 <em>39 次答案</em>，怎么一次都没对？',
      '北岸弯道 B 机位，雨夜，车速 10 km/h。固定位置和水平朝向，只改镜头向下看的角度。')+
      `<div class="jSplit">
      <section class="jPlayer" aria-label="B 机位逐帧回放">
        <div class="jWindow jVideoShell">
          <video id="evidenceFilm" muted playsinline preload="none" aria-label="转弯处的雨夜无声模拟取景"></video>
          <img class="jPicture" id="keyImage" alt="北岸弯道雨夜模拟取景，第 20 帧">
          <span id="detectionBox" hidden></span>
          <svg id="plateProjection" viewBox="0 0 1280 720" aria-hidden="true"><polygon points=""/></svg>
          <span class="jCamera">北岸 B　/　雨夜</span><span id="vClock"></span>
          <span id="frameWait" hidden>正在调取这一帧…</span>
        </div>
        <div class="jPlayerControls">
          <div class="jRow jPlayRow"><button data-step="-1" aria-label="上一帧">‹</button>
          <div class="jRange"><div id="pitchStrip"></div><input id="pitchFrame" aria-label="回看模拟帧" type="range" min="0" max="39" step="1" value="${n}"></div>
          <button data-step="1" aria-label="下一帧">›</button><button class="jText" data-keyframe aria-label="回到第 20 帧">↶ 第 20 帧</button></div>
          <div class="jMetaLine"><span id="pitchLegend"></span><span>整段 40 帧 · MLP</span></div>
        </div>
      </section>
      <section class="jInspect">
        <div class="jRow jBetween"><h2>镜头俯角</h2><button class="jText" id="pitchHint" data-tilt="3">试试向下调 5° →</button></div>
        <div class="jSwitch pitchList" role="group" aria-label="切换相机俯角">${pitches.map((k,i)=>`<button data-tilt="${i}" aria-pressed="${tilt===i}">${examples[k].p.pitch}°</button>`).join('')}</div>
        <div class="jMarkKey"><span>模型定位框</span><label><input type="checkbox" id="projectionSwitch" ${showPlate?'checked':''}>标出车牌投影</label></div>
        <div id="pickedFrame" aria-live="polite"></div>
        <div id="recreateFrame" class="jAction"></div>
      </section></div>
      <div id="caseMeaning"></div>
      <section id="caseBreakdown" aria-label="逐帧检查误读原因"></section>
      <details class="jExport" id="figurePanel">
        <summary>制作同帧对照图 <span id="figureAngles"></span></summary>
        <p>同一时刻，左边保留原机位，右边使用选定的俯角。两张图都标出定位框和车牌投影。</p>
        <label>我的观察（选填，写入图片）<input id="figureNote" maxlength="54" type="text" autocomplete="off" placeholder="看完这两张图，我注意到……"></label>
        <div class="jAction"><button class="jOutline" id="generateFigure">生成对照图</button><a id="saveFigure" class="jGold" hidden>保存 PNG ↓</a><span id="figureState" role="status">仅在本机生成，可直接放进演示文稿。</span></div>
        <img id="proofFigure" alt="北岸弯道两种俯角的同帧取景、定位、读数与整段统计" width="1920" height="1080" hidden>
      </details>
      <div class="jExtras"><span>其他地点</span>${jump('weather','晴天领先的机位，雨夜还领先吗？','jText')}${jump('timing','门岗还有几秒？','jText')}</div>
      ${info('虚拟车牌为 苏E·7K26L。取景回放经过压缩，裁剪小图保留模型实际获得的像素。色带按合成字符 MLP 的完整读数统计。')}`
    const film=$('#evidenceFilm'),key=$('#keyImage'),wait=$('#frameWait')
    const projection=$('#plateProjection'),check=$('#projectionSwitch')
    const analyses=pitches.map(k=>inspectRun(k,examples[k]))
    let videoKey='',unavailable=false,pictureReady=false,previous=-1
    const figNote=$('#figureNote'),make=$('#generateFigure'),link=$('#saveFigure'),status=$('#figureState'),preview=$('#proofFigure')
    let figureURL='',generation=0
    function resetFigure(){
      generation++
      if(figureURL){URL.revokeObjectURL(figureURL);figureURL=''}
      make.disabled=false
      link.hidden=preview.hidden=true
      link.removeAttribute('href');preview.removeAttribute('src')
      $('#figureAngles').textContent='第 '+(n+1)+' 帧　'+angles(tilt).join('° / ')+'°'
      status.textContent='仅在本机生成，可直接放进演示文稿。'
    }
    figNote.value=figureText
    figNote.oninput=()=>{figureText=figNote.value;resetFigure()}
    make.onclick=async()=>{
      resetFigure()
      const index=generation
      make.disabled=true;status.textContent='正在调取两个俯角的画面…'
      try{
        const blob=await drawComparison(tilt,n,figureText)
        if(index!==generation)return
        figureURL=URL.createObjectURL(blob)
        link.href=preview.src=figureURL
        link.download='北岸弯道-第'+(n+1)+'帧-'+angles(tilt).join('与')+'度.png'
        link.hidden=preview.hidden=false
        status.textContent='1920 × 1080　·　'+(figureText.trim()?'已包含你的观察。':'未填写观察。')
      }catch(error){
        if(index===generation)status.textContent='画面未能载入，请重试或回到第 20 帧。'
      }finally{if(index===generation)make.disabled=false}
    }
    function displayProjection(){
      const frame=analyses[tilt].sequence[n]
      projection.style.visibility=showPlate&&pictureReady&&!frame.outside?'visible':'hidden'
      projection.querySelector('polygon').setAttribute('points',frame.corners.map(c=>c.join(',')).join(' '))
    }
    check.onchange=()=>{showPlate=check.checked;displayProjection()}
    function breakdown(){
      const panel=$('#caseBreakdown')
      const {groups,sequence}=analyses[tilt]
      if(previous!==tilt){
        previous=tilt
        panel.innerHTML=`<div class="jRow jBetween"><h2>这 40 帧，问题出在哪一步？</h2><span>点一类，依次回看对应的帧</span></div>
          <div class="jBuckets">${categories.map(([id,label])=>`<button data-bucket="${id}" ${!groups[id].length?'disabled':''}><span>${label}</span><strong>${groups[id].length}<small> 帧</small></strong></button>`).join('')}</div>
          <p>实线框来自图像定位器。青色虚线是识别结束后，根据三维模型投影出来的车牌位置。分类比较两个外接矩形是否重叠，部分入画也算入画。重叠不保证裁剪完整，也没有排除遮挡。</p>`
      }
      for(const b of panel.querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.bucket===sequence[n].group)
    }
    $('#caseBreakdown').onclick=event=>{
      const id=event.target.closest('[data-bucket]')?.dataset.bucket
      if(!id)return
      const frames=analyses[tilt].groups[id]
      if(!frames.length)return
      n=frames.find(x=>x>n)??frames[0]
      focusFrame()
      $('.jPlayer').scrollIntoView({block:'start'})
      $('#pitchFrame').focus({preventScroll:true})
    }
    function focusFrame(){
      resetFigure()
      const k=pitches[tilt],current=examples[k],stats=countRun(current)
      const box=current.boxes[n],hit=marks(current)[n],node=$('#detectionBox')
      const poster=n===19
      const detected=!!box
      const controls=$('#pitchFrame')
      const trace=analyses[tilt].sequence[n]
      pictureReady=false
      displayProjection()
      const showBox=()=>{
        pictureReady=true
        displayProjection()
        node.hidden=!box
        if(box){
          const [x,y,w,h]=box
          node.style.cssText=`left:${x/12.8}%;top:${y/7.2}%;width:${w/12.8}%;height:${h/7.2}%;border-color:var(--${hit})`
        }
      }
      node.hidden=true
      $('.jVideoShell').classList.toggle('lowLabel',(!!box&&box[1]<175)||(!trace.outside&&trace.corners.some(pt=>pt[1]<135)))
      $('#pitchHint').textContent=tilt===1?'试试向下调 5° →':'恢复原角度 10.7°'
      $('#pitchHint').dataset.tilt=tilt===1?'3':'1'
      $('#vClock').textContent='第 '+(n+1)+' 帧　'+time(n)+' s'
      key.alt='B 机位俯角 '+current.p.pitch+'°，第 20 帧的模拟取景'
      key.hidden=!poster
      film.hidden=poster
      wait.hidden=poster
      if(poster){
        key.src=shot(k+'.webp')
        showBox()
      }else{
        film.classList.add('seeking')
        const seek=()=>{
          if(film.readyState<1||n===19||k!==pitches[tilt])return
          const target=n/5+.055
          if(Math.abs(film.currentTime-target)<.01&&!film.seeking&&film.readyState>=2){film.onseeked();return}
          film.currentTime=target
        }
        film.onseeked=()=>{
          if(n===19||k!==pitches[tilt]||Math.abs(film.currentTime-(n/5+.055))>.05)return
          film.classList.remove('seeking');wait.hidden=true;showBox()
        }
        const unavailableMsg=()=>{wait.textContent='短片暂不可用，仍可读数据或回到第 20 帧。';wait.hidden=false}
        film.onloadedmetadata=seek
        film.onerror=()=>{unavailable=true;if(n!==19)unavailableMsg()}
        if(videoKey!==k){
          unavailable=false;videoKey=k;wait.textContent='正在调取这一帧…'
          film.preload='auto'
          film.src=shot(k+'.mp4');film.load()
        }else if(unavailable)unavailableMsg()
        else seek()
      }
      controls.value=n;controls.setAttribute('aria-valuetext','第 '+(n+1)+' 帧，'+tag(hit))
      $('#pitchStrip').innerHTML=strip(current,'m',n)
      $('#pitchLegend').innerHTML=legend(current)
      for(const b of root.querySelectorAll('[data-step]'))b.disabled=(n===0&&+b.dataset.step===-1)||(n===39&&+b.dataset.step===1)
      for(const b of root.querySelectorAll('[data-tilt]'))b.setAttribute('aria-pressed',+b.dataset.tilt===tilt)
      const crop=!detected?'':poster?`<img class="jCrop" alt="定位器从原图裁出的候选区域" src="${shot(k+'-crop.png')}">`:
        `<span class="jInputTile"><img style="left:${-100*(n%5)}%;top:${-100*Math.floor(n/5)}%" src="${shot(k+'-inputs.webp')}" alt="第 ${n+1} 帧模型裁出的原始像素"></span>`
      const diagnosis=poster&&tilt===1?'自行车的网格车筐':frameDescription(trace,detected,current.m[n]!==current.o[n])
      const read=(name,field)=>`<div><dt>${name}</dt><dd class="${marks(current,field)[n]}">${plate(current[field][n])}</dd></div>`
      $('#pickedFrame').innerHTML=`<div class="jCropRow"><div><span>第 ${n+1} 帧${box?' · 候选框 '+box[2]+' × '+box[3]+' px':''}</span><b>${diagnosis}</b></div>${crop}</div>
        <dl class="jReadings"><div><dt>预设车牌</dt><dd>${plate(current.p.plate)}</dd></div>${read('合成字符 MLP','m')}${read('原站 OCR','o')}</dl>`
      $('#recreateFrame').innerHTML=rerun(k,n,'三维复算这一帧')+rerun(k,n,'自由调角度','lab')
      const copy=tilt===1?'39 次误读里有 36 次，定位框和车牌投影完全错开。第 20 帧框住了车筐。再看第 26 帧，定位框回到了车牌上，只有原站 OCR 读对了。':
        tilt===3?'俯角从 10.7° 调到 15.7° 后，第 20 帧的候选框落到了车牌上。整段虽有 8 帧读对，却有 29 帧没读出。再往下调，也可能让车牌离开视野。':
        tilt===5?'镜头过低时，车牌很快离开画面。未读出与读错是两种不同的问题，都值得记下来。':
        '把角度调大并不会一直变好。比较整段的读对、读错和空帧数量，再判断哪个位置更合适。'
      const switcher=tilt===1?'<button data-inspect-frame="'+(n===25?19:25)+'" class="jGold">看第 '+(n===25?20:26)+' 帧 →</button>':'<button data-tilt="1" class="jOutline">回到原俯角</button>'
      $('#caseMeaning').innerHTML=next(current.p.pitch+'° · 读对 '+stats.hits+' / 40 帧'+(stats.lead?'，连续读对三帧后还剩 '+stats.lead+' 秒':''),copy,switcher+jump('decision','试试门岗决策',tilt===1?'jText':'jGold'))
      breakdown()
    }
    $('#pitchFrame').oninput=e=>{n=Number(e.target.value);focusFrame()}
    focusKey=focusFrame
    focusFrame()
    exitScreen=()=>{resetFigure();film.onseeked=film.onerror=film.onloadedmetadata=null;film.pause();film.removeAttribute('src');film.load();focusKey=null}
  }
  function weather(){
    const top=highest(gymCounts(gymIndex,gymWeather,gymMethod))
    const winners=pair.w.map(w=>highest(gymCounts(gymIndex,w,gymMethod)).join('、'))
    const special=pair===pairs[0]&&gymIndex===0&&gymMethod==='m'
    const headline=special?'名次换了，雨夜只差一帧。':pair.w.map((w,i)=>climate[w]+' '+winners[i]+' 最高').join('，')+'。'
    const desc=special?'场馆直道从 30 帧降到 25 帧，球场拐角从 28 帧降到 26 帧。换块车牌，排名还会一样吗？':
      '这一次使用 '+plate(gymPlate(gymIndex))+'。用同一批原始画面切换识别模型，或进入三维校园按这组参数重新计算。'
    root.innerHTML=siteTabs('weather')+title('案例 02　/　体育馆外的三处机位',pair.ask,
      pair===pairs[0]?'从晴天到雨夜，天黑了，也下雨了。换一组对照，把这两个变化分开看。':'保持同一辆车、同一段路和相同车速。每处机位拍 40 帧，换一块车牌看看结论是否稳定。')+
      `<div class="jMetaLine jGymOptions">
       <div class="jPairLine"><label>怎么比<select id="gymPair" aria-label="选择天气对照">${pairs.map(p=>`<option value="${p.id}" ${pair===p?'selected':''}>${p.name}</option>`).join('')}</select></label>
       <div class="jSwitch" role="group" aria-label="查看不同天气">${pair.w.map(w=>`<button data-climate="${w}" aria-pressed="${gymWeather===w}">${climate[w]}</button>`).join('')}</div></div>
       <div class="jGymLabels"><label>虚拟车牌<select id="gymPlate" aria-label="选择虚拟车牌">${ids.map((s,i)=>`<option value="${i}" ${i===gymIndex?'selected':''}>${plate(gymPlate(i))}</option>`).join('')}</select></label>
        <label>识别模型<select id="gymMethod" aria-label="选择回放模型"><option value="m" ${gymMethod==='m'?'selected':''}>合成字符 MLP</option><option value="o" ${gymMethod==='o'?'selected':''}>原站 OCR</option></select></label>
       </div></div>
      <div class="jChoices">${['E','F','G'].map((id,i)=>{
        const k=gymKey(gymIndex,id,gymWeather),run=examples[k],r=countRun(run,gymMethod),winner=top.includes('ABC'[i])
        const meter=w=>{const hits=countRun(examples[gymKey(gymIndex,id,w)],gymMethod).hits
          return `<div class="jBar ${w===gymWeather?'current':''}"><span>${climate[w]}</span><i><b style="width:${hits*2.5}%"></b></i><b>${hits}</b></div>`}
        return `<article class="jCameraCard ${winner?'best':''}"><div class="jWindow">${gymIndex?gymShot(gymIndex,i,gymWeather):pic(k,stations[id]+'的'+climate[gymWeather]+'画面')}<span class="jCamera">${'ABC'[i]}　/　${run.p.at} m</span>${winner?'<span class="jPick">'+(top.length>1?'并列最高':'本轮最高')+'</span>':''}</div>
          <div class="jSite"><h2>${stations[id]}</h2><b class="jScore">${r.hits}<small> / 40</small></b></div>
          <div class="jMeters">${pair.w.map(meter).join('')}${rerun(k,19,'复算这个机位')}</div></article>`}).join('')}</div>`+
      next(headline,desc,'<button class="jOutline" data-preset="1">进入六组联测 ↗</button>'+jump('timing','再看车速'))+
      gymStudy(gymIndex,gymWeather,gymMethod,pair)+
      info('机位均采用近侧立杆，按各处道路朝向瞄准来车，车速 10 km/h。雨天预设同时改变路面反光、亮度、雨丝和镜头水滴，夜间加入车灯与噪声。比较的是整组场景条件，不能把差异全部归给单个因素。')
    $('#gymPair').onchange=e=>{
      pair=pairs.find(p=>p.id===e.target.value)||pairs[0]
      if(!pair.w.includes(gymWeather))gymWeather=pair.w[0]
      weather();$('#gymPair').focus({preventScroll:true})
    }
    $('#gymPlate').onchange=e=>{gymIndex=Number(e.target.value);weather();$('#gymPlate').focus({preventScroll:true})}
    $('#gymMethod').onchange=e=>{gymMethod=e.target.value;weather();$('#gymMethod').focus({preventScroll:true})}
  }
  function timing(){
    const measures=['gate0fog','drive20fog','drive30fog']
    root.innerHTML=siteTabs('timing')+title('案例 03　/　观察时间','车开快一点，<em>门岗还能等多久？</em>','同一台东门正面摄像头，同一场模拟大雾。每秒取 5 帧，等到连续三帧读对，看看车离参考线还有几秒。')+
    `<div class="jSplit timeStudy">
      <div class="jPlayer"><div class="jWindow">${pic('gate0fog','大雾中的东门正面机位')}<span class="jCamera">东门　/　大雾</span></div>
      <div class="jPlayerControls"><div class="jMetaLine"><span>10 km/h · 第 13 帧</span><span>观察区间 13.25 m</span></div></div></div>
      <div class="jInspect jTimes"><div class="jRow jBetween"><h2>到参考线的剩余时间</h2>${legend()}</div>
      ${measures.map((key,i)=>{
        const v=examples[key],r=countRun(v)
        return `<button class="jTime" data-sample="${key}" data-frame="${r.first}" data-view="feed" aria-label="复算时速 ${v.p.speed} 公里的第 ${r.first+1} 帧">
          <span><strong>${v.p.speed}</strong> km/h</span><span>${strip(v,'m',r.first)}<small>第 ${r.first+1} 帧达成 · 共 ${r.length} 帧</small></span><b>${r.lead} s <small>↗</small></b></button>`}).join('')}
      <p>点击一行，在三维里复算首次连续读对三帧的时刻。白框标出达成时的最后一帧。</p></div></div>`+
      next('能读对，还得来得及。','在这组记录里，最快的车只留出 0.59 秒。真实门岗不知道答案，只能根据读数决定继续等待、放行还是交给人。',jump('decision','我来决定是否放行'))+
      info('这里的秒数是理想匀速下剩余的路程时间，不含推理耗时、驾驶员反应和抬杆时间。改变车速会改变采样位置及帧数。本实验没有模拟制动。')
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    const d=b.dataset
    if('share' in d){share();return}
    if(d.run){useOwn=d.run==='my';leave();exitScreen=decisions();scrollTo(0,0)}
    else if(d.vote){guess=d.vote;vote()}
    else if(d.sample==='custom'&&ownRun){
      explore('feed',{sample:ownRun.p,frame:Number(d.frame)||0,expected:ownRun.p.model==='campus'?ownRun.m:ownRun.o,from:'decision'})
    }
    else if('again' in d){guess='';vote();$('#jContent h1').focus({preventScroll:true});scrollTo(0,0)}
    else if(d.tilt!==undefined){tilt=+d.tilt;focusKey?.()}
    else if(d.inspectFrame!==undefined){n=Number(d.inspectFrame);focusKey?.();$('.jPlayer').scrollIntoView({block:'start'});$('#pitchFrame').focus({preventScroll:true})}
    else if(d.step!==undefined||'keyframe' in d){n='keyframe' in d?19:Math.max(0,Math.min(39,n+Number(d.step)));focusKey?.()}
    else if(d.climate){gymWeather=d.climate;weather();$('[data-climate="'+gymWeather+'"]').focus({preventScroll:true})}
    else if(d.paired){
      pair=pairs.find(p=>p.id===d.paired)
      gymWeather=pair.w[1]
      weather();scrollTo(0,0);$('#gymPair').focus({preventScroll:true})
    }
    else if(d.gymPlate!==undefined){gymIndex=Number(d.gymPlate);weather();scrollTo(0,0);$('#gymPlate').focus({preventScroll:true})}
    else if(d.preset!==undefined)explore('study',{preset:Number(d.preset),...(d.preset==='1'?{plate:gymPlate(gymIndex),model:gymMethod==='o'?'original':'campus',climates:pair.w}:{})})
    else if(d.sample&&Object.hasOwn(examples,d.sample)){
      const sample=examples[d.sample]
      const ocr=chapter==='weather'&&gymMethod==='o'
      explore(d.view||'feed',{sample:ocr?{...sample.p,model:'original'}:sample.p,frame:Math.max(0,Math.min(sample.m.length-1,Number(d.frame)||0)),expected:ocr?sample.o:sample.m,from:chapter})
    }
  })
  function show(name,args){
    leave()
    chapter=name
    if(args?.has('frame')&&name==='findings'){
      n=Math.min(39,Math.max(0,Math.trunc(Number(args.get('frame'))||20)-1))
      const i=pitches.findIndex(k=>examples[k].p.pitch===Number(args.get('angle')))
      tilt=i<0?1:i
    }
    if(args?.has('plate')&&name==='weather'){
      gymIndex=Math.min(7,Math.max(0,Math.trunc(Number(args.get('plate'))||1)-1))
      pair=pairs.find(p=>p.id===args.get('pair'))||pairs[0]
      gymWeather=pair.w.includes(args.get('weather'))?args.get('weather'):pair.w[0]
      gymMethod=args.get('model')==='o'?'o':'m'
    }
    $('#originStory').hidden=chapter!=='guide'
    if(chapter==='guide'&&!$('#originPoster img').getAttribute('src'))$('#originPoster img').src=shot('campus.webp')
    if(chapter==='guide')vote()
    if(chapter==='findings')analyze()
    if(chapter==='weather')weather()
    if(chapter==='timing')timing()
    if(chapter==='decision')exitScreen=decisions()
  }
  return {show,leave,addRun}
}
