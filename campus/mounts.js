import * as T from 'three'
import {anchor,roads,basis,shift,lanePoint,incoming,CLIP_START,CLIP_END,widthAt,interval} from './network.js'

const vec=(...p)=>new T.Vector3(...p)
const colors={}
function solid(name){
  return colors[name]??=new T.MeshStandardMaterial({color:name,roughness:.6,metalness:.16,side:T.DoubleSide})
}
const barGeom=new T.CylinderGeometry(1,1,1,12), housing=new T.BoxGeometry(1,1,1)
function bar(parent,a,b,r,color){
  const obj=new T.Mesh(barGeom,solid(color))
  const dir=vec(...b).sub(vec(...a))
  obj.scale.set(r,dir.length(),r)
  obj.quaternion.setFromUnitVectors(vec(0,1,0),dir.normalize())
  obj.position.copy(vec(...a).lerp(vec(...b),.5))
  parent.add(obj)
}
function cube(parent,x,y,z,w,d,h,color){
  const o=new T.Mesh(housing,solid(color))
  o.scale.set(w,d,h);o.position.set(x,y,z);parent.add(o)
}
function pole(){
  const g=new T.Group()
  const head=new T.Group()
  cube(head,-.155,0,0,.36,.21,.177,0xe9eee8)
  cube(head,-.13,0,.099,.43,.236,.032,0xfcfcff)
  cube(head,.025,0,0,.064,.185,.145,0x152731)
  bar(head,[.035,0,0],[.065,0,0],.06,0x2b3944)
  bar(head,[.066,0,0],[.075,0,0],.048,0x000d1c)
  cube(head,-.192,0,.119,.107,.128,.015,0xffc738)
  g.add(head)
  g.userData.head=head
  return g
}
function hardware(p,surface){
  const g=pole()
  const {origin:[x,y,z],foot:[ax,ay],heading}=anchor(p)
  const m=g.userData.head
  m.position.set(x,y,z)
  m.rotation.order='ZYX'
  m.rotation.set(0,p.pitch*Math.PI/180,heading*Math.PI/180)
  const end=p.id===2?z+.46:z-.26
  const floor=surface(ax,ay).height
  const plate=[ax,ay,floor+.024]
  bar(g,plate,[ax,ay,end],.066,0xaab4b7)
  bar(g,plate,[ax,ay,.52],.12,0x3a4952)
  bar(g,[ax,ay,.28],[ax,ay,.37],.122,0xffc739)
  cube(g,ax,ay,floor+.034,.33,.33,.068,0x303c48)
  if(p.id===2){
    bar(g,[ax,ay,end],[x,y,end],.07,0xbbc4ce)
    bar(g,[ax,ay,end-.94],[(x+ax)/2,(y+ay)/2,end],.043,0x7c909e)
    bar(g,[x,y,end],[x,y,z],.048,0x1e2c30)
  }else bar(g,[ax,ay,end],[x,y,z],.042,0x283642)
  return g
}
export function mounting(scene,surface){
  const group=new T.Group()
  scene.add(group)
  let key=''
  return {
    update(cams){
      if(!cams?.length){group.visible=false;return}
      const id=cams.map(c=>[c.id,c.road,c.rev,c.at,c.setback,c.z,c.pitch,c.yaw].join('_')).join(';')
      group.visible=true
      if(id===key)return
      group.clear()
      for(const c of cams)if(c.road)group.add(hardware(c,surface))
      key=id
    }
  }
}

export function overlay(sim,p,n,rows,editing=true){
  if(!p.road)return ''
  const r=roads[p.road],proj=sim.project
  const line=(pts,color,width,dash='',alpha=1)=>{
    const projected=pts.map(proj)
    if(!projected.every(v=>v[2]>-1&&v[2]<1))return ''
    return '<polyline points="'+projected.map(v=>v[0].toFixed(1)+','+v[1].toFixed(1)).join(' ')+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'" opacity="'+alpha+'" fill="none"/>'
  }
  const {origin,foot,heading}=anchor(p)
  const axis=heading*Math.PI/180
  const tip=(theta,radius)=>[origin[0]+Math.cos(theta)*radius,origin[1]+Math.sin(theta)*radius,.16]
  const hf=Math.atan(Math.tan(p.fov*Math.PI/360)*16/9)
  const length=Math.min(26,Math.max(6,(p.z-.18)/Math.max(.02,Math.tan((p.pitch-p.fov/2)*Math.PI/180))))
  const fov=[foot.slice(),tip(axis-hf,length),tip(axis+hf,length)]
  fov[0]=[origin[0],origin[1],.16]
  const path=fov.map(proj)
  let code='<svg class="mount">'
  if(editing&&path.every(a=>a[2]<1&&a[2]>-1)){
    code+='<polygon points="'+path.map(v=>v.slice(0,2).join(',')).join(' ')+'" fill="#ffe58a" opacity=".16" stroke="none"/>'
    code+=line([fov[1],fov[0],fov[2]],'#ffe280',1.5,'6 6',.9)
    code+=line([origin,tip(axis,Math.min(length,11))],'#ffe280',1.5,'3 6')
    code+=line([origin,foot],'#f7fffa',1.7,'5 5')
  }
  const normal=incoming(p,CLIP_END),b=basis(r,normal,p.rev)
  const pathWidth=.43*widthAt(r,normal)
  code+=line([shift(b,0,-pathWidth,.18),shift(b,0,pathWidth,.18)],'#fff',2.7,'6 4')
  const trace=[]
  for(let j=0;j<=44;j++)trace.push(lanePoint(r,incoming(p,CLIP_START-j/2),p.rev,.18))
  code+=line(trace,'#102632',5,'',.42)+line(trace,'#f4fffd',2,'5 6',.89)
  for(let i=0;i<rows.length;i++){
    if(!rows[i])continue
    const a=CLIP_START-i*p.speed/18, end=Math.max(CLIP_END,a-p.speed/18+.04)
    code+=line([lanePoint(r,incoming(p,a),p.rev,.22),lanePoint(r,incoming(p,end),p.rev,.22)],({ok:'#60efb4',miss:'#ffb840',none:'#f5786e'})[rows[i].status],5)
  }
  const limits=interval(r,p.rev)
  const low=Math.max(limits[0],p.at-18),high=Math.min(p.at+18,limits[1])
  const rail=Array.from({length:24},(_,j)=>anchor({...p,at:low+j*(high-low)/23}).foot)
  code+=line(rail,'#103529',5,'',.7)+line(rail,'#58efbe',2.8)
  return code+'</svg>'
}
