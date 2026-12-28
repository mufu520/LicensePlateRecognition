const $=q=>document.querySelector(q)
const format=x=>'00:'+String(Math.floor(Math.max(0,x))).padStart(2,'0')

function filmSource(){
  const asset=document.getElementById('asset:media/intro.mp4')
  if(!asset)return new URL('./media/web-intro.mp4?v=1080',import.meta.url).href
  // The single-file build keeps the MP4 separate from the script parser.
  const pieces=[],s=asset.textContent
  for(let i=0;i<s.length;i+=262144){
    const part=s.slice(i,i+262144)
    if(Uint8Array.fromBase64)pieces.push(Uint8Array.fromBase64(part))
    else{
      const data=atob(part),bytes=new Uint8Array(data.length)
      for(let j=0;j<data.length;j++)bytes[j]=data.charCodeAt(j)
      pieces.push(bytes)
    }
  }
  return URL.createObjectURL(new Blob(pieces,{type:'video/mp4'}))
}
// The final shot is locked off. Keep the branches at the right edge in
// front of the arriving 3D vehicle. Only sample the small region it crosses.
function foreground(video,width,height){
  // The occlusion coordinates were measured in the 1280 × 720 reference frame.
  const scale=width/1280,x=Math.round(1076*scale),y=Math.round(247*scale),w=width-x,h=Math.round(98*scale)
  const mask=document.createElement('canvas')
  mask.width=w;mask.height=h
  const ctx=mask.getContext('2d',{willReadFrequently:true})
  try{
    ctx.drawImage(video,-x,-y,width,height)
    const rgba=ctx.getImageData(0,0,w,h),a=rgba.data
    for(let i=0;i<a.length;i+=4){
      const b=a[i+2],top=i<4*w*Math.round(29*scale)
      // Dark olive leaves contrast with the blue railing and sunlit road.
      const opacity=Math.min((top?64-b:108-b)/(top?27:55),(137-Math.max(a[i],a[i+1]))/58)
      a[i+3]=255*Math.max(0,Math.min(1,opacity))
    }
    ctx.putImageData(rgba,0,0)
  }catch{
    // If decoded pixels are unavailable, still honor the main silhouette.
    mask.width=w
    ctx.beginPath()
    ctx.scale(scale,scale)
    for(const [u,v] of [[78,0],[204,0],[204,82],[52,78],[14,66],[48,35]])ctx.lineTo(u,v)
    ctx.fill()
  }
  return canvas=>{
    const overlay=canvas.getContext('2d')
    overlay.save()
    overlay.globalCompositeOperation='destination-out'
    overlay.drawImage(mask,x,y)
    overlay.restore()
  }
}
export function opening({notify,onStop}){
  const shell=$('#opening'),screen=$('#cinema'),video=$('#introVideo'),car=$('#arrival'),seek=$('#introSeek')
  const play=$('#toggleFilm'),begin=$('#beginFilm'),skip=$('#skipFilm')
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const full=$('#fullFilm')
  const header=$('header'),app=$('#app'),replay=$('#replayFilm')
  let rendered,after,anim,animationEnd=0,source,doneAt=0,epoch=0,manual=false,lastCar=-1,occlude
  const visible=()=>!shell.hidden
  const duration=()=>Number.isFinite(video.duration)?video.duration:24
  function fitFilm(){
    // Use a full-resolution car when the display can show the extra detail.
    const width=screen.clientWidth*devicePixelRatio>1280?1920:1280
    if(car.width!==width){car.width=width;car.height=width*9/16;occlude=null}
    const label=document.fullscreenElement?'退出全屏':'全屏观看'
    full.setAttribute('aria-label',label);full.title=label
    full.hidden=!document.fullscreenEnabled
    if(video.paused&&video.readyState>=2)draw(video.currentTime)
  }
  const sync=()=>{
    const t=video.currentTime
    seek.value=t;seek.max=duration()
    seek.style.setProperty('--part',(100*t/duration())+'%')
    $('#filmElapsed').textContent=format(t)
    $('#filmTotal').textContent=format(duration())
    const paused=video.paused&&!video.ended
    play.setAttribute('aria-label',paused?'播放片头':'暂停片头')
    play.querySelector('use').setAttribute('href',paused?'#triangle':'#pause')
  }
  function draw(time){
    if(!rendered||reduce.matches)return
    const age=time-21.95
    if(age>=0||lastCar>=0)rendered(car,Math.max(-1,age))
    if(age>=0&&age<1.85&&video.readyState>=2&&!video.seeking){
      occlude??=foreground(video,car.width,car.height)
      occlude(car)
    }
    lastCar=age
  }
  function repaint(){
    if(!visible()||doneAt)return
    sync();draw(video.currentTime)
    if(!video.paused)anim=requestAnimationFrame(repaint)
  }
  function stop(){
    if(!visible())return
    ++epoch
    cancelAnimationFrame(anim);cancelAnimationFrame(animationEnd)
    doneAt=0
    video.pause();shell.hidden=true
    // Do not compete with the campus download after an early skip.
    if(source&&!source.startsWith('blob:')&&video.networkState===video.NETWORK_LOADING){
      video.removeAttribute('src')
      video.load()
      source=null
    }
    shell.classList.remove('leaving')
    screen.getAnimations().forEach(a=>a.cancel())
    document.body.classList.remove('watching')
    header.inert=false;app.inert=false
    if(manual&&replay.offsetWidth)replay.focus({preventScroll:true})
    after?.()
    onStop?.()
  }
  function transition(){
    if(!visible()||doneAt)return
    if(reduce.matches||!rendered||$('#film').getBoundingClientRect().width===0){stop();return}
    cancelAnimationFrame(anim)
    sync();doneAt=performance.now()
    const token=epoch
    let shrinking=false
    function move(now){
      if(token!==epoch||!visible())return
      const elapsed=now-doneAt
      if(elapsed>=2020){stop();return}
      draw(duration()+elapsed/1000)
      if(!shrinking&&elapsed>850){
        shrinking=true
        const target=$('#film').getBoundingClientRect(),source=screen.getBoundingClientRect()
        const dx=target.left+target.width/2-(source.left+source.width/2)
        const dy=target.top+target.height/2-(source.top+source.height/2)
        const transform='translate('+dx+'px,'+dy+'px) scale('+(target.width/source.width)+')'
        shell.classList.add('leaving')
        if(screen.animate)screen.animate([
          {transform:'translate(0px,0px) scale(1)',borderRadius:'0px',offset:0},
          {transform,borderRadius:'46px',offset:1}
        ],{duration:1090,easing:'cubic-bezier(.65,0,.18,1)',fill:'forwards'})
      }
      animationEnd=requestAnimationFrame(move)
    }
    animationEnd=requestAnimationFrame(move)
  }
  function resume(){
    begin.hidden=true
    const here=epoch
    video.play().catch(err=>{
      if(here!==epoch||!visible()||err.name==='AbortError')return
      begin.hidden=false;sync()
    })
  }
  function toggle(){
    if(doneAt){stop();return}
    if(video.paused)resume()
    else video.pause()
  }
  function launch(user=false){
    if(visible())return
    manual=user
    ++epoch
    shell.hidden=false;doneAt=0;lastCar=-1
    shell.classList.add('awaiting')
    header.inert=true;app.inert=true;document.body.classList.add('watching')
    car.getContext('2d').clearRect(0,0,car.width,car.height)
    video.muted=true
    try{
      if(!source){source=filmSource();video.src=source}
      else video.currentTime=0
      fitFilm()
      sync();resume()
      if(user)skip.focus({preventScroll:true})
    }catch{stop();notify('暂时无法读取片头，已进入校园。')}
  }
  video.addEventListener('playing',()=>{
    if(!visible()){video.pause();return}
    begin.hidden=true
    shell.classList.remove('awaiting')
    cancelAnimationFrame(anim);repaint()
  })
  video.addEventListener('loadeddata',()=>{if(visible()){shell.classList.remove('awaiting');sync()}})
  video.addEventListener('waiting',()=>{if(visible()&&!video.seeking)shell.classList.add('awaiting')})
  video.addEventListener('pause',()=>{
    if(!visible()||video.ended)return
    cancelAnimationFrame(anim);sync();draw(video.currentTime)
  })
  video.addEventListener('seeking',()=>{if(visible()&&!doneAt)sync()})
  video.addEventListener('seeked',()=>{
    if(!visible()||doneAt)return
    sync();draw(video.currentTime)
    if(video.currentTime>=duration()-.02)transition()
  })
  video.addEventListener('ended',transition)
  video.addEventListener('error',()=>{
    if(visible()){stop();notify('浏览器无法播放这段片头，已进入校园。')}
    source=null
  })
  seek.oninput=()=>{
    if(doneAt){
      cancelAnimationFrame(animationEnd);doneAt=0;shell.classList.remove('leaving')
      screen.getAnimations().forEach(a=>a.cancel())
    }
    video.currentTime=+seek.value
    sync()
  }
  begin.onclick=resume;play.onclick=toggle;skip.onclick=stop;screen.onclick=toggle
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{full.hidden=true}
  }
  document.addEventListener('fullscreenchange',()=>{if(visible())fitFilm()})
  replay.onclick=()=>launch(true)
  document.addEventListener('keydown',e=>{
    if(!visible())return
    if(e.key==='Escape'){e.preventDefault();stop()}
    else if(e.code==='Space'&&!e.target.closest('button,input')){e.preventDefault();toggle()}
  })
  window.addEventListener('resize',()=>{if(visible()){if(doneAt)stop();else fitFilm()}})
  // Explicit links to a section go straight to that page.
  if(!location.hash&&!reduce.matches)launch()
  return {visible,stop,launch,bind:(renderer,onDone)=>{rendered=renderer;after=onDone}}
}
