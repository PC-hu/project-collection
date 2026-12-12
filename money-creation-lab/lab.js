"use strict";
const $ = (id) => document.getElementById(id);
const n = (v) => (v/100).toLocaleString("zh-CN",{maximumFractionDigits:2});
const signed = (v) => (v > 0 ? "+" : "−") + n(Math.abs(v));
const ids=["a","b"].flatMap(k=>Array.from({length:24},(_,i)=>k+String(i+1).padStart(2,"0")));
const names=["林","周","陈","赵","许","肖","郑","吴","何","沈","唐","王"];
const label=id=>id.toUpperCase()+" · "+names[(Number(id.slice(1))-1)%12]+"同学";
const initial=()=>{
 const people={};
 for(const k of ["a","b"]){
  const start=k==="a"?16000:18000;
  const share=Math.floor((40000-start)/23);
  ids.filter(id=>id[0]===k).forEach((id,i)=>people[id]={d:i===0?start:share+(i===23?(40000-start)%23:0),l:0,in:0,out:0});
 }
 return {a:{r:25000,l:0,b:25000,d:40000,e:10000},b:{r:25000,l:0,b:25000,d:40000,e:10000},fed:{b:90000,r:50000,t:40000},investorBonds:50000,people,flows:[],count:0,turnover:0,cross:0};
};
let s=initial(),before=s,tab=3,amount=10000,amountText="100",rate=400,history=[],from="a01",to="b02",bankFilter="all";
const investor="b01";
const bankId=id=>id[0];
const limit=(x,src,dst)=>src===dst?0:Math.min(x.people[src].d,bankId(src)===bankId(dst)?Infinity:x[bankId(src)].r);
function credit(x,id,key,value){x.people[id][key]+=value;x[bankId(id)][key]+=value;}
function transfer(x,src,dst,v){
 const a=bankId(src),b=bankId(dst);
 credit(x,src,"d",-v);credit(x,dst,"d",v);
 if(a!==b){x[a].r-=v;x[b].r+=v;x.cross+=v;}
 x.people[src].out+=v;x.people[dst].in+=v;
 x.count++;x.turnover+=v;
 x.flows=[{src,dst,v,cross:a!==b},...x.flows].slice(0,12);
}
function parseAmount(value){
 if(!/^\d+(?:\.\d{1,2})?$/.test(value.trim()))return 0;
 const [whole,fraction=""]=value.trim().split(".");
 const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));
 return Number.isSafeInteger(cents)&&cents>0?cents:0;
}
function safeAmount(x,v){return v>0&&Number.isSafeInteger(v)&&v<=(Number.MAX_SAFE_INTEGER-x.turnover-x.fed.b-x.a.d-x.b.d)/2;}

const intro = ["先点「放贷 100」，看看存款、准备金和贷款这三栏怎么变。", "先买同样金额的国债，换一换卖家：银行和非银拿到的是两种不同的钱。", "拖动目标区间下限，观察三项管理利率。加息不等于缩表。"];
let message = "";
const metric = (x) => ({ deposits: x.a.d+x.b.d, reserves: x.fed.r, fed: x.fed.b });
function valid(x) {
  const banks = [x.a,x.b];
  return banks.every(b => Object.values(b).every(v=>Number.isSafeInteger(v)&&v>=0) && b.r+b.l+b.b===b.d+b.e) &&
    ["a","b"].every(k=>["d","l"].every(key=>x[k][key]===ids.filter(id=>id[0]===k).reduce((sum,id)=>sum+x.people[id][key],0))) &&
    Object.values(x.people).every(p=>p.d>=0&&p.l>=0) &&
    x.fed.b===x.fed.r+x.fed.t && x.fed.r===x.a.r+x.b.r &&
    Object.values(x.fed).every(v=>v>=0) && x.investorBonds>=0;
}
const actions = {
 loan: ["放贷",()=>true,(x,v)=>{credit(x,from,"l",v);credit(x,from,"d",v);return label(from)+" 获得 "+n(v)+" 新存款，同时欠银行同额本金。银行准备金没变。";}],
 pay: ["转账", (x,v)=>v<=limit(x,from,to), (x,v)=>{transfer(x,from,to,v);return label(from)+" → "+label(to)+"，金额 "+n(v)+"。"+(bankId(from)===bankId(to)?"同行只移动存款，准备金没动。":"跨行同时划转银行准备金。")+"总存款不变。";}],
 repay: ["归还本金", (x,v)=>x.people[from].l>=v&&x.people[from].d>=v, (x,v)=>{credit(x,from,"l",-v);credit(x,from,"d",-v);return label(from)+" 归还本金 "+n(v)+"，存款和未还本金一起减少。";}],
 batch: ["模拟转账", (x,v)=>ids.some(src=>ids.some(dst=>limit(x,src,dst)>0)), (x,v)=>{
  let done=0;
  for(let i=0;i<20;i++){
   const eligible=ids.filter(src=>ids.some(dst=>limit(x,src,dst)>0));if(!eligible.length)break;
   const src=eligible[Math.floor(Math.random()*eligible.length)];
   const choices=ids.filter(dst=>limit(x,src,dst)>0);
   const dst=choices[Math.floor(Math.random()*choices.length)];
   const cap=Math.min(limit(x,src,dst),v);
   const moved=cap<100?cap:Math.max(100,Math.floor(Math.random()*cap));
   if(!safeAmount(x,moved))break;
   transfer(x,src,dst,moved);done++;
  }
  return "模拟 "+done+" 笔转账，每笔最多 "+n(v)+"；顺序和实际金额见下方记录。只移动余额，不创造存款。";
 }],
 qeb: ["向银行买债", (x,v)=>x.a.b>=v, (x,v)=>{x.a.b-=v;x.a.r+=v;x.fed.b+=v;x.fed.r+=v;return "央行新增国债资产和准备金负债。A 银行把国债换成准备金，客户存款不变。";}],
 qen: ["向非银买债", (x,v)=>x.investorBonds>=v, (x,v)=>{x.investorBonds-=v;x.b.r+=v;credit(x,investor,"d",v);x.fed.b+=v;x.fed.r+=v;return "卖债的 "+label(investor)+" 拿到新增存款，B 银行同时拿到央行新增的准备金。";}],
 issue: ["非银认购财政部新债", (x,v)=>x.people[investor].d>=v&&x.b.r>=v, (x,v)=>{credit(x,investor,"d",-v);x.b.r-=v;x.fed.r-=v;x.fed.t+=v;x.investorBonds+=v;return label(investor)+" 付出存款，B 银行划走准备金，财政部账户余额增加；央行总资产不变。";}],
 runoff: ["央行持有的旧债到期", (x,v)=>x.fed.b>=v&&x.fed.t>=v, (x,v)=>{x.fed.b-=v;x.fed.t-=v;return "财政部用 TGA 偿付央行持有的旧债，央行不续买：国债资产和 TGA 负债一起减少。准备金在上一步筹资时才减少，不能再扣一次。";}],

};
function run(id){
 const action=actions[id];
 if(!action || !safeAmount(s,amount) || !action[1](s,amount))return;
 const next=structuredClone(s), result=action[2](next,amount);
 if(!valid(next))throw new Error("Ledger does not balance");
 history.push({state:s});before=s;s=next;message=result;render(id);
}
const sum=(rows)=>rows.reduce((v,r)=>v+r[1],0);
function row([label,v,p]){const d=v-p;return '<div class="row"><span>'+label+'</span><b>'+n(v)+(d?'<small class="delta '+(d<0?'down':'')+'">'+signed(d)+'</small>':'')+'</b></div>';}
function side(label,rows){return '<div class="side"><strong>'+label+'</strong>'+rows.map(row).join("")+'<div class="total">'+row(["合计",sum(rows),rows.reduce((v,r)=>v+r[2],0)])+'</div></div>';}
function card(title,left,right){return '<article class="card"><h3>'+title+'</h3><div class="ledger">'+side("资产",left)+side("负债 + 净资产",right)+'</div></article>';}
function bank(title,k){const b=s[k],p=before[k];return card(title,[["准备金",b.r,p.r],["国债",b.b,p.b],["贷款",b.l,p.l]],[["客户存款",b.d,p.d],["净资产",b.e,p.e]]);}
function fed(){const f=s.fed,p=before.fed;return card("美联储（简化）",[["持有国债",f.b,p.b]],[["银行准备金",f.r,p.r],["财政部账户",f.t,p.t]]);}
function options(selected){
 return ["a","b"].map(k=>'<optgroup label="'+k.toUpperCase()+' 银行">'+ids.filter(id=>id[0]===k).map(id=>'<option value="'+id+'"'+(id===selected?' selected':'')+'>'+label(id)+' · '+n(s.people[id].d)+'</option>').join("")+'</optgroup>').join("");
}
function button(id,primary){
 return '<button type="button" id="'+id+'" data-action="'+id+'"'+(primary?' class="primary"':'')+'></button>';
}
function syncActions(){
 for(const b of $("experiment").querySelectorAll("[data-action]")){
  const id=b.dataset.action;const [name,ok]=actions[id];
  b.textContent=id==="batch"?"模拟 20 笔":amount?name+" "+n(amount):name;
  b.disabled=!safeAmount(s,amount)||!ok(s,amount);
 }
 const hint=$("limits");
 if(hint)hint.textContent=!amount?"请输入大于 0 的金额，最多两位小数。":from===to?"请为转账选择不同的收款账户。":"这对账户当前最多可转 "+n(limit(s,from,to))+"。可还本金 "+n(Math.min(s.people[from].d,s.people[from].l))+"。";
}
function accounts(){
 const last=s.flows[0];
 const flow=last?'<div class="flow-head"><span>'+label(last.src)+'</span><strong>→ '+n(last.v)+' →</strong><span>'+label(last.dst)+'</span></div><p class="note">'+(last.cross?"跨行；两家银行同步结算准备金。":"同行；只更改各人的存款。")+'</p>':'<p class="note">先转一笔，或点「模拟 20 笔」，看看同一批钱经过哪些账户。</p>';
 const moves=s.flows.map(({src,dst,v,cross})=>'<li><span>'+src.toUpperCase()+' → '+dst.toUpperCase()+'</span><b>'+n(v)+'</b><small>'+(cross?'跨行':'同行')+'</small></li>').join("");
 const cards=ids.filter(id=>bankFilter==="all"||id[0]===bankFilter).map(id=>{
  const p=s.people[id],d=p.d-before.people[id].d;
  const cls=last?.dst===id?" receiving":last?.src===id?" sending":"";
  return '<button class="account'+cls+'" data-person="'+id+'" type="button" aria-pressed="'+(id===from)+'" title="选为操作账户"><span>'+label(id)+'</span><strong>'+n(p.d)+'</strong>'+(d?'<em class="'+(d<0?'down':'')+'">'+signed(d)+'</em>':'')+'<small>累计入 '+n(p.in)+' · 出 '+n(p.out)+'</small></button>';
 }).join("");
 return '<section class="flows"><div class="split"><h3>个人账户 · '+ids.length+' 个</h3><label>显示 <select id="bankFilter"><option value="all"'+(bankFilter==="all"?' selected':'')+'>全部</option><option value="a"'+(bankFilter==="a"?' selected':'')+'>A 银行</option><option value="b"'+(bankFilter==="b"?' selected':'')+'>B 银行</option></select></label></div>'+
 '<p class="note" id="flow-count">'+s.count+' 笔转账 · 累计流量 '+n(s.turnover)+' · 跨行结算 '+n(s.cross)+'（流量不是存量）</p>'+flow+
 '<div class="accounts">'+cards+'</div>'+(moves?'<details><summary>最近 '+s.flows.length+' 笔流水</summary><ol id="flow-log">'+moves+'</ol></details>':'')+'</section>';
}
const rateNum=(bp)=>(bp/100).toFixed(2)+"%";
function rates(){
 return '<h2>政策利率不是靠每次买债来调</h2><p>在准备金充裕时，美联储主要调整管理利率，引导市场隔夜利率落在目标区间。</p>'+
 '<label class="slider" for="rate">目标区间下限 <input id="rate" type="range" min="25" max="575" step="25" value="'+rate+'"><output id="range"></output></label>'+
 '<div class="card"><svg class="rate-chart" viewBox="0 0 520 53" role="img" id="chart" aria-labelledby="rate-title"><title id="rate-title">政策利率示例标尺</title><line class="gridline" x1="20" x2="500" y1="22" y2="22"/><rect id="band" class="band" y="9" height="26" width="20"/><line id="rrpLine" class="marker rrp" y1="9" y2="35"/><line id="iorbLine" class="marker" y1="6" y2="38"/><line id="repoLine" class="marker rp" y1="9" y2="35"/><text x="20" y="51" font-size="13">0%</text><text x="480" y="51" font-size="13">6%</text></svg>'+
 '<div class="rate-key"><div><b id="rrpLabel"></b>ON RRP：给合格机构提供隔夜投资选项，帮助托住短端利率。</div><div><b id="iorbLabel"></b>IORB：银行把余额留在央行能拿到的利息。</div><div><b id="repoLabel"></b>SRP：向合格对手方提供抵押融资，缓解上行压力。</div></div></div>'+
 '<p class="note">示意图沿用固定的相对位置，并非制度规定。工具利率不是市场成交的硬上下限。这里只调报价，不改变上方三个余额；利息累积和市场行为不在模型内。</p>';
}
function syncRates(){
 const x=bp=>20+bp*.8;
 const top=rate+25,iorb=rate+15;
 $("range").textContent=rateNum(rate)+"–"+rateNum(top);
 $("band").setAttribute("x",x(rate));
 for(const [id,bp] of [["rrpLine",rate],["iorbLine",iorb],["repoLine",top]])for(const end of ["x1","x2"])$(id).setAttribute(end,x(bp));
 $("rrpLabel").textContent="ON RRP "+rateNum(rate);$("iorbLabel").textContent="IORB "+rateNum(iorb);$("repoLabel").textContent="SRP "+rateNum(top);
}
function render(focus){
 MoneyNetwork.unmount();
 for(const [id,v] of Object.entries(metric(s)))$(id).textContent=n(v);
 document.querySelectorAll('[role="tab"]').forEach(el=>{const selected=el.id==="t"+tab;el.setAttribute("aria-selected",String(selected));el.tabIndex=selected?0:-1;});
 $("experiment").setAttribute("aria-labelledby","t"+tab);
 if(tab===3){MoneyNetwork.mount($("experiment"), values=>{for(const [id,v] of Object.entries(values))$(id).textContent=n(v);});return;}
 if(tab===2){$("experiment").innerHTML=rates();syncRates();return;}
 const descriptions=tab===0
   ? "<h2>银行放贷时，存款当场出现</h2><p>给不同的人放贷，再让他们转账。观察账户余额、累计流量和两家银行的账本。</p>"
   : "<h2>央行扩的是自己的表</h2><p>先对比买债，再用「非银认购财政部新债 → 央行持有的旧债到期」拆开看一次缩表。</p>";
 const actionsHtml=(tab===0?["loan","pay","repay","batch"]:["qen","qeb","issue","runoff"]).map((id,i)=>button(id,i===0)).join("");

 const selectors=tab===0?'<label>操作账户 <select id="from" aria-label="操作账户">'+options(from)+'</select></label><label>转账给 <select id="to" aria-label="转账给">'+options(to)+'</select></label>':"";
 const tools=selectors+'<label for="amount">金额 </label><input id="amount" type="text" inputmode="decimal" autocomplete="off" value="'+amountText.replace(/[^0-9.]/g,"")+'" placeholder="如 137.50"><button type="button" id="undo"'+(history.length?'':' disabled')+'>撤回一步</button><button type="button" id="reset">重置账本</button>';

 const ledgers=tab===0
  ? bank("A 银行 · 借款人开户行","a")+bank("B 银行 · 收款人开户行","b")
  : fed()+bank("A 银行 · 银行卖家","a")+bank("B 银行 · 非银客户开户行","b")+
    '<article class="card"><h3>非银客户 '+label(investor)+'</h3>'+row(["存款",s.people[investor].d,before.people[investor].d])+row(["所持国债",s.investorBonds,before.investorBonds])+'<p class="note">存款行是同一笔钱的另一面，不重复计入总量。</p></article>';
 $("experiment").innerHTML=descriptions+'<div class="tools">'+tools+'</div><div class="controls">'+actionsHtml+'</div>'+(tab===0?'<p class="note" id="limits"></p>':'')+'<div class="status" role="status">'+(message||intro[tab])+'</div>'+(tab===0?accounts():'')+'<div class="tables">'+ledgers+'</div><p class="note">'+(tab===0?"还款需有足够存款和未清本金。跨行付款还需可用准备金。真实银行还受资本、流动性和风险约束。":"QT 这里只取「非银以存款认购新债」一条资金路径；现实中若用 TGA 既有余额或买家资金来自 ON RRP，准备金变化会不同。")+'</p>';
 syncActions();
 if(focus){const control=$(focus);if(control&&!control.disabled)control.focus({preventScroll:true});}
}
document.querySelector(".tabs").addEventListener("click",e=>{
 const b=e.target.closest('[role="tab"]');if(!b)return;tab=Number(b.id.slice(1));message="";before=s;render();
});
document.querySelector(".tabs").addEventListener("keydown",e=>{
 const dir={ArrowRight:1,ArrowLeft:-1}[e.key];
 if(!dir&&e.key!=="Home"&&e.key!=="End")return;
 e.preventDefault();const order=[3,0,1,2];tab=e.key==="Home"?3:e.key==="End"?2:order[(order.indexOf(tab)+dir+4)%4];message="";before=s;render();$("t"+tab).focus();
});
$("experiment").addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.action)run(b.dataset.action);
 if(b.dataset.person){from=b.dataset.person;render("from");}
 if(b.id==="undo"&&history.length){before=s;s=history.pop().state;message="已撤回上一步。";render("undo");}
 if(b.id==="reset"){s=initial();before=s;history=[];message="账本已重置。";render("reset");}
});
$("experiment").addEventListener("input",e=>{
 if(e.target.id==="rate"){rate=Number(e.target.value);syncRates();}
 if(e.target.id==="amount"){amountText=e.target.value.replace(/[^0-9.]/g,"");if(amountText!==e.target.value)e.target.value=amountText;amount=parseAmount(amountText);syncActions();}
});
$("experiment").addEventListener("change",e=>{
 if(e.target.id==="from"){from=e.target.value;render("from");}
 if(e.target.id==="to"){to=e.target.value;render("to");}
 if(e.target.id==="bankFilter"){bankFilter=e.target.value;render("bankFilter");}
});
render();
