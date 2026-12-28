import {roadList,roads,university,nearestRoad,projectRoad,clamp,pathPoint,hypot,basis,shift,landmark,chainage} from './network.js'

const $=q=>document.querySelector(q)
import {twoFingers} from './gestures.js'
const gestureLabel=(navigator.maxTouchPoints||matchMedia('(pointer:coarse)').matches)?'点车道选点 · 拖动平移 · 双指缩放':'点击车道选点 · 拖动平移 · 滚轮缩放'
const regions=[
  {label:'全校',x:-151,y:0,w:695,h:734},
  {label:'教学区',x:30,y:0,w:339,h:296},
  {label:'北区',x:41,y:188,w:275,h:219},
  {label:'南区',x:6,y:-233,w:315,h:282},
  {label:'二期示意',x:-303,y:0,w:446,h:725}
]
const sites=[
  [130,9,'东门'],[64,-84,'教学中心'],[-18,-18,'双塔'],[64,86,'学术交流中心'],
  [-37,-127,'食堂'],[72,-169,'体育馆'],[90,-262,'田径场'],[-36,-312,'南区公寓'],
  [43,226,'北区公寓'],[-281,0,'二期庭院'],[-192,290,'二期食堂'],[-308,-261,'钟楼']
]
const makeBtn=(i,t)=>'<button data-zone="'+i+'">'+t+'</button>'
export function atlas({sim,context,setRoad,resolve,saved,remove,toast}){
  let sheet,src
  return function open(list=false){
    const dialog=$('#drawer'),root=$('#drawerContent')
    const prev=context()
    let selected={...prev}, c=regions[0],scale=1,cx=c.x,cy=c.y,hover,drag,mode=list?'saved':'map'
    $('#drawerTitle').textContent='全校选点'
    dialog.classList.add('atlas')
    root.innerHTML='<div class="mapLayout"><div class="mapBox"><canvas id="atlasMap" aria-label="校园选点图。点选彩色道路，或使用旁边的道路菜单"></canvas>'+
      '<div class="glassbar mapZones">'+regions.map((z,i)=>makeBtn(i,z.label)).join('')+'</div>'+
      '<div class="mapTools"><button aria-label="放大">＋</button><button aria-label="缩小">−</button></div>'+
      '<span id="mapScale"></span><div id="locatorMsg">点击车道选点 · 拖动平移 · 滚轮缩放</div></div>'+
      '<div class="atlasDock"><div class="switches" id="planTabs"><button data-tab="map">布设相机</button><button data-tab="saved">我的机位</button></div>'+
      '<div id="mapSet"><label>行车线路 · '+roadList.length+' 条<select id="mapRoad"><option value="gate">东门入口 · 原实验</option>'+
      [['从东门出发',r=>r.entry],['一期校内车道',r=>!r.entry&&!r.west],['二期示意',r=>r.west]].map(([name,take])=>'<optgroup label="'+name+'">'+roadList.filter(take).map(r=>'<option value="'+r.key+'">'+r.name+' · '+Math.round(r.length)+' m</option>').join('')+'</optgroup>').join('')+'</select></label>'+
      '<p id="routeDesc"></p><div class="row field"><b id="atlasSpot"></b><button id="mapReverse" class="subtle">⇄ 调头</button></div>'+
      '<canvas id="atlasPreview" width="1280" height="720" aria-label="所选机位预览"></canvas>'+
      '<p id="axisMsg"></p><button id="deployHere" class="wide gold">在这里布设 →</button><button id="driveHere" class="wide secondary">沿这条路跟车</button></div>'+
      '<div id="savedSpots"></div></div></div>'
    if(!sheet){
      sheet=document.createElement('canvas')
      src=sim.mapImage(sheet)
    }
    const el=$('#atlasMap'),ctx=el.getContext('2d'),msg=$('#locatorMsg'),preview=$('#atlasPreview')
    let W,H,S
    const project=([x,y])=>[(x-cx)*S+W/2,(cy-y)*S+H/2]
    const unproject=(x,y)=>[(x-W/2)/S+cx,cy-(y-H/2)/S]
    const pixel=e=>{const r=el.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
    function draw(){
      W=el.clientWidth;H=el.clientHeight
      if(!W||!H)return
      const dpi=Math.min(2,devicePixelRatio+0.35)
      el.width=Math.round(W*dpi);el.height=Math.round(H*dpi);ctx.setTransform(dpi,0,0,dpi,0,0)
      S=Math.min((W-26)/c.w,(H-88)/c.h)*scale
      if(S<=0)return
      ctx.fillStyle='#0c1822';ctx.fillRect(0,0,W,H)
      const [left,top]=project([src.X-src.W/2,src.Y+src.H/2])
      ctx.drawImage(sheet,left,top,src.W*S,src.H*S)
      ctx.fillStyle='#0a192b61';ctx.fillRect(0,0,W,H)
      function stroke(r,col,width){
        ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=col;ctx.lineWidth=width
        ctx.beginPath()
        for(let j=0;j<r.points.length;j++){
          const [x,y]=project(r.points[j])
          if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y)
        }
        ctx.stroke()
      }
      for(const r of roadList)stroke(r,'#172731ae',5.5)
      for(const r of roadList)stroke(r,'#adf7e0',2.4)
      const gate={points:[[122,7],[162,7]]}
      stroke(gate,'#adf7e0',2.6)
      if(hover)stroke(hover.road?roads[hover.road]:gate,'white',3.8)
      stroke(selected.road?roads[selected.road]:gate,'#ffca40',5)
      if(selected.road){
        const r=roads[selected.road],direction=selected.rev?-1:1
        for(let j=18;j<r.length;j+=Math.max(14,74/S)){
          const b=basis(r,j,selected.rev)
          const points=[shift(b,-3.7/S,4.2/S,0),shift(b,1.4/S,0,0),shift(b,-3.7/S,-4.2/S,0)]
          stroke({points},'#2a3540',2.2)
        }
      }
      ctx.font='600 12px "Microsoft YaHei", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
      const used=[]
      function tag(x,y,txt){
        const width=ctx.measureText(txt).width+11
        if(x<width/2+4||x>W-width/2-5||y<54||y>H-38||used.some(([a,b,w])=>Math.abs(x-a)<(w+width)/2&&Math.abs(b-y)<23))return
        used.push([x,y,width])
        ctx.fillStyle='#0d1a27d4';ctx.beginPath();ctx.roundRect(x-width/2,y-10,width,20,5);ctx.fill()
        ctx.fillStyle='#ffffff';ctx.fillText(txt,x,y)
      }
      function location(p){return project(p.road?pathPoint(roads[p.road],p.at):[147,7])}
      const point=location(selected)
      for(const [x,y,t] of sites){
        const xy=project([x,y])
        if(hypot(xy,point)>51)tag(...xy,t)
      }
      for(const p of saved()){
        const [x,y]=location(p)
        ctx.fillStyle='#0b2734';ctx.strokeStyle='#cbfff0';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill();ctx.stroke()
      }
      if(hover){
        const [x,y]=location(hover);ctx.strokeStyle='white';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.stroke()
      }
      for(const [rad,color] of [[16,'#ffc83859'],[10,'#152431'],[8,'#ffcb45'],[3,'#14212e']]){
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(...point,rad,0,Math.PI*2);ctx.fill()
      }
      ctx.textAlign='left';ctx.fillStyle='white';ctx.fillText('N ↑',16,67)
      const metres=S>4?10:S>2?20:50
      const size=$('#mapScale');size.style.width=metres*S+'px';size.textContent=metres+' m'
    }
    function center(i){
      c=regions[i];cx=c.x;cy=c.y;scale=1
      for(const b of root.querySelectorAll('[data-zone]'))b.setAttribute('aria-pressed',+b.dataset.zone===i)
      draw()
    }
    function zoom(f,x=W/2,y=H/2){
      const a=unproject(x,y),old=scale
      scale=clamp(scale*f,.74,12)
      cx=a[0]+(cx-a[0])*old/scale;cy=a[1]+(cy-a[1])*old/scale
      centerBounds();draw()
    }
    function centerBounds(){cx=clamp(cx,-477,169);cy=clamp(cy,-360,350)}
    const buttons=root.querySelectorAll('.mapTools button')
    buttons[0].onclick=()=>zoom(1.42);buttons[1].onclick=()=>zoom(.707)
    for(const b of root.querySelectorAll('[data-zone]'))b.onclick=()=>center(+b.dataset.zone)
    function refresh(reason){
      const r=roads[selected.road]
      $('#mapRoad').value=selected.road||'gate'
      $('#routeDesc').textContent=r?(selected.rev?r.summary.split(' → ').reverse().join(' → '):r.summary):'校名石与门岗之间的东门入校车道'
      $('#driveHere').textContent=r?.entry&&!selected.rev?'从东门出发':'沿这条路跟车'
      $('#mapReverse').hidden=!r;$('#driveHere').hidden=!r
      $('#atlasSpot').textContent=r?(selected.rev?'反向 ':'正向 ')+Math.round(chainage(r,selected.at,selected.rev))+' m 处':'东门入口'
      $('#axisMsg').textContent=reason||(r?'预览来车距机位约 12 米时的画面。点亮线选址，系统会避开路口、设施和水面。部分线路共用车道。':'校名石旁、红棚外沿和高位横杆都可以布设相机。')
      if(r?.west)$('#axisMsg').textContent+=' 二期为建模示意。'
      msg.textContent=reason||gestureLabel
      sim.camera(selected,Math.round((r?12:7.2)*18/selected.speed),preview)
      draw()
    }
    function accept(next,focus=false){
      const result=resolve(next)
      if(!result.p){
        msg.textContent=result.message;$('#axisMsg').textContent=result.message;return
      }
      selected=result.p
      if(focus){
        const r=roads[selected.road],pt=r?pathPoint(r,selected.at):[147,7]
        center(r?.west?4:pt[1]>121?2:pt[1]<-122?3:1)
        if(r?.west){cx=pt[0];cy=pt[1];scale=2.3}
        if(r?.entry||r?.combined){
          const xs=r.points.map(v=>v[0]),ys=r.points.map(v=>v[1])
          const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
          cx=(x0+x1)/2;cy=(y0+y1)/2
          c={w:x1-x0+55,h:y1-y0+44};scale=1
          for(const b of root.querySelectorAll('[data-zone]'))b.setAttribute('aria-pressed','false')
        }
      }
      refresh(result.message)
    }
    function hit(e){
      const pos=unproject(...pixel(e))
      const q=nearestRoad(pos,selected.road)
      const threshold=clamp(17/S,5,23)
      if(pos[0]>131&&pos[0]<166&&Math.abs(pos[1]-7)<threshold)return {road:null,point:[145,7]}
      if(q.distance>threshold)return null
      return q
    }
    el.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-.0015*e.deltaY),...pixel(e))},{passive:false})
    twoFingers(el,()=>true,()=>{drag=null;hover=null},({scale:factor,dx,dy,x,y})=>{
      if(!dialog.open||!S)return
      const bounds=el.getBoundingClientRect()
      cx-=dx/S;cy+=dy/S
      zoom(factor,x-bounds.left,y-bounds.top)
    })
    el.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,cx,cy};el.setPointerCapture(e.pointerId)}
    el.onpointermove=e=>{
      if(drag){
        cx=drag.cx+(drag.x-e.clientX)/S;cy=drag.cy+(e.clientY-drag.y)/S;centerBounds();hover=null
      }else{
        hover=hit(e)
        el.style.cursor=hover?'crosshair':'grab'
        msg.textContent=hover?(roads[hover.road]?.name||'东门入口')+' · 点击布设':gestureLabel
      }
      draw()
    }
    el.onpointerleave=()=>{hover=null;draw()}
    el.onpointerup=e=>{
      const d=drag;drag=null
      if(!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>5)return
      const q=hit(e);hover=null
      if(!q){msg.textContent='当前位置没有开放车道，请点选亮线。';return}
      selectTab('map');accept(q)
    }
    el.onpointercancel=()=>drag=null
    $('#mapRoad').onchange=e=>{
      const key=e.target.value
      accept({road:key==='gate'?null:key},true)
    }
    $('#mapReverse').onclick=()=>accept({...selected,rev:!selected.rev,point:null,resetAim:true})
    function use(where){dialog.close();setRoad(selected,where)}
    $('#deployHere').onclick=()=>use('lab')
    $('#driveHere').onclick=()=>use('tour')
    function showSaved(){
      const items=saved()
      const container=$('#savedSpots');container.replaceChildren()
      const info=document.createElement('p')
      info.textContent=items.length?'选择机位可继续调整。经过这段车道的同向巡游也会使用它。':'还没有保存机位。先点一段车道，在部署实验室里选择「保存机位」。'
      container.append(info)
      items.forEach((p,i)=>{
        const line=document.createElement('div')
        line.className='stored'
        const go=document.createElement('button'),del=document.createElement('button')
        go.textContent=(i+1)+' · '+landmark(p)+' / '+(p.rev?'反向':'正向')+Math.round(chainage(roads[p.road],p.at,p.rev))+' m'
        go.onclick=()=>{selectTab('map');accept({...p,exact:true},true)}
        del.textContent='移除';del.className='subtle'
        del.onclick=()=>{remove(p);showSaved();draw()}
        line.append(go,del);container.append(line)
      })
    }
    function selectTab(which){
      mode=which
      const on=which==='map'
      $('#mapSet').hidden=!on;$('#savedSpots').hidden=on
      for(const b of root.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab===which)
      if(!on)showSaved()
    }
    for(const b of root.querySelectorAll('[data-tab]'))b.onclick=()=>selectTab(b.dataset.tab)
    dialog.showModal();selectTab(mode);center(0);refresh()
    const observer=new ResizeObserver(draw);observer.observe(el)
    dialog.addEventListener('close',()=>{dialog.classList.remove('atlas');observer.disconnect()},{once:true})
  }
}
