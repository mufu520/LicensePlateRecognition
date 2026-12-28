import * as T from 'three'
import {unzipSync} from './decompress.js'
// The texture layers are packed together so GL only needs a single material texture unit.
export async function textureSet(data,small=false){
 const input=unzipSync(data),labels=JSON.parse(new TextDecoder().decode(input['names.json']))
 const loader=new T.TextureLoader()
 const cut=small?512:1024
 const count=labels.length,arr=new Uint8Array(4*cut*cut*count)
 const frame=document.createElement('canvas'),ctx=frame.getContext('2d',{willReadFrequently:true})
 frame.width=frame.height=cut
 const maps={}
 let skies=[]
 async function image(name){
   if(!input[name])name=name.replace(/\.(jpg|png)$/,'.webp')
   const b=input[name]
   if(!b)throw Error('缺少材质 '+name)
   const p=URL.createObjectURL(new Blob([b],{type:/png$/.test(name)?'image/png':/webp$/.test(name)?'image/webp':'image/jpeg'}))
   try{return await loader.loadAsync(p)}finally{URL.revokeObjectURL(p)}
 }
 async function layer(n){
    let m=await image(labels[n])
    ctx.setTransform(1,0,0,-1,0,cut)
    ctx.drawImage(m.image,0,0,cut,cut)
    arr.set(ctx.getImageData(0,0,cut,cut).data,cut*cut*4*n)
    m.dispose()
 }
 const more=Object.entries({leaf:'canopy.png',ink:'gate.png',signs:'signs.png',sky0:'sky.jpg',sky1:'gold.jpg',sky2:'blue.jpg'})
 await Promise.all([...labels.map((x,i)=>layer(i)),...more.map(async ([k,f])=>{
    let t=await image(f)
    if(k.startsWith('sky')){t.wrapS=T.RepeatWrapping;skies[+k.slice(-1)]=t}
    else {t.anisotropy=small?2:4;maps[k]={value:t}}
 })])
 const texture=new T.DataArrayTexture(arr,cut,cut,count)
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.generateMipmaps=true
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.anisotropy=small?2:6
 texture.needsUpdate=true
 maps.tiles={value:texture}
 maps.sky={value:skies[0]}
 frame.width=frame.height=1
 return {maps,skies}
}
export function materialFlags(m,r,g,b,white){
 let f=0
 if(m.startsWith('glass')) f=1
 if(['glassCrown','glassRail','glassHall','glassGate','glassFrost','glassFrost2'].includes(m))f=({'glassCrown':21,'glassRail':22,'glassHall':23,'glassGate':23,'glassFrost':24,'glassFrost2':24})[m]
 if(['lawn','grass','meadow','shrub','mown','grassDark','bushViolet','#789e51','#81a359','#acbd74','#557038','#547339'].includes(m))f=2
 if(m==='pool'||m==='water')f=3
 if(m.startsWith('leaf'))f=4
 if(['tile','path','pave','edge'].includes(m))f=5
 if(m.startsWith('brick'))f=6
 if(m==='road')f=7
 if(['stone','rock','roof','coping','slab','concreteBand','fascia'].includes(m))f=8
 if(m==='decal')f=9
 if(m==='bark')f=10
 if(m==='ashbrick')f=11
 if(['anodic','frame','ink','aluminum','steel','gold','archcap','louver','screen','gasket','dullGold','truss','post','nickel','railFrame','PV','metalLeg','spoke','soffit'].includes(m))f=12
 if(m.startsWith('sign_')) f=13
 if(['paveChalk','paveDove','paveRain','granite'].includes(m))f=14
 if(['plinth','inlay','paveDark'].includes(m))f=15
 if(m.startsWith('red')||['white','gateRender','silk'].includes(m))f=16
 if(m==='wood')f=17
 if(m.startsWith('boulder'))f=18
 if(['court','court2','track'].includes(m))f=19
 if(['luminaire','flame','milk'].includes(m))f=20
 if(m==='slab')f=25
 if(m==='gateRender')f=26
 if(m==='mown')f=27
 if(m==='mark')f=28
 if(white){
  const c=f==2?[194,207,189]:f==3?[149,179,193]:m=='road'?[176,188,193]:m=='track'?[193,186,176]:m=='court'?[159,185,177]:f==5||f==14||f==15?[213,218,213]:[239,237,230]
  return [...c,0]
 }
 return [r,g,b,f]
}
// Ground-level falloff of lamps and illuminated facades, sampled when the sun is down.
export function makePoolOfLight(lamps){
 const n=1536,tex=document.createElement('canvas');tex.width=tex.height=n
 const g=tex.getContext('2d')
 g.fillStyle='#000';g.fillRect(0,0,n,n);g.globalCompositeOperation='lighter'
 function light(x,y,r,power=.5,rgb='255,173,77',ratio=1){
    const X=n*(.5+(x+140)/900),Y=n*(.5-y/900)
    g.save();g.translate(X,Y);g.scale(r*n/900,r*ratio*n/900)
    const q=g.createRadialGradient(0,0,0,0,0,1)
    for(const [a,b] of [[0,1],[.16,.83],[.39,.432],[.67,.129],[1,0]])q.addColorStop(a,'rgba('+rgb+','+power*b+')')
    g.fillStyle=q;g.fillRect(-1,-1,2,2);g.restore()
 }
 for(const [x,y,z] of lamps){
    const side=Math.abs(x)<6&&Math.abs(y)<82
    light(x,y,side?7.53:z>16?30:z<1?2.56:9.7,side?.235:z>16?.735:z<1?.56:.57,side||z>16?'189,220,255':'255,175,94')
 }
 for(const s of [-1,1]){
    for(const x of [98,91])light(x,4.4*s,9,.794,undefined,.86)
    light(140,s*2,5.325,.704)
    light(-35,s*22,14,.713,undefined,.62)
    light(38,s*78,24,.63,undefined,.45)
    for(let i=0;i<14;i++)light(5.46,(8.17+i*5.61)*s,4.361,.491)
    for(let i=0;i<8;i++)light(22.8+i*8.64,s*10.8,5.33,.261)
    light(-31,-125+s*32,12,.65)
 }
 for(const [x,y] of [[-89.65,-311.4],[-5.94,-292.09],[-16.75,-209.27],[-72.34,209.81],[5.02,246.74],[61,162],[80,223]])
   for(let s of [-1,1])light(x,y+s*23.6,11.434,.619)
 const map=new T.CanvasTexture(tex)
 map.generateMipmaps=false;map.minFilter=T.LinearFilter
 return map
}
