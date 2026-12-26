// Coordinates and road widths in metres, from the supplied exterior model's
// site.py. Preserve the source's local corner treatment before lane offsets.
// No pedestrian ribbons, courtyards or public highways are part of the network.
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
export const hypot=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const blend=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]
function smooth(source){
  let path=source
  if(path.length>2){
    const clipped=[path[0]]
    for(let i=1;i<path.length-1;i++){
      for(const j of [-1,0,1]){
        const a=path[i],b=path[i+j]
        clipped.push(blend(a,b,Math.min(.4,17/Math.max(.1,hypot(a,b)))))
      }
    }
    path=[...clipped,path.at(-1)]
  }
  for(let k=0;k<2;k++){
    const expanded=[path[0]]
    for(let j=1;j<path.length;j++)expanded.push(blend(path[j-1],path[j],.25),blend(path[j-1],path[j],.75))
    path=[...expanded,path.at(-1)]
  }
  return path.filter((a,i)=>!i||hypot(a,path[i-1])>.002)
}

const east=smooth([[124,117],[-3,117],[-19,110],[-19,79],[-19,63],[-80,65],[-80,-68],[-17,-68],[-17,-109],[3,-117],[112,-117],[127,-127],[131,-338],[-116,-354]])
const first=smooth([[120,3],[120,-96],[119,-110],[104,-111]]).reverse()
const second=smooth([[120,1],[124,119],[134,252],[142,258],[155,259]])
const spine=[...first.filter(a=>a[1]<0),[120,0],...second]
const upper=smooth([[119,119],[112,115],[-21,115],[-29,130],[-29,215],[34,209],[49,195],[128,190]])
const lower=smooth([[128,-190],[20,-190],[17,-231],[11,-245],[-32,-252],[-46,-267],[-51,-324],[-57,-350]])
const west=smooth([[-455,-181],[-472,-173],[-469,179],[-449,187],[-178,187],[-143,122],[-112,75],[-112,-162],[-130,-178],[-455,-181]])
// The outer corner of the west court touches the original path. Follow
// the same shallow detour in both the rendered pavement and the lane model.
export function curveShift(x,y){
  return x>-173&&x<-98&&Math.abs(y-110)<32?3.55*(1+Math.cos((y-110)*Math.PI/32)):0
}
for(const p of west)p[0]+=curveShift(...p)
const westN=smooth([[-469,182],[-472,285],[-458,347],[-159,344],[-131,334],[-131,301],[-188,224],[-470,223]])
const westS=smooth([[-460,-183],[-465,-333],[-450,-354],[-154,-345],[-125,-336]])
// Include the same approach through the east gate as the original measurement.
// Two hand-fitted arcs join the model's driveway to the campus road.
const approach=[[165,7.36],[150,7.36],[138,7.36]]
const entrance=smooth([[133,7.36],[120.2,7.3],[120.8,24]])
const northArc=[...approach,...entrance,...spine.filter(a=>a[1]>24)]
const southArc=[...approach,...smooth([[133,7.36],[120.24,7.2],[120,-14]]),...spine.filter(a=>a[1]<-14).reverse()]
const inside=[...approach,...entrance]
const bendJourney=[...inside,...smooth([[120.8,24],[124,116.1],[110,116],[-21,115],[-29,130],[-29,199],[-26.50,215],[-29,227],[-29,274],[18,274],[129,261]]).slice(1)]
const bridgeJourney=smooth([[-383,187],[-287.16,187],[-288.35,198],[-288.85,214.5],[-289,223.7],[-211,223.5]])
const sportJourney=[...southArc.filter(d=>d[1]>-96),...smooth([[120,-96],[119,-109],[108.5,-110],[108.5,-117],[125.8,-125.5],[129,-190],[20,-190],[17,-231]])]
const arcEntry=new Set(['northbound','southbound','bendJourney','sportJourney'])
const combined=new Set(['bendJourney','sportJourney','bridgeJourney'])
const TURNS={
  northbound:['东门至北区','东门入口 → 东吴门 → 北区公寓',7,northArc,[122,52]],
  southbound:['东门至教学楼','东门入口 → 东吴门南侧 → 教学中心',7,southArc,[120,-44]],
  bendJourney:['东门至北岸弯道','东门入口 → 学术交流中心 → 北区公寓 → 河岸弯道',7,bendJourney,[-29,256]],
  sportJourney:['东门至体育馆','东门入口 → 教学中心 → 体育馆 → 篮球场',7,sportJourney,[65,-190]],
  main:['东侧主路','教学中心 → 东吴门 → 北区公寓',7,spine,[121,40]],
  loop:['一期环路','学术交流中心 → 双塔西侧 → 教学区 → 田径场 → 南区公寓',6.7,east,[67,-117]],
  north:['北区生活路','北区路口 → 公寓西侧 → 六号公寓北侧',6,upper,[-29,167]],
  top:['北区沿河弯道','四号公寓 → 五号公寓 → 北侧河道',5.4,smooth([[-29,216],[-29,274],[18,274],[129,261]]),[62,269]],
  grove:['北侧林荫路','生活区南口 → 河岸林荫路',5.3,smooth([[-29,117],[-33,85],[-78,85],[-80,49]]),[-62,85]],
  gym:['体育馆与球场','体育馆 → 篮球场 → 南区公寓',5.8,lower,[65,-190]],
  dining:['食堂与车棚','食堂东侧 → 单车棚 → 体育馆西侧',6,smooth([[-8,-117],[-8,-161],[9,-171],[21,-190],[27,-190]]),[-8,-151]],
  flats:['南区公寓路','一号公寓 → 河岸转角 → 三号公寓西侧',5.3,smooth([[-49,-281],[-103,-280],[-121,-271],[-127,-223]]),[-94,-280]],
  fork:['公寓间支路','西侧岸边 → 公寓间岔口',4,smooth([[-124,-245],[-85,-245],[-43,-258]]),[-80,-247]],
  court:['二期庭院环线','西侧林荫道 → 北岸 → 创发回廊 → 南岸',6,west,[-310,187]],
  college:['二期北区路','西北岸 → 公寓 → 二期食堂 → 球场',7,westN,[-140,331]],
  bridgeJourney:['二期跨河联络路','北庭院 → 跨河桥 → 北岸公寓',6.8,bridgeJourney,[-289,207]],
  avenue:['二期公寓横路','西侧球场 → 北区公寓 → 食堂南侧',6,smooth([[-414,286],[-144,286]]),[-230,286]],
  south:['二期南环路','西南角 → 南岸 → 钟楼南侧',6,westS,[-327,-351]],
  river:['二期南岸路','庭院南侧 → 河岸 → 东侧弯道',6,smooth([[-447,-184],[-193,-184],[-187,-250],[-166,-265],[-119,-263]]),[-191,-227]],
  clock:['二期钟楼路','南岸 → 钟楼东侧 → 南环路',7,smooth([[-292,-187],[-292,-354]]),[-292,-286]],
  woods:['二期西南林间路','河岸 → 林地 → 钟楼南侧',6,smooth([[-465,-243],[-405,-243],[-400,-315],[-296,-319]]),[-399,-294]]
}
const {PI}=Math,rad=180/PI
export const normalizeAngle=(a)=>(a%360+540)%360-180
export const roads=Object.fromEntries(Object.entries(TURNS).map(([key,[name,summary,width,points,focus]],index)=>{
  const chain=[0]
  for(let j=1;j<points.length;j++)chain.push(chain[j-1]+hypot(points[j-1],points[j]))
  const length=chain.at(-1)
  const r={key,name,summary,width,points,chain,length,focus,index,west:points[0][0]<-130,entry:arcEntry.has(key),combined:combined.has(key)}
  return [key,r]
}))
export const roadList=Object.values(roads)
export function pathPoint(r,s){
  const i=clamp(r.chain.findIndex(d=>d>=Math.min(r.length,Math.max(0,s))),1,r.chain.length-1)
  return blend(r.points[i-1],r.points[i],(s-r.chain[i-1])/(r.chain[i]-r.chain[i-1]))
}
export function projectRoad(r,target){
  let best={road:r.key,distance:Infinity}
  for(let i=1;i<r.points.length;i++){
    const a=r.points[i-1],b=r.points[i],dx=b[0]-a[0],dy=b[1]-a[1]
    const k=clamp(((target[0]-a[0])*dx+(target[1]-a[1])*dy)/(dx*dx+dy*dy),0,1)
    const point=blend(a,b,k)
    const distance=hypot(point,target)
    if(distance<best.distance)best={road:r.key,at:r.chain[i-1]+k*(r.chain[i]-r.chain[i-1]),point,distance}
  }
  return best
}
for(const r of roadList)r.anchor=projectRoad(r,r.focus).at
export function nearestRoad(target,active,region){
  let best,score=Infinity
  for(const r of roadList){
    if(region==='east'&&r.west||region==='west'&&!r.west)continue
    const q=projectRoad(r,target)
    const evalScore=q.distance-(active===r.key?2:0)+(r.entry?.35:0)+(r.combined?.9:0)
    if(evalScore<score){best=q;score=evalScore}
  }
  return best
}
// Coordinates along the road are always measured from the authored start.
// The right vector follows the driving direction; reversing also changes lane.
export function basis(r,at,rev=false){
  const point=pathPoint(r,at)
  const a=pathPoint(r,at-1.35),b=pathPoint(r,at+1.35),inv=(rev?-1:1)/hypot(a,b)
  const dx=(b[0]-a[0])*inv,dy=(b[1]-a[1])*inv
  return {x:point[0],y:point[1],dx,dy,dir:Math.atan2(dy,dx),nx:dy,ny:-dx}
}
export const shift=(b,s,l,z)=>[b.x+s*b.dx+l*b.nx,b.y+s*b.dy+l*b.ny,z]
export function widthAt(r,at){
  if(!r.combined)return r.width
  const [x,y]=pathPoint(r,at)
  if(r.key==='bridgeJourney')return 6+clamp((y-208)/13,0,1)
  if(r.key==='bendJourney')return 7-clamp((117-x)/14,0,1)*.35-clamp((y-135)/30,0,1)*.65-clamp((y-210)/15,0,1)*.6
  return 7-clamp((-y-106)/19,0,1)*.3-clamp((-y-171)/20,0,1)*.9
}
function offset(r,at){
  const width=widthAt(r,at)
  let amount=clamp(width*.225,.37,1.61)
  if(width<4.8)amount=.25
  if(r.entry)amount*=clamp((at-36)/10,0,1)
  if(r.key==='bendJourney')amount*=.19+.81*clamp(Math.abs(pathPoint(r,at)[1]-215)/8,0,1)
  if(r.key==='sportJourney'){
    const [x,y]=pathPoint(r,at)
    if(y>-138)amount*=.26+.74*clamp((x-109)/10,0,1)
  }
  return amount
}
export function lanePoint(r,at,rev=false,h=.102){
  return shift(basis(r,at,rev),0,offset(r,at),h)
}
export function carPose(r,at,rev=false){
  const [x,y,z]=lanePoint(r,at,rev)
  const rear=lanePoint(r,at+(rev?3.55:-3.55),rev)
  return {x,y,z,angle:Math.atan2(rear[1]-y,rear[0]-x)}
}
export const incoming=(p,dist)=>p.at+(p.rev?1:-1)*dist
export const CLIP_START=24,CLIP_END=2
export const routeSpan=CLIP_START-CLIP_END
export function interval(r,rev=false){
  return rev?[r.entry?35:1.5,r.length-29]:[r.entry?35:29,r.length-1.5]
}
export const sidings=['近侧','对侧','横杆']
export const roadMounts=[
 {name:'近侧路肩',label:'近侧立杆',low:1.4,high:5.5,z:2.1,fov:20},
 {name:'对侧路肩',label:'对侧立杆',low:1.4,high:5.5,z:3.15,fov:24},
 {name:'架空横杆',label:'高位悬臂',low:4.5,high:7.2,z:5.3,fov:31}
]
const sharedShoulders={
  loop:['north'],north:['loop'],court:['river'],river:['court'],
  bendJourney:['main','loop','north','top'],sportJourney:['main','loop','gym'],
  bridgeJourney:['court','college']
}
function shoulder(r,b,at,side){
  const half=widthAt(r,at)*.5
  let edge=half
  for(const key of sharedShoulders[r.key]||[]){
    const route=roads[key],q=projectRoad(route,[b.x,b.y])
    if(q.distance>half+route.width*.5)continue
    const other=basis(route,q.at)
    if(Math.abs(b.dx*other.dx+b.dy*other.dy)<.955)continue
    const l=side*((other.x-b.x)*b.nx+(other.y-b.y)*b.ny)
    edge=Math.max(edge,l+route.width*.5)
  }
  return edge
}
export function anchor(p){
  const r=roads[p.road],b=basis(r,p.at,p.rev)
  const side=p.id===1?-1:1
  const ray=side*(shoulder(r,b,p.at,side)+(p.setback??.45))
  const foot=shift(b,0,ray,.11)
  const origin=shift(b,0,p.id===2?offset(r,p.at):ray,p.z)
  const heading=normalizeAngle(b.dir*rad+180+(p.yaw||0))
  return {b,foot,origin,heading}
}
export function aim(p,dist=11.5){
  const {b,origin:[x,y]}=anchor(p)
  const target=lanePoint(roads[p.road],incoming(p,dist),p.rev)
  const dx=target[0]-x,dy=target[1]-y
  return {yaw:Math.round(normalizeAngle(Math.atan2(dy,dx)*rad-b.dir*rad-180)*10)/10,pitch:Math.round(Math.atan2(p.z-.648,Math.hypot(dx,dy))*rad*10)/10}
}
export function setup(key,at,id=0,rev,keep={}){
  const r=roads[key]
  const s=at??r.anchor
  const reverse=rev??(s<29)
  const d=roadMounts[id]
  const p={road:key,id,rev:reverse,at:+clamp(s,...interval(r,reverse)).toFixed(2),z:keep.z??d.z,fov:keep.fov??d.fov,setback:keep.setback??.45}
  return {...p,...aim(p)}
}
export function kit(p){
  const fields=p.road?['road','at','rev','id','z','yaw','pitch','fov','setback']:['id','x','z','yaw','pitch','fov']
  return Object.fromEntries(fields.map(k=>[k,p[k]]))
}
export function readingsAt(p,n){return incoming(p,CLIP_START-n*p.speed/18)}
export function lengthTable(r){
  return Array.from({length:Math.ceil(r.length/2)+1},(_,i)=>pathPoint(r,Math.min(i*2,r.length)))
}
export const university=[
  {name:'东门',road:null,xy:[142,0]},
  {name:'东吴门北侧',road:'northbound',xy:[121.6,45]},
  {name:'东吴门南侧',road:'southbound',xy:[120,-52]},
  {name:'教学中心',road:'loop',xy:[61,-117]},
  {name:'学术交流中心',road:'loop',xy:[62,117]},
  {name:'科创双塔',road:'loop',xy:[-80,-14]},
  {name:'一期食堂',road:'dining',xy:[-8,-151]},
  {name:'体育馆',road:'gym',xy:[70,-190]},
  {name:'田径场',road:'loop',xy:[130,-256]},
  {name:'南区公寓',road:'flats',xy:[-82,-280]},
  {name:'北区公寓',road:'north',xy:[-29,167]},
  {name:'北岸弯道',road:'top',xy:[18,274]},
  {name:'二期庭院',road:'court',xy:[-202,187]},
  {name:'二期食堂',road:'college',xy:[-131,316]},
  {name:'钟楼',road:'clock',xy:[-292,-276]}
].map((x,i)=>({...x,i,at:x.road?projectRoad(roads[x.road],x.xy).at:null}))
export function landmark(p){
  if(!p.road)return '东门入口'
  const r=roads[p.road],point=pathPoint(r,p.at)
  return university.find(t=>t.road===p.road&&hypot(point,t.xy)<28)?.name||r.name
}
export function lateralVector(p){
  const {heading}=anchor(p)
  return heading/rad
}
export function chainage(r,s,rev){
  return rev?r.length-s:s
}

// A fixed physical post can serve several itineraries. Only accept a shared
// lane when the car approaches from the same direction and the lane aligns.
export function matchStation(p,target,rev){
  if(!p.road)return null
  if(p.road===target.key)return p.rev===rev?{...p}:null
  const src=roads[p.road]
  const a=basis(src,p.at,p.rev),q=projectRoad(target,[a.x,a.y])
  const d=chainage(target,q.at,rev)
  if(q.distance>2.25||d<29||d>target.length-1.5)return null
  const b=basis(target,q.at,rev)
  if(b.dx*a.dx+b.dy*a.dy<.982)return null
  const candidate={...kit(p),road:target.key,at:q.at,rev}
  for(const dist of [0,6,13]){
    const m=lanePoint(src,incoming(p,dist),p.rev)
    const n=lanePoint(target,incoming(candidate,dist),rev)
    if(hypot(m,n)>.85)return null
  }
  return {...candidate,source:kit(p)}
}
