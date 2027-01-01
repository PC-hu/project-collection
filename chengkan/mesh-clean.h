// Weld exact coincident triangle records across independent components.
// This removes e.g. two caps where two rectangular beams meet.
// The table is scratch storage, recycled by the static light map.
constexpr int SS=3584;
struct Slot{int facePlusOne,offset;};
union SharedStorage{float depth[SS*SS];Slot table[4194304];};
SharedStorage storage;
int removed=0;
inline u32 coord(float v){return v==0?0:__builtin_bit_cast(u32,v);}
inline u32 code(V p){
 u32 key=coord(p.x)*73856093u+coord(p.y)*19349663u+coord(p.z)*83492791u;
 key^=key>>12;key*=2246822519u;return key^(key>>15);
}
inline bool same(V a,V b){return a.x==b.x&&a.y==b.y&&a.z==b.z;}
void cleanFaces(){
 int dst=0;
 for(int j=0;j<ng;j++){
  Group&t=group[j];int old=t.f,stop=old+t.nf;t.f=dst;
  const V*v=points+t.v;
  for(int i=old;i<stop;i++){
   Face f=face[i];
   if(t.role<=3){
    V a=v[f.a],b=v[f.b],c=v[f.c];
    u32 k=code(a)+code(b)+code(c);bool duplicate=false;
    for(;;k++){
     Slot& slot=storage.table[k&4194303];
     if(!slot.facePlusOne){slot={dst+1,t.v};break;}
     Face r=face[slot.facePlusOne-1];const V*u=points+slot.offset;
     auto has=[&](V x){return same(x,u[r.a])||same(x,u[r.b])||same(x,u[r.c]);};
     if(has(a)&&has(b)&&has(c)){duplicate=true;break;}
    }
    if(duplicate){removed++;continue;}
   }
   face[dst++]=f;
  }
  t.nf=dst-t.f;
 }
 nf=dst;
}
API int welded(){return removed;}
