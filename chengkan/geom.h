// Metric coordinates: X south, Z east, Y up. All solids are generated in place.
// Indices are local to one bounded group. Each surface has one index triplet.
using u32=unsigned int; using u16=unsigned short; using u8=unsigned char;
#define API extern "C" __attribute__((visibility("default")))
extern "C" float sinf(float),cosf(float);
extern "C" void* memset(void*p,int ch,unsigned long n){u8*b=(u8*)p; for(unsigned i=0;i<n;i++)b[i]=ch;return p;}
extern "C" void* memcpy(void*p,const void*q,unsigned long n){u8*b=(u8*)p;const u8*a=(const u8*)q;for(unsigned i=0;i<n;i++)b[i]=a[i];return p;}
constexpr float PI=3.14159265f,TAU=PI*2;
inline float absf(float x){return __builtin_fabsf(x);}
inline float sq(float a){return a*a;}
inline float root(float a){return __builtin_sqrtf(a);}
inline float flr(float a){return __builtin_floorf(a);}
inline float frc(float a){return a-flr(a);}
template<class T> inline T mn(T a,T b){return a<b?a:b;}
template<class T> inline T mx(T a,T b){return a>b?a:b;}
inline float sat(float a){return mn(1.f,mx(0.f,a));}
inline float mix(float a,float b,float t){return a+t*(b-a);}
inline float smooth(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3-2*t);}
u32 seed=68331;
float rn(){seed=seed*1664525+1013904223;return (seed>>8)*(1.f/16777216.f);}
float rnd(float l,float h){return mix(l,h,rn());}
struct V{
 float x,y,z;
 V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};}
 V operator*(float b)const{return{x*b,y*b,z*b};}
};
constexpr V X{1,0,0},Y{0,1,0},Z{0,0,1};
inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline V norm(V a){return a*(1.f/root(dot(a,a)+1.e-18f));}
inline V lerp(V a,V b,float t){return a+(b-a)*t;}
inline int byte(float v){return (int)mn(255.f,mx(v,0.f));}
inline u32 rgb(float r,float g,float b){return byte(r)*65536+byte(g)*256+byte(b);}
inline u32 tint(u32 c,float l){return (c&0xff000000)|rgb(((c>>16)&255)*l,((c>>8)&255)*l,(c&255)*l);}
inline u32 vary(u32 c,float strength=.12f){return tint(c,rnd(1-strength,1+strength));}
enum{PLAIN,PLASTER,WOOD,ROCK,ROOF,STONE,LEAF,MOUNT,WATER,BRICK,FIELD,GILT,SIGN,GLASS,LTILE,RED};
constexpr u32 wood=0x02583628,lightwood=0x02946946,dark=0x02382119,
 slate=0x04394347,cap=0x04565b58,wall=0x01f0ead9,stone=0x03908978,
 grey=0x03686560,granite=0x03b7ac99,pave=0x05807d74,red=0x0fc42e18,gold=0x0bdfae5c,
 green=0x0b497469,blue=0x0b344750,black=0x0d231d1c,grass=0x06748038;
struct Face{u16 a,b,c,pad;u32 col,normal;};
struct Group{int v,f,nv,nf,role,lod;V lo,hi;};
constexpr int MAXF=4700000,MAXV=4300000,MAXG=24000;
Face face[MAXF]; V points[MAXV];Group group[MAXG];
int nf=0,nv=0,ng=0,role=0,lod=0,overflow=0,rejected=0;
Group g={0,0,0,0,0,0,{1e6,1e6,1e6},{-1e6,-1e6,-1e6}};
void flush(){
 if(!g.nf)return;
 if(ng>=MAXG){overflow=3;return;}
 g.role=role;g.lod=lod;group[ng++]=g;
 g={nv,nf,0,0,0,0,{1e6,1e6,1e6},{-1e6,-1e6,-1e6}};
}
void section(int r,int l=0){flush();role=r;lod=l;}
struct Basis{V o,x,z;V operator()(V p)const{return o+x*p.x+Y*p.y+z*p.z;}};
Basis frame={{},X,Z};
Basis local(float x,float y,float z,float a=0){
 Basis save=frame;V u=save.x*cosf(a)+save.z*sinf(a),v=save.z*cosf(a)-save.x*sinf(a);
 frame={save({x,y,z}),u,v};return save;
}
void reserve(){if(g.nv>=4096)flush();}
int vertex(V p){
 if(nv>=MAXV){overflow=1;return 0;}
 p=frame(p);points[nv++]=p;g.lo={mn(g.lo.x,p.x),mn(g.lo.y,p.y),mn(g.lo.z,p.z)};
 g.hi={mx(g.hi.x,p.x),mx(g.hi.y,p.y),mx(g.hi.z,p.z)};return g.nv++;
}
void tri(int a,int b,int c,u32 col){
 if(nf>=MAXF){overflow=2;return;}
 V *v=points+g.v;V n=cross(v[b]-v[a],v[c]-v[a]);float mag=dot(n,n);
 if(mag<1.e-16f){rejected++;return;}
 n=n*(127.f/root(mag));u32 normal=(int)(n.x+127.5f)|((int)(n.y+127.5f)<<8)|((int)(n.z+127.5f)<<16);
 face[nf++]={(u16)a,(u16)b,(u16)c,0,col,normal};g.nf++;
}
inline void q(int a,int b,int c,int d,u32 col){tri(a,b,c,col);tri(a,c,d,col);}
void panel(V a,V b,V c,V d,u32 col){reserve();int i=vertex(a);vertex(b);vertex(c);vertex(d);q(i,i+1,i+2,i+3,col);}
void leafTri(V a,V b,V c,u32 col){reserve();int i=vertex(a);vertex(b);vertex(c);tri(i,i+1,i+2,col);}
void solid(V a,V b,V c,V d,V off,u32 col){
 reserve();int i=vertex(a);vertex(b);vertex(c);vertex(d);vertex(a+off);vertex(b+off);vertex(c+off);vertex(d+off);
 q(i,i+1,i+2,i+3,col);q(i+4,i+5,i+6,i+7,col);
 for(int j=0;j<4;j++){int k=i+j,t=i+((j+1)&3);q(k,t,t+4,k+4,col);}
}
void box(float x,float y,float z,float w,float h,float d,u32 col){
 V a{x-.5f*w,y-.5f*h,z-.5f*d},u=X*w,v=Z*d;solid(a,a+u,a+u+v,a+v,Y*h,col);
}
void beam(V a,V b,float w,float h,u32 col){
 V dir=norm(b-a),u=norm(cross(dir,absf(dir.y)>.999f?Z:Y))*(w*.5f),v=norm(cross(u,dir))*(h*.5f);
 solid(a-u-v,a+u-v,a+u+v,a-u+v,b-a,col);
}
void pole(V a,V b,float ra,float rb,u32 col,int n=9,bool ends=true){
 reserve();V dir=norm(b-a),u=norm(cross(dir,absf(dir.y)>.99f?Z:Y)),v=cross(dir,u);
 int start=g.nv;
 float cs=cosf(TAU/n),sn=sinf(TAU/n),c=1,s=0;
 for(int j=0;j<n;j++){
  V r=u*c+v*s;vertex(a+r*ra);vertex(b+r*rb);
  float t=c*cs-s*sn;s=s*cs+c*sn;c=t;
 }
 for(int j=0;j<n;j++){int k=start+j*2,l=start+((j+1)%n)*2;
  q(k,k+1,l+1,l,col);if(ends&&j>0&&j<n-1){tri(start,k,l,col);tri(start+1,k+1,l+1,col);}
 }
}
void cyl(float x,float y,float z,float r,float h,u32 col,int n=12){pole({x,y,z},{x,y+h,z},r,r,col,n);}
void bulb(V a,float w,float h,float d,u32 col,int n=10,int m=5,float jitter=0){
 reserve();int start=vertex(a-Y*h);
 for(int j=1;j<m;j++){
  float f=PI*j/m,t=sinf(f);
  for(int i=0;i<n;i++){
   float u=(i+.43f*j)*TAU/n;
   vertex(a+V{cosf(u)*w*t,-cosf(f)*h,sinf(u)*d*t}*(1+rnd(-jitter,jitter)));
  }
 }
 int end=vertex(a+Y*h);
 for(int j=1;j<m;j++)for(int i=0;i<n;i++){
  int k=start+1+(j-1)*n+i,l=start+1+(j-1)*n+(i+1)%n;
  if(j==1)tri(start,k,l,col);else q(k,l,l-n,k-n,col);
  if(j==m-1)tri(end,k,l,col);
 }
}
// Collision proxies in the same coordinate system as the meshes.
struct Obstacle{float x,z,w,d,c,s;};
Obstacle obstacles[10000];int no=0;
void block(float x,float z,float w,float d){
 V p=frame({x,0,z});if(no<10000)obstacles[no++]={p.x,p.z,w*.5f,d*.5f,frame.x.x,frame.x.z};
}
bool blocked(float x,float z){
 for(int i=0;i<no;i++){auto b=obstacles[i];float a=x-b.x,v=z-b.z;
  if(absf(a*b.c+v*b.s)<b.w+.24f&&absf(v*b.c-a*b.s)<b.d+.24f)return true;
 }return false;
}
API int boxes(){return (int)obstacles;}
API int totalBoxes(){return no;}
// Periodic value-noise field for plaster, grain, granite, patina, vegetation and sky.
float lattice[65536];
inline float hash2(int a,int b){return lattice[(a&255)+((b&255)<<8)];}
inline float noise(float u,float v){
 int a=(int)flr(u),b=(int)flr(v);float x=u-a,y=v-b;x=x*x*(3-2*x);y=y*y*(3-2*y);
 return mix(mix(hash2(a,b),hash2(a+1,b),x),mix(hash2(a,b+1),hash2(a+1,b+1),x),y);
}
float fractal(float x,float y){return .50f*noise(x,y)+.26f*noise(x*2.17f+39,y*2.17f)+.15f*noise(x*5.1f,y*5.1f)+.09f*noise(x*11,y*11);}
