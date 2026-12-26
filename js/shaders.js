'use strict';
// All shaders. GLSL_* are shared pieces. FIELDS is the block of numbers every shader can read.
const NL = 6; // lamps standing in the world that can shine at once
const FIELDS = [
  ['mat4', 'VP'], ['mat4', 'IVP'], ['mat4', 'SP'],
  ['vec4', 'cam'],   // eye, time
  ['vec4', 'h0'], ['vec4', 'h1'], // headlights: place, brightness of each
  ['vec4', 'hF'], ['vec4', 'hR'], ['vec4', 'hU'], // where they point. hF.w: main beam, hR.w shadow on
  ['vec4', 'hC'],    // colour
  ['vec4', 'tl'], ['vec4', 'tC'], // tail lights: place, reach; colour
  ['vec4', 'skT'], ['vec4', 'skH'], ['vec4', 'gnd'], // sky above, sky at the horizon, light from below
  ['vec4', 'sunD'], ['vec4', 'sunC'], // moon or low sun behind the cloud
  ['vec4', 'fog'],   // density, ground drift, cloud, storm
  ['vec4', 'wind'],  // velocity, gust
  ['vec4', 'res'],   // picture size, one over it
  ['vec4', 'mis'],   // exposure, seconds driven, clear sky, spare
  ['vec4', 'snw'],   // snow lying: on the land, on the trees, how wet the road is, painted lines
  ['vec4', 'av'], ['vec4', 'av2'], // the slide: how far along the road, how deep, which side it comes from, seconds; how far it has flowed, how near
  ['vec4', 'bol'],   // lightning: which way, how bright the stroke, which stroke, how far the glow of it fills the cloud
  ['vec4', 'hel'],   // how far into the worst of the storm
  ['vec4', 'rwy'],   // the lanes: where the strip of road that uRw holds begins, and how much of it a metre is
  ['vec4', 'cP'],    // our own car: middle, and whether it shades the ground
  ['vec4', 'LP', NL], ['vec4', 'LC', NL]
];
const GLSL_F = 'layout(std140) uniform F{\n' + FIELDS.map(f => f[0] + ' ' + f[1] + (f[2] ? '[' + f[2] + ']' : '') + ';').join('\n') + '\n};\n';
const GLSL_S = `
float sat(float x){return clamp(x,0.,1.);}
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
`;
const V_HEAD = '#version 300 es\nprecision highp float;\n' + GLSL_F + GLSL_S;
const F_HEAD = '#version 300 es\nprecision highp float;\nprecision highp sampler2DShadow;\nprecision highp sampler3D;\n' + GLSL_F + GLSL_S;

// how bright a headlight is in a given direction: a dipped beam has a sharp flat top and lifts a little to the right
const GLSL_BEAM = `
float beamI(vec3 d){
  float z=dot(d,hF.xyz); if(z<.05) return 0.;
  float ax=dot(d,hR.xyz)/z, ay=dot(d,hU.xyz)/z;
  float top=-.004+.050*ss(.0,.42,ax);
  float cut=1.-ss(top-.016,top+.030,ay);
  float dn=min(ay,0.); // the lower the ray, the nearer it lands, and the weaker it needs to be
  float hot=.00050/pow(dn*dn+.0004,1.13)*exp(-ax*ax*9.);
  float wide=.00013/pow(dn*dn+.0016,1.25)*exp(-ax*ax*1.7);
  float foot=exp(-ax*ax*1.1)*ss(-1.3,-.12,ay)*.006;
  float spill=.016*exp(-(ax*ax*.7+ay*ay*2.6));
  float hi=hF.w*(exp(-ax*ax*34.-(ay-.006)*(ay-.006)*170.)*1.35+exp(-ax*ax*4.-(ay-.02)*(ay-.02)*26.)*.16);
  return (cut*(hot+wide+foot)+spill+hi)*ss(.05,.35,z);
}
// light arriving at p from both lamps: rgb and, in L, the mean direction towards them
vec3 beams(vec3 p,out vec3 L,out float e0){
  vec3 a=h0.xyz-p,b=h1.xyz-p; float da=dot(a,a),db=dot(b,b);
  float ia=h0.w*beamI(-a*inversesqrt(da))/(da+.6),ib=h1.w*beamI(-b*inversesqrt(db))/(db+.6);
  L=normalize(a*(ia+1e-6)+b*(ib+1e-6)); float x=ia+ib; x=x/(1.+x*.022); e0=x; return hC.rgb*x;
}
`;
const GLSL_LIGHT = GLSL_BEAM + `
uniform sampler2DShadow uSh; uniform sampler2D uNz;
float shadow(vec3 p,vec3 N){
  if(hR.w<.5) return 1.;
  vec4 q=SP*vec4(p+N*.05,1.); if(q.w<=0.) return 1.; vec3 c=q.xyz/q.w*.5+.5; if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  c.z-=.00035; float s=0.; for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)*.0007; s+=texture(uSh,vec3(c.xy+o,c.z));} return s*.25;
}
// everything that lights a rough surface. wrap: how far light creeps round, for snow. ao: shade in hollows
vec3 lit(vec3 p,vec3 N,vec3 alb,float wrap,float ao,float sh,out vec3 L,out vec3 E){
  float e; E=beams(p,L,e)*sh; float nl=dot(N,L); vec3 c=E*max(0.,(nl+wrap)/(1.+wrap));
  c+=mix(gnd.rgb,mix(skH.rgb,skT.rgb,.6),N.y*.5+.5)*ao*skT.w;
  c+=sunC.rgb*max(0.,(dot(N,sunD.xyz)+wrap)/(1.+wrap));
  if(tl.w>0.) for(int i=0;i<2;i++){ vec3 t=tl.xyz+hR.xyz*(float(i)*1.44-.72)-p; float d2=dot(t,t); c+=tC.rgb*.5*tl.w/(d2+.4)*max(0.,(dot(N,t)*inversesqrt(d2)+.3)/1.3)*ss(.1,.75,dot(normalize(t),hF.xyz)); }
  for(int i=0;i<${NL};i++){ vec3 q=LP[i].xyz-p; float r=dot(q,q); if(LP[i].w<=0.) continue; float w=LP[i].w; if(r>w*w*9.) continue; c+=LC[i].rgb/(r+.25)*max(0.,(dot(N,q)*inversesqrt(r)+wrap)/(1.+wrap))*(1.-ss(w*1.5,w*3.,sqrt(r))); }
  return c*alb;
}
// the shine of ice, wet tarmac and paint
float ggx(vec3 N,vec3 V,vec3 L,float a){ vec3 H=normalize(V+L); float nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),.02),a2=a*a,d=nh*nh*(a2-1.)+1.; float k=a*.5; return a2/(3.1416*d*d)*nl*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }
vec3 shine(vec3 p,vec3 N,vec3 V,float a,float f0,vec3 E,vec3 L,vec3 sky){
  float fr=f0+(1.-f0)*pow(sat(1.-dot(N,V)),5.); vec3 c=E*ggx(N,V,L,a)*3.1416*(f0+(1.-f0)*pow(sat(1.-dot(V,normalize(V+L))),5.));
  for(int i=0;i<${NL};i++){ if(LP[i].w<=0.) continue; vec3 q=LP[i].xyz-p; float r=dot(q,q); c+=LC[i].rgb/(r+.25)*ggx(N,V,q*inversesqrt(r),a)*3.*fr; }
  if(tl.w>0.) for(int i=0;i<2;i++){ vec3 t=tl.xyz+hR.xyz*(float(i)*1.44-.72)-p; float d2=dot(t,t); t*=inversesqrt(d2); c+=tC.rgb*.5*tl.w/(d2+.4)*ggx(N,V,t,max(a,.10))*2.*fr*ss(.1,.75,dot(t,hF.xyz)); }
  return c+sky*fr*(1.-a*.7);
}
// clear air fades with distance; colour far away is the storm's own
float trans(float d,float y){ return exp(-d*fog.x); }
`;

const SH = {};

// --- the ground: snow, road, rock. One shader for all of it, told apart by what each point carries
SH.land = [V_HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aR; layout(location=3) in vec4 aS; uniform vec3 uOff;
out vec3 vP; out vec3 vN; out vec4 vR; out vec4 vS; out float vA; out float vB; out float vH; uniform sampler2D uCl;
// the slide lies on the road behind its front: a rolling carpet of broken blocks, steep at the nose
float deep(float s,float u,float e){ float w=textureLod(uCl,vec2(u*.045,av2.x*.013),2.).z; float d=av.x-s+(w-.45)*9.; if(d<=0.) return 0.; float k=1.-exp(-d*.42); vec2 q=vec2(s-av2.x*.85,u); float l=textureLod(uCl,q*.085,1.).z*1.0+textureLod(uCl,q*.27+.3,0.).z*.45; return av.y*k*(.42+l)*(1.+.30*u*av.z/8.)*(1.-ss(8.,13.2,e)); }
void main(){ vP=aP+uOff; vN=aN.xyz; vA=aR.z<90.?1.:aN.w; vH=aN.w*2.; vR=aR; vS=aS; vB=0.;
  if(av.y>0.&&aR.z<90.&&aR.x<av.x+5.){ float h=deep(aR.x,aR.y,aR.z); if(h>0.){ vP.y+=h; vH+=h; vB=ss(.02,.30,h); float ds=(deep(aR.x+.5,aR.y,aR.z)-h)*2.,du=(deep(aR.x,aR.y+.4,aR.z)-h)*2.5; vec3 fw=vec3(aS.w,0.,-sqrt(max(0.,1.-aS.w*aS.w))*sign(aR.w)),rt=vec3(-fw.z,0.,fw.x); vN=normalize(vN-fw*ds-rt*du); vA*=.55+.45*ss(.2,1.6,h); } }
  gl_Position=VP*vec4(vP,1.); }`,
F_HEAD + GLSL_LIGHT + `
in vec3 vP; in vec3 vN; in vec4 vR; in vec4 vS; in float vA; in float vB; in float vH; out vec4 o;
uniform sampler2D uSn,uCl,uRd,uRk,uTr,uRw; uniform float uFar;
// snow running before the wind: wavering threads that come in waves. d: which way it blows, t: how far it has blown
float stream(vec2 p,vec2 d,float t){ vec2 q=vec2(dot(p,d),dot(p,vec2(-d.y,d.x))); vec4 a=texture(uNz,vec2((q.x-t*.8)*.0071,q.y*.0173)); float y=q.y+(a.r-.5)*7.+(texture(uNz,vec2((q.x-t*.9)*.031,q.y*.043)).g-.5)*1.6; vec4 b=texture(uNz,vec2((q.x-t)*.026,y*.27)),c=texture(uNz,vec2((q.x-t*1.12)*.094,y*1.15)); float f=b.r*.46+b.g*.20+c.g*.34; return ss(.46,.72,f)*ss(.25,.70,a.b*.6+b.b*.4); }
vec3 nm(vec4 t,float k){ return vec3((t.xy-.5)*2.*k,1.); }
void main(){
  vec3 V=cam.xyz-vP; float D=length(V); V/=D; vec3 N=normalize(vN),Ng=N;
  float s=vB>.02?vR.x-av2.x*.85:vR.x,u=vR.y,e=vR.z,near=1.-ss(30.,90.,D),slp=vR.z<90.?ss(1.75,2.5,vS.z):0.;
  vec2 w=vP.xz;
  vec4 n1=texture(uNz,w*.021),n2=texture(uNz,w*.0043+.3);
  float drift=texture(uNz,w*.11+n1.xy*.1).r;
  // wind-packed snow at two sizes
  vec4 a=texture(uSn,w*.23),b=texture(uSn,w.yx*.061+.37),c=texture(uSn,w*1.31+.11);
  vec2 g=(a.xy-.5)*.55+(b.yx-.5)*.75+(c.xy-.5)*.40*near; float hgt=a.z*.6+b.z*.4;
  vec3 alb=vec3(.86,.88,.91)*(.90+.14*hgt); float ao=vA*(.72+.28*hgt),wrap=.10,ice=0.,rough=.9,spk=1.;
  bool road=e<90.; float tar=0.,bsh=1.;
  // before the snow comes: yellow grass, heather and gravel, with white creeping in from the hollows
  float cv=1.; vec3 dl=vec3(0.); vec2 dg=vec2(0.);
  if(snw.x<1.15){ vec4 d1=texture(uNz,w*.37),d2=texture(uNz,w*1.9+.3); float f=n2.r*.34+n1.g*.36+drift*.30; f=.5+(f-.5)*1.7; cv=ss(-.11,.11,f+(d2.g-.5)*.22*near+(Ng.y-.90)*.5-(.90-snw.x*.86));
    dl=mix(vec3(.150,.112,.050),vec3(.066,.070,.034),ss(.35,.65,n2.b)); dl=mix(dl,vec3(.085,.048,.040),ss(.55,.75,n1.b)*.7); dl*=(.45+.65*d1.g+.55*(d2.r-.3)*near)*(.75+.5*c.z); dg=(d2.rg-.5)*1.5*near+(d1.gb-.5)*.9; }
  alb=mix(dl,alb,cv); g=mix(dg,g,cv); ao*=mix(.80,1.,cv); wrap*=cv; spk*=cv;
  vec3 fw=vec3(0.),rt=vec3(0.);
  if(road){
    fw=vec3(vS.w,0.,-sqrt(max(0.,1.-vS.w*vS.w))*sign(vR.w)); rt=vec3(-fw.z,0.,fw.x); g=vec2(dot(g,fw.xz),dot(g,rt.xz)); // from here on, slopes run along and across the road
    // --- ploughed ridge: broken lumps thrown on lumps
    float bank=ss(-.45,.25,e+(n1.r-.5)*.5)*(1.-ss(2.6,4.6,e));
    bank*=1.-.75*ss(.70,.92,Ng.y)*ss(.22,.50,vH); float bcv=snw.x<1.15?ss(-.12,.12,.5+(texture(uNz,vec2(s*.043,u*.21)).r-.5)*1.6+(texture(uNz,vec2(s,u)*.9).g-.5)*.3-(.74-snw.x*.85)):1.; bank=max(bank,max(vB,slp)); float uu=u+sign(u)*vH; // measured up the face of the ridge, so nothing stretches
    vec4 l1=texture(uCl,vec2(s,uu)*.36),l2=texture(uCl,vec2(uu,s)*.95+.2);
    vec2 gb=(l1.xy-.5)*2.7+(l2.yx-.5)*1.7*near; float hb=l1.z*.65+l2.z*.35; { vec3 tl0=mix(h0.xyz,h1.xyz,.5)-vP; vec2 q=vec2(dot(tl0,vec3(vS.w,0.,-sqrt(max(0.,1.-vS.w*vS.w))*sign(vR.w))),abs(dot(tl0,vec3(sqrt(max(0.,1.-vS.w*vS.w))*sign(vR.w),0.,vS.w)))*.5+.001); q=normalize(q)*.050; float h2=texture(uCl,(vec2(s,uu)+q)*.36).z,h3=texture(uCl,(vec2(s,uu)+q*2.2)*.36).z; bsh=1.-bank*near*.72*sat(max(h2-l1.z-.03,(h3-l1.z)*.7-.03)*5.); }
    g=mix(g,gb,bank); ao=mix(ao,vA*(.48+.66*hb),bank); alb=mix(alb,mix(vec3(.105,.092,.074)*(.5+.8*hb),vec3(.82,.845,.88)*(.72+.34*hb)*mix(1.,.86,n1.g),bcv),bank); wrap=mix(wrap,.10*bcv,bank);
    // --- the driven surface
    float on=(1.-ss(-.55,.12,e+(l1.z-.5)*.8))*(1.-max(vB,slp));
    if(on>0.){
      // how the snow lies here, lane by lane (snow.js): cov 0 is scraped to the tarmac, .5 trodden, 1 fresh
      float rx=(s-rwy.x)*rwy.y; vec4 q0=texture(uRw,vec2(rx,.25)),q1=texture(uRw,vec2(rx,.75)); if(rwy.y<=0.||rx<0.||rx>1.){ q0=vec4(.5,.5,.5,0.); q1=vec4(1.,.5,0.,.5); }
      float shp=q0.w,cu=u-(q0.z-.5)*6.-(texture(uNz,vec2(s*.013,.71)).r-.5)*mix(2.2,.25,shp)-(texture(uNz,vec2(s*.21,u*.12)).g-.5)*mix(1.1,.22,shp),le=mix(.55,.07,shp),lane=ss(-le,le,cu),cov=mix(q0.x,q0.y,lane),clr=ss(.36,.10,cov),frs=ss(.60,.95,cov),edg=exp(-pow(cu/mix(.45,.20,shp),2.))*shp*abs(q0.x-q0.y);
      float mid=(texture(uNz,vec2(s*.0039,.37)).r-.5)*.5+(q1.y-.5)*6.*q1.x; float ud=u-sign(u)*q1.w*8.*.48,dd=q1.z; if(dd>q1.x) mid=u-ud; float trk=max(q1.x,dd)*ss(.22,.45,cov); float du=abs(abs(u-mid)-.78), rut=1.-ss(.10,.27,du+(texture(uNz,vec2(s*.09,u*.3)).g-.5)*.16), rut2=exp(-pow(abs(abs(u-mid)-1.05),2.)*30.)*.5;
      rut=sat(rut+rut2*.6)*trk; float wob=texture(uNz,vec2(s*.035,u*.16)).g, wear=texture(uNz,vec2(s*.012,u*.05+.5)).r;
      vec4 r1=texture(uRd,vec2(s*.25,u*.25)),r2=texture(uRd,vec2(s*.071+.3,u*.36));
      vec4 mk=texture(uTr,vec2(s/164.,u/14.+.5)); float mark=mk.r*step(abs(u),7.);
      float deep=max(clamp(vS.z,0.,1.6)*(1.-clr),frs*1.05),grit=sat(-vS.z)*(1.-frs*.9), loose=sat(deep*(1.2-rut*.8)+(1.-rut)*.80-.20-rut*.25+(wob-.5)*.8+edg*1.2+frs*.5)*(1.-grit*.75)*(1.-clr*(1.-edg));
      vec2 gr=(r1.xy-.5)*mix(.75,1.25,rut)*near+(r2.xy-.5)*.5; gr=mix(gr,(l2.yx-.5)*1.1*near+g*.6,loose*.85);
      // packed snow greys where tyres polish it and dirt collects
      float pack=sat(rut*(1.-deep*.7)*.95+mark*.55); vec3 ar=mix(mix(vec3(.80,.82,.85),vec3(.60,.63,.68),snw.x<1.15?.5:1.),vec3(.185,.195,.21)*(.65+.65*r1.b),pack*(.82+.18*wear)); ar*=.86+.22*r2.b; ar=mix(ar,vec3(.87,.89,.92)*(.84+.25*l2.z),loose*.85*(1.-mark*.6));
      { float sx=abs(u-mid)-.78; float lip=exp(-pow((abs(sx)-.17)/.07,2.))*trk; gr.y+=edg*sign(cu)*(q0.x<q0.y?-1.:1.)*2.2; gr*=1.-frs*.35; { float bl=texture(uCl,vec2(s*.05,u*.05)).z; ar*=1.+frs*(bl-.5)*.22; } gr.y-=sign(u-mid)*sign(sx)*lip*(1.05+.6*deep)*(.7+.6*r1.b); ar*=1.-.35*trk*exp(-pow((abs(sx)-.12)/.045,2.))*(1.-loose*.5); } float ar_ao=mix(.86+.14*r1.b,.60+.45*l2.z,loose);
      // sand and stone chips thrown on the turns
      if(grit>.01){ vec2 q1=mat2(.83,.56,-.56,.83)*vec2(s,u),q2=mat2(.36,-.93,.93,.36)*vec2(s,u); float gb=texture(uNz,vec2(s*.021,u*.11)).r*.6+texture(uNz,q2*.093).g*.4; vec2 gq=q1*9.,gi=mod(floor(gq),289.),gf=fract(gq)-.5; vec3 gh=fract(vec3(gi.xyx)*vec3(.1031,.1030,.0973)); gh+=dot(gh,gh.yzx+33.33); gh=fract((gh.xxy+gh.yzz)*gh.zyx); float gn=step(.45,gh.x)*ss(.05+.22*gh.y,.02,length((gf-(gh.yz-.5)*.6)*vec2(1.,1.+gh.z))); float gk=gn*grit*near*near*ss(.30,.60,gb+rut*.12),gm=grit*ss(.28,.72,gb+rut*.18+(r2.b-.5)*.3); ar=mix(ar,ar*vec3(.76,.66,.55),gm*.6); ar=mix(ar,vec3(.24,.195,.15),gk*.75); }
      // worn through to tarmac
      float bare=vS.y; tar=ss(.52,.70,bare*(.50+.62*rut)+(wob-.5)*.42+(r1.b-.5)*.30+(n1.b-.5)*.22)*(1.-frs); { float stk=texture(uNz,vec2(s*.010,u*1.7)).r*.6+texture(uNz,vec2(s*.05,u*.5+.3)).g*.4; tar=max(tar,clr*ss(.22,.46,stk-(1.-clr)*.35+.10)*(1.-edg)); } vec3 at=vec3(.040,.042,.046)*(.7+.7*r2.a); ar=mix(ar,at,tar); gr=mix(gr,(r1.xy-.5)*.20,tar); { // paint on the road, worn, and gone where the snow lies
        float wn=ss(.30,.62,r1.b*.5+n1.b*.6)*tar,px=max(fwidth(u),.012),ec=e+.38; float ln=(1.-ss(.055,.055+px,abs(ec)))*.75; float cl=(1.-ss(.06,.06+px,abs(u)))*(1.-ss(3.,3.25,mod(s,9.)))*step(2.4,-e); ar=mix(ar,vec3(.55,.55,.52),ln*wn*snw.w); ar=mix(ar,vec3(.62,.40,.05),cl*wn*snw.w); ar=mix(ar,ar*vec3(1.45,1.42,1.38),(1.-snw.z)*tar); }
      rough=mix(.75,mix(.62,.23+.25*n1.g,snw.z),tar); ar_ao=mix(ar_ao,1.,tar);
      // glazed ice: dark, smooth, with bubbles and trapped white
      ice=ss(.32,.62,vS.x+(wob-.5)*.55+(rut-.4)*.12)*(1.-clr); float fros=ss(.45,.8,texture(uNz,w*.33).g*.6+r1.b*.5); ar=mix(ar,mix(vec3(.10,.125,.145),vec3(.42,.46,.50),fros*.75),ice*(1.-mark*.15)); gr=mix(gr,(r2.yx-.5)*.10+(r1.xy-.5)*.10*fros,ice); rough=mix(rough,.075+.20*fros,ice); ar_ao=mix(ar_ao,1.,ice);
      // our own tyre marks: a pressed groove with a lip
      float ed=(mk.b-.5)*2.; gr.y+=ed*mix(1.1,2.7,loose)*step(abs(u),7.); ar*=1.-mark*mix(.10,.36,loose); ar=mix(ar,ar*vec3(.80,.90,1.08),mark*loose*.6); ar_ao*=1.-mark*loose*.35;
      alb=mix(alb,ar,on); g=mix(g,gr,on); ao=mix(ao,vA*ar_ao,on); wrap=mix(wrap,.07,on); ice*=on; tar*=on; spk*=1.-on*.75*(1.-loose);
      rough=mix(.9,rough,on);
    }
  }
  // --- rock shows where nothing can lie
  float lfr=ss(12.,55.,D); vec4 nf=texture(uNz,w*.0088+vP.y*.0013); float st=1.-Ng.y, nw=mix(texture(uNz,w*.0021+vP.y*.0006+.3).r,texture(uNz,vec2(dot(w,vec2(.8,.6))*.021,dot(w,vec2(-.6,.8))*.006+vP.y*.004)).g,.5),rk=ss(mix(.27,.20,lfr),mix(.36,.44,lfr),st+(mix(n1.r,nf.r*.25+nf.g*.15+nw*.75-.075,lfr)-.5)*mix(.30,.62,lfr)+(b.z-.5)*.06*(1.-lfr))*(1.-ss(.0,1.,road&&e<1.6?1.:0.));
  if(rk>0.){
    vec3 an=abs(Ng); an/=an.x+an.y+an.z; vec4 rx=texture(uRk,vP.zy*vec2(.16,.21)),rz=texture(uRk,vP.xy*vec2(.16,.21)),q=(rx*an.x+rz*an.z)/(an.x+an.z+1e-3); vec4 qx=texture(uRk,vP.zy*.63+.4),qz=texture(uRk,vP.xy*.63+.4),q2=(qx*an.x+qz*an.z)/(an.x+an.z+1e-3);
    float lf=ss(9.,48.,D); vec4 q3=mix(texture(uRk,vec2(vP.x*.8+vP.z*.6,vP.y*1.15+vP.x*.2)*.037+.2),texture(uRk,vec2(vP.z*.7-vP.x*.7,vP.y*.9)*.0113+.6),.45); q=mix(q,q3,lf); q2=mix(q2,vec4(.5),lf); vec3 t=normalize(cross(vec3(0,1,0),Ng)+1e-4),bt=cross(Ng,t); vec2 gg=((q.xy-.5)*2.6+(q2.xy-.5)*1.3*near)*(1.-lf*.45); vec3 Nr=normalize(Ng+t*gg.x+bt*gg.y);
    vec3 ra=mix(vec3(.085,.080,.076),vec3(.20,.19,.18),q.z)*(.55+.75*q2.z)*mix(vec3(1.),vec3(1.12,1.,.86),n2.g);
    // snow caught on every ledge
    float led=ss(.60,.78,Ng.y*.55+Nr.y*.45+(q.z-.5)*.35+mix((n1.g-.5)*.85+(n2.b-.5)*.35,(mix(nf.b,nw,.65)-.5)*1.1,lfr)); led*=snw.x>1.1?1.:ss(.62,.30,(1.-snw.x)*.55+(q.z-.5)*.5); ra=mix(ra,vec3(.80,.83,.87),led); vec3 Ng2=road?normalize(Ng-fw*g.x-rt*g.y):normalize(Ng-vec3(g.x,0.,g.y)),Ns=normalize(Ng2+vec3(0.,.5,0.));
    N=normalize(mix(Ng2,mix(Nr,Ns,led*.6),rk)); alb=mix(alb,ra,rk); ao=mix(ao,vA*(.35+.65*q.a),rk); wrap*=1.-rk*(1.-led); spk*=1.-rk; rough=mix(rough,.62,rk*(1.-led));
  } else {
    if(road) N=normalize(Ng-fw*g.x-rt*g.y); else N=normalize(Ng-vec3(g.x,0.,g.y)); }
  N=normalize(mix(N,Ng,uFar*.4));
  float csh=0.; if(cP.w>0.){ vec3 dc=vP-cP.xyz; vec2 q=max(abs(vec2(dot(dc,hR.xyz),dot(dc,hF.xyz)))-vec2(.66,1.95),0.); float cs=ss(1.15,.0,length(q))*ss(1.6,.6,abs(dc.y)); csh=cs*cP.w; ao*=1.-.88*csh; }
  vec3 L,E; float sh=(D<70.?shadow(vP,Ng):1.)*bsh; vec3 col=lit(vP,N,alb,wrap,ao,sh,L,E);
  // light that has gone into the snow and come back out
  col+=alb*E*.035*(1.-tar)*(1.-ice)*(1.-rk)*cv;
  // shine
  vec3 R=reflect(-V,N); vec3 sky=mix(skH.rgb,skT.rgb,sat(R.y*1.6))*skT.w*(.35+.65*sat(R.y*3.+.6)); float f0=mix(.018,.04,max(ice,tar));
  col+=shine(vP,N,V,max(rough*rough,.012),f0,E,L,sky)*mix(.12,1.,max(ice,tar))*ao;
  // single crystals catching the lamps
  if(spk>.01&&D<13.){ vec2 cw=w*110.; vec3 k=fract(sin(vec3(dot(floor(cw),vec2(127.1,311.7)),dot(floor(cw),vec2(269.5,183.3)),dot(floor(cw),vec2(419.2,371.9))))*43758.5453); vec3 H=normalize(L+V); float f=fract(k.x*17.+dot(H,(k-.5)*46.)); float tw=ss(.988,1.,f)*(1.-ss(.0,.45,length(fract(cw)-.5))); col+=E*tw*2.6*spk*(1.-ss(5.,13.,D)); }
  // dry snow streaming over the surface
  // four thin layers, each a little higher and quicker than the last, so it has depth and slides over itself as you pass
  if(fog.y>.01){ float up=ss(.3,.8,Ng.y),clear=1.; if(up>0.){ vec2 lean=V.xz/max(V.y,.07); float k0=fog.y*(1.-tC.w*.75),k1=tC.w,g0=0.,jt=texture(uNz,gl_FragCoord.xy/256.+fract(mis.y*vec2(5.13,2.71))).a; int m=D<45.?4:2;
    for(int i=0;i<m;i++){ float fi=(float(i)+.1+.9*jt)/float(m),hh=.40*fi*fi; vec2 p=w+lean*hh; float d=0.; if(k0>.02) d+=stream(p,vec2(-.622,.783),av2.z*(1.+.35*fi))*k0; if(k1>.02) d+=stream(p,vec2(cos(hU.w),sin(hU.w)),av2.w*(1.+.35*fi))*k1*1.35; clear*=1.-min(.8,d*mix(.62,.34,fi)*4./float(m)); g0+=i==0?d:0.; }
    col*=1.-.42*sat(g0)*up; col=mix(col,(E*.72+skH.rgb*skT.w*.80)*(1.-.85*csh),(1.-clear)*up*.88); } }
  o=vec4(col,1.);
}`];

// --- solid models: car, poles, rails, signs, houses
const GLSL_INST = `layout(location=4) in vec4 aA; layout(location=5) in vec4 aB; layout(location=6) in vec4 aC; layout(location=7) in vec4 aD;
vec3 place(vec3 p){vec4 q=vec4(p,1.);return vec3(dot(aA,q),dot(aB,q),dot(aC,q));} vec3 turn(vec3 n){return vec3(dot(aA.xyz,n),dot(aB.xyz,n),dot(aC.xyz,n));}`;
SH.solid = [V_HEAD + GLSL_INST + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aK; uniform float uS;
out vec3 vP; out vec3 vN; out vec3 vK; out vec3 vL; out float vA; flat out int vM; flat out vec4 vD;
void main(){ vL=aP.xyz*uS; vP=place(vL); vN=normalize(turn(aN.xyz)); vA=aN.w; vK=aK.rgb; vM=int(aP.w*32767.+.5); vD=aD; gl_Position=VP*vec4(vP,1.); }`,
F_HEAD + GLSL_LIGHT + `
in vec3 vP; in vec3 vN; in vec3 vK; in vec3 vL; in float vA; flat in int vM; flat in vec4 vD; out vec4 o; uniform sampler2D uSn,uRk,uSg;
void main(){
  vec3 V=cam.xyz-vP; float D=length(V); V/=D; vec3 N=normalize(vN); if(dot(N,V)<0.) N=-N; vec3 K=pow(max(vK,0.),vec3(2.2)); vec4 sg=vec4(0.); if(vM==11||vM==12){ float ce=floor(vD.x+.5); sg=texture(uSg,(vec2(mod(ce,4.),floor(ce*.25))+clamp(vK.rg,.004,.996))*.25); if(sg.a<.5) discard; K=pow(sg.rgb/max(sg.a,.01),vec3(2.2)); if(dot(vN,V)<0.) K=vec3(.20,.205,.21); } float rough=.6,f0=.04,snow=0.; vec3 glow=vec3(0.); float metal=0.; float retro=0.;
  vec4 q=texture(uRk,vec2(vL.x+vL.z,vL.y)*.7+vD.w);
  if(vM==1){ rough=.55; K*=.7+.5*q.z; }              // painted or galvanised steel
  else if(vM==2){ rough=.42; metal=.7; K*=.75+.4*q.z; }
  else if(vM==3){ retro=1.; rough=.4; }              // reflecting sheet
  else if(vM==4){ rough=.85; K*=.65+.6*q.z; }        // wood, stone, concrete
  else if(vM==5){ glow=K*vD.x; if(vD.z>1.5) glow*=vL.x<0.?vD.z-2.:vD.w-2.; }                     // lit from inside
  else if(vM==6){ rough=.12; }                       // glass, car paint
  else if(vM==7){ rough=.9; }                        // rubber
  else if(vM==8){ glow=K*vD.y; rough=.2; }           // lamps that switch: brake, tail
  else if(vM==9){ snow=1.; }
  else if(vM==11){ retro=dot(vN,V)>0.?1.:0.; rough=.4; }             // a painted sign, front

  else if(vM==10){ // paint, dulled by salt low down and frost in patches
    if(vD.w>.3) K=K.bbg*vec3(1.,2.6,1.15)+vec3(0.,.01,.02);
    vec4 g1=texture(uNz,vL.zy*vec2(.55,.8)+.1),g2=texture(uNz,vec2(vL.x+vL.z,vL.y)*3.1); float salt=ss(.72,.30,vL.y+(g1.r-.5)*.40)*(.45+.55*g2.g); salt=max(salt,ss(.62,.80,g1.g*.6+g2.r*.4)*.35); K=mix(K,vec3(.42,.44,.47),salt*.78); rough=mix(.13,.75,salt); f0=.05; }
  float top=ss(.35,.8,N.y+(q.a-.5)*.5)*vD.z; if(vM==10) top*=ss(.50,.60,texture(uNz,vL.xz*.9+.2).g*.6+texture(uNz,vL.xz*3.7).r*.4+ss(.9,1.4,vL.y)*.2); if(vM!=5&&vM!=8&&vM!=3&&vM!=6&&vM!=11&&vM!=12) snow=max(snow,top);
  if(vM!=9) snow*=ss(.12,.80,snw.y+(q.a-.5)*.3); K=mix(K,vec3(.84,.87,.90),snow); if(snow>.5){ vec4 a=texture(uSn,vP.xz*.9); N=normalize(N+vec3(a.x-.5,0.,a.y-.5)*.8); rough=.9; metal=0.; }
  vec3 L,E; float sh=D<70.?shadow(vP,N):1.; float ao=vA; vec3 col=lit(vP,N,K*(1.-metal*.7),mix(.0,.12,snow),ao,sh,L,E); vec3 R=reflect(-V,N); vec3 sky=mix(skH.rgb,skT.rgb,sat(R.y*1.6))*skT.w*ss(-.3,.2,R.y); col+=shine(vP,N,V,max(rough*rough,.01),mix(f0,.5,metal),E,L,sky)*mix(vec3(1.),K*2.,metal)*ao*(1.-snow*.9);
  // reflectors send the lamps straight back
  { float l=max(col.r,max(col.g,col.b)); if(l>1.4) col*=(1.4+1.3*(1.-exp((1.4-l)*.45)))/l; } // things right in front of the lamps stay snow, not a white hole
  if(retro>0.){ vec3 e2=E*(sh>0.?1.:0.); col=K*(e2*26.*max(0.,dot(N,V))+skH.rgb*skT.w*.7); }
  o=vec4(col+glow,1.); }`];
SH.solidSh = [V_HEAD + GLSL_INST + `layout(location=0) in vec4 aP; uniform float uS; void main(){ gl_Position=SP*vec4(place(aP.xyz*uS),1.); }`, F_HEAD + `out vec4 o; void main(){ o=vec4(1.); }`];

// --- trees: cards cut out of a painted branch
SH.leaf = [V_HEAD + GLSL_INST + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aT;
out vec3 vP; out vec3 vN; out vec2 vT; out float vA; out float vK; flat out vec4 vD;
void main(){ vec3 q=aP; float f=aT.z; float sw=sin(cam.w*1.7+aA.w*.7+aC.w*.5+q.y*.35)*.5+sin(cam.w*4.3+aA.w+q.x*2.)*.22; q.xz+=normalize(wind.xz+1e-3)*(sw*.05+.05)*f*length(wind.xz)*.05*(.2+q.y*.05); vP=place(q); vN=turn(aN.xyz); vA=aN.w; vT=aT.xy; vK=aT.w; vD=aD; gl_Position=VP*vec4(vP,1.); }`,
F_HEAD + GLSL_LIGHT + `
in vec3 vP; in vec3 vN; in vec2 vT; in float vA; in float vK; flat in vec4 vD; out vec4 o; uniform sampler2D uAt; uniform float uCov;
// trees come and go through a fine grid of dots, never all at once. w: the share left out, or, below nothing, the share left in
float grid(vec2 p){ ivec2 g=ivec2(p)&3; int bx=g.x^g.y; return (float(((bx&1)<<3)|((g.y&1)<<2)|(bx&2)|((g.y&2)>>1))+.5)/16.; }
void main(){ if(vD.w!=0.){ float g=grid(gl_FragCoord.xy); if(vD.w>0.?g<vD.w:g>=-vD.w) discard; }
  vec4 t=texture(uAt,vT); vec4 fz=texture(uNz,vT*21.); float al=t.a+(fz.g-.5)*.55; if(uCov>.5){ al=sat((al-.42)/max(fwidth(al),.02)+.5); if(al<.05) discard; } else if(al<.42) discard;
  vec3 V=cam.xyz-vP; float D=length(V); V/=D; vec3 N=normalize(vN); float bark=step(vK,.5);
  float edge=max(0.,vK-1.); float sn=ss(.40,.70,t.r*.85+(fz.b-.5)*.5+(vD.x-.5)*.35+.12-edge*.62-(1.-snw.y)*.62)*(1.-bark); vec3 K=mix(vec3(.018,.030,.020),vec3(.050,.066,.036),t.g)*(1.-bark)+bark*vec3(.060,.048,.040)*(.5+t.g); K=mix(K,vec3(.82,.85,.89)*(.50+.60*t.b),sn); if(bark>.5) K=mix(K,vec3(.8,.83,.87),snw.y*ss(.55,.75,t.r+dot(normalize(vN),-normalize(wind.xyz+1e-3))*.35));
  N=normalize(N+(t.b-.5)*V.yzx*.6+V*.35);
  vec3 L,E; float sh=D<70.?shadow(vP,N):1.; vec3 col=lit(vP,N,K,mix(.5,.35,sn),vA,sh,L,E); o=vec4(col,al); }`];
SH.leafSh = [V_HEAD + GLSL_INST + `layout(location=0) in vec3 aP; layout(location=2) in vec4 aT; out vec2 vT; void main(){ vT=aT.xy; gl_Position=SP*vec4(place(aP),1.); }`, F_HEAD + `in vec2 vT; out vec4 o; uniform sampler2D uAt; void main(){ if(texture(uAt,vT).a<.45) discard; o=vec4(1.); }`];

// --- sky: cloud lit from somewhere behind, and mountains fading into it
const FULL = '#version 300 es\nprecision highp float;\nout vec2 vT; void main(){ vec2 p=vec2(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.); vT=p*.5+.5; gl_Position=vec4(p,DEPTH,1.); }';
SH.sky = [FULL.replace('DEPTH', '.99999'), F_HEAD + `
in vec2 vT; out vec4 o; uniform sampler2D uNz;
float rdg(float a,float f,float k){ float h=0.,w=.5; for(int i=0;i<5;i++){ float n=texture(uNz,vec2(a*f+k,k*.37)).r; h+=w*(1.-abs(n*2.-1.)); f*=2.03; w*=.48; k+=.31; } return h; }
void main(){ vec4 q=IVP*vec4(vT*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-cam.xyz); float y=d.y;
  vec3 c=mix(skH.rgb,skT.rgb,ss(-.02,.55,y))*skT.w; vec2 p=d.xz/(max(y,.0)+.16); float t=cam.w*.004;
  float n=texture(uNz,p*.05+t).r*.55+texture(uNz,p*.13-t*1.7).g*.30+texture(uNz,p*.33+t*2.).r*.15; c*=mix(1.,.55+.95*n,fog.z); float sd=max(dot(d,sunD.xyz),0.),up=pow(sd,10.); c+=sunC.rgb*up*.55*(.4+n); if(sunD.w>0.){ float cb=ss(.46,.66,n+(.10-y)*.35)*ss(.0,.07,y); c=mix(c,mix(skH.rgb*.95,sunC.rgb*.62,ss(.72,.99,sd))*(.55+.8*n),cb*.75*sunD.w); c+=sunC.rgb*(pow(sd,3.)*.10+pow(sd,60.)*.35+pow(sd,900.)*2.2)*sunD.w; }
  // the worst of the storm: something burns behind the edge of the world
  if(hel.x>.002){ float ax=atan(d.x,-d.z); float g1=texture(uNz,vec2(ax*.23+t*.8,.21)).r,g2=texture(uNz,vec2(ax*.7-t*1.3,y*1.1+.4)).g; c+=(vec3(.62,.115,.022)*exp(-max(y-.01,0.)*(8.5-4.*g1))*(.25+1.5*g1*g2)+vec3(.20,.030,.012)*ss(.42,.72,n)*exp(-max(y,0.)*2.2))*hel.x; }
  // lightning: the cloud lit from inside, and the stroke itself, a crooked line with side branches that die out
  if(bol.y+bol.w>.002){ float da=atan(d.x,-d.z)-bol.x; da-=6.2832*floor(da/6.2832+.5); vec2 e=vec2(da*max(.15,sqrt(max(0.,1.-y*y))),y); c+=vec3(.52,.62,1.)*bol.w*exp(-dot(e-vec2(0.,.22),e-vec2(0.,.22))*3.2)*(.25+1.5*n*n);
    if(bol.y>.002&&y>-.05){ float s=bol.z; float wob=0.,am=.075,fr=4.; for(int i=0;i<6;i++){ wob+=am*(texture(uNz,vec2(y*fr*.31+s*.137,s*.071+float(i)*.19)).r*2.-1.); am*=.56; fr*=2.05; } wob*=ss(-.05,.12,y); float top=ss(.62,.40,y),dd=abs(e.x-wob),w=res.w*1.4; float b=ss(w*1.9+.0017,0.,dd)*1.2+.0024/(dd+.004)*.55+.03/(1.+dd*dd*900.); b*=top;
      for(int j=0;j<4;j++){ float fj=float(j),y0=.42-.085*fj-.05*fract(s*.37+fj*.61),sg=fract(s*.21+fj*.5)<.5?-1.:1.,L=.10+.10*fract(s*.53+fj*.27),t2=(y0-y)/L; if(t2>0.&&t2<1.){ float am2=.05,f2=9.,q2=0.; for(int i=0;i<4;i++){ q2+=am2*(texture(uNz,vec2(y*f2*.31+s*.31+fj,.13+float(i)*.23)).g*2.-1.); am2*=.55; f2*=2.1; } float w0=0.,a3=.075,f3=4.; for(int i=0;i<3;i++){ w0+=a3*(texture(uNz,vec2(y0*f3*.31+s*.137,s*.071+float(i)*.19)).r*2.-1.); a3*=.56; f3*=2.05; } float x2=w0+sg*(y0-y)*(.55+.7*fract(s+fj*.33))+q2*min(1.,t2*3.),d2=abs(e.x-x2); b+=(ss(w*1.5+.0006,0.,d2)*.6+.0007/(d2+.004)*.5)*(1.-t2)*top; } }
      c+=vec3(.74,.82,1.)*b*bol.y*7.; } }
  // two ranges across the valley
  if(mis.w>.001&&y>.0){ // the storm stops: stars between the last clouds, and a slow green curtain
    vec2 g=vec2(atan(d.x,-d.z)*95.,asin(y)*95.),id=floor(g),f=fract(g)-.5; vec3 h3=fract(vec3(id.xyx)*vec3(.1031,.1030,.0973)); h3+=dot(h3,h3.yxz+33.33); vec3 rn=fract((h3.xxy+h3.yzz)*h3.zyx); float open=ss(.62,.40,n);
    c+=vec3(.75,.85,1.)*ss(.16,.0,length(f-(rn.xy-.5)*.7))*ss(.80,.97,rn.b)*(.35+.65*rn.r)*.9*open*ss(.04,.2,y)*mis.w;
    float ax=atan(d.x,-d.z),w0=texture(uNz,vec2(ax*.11+t*.6,.37)).r*2.-1.,b0=y-(.16+.17*w0+.05*sin(ax*5.+cam.w*.07)); float ray=.45+.55*texture(uNz,vec2(ax*1.9+w0*.4+t*2.,.11)).g; float cur=ss(-.012,.03,b0)*exp(-max(b0,0.)*(5.5+4.*ray))*ray; float w1=texture(uNz,vec2(ax*.09-t*.5,.81)).g*2.-1.,b1=y-(.34+.20*w1); float r1=.4+.6*texture(uNz,vec2(ax*2.7-w1*.5-t*2.,.63)).r; cur+=.55*ss(-.012,.03,b1)*exp(-max(b1,0.)*(6.+4.*r1))*r1;
    c+=mix(vec3(.10,.52,.34),vec3(.30,.20,.50),ss(.03,.30,b0))*cur*.62*(.35+.65*open)*mis.w; }
  float a=atan(d.x,-d.z)/6.2832; for(int i=0;i<3;i++){ float fi=float(i),h=(.11-.030*fi)*rdg(a,2.+fi,fi*.27+.1)*1.35-.035-fi*.012, m=ss(h+.0016,h-.0016,y); float sn=texture(uNz,vec2(a*30.,y*22.+fi)).r; vec3 rc=mix(skH.rgb,skT.rgb*.5,.35+.22*fi)*skT.w*(.55+.55*sn*ss(h-.10,h,y))*(.78-.16*fi); c=mix(c,rc,m*mis.z); }
  o=vec4(c,1.); }`];

// --- the lit air: how much of the beams the falling snow scatters back
SH.air = [FULL.replace('DEPTH', '0.'), F_HEAD + GLSL_BEAM + `
in vec2 vT; out vec4 o; uniform sampler2D uD,uNz; uniform sampler3D uN3;
void main(){ float z=texture(uD,vT).r; vec4 q=IVP*vec4(vT*2.-1.,z*2.-1.,1.); vec3 e=q.xyz/q.w-cam.xyz; float D=length(e); vec3 d=e/D; float far=min(D,85.);
  ivec2 g=ivec2(gl_FragCoord.xy)&3; int bx=g.x^g.y; float j=(float(((bx&1)<<3)|((g.y&1)<<2)|(bx&2)|((g.y&2)>>1))+.5)/16.; vec3 c=vec3(0.); float t0=0.; const int N=16;
  for(int i=0;i<N;i++){ float f=(float(i)+j)/float(N),t=far*f*f+.02,dt=2.*far*f/float(N); vec3 p=cam.xyz+d*t; vec3 L; float ie; vec3 b=beams(p,L,ie); float n=texture(uN3,(p-wind.xyz*cam.w*.5)*.045).r; n=mix(1.,n*2.,.65); float ph=.55+.45*pow(max(dot(-d,-L)*-1.,0.),2.); c+=b*n*ph*exp(-t*fog.x*1.6)*dt*(.30+.70*ss(2.,16.,t));
    for(int k=0;k<${NL};k++){ if(LP[k].w<=0.) continue; vec3 r=LP[k].xyz-p; c+=LC[k].rgb*.5/(dot(r,r)+1.)*n*dt; } }
  o=vec4(c*fog.x*.40,1.); }`];
// each four by four block holds sixteen different starting points: their mean is the smooth answer
SH.soft = [FULL.replace('DEPTH', '0.'), F_HEAD + `
in vec2 vT; out vec4 o; uniform sampler2D uA,uD;
void main(){ vec2 px=1./vec2(textureSize(uA,0)); float z=texture(uD,vT).r; vec3 a=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 t=vT+(vec2(float(i&1),float(i>>1))*2.-1.5)*px; float k=1./(.02+abs(texture(uD,t).r-z)*40.); a+=texture(uA,t).rgb*k; w+=k; } o=vec4(a/w,1.); }`];
// lay the air over the picture
SH.haze = [FULL.replace('DEPTH', '0.'), F_HEAD + `
in vec2 vT; out vec4 o; uniform sampler2D uT,uD,uA;
float lin(float z){ vec4 q=IVP*vec4(vT*2.-1.,z*2.-1.,1.); return length(q.xyz/q.w-cam.xyz); }
void main(){ float z=texture(uD,vT).r; vec3 c=texture(uT,vT).rgb; float D=z>=.99995?1e4:lin(z); vec4 q=IVP*vec4(vT*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-cam.xyz);
  // spread the half-size air, keeping to things at the same depth
  vec2 px=1./vec2(textureSize(uA,0)); vec3 a=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 of=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)*px; float z2=texture(uD,vT+of).r; float k=1./(.02+abs(z2-z)*60.*(1.-z+.001)/(1.-z+.0001)*.02+abs(z2-z)*400.); a+=texture(uA,vT+of).rgb*k; w+=k; } a/=w;
  float tr=exp(-D*fog.x); if(z>=.99995) tr=mix(ss(.02,.6,d.y),1.,mis.z)*mix(.55,1.,mis.z); vec3 far=mix(skH.rgb,skT.rgb,ss(.0,.5,d.y))*skT.w*.80; o=vec4(c*tr+far*(1.-tr)+a,1.); }`];

// --- falling snow: thousands of flakes drawn as the short streaks a camera would see
SH.flake = [V_HEAD + GLSL_BEAM + `
layout(location=0) in vec4 aS; uniform vec4 uBox; uniform vec3 uVel; uniform float uShut,uSize; uniform mat4 uCar; uniform vec4 uCab; out vec2 vQ; out vec4 vC; out float vZ;
void main(){ vec3 bx=uBox.xyz; float sp=.75+.5*aS.w; vec3 dr=vec3(sin(cam.w*(1.+aS.x*2.)+aS.y*40.),0.,cos(cam.w*(1.2+aS.y*2.)+aS.x*40.))*.18; vec3 p=aS.xyz*bx+wind.xyz*sp*cam.w+dr; vec3 c0=cam.xyz-bx*.5+hF.xyz*uBox.w; p=c0+mod(p-c0,bx);
  vec3 v=wind.xyz*sp-uVel; vec3 a=p-v*uShut*.5,b=p+v*uShut*.5; vec4 A=VP*vec4(a,1.),B=VP*vec4(b,1.); float bad=0.; if(A.w<.12||B.w<.12) bad=1.; vec3 lc=(uCar*vec4(p,1.)).xyz; if(abs(lc.x)<uCab.x&&lc.y>-.4&&lc.y<uCab.y&&abs(lc.z-uCab.w)<uCab.z) bad=1.;
  vec2 sa=A.xy/A.w*res.xy*.5,sb=B.xy/B.w*res.xy*.5,dl=sb-sa; float l=length(dl); vec2 t=l>.001?dl/l:vec2(1.,0.),n=vec2(-t.y,t.x); float r0=uSize*(.30+2.1*pow(aS.w,5.))*res.y/A.w, blur=1.5*max(0.,1.-A.w/2.4)*res.y*.006, r=max(r0+blur,.62); vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1)*2.-1.); vec2 s=mix(sa-t*r,sb+t*r,q.x)+n*q.y*r; float w=mix(A.w,B.w,q.x); vQ=vec2((q.x*(l+2.*r)-r)/max(r,.001),q.y); vC.w=l/max(r,.001);
  float D=length(p-cam.xyz); vec3 L; float e; vec3 E=beams(p,L,e); vec3 I=E*.75+mix(skH.rgb,skT.rgb,.5)*skT.w*1.15; for(int k=0;k<${NL};k++){ if(LP[k].w>0.){ vec3 g=LP[k].xyz-p; I+=LC[k].rgb*.5/(dot(g,g)+.6); } } float cover=min(1.,r0*r0/(r*r)*1.2)*min(1.,2.6*r/(l+2.*r)); vC.rgb=I*cover*1.35*exp(-D*fog.x)*ss(uBox.y*.62,uBox.y*.35,D*.7)*(1.-bad); vZ=A.z/A.w; gl_Position=bad>.5||max(vC.r,vC.b)<.0004?vec4(2.,2.,2.,1.):vec4(s/res.xy*2.,mix(A.z/A.w,B.z/B.w,q.x),1.); }`,
F_HEAD + `in vec2 vQ; in vec4 vC; in float vZ; out vec4 o; void main(){ float x=vQ.x<0.?vQ.x:max(0.,vQ.x-vC.w); float r=length(vec2(x,vQ.y)); float a=max(0.,1.-r*r); a*=sqrt(a); o=vec4(vC.rgb*a,a*sat(dot(vC.rgb,vec3(.3)))*.4); }`];
// puffs: snow thrown by the wheels, blown off banks and branches
SH.puff = [V_HEAD + GLSL_BEAM + `
layout(location=0) in vec4 aS; layout(location=1) in vec4 aC; out vec2 vQ; out vec4 vC; flat out float vR; out vec4 vS; flat out vec4 vG; flat out vec3 vU;
void main(){ vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vec4 c=VP*vec4(aS.xyz,1.); float an=aC.w; vec2 r=vec2(q.x*cos(an)-q.y*sin(an),q.x*sin(an)+q.y*cos(an)); float s=aS.w*res.y*.5*length(vec3(VP[0][1],VP[1][1],VP[2][1]))/max(c.w,.1); vec3 L; float e; vec3 E=beams(aS.xyz,L,e); vec3 t=tl.xyz-aS.xyz; E+=tC.rgb*tl.w/(dot(t,t)+.6)*.8; vC=vec4(E*.55+mix(skH.rgb,skT.rgb,.5)*skT.w*.7,aC.x*exp(-length(aS.xyz-cam.xyz)*fog.x)); vQ=q*.5+.5; vR=aC.y; { vec4 u0=VP*vec4(aS.xyz+vec3(0.,.01,0.),1.); vec2 ud=normalize(u0.xy/u0.w-c.xy/c.w+vec2(0.,1e-6)); vec2 uq=vec2(ud.x*cos(an)+ud.y*sin(an),-ud.x*sin(an)+ud.y*cos(an)); vG=vec4(uq,aC.z,length(aS.xyz-cam.xyz)); vU=tC.rgb*tl.w/(dot(t,t)*.060+2.)*.9+E*.30; } gl_Position=c.w<.15?vec4(2.,2.,2.,1.):vec4(c.xy/c.w+r*s/res.xy*2.,c.z/c.w,1.); vS=gl_Position; }`,
F_HEAD + `in vec2 vQ; in vec4 vC; flat in float vR; in vec4 vS; flat in vec4 vG; flat in vec3 vU; out vec4 o; uniform sampler2D uNz,uD; void main(){
  if(vG.z>2.5){ // fire in the crown of a tree
    vec2 p=vQ*2.-1.; float f=texture(uNz,vQ*.45+vR*vec2(3.,7.)).r*.6+texture(uNz,vQ*1.3+vR*5.).g*.4,r=length(p)+(f-.5)*1.1; float a=ss(.85,.10,r)*vC.a; if(a<.004) discard; vec3 k=mix(vec3(.55,.05,.005),mix(vec3(1.6,.42,.05),vec3(2.6,1.5,.5),ss(.55,1.,a)),ss(.08,.55,a)); o=vec4(k*a*3.4,a*.35); return; }
  if(vG.z>.5){ // a billow of the slide: round lumps on round lumps, light on top, dark in the folds
    vec2 p=vQ*2.-1.; vec2 w=p*.24+vR*vec2(3.1,5.3); vec4 a=texture(uNz,w),b=texture(uNz,w*2.7+.3+vG.w*0.); float f=a.r*.62+b.g*.30+texture(uNz,w*6.1).b*.14; float r=length(p)+(f-.5)*.80; float al=ss(.98,.55,r); if(al<.004) discard;
    vec2 e=vec2(.012,0.); float fx=texture(uNz,w+e).r*.62+texture(uNz,(w+e)*2.7+.3).g*.30-f+texture(uNz,w*6.1).b*.14,fy=texture(uNz,w+e.yx).r*.62+texture(uNz,(w+e.yx)*2.7+.3).g*.30-f+texture(uNz,w*6.1).b*.14; vec3 n=normalize(vec3(p*1.05-vec2(fx,fy)*2.1,.62)); float up=dot(n.xy,vG.xy); vec3 amb=mix(gnd.rgb*.70,skH.rgb*1.95,ss(-.85,.95,up))*skT.w; vec3 c=amb*(.72+.50*f)+sunC.rgb*max(0.,up*.6+.4)*.8+vU*(.35+.65*max(0.,n.z))*(.5+.8*f); { float l=dot(c,vec3(.33)),k=l/max(1e-4,dot(skH.rgb,vec3(.33))*skT.w*1.1); c=mix(vec3(l),c,.72)*mix(.42,1.35,ss(.55,1.30,k)); } c=mix(mix(skH.rgb,skT.rgb,.12)*skT.w*.95,max(c,vec3(0.)),exp(-vG.w*fog.x*.20)); al*=min(1.,vC.a*exp(vG.w*fog.x*.72)); o=vec4(c*al,al); return; }
 float r=length(vQ-.5)*2.; float n=texture(uNz,vQ*.32+vR).r*.6+texture(uNz,vQ*.9+vR*1.7).g*.4; float a=ss(1.,.15,r+(n-.5)*.9)*ss(.25,.75,n+.35*(1.-r))*vC.a; o=vec4(vC.rgb*a*(.6+.6*n),a); }`];

// --- tyre marks on a strip that rolls along with the car
SH.mark = ['#version 300 es\nprecision highp float; layout(location=0) in vec4 aP; out vec2 vQ; void main(){ vQ=aP.zw; gl_Position=vec4(aP.xy*2.-1.,0.,1.); }', '#version 300 es\nprecision highp float; in vec2 vQ; out vec4 o; void main(){ float a=abs(vQ.x); float t=.72+.28*step(.5,fract(vQ.y*9.+floor((vQ.x+1.)*2.5)*.5)); float k=(1.-smoothstep(.72,1.,a))*t; float lip=smoothstep(.62,.86,a)*(1.-smoothstep(.90,1.,a)); o=vec4(k,k,.5+.5*lip*sign(vQ.x),1.); }'];

// --- glow round bright things, then the last pass: lens, film, colour
SH.down = [FULL.replace('DEPTH', '0.'), '#version 300 es\nprecision highp float; in vec2 vT; out vec4 o; uniform sampler2D uT; uniform vec4 uP; void main(){ vec2 h=uP.xy; vec3 c=texture(uT,vT).rgb*4.+texture(uT,vT-h).rgb+texture(uT,vT+h).rgb+texture(uT,vT+vec2(h.x,-h.y)).rgb+texture(uT,vT-vec2(h.x,-h.y)).rgb; c/=8.; if(uP.z>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,2.2,l); c=min(c,vec3(24.)); } o=vec4(c,1.); }'];
SH.up = [FULL.replace('DEPTH', '0.'), '#version 300 es\nprecision highp float; in vec2 vT; out vec4 o; uniform sampler2D uT; uniform vec4 uP; void main(){ vec2 h=uP.xy; vec3 c=texture(uT,vT+vec2(-h.x*2.,0.)).rgb+texture(uT,vT+vec2(h.x*2.,0.)).rgb+texture(uT,vT+vec2(0.,h.y*2.)).rgb+texture(uT,vT-vec2(0.,h.y*2.)).rgb+2.*(texture(uT,vT+vec2(-h.x,h.y)).rgb+texture(uT,vT+h).rgb+texture(uT,vT+vec2(h.x,-h.y)).rgb+texture(uT,vT-h).rgb); o=vec4(c/12.*uP.z,1.); }'];
SH.post = [FULL.replace('DEPTH', '0.'), F_HEAD + `
in vec2 vT; out vec4 o; uniform sampler2D uT,uB,uNz; uniform vec4 uFx; // fade, blow, vignette, grain
vec3 film(vec3 x){ x=max(vec3(0.),x); mat3 A=mat3(.842,.0423,.0424,.0784,.8787,.0784,.0792,.0791,.8791); x=A*x; x=clamp((log2(x+1e-6)+10.5)/15.0,0.,1.); vec3 x2=x*x,x4=x2*x2; vec3 c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232; mat3 B=mat3(1.1969,-.0529,-.053,-.098,1.1519,-.098,-.099,-.0989,1.1511); return max(vec3(0.),B*c); }
void main(){ vec2 t=vT; vec3 c=texture(uT,t).rgb; vec3 b=texture(uB,t).rgb; c+=b*.075; vec2 q=(vT-.5)*vec2(res.x/res.y,1.); c*=1.-uFx.z*dot(q,q)*.55; c*=mis.x; c=film(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.12); c=mix(c,c*c*(3.-2.*c),.18); float g=texture(uNz,gl_FragCoord.xy/256.+fract(mis.y*vec2(7.13,3.71))).a-.5; c+=g*uFx.w*(.35+.65*sqrt(max(l,0.))*(1.-l)); o=vec4(mix(c,vec3(0.),uFx.x),1.); }`];

// --- textures drawn once by the graphics card. Each returns a height; slopes are worked out from it
const BAKE_HEAD = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform float uN;
float h1(vec2 p,float P,float k){ p=mod(p,P); p=fract(p*vec2(.1031,.1030)+k*.173); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y*3.7); }
vec2 h2(vec2 p,float P,float k){ return vec2(h1(p,P,k),h1(p,P,k+5.7)); }
float vn(vec2 x,float P,float k){ x*=P; vec2 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i,P,k),h1(i+vec2(1,0),P,k),f.x),mix(h1(i+vec2(0,1),P,k),h1(i+vec2(1,1),P,k),f.x),f.y); }
float fb(vec2 x,float P,float k,int n){ float a=.5,s=0.,t=0.; for(int i=0;i<n;i++){ s+=a*vn(x,P,k); t+=a; a*=.52; P*=2.; k+=1.3; } return s/t; }
vec3 vo(vec2 x,float P,float k){ x*=P; vec2 i=floor(x),f=fract(x); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec2 g=vec2(z,y),r=g+h2(i+g,P,k)-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h1(i+g,P,k+9.);}else if(d<b)b=d; } return vec3(sqrt(a),sqrt(b),id); }
float sat(float x){return clamp(x,0.,1.);} float ss(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3.-2.*t);}
`;
const BAKE = {
  // wind-packed snow: low waves, crusts with an edge, grains
  sn: [1024, `float H(vec2 p){ float w=fb(p,3.,1.,4); float r=fb(p+vec2(0.,w*.10),5.,4.,3); float cr=abs(fract(p.y*7.+w*2.4+fb(p,6.,9.,3)*1.1)-.5)*2.; cr=ss(.0,.9,cr); float gr=fb(p,90.,3.,3); float lump=fb(p,18.,7.,4); return w*.32+cr*.10*ss(.35,.65,r)+lump*.34+gr*.17; }`, 5.5],
  // broken, ploughed snow: blocks on blocks
  cl: [1024, `float blk(vec2 p,float P,float k){ vec2 q=p+(vec2(fb(p,P*1.,k,3),fb(p,P*1.,k+4.,3))-.5)*.5/P*1.6; vec3 v=vo(q,P,k); return (1.-ss(.05,.75,v.x))*(.35+.65*v.z)*ss(.0,.16,v.y-v.x); } float H(vec2 p){ float a=blk(p,5.,1.),b=blk(p,11.,2.),c=blk(p,24.,3.),d=blk(p,52.,4.); return .10+max(a*.62,max(b*.46,c*.32))+b*.14+c*.10+d*.10+fb(p,40.,8.,3)*.13; }`, 9.],
  // the driven surface: tread marks, scrapes along the road, crumbs. x runs along the road
  rd: [1024, `float H(vec2 p){ float l=fb(p*vec2(1.,1.),6.,2.,4); float sc=0.; { vec2 q=vec2(p.x*2.,p.y*46.); vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); float a=h1(vec2(mod(i.x,2.),i.y),46.,1.),b=h1(vec2(mod(i.x+1.,2.),i.y),46.,1.),c=h1(vec2(mod(i.x,2.),i.y+1.),46.,1.),d=h1(vec2(mod(i.x+1.,2.),i.y+1.),46.,1.); sc=mix(mix(a,b,f.x),mix(c,d,f.x),f.y); } float row=floor(p.y*16.); float tr=ss(.18,.42,abs(fract(p.x*36.+h1(vec2(row,1.),16.,3.)+(.5-abs(fract(p.y*16.)-.5))*.8)-.5)); tr*=ss(.42,.62,fb(p,4.,8.,3)); float cr=1.-ss(.10,.42,vo(p,38.,5.).x); cr*=step(.62,vo(p,38.,5.).z); return l*.40+sc*.24+tr*.13+cr*.13+fb(p,110.,6.,3)*.24; }`, 6.],
  // rock: tilted beds, cracks, broken faces
  rk: [1024, `float H(vec2 p){ vec2 q=p+(vec2(fb(p,4.,2.,4),fb(p,4.,6.,4))-.5)*.16; vec3 v=vo(q*vec2(1.,1.),6.,3.),v2=vo(q,15.,7.); float cr=ss(.0,.14,v.y-v.x)*.6+ss(.0,.16,v2.y-v2.x)*.4; float bed=fract(q.y*6.+q.x*2.+fb(p,3.,5.,3)*1.2); bed=ss(0.,.85,bed)*(1.-ss(.9,1.,bed)); float r=0.,a=.5,P=5.; for(int i=0;i<5;i++){ r+=a*(1.-abs(vn(q,P,float(i)+11.)*2.-1.)); a*=.5; P*=2.; } return v.z*.30+v2.z*.14+cr*.16+bed*.22+r*.34; }`, 8.],
  // drops and runs of melt on the glass. xy bend, z thickness, w which drops go first
  dr: [1024, `float drop(vec2 p,float P,float k,float mn,out float id){ vec2 x=p*P,i=floor(x),f=fract(x); vec2 c=.5+(h2(i,P,k)-.5)*.55; id=h1(i,P,k+3.); float r=mix(mn,.34,id*id)*step(.35,h1(i,P,k+8.)); vec2 d=(f-c)*vec2(1.,.86+.25*h1(i,P,k+6.)); d+=(vec2(vn(p,P*4.,k),vn(p,P*4.,k+2.))-.5)*.10; float q=length(d)/max(r,.001); return r<=0.?0.:sqrt(max(0.,1.-q*q))*r/P*9.; } float H(vec2 p){ float i; float a=drop(p,14.,1.,.10,i),b=drop(p,31.,2.,.12,i),c=drop(p,70.,3.,.14,i); return max(a,max(b,c)); }`, 7.]
};
const bakeFS = (body, k) => BAKE_HEAD + body + `\nvoid main(){ float e=1./uN; float h=H(vT); float dx=H(vT+vec2(e,0.))-H(vT-vec2(e,0.)),dy=H(vT+vec2(0.,e))-H(vT-vec2(0.,e)); vec2 g=vec2(dx,dy)*uN/1024.*${k.toFixed(1)}; g=g/(1.+length(g)*.6); float cav=H(vT)-.25*(H(vT+vec2(.012,0.))+H(vT-vec2(.012,0.))+H(vT+vec2(0.,.012))+H(vT-vec2(0.,.012))); o=vec4(.5+g.x*.5,.5+g.y*.5,sat(h),sat(.5+cav*2.4)); }`;

// --- the cabin. Worked out in the car's own space, so it never shakes. uFr: light from the storm ahead, uDs: dials, uRs: radio
SH.cabz = [V_HEAD + GLSL_INST + `layout(location=0) in vec4 aP; uniform float uS; uniform mat4 uCV; void main(){ gl_Position=uCV*vec4(place(aP.xyz*uS),1.); }`, F_HEAD + `out vec4 o; void main(){ o=vec4(0.); }`];
SH.cab = [V_HEAD + GLSL_INST + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aK; uniform float uS; uniform mat4 uCV;
out vec3 vP; out vec3 vN; out vec3 vK; out vec3 vL; out vec3 vLn; out float vA; flat out int vM; flat out vec4 vD;
void main(){ vL=aP.xyz*uS; vLn=aN.xyz; vP=place(vL); vN=normalize(turn(aN.xyz)); vA=aN.w; vK=aK.rgb; vM=int(aP.w*32767.+.5); vD=aD; gl_Position=uCV*vec4(vP,1.); }`,
F_HEAD + `
in vec3 vP; in vec3 vN; in vec3 vK; in vec3 vL; in vec3 vLn; in float vA; flat in int vM; flat in vec4 vD; out vec4 o;
uniform sampler2D uCl,uSn,uNz; uniform vec3 uEye,uFr,uSk,uUp,uDs,uRs,uFrD; uniform vec4 uLp[${NL}],uLq[${NL}],uDu; uniform float uOut,uAl; // uDu: snow blown in at the left, at the right, through the screen, and where across
float spec(vec3 N,vec3 V,vec3 L,float a){ vec3 H=normalize(V+L); float nh=max(dot(N,H),0.),a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(d*d)*max(dot(N,L),0.)*.25; }
void main(){
  vec3 V=normalize(uEye-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N; vec3 K=pow(max(vK,0.),vec3(2.2)); float a=.45,f0=.04,gr=0.,sz=9.; bool snow=vM==9;
  if(vM==0){ gr=.30; sz=11.; a=.42; } else if(vM==1){ gr=.34; sz=15.; a=.34; } else if(vM==2){ a=.12; f0=.6; } else if(vM==3){ gr=.55; sz=26.; a=.9; } else if(vM==4){ a=.30; f0=.05; gr=.06; sz=3.; } else if(vM==8){ gr=.9; sz=20.; a=1.; } else if(vM==10){ gr=.42; sz=10.; a=.40; }
  vec3 an=abs(normalize(vLn)); an=pow(an,vec3(4.)); an/=an.x+an.y+an.z; vec3 q=vL*sz; vec4 tx=texture(uCl,q.zy),ty=texture(uCl,q.xz),tz=texture(uCl,q.xy); vec2 g=(tx.xy-.5)*an.x+(ty.xy-.5)*an.y+(tz.xy-.5)*an.z; float hg=tx.z*an.x+ty.z*an.y+tz.z*an.z;
  if(uOut<.5&&!snow){ float ly=uDu.x*ss(.02,-.66,vP.x)+uDu.y*ss(.0,.66,vP.x)+uDu.z*ss(.62,.05,length(vec2(vP.x-uDu.w,vP.z+.72))); if(ly>.004){ float nn=texture(uNz,vL.xz*3.1+vL.y).r*.30+texture(uNz,vL.xz*17.).g*.34+texture(uNz,vL.xz*53.).b*.36,up=dot(normalize(vN)*sign(dot(normalize(vN),V)+1e-4),uUp); if(ly*ss(.10,.75,up)*1.12>nn) snow=true; } }
  if(snow){ vec4 s=texture(uSn,vL.xz*1.1); g=(s.xy-.5)*1.6; gr=1.; a=.9; K=vec3(.82,.85,.89); }
  vec3 t=normalize(cross(N,vec3(.3,1.,.2))),b=cross(N,t); N=normalize(N+(t*g.x+b*g.y)*gr*2.); K*=.80+.4*hg;
  float ao=vA*vA*.6+vA*.4; vec3 c=vec3(0.),s=vec3(0.);
  // light coming in through the windscreen from the lit snow and air ahead
  vec3 F=uFrD; float open=uOut>.5?1.:ss(.80,1.02,vP.y+max(0.,-.45-vP.z)*.30)*ss(1.5,-.35,vP.z); float w=max(0.,(dot(N,F)+.35)/1.35); c+=uFr*w*open; if(uOut<.5) c+=uFr*.21*(.55+.45*dot(N,vec3(0.,.5,.86))); s+=uFr*spec(N,V,F,a)*2.2*open;
  // the sky, from the windows
  float hem=dot(N,uUp)*.5+.5; c+=uSk*(uOut>.5?mix(.35,1.,hem):.74*mix(.45,1.,hem)); vec3 R=reflect(-V,N); float fr=f0+(1.-f0)*pow(sat(1.-dot(N,V)),5.); s+=(uSk*ss(-.2,.5,dot(R,uUp))+uFr*.8*ss(.4,.0,abs(dot(R,uUp)))*ss(.0,-.6,R.z))*fr/f0*.045*(uOut>.5?(vM==4?.75:2.2):open)*(1.-a*.6);
  // dials and radio
  if(uOut<.5){ vec3 l=vec3(-.36,.930,-.565)-vP; float d=dot(l,l); vec3 L=l/sqrt(d+1e-5); float cone=ss(-.1,.7,-L.z*-1.*-1.+.0); c+=uDs*(.010/(d+.010))*max(0.,dot(N,L)*.8+.2)*ss(.02,-.25,-vP.z-.60+.0*cone+.35*0.)*1.; s+=uDs*(.010/(d+.010))*spec(N,V,L,a)*3.;
    l=vec3(.02,.752,-.455)-vP; d=dot(l,l); L=l/sqrt(d+1e-5); c+=uRs*(.0045/(d+.006))*max(0.,dot(N,L)*.85+.15); s+=uRs*(.0045/(d+.006))*spec(N,V,L,a)*3.; }
  for(int i=0;i<${NL};i++){ if(uLp[i].w<=0.) continue; vec3 l=uLp[i].xyz-vP; float d=dot(l,l); vec3 L=l*inversesqrt(d); float in_=uOut>.5?1.:ss(.86,.55,abs(L.y))*.55; c+=uLq[i].rgb/(d+.3)*max(0.,dot(N,L)*.85+.15)*in_; s+=uLq[i].rgb/(d+.3)*spec(N,V,L,a)*2.*in_; }
  o=vec4((c*K*ao+s*f0/.04*.5*ao)*uAl,uAl); }`];
// instrument faces, radio window and the mirror: flat panels with their own light. vD.x says which
SH.dial = [V_HEAD + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aT; uniform mat4 uCV; uniform vec2 uMo; out vec2 vT; flat out float vW; out vec3 vP; void main(){ vT=aT.xy; vW=aT.z; vP=aP.xyz; if(vW>1.5&&vW<2.5) vP.x+=uMo.x; if(vW>2.5&&uMo.y<.5) vP=vec3(0.); gl_Position=uCV*vec4(vP,1.); }`,
F_HEAD + `in vec2 vT; flat in float vW; in vec3 vP; out vec4 o; uniform sampler2D uDi,uNz,uMi,uNv; uniform vec4 uDl,uDm; uniform float uBu; uniform vec3 uDs,uRs,uSk,uRed; 
float ndl(vec2 p,float a,float l,float w){ vec2 d=vec2(sin(a),cos(a)),q=vec2(dot(p,d),dot(p,vec2(d.y,-d.x))); return ss(w*(1.2-.7*q.x/l)+.012,w*(1.2-.7*q.x/l)-.004,abs(q.y))*ss(l+.01,l-.01,q.x)*ss(-.20,-.18,q.x); }
void main(){ vec3 c;
  if(vW<.5){ vec4 t=texture(uDi,vec2(vT.x,vT.y*.5)); c=t.rgb*t.rgb*uDs*1.05+uSk*.004; vec2 p=(vT-vec2(.275,.665))*vec2(2.64,-1.)*2.86,q=(vT-vec2(.725,.665))*vec2(2.64,-1.)*2.86; float n=max(ndl(p,uDl.x,.82,.040),ndl(q,uDl.y,.82,.040)); vec3 red=vec3(1.,.13,.035)*1.5*dot(uDs,vec3(.4)); c=mix(c,red,n); float hub=max(ss(.17,.15,length(p)),ss(.17,.15,length(q))); c=mix(c,vec3(.004)+uSk*.01,hub);
    // warning lights and the gear, from the lower half of the sheet
    vec2 g=(vT-vec2(.5,.80))/vec2(.060,.30)+.5; if(g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.){ vec4 k=texture(uDi,vec2((uDm.x+g.x)*.0625,.5+g.y*.125)); c+=k.rgb*uDs*.9; }
    for(int i=0;i<5;i++){ vec2 h=(vT-vec2(.424+float(i)*.038,.50))/vec2(.036,.19)+.5; float on=i==0?uDm.y:i==1?uDm.z:i==2?uDm.w:i==3?uDl.w:uDl.z; if(h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.){ vec4 k=texture(uDi,vec2((float(8+i)+h.x)*.0625,.5+h.y*.125)); c+=k.rgb*k.rgb*(on*1.7+.012); } } }
  else if(vW<1.5){ vec4 k=texture(uDi,vec2(vT.x*.5,.75+vT.y*.125)); c=k.rgb*uRs*1.5+uRs*.035; }
  else if(vW>2.5){ vec3 k=texture(uNv,vT).rgb; c=k*k*.42*(uDs.x+.12); vec2 e=min(vT,1.-vT); c*=ss(0.,.02,e.x)*ss(0.,.03,e.y); }
  else { // the mirror: the road behind, seen past the back window
    vec2 p=vec2(1.-vT.x,1.-vT.y); c=texture(uMi,p).rgb*1.12*(1.-.97*uBu); vec2 q=(p-.5)*vec2(3.55,1.); float fr=ss(.012,-.012,min(min(1.30-abs(q.x)-.10*(q.y+.5),.44-q.y),q.y+.40)); float hr=max(ss(.02,-.02,max(abs(q.x-.62)-.17,q.y+.27)),ss(.02,-.02,max(abs(q.x+.62)-.17,q.y+.27))); c=mix(c,uSk*.05+uDs*.004,max(fr,hr)*.97); c+=uSk*.03; c*=ss(0.,.012,vT.x)*ss(1.,.988,vT.x)*ss(0.,.04,vT.y)*ss(1.,.96,vT.y); }
  o=vec4(c,1.); }`];
// the windscreen: melted drops that bend the light, the arcs the wipers keep clear, rime at the edges
SH.glass = [FULL.replace('DEPTH', '0.'), F_HEAD + `
in vec2 vT; out vec4 o; uniform sampler2D uT,uB,uDr,uNz; uniform mat4 uCI; uniform vec3 uEye; uniform vec4 uWi,uFz,uSn,uBr,uCr[3]; uniform vec2 uHo; // uBr: left window gone, right window gone, hole in the screen, time. uCr: each crack's place, reach and number. uHo: where the hole is
// wiper phase, period, rain of flakes, buried; frost; burst of snow, seconds since, snow lying on the glass, powder running up it
float wiped(vec2 p,float px,float len,out float ed){ vec2 d=p-vec2(px,0.); float r=length(d),a=atan(d.y,d.x); float a0=.05,a1=1.74,m=(a0+a1)*.5,am=(a1-a0)*.5; ed=0.; if(r<.07||r>len||a<a0||a>a1) return 99.; float k=acos(clamp((m-a)/am,-1.,1.)),t=min(mod(uWi.x-k,6.2832),mod(uWi.x+k,6.2832))/6.2832*uWi.y; ed=ss(len-.012,len,r); return t; }
// one small heap of snow to a square: how thick here, whether it is there at all, when it goes
vec3 clod(vec2 p,float f,float k){ vec2 c=p*f+vec2(k*1.37,k*.71),i=floor(c); vec4 h=texelFetch(uNz,ivec2(mod(i*vec2(3.,7.)+k,vec2(textureSize(uNz,0)))),0); float r=.16+.30*fract(h.a*17.3); vec2 e=fract(c)-.5-(fract(h.xy*13.7)-.5)*(1.-2.*r); float d=length(e*vec2(1.,.82+.3*fract(h.b*9.)))/r; return vec3(sqrt(max(0.,1.-d*d)),fract(h.a*41.7),fract(h.g*23.1)); }
float hs1(float x){ return fract(sin(x*12.9898+4.1)*43758.5453); }
// one star in the glass: spokes that wander, broken rings between them, and every piece leaning its own way
void star(vec2 z,float R,float sd,float px,inout vec2 of,inout float ln,inout float wh){ float r=length(z); if(r>R*1.25) return; float n=11.+floor(sd*5.),wv=(texture(uNz,z*.8+sd).r-.5)*.20*ss(.02,.30,r)+(texture(uNz,z*4.+sd).g-.5)*.022*ss(.01,.05,r); float k=(atan(z.y,z.x)/6.2832+.5)*n+wv,id=mod(floor(k),n),f=fract(k),hr=hs1(id+sd*31.),ra=f-(.5+(hr-.5)*.62),len=R*(.40+.80*hs1(id*3.+sd*17.));
  float dist=abs(ra)/n*6.2832*r,w=.0014+px*1.05; w*=mix(1.,.45,min(1.,r/len)); float a=ss(w,w*.2,dist)*ss(len,len*.6,r); float sec=ra>0.?id:id-1.; sec=mod(sec+n,n);
  float hs=hs1(sec*5.+sd*11.),q=pow(r/R,.62)*4.6+hs*.55+(ra+.5)*(hs1(sec+9.)-.5)*.5,ri=floor(q+.5),fr=abs(q-ri),dr=fr*r/(.62*max(q,.2)); float b=step(.5,ri)*step(.34+ri*.11,hs1(sec*7.+ri*3.+sd))*ss(w,w*.2,dr)*ss(R*.8,R*.55,r);
  ln=max(ln,max(a,b)*(.55+.45*texture(uNz,z*9.).b)); wh=max(wh,ss(.021,.006,r+(texture(uNz,z*14.).a-.5)*.016)*.95+.30*ss(.06,.015,r)*step(.55,texture(uNz,z*11.).b)); float g=floor(q); of+=(vec2(hs1(sec+g*13.+sd),hs1(sec*2.+g*7.+sd*3.))-.5)*.020*ss(R*.80,R*.12,r); }
void main(){ vec4 q=uCI*vec4(vT*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye); vec3 n=vec3(0.,.8330,-.5533),t=vec3(0.,.5533,.8330); float k=dot(vec3(0.,.96,-1.02)-uEye,n)/dot(d,n); vec3 h=uEye+d*k; vec2 p=vec2(h.x,dot(h-vec3(0.,.96,-1.02),t)); float hw=mix(.72,.58,p.y/.77);
  bool scr=k>0.&&abs(p.x)<hw+.03&&p.y>-.02&&p.y<.80; vec2 of=vec2(0.); float wet=0.,edge=0.,rime=0.,ln=0.,wh=0.,gone=0.,rim=0.; float since=9.,e1,e2;
  if(scr){ float a=wiped(p,-.57,.62,e1),b=wiped(p,.00,.56,e2); since=min(a,b); float fresh=ss(.0,2.6,min(since,9.)); vec4 r=texture(uDr,p*vec2(1.7,1.55)+.13); vec4 r2=texture(uDr,p*vec2(3.1,2.9)+.61); float show=mix(ss(.55,.0,fresh)*-1.+fresh,1.,step(50.,since)); float m1=ss(.02,.12,r.z)*step(1.-show*.85*uWi.z,texture(uNz,floor(p*vec2(1.7,1.55)*14.+.13*14.)/61.).a),m2=ss(.02,.10,r2.z)*step(1.-show*.75*uWi.z,texture(uNz,floor(p*vec2(3.1,2.9)*31.)/97.+.3).a);
    of=(r.xy-.5)*m1*.075+(r2.xy-.5)*m2*.045; wet=max(m1,m2*.8);
    // the thin film a blade leaves, streaked along its arc
    if(since<50.){ vec2 c=p-vec2(a<b?-.57:0.,0.); float rr=length(c); float st=texture(uNz,vec2(rr*3.1,.2)).b*texture(uNz,vec2(rr*9.7,.7)).a; edge=ss(.5,.0,since)*st*.5+.10*st; }
    float bd=min(min(hw-abs(p.x),p.y*1.2+.02),.79-p.y); rime=uFz.x*ss(.085,.0,bd+(texture(uNz,p*1.7).g-.5)*.05)*(since<50.?.55:1.)*(.55+.6*texture(uNz,p*9.).r); }
  if(scr){ vec2 of2=vec2(0.); float px=max(fwidth(p.x),.0006); for(int i=0;i<3;i++) if(uCr[i].z>.01) star(p-uCr[i].xy,uCr[i].z,uCr[i].w,px,of2,ln,wh);
    // the piece that fell out
    if(uBr.z>.01){ vec2 z=p-uHo; float r=length(z),k=(atan(z.y,z.x)/6.2832+.5)*9.,i0=floor(k),f=fract(k),R=mix(hs1(mod(i0,9.)+2.),hs1(mod(i0+1.,9.)+2.),f)*.085+.060-.030*sin(f*3.1416); R*=min(1.,uBr.z); gone=ss(px,-px,r-R); rim=ss(.0085,.0,abs(r-R-.004)); wh=max(wh,ss(.055,.0,r-R)*(.25+.75*step(.5,texture(uNz,z*8.).b))*.62); wh*=1.-gone; ln*=1.-gone; }
    { float cl=ss(.30,.10,length((p-vec2(-.34,.34))*vec2(1.,1.5))); ln*=1.-.62*cl; of2*=1.-.7*cl; } // the glass right in front of the driver stays clear enough to see through
    of=mix(of+of2,vec2(0.),gone); wet*=1.-gone; rime*=1.-gone; }
  else { // side windows
    vec2 s=vec2(h.z*0.+d.z/max(abs(d.x),.2),d.y/max(abs(d.x),.2)); vec4 r=texture(uDr,s*1.1+vec2(cam.w*.0,0.)); float m=ss(.02,.12,r.z)*step(.55,texture(uNz,floor(s*1.1*14.)/61.).a)*uWi.z; of=(r.xy-.5)*m*.05; wet=m*.7; rime=uFz.x*.10; float b=d.x<0.?uBr.x:uBr.y;
    if(b>.01){ // only teeth of it are left along the sill and up the post
      float X=d.x<0.?-.755:.755,k2=(X-uEye.x)/d.x; vec3 s3=uEye+d*k2; float zc=s3.z*17.+3.,i0=floor(zc),f=fract(zc),pk=.25+.5*hs1(i0*3.+X),tt=f<pk?f/pk:(1.-f)/(1.-pk),px=max(fwidth(s3.y),.0008); float top=.950+.012+tt*(.018+.085*pow(hs1(i0+X*5.),2.2)),yc=s3.y*15.,j0=floor(yc),g2=fract(yc),fro=-.30+(g2<.5?g2:1.-g2)*.13*hs1(j0+X); float g=max(ss(px,-px,s3.y-top),ss(px,-px,s3.z-fro-(1.40-s3.y)*.12)); gone=1.-g; rim=ss(.0045,.0,abs(s3.y-top))*step(fro,s3.z); of*=g; wet*=g; rime*=g; } }

  vec3 c=texture(uT,vT+of).rgb; vec3 g=texture(uB,vT).rgb; // softened picture, for what the wet glass smears
  c=mix(c,c*.80+g*.10,wet*.6)+g*(edge*.10+.010); c=mix(c,g*.30+c*.35+skH.rgb*skT.w*.5,rime);
  { vec3 lit=g*1.5+skH.rgb*skT.w*1.35+vec3(.010); c=mix(c*(1.-.25*sat(ln*3.)),lit,ss(.12,.75,ln)*.85); c=mix(c,lit*1.25,wh); c=mix(c,lit*1.25,rim*.9); }
  if(scr){ // snow on the glass: a row at the foot, single flakes, and all over when you hit a drift, until the next stroke
    float na=texture(uNz,p*1.35+.17).r,nb=texture(uNz,p*4.3).g,nc=texture(uNz,p*13.).b,un=step(50.,since),lyt=uSn.z;
    // caked snow along the foot of the glass, where the blades park
    float nz=(na-.5)*.026+(nb-.5)*.016+(nc-.5)*.005, th=(.010+.020*lyt)-(p.y+nz*.7);
    float px=max(fwidth(p.x),.0008)*1.2,lie=ss(-px,px,th)*max(un,step(p.y,.03))*ss(.02,.22,lyt);
    vec2 fc=p*vec2(30.,29.)+nb*.6,fi=floor(fc); vec4 fh=texelFetch(uNz,ivec2(mod(fi*vec2(3.,7.)+11.,vec2(textureSize(uNz,0)))),0); float age=un>.5?1.:sat(since/max(.4,uWi.y)); float fl=step(.62,fh.a)*step(fract(fh.a*41.),.22*lyt*age)*ss(.17,.09,length(fract(fc)-.5-(fh.xy-.5)*.5)+(nc-.5)*.10);
    // a drift thrown over the bonnet: heavy at the foot, breaking into clumps higher up, gone with the next stroke
    // it lands as lumps, crumbs and dust, each its own small heap, and the wind carries them up the glass and off
    float bu=0.,bt=0.; if(uSn.x>.01&&uSn.y<1.8){ float on=un>.5?1.:step(uSn.y-.02,since),up=uSn.y*uSn.y; vec2 b0=p+(vec2(nb,texture(uNz,p*4.3+.37).r)-.5)*.018+(vec2(nc,texture(uNz,p*13.+.41).r)-.5)*.007; float dn=uSn.x*(.80+.25*un)-p.y*1.05+(na-.5)*2.1+(nb-.5)*.5;
      vec3 c0=clod(b0-vec2(0.,up*.020),11.,3.),c1=clod(b0-vec2(0.,up*.05),25.,17.),c2=clod(b0-vec2(0.,up*.11),58.,41.),c3=clod(b0-vec2(0.,up*.20),120.,67.);
      float g0=c0.x*step(c0.y,dn*.62-.16)*ss(1.5,.9,uSn.y+c0.z*.5),g1=c1.x*step(c1.y,dn*.95-.10)*ss(1.15,.55,uSn.y+c1.z*.4),g2=c2.x*step(c2.y,dn*1.15)*ss(.85,.35,uSn.y+c2.z*.3),g3=c3.x*step(c3.y,dn*1.3+.05)*ss(.60,.20,uSn.y+c3.z*.3);
      bt=max(g0,max(g1*.62,max(g2*.36,g3*.22)))*on; bu=ss(.0,.62,bt*(.85+.5*nc)); bu=max(bu,sat(dn*.9+.15)*.55*ss(.42,.0,uSn.y)*on); }
    float cv=max(lie,max(fl*.60,bu*.96))*(1.-gone),tk=max(sat(th*70.),.25+bt*.75*step(.001,bu)); // seen from inside with the light behind it: bright and thin at the edge, dim where it lies thick
    vec3 sc=(skH.rgb*skT.w*mix(1.25,.40,tk)+g*mix(.55,.14,tk)+vec3(.004))*(.90+.20*nc); c=mix(c,sc,cv*mix(.80,.97,tk)); }
  if(uWi.w>0.){ float n=texture(uNz,p*.9+.2).r*.6+texture(uNz,p*3.7).g*.4,ht=scr?abs(p.x)*.5+(.8-p.y)*.35:.55; float cv=ss(1.02,.80,(1.-uWi.w)*1.5+n*.5-ht*.35); vec3 sn=(skH.rgb*.10+vec3(.0025))*(.5+n)*mix(1.,.30,uWi.w)+(scr?mix(vec3(.30,.36,.46),vec3(.62,.60,.55),exp(-length(p-vec2(0.,.05))*2.2))*(.42+.45*n+.35*texture(uNz,p*11.).b)*exp(-length((p-vec2(0.,.08))*vec2(.8,1.5))*1.7)*uWi.w:vec3(0.)); c=mix(c,sn,cv); }
  o=vec4(c,1.); }`];
// what the wind brings in through a broken window: it streams in, curls behind the wheel and is gone
SH.indoor = [V_HEAD + `
layout(location=0) in vec4 aS; uniform mat4 uCV; uniform vec4 uBr; uniform vec3 uHp; uniform vec3 uLi; out vec2 vQ; out vec4 vC;
void main(){ float tot=uBr.x+uBr.y+uBr.z*.8,k=aS.w*tot,life=fract(uBr.w*(.62+.55*aS.x)+aS.y*7.31),h2=fract(aS.x*37.7),h3=fract(aS.z*53.1); vec3 o,v; if(k<uBr.x){ o=vec3(-.75,mix(.98,1.38,aS.z),mix(-.34,.40,h2)); v=vec3(1.25,-.20,.62); } else if(k<uBr.x+uBr.y){ o=vec3(.75,mix(.98,1.38,aS.z),mix(-.34,.40,h2)); v=vec3(-1.25,-.20,.62); } else { o=uHp+vec3(aS.z-.5,h2-.5,0.)*.13; v=vec3((aS.z-.5)*.8,-.30+h2*.5,1.55); }
  float t=life*(.55+.5*h3); vec3 c=vec3(sin(t*9.+aS.x*40.),cos(t*8.+aS.z*40.),sin(t*7.+aS.y*40.))*.13*t; vec3 a=o+v*t+c-vec3(0.,.35*t*t,0.),b=a-v*.011; vec4 A=uCV*vec4(a,1.),B=uCV*vec4(b,1.); bool bad=A.w<.10||B.w<.10;
  vec2 sa=A.xy/A.w*res.xy*.5,sb=B.xy/B.w*res.xy*.5,dl=sb-sa; float l=length(dl); vec2 tn=l>.001?dl/l:vec2(1.,0.),n=vec2(-tn.y,tn.x); float r=max((.0014+.0034*pow(h3,3.))*res.y/A.w,.85); vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1)*2.-1.),s=mix(sa-tn*r,sb+tn*r,q.x)+n*q.y*r; vQ=vec2((q.x*(l+2.*r)-r)/r,q.y); float near=ss(.10,.34,A.w); vC=vec4(uLi*(1.3+.9*h2)*ss(0.,.08,life)*ss(1.,.7,life)*near*min(1.,3.*r/(l+2.*r)),l/r); gl_Position=bad?vec4(2.,2.,2.,1.):vec4(s/res.xy*2.,A.z/A.w,1.); }`,
F_HEAD + `in vec2 vQ; in vec4 vC; out vec4 o; void main(){ float x=vQ.x<0.?vQ.x:max(0.,vQ.x-vC.w); float r=length(vec2(x,vQ.y)),a=max(0.,1.-r*r); a*=sqrt(a); o=vec4(vC.rgb*a,a*sat(dot(vC.rgb,vec3(.6)))); }`];
SH.lay = [FULL.replace('DEPTH', '0.'), '#version 300 es\nprecision highp float; in vec2 vT; out vec4 o; uniform sampler2D uT; void main(){ o=texture(uT,vT); }'];
