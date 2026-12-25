import{mkdirSync,copyFileSync}from'node:fs';mkdirSync('dist',{recursive:true});for(const f of ['index.html','style.css','app.mjs','nav.mjs'])copyFileSync(f,'dist/'+f)
