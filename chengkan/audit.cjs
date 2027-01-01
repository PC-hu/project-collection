const fs=require('fs');
const mod=new WebAssembly.Module(fs.readFileSync('dist/town.wasm'));
console.log(WebAssembly.Module.imports(mod))
const {exports:r}=new WebAssembly.Instance(mod,{env:{sinf:Math.sin,cosf:Math.cos}});
console.time('mesh');console.log('overflow',r.init());console.timeEnd('mesh');
console.log('NF NV NG degenerateRejected proxies', [0,1,2,3,4].map(r.info));
for(let i=0;i<7;i++)console.log(i+' T / V',r.count(i,0),r.count(i,1));
module.exports=r;
