import * as THREE from 'three';

// Vehicle-local coordinates, in metres. The front plate centre lies on x=0.
const { PI, sin, cos, exp, sqrt, abs, max, min } = Math;
const TAU = 2 * PI, axles = [.865, 3.53], tyre = .322;
const lerp = (a,b,t) => a + (b-a) * t;
const between = (a,b,t) => a.map((x,i) => lerp(x,b[i],t));
const canvas = (w,h) => Object.assign(document.createElement('canvas'), {width:w,height:h});
const texture = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
export function makePlateCanvas(text) {
  const c = canvas(1760,560), ctx = c.getContext('2d');
  ctx.scale(4,4);
  ctx.fillStyle = '#0643be';
  ctx.fillRect(0,0,440,140);
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(5,5,430,130,7); ctx.stroke();
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='bold 86px Arial, Microsoft YaHei, sans-serif';
  const marks=[38,97,177,233,289,345,401];
  Array.from(text).slice(0,7).forEach((c,i)=>ctx.fillText(c,marks[i],73,44));
  ctx.beginPath();ctx.arc(137,70,6,0,TAU);ctx.fill();
  return c;
}

// A compact reflection map supplies the sky, horizon, trees and road reflected
// in the car paint, even when the host app has no reflection probe.
function skyMap(){
  const n=96;
  const faces=Array.from({length:6},(_,f)=>{
    const c=canvas(n,n),ctx=c.getContext('2d'),im=ctx.createImageData(n,n);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      let u=(2*i+1)/n-1,v=(2*j+1)/n-1;
      const [x,y,z]=[[1,-v,-u],[-1,-v,u],[u,1,v],[u,-1,-v],[u,-v,1],[-u,-v,-1]][f];
      const h=z/Math.hypot(x,y,z), az=Math.atan2(y,x);
      const skyline=.052+.041*sin(az*11)+.018*sin(az*37)+.007*sin(az*67);
      let rgb;
      if(h>skyline){
        rgb=between([234,247,255],[92,149,212],h);
        const cloud=exp(-(((h-.43+sin(az*7)*.035)*11)**2))*.84;
        rgb=between(rgb,[255,255,255],cloud);
      }else if(h>-.084) rgb=[35,51,55];
      else if(h>-.102) rgb=[185,187,183];
      else rgb=between([66,77,84],[19,21,24],-h);
      im.data.set([...rgb,255],4*(j*n+i));
    }
    ctx.putImageData(im,0,0);
    return c;
  });
  const t=new THREE.CubeTexture(faces);
  t.colorSpace=THREE.SRGBColorSpace; t.needsUpdate=true;
  return t;
}

function groundContact(){
  const c=canvas(768,400),ctx=c.getContext('2d');
  ctx.scale(128,128);
  ctx.translate(.8,1.5625);
  function stain(x,y,w,h,r,blur,alpha){
    ctx.filter='blur('+blur+'px)';
    ctx.fillStyle='rgba(6,11,22,'+alpha+')';
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  stain(-.1,-1.03,4.48,2.02,.47,26,.4);
  stain(.03,-.91,4.24,1.8,.36,10,.63);
  for(const u of axles)for(const s of [-1,1])stain(u-.19,s*.805-.14,.38,.28,.12,4,.88);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(6,3.125),new THREE.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:texture(c),toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
  }));
  shadow.position.set(2.2,0,.005); shadow.renderOrder=-3;
  return shadow;
}

// Approximate headlight optics without adding scene-wide dynamic lights.
// The projected spill is a road-plane decal; the two small halos depth-test
// against the vehicle and architecture just like the lamp housings.
function nightLamps(){
  const group=new THREE.Group();
  const glow=canvas(128,128),ctx=glow.getContext('2d');
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [u,alpha] of [[0,.92],[.09,.75],[.18,.37],[.35,.16],[.67,.04],[1,0]]){
    g.addColorStop(u,'rgba(216,227,240,'+alpha+')');
  }
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const spill=canvas(256,192),p=spill.getContext('2d'),d=p.createImageData(256,192);
  for(let x=0;x<256;x++)for(let y=0;y<192;y++){
    const dist=(255-x)/255,offset=(y-96)/96;
    const attenuation=exp(-(((dist-.33)/.36)**2))*min(1,dist*3)*(1-dist);
    const ray=exp(-((offset/(.16+dist*.81))**2)*2.77);
    d.data.set([203,226,243,160*ray*attenuation],4*(256*y+x));
  }
  p.putImageData(d,0,0);
  const opts={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false};
  const star=new THREE.SpriteMaterial({...opts,map:texture(glow)});
  const throwLight=new THREE.MeshBasicMaterial({...opts,map:texture(spill)});
  const road=new THREE.PlaneGeometry(7.7,4.25);
  for(const s of [-1,1]){
    const light=new THREE.Sprite(star);
    light.position.set(.019,.564*s,.651);light.scale.set(.733,.607,1);
    const decal=new THREE.Mesh(road,throwLight);
    decal.position.set(-3.85,s*.75,.011);decal.rotation.z=-.065*s;
    group.add(light,decal);
  }
  group.visible=false;return group;
}

// Grouping the lofted panels, mouldings and fasteners by material keeps the
// number of WebGL draw calls independent of the number of individual parts.
function builder(group){
  const parts=new Map();
  function add(mat,geo){
    if(!parts.has(mat))parts.set(mat,{p:[],n:[],uv:[],idx:[]});
    const g=parts.get(mat),offset=g.p.length/3;
    const at=geo.attributes;
    for(const v of at.position.array)g.p.push(v);
    for(const v of at.normal.array)g.n.push(v);
    if(at.uv){for(const v of at.uv.array)g.uv.push(v)}
    else for(let i=0;i<at.position.count;i++)g.uv.push(0,0);
    if(geo.index){for(const n of geo.index.array)g.idx.push(n+offset)}
    else for(let i=0;i<at.position.count;i++)g.idx.push(i+offset);
    geo.dispose();
  }
  function patch(mat,cols,rows,p,rev=false){
    const pts=[],indices=[],uv=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows;
      pts.push(...p(u,v));uv.push(u,v);
      if(i<cols&&j<rows){
        const a=i+(cols+1)*j,b=a+1,c=a+cols+1,d=c+1;
        if(rev)indices.push(a,c,b,b,c,d);else indices.push(a,b,c,b,d,c);
      }
    }
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geom.setIndex(indices);geom.computeVertexNormals();
    add(mat,geom);
  }
  function tube(mat,points,r=.005,smooth=false){
    if(typeof points==='function')points=Array.from({length:17},(_,i)=>points(i/16));
    const vs=points.map(p=>new THREE.Vector3(...p));
    const curve=new THREE.CatmullRomCurve3(vs,false,'catmullrom',smooth?.48:.08);
    add(mat,new THREE.TubeGeometry(curve,max(3,vs.length*(smooth?3:1)),r,5,false));
  }
  function box(mat,x,y,z,sx,sy,sz,ry=0){
    add(mat,new THREE.BoxGeometry(sx,sy,sz).rotateY(ry).translate(x,y,z));
  }
  function pod(mat,x,y,z,sx,sy,sz,ry=0){
    add(mat,new THREE.SphereGeometry(1,16,8).scale(sx,sy,sz).rotateY(ry).translate(x,y,z));
  }
  function finish(){
    for(const [material,g] of parts){
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(g.p,3));
      geo.setAttribute('normal',new THREE.Float32BufferAttribute(g.n,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(g.uv,2));
      geo.setIndex(g.idx);
      const m=new THREE.Mesh(geo,material);m.name=material.name||'trim';
      group.add(m);
    }
    parts.clear();
  }
  return {add,patch,tube,box,pod,finish};
}

function styledMaterials(){
  const envMap=skyMap();
  const phong=(color,shine=30,refl=0,specular=0x343434,params={})=>new THREE.MeshPhongMaterial({
    color,shininess:shine,specular,side:THREE.DoubleSide,
    ...(refl?{envMap,reflectivity:refl,combine:THREE.MixOperation}:{}),...params
  });
  const glow=(color,light)=>phong(color,60,0,0xffffff,{emissive:light});
  const mat={
    sun:phong(0xffbb04,94,.10,0xaca8a5,{name:'Marigold enamel'}),
    lip:phong(0xd1860c,61,.07), seam:phong(0x382705,16),
    black:phong(0x131b22,50,.055),rubber:phong(0x181c20,13,0,0x131313),
    void:phong(0x080b0e,14,0,0x080808),
    chrome:phong(0xc5ced4,70,.54,0xffffff),steel:phong(0x687381,44,.18),
    hub:phong(0xe5edf3,80,.24,0xffffff),rotor:phong(0x686566,30),
    tint:phong(0x153045,94,.24,0x89aabb,{transparent:true,opacity:.86,depthWrite:false,name:'Tinted safety glass'}),
    trim:phong(0x142534,96,.34,0xffffff),seat:phong(0x323638,8),
    red:phong(0xb71914,50,.05),tail:glow(0xe61217,0x7d0000),
    white:glow(0xddefff,0x669bc4),amber:glow(0xff9f0e,0xb54000),
    dark:phong(0x181f2b,63,.17,0x999999)
  };
  return mat;
}

// The shell is lofted over a changing longitudinal belt line. The two tyre
// openings are cut into its bottom edge, rather than drawn over the paint.
const L=4.4;
function belt(x){
  return .806+.177*(1-exp(-x*.69))+.012*sin(x*2.2)-.061*exp(-((x-4.38)**2)/.05);
}
function width(x){
  return .895+.023*sin(x*2.26-.21)+.009*sin(x*.82)-.059*exp(-7*x)-.084*exp(-8*(L-x));
}
function bottom(x){
  const d=min(...axles.map(a=>abs(a-x)));
  if(d>.382)return .163;
  if(d>.37)return lerp(.322,.163,(d-.37)/.012);
  return .322+sqrt(.37*.37-d*d);
}
function side(x,s,z,bias=0){
  const h=(z-.163)/(belt(x)-.163);
  const y=width(x)-.145*((h-.60)**2)-.008*exp(-((h-.78)**2)*450);
  const bend=.018*((h-.58)**2);
  return [x+(.242+bend)*exp(-3.35*x)-(.155+bend)*exp(-3.6*(L-x)),s*(y+bias),z];
}
function deck(x,f,extra=0){
  const [sx,sy,z]=side(x,1,belt(x));
  const hood=.055*exp(-x*10)+.045*exp((x-L)*11);
  return [x+(sx-x)*abs(f)**3+(.055*exp(-x*10)-.046*exp((x-L)*11))*(1-f*f),
    f*sy,z+.055*(1-f*f)+.009*exp(-((abs(f)-.755)**2)*200)+extra-.6*hood*(1-f*f)];
}
function face(isRear,f,z,over=0){
  const x=isRear?L:0,s=isRear?1:-1;
  const [sx,sy]=side(x,1,z),v=(z-.163)/(belt(x)-.163);
  const wrap=.04*max(0,(z-.66)*6)**2+.055*max(0,(.30-z)*7)**2;
  return [x+(sx-x)*abs(f)**3-s*(.028*((v-.57)**2)+wrap)*(1-f*f)+s*over,f*sy,z];
}

function shell(b,m){
  const {patch,tube,box}=b;
  patch(m.sun,72,32,(u,v)=>deck(L*u,2*v-1));
  box(m.void,2.2,0,.218,3.86,1.48,.102);
  for(const s of [-1,1]){
    const edgeSamples=[0];
    const to=(x,n)=>{
      const x0=edgeSamples.at(-1);
      for(let i=1;i<=n;i++)edgeSamples.push(lerp(x0,x,i/n));
    };
    for(const a of axles){
      to(a-.383,16);
      for(let i=0;i<=28;i++)edgeSamples.push(a-.37*cos(PI*i/28));
      edgeSamples.push(a+.383);
    }
    to(L,16);
    patch(m.sun,edgeSamples.length-1,12,(u,v)=>{
      const x=edgeSamples[Math.round(u*(edgeSamples.length-1))];
      return side(x,s,lerp(bottom(x),belt(x),v));
    });
    for(const a of axles){
      const arch=(t,dz)=>{const x=a-.369*cos(PI*t);return side(x,s,.321+(.369+dz)*sin(PI*t),.005)};
      tube(m.sun,t=>arch(t,.009),.013);
      patch(m.void,28,1,(u,v)=>{const [x,y,z]=arch(u,-.003);return [x,y-s*.255*v,z]});
      patch(m.void,28,1,(u,v)=>{const [x,y,z]=arch(u,0);return [x,.665*s,lerp(.189,z,v)]});
    }
    patch(m.lip,48,2,(u,v)=>side(1.25+1.90*u,s,.168+v*(.021+.058*u),.004));
    tube(m.black,t=>side(1.25+t*1.9,s,.163,.005),.018);
    tube(m.sun,t=>side(1.25+t*1.9,s,.218+.072*t,.009),.012);
    // Door reveals and recessed side handles.
    for(const edge of [[[1.29,.875],[1.25,.635],[1.245,.371],[1.29,.225],[1.35,.211]],
      [[2.32,.935],[2.31,.733],[2.29,.395],[2.285,.238]],
      [[3.36,.955],[3.35,.826],[3.25,.715],[3.14,.61],[3.077,.488],[3.01,.24]]]){
      tube(m.seam,edge.map(([x,z])=>side(x,s,z,.003)),.0037,true);
    }
    for(const x of [2.04,3.01]){
      const z=belt(x)-.082,[px,py]=side(x,s,z,.004);
      b.pod(m.lip,px,py,z,.106,.008,.025);
      b.pod(m.sun,px,py+.01*s,z+.008,.093,.022,.014);
    }
    tube(m.seam,t=>deck(.102+1.087*t,(.656+.211*t)*s,.003),.0029);
    tube(m.sun,t=>deck(.155+.96*t,(.606+.156*t)*s,.003),.007);
  }
  for(const back of [false,true]){
    const x=back?L:0;
    patch(m.sun,40,18,(u,v)=>{
      const f=u*2-1,p=deck(x,f),z=lerp(.163,belt(x),v);
      const q=face(back,f,z);
      return v<.82?q:between(q,p,((v-.82)/.18)**2);
    });
    patch(m.black,56,2,(u,v)=>{
      const p=face(back,u*2-1,.168,.009);return [p[0]+(back?1:-1)*.015*v,p[1],p[2]-.038*v]
    });
  }
}

const station = [
  [1.055,.795,.896,.045,.148],
  [1.22,.79,1.007,.073,.129],
  [1.63,.723,1.299,.069,.073],
  [1.88,.68,1.414,.041,.038],
  [2.17,.674,1.448,.033,0],
  [2.66,.667,1.446,.036,0],
  [2.93,.674,1.409,.04,-.036],
  [3.25,.712,1.271,.06,-.065],
  [3.63,.788,1.046,.055,-.134],
  [3.76,.816,.979,.043,-.146]
];
function roof(t,f,raise=0){
  const u=t*9,i=min(8,Math.floor(u)),v=u-i;
  const p=station[i].map((a,j)=>{
    const d=station[i+1][j],da=.5*(d-station[max(0,i-1)][j]),db=.5*(station[min(9,i+2)][j]-a);
    return a+(da+((3*(d-a)-2*da-db)+(2*(a-d)+da+db)*v)*v)*v;
  });
  return [p[0]+p[4]*f*f,p[1]*f,p[2]+p[3]*(1-f*f)+raise];
}
function cabinSide(t,s,h,bias=0){
  const edge=roof(t,s);
  const lo=deck(edge[0],s*.967,.002);
  const p=between(lo,edge,h);
  p[1]+=s*(bias+.019*sin(PI*h));
  return p;
}
function cabin(b,m){
  const {patch,tube,pod,box}=b;
  for(const [from,to] of [[0,.014],[.326,.673],[.989,1]]){
    patch(m.sun,13,22,(u,v)=>roof(lerp(from,to,u),2*v-1));
  }
  for(const [t0,t1] of [[.014,.326],[.673,.989]]){
    for(const s of [-1,1])patch(m.sun,30,4,(u,v)=>roof(lerp(t0,t1,u),s*(.955+.045*v)));
    patch(m.tint,17,18,(u,v)=>roof(lerp(t0,t1,u),1.91*v-.955,.006));
    for(const s of [-1,1])tube(m.black,t=>roof(lerp(t0,t1,t),s*.952,.003),.011);
    for(const u of [t0,t1])tube(m.black,t=>roof(u,t*1.91-.955,.009),.013);
  }
  for(const s of [-1,1]){
    const A=.063,B=.464,C=.49,D=.858;
    const S=(t,v,d=0)=>cabinSide(t,s,v,d);
    const lower=t=>.064+.14*((t-.47)**2)+.038*t;
    const upper=t=>min(.94,(t-A)*7+.128,(D-t)*4.98+.16);
    for(const [p1,p2] of [[A,B],[C,D]]){
      patch(m.tint,40,8,(u,v)=>{const t=lerp(p1,p2,u);return S(t,lerp(lower(t),upper(t),v))});
    }
    patch(m.black,4,7,(u,v)=>S(lerp(B,C,u),.06+.89*v));
    patch(m.sun,72,5,(u,v)=>{const t=lerp(A,D,u);return S(t,lerp(upper(t),1,v))});
    patch(m.sun,72,2,(u,v)=>{const t=lerp(A,D,u);return S(t,lower(t)*v)});
    patch(m.sun,12,4,(u,v)=>S(u*A,v));
    patch(m.sun,24,4,(u,v)=>S(lerp(D,1,u),v));
    const along=(fn,d)=>u=>{const t=lerp(A,D,u);return S(t,fn(t),d)};
    tube(m.black,along(lower,.002),.012);tube(m.black,along(upper,.003),.012);
    tube(m.chrome,along(lower,.012),.004);
    tube(m.black,t=>S(.737,lerp(lower(.737),upper(.737),t),.004),.016);
    // Wing mirrors.
    tube(m.black,[[1.43,.85*s,.96],[1.39,.95*s,1.02],[1.386,1.004*s,1.025]],.025);
    pod(m.black,1.411,1.008*s,1.044,.091,.119,.063);
    pod(m.sun,1.386,1.008*s,1.065,.079,.118,.053);
    pod(m.chrome,1.478,1.008*s,1.046,.028,.098,.042);
    pod(m.white,1.366,1.071*s,1.046,.043,.057,.007);
    // Seats and head restraints.
    pod(m.seat,2.091,s*.362,.987,.12,.252,.271,.12);
    pod(m.seat,2.13,s*.362,1.231,.079,.136,.093,.12);
    pod(m.seat,3.04,s*.362,1.028,.12,.28,.119,.15);
    pod(m.black,3.02,s*.381,1.145,.074,.138,.066);
  }
  box(m.black,2.163,0,.952,1.96,1.38,.034);
  pod(m.black,1.429,0,.971,.248,.712,.066);
  b.add(m.black,new THREE.TorusGeometry(.166,.014,8,36).rotateY(1.17).translate(1.674,-.358,1.103));
  pod(m.black,1.664,-.358,1.105,.038,.072,.047);
  box(m.black,1.735,0,1.333,.047,.199,.05);
  // Dark panoramic glass between the two body-coloured roof rails.
  patch(m.trim,16,14,(u,v)=>roof(.387+.219*u,(v-.5)*1.66,.007));
  pod(m.sun,2.775,0,1.476,.09,.028,.036,-.29);
  for(const s of [-1,1])tube(m.black,t=>roof(.042+.015*t,s*.348+(t-.5)*.641,.017),.007);
}

function fittings(b,m){
  const {patch,tube,pod,box}=b;
  const F=(f,z,d=.012)=>face(false,f,z,d),R=(f,z,d=.012)=>face(true,f,z,d);
  const grille=t=>.497+.138*t-.055*(1-sin(PI*t));
  patch(m.void,38,14,(u,v)=>F((2*u-1)*grille(v),.257+.368*v,.014));
  for(const s of [-1,1]){
    tube(m.black,t=>F(s*grille(t),.257+.368*t,.017),.018);
    tube(m.chrome,t=>F(s*(grille(t)+.013),.257+.368*t,.022),.006);
  }
  for(let i=1;i<12;i++){
    const t=i/12,g=grille(t);
    tube(i%3===0?m.steel:m.black,u=>F((u*2-1)*g,.257+.368*t,.019),i%3===0?.003:.0055);
  }
  for(let i=-7;i<=7;i++)tube(m.black,[[.008,.053*i,.294],[.008,.053*i,.613]],.0027);
  for(const s of [-1,1]){
    const local=(y,z,d=.016)=>F(s*y,z,d);
    // A swept dark housing, chrome projector rings and an LED brow.
    const lamp=(u,v,offset=.018)=>{
      const y=.333+.61*u;
      const z=.672+.104*u-.014*sin(u*PI)-(.027+.092*sin(PI*u*.84))*v;
      return local(y,z,offset);
    };
    patch(m.dark,30,6,lamp);
    tube(m.chrome,t=>lamp(t,0,.023),.0065);
    tube(m.black,t=>lamp(t,1,.023),.006);
    tube(m.white,t=>lamp(t*.958,.153,.03),.0093);
    tube(m.white,t=>lamp(.943-.093*t,.153+.598*t,.03),.009);
    for(const u of [.49,.686]){
      const mount=lamp(u,.58,.032);
      for(const [radius,mat,offset] of [[.044,m.chrome,.002],[.037,m.dark,.007],[.028,m.white,.013]]){
        pod(mat,mount[0]-offset,mount[1],mount[2],.02,radius,radius*.87);
      }
    }
    tube(m.amber,t=>lamp(.91+.04*t,.85-.586*t,.03),.006);
    const duct=(u,v)=>local(.616+.217*u+.071*v,.302+.037*u+(.094+.113*u)*v,.014);
    patch(m.black,16,3,duct);
    tube(m.lip,t=>duct(t,1),.008);tube(m.black,t=>duct(t,0),.012);
    for(const t of [.27,.48,.69])tube(m.steel,u=>duct(u,t),.004);
    tube(m.white,t=>local(.656+.178*t,.332+.038*t,.027),.0084);
    tube(m.black,t=>local(.94*t,.226+.016*t-.027*sin(PI*t),.021),.018);
    tube(m.chrome,t=>local(.88*t,.247+.005*t-.024*sin(PI*t),.028),.004);
    // Rear light signatures, lower diffuser and reflectors.
    const tail=(u,v)=>R(s*(.354+.579*u),.727+.071*u-v*(.063+.055*u),.016);
    patch(m.red,26,3,tail);
    tube(m.tail,t=>tail(t,.22),.013);
    tube(m.tail,t=>tail(.48+.505*t,.7),.008);
    tube(m.tail,t=>R(s*(.707+.212*t),.404+.033*t,.019),.013);
    pod(m.steel,4.377,.553*s,.227,.037,.103,.049);
    pod(m.void,4.399,.553*s,.227,.019,.088,.038);
  }
  patch(m.black,40,6,(u,v)=>R((u*2-1)*(.95-.25*v),.178+.143*v,.012));
  tube(m.black,t=>R(t*1.83-.915,.826,.013),.009);
  tube(m.tail,t=>R(t*.72-.36,.728,.013),.006);
  // Small original chevron insignia and two flat mounting pads.
  tube(m.chrome,[[-.019,.062,.728],[-.02,0,.683],[-.019,-.062,.728]],.01);
  tube(m.chrome,[[-.019,.032,.734],[-.02,0,.711],[-.019,-.032,.734]],.006);
  box(m.black,-.022,0,.55,.048,.466,.162);
  box(m.black,4.386,0,.545,.04,.464,.165);
}

function wheel(m){
  const group=new THREE.Group();
  const {add,patch,finish}=builder(group);
  const ring=(mat,r,t,y)=>add(mat,new THREE.TorusGeometry(r,t,5,32).rotateX(PI/2).translate(0,y,0));
  const disc=(mat,r,d,y)=>add(mat,new THREE.CylinderGeometry(r,r,d,32,1).translate(0,y,0));
  const profile=[[.23,-.113],[.286,-.109],[.31,-.096],[tyre,-.077],[tyre,.077],[.311,.092],[.299,.105],[.259,.115],[.23,.113]];
  patch(m.rubber,36,profile.length-1,(u,v)=>{
    const [r,y]=profile[Math.round(v*(profile.length-1))];return [cos(u*TAU)*r,y,sin(u*TAU)*r];
  });
  disc(m.void,.241,.168,-.024);
  ring(m.rubber,.247,.003,.113);
  for(let i=-1;i<=1;i++)ring(m.void,.32,.003,.046*i);
  ring(m.chrome,.228,.01,.108);
  disc(m.rotor,.182,.009,.071);disc(m.void,.096,.008,.078);
  ring(m.steel,.214,.009,.096);
  disc(m.steel,.067,.032,.095);
  disc(m.dark,.042,.018,.117);
  ring(m.chrome,.041,.003,.126);
  for(let i=0;i<5;i++){
    const a=i*TAU/5;
    const pos=(radius,theta,y)=>[radius*cos(a+theta),y,radius*sin(a+theta)];
    for(const s of [-1,1]){
      patch(m.hub,4,4,(u,v)=>pos(.042+.186*v,.142*s*v+.063+(u-.5)*(.38-.271*v),.109+.01*sin(PI*u)-.01*v));
    }
    add(m.chrome,new THREE.CylinderGeometry(.006,.006,.011,6).translate(...pos(.052,0,.115)));
  }
  finish();
  return group;
}

export function createCar(plate='苏E7K26L'){
  const object=new THREE.Group();
  object.name='Gate test vehicle';
  const m=styledMaterials(),body=new THREE.Group(),b=builder(body);
  body.position.x=.048;object.add(body);
  const lamps=nightLamps();
  object.add(groundContact(),lamps);
  shell(b,m);cabin(b,m);fittings(b,m);b.finish();
  const wheels=[],first=wheel(m);
  for(const x of axles)for(const s of [-1,1]){
    const base=new THREE.Group(),rim=first.clone();
    if(s===-1)rim.rotation.z=PI;
    base.add(rim);base.position.set(x,.795*s,tyre);
    wheels.push(base);body.add(base);
  }
  const label=new THREE.MeshLambertMaterial({
    color:0xffffff,map:texture(makePlateCanvas(plate)),emissive:0x000000,
    name:'Synthetic road plate'
  });
  const plateMesh=new THREE.Mesh(new THREE.PlaneGeometry(.44,.14),label);
  plateMesh.rotation.order='ZXY';
  plateMesh.rotation.x=PI/2;plateMesh.rotation.z=-PI/2;
  plateMesh.position.set(0,0,.55);plateMesh.name='Front registration';
  const rear=plateMesh.clone();
  rear.rotation.z=PI/2;rear.position.set(4.409,0,.545);rear.name='Rear registration';
  object.add(plateMesh);body.add(rear);
  function setPlate(text){
    label.map.image=makePlateCanvas(text);label.map.needsUpdate=true;
  }
  function setDistance(distance){
    for(const w of wheels)w.rotation.y=-distance/tyre;
  }
  const daySpec=Object.values(m).filter(mat=>mat.envMap).map(mat=>[mat,mat.reflectivity]);
  function setLights(on){
    lamps.visible=Boolean(on);
    m.white.emissive.setHex(on?0xf5ffff:0x669bc4);
    m.tail.emissive.setHex(on?0xee0901:0x7d0000);
    for(const [mat,r] of daySpec)mat.reflectivity=on?r*.26:r;
  }
  return {object,setPlate,setDistance,setLights,plateMesh};
}
