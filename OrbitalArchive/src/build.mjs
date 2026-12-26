import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { generateModel } from './model.mjs'

const root=new URL('../',import.meta.url), dist=new URL('dist/',root), assets=new URL('assets/',dist)
await mkdir(assets,{recursive:true})
await generateModel(assets)
for(const name of ['orbit','poster','mini-exterior','mini-ring','mini-bridge']){
  await copyFile(new URL('art/'+name+'.webp',root),new URL(name+'.webp',assets))
}
for(const name of ['mark.svg','style.css']) await copyFile(new URL(name,import.meta.url),new URL(name,dist))
const base=process.env.APP_BASE_PATH || './'
const html=await readFile(new URL('index.html',import.meta.url),'utf8')
await writeFile(new URL('index.html',dist),html.replace('__BASE__',base))
await build({entryPoints:[fileURLToPath(new URL('app.mjs',import.meta.url))],bundle:true,minify:true,format:'esm',target:'es2020',outfile:fileURLToPath(new URL('app.js',dist)),legalComments:'eof'})
