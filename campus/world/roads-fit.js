import {curveShift} from '../network.js'
// The Blender export was authored for walking. This function only adapts the
// decoded visual copy. The binary and the original model remain untouched.
// Rectify props intersecting the vehicle lanes and end railings at each curb.
export function trafficClearance(root){
  const move={
    _lamps:[
      [-18,-106,1.6,-4.1,0],[-26,123,1.45,-3.9,-1.3],
      [115,-188.17,1.45,0,2.6],[-124,-176,1.5,-4.7,3.3],
      [-142.56,-176,1.5,0,2.4],[-161.1,-176,1.5,0,2.4],
      [115,-109.93,1.4,0,3.1],[-26,208.72,1.4,1.8,-1.2],
      [-467,114.65,1.4,2.2,0],[-467,132,1.4,2.2,0],
      [-179.66,-176,1.4,0,2.1],[-198.22,-176,1.4,0,2.1]
    ],
    _wayfind:[[-19.45,-103.42,1.65,-2.5,1.1]],
    _furniture:[[19.648,-233.06,1.82,2.5,0],[19.648,-236,1.1,2.5,0],
      [19,-230.837,1.15,2.7,0],[-48.146,-297.42,.88,3.8,0],[17.361,-188.937,.87,5.4,4.7],[18.89,-180.451,1.3,2,0]]
  }
  const inShed=(x,y)=>x>=-43.6&&x<=-22.4&&y>192.4&&y<199
  for(const o of root.children){
    if(o.isInstancedMesh){
      const a=o.instanceMatrix.array
      for(let j=0;j<a.length;j+=16){
        if(o.userData.bike&&inShed(a[j+12],a[j+13]))a[j+12]+=19.25
        if(Math.hypot(a[j+12]+21.02,a[j+13]-271.30)<.48)a[j+13]-=1.35
      }
      o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere()
      continue
    }
    const props=move[o.name]||[]
    if(o.name==='_graphics')props.push(...move._wayfind)
    const bridge=o.name==='wland',shed=['_east','_cyclelot'].includes(o.name)
    const canopy=o.name==='_entrance'||o.name==='_graphics'
    if(!props.length&&!bridge&&!shed&&!canopy)continue
    const pos=o.geometry.attributes.position,q=pos.array
    for(let i=0;i<q.length;i+=9){
      const x=(q[i]+q[i+3]+q[i+6])/3,y=(q[i+1]+q[i+4]+q[i+7])/3
      // The movable tents and their lettering stand against a pedestrian
      // railing in the walking model. Leave room for the car's wing mirrors.
      if(canopy&&x>138.04&&x<144.62&&y>7.76&&y<11.01){
        for(let k=i;k<i+9;k+=3)q[k+1]+=.73
        continue
      }
      const m=props.find(([a,b,r])=>Math.abs(x-a)<r&&Math.abs(y-b)<r)
      if(m){
        for(let k=i;k<i+9;k+=3){q[k]+=m[3];q[k+1]+=m[4]}
        continue
      }
      if(shed&&inShed(x,y)&&(o.name==='_cyclelot'||Math.max(q[i+2],q[i+5],q[i+8])>.14)){
        for(let k=i;k<i+9;k+=3)q[k]+=19.25
        continue
      }
      if(!bridge)continue
      for(let k=i;k<i+9;k+=3)if(q[k+2]>.056&&q[k+2]<.09)q[k]+=curveShift(q[k],q[k+1])
      if(Math.max(q[i+2],q[i+5],q[i+8])<.19)continue
      for(let k=i;k<i+9;k+=3){
        const X=q[k],Y=q[k+1]
        if(X>=-128.3&&X<=-59.5&&Math.abs(Y)<8.3){
          q[k]=-96+(X+94)*.332
        }else if(Math.abs(X+287)<5.3&&Math.abs(Y-208)<18.4){
          q[k+1]=190.6+(Y-190)*.758
        }else if(Math.abs(X+469)<5.3&&Math.abs(Y-208)<20){
          q[k+1]=190.6+(Y-188.5)*.716
        }else if(Math.abs(X+386)<17.4&&Math.abs(Y+319)<8.3){
          q[k]=-369+(X+369)*.70
        }else if(Math.abs(X+187)<5.25&&Math.abs(Y+215)<19.8){
          q[k]=X-(Y+250)*.09
        }
      }
    }
    pos.needsUpdate=true;o.geometry.computeBoundingSphere();o.geometry.computeBoundingBox()
  }
}
