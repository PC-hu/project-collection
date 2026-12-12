import {build} from 'esbuild';
import fs from 'node:fs';
import {zipSync} from 'three/addons/libs/fflate.module.js';

const out=await build({
  entryPoints:['src/main.js'],format:'iife',platform:'browser',minify:true,bundle:true,
  write:false,target:'es2020',legalComments:'inline'
});
const read=p=>fs.readFileSync(p,'utf8');
const files=['README.md','package.json','package-lock.json','build.mjs','serve.mjs','tests.mjs',
  ...fs.readdirSync('src').filter(f=>/\.(js|html|css|webp)$/.test(f)).map(f=>'src/'+f)];
const zip=Buffer.from(zipSync(Object.fromEntries(files.map(f=>[f,fs.readFileSync(f)]))));
const poster='data:image/webp;base64,'+fs.readFileSync('src/poster.webp').toString('base64');
const html=read('src/index.html')
  .replace('/*STYLES*/',()=>read('src/style.css'))
  .replace('/*POSTER*/',()=>poster)
  .replace('/*APP*/',()=>'/*'+read('node_modules/three/LICENSE')+'*/\n'+out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  .replace('/*ARCHIVE*/',()=>zip.toString('base64'));
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/index.html',html);
fs.writeFileSync('dist/chip-model.html',html);
fs.writeFileSync('dist/chip-source.zip',zip);
console.log('Built dist/index.html, offline copy and source archive.');
