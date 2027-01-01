// Single-threaded WebAssembly scanline renderer. One submitted triangle is
// one iteration of the face loop after frustum and LOD rejection. The shadow
// and mirrored camera are dispatched separately and cannot affect main.n.
constexpr int MAXPX=2260000,RPX=327680;
constexpr float spread=151.f, scaleS=SS/(2*spread),halfS=SS*.5f;
struct Sample{float depth;int id;};
struct Draw{int n,baolun,temple,batches,hits,visible,visibleBao;};
struct Camera{V p,forward,right,up;int w,h;float f,cx,cy;};
Sample buf[MAXPX],mirror[RPX];
u32 pixels[MAXPX],reflection[RPX];auto& sm=storage.depth;
u8 owners[MAXF];V projected[4550];
V sun,lr,lu;Draw mainDraw,reflectionDraw,shadowDraw;
constexpr float nearZ=.090f;
int w,h;float cx,cy,focus;
Sample* buffer;
constexpr int DECO=512*192;
u32 signs[DECO*7];
API int signData(){return (int)signs;}
API int image(){return (int)pixels;}
API int stats(){return (int)&mainDraw;}
API int extra(int k){return k==0?reflectionDraw.n:shadowDraw.n;}
inline bool onScreen(const Group &g,const Camera& cam){
 V p=(g.hi+g.lo)*.5f-cam.p,half=(g.hi-g.lo)*.5f;
 auto outside=[&](V n){return dot(n,p)+half.x*absf(n.x)+half.y*absf(n.y)+half.z*absf(n.z)<-.004f;};
 V u=cam.forward*(cam.cx/cam.f),v=cam.forward*(cam.cy/cam.f);
 return !outside(cam.forward)&&!outside(u-cam.right)&&!outside(u+cam.right)&&!outside(v+cam.up)&&!outside(v-cam.up);
}
template<bool shadow> inline void raster(V a,V b,V c,int id,Draw& d){
 if(a.y>b.y){V t=b;b=a;a=t;}
 if(b.y>c.y){V t=b;b=c;c=t;}
 if(a.y>b.y){V t=b;b=a;a=t;}
 if(c.y<=0||a.y>=h||c.y==a.y)return;
 int i0=mx(0,(int)__builtin_ceilf(a.y)),i1=mn(h,(int)__builtin_ceilf(c.y));
 if(i0>=i1)return;
 float xmax=mx(a.x,mx(b.x,c.x)),xmin=mn(a.x,mn(b.x,c.x));
 if(xmax<=0||xmin>=w||__builtin_ceilf(xmin)>=xmax)return;
 float ca=1.f/(c.y-a.y),sx=(c.x-a.x)*ca,sz=(c.z-a.z)*ca,offset=(b.x-a.x)-(b.y-a.y)*sx;
 if(absf(offset)<1.e-8f)return;
 float dz=((b.z-a.z)-(b.y-a.y)*sz)/offset;
 float topX=a.x+(i0-a.y)*sx,topZ=a.z+(i0-a.y)*sz;
 int middle=mx(i0,mn(i1,(int)__builtin_ceilf(b.y)));bool hit=false;
 for(int j=0;j<2;j++){
  V u=j?b:a,v=j?c:b;int begin=j?middle:i0,end=j?i1:middle;
  if(begin>=end)continue;
  float dx=(v.x-u.x)/(v.y-u.y),edge=u.x+(begin-u.y)*dx;
  for(int y=begin;y<end;y++,edge+=dx,topX+=sx,topZ+=sz){
   float lo=mn(edge,topX),hi=mx(edge,topX);
   int l=mx(0,(int)__builtin_ceilf(lo)),r=mn(w,(int)__builtin_ceilf(hi));
   if(l>=r)continue;
   float z=topZ+dz*(l-topX);int start=y*w+l,stop=y*w+r;
   if(shadow){for(int p=start;p<stop;p++,z+=dz)sm[p]=mx(sm[p],z);}
   else{
    for(int p=start;p<stop;p++,z+=dz)if(z>buffer[p].depth){buffer[p]={z,id};hit=true;}
   }
  }
 }
 if(hit)d.hits++;
}
inline V project(V a){
 float t=1.f/a.z;return {cx+a.x*t,cy+a.y*t,t};
}
void nearClip(V a,V b,V c,int id,Draw& d){
 V orig[]={a,b,c},out[5];int n=0;
 V u=orig[2];bool last=u.z>=nearZ;
 for(int j=0;j<3;j++){
  V v=orig[j];bool now=v.z>=nearZ;
  if(now!=last){V q=lerp(u,v,(nearZ-u.z)/(v.z-u.z));out[n++]=project(q);}
  if(now)out[n++]=project(v);
  u=v;last=now;
 }
 if(n>=3)raster<false>(out[0],out[1],out[2],id,d);
 if(n==4)raster<false>(out[0],out[2],out[3],id,d);
}
template<bool shadow>void draw(Camera cam,Draw &d,bool full){
 d={};
 w=cam.w;h=cam.h;cx=cam.cx;cy=cam.cy;focus=cam.f;
 if(!shadow)__builtin_memset(buffer,0,w*h*sizeof(Sample));
 for(int j=0;j<ng;j++){
  const Group&g=group[j];
  if(shadow){if(g.role>=5)continue;}
  else if(!onScreen(g,cam))continue;
  if(!full&&g.lod==1)continue;
  if(!shadow&&buffer==mirror&&(g.role==5||g.hi.y<wy))continue;
  if(!shadow&&!full&&g.role!=6&&g.role!=5){
   V v=(g.hi+g.lo)*.5f-cam.p;
   if(dot(v,v)>sq(62.f+1.04f*absf(cam.p.y))+.45f*dot(g.hi-g.lo,g.hi-g.lo))continue;
  }
  d.batches++;d.n+=g.nf;if(g.role==1)d.baolun+=g.nf;if(g.role<=2)d.temple+=g.nf;
  V*src=points+g.v;
  bool clipped=false;
  if(shadow){
   for(int v=0;v<g.nv;v++){
    V p=src[v];projected[v]={halfS+scaleS*dot(lr,p),halfS+scaleS*dot(lu,p),256+dot(sun,p)};
   }
  }else{
   for(int v=0;v<g.nv;v++){
    V p=src[v]-cam.p;
    V r{dot(p,cam.right)*focus,-dot(p,cam.up)*focus,dot(p,cam.forward)};
    if(r.z<nearZ){clipped=true;projected[v]={r.x,r.y,-1};}
    else projected[v]=project(r);
   }
  }
  for(int i=g.f;i<g.f+g.nf;i++){
   const Face &f=face[i];
   V a=projected[f.a],b=projected[f.b],c=projected[f.c];
   if(!shadow&&clipped&&(a.z<0||b.z<0||c.z<0)){
    if(a.z<0&&b.z<0&&c.z<0)continue;
    auto raw=[&](int k){V p=src[k]-cam.p;return V{dot(p,cam.right)*focus,-dot(p,cam.up)*focus,dot(p,cam.forward)};};
    nearClip(raw(f.a),raw(f.b),raw(f.c),i,d);
   }else raster<shadow>(a,b,c,i,d);
  }
 }
}
API void cast(){
 sun=norm({.72f,.925f,-.816f});
 lr=norm(cross(sun,Y));lu=cross(lr,sun);
 __builtin_memset(sm,0,sizeof(sm));draw<true>({{},sun,lr,lu,SS,SS,0,0,0},shadowDraw,true);
}
inline float check(float z,float a){return sat((z+.073f-a)*19+.52f);}
inline float sunVisibility(V p,float ndl){
 float x=halfS+scaleS*dot(lr,p),y=halfS+scaleS*dot(lu,p);
 if(x<1||x>SS-2||y<1||y>SS-2)return 1;
 int i=(int)x,j=(int)y,k=i+j*SS;float u=x-i,v=y-j,z=256+dot(sun,p)+.083f*(1-ndl);
 return mix(mix(check(z,sm[k]),check(z,sm[k+1]),u),mix(check(z,sm[k+SS]),check(z,sm[k+SS+1]),u),v);
}

inline V color(u32 c){return {float((c>>16)&255),float((c>>8)&255),float(c&255)};}
inline u32 rgba(V c){return byte(c.x)|(byte(c.y)<<8)|(byte(c.z)<<16)|0xff000000;}
inline V fromRGBA(u32 c){return {float(c&255),float((c>>8)&255),float((c>>16)&255)};}
inline V sky(V ray){
 float p=1.f/root(dot(ray,ray)),u=mx(ray.y*p,.001f),t=smooth(.01f,.83f,u);
 float g=mx(dot(ray,sun)*p,0.f);g*=g;g*=g;
 V col=lerp({245,229,197},{84,151,195},root(t));
 float a=ray.x*p/(u+.128f),b=ray.z*p/(u+.128f);
 float cloud=fractal(a*1.32f+139,b*3.21f+2);
 col=lerp(col,{255,248,232},smooth(.42f,.72f,cloud)*.77f);
 return col+V{36,22,9}*g+V{127,118,92}*(g*g*g*g*g);
}
inline V mark(V p,int i){
 constexpr float dims[3][4]={{11.45f,4.46f,1.63f,0},{7.22f,5.04f,1.465f,0},{4.39f,6.47f,1.057f,0}};
 float x,y;
 if(i<3){x=.5f+(p.x-TX)/dims[i][1];y=.5f-(p.y-dims[i][0])/dims[i][2];}
 else {x=.5f+(absf(p.x-TX)-(i<5?1.246f:3.75f))/(i<5?2.368f:2.146f);y=(4.76f-p.y)/(i<5?4.43f:2.55f);}
 int ix=(int)(sat(x)*511),iy=(int)(sat(y)*191);
 u32 c=signs[i*DECO+iy*512+ix];
 return c?fromRGBA(c):V{226,183,119};
}
inline float mortar(float a,float b,float r,float edge){
 float u=frc(a+(int(flr(b))&1)*.5f),v=frc(b);
 float d=mn(mn(u,1-u)*r,mn(v,1-v));
 return sat((edge-d)*50);
}
inline V surface(int material,u32 base,V p,V normal,float z){
 float ax=absf(normal.x),ay=absf(normal.y),az=absf(normal.z);
 float a=ax>az?p.z:p.x,b=ay>.70f?(ax>az?p.x:p.z):p.y;
 V c=color(base);
 if(material==SIGN)return mark(p,base&255);
 if(material==LEAF){
  float u=p.x+p.z*.52f,a=noise(u*8+p.y*4,p.z*4-p.y*7),b=noise(u*29-p.y*9,p.z*12+p.y*25);
  float light=smooth(.22f,.76f,.6f*a+.4f*b);
  return c*(.653f+.674f*light)+V{19,13,7}*(light*light);
 }
 if(material==MOUNT){
  float l=fractal(p.x*.098f,p.z*.125f)+.37f*noise(p.y*2+a*1.38f,p.z*2.37f);
  return c*(.65f+.62f*l)+V{17,14,0}*l;
 }
 if(material==FIELD){
  float t=noise(p.x*.22f,p.z*.34f)*.5f+noise(p.x*3.47f,p.z*4.12f)*.5f;
  return c*(.81f+.39f*t);
 }
 if(material==GLASS||material==GILT||material==RED)return c;
 float grain=hash2((int)(a*123.5f),(int)(b*123.5f))-.5f;
 if(material==PLASTER){
  float a1=noise(a*.7f,b*.69f),s=noise(a*5.8f,p.y*.92f),o=noise(a*16.1f,b*16.1f);
  float patina=sat(.97f-p.y*.458f+.72f*(a1-.5f));
  float streak=sat((s*.297f+a1*.625f+o*.233f+grain*.11f-.72f)*2.96f+patina*.6f);
  c=c*(.88f+.115f*a1+.078f*o+.082f*grain-.49f*streak-.19f*patina);
  return c+V{5,1,-7}*s;
 }
 if(material==WOOD){
  if(ay<.2f&&az>.5f&&p.y<5.3f&&p.z<18){float t=a;a=b;b=t;}
  float g=noise(a*2.2f,b*7.7f),f=noise(a*1.14f,b*43.0f+g*1.54f);
  return c*(.71f+.263f*g+.328f*f+.203f*grain)+V{7,5,4}*g;
 }
 if(material==LTILE&&normal.y<-.2f)return V{79,49,34}*(.718f+.48f*noise(a*.9f,b*25.8f));
 if(material==LTILE){
  float u=(ax>az?p.z:p.x)*4.96f,v=(ax>az?p.x:p.z)*5.21f;
  float t=absf(frc(u)-.5f),highlight=smooth(.22f,.426f,t)-.97f*smooth(.426f,.5f,t);
  float seam=sat(1-22*frc(v));
  return c*(.806f+.46f*highlight+.19f*hash2((int)flr(u),(int)flr(v))-.28f*seam+.143f*grain);
 }
 if(material==ROOF)return c*(.95f+.12f*grain+.10f*noise(a*5,b*6));
 float blocka=material==BRICK?1.07f:1.24f,blockb=material==BRICK?2.61f:2.38f;
 float u=a*blocka,v=b*blockb;
 float f=noise(a*3.1f,b*3.35f),s=noise(a*20,b*20);
 float edge=0,patch=.5f;
 if(material!=ROCK){
  edge=mortar(u,v,blockb/blocka,.025f+.023f*f);
  patch=hash2((int)flr(u+.5f*(int(flr(v))&1)),(int)flr(v));
 }
 float moss=sat((s*.31f+f*.29f+.49f*noise(a*.74f,b*.88f)-.735f)*4+sat(-p.y)*1.5f);
 c=c*(.70f+.195f*patch+.233f*f+.175f*s+.119f*grain-.259f*edge-.167f*moss);
 return lerp(c,V{69,78,37},moss*.386f);
}
inline float contact(int i,float z,int l){
 float a=buffer[i-l].depth*z-1,b=buffer[i+l].depth*z-1;
 float s=sat(a*76.f)*sat(1.24f-a*3.6f),t=sat(b*76.f)*sat(1.24f-b*3.6f);
 return (s+t)*sat(1.f+mn(mn(a,b),0.f)*19);
}
inline V haze(V c,float z,int material){
 float k=material==MOUNT?.00496f:.00274f;
 float v=mx(z-9,0.f)*k;
 float t=1-1.f/(1+v+.283f*v*v);
 return lerp(c,{197,209,202},t);
}
int rw,rh;float clockSec;bool fast;
inline V water(V p,int u,int v,V ray,float z){
 float t=clockSec*.23f;
 float f=noise(p.x*1.71f+t,p.z*5.77f+.15f*t)-.5f;
 float g=noise(p.x*6.44f-t,p.z*15.6f)+noise(p.z*2.f+t,p.x*7.87f)-1.f;
 float hz=mn(1.f,23.f/z),speed=hz*rw*.009f;
 int a=mx(0,mn(rw-1,(int)(u*(float)rw/w+f*speed)));
 int b=mx(0,mn(rh-1,(int)(v*(float)rh/h+(f*1.57f+g*.666f)*speed)));
 V r=fromRGBA(reflection[b*rw+a]);
 float angle=sat(-ray.y/root(dot(ray,ray)));
 float fresnel=.73f-.51f*root(angle)+.16f*f;
 V c=lerp({31,80,69},r,fresnel);
 float l=sunVisibility(p,.7f);
 return c*(.784f+.241f*l)+V{185,191,173}*(sat((f*.56f+g*.57f-.524f)*7.f)*sat(1-z*.018f)*.51f*l)+V{18,29,25}*f;
}
template<bool isMirror>void shade(Camera cam,u32*out){
 int last=0,baoEnd=0;
 if(!isMirror){
  __builtin_memset(owners,0,nf);
  while(last<ng&&group[last].role==1)baoEnd=group[last].f+group[last].nf,last++;
 }
 for(int j=0;j<h;j++){
  V r=cam.forward+cam.up*((cy-j)/focus);
  for(int i=0;i<w;i++){
   int k=i+j*w;V ray=r+cam.right*((i-cx)/focus);
   Sample q=buffer[k];
   if(q.depth<=0){
    out[k]=fast?rgba(lerp({238,229,206},{85,153,195},sat(ray.y*1.29f))):rgba(sky(ray));continue;
   }
   float z=1.f/q.depth;V p=cam.p+ray*z;
   if(isMirror&&p.y<wy){out[k]=rgba(sky(ray));continue;}const Face &f=face[q.id];int mat=f.col>>24;
   if(!isMirror&&!owners[q.id]){
    owners[q.id]=1;mainDraw.visible++;if(q.id<baoEnd)mainDraw.visibleBao++;
   }
   if(mat==WATER){
    if(isMirror)out[k]=rgba({110,148,149});else out[k]=rgba(haze(water(p,i,j,ray,z),z,mat));
    continue;
   }
   V n=(color(f.normal)-V{127,127,127})*(1.f/127.f);
   n={n.z,n.y,n.x};if(dot(n,ray)>0)n=n*(-1);
   float ndl=mx(0.f,dot(n,sun));
   float light=(mat==MOUNT||mat==LEAF||fast&&z>26.f)?ndl:(ndl>.002f?ndl*sunVisibility(p,n.y>.86f?.94f:ndl):0.f);
   V c;
   if(fast&&mat!=SIGN){
    c=color(f.col);
    if(mat==STONE||mat==BRICK)c=c*(1-.25f*mortar((p.x+p.y)*1.22f,(p.z+p.y)*2.39f,2,.042f));
    if(mat==PLASTER)c=c*(.77f+.237f*noise((p.x+p.z)*.806f,p.y*.552f));
    if(mat==LTILE)c=c*(.863f+.236f*frc((absf(n.x)>absf(n.z)?p.z:p.x)*4.961f));
   }else c=surface(mat,f.col,p,n,z);
   float ambient=.591f+.161f*n.y;
   if(mat==LEAF)ambient=.827f+.09f*n.y,light*=.585f;
   if(mat==GILT||mat==RED||mat==SIGN)ambient+=.209f;
   if(mat==WOOD)ambient+=.082f;
   if(mat==MOUNT)ambient=.63f+.12f*n.y,light*=.636f;
   float occ=1;
   if(!fast&&!isMirror&&i>10&&i<w-11&&j>10&&j<h-11&&mat!=MOUNT){
    occ-=.022f*(contact(k,z,3)+contact(k,z,w*3)+contact(k,z,7*w+6)+contact(k,z,9*w-6));
   }
   V lit{c.x*(.971f*ambient+.624f*light),c.y*(ambient+.537f*light),c.z*(1.052f*ambient+.413f*light)};
   lit=lit*occ;
   if(mat==WOOD)lit=lit+V{6,3,1};
   if(mat==RED)lit=lit+V{41,9,1};
   V col=haze(lit,z,mat);
   if(!isMirror){
    float x=(i-cx)/w,y=(j-cy)/h;col=col*(1.019f-.207f*(x*x+y*y));
   }
   out[k]=rgba(col);
  }
 }
}
API int render(int width,int height,float x,float y,float z,float yaw,float pitch,float fov,float time,int full,float jitterX,float jitterY){
 if(width<64||height<64||width*height>MAXPX)return -1;
 clockSec=time;fast=!full;
 V p{x,y,z},a{sinf(yaw)*cosf(pitch),sinf(pitch),cosf(yaw)*cosf(pitch)},r{cosf(yaw),0,-sinf(yaw)},u=cross(a,r);
 float f=height*.5f*cosf(fov/2)/sinf(fov/2);
 Camera main{p,a,r,u,width,height,f,(width-1)*.5f+jitterX,(height-1)*.5f+jitterY};
 int factor=full?3:4;rw=width/factor;rh=height/factor;
 V m=p;m.y=2*wy-p.y;a.y=-a.y;u.y=-u.y;
 Camera ref{m,a,r,u,rw,rh,f/factor,(rw-1)*.5f,(rh-1)*.5f};
 buffer=buf;draw<false>(main,mainDraw,full);
 bool needReflection=false;
 for(int k=0;k<width*height;k+=23)if(buf[k].depth>0&&(face[buf[k].id].col>>24)==WATER){needReflection=true;break;}
 if(needReflection){
  buffer=mirror;draw<false>(ref,reflectionDraw,false);shade<true>(ref,reflection);
 }else reflectionDraw={};
 buffer=buf;w=width;h=height;cx=main.cx;cy=main.cy;focus=main.f;
 shade<false>(main,pixels);
 return mainDraw.n;
}
