import {roads,basis,pathPoint,setup,chainage,clamp,kit,aim,roadMounts,matchStation} from './network.js'
import {recognize} from './vision/index.js'
import {base,steps} from './scene.js'
const $=q=>document.querySelector(q)
const key='suda.campus.cameras.v2'
const svg=icon=>'<svg><use href="#'+icon+'"/></svg>'
const num=n=>String(n).padStart(2,'0')
export function storeCams(){
  let saved=[]
  const valid=p=>p&&Object.hasOwn(roads,p.road)&&typeof p.rev==='boolean'&&
    Number.isInteger(p.id)&&p.id>=0&&p.id<3&&Number.isFinite(p.at)&&p.at>0&&p.at<=roads[p.road].length&&
    ['yaw','z','pitch','fov','setback'].every(k=>Number.isFinite(p[k]))
  try{saved=(JSON.parse(localStorage.getItem(key))||[]).filter(valid).slice(0,72)}catch{}
  function write(){
    try{localStorage.setItem(key,JSON.stringify(saved));return true}catch{return false}
  }
  function match(a,b){return a.road===b.road&&a.rev===b.rev&&a.id===b.id&&Math.abs(a.at-b.at)<.6}
  return {
    list:()=>saved.slice(),
    exists:p=>saved.some(a=>match(a,p)),
    put:p=>{
      if(!valid(p))return '此处不能加入巡游'
      const prev=saved.findIndex(c=>match(c,p))
      if(prev<0&&saved.length>=72)return '请先在「我的机位」中移除不再使用的机位。'
      if(prev<0)saved.unshift(kit(p))
      else saved[prev]=kit(p)
      const ok=write()
      return (prev<0?'已保存机位':'已更新机位')+(ok?'，可在「跟车巡游」和「选址对比」查看。':'，仅在本次打开时保留。')
    },
    remove:p=>{saved=saved.filter(a=>!match(a,p));write()}
  }
}

// Tour playback follows the complete road, not the 22 m measurement clip.
// OCR in this view is a live preview only and is never reused for a trial.
export function makeTour({sim,book,film,switchRoute,adopt,notify}){
  let route,params,stations=[],dist=0,live=false,index=-1,running=false,
    last=0,lastShot=0,mode=0,rate=1,fixed=-1,
    analysisToken=0,renderId=0,pending=false,camTime=0
  const panel=$('#camList'),track=$('#odometer'),title=$('#tripLabel span'),result=$('#tripLabel b')
  const plan=$('#radar canvas'),map=plan.getContext('2d')
  const screen=()=>({width:plan.width,height:plan.height})
  const at=d=>params.rev?route.length-d:d
  const distOf=q=>chainage(route,q.at,params.rev)
  const current=()=>stations[index>=0?index:0]
  const gateConfig=()=>({...base(0),weather:params.weather,model:params.model,plate:params.plate,speed:params.speed,width:params.width})
  function setStations(start,group){
    if(group?.length){
      stations=group.map(c=>({...params,...kit(c.p),study:c.name+' · '+c.title})).sort((a,b)=>distOf(a)-distOf(b))
      return
    }
    const pinned=book.list().map(p=>matchStation(p,route,params.rev)).filter(Boolean)
    stations=pinned.map(c=>({...params,...c,user:true}))
    const exact=stations.find(c=>Math.abs(distOf(c)-start)<.6&&c.id===params.id)
    if(exact&&!exact.source)Object.assign(exact,kit(params))
    else if(!exact)stations.push({...params,chosen:true})
    if(route.entry&&!params.rev)stations.push({...params,id:0,at:165-base(0).x,gate:true})
    const begin=route.entry&&!params.rev?62:30,end=route.length-(route.entry&&params.rev?38:7)
    const amount=clamp(Math.round((end-begin)/55),1,18)
    for(let i=0;i<=amount;i++){
      const u=begin+(end-begin)*i/amount
      if(stations.some(c=>Math.abs(distOf(c)-u)<(i===0||i===amount?13:22)))continue
      const value=setup(route.key,at(u),[0,2,1][i%3],params.rev)
      let {config}=sim.clearance.fit(value)
      if(!config)config=sim.clearance.fit(setup(route.key,at(u),value.id===1?0:1,params.rev)).config
      if(config&&stations.every(c=>Math.abs(distOf(c)-distOf(config))>15))stations.push({...params,...config,...aim(config)})
    }
    stations.sort((a,b)=>distOf(a)-distOf(b))
  }
  function choose(){
    if(fixed>=0)return fixed
    const i=stations.findIndex(q=>distOf(q)>dist+.1)
    return i<0?stations.length-1:i
  }
  function stationLabel(i){
    const s=stations[i]
    if(s.study)return '选址 '+s.study
    if(s.gate)return '入口机位 '+num(i+1)+' · 门岗正面'
    return (s.source?'共用机位':s.user?'我的机位':s.chosen?'所选机位':'沿途机位')+' '+num(i+1)+' · '+roadMounts[s.id].name
  }
  function labels(){
    const curr=current();if(!curr)return
    title.textContent=stationLabel(index)
    $('#cameraName').textContent='CAM '+num(index+1)
    const d=distOf(curr)-dist
    $('#filmTime').textContent=d>=0?'前方 '+d.toFixed(1)+' m':'已过 '+Math.abs(d).toFixed(1)+' m'
    $('#travelled').textContent=Math.round(dist)+' / '+Math.round(route.length)+' m'
    $('#travelSpeed').textContent=(params.rev?'反向  ':'正向  ')+params.speed+' km/h · '+stations.length+' 个机位'
    $('#radarText').textContent=fixed<0?'自动切换机位':'固定查看 '+num(index+1)
    track.value=dist
    for(const b of panel.querySelectorAll('[data-c]'))b.setAttribute('aria-pressed',+b.dataset.c===fixed)
    for(const b of $('#stationMarks').children)b.classList.toggle('here',+b.dataset.station===index)
  }
  function radar(){
    const {width,height}=screen()
    const center=pathPoint(route,at(dist))
    const zoom=width/188
    const xy=p=>[width/2+(p[0]-center[0])*zoom,height/2+(center[1]-p[1])*zoom]
    map.clearRect(0,0,width,height)
    function line(r,col,size){
      map.strokeStyle=col;map.lineCap='round';map.lineJoin='round';map.lineWidth=size
      map.beginPath()
      let count=0
      for(const p of r.points){const a=xy(p);if(count++===0)map.moveTo(...a);else map.lineTo(...a)}
      map.stroke()
    }
    for(const r of Object.values(roads))line(r,'#738c986b',8)
    line(route,'#67dfbf',7)
    for(let i=0;i<stations.length;i++){
      const v=xy(pathPoint(route,stations[i].at))
      map.fillStyle=i===index?'#ffd464':'#e1f1fc'
      map.strokeStyle='#15303e';map.lineWidth=3;map.beginPath();map.arc(...v,i===index?13:9,0,Math.PI*2);map.fill();map.stroke()
    }
    const b=basis(route,at(dist),params.rev)
    map.save();map.translate(width/2,height/2);map.rotate(-b.dir)
    map.strokeStyle='#172330';map.fillStyle='#ffd158';map.lineWidth=3
    map.beginPath();map.moveTo(23,0);map.lineTo(-13,-14);map.lineTo(-8,0);map.lineTo(-13,14);map.closePath();map.fill();map.stroke()
    map.restore();map.font='bold 23px Arial';map.fillStyle='#fff';map.fillText('N ↑',16,32)
  }
  function monitor(time,force=false){
    const j=choose()
    if(j!==index){
      index=j;force=true;analysisToken++;pending=false
      result.textContent='取景中';result.className=''
    }
    if(!force&&(time-lastShot<190||pending))return
    lastShot=time
    const s=current(),m=++analysisToken
    const exact=at(dist)
    camTime=dist
    sim.camera(s,dist*18/params.speed,film,exact,s.gate?base(0):s.source||s)
    pending=true
    recognize(film,{model:s.model}).then(v=>{
      if(m!==analysisToken||!live)return
      pending=false
      result.textContent=v.text?(v.text===s.plate?'读对  ':'读错  ')+v.text:'未读出'
      result.className=v.text?(v.text===s.plate?'correct':'fail'):''
    }).catch(err=>{
      if(m!==analysisToken)return
      pending=false;result.textContent='模型未加载'
      if(force)notify(err.message)
    })
  }
  function paint(time,force){
    if(!live)return
    const j=choose()
    sim.cruise(stations[j],at(dist),mode,stations.filter(c=>!c.gate).map(c=>c.source||c))
    monitor(time,force)
    labels();radar()
  }
  function tick(time){
    if(!live||!running)return
    if(!last)last=time
    const dt=clamp((time-last)*.001,0,.15)
    last=time
    dist=clamp(dist+params.speed/3.6*rate*dt,4.8,route.length-.6)
    if(dist>=route.length-.61){pause();return}
    paint(time,false)
    renderId=requestAnimationFrame(tick)
  }
  function state(){
    $('#travelToggle').innerHTML=svg(running?'pause':dist>route.length-.9?'rot':'triangle')
    $('#travelToggle').setAttribute('aria-label',running?'暂停':'继续')
    $('#travelRate').textContent=rate+'×'
    for(const b of document.querySelectorAll('[data-look]'))b.setAttribute('aria-pressed',+b.dataset.look===mode)
  }
  function pause(){
    if(!live)return
    cancelAnimationFrame(renderId)
    if(running&&Math.abs(dist-camTime)>.01)paint(performance.now(),true)
    running=false;state()
  }
  function run(){
    if(!live)return
    if(dist>=route.length-1)dist=4.85
    cancelAnimationFrame(renderId);running=true;last=0;state()
    renderId=requestAnimationFrame(tick)
  }
  function jump(i,lock=false){
    pause();fixed=lock?i:-1
    if(i>=0)dist=clamp(distOf(stations[i])-(stations[i].gate?11.95:13.2),4.85,route.length-.6)
    paint(performance.now(),true);panel.hidden=true;state()
  }
  function makeList(){
    panel.replaceChildren()
    const banner=document.createElement('div')
    banner.className='row'
    banner.innerHTML='<b>沿路查看</b><button class="subtle">关闭</button>'
    banner.querySelector('button').onclick=()=>panel.hidden=true
    panel.append(banner)
    const button=(title,i)=>{
      const b=document.createElement('button')
      b.textContent=title;b.dataset.c=i;b.onclick=()=>jump(i,true);panel.append(b)
    }
    button('跟随来车自动切换',-1)
    const marks=$('#stationMarks');marks.replaceChildren()
    stations.forEach((q,i)=>{
      const d=distOf(q),label=stationLabel(i)+' · '+Math.round(d)+' m'
      button(label,i)
      const dot=document.createElement('button')
      dot.dataset.station=i;dot.style.left=(100*(d-4.8)/(route.length-5.4))+'%'
      dot.setAttribute('aria-label',label);dot.title=label;dot.onclick=()=>jump(i,true)
      marks.append(dot)
    })
  }
  $('#listCams').onclick=()=>{if(panel.hidden)pause();panel.hidden=!panel.hidden}
  $('#travelToggle').onclick=()=>{panel.hidden=true;if(running)pause();else run()}
  $('#travelRate').onclick=()=>{rate=rate===1?3:rate===3?6:1;state()}
  $('#followNext').onclick=()=>{
    const j=stations.findIndex(q=>distOf(q)>dist+14.5)
    jump(j<0?0:j)
  }
  $('#turnBack').onclick=()=>{
    const d=at(dist),rev=!params.rev
    const next=setup(params.road,d+(params.rev?14:-14),0,rev)
    const fit=sim.clearance.fit(next)
    if(!fit.config){notify('这一侧暂时没有放置空间，可以换到相邻路段再调头。');return}
    const wasRunning=running
    pause()
    open({...params,...fit.config,...aim(fit.config)},false,null,route.length-dist)
    if(!wasRunning)pause()
  }
  $('#dropCam').onclick=()=>{
    pause()
    const mark=at(Math.min(route.length-1.5,Math.max(29,dist+12)))
    if(route.entry&&mark<35){switchRoute({road:null},'lab');return}
    switchRoute({road:params.road,at:mark,rev:params.rev},'lab')
  }
  track.oninput=()=>{
    pause();dist=+track.value
    paint(performance.now(),true);state()
  }
  for(const b of document.querySelectorAll('[data-look]'))b.onclick=()=>{
    mode=+b.dataset.look;state();paint(performance.now(),false)
  }
  function open(p,fromStart=false,group=null,fromDistance){
    live=true;fixed=index=-1;pending=false
    params={...p}
    route=roads[params.road]
    const wanted=distOf(params)
    setStations(wanted,group)
    dist=clamp(fromDistance??(fromStart?4.85:group?distOf(stations[0])-24:wanted-17),4.85,route.length-.6)
    $('#tripName').textContent=route.name
    track.min=4.8;track.max=route.length-.6
    panel.hidden=true
    makeList();paint(performance.now(),true)
    run()
  }
  function exit(){live=false;analysisToken++;running=false;cancelAnimationFrame(renderId);panel.hidden=true}
  function experimentFrame(){
    const c=current()
    if(!c)return
    const cfg=c.gate?gateConfig():{...kit(c.source||c),plate:c.plate,weather:c.weather,speed:c.speed,width:c.width,model:c.model}
    const j=Math.round((c.gate?camTime-5:24-distOf(c)+camTime)*18/c.speed)
    return {cfg,n:clamp(j,0,steps(cfg)),outside:j<0||j>steps(cfg),label:'跟车画面 · 行至 '+camTime.toFixed(1)+' m'}
  }
  function experiment(model){
    const {cfg,n,outside}=experimentFrame()
    if(outside)notify('当前车位超出测量区间，已转到最近的实验采样点。')
    adopt({...cfg,model:model||cfg.model},n,'feed')
  }
  function update(v){
    Object.assign(params,v)
    for(const c of stations)Object.assign(c,v)
    paint(performance.now(),true)
  }
  return {open,exit,pause,run,experiment,experimentFrame,update,redraw:()=>paint(performance.now(),true),
    toggle:()=>running?pause():run(),current:()=>current()?.gate?gateConfig():current()?{...params,...kit(current().source||current())}:params,
    active:()=>live, isRunning:()=>running}
}
