import * as T from 'three'
import {unzlibSync} from './decompress.js'
import {packedHeader,transformWorld} from './packing.js'
import {materialFlags,makePoolOfLight} from './textures.js'
const V=(...a)=>new T.Vector3(...a)
export function decode(bin,material,white){
 const packed=packedHeader.every((v,i)=>v===bin[i])
 const data=packed?transformWorld(unzlibSync(bin.subarray(4)),true):unzlibSync(bin)
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
 let off=4+view.getUint32(0,true)
 const meta=JSON.parse(new TextDecoder().decode(data.subarray(4,off)))
 const mats=meta.materials.map(([m,r,g,b])=>materialFlags(m,r,g,b,white))
 const root=new T.Group(),meshes=[],trees=[],lights=[],surfaces=[]
 let lamps=new Set,protos=new Map,waterBoxes=[]
 function dominantFaces(key,tri,color,box){
   const relevant=!key.startsWith('_')&&!key.startsWith('w')&&key!=='gate'&&key!=='pitch'
   const candidates=new Map
   for(let i=0;i<tri.length;i+=9){
      const type=color[i/3*4+3]
      if(type===20){
         const x=tri[i],y=tri[i+1],z=tri[i+2],id=[x|0,y|0,z|0].join()
         if(z>0&&!lamps.has(id)){lights.push([x,y,z]);lamps.add(id)}
      }
      if(type===3&&tri[i+2]>.13){
         const x0=tri[i],x1=tri[i+3],x2=tri[i+6],y0=tri[i+1],y1=tri[i+4],y2=tri[i+7]
         waterBoxes.push(new T.Box3(V(Math.min(x0,x1,x2),Math.min(y0,y1,y2),0),V(Math.max(x0,x1,x2),Math.max(y0,y1,y2),.194)))
      }
      if(!relevant||type!==1&&type!==23)continue
      const x=tri[i],y=tri[i+1],z=tri[i+2]
      const X=tri[i+3],Y=tri[i+4],Z=tri[i+5],u=tri[i+6],v=tri[i+7],w=tri[i+8]
      const axis=x===X&&X===u?0:y===Y&&Y===v?1:-1
      if(axis<0||Math.max(z,Z,w)-Math.min(z,Z,w)<1.412)continue
      const p=axis?y:x
      const j=axis+':'+Math.round(p*1.137)
      let f=candidates.get(j)
      if(!f)candidates.set(j,f={axis,p,lo:Infinity,hi:-Infinity,bottom:Infinity,top:-Infinity,key})
      f.lo=Math.min(f.lo,...(axis?[x,X,u]:[y,Y,v]));f.hi=Math.max(f.hi,...(axis?[x,X,u]:[y,Y,v]))
      f.top=Math.max(f.top,z,Z,w);f.bottom=Math.min(f.bottom,z,Z,w)
   }
   for(const f of candidates.values()){
      if(f.hi-f.lo<2.49||f.top-f.bottom<2.1)continue
      f.s=f.p<(f.axis?box.min.y+box.max.y:box.min.x+box.max.x)*.5?-1:1
      f.plane=new T.Vector4(f.axis?0:f.s,f.axis?f.s:0,0,-f.p*f.s)
      surfaces.push(f)
   }
 }
 for(const [key,n,t,b,s,hasUV] of meta.groups){
    let coords=new Float32Array(n*3)
    for(let i=0;i<3*n;i++,off+=2)coords[i]=b[i%3]+s[i%3]*view.getUint16(off,true)
    const tri=new Float32Array(t*9),color=new Uint8Array(t*12)
    const step=n<65536?2:4,end=off+step*3*t
    for(let i=0;i<t*3;i++,off+=step){
      const id=(step===2?view.getUint16(off,true):view.getUint32(off,true))*3
      tri[i*3]=coords[id];tri[i*3+1]=coords[id+1];tri[i*3+2]=coords[id+2]
      const c=mats[view.getUint16(end+2*Math.floor(i/3),true)]
      color[i*4]=c[0];color[i*4+1]=c[1];color[i*4+2]=c[2];color[i*4+3]=c[3]
    }
    off+=2*t
    const geo=new T.BufferGeometry()
    if(hasUV){geo.setAttribute('uv',new T.BufferAttribute(data.slice(off,off+t*6),2,true));off+=t*6}
    geo.setAttribute('position',new T.BufferAttribute(tri,3))
    geo.setAttribute('surface',new T.BufferAttribute(color,4,true))
    geo.computeBoundingBox();geo.computeBoundingSphere()
    if(key.startsWith('@')){protos.set(key,geo);continue}
    const o=new T.Mesh(geo,material)
    o.name=key;o.userData.west=key.startsWith('w')
    o.userData.context=key==='_vista'
    if(key==='_graphics')o.renderOrder=10
    o.matrixAutoUpdate=false
    meshes.push(o);root.add(o)
    if(!white)dominantFaces(key,tri,color,geo.boundingBox)
 }
 if(off!==data.length)throw Error('模型解包长度不符')
 for(const [key,geo] of protos){
    const isFar=/^@\d$/.test(key)
    const isNear=key.startsWith('@N'),isBike=key.startsWith('@B'),distant=key.startsWith('@Q')
    const idName=isNear?'@'+key.slice(2):key
    const list=isNear||isFar?meta.trees:meta.props
    let buckets=new Map
    for(const spec of list){
       if(idName!==spec[0])continue
       const x=spec[1],y=spec[2],west=x< -120&&!distant
       const radius=distant?332:isBike?77:96
       const id=(+west)+':'+Math.floor(x/radius)+':'+Math.floor(y/radius)
       if(!buckets.has(id))buckets.set(id,[])
       buckets.get(id).push(spec)
    }
    for(const [id,arr] of buckets){
       const mesh=new T.InstancedMesh(geo,material,arr.length)
       mesh.name=key
       mesh.userData={context:distant,west:id[0]==='1',bike:isBike,shrub:!isNear&&!isFar&&!isBike&&!distant,lod:isNear?1:isFar?-1:0}
       let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
       for(let j=0;j<arr.length;j++){
          let [,x,y,s,a,z=.12]=arr[j]
          mesh.setMatrixAt(j,new T.Matrix4().makeRotationZ(a).scale(V(s,s,s)).setPosition(x,y,z))
          x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y0,y);y1=Math.max(y1,y)
       }
       mesh.userData.box=new T.Box3(V(x0,y0,-.1),V(x1,y1,8))
       mesh.computeBoundingSphere();mesh.matrixAutoUpdate=false
       trees.push(mesh);root.add(mesh)
    }
 }
 return {root,trees,meshes,glow:makePoolOfLight(lights),waterBoxes,surfaces}
}
export function planeFor(faces,cam){
 let ray=cam.getWorldDirection(V()),p=cam.position,best=0,win=null
 for(const f of faces){
   const dist=((f.axis?p.y:p.x)-f.p)*f.s
   const show=-(f.axis?ray.y:ray.x)*f.s
   if(dist<.389||dist>94||show<.19)continue
   const u=(f.axis?p.x:p.y)+(f.axis?ray.x:ray.y)*dist/show
   const h=p.z+ray.z*dist/show
   const err=Math.max(0,u-f.hi,f.lo-u),eh=Math.max(0,h-f.top,f.bottom-h)
   const score=show*Math.min(1,(f.hi-f.lo)/(dist*.944))*Math.min(1,(f.top-f.bottom)/(dist*.633))/(1.+(err+eh)/(1.+dist*.147)+.014*dist)
   if(score>.106&&score>best){best=score;win=f}
 }
 return win
}
