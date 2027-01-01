// Reconstruct the pavilion mesh directly from the runtime index buffers.
// Example: node export.cjs Baolun.ply
const r=require('./audit.cjs'),fs=require('node:fs');
const v=r.count(1,1),f=r.count(1,0), mem=r.memory.buffer;
const g=new Int32Array(mem,r.groupsPtr(),r.info(2)*12),tri=new DataView(mem,r.facesPtr(),r.info(0)*16);
const header=Buffer.from(['ply','format binary_little_endian 1.0','comment Chengkan - Baolun geometric mesh only','element vertex '+v,'property float x','property float y','property float z','element face '+f,'property list uchar uint vertex_indices','property uchar red','property uchar green','property uchar blue','end_header',''].join('\n'));
const result=Buffer.alloc(v*12+f*16);let vi=0,fi=0;
for(let j=0;j<g.length;j+=12){
 const [v0,f0,nv,nf,role]=g.subarray(j,j+5);if(role!==1)continue;
 Buffer.from(mem,r.verticesPtr()+12*v0,12*nv).copy(result,vi*12);
 for(let i=0;i<nf;i++){
  const a=16*(i+f0),b=12*v+fi*16;
  result[b]=3;
  for(let k=0;k<3;k++){
   const index=tri.getUint16(a+k*2,true);
   if(index>=nv)throw Error('index out of range');
   result.writeUInt32LE(index+vi,b+1+4*k);
  }
  const col=tri.getUint32(a+8,true);
  result[b+13]=(col>>24)===12?186:(col>>16)&255;
  result[b+14]=(col>>24)===12?140:(col>>8)&255;
  result[b+15]=(col>>24)===12?94:col&255;
  fi++;
 }
 vi+=nv;
}
if(fi!==f||vi!==v)throw Error('Pavilion inventory mismatch');
fs.writeFileSync(process.argv[2]||'Baolun.ply',Buffer.concat([header,result]));
console.log('Exported',vi,'vertices /',fi,'triangles');
