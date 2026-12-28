// One header owns every page, including direct links opened before WebGL is ready.
import {opening} from './opening.js'
import {researchPath, chapters} from './journey.js'

const $=s=>document.querySelector(s), body=document.body, shell=$('#journey'), app=$('#app')
const tabs=[...document.querySelectorAll('header nav button')]
const hash=()=>location.hash.slice(1).split('?')[0]
const shareState=()=>new URLSearchParams(location.hash.split('?')[1]||'')
const isChapter=v=>Object.hasOwn(chapters,v)
const route=v=>['home','tour','feed','lab','study','model','notes'].includes(v)?v:'home'
const isPublic=()=>!shell.hidden
const homeTitle='下一辆，请进！ · 苏州大学未来校区'
let live=null,loading=null,failed='',queued=null,screen='',intro,seen='',noticeId,bootVersion=0
let retryTarget=null,campusModule=null
let backView='home',backLabel='校园全景'
let amount=0,detail='正在准备三维场景',programmatic=false
const journey=researchPath({visit,explore,notify})
const embedded=document.getElementById('asset:media/intro.mp4')
const initialHash=hash()
if(!initialHash&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  $('#introVideo').poster=embedded?document.getElementById('asset:media/poster.webp')?.textContent?'data:image/webp;base64,'+document.getElementById('asset:media/poster.webp').textContent:'':new URL('./media/poster.webp?v=1080',import.meta.url).href
}
intro=opening({notify,onStop(){
  if(!live&&!isPublic()&&!programmatic){
    if(failed)visit('guide',{replace:true})
    else loadCampus()
  }
}})
function markPage(view){
  const reading=isChapter(view)||['study','model','notes'].includes(view)
  const active=isChapter(view)?(view==='decision'?'decision':'findings'):view==='feed'?'lab':view
  for(const button of tabs){
    if((button.dataset.route||button.dataset.trip)===active)button.setAttribute('aria-current','page')
    else button.removeAttribute('aria-current')
  }
  if(!reading){
    backView=view
    backLabel=view==='feed'?'车牌识别':tabs.find(b=>b.dataset.route===view).textContent
  }
  body.classList.toggle('onResearch',reading)
  $('#forecast').hidden=true
  $('#weatherBtn').hidden=reading
  $('#weatherBtn').setAttribute('aria-expanded','false')
  $('#returnScene').hidden=!reading
  $('#returnScene span').textContent='返回'+backLabel
}
function changeView(view){
  if(!live||isPublic())explore(view)
  else live.navigate(view)
}
for(const button of document.querySelectorAll('header [data-route]')){
  button.onclick=()=>changeView(button.dataset.route)
}
$('#returnScene').onclick=()=>changeView(backView)
$('#full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{notify('浏览器当前不允许全屏')}
}
document.addEventListener('fullscreenchange',()=>{
  const full=$('#full')
  full.title=document.fullscreenElement?'退出全屏':'全屏'
  full.setAttribute('aria-label',full.title)
})
function notify(message){
  const node=$('#notice')
  clearTimeout(noticeId)
  node.textContent=message;node.hidden=false
  noticeId=setTimeout(()=>{node.hidden=true},3800)
}
function updateProgress(v,received,size){
  amount=Math.min(.99,v)
  const mb=x=>(x/1048576).toFixed(1)
  detail=received?'三维资源 '+mb(received)+' / '+mb(size)+' MB':
    v>=.99?'正在布置道路与车辆':v>=.8?'正在生成校舍与街景':v>=.5?'正在准备光影':'正在连接校园模型'
  $('#loading progress').value=amount;$('#loading span').textContent=detail
  renderStatus()
}
function renderStatus(){
  const box=$('#jStatus'),label=$('#jProgressText'),bar=$('#jProgress'),action=$('#jLoadAction')
  box.hidden=!failed&&!queued
  if(box.hidden)return
  bar.hidden=!!failed
  action.hidden=false
  if(failed){
    label.textContent=failed
    action.textContent='重试三维'
    action.onclick=()=>explore(retryTarget?.view||'home',retryTarget?.action||{})
  }else{
    label.textContent=detail+' · 完成后自动进入'
    bar.value=amount
    action.textContent='留在此页'
    action.onclick=()=>{queued=null;renderStatus()}
  }
}
function stopOpening(){
  programmatic=true
  try{intro?.stop()}finally{programmatic=false}
}
function visit(chapter,{historyNav=false,replace=false}={}){
  if(!isChapter(chapter))chapter='guide'
  if(screen&&screen!==chapter)retryTarget=null
  queued=null
  stopOpening()
  if(!isPublic())live?.pause()
  if(!historyNav&&hash()!==chapter){
    try{history[replace?'replaceState':'pushState']({chapter},'','#'+chapter)}catch{location.hash=chapter}
  }
  seen=location.href
  screen=chapter
  app.hidden=true
  $('#loading').hidden=true;shell.hidden=false
  markPage(chapter)
  $('.jMethod').open=false
  renderStatus()
  journey.show(chapter,historyNav?shareState():null)
  document.title=chapters[chapter]+' · 下一辆，请进！'
  window.scrollTo(0,0)
  $('#jContent h1')?.focus({preventScroll:true})
}
function showScene({view,action,historyNav}){
  queued=null
  journey.leave()
  shell.hidden=true;app.hidden=false
  $('#loading').hidden=true
  screen=''
  live.open(view,action,historyNav)
  seen=location.href
  scrollTo(0,0)
}
function loadCampus(){
  if(live||loading)return
  failed=''
  amount=0;detail='正在准备三维场景'
  const id=++bootVersion
  const progress=(...args)=>{if(id===bootVersion)updateProgress(...args)}
  // A rejected dynamic import stays cached for this document. A fresh
  // URL lets the reader retry a failed request without losing a selection.
  const fetchModule=()=>{
    if(campusModule)return Promise.resolve(campusModule)
    if(id===1||embedded)return import('./app.js')
    const url=new URL('./app.js',import.meta.url)
    url.searchParams.set('retry',String(id))
    return import(url.href)
  }
  loading=fetchModule()
    .then(module=>{
      campusModule=module
      return module.startCampus(intro,progress,run=>{
        journey.addRun(run)
        visit('decision')
      },markPage)
    })
    .then(api=>{
      live=api;loading=null;retryTarget=null
      if(queued)showScene(queued)
      else if(isPublic()){
        renderStatus()
        document.title=chapters[screen]+' · 下一辆，请进！'
      }else {
        $('#loading').hidden=true
        seen=location.href
      }
    })
    .catch(error=>{
      ++bootVersion
      retryTarget=queued||{view:route(hash()),action:{}}
      loading=null;queued=null
      console.warn('三维场景暂时无法使用',error)
      failed=/webgl|context|shader/i.test(error.message)?'此设备未启用 WebGL 2，仍可使用下方全部回放。':'三维资源暂时不可用，仍可使用下方全部回放。'
      if(!isPublic()&&!intro.visible())visit('guide',{replace:true})
      renderStatus()
    })
  renderStatus()
}
function explore(view='home',action={},historyNav=false){
  const request={view:route(view),action,historyNav}
  if(live){showScene(request);return}
  queued=request;loadCampus();renderStatus()
}
function restore(){
  if(location.href===seen&&isPublic()&&hash()===screen)return
  seen=location.href
  const target=hash()
  if(isChapter(target)){visit(target,{historyNav:true});return}
  stopOpening()
  if(!isPublic()&&live&&live.current()===route(target))return
  explore(route(target),{},true)
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-trip],[data-live]')
  if(!el||e.defaultPrevented)return
  if(el.tagName==='A'&&(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey))return
  e.preventDefault()
  if(el.dataset.trip)visit(el.dataset.trip)
  else explore(el.dataset.live)
})
window.addEventListener('popstate',restore)
window.addEventListener('hashchange',restore)
if(isChapter(initialHash)){
  visit(initialHash,{historyNav:true})
}else{
  document.title=homeTitle
  seen=location.href
  if(intro.visible()){
    // Give the short film first use of the connection. Skip still works on a slow link.
    const begin=()=>{if(!isPublic()&&!failed)loadCampus()}
    $('#introVideo').addEventListener('loadeddata',begin,{once:true})
    setTimeout(begin,1400)
  }else loadCampus()
}
