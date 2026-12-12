"use strict";
const $ = (id) => document.getElementById(id);
const n = (v) => v.toLocaleString("zh-CN");
const signed = (v) => (v > 0 ? "+" : "−") + n(Math.abs(v));
const initial = () => ({ a: { r: 250, l: 0, b: 250, d: 400, e: 100 }, b: { r: 250, l: 0, b: 250, d: 400, e: 100 }, fed: { b: 900, r: 500, t: 400 }, investorBonds: 500 });
let s = initial(), before = initial(), tab = 0, amount = 100, rate = 400, history = [];
const intro = ["先点「放贷 100」，看看存款、准备金和贷款这三栏怎么变。", "先买同样金额的国债，换一换卖家：银行和非银拿到的是两种不同的钱。", "拖动目标区间下限，观察三项管理利率。加息不等于缩表。"];
let message = "";
const metric = (x) => ({ deposits: x.a.d+x.b.d, reserves: x.fed.r, fed: x.fed.b });
function valid(x) {
  const banks = [x.a,x.b];
  return banks.every(b => Object.values(b).every(v=>v>=0) && b.r+b.l+b.b===b.d+b.e) &&
    x.fed.b===x.fed.r+x.fed.t && x.fed.r===x.a.r+x.b.r &&
    Object.values(x.fed).every(v=>v>=0) && x.investorBonds>=0;
}
const actions = {
 loan: ["放贷", () => true, (x,v) => {x.a.l+=v;x.a.d+=v;return "A 银行新增贷款资产 "+n(v)+"，同时在客户账户记入存款 "+n(v)+"。准备金没变，银行也没凭空增加净资产。";}],
 pay: ["跨行付款", (x,v)=>x.a.d>=v&&x.a.r>=v, (x,v)=>{x.a.d-=v;x.b.d+=v;x.a.r-=v;x.b.r+=v;return "A 的客户付给 B 的客户。存款换了银行，银行之间用准备金结算，两种钱的总量都不变。";}],
 repay: ["归还本金", (x,v)=>x.a.l>=v&&x.a.d>=v, (x,v)=>{x.a.l-=v;x.a.d-=v;return "A 客户用本行存款归还本金：贷款和存款一起减少，存款货币被注销，不是转到银行自己的账户里。";}],
 qeb: ["向银行买债", (x,v)=>x.a.b>=v, (x,v)=>{x.a.b-=v;x.a.r+=v;x.fed.b+=v;x.fed.r+=v;return "央行新增国债资产和准备金负债。A 银行把国债换成准备金，客户存款不变。";}],
 qen: ["向非银买债", (x,v)=>x.investorBonds>=v, (x,v)=>{x.investorBonds-=v;x.b.r+=v;x.b.d+=v;x.fed.b+=v;x.fed.r+=v;return "卖债的非银客户拿到 B 银行的新增存款，B 银行拿到央行新增的准备金；两项都增加。";}],
 issue: ["非银认购财政部新债", (x,v)=>x.b.d>=v&&x.b.r>=v, (x,v)=>{x.b.d-=v;x.b.r-=v;x.fed.r-=v;x.fed.t+=v;x.investorBonds+=v;return "买家付出存款，B 银行划走准备金，资金进入财政部在央行的账户（TGA）。央行只调整负债结构，总资产不变。";}],
 runoff: ["央行持有的旧债到期", (x,v)=>x.fed.b>=v&&x.fed.t>=v, (x,v)=>{x.fed.b-=v;x.fed.t-=v;return "财政部用 TGA 偿付央行持有的旧债，央行不续买：国债资产和 TGA 负债一起减少。准备金在上一步筹资时才减少，不能再扣一次。";}],
};
function run(id){
 const action=actions[id];
 if(!action || !action[1](s,amount))return;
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
function button(id,primary){const [name,ok]=actions[id];let label=name+" "+amount;if(id==="loan")label="放贷 "+amount;return '<button type="button" id="'+id+'" data-action="'+id+'"'+(primary?' class="primary"':'')+(ok(s,amount)?'':' disabled')+'>'+label+'</button>';}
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
 for(const [id,v] of Object.entries(metric(s)))$(id).textContent=n(v);
 document.querySelectorAll('[role="tab"]').forEach((el,i)=>{el.setAttribute("aria-selected",String(i===tab));el.tabIndex=i===tab?0:-1;});
 $("experiment").setAttribute("aria-labelledby","t"+tab);
 if(tab===2){$("experiment").innerHTML=rates();syncRates();return;}
 const descriptions=tab===0
   ? "<h2>银行放贷时，存款当场出现</h2><p>左边是贷款银行，右边是收款银行。绿色或红色的小数字是刚才这一步的变动量。</p>"
   : "<h2>央行扩的是自己的表</h2><p>先对比买债，再用「非银认购财政部新债 → 央行持有的旧债到期」拆开看一次缩表。</p>";
 const actionsHtml=(tab===0?["loan","pay","repay"]:["qen","qeb","issue","runoff"]).map((id,i)=>button(id,i===0)).join("");
 const tools='<label for="amount">每步金额 </label><select id="amount">'+[25,50,100,200].map(v=>'<option'+(amount===v?' selected':'')+'>'+v+'</option>').join("")+'</select><button type="button" id="undo"'+(history.length?'':' disabled')+'>撤回一步</button><button type="button" id="reset">重置账本</button>';
 const ledgers=tab===0
  ? bank("A 银行 · 借款人开户行","a")+bank("B 银行 · 收款人开户行","b")
  : fed()+bank("A 银行 · 银行卖家","a")+bank("B 银行 · 非银客户开户行","b")+
    '<article class="card"><h3>非银客户在 B 银行</h3>'+row(["存款",s.b.d,before.b.d])+row(["所持国债",s.investorBonds,before.investorBonds])+'<p class="note">存款行是同一笔钱的另一面，不重复计入总量。</p></article>';
 $("experiment").innerHTML=descriptions+'<div class="tools">'+tools+'</div><div class="controls">'+actionsHtml+'</div><div class="status" role="status">'+(message||intro[tab])+'</div><div class="tables">'+ledgers+'</div><p class="note">'+(tab===0?"还款需有足够存款和未清本金。跨行付款还需可用准备金。真实银行还受资本、流动性和风险约束。":"QT 这里只取「非银以存款认购新债」一条资金路径；现实中若用 TGA 既有余额或买家资金来自 ON RRP，准备金变化会不同。")+'</p>';
 if(focus){const control=$(focus);if(control&&!control.disabled)control.focus({preventScroll:true});}
}
document.querySelector(".tabs").addEventListener("click",e=>{
 const b=e.target.closest('[role="tab"]');if(!b)return;tab=Number(b.id.slice(1));message="";before=s;render();
});
document.querySelector(".tabs").addEventListener("keydown",e=>{
 const dir={ArrowRight:1,ArrowLeft:-1}[e.key];
 if(!dir&&e.key!=="Home"&&e.key!=="End")return;
 e.preventDefault();tab=e.key==="Home"?0:e.key==="End"?2:(tab+dir+3)%3;message="";before=s;render();$("t"+tab).focus();
});
$("experiment").addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.action)run(b.dataset.action);
 if(b.id==="undo"&&history.length){before=s;s=history.pop().state;message="已撤回上一步。";render("undo");}
 if(b.id==="reset"){s=initial();before=s;history=[];message="账本已重置。";render("reset");}
});
$("experiment").addEventListener("input",e=>{
 if(e.target.id==="rate"){rate=Number(e.target.value);syncRates();}
});
$("experiment").addEventListener("change",e=>{
 if(e.target.id==="amount"){amount=Number(e.target.value);render("amount");}
});
render();
