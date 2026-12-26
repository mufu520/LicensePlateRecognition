import * as T from 'three'
const atmosphere=`
 uniform sampler2D sky;
 uniform vec3 sunDir;
 uniform int period;
 uniform float cloudYaw;
 #ifdef USE_FOG
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
   uniform float fogDensity;
  #else
   uniform float fogNear,fogFar;
  #endif
 #endif
 // This campus's surface shader produces display-encoded colour, so apply
 // the same fog supplied to Three's regular meshes immediately before output.
 vec3 atmosphereMix(vec3 raw,float distanceFromSensor){
   #ifdef USE_FOG
    #ifdef FOG_EXP2
     float density=distanceFromSensor*fogDensity;
     float t=1.-exp(-density*density);
    #else
     float t=smoothstep(fogNear,fogFar,distanceFromSensor);
    #endif
    return mix(raw,fogColor,t);
   #else
    return raw;
   #endif
 }
 vec3 hazeTint(){return period==2?vec3(.387,.462,.636):period==1?vec3(.912,.828,.718):period==3?vec3(.967,.878,.767):vec3(.827,.889,.941);}
 float sat(float v){return clamp(v,0.,1.);}
 vec3 clouds(vec3 r){
    vec2 st=vec2(.5+cloudYaw-atan(r.y,r.x)*.159154943,.5+asin(clamp(r.z,-1.,1.))*.318309886);
    vec3 c=textureLod(sky,st,.21).rgb;
    float haze=1.-smoothstep(-.013,.104,r.z);
    float ds=sat(dot(r,sunDir));
    if(period==2){
      c*=vec3(.422,.526,.779);
      c+=vec3(.23,.08,.018)*pow(ds,16.);
    }else if(period==1){
      c=mix(c*vec3(.81,.801,.932),c*vec3(1.22,1.02,.818),min(.94,pow(ds,7.)+.28*haze));
      c+=vec3(1,.76,.39)*(.42*pow(ds,284.)+.21*pow(ds,47.));
    }else if(period==3){
      c=mix(c*vec3(.85,1.,1.076),vec3(.508,.698,.879),.221);
      c=mix(c,vec3(1.056,.816,.631),.256*haze+.241*pow(ds,5.));
      c+=vec3(1.,.78,.552)*(.644*pow(ds,1863.)+.372*pow(ds,112.)+.215*pow(ds,12.));
    }else{
      c=mix(1.15*c*vec3(.962,1.,1.02),hazeTint(),.128);
      c+=vec3(.168,.135,.101)*pow(ds,66.);
    }
    return mix(c,hazeTint(),.47*haze);
 }
`
export function skyDome(uniforms){
 const mat=new T.ShaderMaterial({uniforms,fog:true,depthWrite:false,side:T.BackSide,vertexShader:`
   varying vec3 eyeRay;
   void main(){
     eyeRay=position;
     vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
     gl_Position=p.xyww;
   }`,fragmentShader:atmosphere+`
   varying vec3 eyeRay;
   void main(){
      vec3 d=normalize(eyeRay);
      vec3 col=mix(clouds(d),hazeTint()*.83,smoothstep(.009,.115,-d.z));
      gl_FragColor=vec4(atmosphereMix(col,1100.),1.);
   }`})
 const dome=new T.Mesh(new T.SphereGeometry(540,40,26),mat)
 dome.frustumCulled=false;dome.renderOrder=300
 return dome
}
export const surfaceVertex=`
 attribute vec4 surface;
 uniform float clockSec;
 varying vec4 shade;
 varying vec3 pos;
 varying vec2 sticker;
 void main(){
   vec4 v=vec4(position,1.);
   #ifdef USE_INSTANCING
     v=instanceMatrix*v;
     if(abs(surface.w*255.-4.)<.5){
       float bend=smoothstep(1.21,9.,v.z)*.147;
       float wave=clockSec*1.49+dot(v.xy,vec2(.326,.238))+1.733*v.z;
       v.xy+=bend*vec2(.62*sin(wave)+.33*cos(2.133*wave),.33*cos(wave*.67));
     }
   #endif
   pos=(modelMatrix*v).xyz;shade=surface;sticker=uv;
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }
`
export const shadowFrag=`
 uniform sampler2D leaf;
 varying vec2 sticker;varying vec4 shade;
 void main(){
   if(abs(shade.w*255.-4.)<.5&&texture(leaf,sticker).a<.268)discard;
   gl_FragColor=vec4(1.);
 }
`
export const surfaceFragment=atmosphere+`
 precision highp sampler2DArray;
 uniform sampler2DArray tiles;
 uniform sampler2D leaf,signs,ink,glow;
 uniform sampler2D depth0,depth1,depthTop,waterMap,facadeMap;
 uniform samplerCube probe;
 uniform mat4 sunM,focusM,waterM,facadeM;
 uniform float globalTexel,localTexel,clay,hi,clockSec;
 uniform int useCube,waterOn,facadeOn,pass,crisp,wet;
 uniform vec4 clipIt,front;
 uniform vec3 probePos;
 varying vec4 shade;
 varying vec3 pos;
 varying vec2 sticker;
 float gray(vec3 c){return dot(c,vec3(.302,.586,.112));}
 float hash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
    vec2 t=fract(p);t=t*t*(3.-2.*t);vec2 a=floor(p);
    return mix(mix(hash(a),hash(a+vec2(1,0)),t.x),mix(hash(a+vec2(0,1)),hash(a+1.),t.x),t.y);
 }
 vec3 tex(float index,vec2 st){
    return texture(tiles,vec3(st,index)).rgb;
 }
 float shadow(sampler2D map,vec3 uv,float dx,float bias,vec2 derivative){
    vec2 frac=fract(uv.xy/dx-.5);
    vec2 start=uv.xy-frac*dx;
    float s=0.;
    if(pass!=0||crisp==0){
      for(int j=0;j<2;j++)for(int i=0;i<2;i++){
        vec2 p=vec2(float(i),float(j));vec2 w=1.-abs(p-frac);
        float v=uv.z+dot(derivative,p-frac)*dx-bias;
        s+=w.x*w.y*step(v,textureLod(map,start+p*dx,0.).r);
      }
    }else{
      for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){
        vec2 p=vec2(float(i),float(j)),w=clamp(2.-abs(p-frac),0.,1.);
        float v=uv.z+dot(derivative,p-frac)*dx-bias;
        s+=w.x*w.y*step(v,textureLod(map,start+p*dx,0.).r);
      }
      s*=.1111111111;
    }
    return s;
 }
 float visibility(vec3 n,float nd){
    vec3 local=.5+.5*(focusM*vec4(pos+n*.009,1.)).xyz;
    vec3 right=normalize(cross(-sunDir,vec3(0,0,1)));
    vec2 slope=vec2(dot(n,right),dot(n,cross(sunDir,right)))/max(.145,nd);
    float s=1.;
    vec3 uv=.5+.5*(sunM*vec4(pos+n*.137,1.)).xyz;
    if(localTexel>0.&&max(abs(local.x-.5),abs(local.y-.5))<.481){
       s=shadow(depth1,local,localTexel,.000036+.000099*(1.-nd),slope*(96./379.8));
    }else if(max(abs(uv.x-.5),abs(uv.y-.5))<.499){
       s=shadow(depth0,uv,globalTexel,.000076+.000118*(1.-nd),slope*(1192./1750.));
    }
    return s;
 }
 float contact(vec3 normal,float dist){
    if(pos.z>17.||pass!=0)return 1.;
    vec2 uv=(pos.xy+vec2(140,0)+normal.xy*.55)/900.+.5;
    float occ=0.;
    for(int i=0;i<9;i++){
       float a=float(i)*2.399962;
       float r=.632+float(i)*.559;
       vec2 b=vec2(cos(a),sin(a));
       float h=120.-textureLod(depthTop,uv+b*(r/900.),0.).r*140.;
       occ+=smoothstep(.29,r+.337,h-pos.z)*(1.-float(i)*.041)*clamp(dot(normal.xy,b)+normal.z,0.,1.);
    }
    return 1.-.051*occ*(1.-smoothstep(.21,17.,pos.z));
 }
 vec3 reflected(vec3 r,float rough){
    vec3 col=clouds(r);
    if(useCube==1){
      // Parallax-correct the probe within an approximate local court.
      vec3 offset=clamp(pos-probePos,vec3(-37,-37,-2.3),vec3(37,37,30));
      vec3 m=(mix(vec3(-48,-48,-3),vec3(48,48,47),step(vec3(0.),r))-offset)/(r+vec3(.00001));
      float d=min(m.x,min(m.y,m.z));
      vec3 rr=normalize(r*d+offset);
      vec3 q=textureLod(probe,normalize(mix(r,rr,.69)),rough).rgb;
      col=mix(col,q,1.-smoothstep(.17,.537,r.z));
    }else col=mix(hazeTint()*.338,col,smoothstep(-.14,.129,r.z));
    return col;
 }
 float cloudLight(vec3 p){
    vec2 t=p.xy*.0128;
    return .933+.106*noise(t)+.064*noise(t*2.643);
 }
 float edgeFade(vec2 p){
    vec2 v=smoothstep(vec2(.002),vec2(.058),min(p,1.-p));
    return v.x*v.y;
 }
 vec3 windowLight(vec2 uv,vec3 normal,vec3 ray,float dist){
   vec2 st=(uv+vec2(dot(ray.xy,normal.yx)*.726,ray.z*.581))*vec2(.287,.242);
   vec2 cell=floor(st);float r=hash(cell);
   float b=fract(st.y);
   float sr=max(.006,fwidth(b));
   float mask=(.075+.925*step(.657,r))*(.39+.49*smoothstep(.565,.565+sr,b)+.83*smoothstep(.811,.811+sr,b));
   mask*=.837+.149*cos((st.x+.033)*6.284);
   vec3 tint=mix(vec3(.54,.789,1.),vec3(1,.768,.476),smoothstep(.67,.969,r));
   return mask*tint;
 }
 void main(){
   if(pass==1&&dot(clipIt,vec4(pos,1.))<.0015)discard;
   if(pass==1&&wet==1&&clipIt.z>.99&&clipIt.w<-.095&&pos.z<.226)discard;
   vec3 d=pos-cameraPosition;
   float dist=length(d);vec3 ray=d/max(dist,.001);
   vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
   vec3 N=n,base=shade.rgb;
   vec2 uv=abs(n.z)>.704?pos.xy:(abs(n.x)>.707?pos.yz:pos.xz);
   vec3 tangent=abs(n.z)>.704?vec3(1,0,0):normalize(cross(vec3(0,0,1),n));
   vec3 bit=cross(n,tangent);
   float spec=0.;
   float closeUp=pass==0?1.-smoothstep(11.,31.,dist):0.;
   int k=int(shade.w*255.+.5);
   if(k==4){
      vec4 branch=texture(leaf,sticker);
      if(branch.a<.296)discard;
      base*=mix(.514,1.362,branch.g)*(.783+.257*smoothstep(.32,7.9,pos.z))*(.906+.192*noise(pos.xy*.507));
      base*=mix(vec3(.946,.988,1.034),vec3(1.089,1.023,.944),noise(pos.xy*.229+pos.z*.473));
   }else if(k==9||k==13){
      vec4 pic=k==9?texture(ink,sticker):texture(signs,sticker);
      if(pic.a<.393)discard;
      base=pic.rgb;
      spec=.026;
   }else if(k==2||k==27){
      vec2 st=pos.xy*.257;
      vec3 tx=tex(0.,st);
      vec2 q=tex(1.,st).rg-.5;
      N=normalize(n+vec3(q*.574,0.));
      float m=noise(uv*.123)*.241+noise(uv*.945)*.112+noise(uv*.028)*.098;
      base=base*vec3(.878,.881,.937)*(.377+.775*gray(tx)+m+.033*sin(uv.y*.68));
      base+=.085*(tx-gray(tx));
      if(k==2){
         float dry=smoothstep(.36,.872,noise(uv*.056+noise(uv*.22)*.272)*.75+noise(uv*.443)*.25);
         base*=mix(vec3(.916,.98,1.027),vec3(1.117,1.018,.935),dry);
         base*=.978+.067*(noise(uv*.391)+noise(uv*4.276)-.842);
      }
   }else if(k==3){
      vec2 v=uv*(pos.z>.11?vec2(3.32,7.57):vec2(1.165,3.644));
      vec2 wave=vec2(noise(v+clockSec*.284),noise(v*.738-clockSec*.219))-.5;
      wave+=.43*vec2(noise(v*2.163-clockSec*.573),noise(v*1.437+clockSec*.471))-.215;
      N=normalize(n+vec3(wave*(pos.z>.10?.041:.119),0.));
      spec=.684;
   }else if(k==5||k==14||k==15){
      vec2 st=uv*(k==5?vec2(.167):k==14?vec2(.222,.444):vec2(.556,1.111));
      vec3 tc=tex(k==5?2.:k==14?4.:5.,st);
      float l=gray(tc);
      if(k==5){
         vec2 q=tex(3.,st).rg-.5;
         N=normalize(n+(tangent*q.x+bit*q.y)*.731);
      }
      vec2 g=uv*vec2(1.1628,2.3256);
      vec2 pix=fwidth(g);
      vec2 edge=abs(fract(g)-.5);
      float joint=max(smoothstep(.492,.498,edge.x),smoothstep(.487,.4995,edge.y));
      base*=.339+l*(k==5?1.232:k==14?1.241:1.42)+.057*hash(floor(g));
      if(k!=5){
         float unblur=1.-smoothstep(.018,.085,max(pix.x,pix.y));
         base*=1.-.183*joint*unblur;
         if(closeUp>0.&&n.z>.95){
             // A 3 mm edge chamfer at each joint. Fade it out below a screen pixel.
             vec2 e=(fract(g)-.5),dd=(.5-abs(e))*vec2(.86,.43);
             vec2 bevel=(1.-smoothstep(vec2(.001),vec2(.005),dd))*sign(e);
             N=normalize(N+vec3(bevel*unblur*.265,0.));
             vec2 tone=floor(g);
             base*=mix(vec3(1.),mix(vec3(.969,.98,1.004),vec3(1.029,1.014,.982),hash(tone-43.74)),closeUp);
             base*=1.-.09*unblur*joint*(.33+noise(uv*71.5));
         }
      }
      spec=k==15?.133:.044;
   }else if(k==6||k==11){
      vec2 st=uv*vec2(.783,.971);
      vec3 tc=tex(6.,st);
      vec2 q=tex(7.,st).rg-.5;
      N=normalize(n+(tangent*q.x+bit*q.y)*.83);
      float l=gray(tc);
      base=mix(base*(.38+1.796*l),vec3(.708,.685,.641),smoothstep(.452,.636,l)*.646);
      if(closeUp>0.){
        float streak=noise(uv*vec2(6.52,.942));
        float low=1.-smoothstep(.203,1.195,pos.z);
        base*=1.+closeUp*(.145*(noise(uv*1.226)-.5)-low*(.106+.157*streak));
      }
   }else if(k==7||k==19){
      vec2 st=uv*(k==19?.54:.158);
      float l=gray(tex(8.,st));
      if(k==7){
        vec2 q=tex(9.,st).rg-.5;
        N=normalize(n+(tangent*q.x+bit*q.y)*.713);base*=.355+1.95*l;
      }else base*=.802+.594*l;
   }else if(k==8||k==10||k==16||k==18||k==25||k==26){
      vec2 st=uv*(k==10?vec2(.576,.455):k==16||k==26?vec2(.722):k==18?vec2(.487,.529):vec2(.433));
      float l=gray(tex(k==10?11.:k==18?12.:k==16||k==26?13.:10.,st));
      base*=k==10?.367+2.412*l:k==18?.355+1.144*l:k==16||k==26?.871+.297*l:.721+.594*l;
      base*=1.-.121*(1.-smoothstep(.111,.741,pos.z))*(.48+noise(uv*6.24));
      if(closeUp>0.&&(k==16||k==26||k==8)){
         float mineral=.39*noise(uv*1.85)+.35*noise(uv*5.29)+.26*noise(uv*vec2(52.3,2.827));
         float mark=1.-smoothstep(.12,.488,mineral);
         float low=1.-smoothstep(.28,1.475,pos.z);
         float splash=noise(uv*vec2(21.173,2.129))*.51+noise(uv*vec2(43.5,11.7))*.49;
         base*=1.+closeUp*(.061*(mineral-.47)-.053*mark-low*.037*splash);
         if(dist<6.){
            vec2 grad=vec2(gray(tex(13.,uv*.722+vec2(.0013,0.))),gray(tex(13.,uv*.722+vec2(0.,.0013))))-gray(tex(13.,uv*.722));
            N=normalize(N-(grad.x*tangent+grad.y*bit)*.96*(1.-smoothstep(1.9,6.,dist)));
         }
      }
      if(k==18&&dist<47.){
         float a=gray(tex(12.,st+vec2(.001,0.)))-l;
         float b=gray(tex(12.,st+vec2(0.,.001)))-l;
         N=normalize(n-.92*(a*tangent+b*bit));
      }
      spec=.029;
   }else if(k==17)base*=.454+gray(tex(14.,uv*.43));
   else if(k==12){
      spec=.154;
      if(closeUp>0.){
          float brush=noise(uv*vec2(6.4,132.5))-.5;
          float fine=1.-smoothstep(.0018,.013,length(fwidth(uv)));
          base*=1.+.091*brush*fine+.04*(noise(uv*2.36)-.5);
          N=normalize(N+bit*(.086*brush*fine));
      }
   }
   bool night=period==2;
   float nd=sat(dot(sunDir,N));
   float vis=visibility(n,sat(dot(n,sunDir)));
   float ao=contact(n,dist);
   vec3 ambient,dir,lamp=vec3(0.);
   if(night){
     ambient=vec3(.178,.242,.37)+vec3(.101,.141,.163)*N.z;
     dir=vec3(.085,.076,.102);
     lamp=texture(glow,(pos.xy+vec2(140.,0.))/900.+.5).rgb;
     lamp*=.946*(1.-smoothstep(1.776,10.253,pos.z));
     if(pos.x>99.2&&pos.x<105.82&&pos.y>8.24&&pos.y<14.34)lamp*=.669;
     if(pos.x< -25.12&&pos.x> -36.71&&abs(pos.y+112.68)<2.822)lamp*=.673;
     if(abs(pos.x-95.)<1.01&&abs(pos.y)<6.78&&pos.z>.214&&k!=9){
        float h=pos.z;
        float cap=abs(pos.y)>3.34?4.89:abs(pos.y)>1.97&&h<6.12?6.03:7.622;
        float baseGlow=exp(-abs(h-.71)*1.489);
        float l=exp(-1.86*abs(h-cap));
        float light=.34+baseGlow*.587+l*.557;
        lamp=vec3(1.,.717,.359)*light+vec3(.125,.113,.085);
     }
     if(abs(pos.x)<5.47&&abs(pos.y)<82.3){
        float arch=1.-smoothstep(.0,1.375,abs(mod(abs(pos.y)-8.17+2.805,5.61)-2.805));
        lamp+=vec3(.34,.235,.121)*(.38+arch)*(1.-smoothstep(1.19,9.0,pos.z));
        if(n.z<-.712&&pos.z>3.5)lamp+=vec3(.148,.213,.356);
     }
     if((k==25||k==8)&&pos.z>5.98&&pos.x< -6.&&pos.x> -67.&&abs(pos.y)<49.){
        lamp+=vec3(.687,.422,.209)*(.235+.387*step(.72,abs(n.x))+.813*step(.89,-n.z));
     }
   }else if(period==1){
     ambient=vec3(.463,.479,.528)+vec3(.142,.137,.152)*N.z;
     dir=vec3(.907,.645,.352);
   }else if(period==3){
     ambient=vec3(.445,.481,.563)+vec3(.125,.157,.163)*N.z;
     dir=vec3(.943,.706,.413);
   }else{
     ambient=vec3(.512,.564,.646)+vec3(.123,.138,.149)*N.z;
     dir=vec3(.664,.579,.479);
   }
   // Spill from the three soffit lights at the foot of the external stairs.
   if(abs(pos.x-69.19)<4.124&&abs(pos.y+169.)<10.86&&pos.z<4.45){
      float q=(pos.y+169.)/5.69;
      vec3 w=vec3(69.19-pos.x,(clamp(round(q),-1.,1.)-q)*5.69,3.401-pos.z);
      float d2=max(dot(w,w),.012);
      float falloff=sat(-1.+1.284*w.z)+.27*sat(w.z*1.96);
      lamp+=vec3(.974,.784,.519)*max(0.,dot(N,w)*inversesqrt(d2))*falloff*(night?.581:.388)/(1.+.151*d2);
   }
   if(k==4){
      nd=.402+.558*abs(dot(n,sunDir));
      vis=.19+.81*vis;ambient+=night?.021:.095;
      if(!night)dir+=vec3(.716,.588,.164)*pow(sat(dot(ray,sunDir)),5.)*(.31+.69*nd);
   }
   if(!night&&clay<.5&&pass==0)vis*=cloudLight(pos);
   vec3 c=base*((ambient+dir*nd*vis)*ao+lamp);
   if(k==20)c=night?vec3(1.33,1.118,.798):vec3(.98,.97,.945);
   if(k==1||k>=21&&k<=24||spec>0.){
      float f=pow(1.-sat(dot(-ray,N)),3.214);
      vec3 r=reflect(ray,N);
      if(k==1||k>=21&&k<=24){
         float rnd=hash(floor(uv*vec2(.684,.245)));
         vec2 warp=vec2(noise(uv*vec2(.552,.493)),noise(uv*vec2(.71,.497)+4.51))-.5;
         vec2 panelTilt=vec2(rnd,hash(floor(uv*vec2(.684,.245))+.71))-.5;
         vec3 rr=normalize(r+tangent*(warp.x*.027+panelTilt.x*.017)+bit*(warp.y*.021+panelTilt.y*.014));
         vec3 refl=reflected(rr,k==24?3.674:.887);
         if(facadeOn==1&&abs(dot(front.xyz,n))>.91){
            float delta=dot(front,vec4(pos,1.));
            float blend=1.-smoothstep(1.345,5.438,abs(delta));
            vec4 p=facadeM*vec4(pos-2.*delta*front.xyz,1.);
            vec2 st=.5+.5*p.xy/p.w+warp*.011+panelTilt*.004;
            if(p.w>0.)refl=mix(refl,texture(facadeMap,st).rgb,edgeFade(st)*blend);
         }
         float blind=step(.802,rnd)*(.104+.036*cos(uv.y*54.)*(1.-smoothstep(8.,31.,dist)));
         vec3 behind=base*(night?.139:.476)+blind*(night?.319:1.)+rnd*(night?.017:.061);
         float F=.527+.329*f;
         if(k==24)F=.214+.319*f;
         if(k==22)F=.299+.402*f;
         if(k==23)F=.402+.456*f;
         if(k==21)F=.287+.431*f;
         refl=mix(refl,vec3(.738,.934,1.054)*gray(refl),.294+.372*smoothstep(.03,.4,-r.z));
         c=mix(behind,refl*vec3(.79,.935,1.084),F)+base*(night?.041:.076);
         c*=.724+.276*vis;
         if(!night){
           c*=.955+.078*rnd;
           c=mix(c,c*vec3(1.112,1.039,.934),sat(dot(rr,sunDir))*float(period!=0));
         }
         if(night){
           vec3 lights=windowLight(uv,n,ray,dist);
           c+=lights*(k==22?.047:k==24?.216:k==21?.119:k==23?.74:.744);
           if((k==1||k==23)&&pos.z>.3){
              vec2 tile=floor(uv*vec2(.072,.242));
              float t=hash(tile);
              float fracH=fract((uv.y+.51)/4.12);
              float curtain=(.022+.084*step(.216,t)+.381*step(.479,t))
                   *(.505+.391*smoothstep(.14,.86,fracH));
              float spread=1.+(.054*cos(uv.x*19.))*(1.-smoothstep(18.,52.,dist));
              float led=.213*exp(-abs(fracH-.855)*29.3);
              c+=mix(vec3(.697,.882,1.),vec3(1.,.889,.678),smoothstep(.235,.551,t))*
                 (curtain*spread+led)*(.863+.347*step(.8,abs(n.x)));
           }
           c+=lamp*.183;
           if(pos.x< -25.12&&pos.x> -36.71&&abs(pos.y+113.529)<1.755&&pos.z<3.29)
             c=mix(c,behind*.337+refl*vec3(.32,.361,.493)+vec3(.077,.083,.079),.461);
         }else{
           c+=vec3(.814,.778,.623)*pow(sat(dot(rr,sunDir)),216.)*vis;
         }
         if(k==24)c=mix(c,base*(ambient+dir*vis*nd+lamp),.601);
      }else if(k==3){
         vec3 rf=reflected(r,1.88);
         if(waterOn==1){
            vec4 p=waterM*vec4(pos,1.);
            vec2 st=.5+.5*p.xy/p.w+N.xy*vec2(.177,.441);
            if(p.w>0.)rf=mix(rf,texture(waterMap,st).rgb,edgeFade(st));
         }
         c=mix(c*.649,rf,.413+.457*f);
         if(!night)c+=pow(sat(dot(r,sunDir)),142.)*vis*.656;
         else c+=lamp*.062;
      }else if(k==12&&closeUp>0.){
         vec3 metallic=reflected(r,3.19)*mix(vec3(.514,.577,.636),base,.519);
         c=mix(c,metallic*ao,(.054+.213*f+.158*gray(base))*closeUp);
         if(!night)c+=vec3(1.,.955,.87)*(.43*vis*pow(sat(dot(r,sunDir)),76.)+.071*f);
      }else if(!night)c+=spec*vec3(1.,.955,.87)*(f*.619+vis*pow(sat(dot(r,sunDir)),38.));
   }
   // Rain left on stone and asphalt. Reuse the courtyard reflection with a separate
   // surface normal, exposure mask, and Fresnel response. Keep covered paving mostly dry.
   if(wet==1&&pass==0&&clay<.5&&n.z>.8&&pos.z<.34&&dist<125.&&(k==5||k==7||k==14||k==15)){
      vec2 w=pos.xy;
      float cover=120.-textureLod(depthTop,(w+vec2(140,0))/900.+.5,0.).r*140.;
      float openSky=(1.-smoothstep(105.,125.,dist))*mix(1.,.246,smoothstep(2.,7.,cover));
      float noise0=noise(.487*w+1.851);
      float level=noise(w*.172)*.49+noise0*.238+.196*noise(w*1.644)+.076*noise(w*7.853);
      float pool=smoothstep(.461,.62,level);
      float gloss=pow(1.-sat(-ray.z),3.6);
      float road=k==7?1.:0.;
      vec2 wave=vec2(noise(w*1.74),noise(w*1.286+4.55))-.5;
      vec2 ripple=wave*.008+clamp(N.xy,vec2(-.081),vec2(.081))*(.275-.21*pool);
      vec3 rr=reflect(ray,normalize(vec3(ripple,1.)));
      vec3 reflectedPave=reflected(rr,3.14);
      if(waterOn==1){
        vec4 h=waterM*vec4(pos,1.);
        vec2 m=.5+.5*h.xy/h.w+ripple*(.526+.32*road);
        vec2 e=vec2(.00163,.00317)*mix(2.,.33,pool);
        if(h.w>0.){
          vec3 shine=texture(waterMap,m).rgb*.41+.145*(texture(waterMap,m+e).rgb+texture(waterMap,m-e).rgb+
                  texture(waterMap,m+e*vec2(-1,1)).rgb+texture(waterMap,m+e*vec2(1,-1)).rgb);
          reflectedPave=mix(reflectedPave,shine,edgeFade(m));
        }
      }
      float coat=(.107+.291*gloss)*(.553+.31*road)+pool*(.226+gloss*.331);
      vec3 damp=c*(.789-.098*road-.133*pool);
      float spark=pow(sat(dot(rr,sunDir)),115.)*.866*vis*float(!night);
      vec3 coated=mix(damp,reflectedPave*vec3(.966,1.,1.021)+vec3(1.,.843,.683)*spark,coat);
      c=mix(c,coated,openSky);
   }
   if(clay>.5)c=mix(c,vec3(.535,.71,.823),hi*.628);
   else c=mix(c,vec3(.974,.662,.315),hi*.217);
   float aerial=smoothstep(66.,382.,cameraPosition.z);
   float airDist=dist*mix(1.,.493,aerial)/(1.+max(0.,cameraPosition.z-371.)*.00172);
   float fog=1.-exp(-pow(airDist*(night?.00153:.001107),1.656));
   c=mix(c,hazeTint(),fog*.813);
   c=atmosphereMix(c,dist);
   #ifdef GLAZED_SCREEN
     float opacity=.313+.42*pow(1.-sat(dot(-ray,n)),2.45);
     gl_FragColor=vec4(c*vec3(.82,1.,1.124),opacity);
   #else
     gl_FragColor=vec4(c,1.);
   #endif
 }
`
