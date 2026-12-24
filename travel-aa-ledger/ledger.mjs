export function cents(amount, rate=1){
  const n=Number(amount), r=Number(rate);
  if(!Number.isFinite(n)||n<=0||!Number.isFinite(r)||r<=0)throw new Error('金额与汇率必须大于零');
  const c=Math.round(n/r*100+1e-8);
  if(!Number.isSafeInteger(c)||c<=0||c>1e12)throw new Error('折算金额需在 0.01～100 亿元之间');
  return c;
}
export function shares(total, ids, offset=0){
  if(!Number.isSafeInteger(total)||total<=0||!ids.length||new Set(ids).size!==ids.length)throw new Error('分摊数据无效');
  const base=Math.floor(total/ids.length), rem=total%ids.length;
  const start=((offset%ids.length)+ids.length)%ids.length;
  return Object.fromEntries(ids.map((id,i)=>[id,base+(((i-start+ids.length)%ids.length)<rem?1:0)]));
}
export function expenseCents(e){return cents(e.amount,e.currency==='CNY'?1:e.rate)}
export function summarize(book){
  const rows=book.members.map(m=>({...m,paid:0,owed:0,items:[]}));
  const byId=new Map(rows.map(r=>[r.id,r]));
  const categories=Object.create(null); let total=0;
  for(const e of book.expenses){
    const c=expenseCents(e); total+=c;
    const p=byId.get(e.payer); if(!p)throw new Error('付款人不存在');
    p.paid+=c; categories[e.category]=(categories[e.category]||0)+c;
    const split=shares(c,e.participants,e.offset||0);
    for(const [id,s] of Object.entries(split)){const r=byId.get(id); if(!r)throw new Error('分摊成员不存在');r.owed+=s;r.items.push({id:e.id,title:e.title,cents:s});}
  }
  for(const r of rows)r.net=r.paid-r.owed;
  const debt=rows.filter(r=>r.net<0).map(r=>({id:r.id,name:r.name,left:-r.net})).sort((a,b)=>b.left-a.left);
  const credit=rows.filter(r=>r.net>0).map(r=>({id:r.id,name:r.name,left:r.net})).sort((a,b)=>b.left-a.left);
  const transfers=[];let i=0,j=0;
  while(i<debt.length&&j<credit.length){const a=debt[i],b=credit[j],c=Math.min(a.left,b.left);transfers.push({from:a.name,to:b.name,cents:c});a.left-=c;b.left-=c;if(!a.left)i++;if(!b.left)j++;}
  return {rows,total,categories,transfers};
}
export function validateBook(book){
  if(!book||book.version!==1||typeof book.title!=='string'||!Array.isArray(book.members)||!Array.isArray(book.expenses))throw new Error('无法识别账本');
  const ids=new Set();
  for(const m of book.members){if(!m||typeof m.id!=='string'||!m.id||ids.has(m.id)||typeof m.name!=='string'||!m.name.trim())throw new Error('成员数据无效');ids.add(m.id);}
  const records=new Set();
  for(const e of book.expenses){if(!e||typeof e.id!=='string'||records.has(e.id)||typeof e.title!=='string'||!e.title.trim()||!ids.has(e.payer)||!Array.isArray(e.participants)||!e.participants.length||new Set(e.participants).size!==e.participants.length||e.participants.some(id=>!ids.has(id))||typeof e.currency!=='string'||!e.currency||typeof e.category!=='string'||typeof e.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(e.date)||!Number.isInteger(e.offset||0))throw new Error('消费记录无效');expenseCents(e);records.add(e.id);}
  return book;
}
