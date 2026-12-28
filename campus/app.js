import {createScene,rigs,base,weatherNames,coords,frameT,steps,endX,lane,startX,housing,nameOf,variant} from './scene.js'
import {prepare,recognize} from './vision/index.js'
import {panels} from './panels.js'
import {openCompare} from './compare.js'
import {roads,roadList,university,nearestRoad,projectRoad,aim,setup,interval,landmark,chainage,kit,clamp,sidings} from './network.js'
import {overlay} from './mounts.js'
import {atlas} from './atlas.js'
import {makeTour,storeCams} from './tour.js'
import {makeStudy} from './study.js'
import {remaining} from './policy.js'
import {twoFingers} from './gestures.js'

export async function startCampus(intro,progress,openGate){
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)]
const html=(q,t)=>{$(q).innerHTML=t}, show=(q,x)=>{$(q).hidden=!x}, set=(q,t)=>{$(q).textContent=t}
const ico=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>'
const app=$('#app'),film=$('#frame'),bird=$('#bird')
const modelName={campus:'合成字符 MLP',original:'原站 OCR'}
const viewName=value=>landmark(value)+' · '+nameOf(value)
const toPlate=x=>x?(x.length===7?x.slice(0,2)+'·'+x.slice(2):x):'—'
const camNo=id=>'0'+(id+1)
const waitFrame=()=>new Promise(r=>requestAnimationFrame(r))
let noteTimer
function toast(t){clearTimeout(noteTimer);set('#notice',t);show('#notice',true);noteTimer=setTimeout(()=>show('#notice',false),3700)}
const sim=await createScene(bird,film,progress)
const book=storeCams()
let p={...setup('northbound',86),plate:'苏E7K26L',speed:10,width:1280,weather:'day',model:'campus'}
let placements=[0,1,2].map(i=>variant(p,i)),sector='east',spot=1
const conditions=()=>({plate:p.plate,speed:p.speed,width:p.width,weather:p.weather,model:p.model})
const previewN=(v)=>Math.round((v.road?12.5:7.67)*18/v.speed)
let page='home',n=14,playing=false,serial=0,tick,paintTick,revision=0,rows=[],lastRes=null
let gateBusy=false,sourceCase=null
const names={home:'校园全景',tour:'跟车巡游',lab:'部署实验室',feed:'车牌识别',study:'选址对比',model:'模型研究',notes:'我的研究'}
const leads={study:'同一辆车，三处机位，两种天气',model:'同一张车牌，两种识别方法',notes:'仅保存在这台设备的当前浏览器'}
const researchView=view=>Object.hasOwn(leads,view)
let lastScene='home',readingHistory=false,firstView=true,scenePosition=null
const routeFromURL=()=>Object.hasOwn(names,location.hash.slice(1))?location.hash.slice(1):'home'
function routeLabel(view){
  document.title='下一辆，请进！ · '+(view==='home'?'苏州大学未来校区':names[view])
  if(!readingHistory){
    const same=location.hash==='#'+view||(!location.hash&&view==='home')
    if(firstView||!same){
      const next=!location.hash&&view==='home'?location.href:'#'+view
      try{history[firstView?'replaceState':'pushState']({view},'',next)}catch{location.hash=view}
    }
  }
  firstView=false
}
const histories=new Map()
const settingsKey=()=>JSON.stringify({...kit(p),...conditions()})
function getRows(){
  const key=settingsKey()
  if(!histories.has(key)){
    if(histories.size>48)histories.delete(histories.keys().next().value)
    histories.set(key,Array(steps(p)+1).fill(null))
  }
  rows=histories.get(key)
}
function isGood(row){return row?.status==='ok'}
function stats(data=rows){
  const count=data.filter(Boolean).length,hits=data.filter(isGood).length
  const k=data.findIndex((v,i)=>i>1&&isGood(v)&&isGood(data[i-1])&&isGood(data[i-2]))
  return {count,hits,k,lead:k<0?'尚未达成':remaining(frameT(p),k)+' 秒'}
}
function controls(){
  const max=steps(p)
  $('#scrub').max=max;$('#scrub').value=n
  $('#stepL').disabled=n===0;$('#stepR').disabled=n===max
  set('#duration',(n/5).toFixed(1)+' / '+(max/5).toFixed(1)+' s')
  set('#filmTime','T + '+(n/5).toFixed(2)+' s')
  html('#cells',rows.map((v,i)=>'<i class="'+(v?.status||'empty')+'" title="'+i+'"></i>').join(''))
  const {count,hits,lead}=stats()
  set('#hits',hits+' / '+count+' 帧')
  set('#count','已分析 '+count+' / '+rows.length+' 帧')
  set('#lead',lead)
  $('#progress i').style.width=count/rows.length*100+'%'
  $('#saveTrial').disabled=count!==rows.length
  $('#analyze').disabled=playing
  set('#analyze',count===rows.length?'重新分析行程':'分析完整行程')
  html('#play',ico(playing?'pause':n===max?'rot':'triangle'))
  $('#play').setAttribute('aria-label',playing?'暂停':n===max?'重播':'播放')
}
const readings={ok:['读对','#68e6b0'],miss:['读错','#ffbc51'],none:['未读出','#f27271']}
function drawCompactFeed(r){
  if(page!=='lab'||!$('#miniFeed').offsetWidth)return
  const canvas=$('#miniFilm'),ctx=canvas.getContext('2d')
  ctx.drawImage(film,0,0,canvas.width,canvas.height)
  const color=r?readings[r.status][1]:'#bfccd4'
  if(r?.box){
    const [x,y,w,h]=r.box,scale=canvas.width/film.width
    ctx.strokeStyle=color;ctx.lineWidth=2
    ctx.strokeRect((x-4)*scale,(y-4)*scale,(w+8)*scale,(h+8)*scale)
  }
  set('#miniRead',r?readings[r.status][0]+(r.text?' '+toPlate(r.text):''):'正在读图…')
  $('#miniRead').style.color=color
}
function result(r){
  lastRes=r
  const linked=sourceCase?.key===settingsKey()&&page==='feed'
  show('#publicFrame',linked)
  if(linked){
    const expected=sourceCase.expected[n]||''
    const msg=!r?'正在本机复算…':expected===(r.text||'')?'本机读数一致。':'本机读数不同，设备渲染和材质精度可能改变识别。'
    set('#publicFrame span','第 '+(n+1)+' 帧 · 回放记录为'+(expected?toPlate(expected):'未读出')+'。'+msg)
    $('#publicFrame button').dataset.trip=sourceCase.from
  }
  set('#boxWidth',r?.box?Math.round(r.box[2])+' px':'—')
  if(page==='lab'){
    drawCompactFeed(r)
    set('#labResult',r?readings[r.status][0]+(r.text?'  '+toPlate(r.text):'')+(r.box?' · '+Math.round(r.box[2])+' px':''):'识别中')
    $('#labResult').style.color=r?readings[r.status][1]:'#d4e0e9'
  }
  show('#box',!!r?.box)
  if(r?.box){
    const [x,y,w,h]=r.box
    const toP=(px,L)=>px/L*100+'%'
    Object.assign($('#box').style,{left:toP(x-4,film.width),top:toP(y-4,film.height),width:toP(w+8,film.width),height:toP(h+8,film.height),borderColor:readings[r.status][1]})
  }
  show('#crop',!!r?.crop);show('#noCrop',!r?.crop)
  if(r?.crop){
    const c=$('#crop'),ctx=c.getContext('2d')
    ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(r.crop,0,0,c.width,c.height)
  }else set('#noCrop',r?'未定位到蓝色车牌':'正在分析画面…')
  set('#prediction',toPlate(r?.text));set('#status',r?readings[r.status][0]:'识别中')
  $('#status').style.color=r?readings[r.status][1]:'#bbcad4'
}
async function renderFrame(){
  if(researchView(page))return
  const id=++revision
  if(page!=='feed')drawOverview()
  const measured=sim.camera(p,n)
  set('#sightDistance',measured.distance.toFixed(1)+' m')
  set('#incidence',measured.oblique.toFixed(1)+'°')
  if(page!=='feed'&&page!=='lab'){controls();return}
  const j=n
  if(!rows[j]){
    result(null);controls()
    try{
      await prepare(p.model)
      if(id!==revision)return
      const data=await recognize(film,{model:p.model})
      if(id!==revision)return
      data.status=!data.text?'none':data.text===p.plate?'ok':'miss'
      rows[j]=data
      if(page==='lab'&&p.road&&$('#pins .mount')){
        $('#pins .mount').outerHTML=overlay(sim,p,n,rows)
      }
    }catch(err){
      if(id!==revision)return
      stop();set('#status','模型不可用');set('#noCrop','加载失败，请重试')
      toast(err.message);console.error(err);return
    }
  }
  result(rows[j]);controls()
}
function queued(){
  if(paintTick)cancelAnimationFrame(paintTick)
  paintTick=requestAnimationFrame(()=>{paintTick=null;renderFrame()})
}
function stop(){
  if(gateBusy){gateBusy=false;set('#gateMeasure','用这个机位测放行 ↗');set('#feedback','已暂停双模型计算，原有单帧记录仍可查看。')}
  playing=false;serial++;clearTimeout(tick)
  if(paintTick){cancelAnimationFrame(paintTick);paintTick=null}
  controls()
}
function play(scan=false){
  stop()
  const id=serial
  if(scan){rows.fill(null);n=0}
  else if(n>=steps(p))n=0
  playing=true;controls()
  async function forward(){
    const time=performance.now()
    await renderFrame()
    if(serial!==id)return
    if(n===steps(p)){
      stop()
      if(page==='feed'&&rows.every(Boolean))set('#feedback','行程结束。拖动时间轴核对每一帧，或保存后换个机位，比较同一路段的表现。')
      return
    }
    tick=setTimeout(()=>{n++;forward()},Math.max(0,200-(performance.now()-time)))
  }
  forward()
}
function seek(to){
  stop();n=Math.min(steps(p),Math.max(0,to));queued()
}
async function gateRun(){
  if(gateBusy){stop();return}
  stop()
  const token=serial,config={...p},run={p:config,t:frameT(config),name:viewName(config),m:[],o:[]}
  gateBusy=true;playing=true;controls()
  set('#gateMeasure','取消计算 · 准备中')
  set('#feedback','正在准备两个模型。首次使用原站 OCR 需要加载推理文件，可以随时取消。')
  try{
    await Promise.all([prepare('campus'),prepare('original')])
    const other=config.model==='original'?'campus':'original'
    for(let j=0;j<=steps(config);j++){
      if(token!==serial)return
      n=j
      await renderFrame()
      if(token!==serial)return
      const second=await recognize(film,{model:other})
      if(token!==serial)return
      run.m.push((config.model==='campus'?rows[j]:second).text||'')
      run.o.push((config.model==='original'?rows[j]:second).text||'')
      set('#gateMeasure','取消计算 · '+(j+1)+' / '+rows.length)
      set('#feedback','正在对同一帧运行 MLP 和 OCR。推理后可比较四条放行规则。')
      await waitFrame()
    }
    if(token!==serial)return
    stop()
    set('#feedback','双模型计算完成。打开「门岗决策」可以查看这次机位的结果。')
    openGate(run)
  }catch(err){
    if(token!==serial)return
    stop()
    set('#feedback','暂时无法完成双模型计算。请检查网络，或进入门岗决策查看公开样本。')
    toast('这次计算未完成。原有实验不会丢失。')
    console.warn(err)
  }
}
function hydrate(){
  getRows()
  n=Math.min(n,steps(p))
  set('#cameraName','CAM '+camNo(p.id));set('#thumbLabel',landmark(p)+' · '+nameOf(p))
  set('#currentRoad',p.road?roads[p.road].name:'东门入口')
  set('#roadTitle',landmark(p))
  set('#clipName',p.road?landmark(p)+' · '+(p.rev?'反向':'正向')+Math.round(chainage(roads[p.road],p.at,p.rev))+' m':'东门入校车道')
  for(const q of ['#reverse','#cruiseLink','#rigActions'])show(q,!!p.road)
  set('#otherCams','我的机位 · '+book.list().length)
  if(p.road)html('#pinHere',ico('save')+(book.exists(p)?'更新机位':'保存机位'))
  set('#weatherBtn span',weatherNames[p.weather])
  set('#truth',toPlate(p.plate));set('#environment',weatherNames[p.weather]+' · '+p.speed+' km/h · '+p.width*9/16+'p')
  set('#algo',modelName[p.model]+' ›');set('#modelBtn',modelName[p.model]+' ›')
  set('#shuffle',toPlate(p.plate)+'  ↻')
  set('#feedback','正对车牌为 0°，框宽来自蓝色区域检测。每秒采样 5 帧，余时从连续读对的第 3 帧算到'+(p.road?'机位前 2 米':'红棚前')+'。')
  $('#speed').value=p.speed;$('#resolution').value=p.width
  for(const btn of all('[data-weather]'))btn.setAttribute('aria-pressed',btn.dataset.weather===p.weather)
  for(const btn of all('[data-id]')){
    const i=+btn.dataset.id
    btn.setAttribute('aria-pressed',i===p.id)
    btn.title=housing(p)[i].name
    btn.textContent=(btn.closest('#camSwitch')?camNo(i)+' ':'')+(p.road?sidings:['正面','侧面','高位'])[i]
  }
  for(const btn of all('[data-sector]'))btn.setAttribute('aria-pressed',btn.dataset.sector===sector)
  controls()
}
function change(values){
  if(page==='tour'){
    Object.assign(p,values);set('#weatherBtn span',weatherNames[p.weather])
    for(const btn of all('[data-weather]'))btn.setAttribute('aria-pressed',btn.dataset.weather===p.weather)
    trip.update(values);return
  }
  stop();revision++
  if(values.speed)n=Math.round(n*p.speed/values.speed)
  Object.assign(p,values)
  hydrate();queued()
}
function choose(i){
  const fit=sim.clearance.fit(placements[i])
  if(!fit.config){toast('此侧与其他车道重叠，请先沿路移动或换一侧。');return false}
  if(fit.obstacle){
    toast('已沿路微调，避开'+fit.obstacle)
    Object.assign(fit.config,aim(fit.config))
  }
  placements[i]=kit(fit.config)
  change(placements[i]);rigControls()
  return true
}
// Decide how to reach a clicked position. Keep 24 m of approach and
// 5 m of body clearance, switching direction at road ends when necessary.
function resolve(q){
  let config,why=''
  if(!q.road){
    config=q.exact?kit(q):base(0)
  }else{
    const r=roads[q.road],at=q.at??r.anchor
    let rev=q.rev??(at<29)
    if(!q.resetAim&&(rev?at>r.length-29:at<29))rev=!rev
    config=q.exact?kit(q):setup(r.key,at,q.id??0,rev)
    if(Math.abs(config.at-at)>.1)why=r.entry&&at<35?'此处为门岗，普通立杆移至门内。红棚机位请选「东门入口」。':'已预留完整的来车距离，起点附近可调头查看。'
    let v=sim.clearance.fit(config)
    if(!v.config&&!q.exact&&q.id===undefined){
      const alt=sim.clearance.fit(setup(r.key,at,1,rev))
      if(alt.config){
        why='近侧遇到'+v.obstacle+'，改为对侧路肩。'
        v=alt
      }
    }
    if(!v.config)return {p:null,message:'这侧紧邻路口或已有建筑，试试相邻位置或另一侧。'}
    if(v.obstacle){
      why+='已避开'+v.obstacle+'，沿路调整 '+Math.abs(config.at-v.config.at).toFixed(1)+' 米。'
      Object.assign(v.config,aim(v.config))
    }
    config=v.config
  }
  return {p:{...conditions(),...config},message:why}
}
function remember(config){
  p={...config}
  sector=roads[p.road]?.west?'west':'east'
  placements=[0,1,2].map(i=>variant(p,i))
  placements[p.id]=kit(p)
}
function adopt(config,frame,view='feed'){
  remember(config)
  n=frame;go(view)
}
function setRoad(q,view='lab',fromStart=false){
  const {p:next,message}=resolve(q)
  if(message)toast(message)
  if(!next)return
  remember(next);n=previewN(p)
  go(view,false,fromStart)
}
const trip=makeTour({sim,book,film,switchRoute:setRoad,adopt,notify:toast})
const plan=atlas({sim,context:()=>page==='tour'?trip.current():p,
  setRoad:(q,view)=>{remember(q);n=previewN(p);go(view,false,view==='tour'&&roads[p.road]?.entry&&!p.rev)},resolve,saved:book.list,remove:book.remove,toast})
function pop(type){
  stop()
  if(page==='tour')trip.pause()
  plan(type==='saved')
}
$('#drawer').addEventListener('close',()=>{
  if(page==='tour')trip.redraw()
  else if(page==='lab')hydrate()
})
function go(view,auto=false,fromStart=false,group=null,resetCase=false){
  const reading=researchView(view),previous=page
  const resumeTour=researchView(previous)&&view==='tour'&&trip.active()&&!group
  const resumeScene=researchView(previous)&&view===lastScene&&scenePosition?.key===settingsKey()
  if(reading&&previous===view&&!resetCase){scrollTo(0,0);return}
  stop();revision++
  if(reading&&!researchView(previous)){
    lastScene=previous
    scenePosition=firstView?null:{key:settingsKey(),scroll:scrollY,side:$('#side').scrollTop}
    if(previous==='tour'){
      trip.pause();remember(trip.current());n=trip.experimentFrame().n
    }
  }
  if(!reading&&!resumeTour&&trip.active())trip.exit()
  if(!reading||view==='study')pan.clearFrame()
  if(view==='tour'&&!p.road&&!resumeTour){remember({...conditions(),...setup('northbound',86)});fromStart=true}
  page=view;app.dataset.view=view;$('#forecast').hidden=true;$('#weatherBtn').setAttribute('aria-expanded',false)
  routeLabel(view)
  document.body.classList.toggle('onResearch',reading)
  app.classList.toggle('withPage',reading)
  show('#stage',!reading);show('#research',reading)
  show('#returnScene',reading);show('#weatherBtn',!reading)
  $('#pageTools').replaceChildren();$('#pageBody').replaceChildren()
  const lab=view==='lab',home=view==='home',feed=view==='feed',tour=view==='tour'
  for(const q of ['#side','#track'])show(q,lab||feed)
  for(const q of ['#feedBar','#toLab','#readout'])show(q,feed)
  for(const q of ['#rig','#labSettings','#routeBar'])show(q,lab)
  show('#zone',home);show('#tour',tour)
  for(const btn of all('header nav [data-route]'))btn.setAttribute('aria-current',btn.dataset.route===(feed?'lab':view)?'page':'false')
  if(lab){$('.previewSlot').append($('#film'));rigControls()}else $('#stage').append($('#film'))
  if(reading){
    $('#research').className=view
    set('#pageHeading',names[view]);set('#pageLead',leads[view])
    set('#returnScene span','返回'+names[lastScene])
    if(view==='study')study(p,resetCase)
    else pan.open(view)
    scrollTo(0,0)
    $('#pageHeading').focus({preventScroll:true})
    return
  }
  if(home&&!resumeScene){n=previewN(p);sim.reset(p,'wide')}
  if(lab&&!resumeScene)sim.reset(p)
  if(auto)n=0
  hydrate()
  if(!home)$('#side').scrollTop=resumeScene?scenePosition.side:0
  scrollTo(0,resumeScene?scenePosition.scroll:0)
  if(tour){
    html('#pins','')
    if(resumeTour)trip.redraw()
    else trip.open(p,fromStart,group)
    return
  }
  if(auto)play(true);else renderFrame()
}
const pan=panels({film,sim,toast,prepare,recognize,modelName,weatherNames,viewName,toPlate,navigate:view=>go(view),context:()=>({page,p:{...p},n,rows,stats:stats(),res:lastRes,
  liveLabel:trip.active()?trip.experimentFrame().label:''}),
  generate:(plate)=>{
    const pick=choices=>choices[Math.floor(Math.random()*choices.length)]
    const r=pick(roadList)
    const station=setup(r.key,30+Math.random()*(r.length-34),pick([0,1,2]))
    const sample={...conditions(),...(sim.clearance.fit(station).config||setup('northbound',86)),speed:10,width:1280,weather:pick(Object.keys(weatherNames)),plate}
    const j=pick([8,12,15,18,22,25,27]),image=document.createElement('canvas')
    sim.camera(sample,j,image)
    return {p:sample,n:j,source:image,truth:sim.plateOutline(image)}
  },
  useModel:model=>{if(trip.active())trip.experiment(model);else adopt({...p,model},n)},
  restore:(config,frame)=>adopt(config,frame),
  randomPlate:()=>{const chars='ABCDEFGHJKLMNPQRSTUVWXYZ',pick=s=>s[Math.floor(Math.random()*s.length)]
    return pick('苏沪浙京粤皖')+pick(chars)+pick('123456789')+pick(chars)+pick('0123456789')+pick('0123456789')+pick(chars)}
})
const study=makeStudy({sim,book,adopt,save:pan.saveMany,modelName,inspectFrame:pan.inspectFrame,showNotes:()=>go('notes'),follow:group=>{
  remember(group[0].p);n=previewN(p);go('tour',false,false,group)
}})
function navigate(view,resetCase=false){
  if(!researchView(view)){
    if(page==='tour')remember(trip.current())
    if(!researchView(page)&&view!=='feed')n=previewN(p)
  }
  go(view,false,page==='home'&&view==='tour',null,resetCase)
}
for(const b of all('[data-route]'))b.onclick=()=>navigate(b.dataset.route,b.id==='bendTest')
$('#returnScene').onclick=()=>navigate(lastScene)
for(const b of all('[data-map]'))b.onclick=()=>pop('map')
for(const b of all('[data-sector]'))b.onclick=()=>{
  const west=b.dataset.sector==='west'
  setRoad({road:west?'court':'northbound'},'home')
  spot=west?12:1
}
$('#otherCams').onclick=()=>pop('saved')
$('#reverse').onclick=()=>setRoad({road:p.road,at:p.at,id:p.id,rev:!p.rev,resetAim:true})
$('#cruiseLink').onclick=()=>go('tour')
$('#saveTrial').onclick=()=>{stop();pan.save()}
$('#runTrial').onclick=()=>go('feed',true)
$('#drive').onclick=()=>go('tour',false,true)
$('#leave').onclick=()=>go('home')
$('#toLab').onclick=()=>go('lab')
$('#film').onclick=()=>{if(page==='tour')trip.experiment();else if(page!=='feed')go('feed')}
$('#miniFeed').onclick=()=>go('feed')
$('#play').onclick=()=>playing?stop():play()
$('#analyze').onclick=()=>play(true)
$('#gateMeasure').onclick=gateRun
$('#stepL').onclick=()=>seek(n-1);$('#stepR').onclick=()=>seek(n+1)
$('#scrub').oninput=e=>seek(+e.target.value)
$('#speed').onchange=e=>change({speed:+e.target.value})
$('#resolution').onchange=e=>change({width:+e.target.value})
$('#shuffle').onclick=()=>change({plate:pan.randomPlate()})
for(const b of all('[data-compare]'))b.onclick=()=>{
  stop()
  openCompare(sim,{...p},n,(config,frame)=>{
    adopt(config,frame,'lab')
  },book.list(),pan.savePair)
}
function browse(dir){
  const index=university.findIndex(u=>u.name===landmark(p)||(!p.road&&!u.road))
  spot=((index>=0?index:spot)+dir+university.length)%university.length
  setRoad(university[spot],'home')
}
$('#prev').onclick=()=>browse(-1)
$('#next').onclick=()=>browse(1)
for(const q of ['#forecast','#weatherLab']){
  html(q,Object.entries(weatherNames).map(([k,name])=>'<button data-weather="'+k+'">'+name+'</button>').join(''))
}
for(const btn of all('[data-weather]'))btn.onclick=()=>change({weather:btn.dataset.weather})
$('#weatherBtn').onclick=()=>{$('#forecast').hidden=!$('#forecast').hidden;$('#weatherBtn').setAttribute('aria-expanded',!$('#forecast').hidden)}
document.addEventListener('click',e=>{if(!e.target.closest('#weatherBtn')){$('#forecast').hidden=true;$('#weatherBtn').setAttribute('aria-expanded',false)}})
$('#full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{toast('浏览器当前不允许全屏')}
}
for(const q of ['#rigPresets','#camSwitch']){
  html(q,rigs.map((r,i)=>'<button data-id="'+i+'" title="'+r.name+'">'+(q==='#rigPresets'?['正面','侧面','高位'][i]:camNo(i)+' '+['正面','侧面','高位'][i])+'</button>').join(''))
}
for(const b of all('button[data-id]'))b.onclick=()=>choose(+b.dataset.id)
function rigControls(){
  const r=housing(p)[p.id],road=roads[p.road]
  set('#rigName',r.label)
  set('#rigTip',road?'点车道换位置，拖黄色标签沿路移动。'+(road.west?'二期为示意模型。':'绿线表示路肩，浅黄色为水平视野。'):'沿绿线拖动黄色标签。'+r.help)
  html('#sliders','')
  const range=road?interval(road,p.rev).map(s=>chainage(road,s,p.rev)).sort((a,b)=>a-b):[]
  let controls=road?[['at','距起点',+range[0].toFixed(1),+range[1].toFixed(1),.1,' m']]:[['x','沿杆位置',r.min,r.max,.01,' m']]
  if(road)controls.push(['setback','退离路缘',.25,1.38,.01,' m'])
  controls.push(['z','安装高度',r.low,r.high,.01,' m'],['pitch','向下俯角',-5,78,.1,'°'],
    ['yaw','水平偏角',road?-135:-36,road?135:65,.1,'°'],['fov','垂直视场角',12,72,1,'°'])
  for(const [key,name,min,max,step,unit] of controls){
    const L=document.createElement('label')
    L.innerHTML=name+'<output></output><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+p[key]+'" data-key="'+key+'">'
    const input=L.querySelector('input')
    const update=()=>{
      const displayed=key==='at'?+chainage(road,p.at,p.rev).toFixed(1):p[key]
      input.value=displayed
      L.querySelector('output').textContent=(key==='x'?(p.x-r.min).toFixed(2):key==='z'||key==='setback'?displayed.toFixed(2):displayed)+unit
    }
    input.oninput=()=>{
      const value=key==='at'?+chainage(road,+input.value,p.rev).toFixed(2):+input.value
      if(road&&['at','setback','z'].includes(key)){
        const fit=sim.clearance.fit({...kit(p),[key]:value})
        if(!fit.config){update();set('#rigTip','这里是'+fit.obstacle+'，请换另一侧或沿路移动。');return}
        if(fit.obstacle)set('#rigTip','当前点有'+fit.obstacle+'，机位已沿路微调。')
        change(fit.config)
        if(key==='at'||fit.obstacle){
          sim.reset(p)
          placements=[0,1,2].map(i=>variant(p,i))
        }
      }else change({[key]:value})
      placements[p.id]=kit(p)
      for(const field of all('#sliders input'))field.refresh()
    }
    input.refresh=update
    update();$('#sliders').append(L)
  }
}
$('#centerOn').onclick=()=>{if(p.road){change(aim(p));placements[p.id]=kit(p);rigControls()}}
$('#pinHere').onclick=()=>{toast(book.put(p));hydrate()}
$('#rigReset').onclick=()=>{placements[p.id]=variant(p,p.id);choose(p.id);sim.reset(p)}
function overviewLabels(){
  const W=bird.clientWidth,H=bird.clientHeight
  const broad=W>700
  const list=sector==='west'?[12,13,14]:broad?[0,1,5,6,10,11,4,7,8,9,3]:[0,1,5,6,10]
  const boxes=[],tags=[]
  const above=H*.54
  for(const j of list){
    const u=university[j],xy=sim.project([...u.xy,.3])
    if(xy[2]>1||xy[2]<0)continue
    const x=xy[0],y=xy[1],dx=0,dy=-clamp(H*.088,35,72)
    const cx=x+dx,cy=y+dy
    if(cx<57||cx>W-57||cy<40||cy>H-55||cy>above&&cx<(broad?W*.43:W*.68))continue
    if(broad&&cx>W*.70&&cy>H*.57||!broad&&cx>W*.50&&cy<120)continue
    if(cx<255&&cy<108||boxes.some(([a,b])=>Math.abs(a-cx)<(broad?121:94)&&Math.abs(b-cy)<58))continue
    boxes.push([cx,cy])
    const active=u.name===landmark(p)||!p.road&&!u.road
    tags.push('<div class="pin mapPin '+(active?'active':'')+'" style="left:'+x+'px;top:'+y+'px"><svg class="stem"><path d="M0 0V'+dy+'"/></svg><i class="point"></i><button data-site="'+u.i+'" style="left:0;top:'+dy+'px">'+ico('cam')+u.name+'</button></div>')
  }
  html('#pins',tags.join(''))
}
function drawOverview(){
  if(researchView(page)||page==='feed')return
  if(page==='home'){
    sim.panorama(p,n,sector,[p,...book.list()])
    overviewLabels();return
  }
  if(page==='tour'){trip.redraw();return}
  const editing=page==='lab',W=bird.clientWidth,H=bird.clientHeight
  sim.overhead(p,n,editing,gesture?.mode==='place')
  const proj=sim.project
  const pins=$('#pins')
  const compact=W<615
  const allP=placements.map(v=>proj(coords(v)))
  const offsets=compact?[[-86,-72],[-84,70],[75,-65]]:[[-113,-88],[-Math.min(W*.145,208),-5],[104,-76]]
  const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
  let code=''
  if(editing&&p.road){
    code=overlay(sim,p,n,rows)
  }else if(editing){
    const r=rigs[p.id],a=proj([r.min,r.y,p.z]),b=proj([r.max,r.y,p.z]),c=proj(coords(p))
    const line=(a,b,col,sw=3,dash='')=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+col+'" stroke-width="'+sw+'" stroke-dasharray="'+dash+'"/>'
    const ground=proj([p.x,r.y,.1]),trg=proj([p.x+9*Math.cos(p.yaw*Math.PI/180),r.y+9*Math.sin(p.yaw*Math.PI/180),p.z-9*Math.tan(p.pitch*Math.PI/180)])
    code='<svg class="mount">'+line(a,b,'#16372dcb',7)+line(a,b,'#74f4c3',4)+line(c,ground,'#fff',2,'4,4')+line(c,trg,'#ffda6a',2,'4,6')
    const s1=proj([endX,lane-1.28,.2]),s2=proj([endX,lane+1.28,.2])
    code+=line(s1,s2,'#ffffffee',3,'6,4')
    for(let i=0;i<rows.length;i++){
      if(!rows[i])continue
      const x=startX-i*p.speed/18
      code+=line(proj([x,lane,.21]),proj([Math.max(endX,x-p.speed/18+.04),lane,.21]),readings[rows[i].status][1],5)
    }
    code+='</svg>'
  }
  allP.forEach(([x,y,z],i)=>{
    if((editing&&i!==p.id)||z>1||x<0||x>W||y<0||y>H)return
    const delta=editing?[70,-76]:offsets[i]
    const dx=clamp(x+delta[0],compact?61:78,W-(compact?61:78))-x,dy=clamp(y+delta[1],76,H-28)-y
    const smallName=p.road?sidings[i]:['门岗','石旁','高位'][i]
    code+='<div class="pin '+(p.id===i?'active':'')+'" style="left:'+x+'px;top:'+y+'px"><svg class="stem"><path d="M0 0 L'+dx+' '+dy+'"/></svg><i class="point"></i><button data-pin="'+i+'" style="left:'+dx+'px;top:'+dy+'px">'+ico('cam')+camNo(i)+' '+(compact?smallName:housing(p)[i].name)+'</button></div>'
  })
  pins.innerHTML=code
}
let gesture=null
const touchScreen=!!navigator.maxTouchPoints||matchMedia('(pointer:coarse)').matches
if(touchScreen)$('#orient span').textContent='单指旋转 · 双指缩放和平移'
twoFingers($('#campus'),e=>(page==='home'||page==='lab')&&(e.target===bird||e.target.closest('[data-site],[data-pin]')),()=>{
  if(gesture?.mode==='place')queued()
  gesture=null
},({scale,dx,dy})=>{
  if((page!=='home'&&page!=='lab')||document.body.classList.contains('readingCases'))return
  if(dx||dy)sim.pan(dx,dy)
  sim.zoom(-1000*Math.log(scale))
  drawOverview()
})
$('#campus').oncontextmenu=e=>e.preventDefault()
$('#campus').onpointerdown=e=>{
  if(page==='tour')return
  const b=e.target.closest('[data-pin],[data-site]')
  if(!b&&e.target!==bird)return
  const x=e.clientX,y=e.clientY
  gesture={x,y,sx:x,sy:y,i:b&&b.dataset.pin!==undefined?+b.dataset.pin:null,site:b?.dataset.site,mode:page==='lab'&&b?'place':(e.shiftKey||e.button===2?'pan':'orbit'),start:p.x,origin:sim.project(coords(p))}
  $('#campus').setPointerCapture(e.pointerId)
}
$('#campus').onpointermove=e=>{
  if(!gesture)return
  const g=gesture
  if(g.mode==='place'){
    if(p.road){
      const pt=sim.unproject(g.origin[0]+e.clientX-g.sx,g.origin[1]+e.clientY-g.sy,p.z)
      if(!pt)return
      const candidate=projectRoad(roads[p.road],pt)
      const at=clamp(candidate.at,...interval(roads[p.road],p.rev))
      const fit=sim.clearance.fit({...kit(p),at:+at.toFixed(2)})
      if(fit.config){
        change(fit.config)
        placements=[0,1,2].map(i=>variant(p,i));placements[p.id]=kit(p)
        rigControls()
      }
      return
    }
    const r=rigs[p.id],a=sim.project([r.min,r.y,p.z]),b=sim.project([r.max,r.y,p.z])
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const shift=((e.clientX-g.sx)*dx+(e.clientY-g.sy)*dy)/(dx*dx+dy*dy||1)
    const slider=$('[data-key=x]');slider.value=g.start+shift*(r.max-r.min);slider.oninput()
  }else{
    if(g.mode==='pan')sim.pan(e.clientX-g.x,e.clientY-g.y)
    else sim.drag(e.clientX-g.x,e.clientY-g.y)
    drawOverview()
  }
  g.x=e.clientX;g.y=e.clientY
}
$('#campus').onpointerup=e=>{
  const g=gesture;gesture=null
  if(!g||g.mode==='pan')return
  if(Math.hypot(e.clientX-g.sx,e.clientY-g.sy)>=6){
    if(g.mode==='place')queued()
    return
  }
  if(g.i!==null){go('feed');return}
  if(g.site!==undefined){setRoad(university[+g.site]);return}
  const rect=bird.getBoundingClientRect()
  const xy=sim.unproject(e.clientX-rect.left,e.clientY-rect.top)
  if(!xy)return
  if(xy[0]>125&&xy[0]<166&&Math.abs(xy[1])<=11){setRoad({road:null});return}
  const point=nearestRoad(xy,p.road)
  if(point.distance>(page==='home'?12:5.4)){toast('这里没有开放车道。可以点击附近的路面，或在全校选点图里选亮线。');return}
  setRoad(point)
}
$('#campus').onpointercancel=()=>gesture=null
$('#pins').onclick=e=>{
  const b=e.target.closest('[data-pin],[data-site]')
  if(!e.detail&&b){if(b.dataset.site!==undefined)setRoad(university[+b.dataset.site]);else go('feed')}
}
bird.addEventListener('wheel',e=>{if(page==='tour')return;e.preventDefault();sim.zoom(e.deltaY);drawOverview()},{passive:false})
$('#orbitReset').onclick=$('#resetHome').onclick=()=>{sim.reset(p,page==='home'?'wide':'lab');drawOverview()}
window.addEventListener('resize',()=>{if(page!=='feed'&&!document.body.classList.contains('readingCases'))requestAnimationFrame(()=>{drawOverview();drawCompactFeed(lastRes)})})
document.addEventListener('keydown',e=>{
  if(document.body.classList.contains('readingCases')||intro.visible()||researchView(page)||$('#drawer').open||e.target.matches('textarea,input,select,button,a'))return
  if(e.key==='Escape'&&page!=='home')go('home')
  if(page==='tour'){if(e.code==='Space'){e.preventDefault();trip.toggle()}return}
  if(page!=='home'){
    if(e.key==='ArrowLeft')seek(n-1)
    if(e.key==='ArrowRight')seek(n+1)
    if(e.code==='Space'){e.preventDefault();$('#play').click()}
  }
})
getRows()
n=previewN(p)
const initial=routeFromURL()
if(researchView(initial))sim.camera(p,n)
readingHistory=true
go(initial,false,initial==='tour')
readingHistory=false
intro.bind((target,t)=>sim.arrival(target,t,p.plate),()=>{if(page==='home')renderFrame()})
await waitFrame()
return {
  current:()=>page,
  pause(){
    stop();revision++
    if(page==='tour')trip.pause()
    if(page==='study'&&$('#runStudy')?.textContent.includes('暂停'))$('#runStudy').click()
    if($('#drawer').open)$('#drawer').close()
  },
  open(view,action={},historyNav=false){
    readingHistory=historyNav
    try{
      if(action.sample){
        remember({...action.sample})
        sourceCase=action.expected?{from:action.from,expected:action.expected,key:settingsKey()}:null
        n=action.frame??0
        go(view)
      }else if(view==='study'&&Number.isInteger(action.preset)){
        remember({...p,speed:10,width:1280,plate:action.plate||'苏E7K26L',weather:'day',model:action.model||'campus'})
        go('study',false,false,null,true)
        $('#studies [data-case="'+action.preset+'"]')?.click()
        if(action.climates){
          for(const [i,id] of ['#wxA','#wxB'].entries()){
            const value=action.climates[i],field=$(id)
            if(field&&Object.hasOwn(weatherNames,value)&&field.value!==value){
              field.value=value
              field.dispatchEvent(new Event('change'))
            }
          }
        }
      }else if(page===view){
        if(view==='notes')pan.open('notes')
        else if(view==='tour')trip.redraw()
        else if(!researchView(page))renderFrame()
        routeLabel(page)
      }else navigate(view)
    }finally{readingHistory=false}
    if(!researchView(page))$('#brand').focus({preventScroll:true})
  }
}
}
