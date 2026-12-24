import {mkdirSync,copyFileSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
for(const f of ['index.html','style.css','app.mjs','ledger.mjs'])copyFileSync(f,'dist/'+f);
