import * as T from 'three'
import {loadWorld} from './world/index.js'
import {createCar} from './car/index.js'
import {roadMounts,setup,roads,basis,anchor,carPose,readingsAt,routeSpan,lanePoint,incoming} from './network.js'
import {makeClearance} from './clearance.js'
import {mounting} from './mounts.js'

const v=(...args)=>new T.Vector3(...args)
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
export const weatherNames={day:'晴天',dusk:'傍晚',rain:'雨天',fog:'大雾',night:'夜晚',wet:'雨夜'}
export const rigs=[
  {name:'门岗正面',label:'红棚外沿',min:138.35,max:144.28,y:7.46,low:1.3,high:1.96,x:140.4,z:1.85,fov:21,pitch:6,yaw:0,help:'沿红棚外沿平移。镜头高度受限于棚檐，移到立柱后方可能挡住视野。'},
  {name:'校名石旁',label:'花坛侧立杆',min:139,max:148.45,y:4.65,low:1.4,high:4.8,x:144.6,z:3.45,fov:27,pitch:19,yaw:21,help:'沿入校车道内侧护栏移动，支架在车道外。侧拍角度太大时，字符会挤在一起。'},
  {name:'车道上方',label:'架空横杆',min:144.65,max:149.9,y:7.36,low:4.5,high:6.8,x:146.2,z:5.4,fov:44,pitch:40,yaw:0,help:'在红棚前方移动横杆，保持车道净高。留意车辆接近时，车头是否滑出画面。'}
]
export const base=i=>{const {x,z,fov,pitch,yaw}=rigs[i];return {id:i,x,z,fov,pitch,yaw}}
export const startX=160, endX=146.75, lane=7.36
export const length=startX-endX
export const frameT=(p)=>(p.road?routeSpan:length)*3.6/p.speed
export const steps=p=>Math.floor(frameT(p)*5+.00001)
export const coords=(p)=>p.road?anchor(p).origin:[p.x,rigs[p.id].y,p.z]
export const housing=p=>p.road?roadMounts:rigs
export const nameOf=p=>housing(p)[p.id].name
export const variant=(p,i)=>p.road?setup(p.road,p.at,i,p.rev):base(i)

export async function createScene(bird,film,progress){
  const render=new T.WebGLRenderer({alpha:true,powerPreference:'high-performance',antialias:true})
  const scene=new T.Scene()
  const world=await loadWorld(T,render,scene,progress)
  const clearance=makeClearance(world.root)
  const equipment=mounting(scene,clearance.surface)
  const blocks=world.root.children.filter(o=>!o.isInstancedMesh&&!o.name.startsWith('_')&&o.name!=='wland'&&o.name!=='pitch')
    .map(o=>o.geometry.boundingBox).filter(b=>b&&b.max.z>4)
  function obscured(eye,target){
    const ray=new T.Ray(eye,target.clone().sub(eye).normalize())
    const hit=v(0,0,0)
    for(const b of blocks){
      if(b.containsPoint(eye)||ray.intersectBox(b,hit)&&hit.distanceTo(eye)<eye.distanceTo(target)-1)return true
    }
    return false
  }
  const vehicle=createCar()
  scene.add(vehicle.object)
  // Fit a perspective camera to the red canopy corners in the supplied last
  // shot. Layer 2 is just the live 3D car, its contact shadow and scene lights.
  const arrivalCam=new T.PerspectiveCamera(42.89,16/9,.1,180)
  arrivalCam.up.set(0,0,1)
  arrivalCam.position.set(133.50,5.433,2.848)
  const yaw0=14.93*Math.PI/180
  arrivalCam.lookAt(arrivalCam.position.clone().add(v(Math.cos(yaw0),Math.sin(yaw0),-Math.tan(8.025*Math.PI/180))))
  arrivalCam.layers.set(2)
  vehicle.object.traverse(obj=>obj.layers.enable(2))
  scene.traverse(obj=>{if(obj.isLight)obj.layers.enable(2)})
  const lens=new T.PerspectiveCamera(23,16/9,.12,2800)
  const eye=new T.PerspectiveCamera(35,16/9,.12,2800)
  for(const cam of [lens,eye])cam.up.set(0,0,1)
  const sky=bird.getContext('2d',{alpha:false})
  const fx=film.getContext('2d',{alpha:false,willReadFrequently:true})
  const defaults={a:-.74,e:.50,d:49,panX:0,panY:0}
  let orbit={...defaults}, light, lastPlate, w=0,h=0
  let viewpoint='gate'
  const atlas=new T.OrthographicCamera(-1,1,1,-1,.1,2600)
  const fog=new T.FogExp2(0xc6d5dc,.061)
  const frameCanvas=render.domElement
  // The car enters from the right, turns left onto the same entrance lane
  // as the simulation, then slows down. Nothing here is sent to the OCR.
  function arrival(canvas,t,plate){
    const c=canvas.getContext('2d')
    const W=canvas.width,H=canvas.height
    c.clearRect(0,0,W,H)
    if(t<0)return
    const radius=11.36,arc=radius*Math.PI/2
    const dist=t*10.2-.59*t*t
    const point=s=>{
      s-=5.25
      if(s<0)return [170,-4+s]
      if(s>arc)return [170-radius-(s-arc),lane]
      return [170-radius+radius*Math.cos(s/radius),-4+radius*Math.sin(s/radius)]
    }
    const [x,y]=point(dist),[u,wheelY]=point(dist-3.55)
    world.setLight('day',143,4);vehicle.setLights(false)
    if(lastPlate!==plate){vehicle.setPlate(plate);lastPlate=plate}
    vehicle.object.visible=true
    vehicle.object.position.set(x,y,.098)
    vehicle.object.rotation.z=Math.atan2(wheelY-y,u-x)
    vehicle.setDistance(dist)
    adjustSize(W,H)
    light=null;scene.fog=fog;fog.density=0
    render.setViewport(0,0,W,H);render.setScissor(0,0,W,H);render.setScissorTest(true)
    render.setClearColor(0,0);render.render(scene,arrivalCam);render.setScissorTest(false)
    c.drawImage(frameCanvas,0,h-H,W,H,0,0,W,H)
  }
  const adjustSize=(minWidth=1280,minHeight=720)=>{
    const ratio=Math.min(devicePixelRatio,1.7,1990/Math.max(1,bird.clientWidth))
    let W=Math.round(bird.clientWidth*ratio),H=Math.round(bird.clientHeight*ratio)
    if(W<5||H<5){W=1280;H=720}
    if(bird.width!==W||bird.height!==H){bird.width=W;bird.height=H}
    const width=Math.max(minWidth,W),height=Math.max(minHeight,H)
    if(width!==w||height!==h){w=width;h=height;render.setSize(w,h,false)}
  }
  function capture(ctx,cam,weather,aerial=false){
    const {width:W,height:H}=ctx.canvas
    // Keep one shader variant so that the first fog experiment does not
    // synchronously recompile the whole campus and the vehicle.
    fog.density=weather==='fog'?(aerial?Math.min(.016,1.1/Math.max(20,cam.position.z)):.061):0
    scene.fog=fog
    render.setViewport(0,0,W,H);render.setScissor(0,0,W,H);render.setScissorTest(true)
    render.render(scene,cam)
    render.setScissorTest(false)
    ctx.save()
    const rain=weather==='rain'||weather==='wet'
    if(rain)ctx.filter=weather==='rain'?'brightness(80%) saturate(70%) contrast(90%)':'brightness(89%) saturate(85%)'
    ctx.drawImage(frameCanvas,0,h-H,W,H,0,0,W,H)
    ctx.restore()
  }
  function place(p,n,carAt){
    const night=p.weather==='night'||p.weather==='wet'
    const dist=n*p.speed/18
    const pose=p.road?carPose(roads[p.road],carAt??readingsAt(p,n),p.rev):{x:startX-dist,y:lane,z:.098,angle:0}
    if(p.road){
      const dx=Math.cos(pose.angle),dy=Math.sin(pose.angle)
      // Blend the height over the wheelbase at the edge of raised decks.
      let raised=0
      for(let i=0;i<=8;i++){
        const t=.35+i*.46
        raised+=Math.max(0,clearance.surface(pose.x+dx*t,pose.y+dy*t).height-.084)
      }
      pose.z+=raised/9
    }
    const target=carAt==null?(p.road?coords(p):[143,4]):[pose.x,pose.y]
    world.setLight(night?'night':p.weather==='dusk'?'dusk':'day',...target.slice(0,2),carAt!=null)
    if(light!==p.weather){
      light=p.weather
      world.setWet(light==='rain'||light==='wet')
      vehicle.setLights(night||light==='dusk'||light==='fog')
    }
    if(p.plate!==lastPlate){vehicle.setPlate(p.plate);lastPlate=p.plate}
    vehicle.object.visible=true
    vehicle.object.position.set(pose.x,pose.y,pose.z)
    vehicle.object.rotation.z=pose.angle
    vehicle.setDistance(dist)
    world.setClock(n*.2)
    adjustSize()
    return pose
  }
  function camera(p,n,target=film,carAt,mount=p){
    place(p,n,carAt)
    equipment.update(null)
    const L=p.width
    if(target.width!==L){target.width=L;target.height=L*9/16}
    const [x,y,z]=coords(mount),yaw=mount.road?anchor(mount).heading:mount.yaw
    const {pitch,fov}=mount,t=Math.PI/180
    lens.position.set(x,y,z)
    lens.lookAt(x+Math.cos(t*yaw),y+Math.sin(t*yaw),z-Math.tan(t*pitch))
    lens.fov=fov;lens.updateProjectionMatrix()
    const ctx=target===film?fx:target.getContext('2d',{alpha:false,willReadFrequently:true})
    capture(ctx,lens,p.weather)
    weatherFX(ctx,p.weather,n,false)
    // Geometry for the on-screen explanation only. The classifier always
    // receives the unmarked camera canvas, including when the plate is hidden.
    const plate=vehicle.plateMesh.localToWorld(v(0,0,0))
    const sight=lens.position.clone().sub(plate)
    const distance=sight.length(),forward=v(-1,0,0).applyQuaternion(vehicle.object.quaternion)
    const oblique=Math.acos(clamp(forward.dot(sight.normalize()),-1,1))*180/Math.PI
    return {distance,oblique}
  }
  function clipCenter(p){
    const r=roads[p.road],front=coords(p)
    const middle=lanePoint(r,incoming(p,12),p.rev)
    const first=lanePoint(r,incoming(p,22),p.rev)
    return v(.43*front[0]+.37*middle[0]+.2*first[0],.43*front[1]+.37*middle[1]+.2*first[1],1.15)
  }
  function overhead(p,n,editing,locked=false){
    place(p,n)
    equipment.update(p.road?[p]:[])
    const W=bird.width,H=bird.height,short=W/H<1
    const {a,e,d}=orbit
    const rad=d*(short?1.17:1)
    let q=editing?v(144,3.8,0):short?v(144,4.4,-1.5):v(142.7,-3.5,1.95)
    if(p.road)q=clipCenter(p)
    if(editing&&matchMedia('(min-width:851px)').matches){
      const dx=rad*2*Math.tan((short?51:34)*Math.PI/360)*Math.min(120,bird.clientWidth*.195)/bird.clientHeight
      q.x+=Math.sin(a)*dx;q.y-=Math.cos(a)*dx
    }
    q.x+=orbit.panX;q.y+=orbit.panY
    if(!locked){
      eye.aspect=W/H;eye.fov=short?51:34;eye.updateProjectionMatrix()
      eye.position.set(q.x+rad*Math.cos(e)*Math.cos(a),q.y+rad*Math.cos(e)*Math.sin(a),q.z+rad*Math.sin(e))
      eye.lookAt(q)
    }
    capture(sky,eye,p.weather,true)
    weatherFX(sky,p.weather,n,true)
  }
  function panorama(p,n,sector,active){
    place(p,n);equipment.update(active)
    const {a,e,d,panX,panY}=orbit
    const short=bird.width/bird.height<1
    const west=sector==='west'
    const q=v((west?-278:20)+panX,panY+(west?2:0),4)
    eye.aspect=bird.width/bird.height;eye.fov=short?56:43
    const D=d*(short?1.35:1)
    eye.position.set(q.x+D*Math.cos(e)*Math.cos(a),q.y+D*Math.cos(e)*Math.sin(a),q.z+D*Math.sin(e))
    eye.lookAt(q);eye.updateProjectionMatrix()
    capture(sky,eye,p.weather,true);weatherFX(sky,p.weather,n,true)
  }
  function cruise(p,at,mode,active){
    const r=roads[p.road],rear=p.rev?-1:1
    const n=(p.rev?r.length-at:at)*18/p.speed
    const a=place(p,n,at)
    equipment.update(active)
    const b=basis(r,at-2*rear,p.rev)
    const portrait=bird.width/bird.height<.95
    const dz=mode===0?5.8:mode===1?11:28
    const distance=mode===0?(portrait?13:11.6):mode===1?14:4
    const lateral=mode===1?9:0
    const ahead=basis(r,at+4*rear,p.rev)
    eye.aspect=bird.width/bird.height;eye.fov=mode===2?60:mode===1?48:54;eye.updateProjectionMatrix()
    eye.position.set(a.x-b.dx*distance+b.nx*lateral,a.y-b.dy*distance+b.ny*lateral,dz)
    if(mode===1&&obscured(eye.position,v(a.x,a.y,1))){
      eye.position.set(a.x-b.dx*distance-b.nx*lateral,a.y-b.dy*distance-b.ny*lateral,dz)
    }
    if(obscured(eye.position,v(a.x,a.y,1))){
      eye.position.set(a.x-b.dx*7,a.y-b.dy*7,dz+2)
    }
    const forward=mode===0?(portrait?-.7:-1.65):mode===1?-.9:1
    eye.lookAt(a.x+ahead.dx*forward,a.y+ahead.dy*forward,.58)
    capture(sky,eye,p.weather,true)
    weatherFX(sky,p.weather,n,true)
  }
  function mapImage(canvas){
    const X=-151,Y=-3,W=704,H=752
    const ctx=canvas.getContext('2d',{alpha:false})
    canvas.width=1408;canvas.height=1504
    w=Math.max(w,canvas.width);h=Math.max(h,canvas.height)
    render.setSize(w,h,false)
    light=null
    equipment.update(null);vehicle.object.visible=false
    world.setLight('day');world.setWet(false)
    Object.assign(atlas,{left:-W/2,right:W/2,bottom:-H/2,top:H/2})
    atlas.position.set(X,Y,610);atlas.lookAt(X,Y,0);atlas.updateProjectionMatrix()
    capture(ctx,atlas,'day',true)
    return {X,Y,W,H}
  }
  function unproject(x,y,z=.1){
    const pt=v(x/bird.clientWidth*2-1,1-y/bird.clientHeight*2,.1).unproject(eye)
    pt.sub(eye.position)
    if(pt.z>=-.0001)return null
    return pt.multiplyScalar((z-eye.position.z)/pt.z).add(eye.position).toArray()
  }
  function project(P){
    const {x,y,z}=v(...P).project(eye)
    return [(1+x)/2*bird.clientWidth,(1-y)/2*bird.clientHeight,z]
  }
  // Synthetic annotation for the dataset inspector only. Neither recognizer
  // receives these points. Occlusion cuts are not computed by this projection.
  function plateOutline(image){
    return [[-.22,.07],[.22,.07],[.22,-.07],[-.22,-.07]].map(([x,y])=>{
      const a=vehicle.plateMesh.localToWorld(v(x,y,0)).project(lens)
      return [Math.round(image.width*(1+a.x)/2),Math.round(image.height*(1-a.y)/2)]
    })
  }
  const drag=(dx,dy)=>{orbit.a-=dx*.006;orbit.e=clamp(orbit.e+dy*.005,.14,1.56)}
  const pan=(dx,dy)=>{
    const W=bird.clientWidth/2,H=bird.clientHeight/2
    const a=unproject(W,H),b=unproject(W+dx,H+dy)
    if(a&&b){
      orbit.panX=clamp(orbit.panX+a[0]-b[0],-690,690)
      orbit.panY=clamp(orbit.panY+a[1]-b[1],-740,740)
    }
  }
  const zoom=delta=>{orbit.d=clamp(orbit.d*Math.exp(delta*.001),11,viewpoint==='wide'?1320:490)}
  const reset=(p={},view='lab')=>{
    viewpoint=view
    orbit={...defaults}
    if(view==='wide')Object.assign(orbit,{a:-.32,e:.615,d:353})
    else if(p.road){
      const b=basis(roads[p.road],p.at,p.rev)
      const q=clipCenter(p)
      const front=v(...coords(p)),back=v(...lanePoint(roads[p.road],incoming(p,22),p.rev,.95))
      const options=[[2.05,1.01],[-2.05,1.01],[1.68,1.19],[-1.68,1.19],[1.78,1.42],[-1.78,1.42],[1.58,1.55]]
      let best=1e4
      for(const [rel,e] of options){
        const a=b.dir+rel,d=47
        const camera=q.clone().add(v(Math.cos(e)*Math.cos(a)*d,Math.cos(e)*Math.sin(a)*d,Math.sin(e)*d))
        const cost=+obscured(camera,q)*3 + +obscured(camera,front)*2 + +obscured(camera,back) + e*.15
        if(cost<best){Object.assign(orbit,{a,e,d});best=cost}
      }
    }
  }
  return {camera,overhead,panorama,cruise,mapImage,project,unproject,drag,pan,zoom,reset,plateOutline,clearance,arrival}
}

// Deterministic sensor simulation. Neither the target string nor its 3D position is available here.
function weatherFX(ctx,mode,n,far){
  const {width:w,height:h}=ctx.canvas,r=w/1280
  const rain=mode==='rain'||mode==='wet'
  const night=mode==='night'||mode==='wet'
  if(!rain&&(!night||far))return
  let seed=8156+n*397
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  ctx.save()
  if(rain){
    ctx.lineWidth=r*.95
    for(let i=0;i<(far?400:760);i++){
      const x=rand()*w,y=rand()*h,b=(3+rand()*15)*r
      ctx.strokeStyle='rgba(215,236,251,'+(.07+rand()*.30)+')'
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-b*.23,y+b);ctx.stroke()
    }
    if(!far){
      seed=12925
      for(let i=0;i<85;i++){
        const a=rand()*w,b=(rand()*h+n*r*.16)%h,d=(1+rand()**4*8)*r
        const g=ctx.createRadialGradient(a,b,0,a,b,d)
        g.addColorStop(0,'#bfd7e30a');g.addColorStop(.8,'#39638330');g.addColorStop(1,'#f6faff6a')
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(a,b,d,0,7);ctx.fill()
      }
    }
  }
  if(night&&!far){
    const image=ctx.getImageData(0,0,w,h),data=image.data
    for(let i=0;i<data.length;i+=4){
      const noise=(rand()+rand()-1)*16
      data[i]+=noise;data[i+1]+=noise;data[i+2]+=noise
    }
    ctx.putImageData(image,0,0)
  }
  ctx.restore()
}
