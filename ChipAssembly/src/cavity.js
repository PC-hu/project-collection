import * as T from 'three';
// Rasterise a relief map as the geometry is created. Mip levels encode the
// average height of the surrounding features for soft, scale-dependent occlusion.
const N=1024, mm=N/12.2;
const relief=new Uint8Array(N*N*4);
const map=new T.DataTexture(relief,N,N,T.RGBAFormat);
map.generateMipmaps=true;
map.minFilter=T.LinearMipMapLinearFilter;
map.magFilter=T.LinearFilter;
map.needsUpdate=true;
export const heights=map;
export function stamp(layer,x,y,z,w,d,angle,r=0){
  if(layer<0||y<-.003)return;
  const val=Math.min(255,Math.round((y+.008)*590));
  const dx=Math.abs(w*Math.cos(angle))+Math.abs(d*Math.sin(angle));
  const dz=Math.abs(w*Math.sin(angle))+Math.abs(d*Math.cos(angle));
  const left=Math.max(0,Math.round((x-dx*.5)*mm+N/2)),right=Math.min(N,Math.round((x+dx*.5)*mm+N/2));
  const near=Math.max(0,Math.round((z-dz*.5)*mm+N/2)),far=Math.min(N,Math.round((z+dz*.5)*mm+N/2));
  for(let row=near;row<far;row++){
    let a=4*(row*N+left)+layer;
    for(let col=left;col<right;col++,a+=4){
      if(r>0){
        const du=(col+.5-N/2)/mm-x,dv=(row+.5-N/2)/mm-z;
        if(du*du+dv*dv>r*r)continue;
      }
      if(relief[a]<val)relief[a]=val;
    }
  }
}
