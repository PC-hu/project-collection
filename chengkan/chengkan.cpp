#include "geom.h"
#include "temple.h"
#include "village.h"
#include "mesh-clean.h"

API int init(){
 for(float &x:lattice)x=rn();
 temple();village();flush();cleanFaces();
 return overflow;
}
API int count(int r,int mode){
 int tot=0;
 for(int i=0;i<ng;i++){auto&t=group[i];if((r==0||r==t.role)&&t.lod!=2)tot+=mode?t.nv:t.nf;}
 return tot;
}
API int info(int which){return which==0?nf:which==1?nv:which==2?ng:which==3?rejected:no;}
#include "raster.h"

// Public read-only geometry offsets for the included offline PLY exporter.
API int verticesPtr(){return (int)points;}
API int groupsPtr(){return (int)group;}
API int facesPtr(){return (int)face;}
static_assert(sizeof(Face)==16&&sizeof(V)==12&&sizeof(Group)==48,"Unexpected mesh packing");
