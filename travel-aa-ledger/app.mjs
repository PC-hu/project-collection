import {cents, shares, expenseCents, summarize, validateBook} from './ledger.mjs';
const $=s=>document.querySelector(s), K='travel-aa-ledger:v1', uid=()=>crypto.randomUUID(), today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const fmt=n=>new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
const money=n=>'¥'+fmt(n);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CNY='CNY', labels={CNY:'人民币',RUB:'俄罗斯卢布',PHP:'菲律宾披索',USD:'美元',EUR:'欧元',HKD:'港币',JPY:'日元',THB:'泰铢'};
let book={version:1,title:'我的旅行',members:['成员 A','成员 B','成员 C'].map(name=>({id:uid(),name,settled:false})),expenses:[]};
let badStored=false;
try{const raw=localStorage.getItem(K);if(raw)book=validateBook(JSON.parse(raw));}catch(e){badStored=true;}
let view='overview',group='all',query='',editing=null,toastTimer;
const sectionNames={overview:['旅行 AA 记账总览','一眼了解消费、垫付和最终差额。'],expenses:['消费明细','每笔费用按参与成员分摊，原币和人民币同时保留。'],settle:['个人结算总览','净额为正表示应收，为负表示应付。'],members:['成员与账本','管理旅行成员、账本名称及本地备份。']};
const contents=$('#content'), dialog=$('#editor'), form=$('#expense-form'), F=form.elements;
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2500)}
function save(next,reset=false){if(reset)next={...next,members:next.members.map(m=>({...m,settled:false}))};validateBook(next);localStorage.setItem(K,JSON.stringify(next));book=next;badStored=false;render()}
function name(id){return book.members.find(m=>m.id===id)?.name??'未知成员'}
function render(){
 $('#book-title').textContent=book.title;$('#heading').textContent=sectionNames[view][0];$('#section-label').textContent=sectionNames[view][0];$('#subheading').textContent=sectionNames[view][1];document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
 const s=summarize(book);
 if(view==='overview')overview(s);
 if(view==='expenses')expenses(s);
 if(view==='settle')settle(s);
 if(view==='members')members();
 if(badStored)contents.insertAdjacentHTML('afterbegin','<p class="notice">原本的本地数据无法读取。请先确认或恢复备份，再新增记录。</p>')
}
const empty='<div class="empty">暂无消费记录，点击「记一笔」开始。</div>';
function bars(rows,key){const max=Math.max(1,...rows.map(r=>Math.abs(r[key])));return rows.map(r=>'<div class="bar-row"><span title="'+E(r.name)+'">'+E(r.name)+'</span><div class="bar-track"><div class="bar-fill '+(r[key]<0?'negative':'')+'" style="width:'+(100*Math.abs(r[key])/max)+'%"></div></div><span class="bar-val">'+money(r[key])+'</span></div>').join('')||empty}
function chart(title,inside){return '<article class="card chart"><h2>'+title+'</h2>'+inside+'</article>'}
function pie(s){const pairs=Object.entries(s.categories).sort((a,b)=>b[1]-a[1]);if(!pairs.length)return empty;const pal=['#4c9380','#b2c89c','#e2b26e','#83b2cb','#bd9dc6','#cf8c7f','#93a2a2'];let last=0;const angles=pairs.map(([k,v],i)=>{const prev=last;last+=100*v/s.total;return pal[i%pal.length]+' '+prev+'% '+last+'%'});return '<div class="pie-wrap"><div class="pie" aria-hidden="true" style="background:conic-gradient('+angles.join(',')+')"></div><div class="legend-list">'+pairs.map(([k,v],i)=>'<div><i class="swatch" style="background:'+pal[i%pal.length]+'"></i>'+E(k)+' <b>'+money(v)+'</b></div>').join('')+'</div></div>'}
function overview(s){contents.innerHTML='<div class="grid"><article class="card"><span>本次旅行消费总额（元）</span><div class="stat money">'+money(s.total)+'</div><span class="muted">所有币种折算人民币</span></article><article class="card"><span>消费笔数</span><div class="stat">'+book.expenses.length+'</div><span class="muted">共 '+book.members.length+' 名成员</span></article>'+chart('各成员应摊（元）',bars(s.rows,'owed'))+chart('各成员垫付金额（元）',bars(s.rows,'paid'))+chart('按消费类别的支出分布',pie(s))+chart('各成员净额（元，正为应收）',bars(s.rows,'net'))+'</div>'}
const filters=[['all','消费记录'],['date','按日期浏览'],['payer','按付款人浏览'],['PHP','菲律宾披索分摊'],['CNY','人民币分摊'],['RUB','俄罗斯卢布分摊'],['rmb','全折算人民币']];
function expenses(s){
 let records=book.expenses.filter(e=>!query||[e.title,e.category,e.note,name(e.payer),labels[e.currency],e.currency].some(v=>String(v||'').toLowerCase().includes(query.toLowerCase())));
 if(['CNY','PHP','RUB'].includes(group))records=records.filter(e=>e.currency===group);
 const groupKey=e=>group==='date'?e.date:group==='payer'?name(e.payer):'';
 records.sort((a,b)=>groupKey(a).localeCompare(groupKey(b),'zh-CN')||b.date.localeCompare(a.date)||String(b.created||'').localeCompare(String(a.created||'')));
 let rows='',prev=null;
 for(const e of records){const c=expenseCents(e),split=shares(c,e.participants,e.offset||0),key=groupKey(e);if(key&&prev!==key){rows+='<tr class="group-row"><td colspan="10">'+E(key)+'</td></tr>';prev=key;}
 rows+='<tr><td><b>'+E(e.title)+'</b>'+(e.note?'<br><small class="muted">'+E(e.note)+'</small>':'')+'</td><td class="num">'+E(e.amount)+' '+E(e.currency)+'</td><td>'+E(labels[e.currency]||e.currency)+'</td><td>'+E(name(e.payer))+'</td><td>'+ (e.mode==='all'?'全员':'部分')+' / '+e.participants.length+' 人</td><td>'+e.participants.map(id=>'<span class="tag">'+E(name(id))+'</span>').join(' ')+'</td><td class="num">'+money(c)+'</td><td>'+Object.entries(split).map(([id,n])=>E(name(id))+': '+fmt(n)).join('<br>')+'</td><td>'+E(e.category)+'<br><small class="muted">'+E(e.date)+'</small></td><td><button class="action" data-edit="'+E(e.id)+'">编辑</button> <button class="action" data-delete="'+E(e.id)+'">删除</button></td></tr>';
 }
 contents.innerHTML='<div class="tabs">'+filters.map(([k,t])=>'<button data-filter="'+k+'" class="'+(group===k?'active':'')+'">'+t+'</button>').join('')+'<button data-form="1">＋ 表单记账</button></div><article class="card tablecard"><div class="toolbar"><input id="search" type="search" placeholder="搜索消费、付款人..." value="'+E(query)+'"><button data-export="csv">导出消费 CSV</button></div><div class="scroll"><table><thead><tr><th>消费名称</th><th class="num">原币金额</th><th>币种</th><th>付款人</th><th>分摊方式</th><th>参与成员</th><th class="num">折算人民币</th><th>每人分摊（元）</th><th>类别 / 日期</th><th>操作</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(!records.length?empty:'')+'<div class="foot">'+records.length+' 笔 · 折算合计 '+money(records.reduce((sum,e)=>sum+expenseCents(e),0))+'</div></article>';
 $('#search').addEventListener('input',e=>{query=e.target.value;const p=e.target.selectionStart;expenses(summarize(book));$('#search').focus();try{$('#search').setSelectionRange(p,p)}catch{}});
}
function settle(s){contents.innerHTML='<article class="card tablecard"><div class="toolbar"><strong>结算总览</strong><span class="muted">净额 = 已垫付 − 应摊</span></div><div class="scroll"><table><thead><tr><th>姓名</th><th>结算状态</th><th class="num">应摊总额</th><th class="num">已垫付总额</th><th class="num">净额（正为应收）</th><th>个人消费项</th></tr></thead><tbody>'+s.rows.map(r=>'<tr><td><b>'+E(r.name)+'</b></td><td><button class="action '+(r.settled?'positive':'')+'" data-status="'+E(r.id)+'">'+(r.settled?'已结算':'待结算')+'</button></td><td class="num">'+money(r.owed)+'</td><td class="num">'+money(r.paid)+'</td><td class="num '+(r.net<0?'negative-text':'positive')+'">'+money(r.net)+'</td><td>'+r.items.map(i=>E(i.title)+' · '+money(i.cents)).join('<br>')+'</td></tr>').join('')+'</tbody></table></div><div class="foot">应摊合计 '+money(s.rows.reduce((a,r)=>a+r.owed,0))+' · 已垫付 '+money(s.total)+' · 净额合计 '+money(s.rows.reduce((a,r)=>a+r.net,0))+'</div></article><article class="card" style="margin-top:16px"><h2>建议转账</h2><p class="muted">合并差额得到建议；标记已结算仅为备忘，不会发起转账或更改费用。</p>'+(s.transfers.length?s.transfers.map(t=>'<div class="transfer"><span>'+E(t.from)+' → '+E(t.to)+'</span><b>'+money(t.cents)+'</b></div>').join(''):'<div class="empty">没有待平衡的差额</div>')+'</article>'}
function members(){contents.innerHTML='<div class="grid"><article class="card chart"><h2>旅行成员</h2><div class="inline"><input id="member-name" maxlength="40" placeholder="成员昵称"><button data-add-member="1">添加</button></div><div class="member-list">'+book.members.map(m=>'<div class="member-row"><b>'+E(m.name)+'</b><div><button class="action" data-rename="'+E(m.id)+'">改名</button> <button class="action" data-remove="'+E(m.id)+'">移除</button></div></div>').join('')+'</div><p class="muted">已参与费用的成员不能直接移除。新增成员不会追溯改变旧账分摊。</p></article><article class="card chart"><h2>账本与备份</h2><div class="inline"><button data-title="1">修改账本名称</button><button data-export="json">备份 JSON</button><button data-import="1">导入 JSON</button></div><p class="notice">账本仅保存在当前浏览器。换手机、无痕模式或清理站点数据可能使账本不可用，请定期下载备份文件。</p><div class="inline"><button data-reset="1">清空账本</button></div></article></div>'}
function addExpense(id){
 if(!book.members.length){view='members';render();toast('请先添加旅行成员');return}
 editing=id||null;const e=book.expenses.find(e=>e.id===id);form.reset();$('#error').textContent='';$('#editor-title').textContent=e?'编辑消费':'新增消费';
 F.payer.innerHTML=book.members.map(m=>'<option value="'+E(m.id)+'">'+E(m.name)+'</option>').join('');
 F.title.value=e?.title||'';F.amount.value=e?.amount??'';F.currency.value=e?.currency||'CNY';F.rate.value=e?.rate??'';F.payer.value=e?.payer||book.members[0].id;F.category.value=e?.category||'其他';F.date.value=e?.date||today();F.note.value=e?.note||'';
 // "all" means the historical participant snapshot, not new members added since.
 F.mode.value=e&&e.participants.length!==book.members.length?'partial':e?.mode||'all';
 $('#participant-list').innerHTML=book.members.map(m=>'<label><input type="checkbox" name="participant" value="'+E(m.id)+'" '+(!e||e.participants.includes(m.id)?'checked':'')+'>'+E(m.name)+'</label>').join('');
 syncMode(false);syncCurrency();preview();dialog.showModal();F.title.focus();
}
function selected(){return Array.from(form.querySelectorAll('input[name="participant"]:checked')).map(e=>e.value)}
function syncMode(force){for(const el of form.querySelectorAll('input[name="participant"]')){if(F.mode.value==='all'&&force)el.checked=true;el.disabled=F.mode.value==='all'} }
function syncCurrency(){const non=F.currency.value!==CNY;$('#rate-row').hidden=!non;F.rate.required=non;if(!non)F.rate.value='';}
function getExpense(){const old=book.expenses.find(e=>e.id===editing);const ids=selected();return {id:old?.id||uid(),title:F.title.value.trim(),amount:F.amount.value,currency:F.currency.value,rate:F.currency.value===CNY?1:Number(F.rate.value),payer:F.payer.value,mode:F.mode.value,participants:ids,category:F.category.value,date:F.date.value,note:F.note.value.trim(),offset:old?.offset??book.expenses.length,created:old?.created||new Date().toISOString()}}
function preview(){try{const e=getExpense(),c=expenseCents(e),parts=shares(c,e.participants,e.offset);$('#estimate').textContent='折算 '+money(c)+' · '+Object.entries(parts).map(([id,n])=>name(id)+' '+money(n)).join(' / ');}catch{$('#estimate').textContent='填写金额、汇率并选择参与人后显示实时分摊。'}}
function download(filename,text,mime){const u=URL.createObjectURL(new Blob([text],{type:mime})),a=document.createElement('a');a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function csv(){const quote=v=>'"'+String(v??'').replaceAll('"','""').replace(/^[=+\-@]/,"'$&")+'"';const tab=[['消费名称','金额','币种','汇率（外币/人民币）','付款人','参与分摊成员','分摊方式','类别','日期','折算人民币','每人分摊','备注'],...book.expenses.map(e=>[e.title,e.amount,e.currency,e.rate,name(e.payer),e.participants.map(name).join('、'),e.mode==='all'?'全员':'部分',e.category,e.date,fmt(expenseCents(e)),Object.entries(shares(expenseCents(e),e.participants,e.offset)).map(([id,c])=>name(id)+':'+fmt(c)).join(' / '),e.note])];download('旅行记账.csv','\uFEFF'+tab.map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8')}
function editTitle(){const n=prompt('账本名称',book.title);if(n?.trim())save({...book,title:n.trim().slice(0,100)})}
$('#book-title').onclick=editTitle;$('#quick-add').onclick=()=>addExpense();
$('#nav').onclick=e=>{const b=e.target.closest('[data-view]');if(b){view=b.dataset.view;render()}};
contents.onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;try{
 if(d.filter){group=d.filter;render()}else if(d.form)addExpense();
 else if(d.edit)addExpense(d.edit);
 else if(d.delete&&confirm('删除这笔消费？'))save({...book,expenses:book.expenses.filter(e=>e.id!==d.delete)},true);
 else if(d.status){save({...book,members:book.members.map(m=>m.id===d.status?{...m,settled:!m.settled}:m)})}
 else if(d.addMember){const n=$('#member-name').value.trim();if(!n)throw Error('请填写成员昵称');if(book.members.some(m=>m.name===n))throw Error('成员昵称已存在');save({...book,members:[...book.members,{id:uid(),name:n,settled:false}]},true)}
 else if(d.rename){const n=prompt('成员昵称',name(d.rename));if(n?.trim()){if(book.members.some(m=>m.id!==d.rename&&m.name===n.trim()))throw Error('成员昵称已存在');save({...book,members:book.members.map(m=>m.id===d.rename?{...m,name:n.trim().slice(0,40)}:m)})}}
 else if(d.remove){if(book.expenses.some(e=>e.payer===d.remove||e.participants.includes(d.remove)))throw Error('该成员仍关联消费记录，不能移除');if(confirm('移除 '+name(d.remove)+'？'))save({...book,members:book.members.filter(m=>m.id!==d.remove)},true)}
 else if(d.title)editTitle();
 else if(d.export==='json')download('旅行记账备份.json',JSON.stringify(book,null,2),'application/json');
 else if(d.export==='csv')csv();
 else if(d.import)$('#import-file').click();
 else if(d.reset&&confirm('清空所有成员和消费？请先保存备份，此操作不能撤销。'))save({version:1,title:'我的旅行',members:[],expenses:[]});
 }catch(err){toast(err.message)}};
$('#import-file').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const next=validateBook(JSON.parse(await f.text()));if(confirm('导入 '+next.expenses.length+' 笔消费，将替换当前账本。是否继续？')){save(next);toast('导入成功')}}catch(err){toast('导入失败：'+err.message)}finally{e.target.value=''}};
F.mode.onchange=()=>{syncMode(true);preview()};F.currency.onchange=()=>{syncCurrency();preview()};form.oninput=preview;
form.onsubmit=e=>{e.preventDefault();try{const v=getExpense();if(!v.title)throw Error('填写消费名称');if(!v.participants.length)throw Error('至少选择一位分摊成员');expenseCents(v);const arr=editing?book.expenses.map(e=>e.id===editing?v:e):[...book.expenses,v];save({...book,expenses:arr},true);dialog.close();toast('已保存到本地')}catch(err){$('#error').textContent=err.message}};
$('#close-editor').onclick=$('#cancel-editor').onclick=()=>dialog.close();
render();
