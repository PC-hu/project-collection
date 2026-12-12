import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const files=new Map([
  ['/',['index.html','text/html; charset=utf-8']],
  ['/index.html',['index.html','text/html; charset=utf-8']],
  ['/chip-model.html',['chip-model.html','text/html; charset=utf-8','attachment; filename="chip-model.html"']],
  ['/chip-source.zip',['chip-source.zip','application/zip','attachment; filename="chip-source.zip"']],
  ['/chip.png',['chip.png','image/png']]
]);
const port=Number(process.env.PORT)||3000;
createServer(async (req,res)=>{
  const spec=files.get(req.url.split('?')[0]);
  if(spec)try{
    const [file,type,att]=spec;
    const data=await readFile('dist/'+file);
    res.setHeader('Content-Type',type);
    res.setHeader('Cache-Control','no-store');
    if(att)res.setHeader('Content-Disposition',att);
    return res.end(data);
  }catch{}
  res.writeHead(404);res.end('Not found');
}).listen(port,'0.0.0.0',()=>console.log('Running on port '+port));
