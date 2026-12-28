import {examples,gateKeys as publicKeys} from './samples.js'
import {compare,policyNames,rules,resultName} from './policy.js'
import {$,climate,plate,legend,strip,rerun,download,saveNote,jump,shot,stations} from './evidence.js'

const keys=Object.keys(policyNames)
const visitor='苏E7K28L'
const ticket='苏E7K23L'
const statuses={pass:'放行',deny:'拦截',check:'转人工'}
const tone=o=>['falsePass','falseDeny'].includes(o)?'wrong':o==='check'?'wait':'good'
const fmt=n=>Number(n/5).toFixed(1)
const summary=r=>`误放 ${r.falsePass} 次，误拦 ${r.falseDeny} 次，转人工 ${r.check} 次，平均等待 ${r.mean.toFixed(2)} 秒。`
function marker(action){
  return `<svg class="jBarrier ${action}" aria-hidden="true" viewBox="0 0 96 70">
  <path d="M3 64H94" stroke="currentColor" opacity=".45"/><rect x="8" y="34" rx="4" width="15" height="30" fill="currentColor"/>
  <path d="M16 39H85" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
  <path d="M28 39H85" stroke="#0e1c23" stroke-width="8" stroke-dasharray="8 8"/>
  <circle cx="16" cy="39" r="3.2" fill="#0e1c23"/></svg>`
}
export function gateExperiment({notify,getGuess,sample=null}){
  const gateKeys=sample?['custom']:publicKeys
  const trials=sample?[sample]:gateKeys.map(k=>examples[k])
  const select=sample?0:gateKeys.indexOf('near1wet')
  const maxFrame=trials[0].m.length-1
  const label=sample?sample.name+' · '+climate[sample.p.weather]+' · '+sample.p.speed+' km/h · '+sample.p.width+' 像素宽':'东门正面 · 10 km/h · 四辆虚拟车，每辆分别在晴天、雨夜、大雾中通行一次'
  const total=trials.length
  let method='first',registered=true,until=maxFrame,defer=false,which=select,frame=0,note='',saved='',all,best,selected
  const settings=()=>({method,roster:sample?(registered?[sample.p.plate]:[]):registered?['苏E7K26L',ticket]:['苏E7K26L'],until,defer})
  function choices(){
    return `<div class="jConfig">
      <div class="jConfigBlock"><span>模拟通行名单</span><strong>${sample?plate(sample.p.plate):'苏E·7K26L'}</strong>
      <label><input type="checkbox" id="extraPlate" ${registered?'checked':''}>${sample?'登记这辆车':'也登记 苏E·7K23L'}</label></div>
      <div class="jConfigBlock"><label for="limitTime">最长等待 <output id="gateTime">${fmt(until)} 秒</output></label><input type="range" id="limitTime" min="0" max="${maxFrame}" step="1" value="${until}"><div class="jBetween jRow"><small>立刻</small><small>${fmt(maxFrame)} 秒</small></div></div>
      <div class="jConfigBlock"><span>读到名单外的号码时</span><div class="jSwitch" role="group" aria-label="名单外号码的处理方式"><button data-defer="0">拦截</button><button data-defer="1">转人工</button></div><small>到时仍无法判断，一律转人工。</small></div>
    </div>`
  }
  function tape(){
    const run=trials[which],id=gateKeys[which],r=best.rows[which]
    const scans=f=>`<div class="jTrack"><span>${f==='m'?'MLP':'OCR'}</span>${strip(run,f,frame,f==='m'||method==='agree'?r.indices:[])}<strong>${plate(run[f][frame])}</strong></div>`
    $('#gateStrip').innerHTML=scans('m')+scans('o')
    $('#gateFrame').value=frame
    $('#gateFrame').setAttribute('aria-valuetext','第 '+(frame+1)+' 帧，'+fmt(frame)+' 秒')
    $('#stamp').textContent='第 '+(frame+1)+' 帧 · '+fmt(frame)+' s'
    $('#gateLive').innerHTML=rerun(id,frame,'复算这一帧')
    $('#gatePrev').disabled=frame===0
    $('#gateNext').disabled=frame===run.m.length-1
  }
  function update(resetFrame=true){
    const options=settings()
    all=compare(trials,options)
    best=all.find(r=>r.method===method)
    selected=best.rows[which]
    if(resetFrame)frame=selected.index
    $('#gateTime').textContent=fmt(until)+' 秒'
    $('#limitTime').setAttribute('aria-valuetext',fmt(until)+' 秒')
    for(const button of document.querySelectorAll('[data-defer]'))button.setAttribute('aria-pressed',Number(button.dataset.defer)===Number(defer))
    $('#ruleHint').textContent=rules[method]
    for(const r of all){
      const card=$('[data-policy="'+r.method+'"]')
      card.setAttribute('aria-pressed',r.method===method)
      card.setAttribute('aria-label',policyNames[r.method]+'，'+summary(r))
      card.querySelector('.jFigures').innerHTML=`<span class="${r.falsePass?'wrong':''}"><b>${r.falsePass}</b>误放</span><span class="${r.falseDeny?'wrong':''}"><b>${r.falseDeny}</b>误拦</span><span class="${r.check?'wait':''}"><b>${r.check}</b>人工</span>`
      card.querySelector('small').textContent=sample?resultName[r.rows[0].outcome]+' · '+r.mean.toFixed(1)+' 秒':'平均等待 '+r.mean.toFixed(2)+' 秒'
    }
    const reg=best.rows.filter(d=>d.registered).length
    $('#decisionCount').textContent=sample?'本机计算 · '+sample.m.length+' 帧':'登记 '+reg+' 次 · 未登记 '+(total-reg)+' 次'
    const run=trials[which],res=selected
    const err=res.outcome==='falsePass'||res.outcome==='falseDeny'
    const detail=res.picked?'系统采用 '+plate(res.picked)+'，'+res.reason+'。':res.reason+'。'
    const msg=err?'模型把这辆车读成了另一个号码。':res.action==='check'?'人工结果未知，本次未计入误放或误拦。':res.picked!==run.p.plate?'这次判断碰巧正确，读出的号码仍有误。':'读出的号码与车牌一致。'
    $('#passage').value=which
    $('#verdict').innerHTML=`<div class="jVerdict ${tone(res.outcome)}">${marker(res.action)}<div><span>第 ${res.index+1} 帧 · ${fmt(res.index)} 秒</span><strong>${statuses[res.action]} <small>${resultName[res.outcome]}</small></strong></div></div>
      <p>真实设定为 <b>${plate(run.p.plate)}</b>，${res.registered?'已登记':'未登记'}。${detail}${msg}</p>`
    $('#rosterBody').innerHTML=best.rows.map((d,i)=>{
      const p=trials[i].p
      return `<tr><th scope="row"><button data-pass="${i}" aria-label="查看${plate(p.plate)}，${climate[p.weather]}">${plate(p.plate)} ↗</button></th><td>${climate[p.weather]}</td><td>${d.registered?'已登记':'未登记'}</td><td>${d.picked?plate(d.picked):'—'}</td><td>${fmt(d.index)} s</td><td class="${tone(d.outcome)}">${resultName[d.outcome]}</td></tr>`
    }).join('')
    $('#policyExplain').textContent=sample?(registered?'当前只登记了这辆车。如果系统识别出其他号码，会怎样处理？':'名单为空。即使读对车牌，系统也不会自动放行。'):(!registered?'取消 23L 的登记后，28L 第一次被误读成 23L，两个号码都不在名单内。':method==='first'?'看雨夜的 28L。第一个号码读成了 23L，刚好在模拟名单里。':'换一种判断规则后，再看同一辆 28L 在雨夜如何处理。')+' '+(defer?'名单外的号码交给人，复核次数也要一起看。':'')
    $('#keepThought').disabled=false
    $('#savedThought').textContent=''
    tape()
  }
  function pack(){
    return {
      场景:'三维模拟 · '+label,
      说明:(sample?'本机双模型复算，单次模拟，不能推断真实通行风险。':'用于讨论的相似号码压力测试，样本按误读现象选取，不能估算现实差错率。')+'每秒采样 5 帧，从第 0 秒计时。数组下标从 0 起。',
      规则:policyNames[method],登记名单:settings().roster,最多等待秒数:until/5,名单外:defer?'转人工':'拦截',预判:getGuess()?stations[getGuess()]:'未预判',
      我的判断:note.trim(),
      各策略:all.map(r=>({策略:policyNames[r.method],算法:rules[r.method],统计:summary(r),记录:r.rows.map((s,i)=>({样本:gateKeys[i],实际号码:trials[i].p.plate,气候:climate[trials[i].p.weather],采用号码:s.picked,采样下标:s.index,依据:s.indices,结果:resultName[s.outcome]}))})),
      输入:gateKeys.map((k,i)=>({key:k,parameters:trials[i].p,mlp:trials[i].m,ocr:trials[i].o}))
    }
  }
  function save(){
    const content=note.trim()
    if(!content){$('#gateNote').focus();$('#savedThought').textContent='先写下自己选择这条规则的理由。';return}
    const text=['【'+(sample?label:'东门')+' · 模拟门岗决策】',getGuess()?'北岸弯道的预判是 '+stations[getGuess()]+'。':'',`选择「${policyNames[method]}」，最多等待 ${fmt(until)} 秒，名单外${defer?'转人工':'拦截'}。登记号码为 ${settings().roster.join('、')||'空'}。`,
      total+' 次模拟通行中，'+summary(best),'我的判断　'+content].filter(Boolean).join('\n')
    const err=saved===text?'':saveNote(text)
    $('#savedThought').textContent=err||'已追加到本机「我的研究」手记。'
    if(!err){saved=text;$('#keepThought').disabled=true;notify('已保存到本机手记。')}
  }
  return function mount(root){
    root.innerHTML=`<div class="jIntro gateIntro"><div class="jKicker"><i></i>${sample?'本机双模型复算':'东门'}　/　放行规则实验</div>
      <h1 tabindex="-1">读到了号码，<em>就能抬杆吗？</em></h1>
      <p>${sample?label+'。把这一趟的逐帧读数交给四种规则。校内机位按假设的门岗推演。':'东门正面机位，4 辆虚拟车，晴天、雨夜和大雾各来一次。把同样的 12 次通行交给四种规则，看误放、误拦和等待时间怎么变。'}</p></div>
      ${choices()}
      <div class="jMetaLine"><strong>选一种规则，看每次放行的依据</strong><span id="decisionCount"></span></div>
      <div class="jPolicies" role="group" aria-label="比较四种规则">${keys.map((k,i)=>`<button data-policy="${k}"><span class="jRule"><i>0${i+1}</i>${policyNames[k]}</span><span class="jFigures"></span><small></small></button>`).join('')}</div>
      <div class="jHint"><strong id="ruleHint"></strong><span id="policyExplain"></span></div>
      <section class="jGatePanel" id="inspectRun">
        <div class="jProof"><div class="jRow jBetween"><h2>单次回放</h2><select id="passage" aria-label="选择一条通行记录">${trials.map(({p},i)=>`<option value="${i}">${plate(p.plate)} · ${climate[p.weather]}</option>`).join('')}</select></div>
        <div id="verdict" role="status"></div></div>
        <div class="jProof jTape">
          <div class="jRow jBetween"><b id="stamp"></b>${legend()}</div>
          <div id="gateStrip"></div>
          <div class="jRow gateStep"><button id="gatePrev" aria-label="上一帧">‹</button><input id="gateFrame" type="range" min="0" max="${maxFrame}" step="1" aria-label="回看这一帧"><button id="gateNext" aria-label="下一帧">›</button></div>
          <div class="jRow jBetween"><button id="jumpTrigger" class="jText">回到决策帧</button><span id="gateLive"></span></div>
          <small>白框是查看的帧，黄线标记决策依据。色带用预设车牌事后核对。</small>
        </div>
      </section>
      <details class="jLedger"><summary>展开 ${total} 次通行明细</summary><div class="jScroll" tabindex="0" aria-label="可横向滚动的通行结果">
        <table><thead><tr><th>预设车牌</th><th>天气</th><th>名单</th><th>采用号码</th><th>等待</th><th>结果</th></tr></thead><tbody id="rosterBody"></tbody></table></div>
      </details>
      <div class="jCaveat">${sample?'<h2>这趟车能说明什么？</h2><p>四种规则使用相同的机位、天气和行驶过程。这是单次三维模拟，刷新页面会清除这组临时读数，下载本次结果可以留下记录。</p>':`<h2>为什么选这组车牌？</h2><p>雨夜的第一帧，虚拟车牌 ${plate(visitor)} 被 MLP 读成了 ${plate(ticket)}。把这个相近的号码放进模拟名单，能检验一次误读会不会变成误放。这是刻意挑选的压力测试，不能直接推算真实门岗的风险。</p>
      <div class="jFlow"><img src="${shot('near1wet-crop.png')}" loading="lazy" width="152" height="48" alt="雨夜第一帧的实际裁剪，预设号码为苏E7K28L"><span>预设 <b>${plate(visitor)}</b></span><span>MLP <b>${plate(ticket)}</b></span><button class="jText" data-pass="${select}">查看这条记录 ↑</button></div>
      `}<p>本页只用规则和两条读数序列决策。完整号码按一个汉字、一个字母和五个字母或数字筛选，字母不含 I、O。真值用来事后统计。误放指放行未登记车辆，误拦指拦下已登记车辆。等待时间从首帧算到作出决定或转人工，平均值包含全部通行，不计人工和计算耗时。</p></div>
      <div class="jThought"><div><h2>轮到你来定规则</h2><p>哪种错误更难接受？愿意多等几秒？你的判断只会写进这台设备上的手记。</p></div>
        <textarea id="gateNote" rows="3" maxlength="1800" placeholder="我会选择……因为在……这次通行里，我看到……" aria-label="写下我的判断"></textarea>
        <div class="jAction"><button class="jGold" id="keepThought">写入我的研究</button><button class="jOutline" id="downloadGate">下载本次结果 ↓</button><button class="jText" data-live="notes">查看手记 ↗</button></div><span id="savedThought" role="status"></span></div>
      <div class="jExtras">${jump('guide','重新看选址','jText')}${jump('findings','追查识别错误','jText')}<button class="jText" data-live="lab">自由布设摄像头 ↗</button></div>`
    $('#gateNote').value=note
    $('#gateNote').oninput=e=>{note=e.target.value;$('#keepThought').disabled=false;$('#savedThought').textContent=''}
    $('#keepThought').onclick=save
    $('#downloadGate').onclick=()=>download((sample?'我的机位':'东门')+'-模拟放行决策',pack())
    $('#extraPlate').onchange=e=>{registered=e.target.checked;update()}
    $('#limitTime').oninput=e=>{until=Number(e.target.value);update()}
    $('#passage').onchange=e=>{which=Number(e.target.value);update()}
    $('#gateFrame').oninput=e=>{frame=Number(e.target.value);tape()}
    $('#gatePrev').onclick=()=>{frame=Math.max(0,frame-1);tape()}
    $('#gateNext').onclick=()=>{frame=Math.min(maxFrame,frame+1);tape()}
    $('#jumpTrigger').onclick=()=>{frame=selected.index;tape()}
    function onClick(e){
      const el=e.target.closest('button')
      if(!el)return
      if(el.dataset.policy){method=el.dataset.policy;update()}
      else if(el.dataset.defer!==undefined){defer=!!Number(el.dataset.defer);update()}
      else if(el.dataset.pass!==undefined){
        which=Number(el.dataset.pass);update()
        $('#inspectRun').scrollIntoView({block:'center'});$('#passage').focus({preventScroll:true})
      }
    }
    root.addEventListener('click',onClick)
    update()
    return ()=>root.removeEventListener('click',onClick)
  }
}
