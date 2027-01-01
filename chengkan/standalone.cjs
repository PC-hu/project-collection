const fs=require('node:fs');
let doc=fs.readFileSync('web-template.html','utf8');
doc=doc.replace('<link href="style.css" rel="stylesheet">',()=>'<style>'+fs.readFileSync('dist/style.css','utf8')+'</style>');
for(let name of ['engine','tour','ui']){
 doc=doc.replace('<script src="'+name+'.js"></script>',()=>'<script>\n'+fs.readFileSync('dist/'+name+'.js','utf8')+'\n</script>');
}
if(/<script src=|<link href=/.test(doc))throw Error('unresolved dependency');
fs.writeFileSync('dist/index.html',doc);
console.log('wrote dist/index.html',Buffer.byteLength(doc));
