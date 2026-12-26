import {roads,roadList,projectRoad,anchor,interval} from './network.js'

// Spatial index of road-side furniture, trees, façades and bridge rails.
// Limit checks to the ground and pole. A camera that sees foliage, sun glare
// or no car at all remains a legitimate experiment.
export function makeClearance(root) {
  const cells=new Map(),scale=4,key=(x,y)=>x*2048+y
  // Ground tests use the actual triangles, so a pavement crossing a water
  // ribbon supports a pole, but water beyond the edge of that pavement does not.
  const floors=new Map(),block=12
  function floorFace(q,i,height,water){
    const x=q[i],y=q[i+1],a=q[i+3]-x,b=q[i+4]-y,c=q[i+6]-x,d=q[i+7]-y
    const det=a*d-b*c
    if(Math.abs(det)<1e-7)return
    const face={x,y,a:a/det,b:b/det,c:c/det,d:d/det,height,water}
    for(let u=Math.floor((x+Math.min(0,a,c))/block);u<=Math.floor((x+Math.max(0,a,c))/block);u++)
      for(let v=Math.floor((y+Math.min(0,b,d))/block);v<=Math.floor((y+Math.max(0,b,d))/block);v++){
        const idx=key(u,v)
        if(!floors.has(idx))floors.set(idx,[])
        floors.get(idx).push(face)
      }
  }
  function surface(x,y){
    let height=.012,water=false,paved=false,road=false
    const faces=floors.get(key(Math.floor(x/block),Math.floor(y/block)))||[]
    for(const f of faces){
      const dx=x-f.x,dy=y-f.y,u=f.d*dx-f.c*dy,v=f.a*dy-f.b*dx
      if(u<-.000001||v<-.000001||u+v>1.000001)continue
      if(f.water)water=true
      else{
        height=Math.max(f.height,height)
        paved=true
        if(f.height===.084||f.height===.086||f.height===.23)road=true
      }
    }
    return {height,water:water&&!paved,road,paved}
  }
  function add(a,b,c,d,z0,z1,k){
    for(let i=Math.floor(a/scale);i<=Math.floor(c/scale);i++)
      for(let j=Math.floor(b/scale);j<=Math.floor(d/scale);j++){
        const idx=key(i,j)
        if(!cells.has(idx))cells.set(idx,[])
        cells.get(idx).push({a,b,c,d,z0,z1,k})
      }
  }
  for(const o of root.children){
    if(o.userData.context||o.name==='_graphics')continue
    if(o.isInstancedMesh){
      const {lod,shrub,bike}=o.userData
      if(lod===1||shrub)continue
      const a=o.instanceMatrix.array
      for(let j=0;j<o.count;j++){
        const x=a[j*16+12],y=a[j*16+13],r=bike?.6:.21
        add(x-r,y-r,x+r,y+r,.2,bike?1.2:7,bike?'单车':'树干')
      }
      continue
    }
    const q=o.geometry.attributes.position.array
    const floor=['_canal','_east','_bank','wland'].includes(o.name)
    for(let i=0;i<q.length;i+=9){
      const z0=Math.min(q[i+2],q[i+5],q[i+8]),z1=Math.max(q[i+2],q[i+5],q[i+8])
      if(floor&&z1<.235&&z1-z0<.001){
        const height=Math.round(z0*1000)/1000,water=o.name==='_canal'
        if(water?[.043,.046].includes(height):[.059,.075,.084,.086,.23].includes(height))floorFace(q,i,height,water)
      }
      if(z0>8||z1<.24)continue
      const x0=Math.min(q[i],q[i+3],q[i+6]),x1=Math.max(q[i],q[i+3],q[i+6])
      const y0=Math.min(q[i+1],q[i+4],q[i+7]),y1=Math.max(q[i+1],q[i+4],q[i+7])
      if((x1-x0)*(y1-y0)>65||x1-x0>74||y1-y0>74)continue
      add(x0,y0,x1,y1,z0,z1,o.name)
    }
  }
  function test(x,y,r,h){
    for(let a=Math.floor((x-r)/scale);a<=Math.floor((x+r)/scale);a++)
      for(let b=Math.floor((y-r)/scale);b<=Math.floor((y+r)/scale);b++){
        const list=cells.get(key(a,b))
        if(!list)continue
        for(const c of list){
          if(c.z0>h||c.d<y-r||c.b>y+r||c.c<x-r||c.a>x+r)continue
          return c.k
        }
      }
    return null
  }
  function reason(p){
    if(!p.road)return null
    const {foot:[x,y],origin:[a,b]}=anchor(p)
    for(const dx of [-.16,.16])for(const dy of [-.16,.16])if(surface(x+dx,y+dy).water)return '水面'
    const solid=test(x,y,.16,p.z+.3)
    if(solid)return solid==='树干'?'树干':solid==='单车'?'单车':'已有设施'
    if(p.id===2){
      for(let i=1;i<=8;i++)if(test(x+(a-x)*i/8,y+(b-y)*i/8,.085,p.z+.15)==='树干')return '树干'
    }
    for(const r of roadList){
      if(p.road===r.key||r.combined)continue
      if(projectRoad(r,[x,y]).distance<r.width/2+.09)return '路口'
    }
    return null
  }
  function fit(p){
    const obstacle=reason(p)
    if(!obstacle)return {config:p}
    const [min,max]=interval(roads[p.road],p.rev)
    for(let i=1;i<=120;i++){
      for(const sign of [1,-1]){
        const at=+(p.at+.125*i*sign).toFixed(2)
        if(at>max||at<min)continue
        const config={...p,at}
        if(!reason(config))return {config,obstacle}
      }
    }
    return {config:null,obstacle}
  }
  return {test,reason,fit,surface}
}
