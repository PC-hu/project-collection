/* Interactive teaching network. Amounts are stored in cents, rates in basis points. */
window.MoneyNetwork=(()=>{
const money=v=>(v/100).toLocaleString("zh-CN",{maximumFractionDigits:2});
const kinds={person:"个人",firm:"公司",fund:"非银机构",bank:"商业银行",central:"中央银行"};
const modes={move:"移动节点",pay:"拖拽转账",loan:"拖拽借贷",qe:"央行买债",qt:"央行卖债"};
const palette={person:"#418473",firm:"#9d6626",fund:"#7356a7",bank:"#244b77",central:"#75495d"};
const actors=[
 ...Array.from({length:48},(_,i)=>{const g=Math.floor(i/24),j=i%24;return {id:"P"+String(i+1).padStart(2,"0"),name:["林","周","陈","赵","许","肖","郑","吴","何","沈","唐","王"][i%12]+"·"+(i+1),kind:"person",bank:g?"B2":"B1",x:67+g*444+(j%6)*77,y:240+Math.floor(j/6)*70};}),
 ...Array.from({length:8},(_,i)=>({id:"C"+(i+1),name:["星禾商行","青川物流","山谷食堂","羽木设计","云舟科技","晚风制造","远桥商社","石岸能源"][i],kind:"firm",bank:i<4?"B1":"B2",x:89+i*112,y:145})),
 {id:"F1",name:"远望基金",kind:"fund",bank:"B1",x:321,y:62},{id:"CB",name:"央行",kind:"central",bank:"CB",x:468,y:55},{id:"F2",name:"北岸资管",kind:"fund",bank:"B2",x:615,y:62},
 {id:"B1",name:"A 银行",kind:"bank",bank:"B1",x:164,y:62},{id:"B2",name:"B 银行",kind:"bank",bank:"B2",x:771,y:62},
];
const by=Object.fromEntries(actors.map(a=>[a.id,a])),bankIDs=["B1","B2"],customers=actors.filter(a=>a.kind!=="bank"&&a.kind!=="central"), firms=actors.filter(a=>a.kind==="firm");
const maxValue=1e12, centralBonds=340000, treasury=40000; // Numerical safety only; not a modelled credit limit.
let seed=924753;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const pick=list=>list[Math.floor(rand()*list.length)];
const start=()=>{
 const pockets={},bonds={},places={};let i=0;
 for(const a of actors){
  places[a.id]={x:a.x,y:a.y};
  if(a.kind!=="bank"&&a.kind!=="central")pockets[a.id]=100*(a.kind==="firm"?280+i%5*135:a.kind==="fund"?1000:35+(i*29)%195);
  if(a.kind!=="bank"&&a.kind!=="central")bonds[a.id]=100*(a.kind==="fund"?650:a.kind==="firm"?150:i%6===0?70:0);
  i++;
 }
 const banks={};for(const id of bankIDs){
  const d=customers.filter(a=>a.bank===id).reduce((sum,a)=>sum+pockets[a.id],0),r=150000,equity=70000;
  banks[id]={r,bonds:d+equity-r,equity,advance:0};
 }
 return {tick:0,pockets,bonds,places,banks,cbBonds:centralBonds,rateBp:400,loans:[],events:[],serial:0,transfers:0};
};
const initialSheets=start();
let s=start(), undo=[], mode="pay", from="P01", to="C1", input="100", interest="5", days="4", info="", host=null, svg=null, metrics=null,timer=0,raf=0,gesture=null;
let roundsPerSecond=1.6, doublingMs=500, distMin="5", distMax="120", distShape="uniform", overdraft=false, policyTarget="F1";
const boundMeta=[
 ["speedLo","自动速度下限","轮/秒",.2,100],["speedHi","自动速度上限","轮/秒",8,100],
 ["holdLo","翻倍时间下限","毫秒",150,60000],["holdHi","翻倍时间上限","毫秒",2000,60000],
 ["rateLo","私人贷款利率下限","%",0,1000],["rateHi","私人贷款利率上限","%",99,1000],
 ["termLo","私人贷款最短期限","轮",1,10000],["termHi","私人贷款最长期限","轮",100,10000],
 ["policyLo","政策区间下限最小值","%",0,100],["policyHi","政策区间下限最大值","%",12,100],
 ["tradeMax","单笔交易上限","元",1000000,maxValue/100],["creditMax","每个客户自动授信上限","元",10000,maxValue/100],
];
const bounds=Object.fromEntries(boundMeta.map(([id,,,v])=>[id,v]));
const rec=(id)=>by[id];
const isBank=id=>!!s.banks[id];
const readValue=t=>{
 if(!/^\d+(?:\.\d{1,2})?$/.test(t))return 0;
 const [w,f=""]=t.split(".");const n=Number(w)*100+Number(f.padEnd(2,"0"));
 return Number.isSafeInteger(n)&&n>0&&n<=maxValue?n:0;
};
const readTerms=()=>{
 const i=Number(interest),t=Number(days);
 return Number.isFinite(i)&&i>=bounds.rateLo&&i<=bounds.rateHi&&Number.isInteger(t)&&t>=bounds.termLo&&t<=bounds.termHi?{bps:Math.round(i*100),term:t}:null;
};
const amountAtHold=ms=>Math.min(maxValue,Math.round(100*2**(Math.max(0,ms)/doublingMs)));
function rawCap(src,dst){
 if(!rec(src)||!rec(dst)||src===dst)return 0;
 if(src==="CB")return isBank(dst)?maxValue-s.banks[dst].advance:0;
 if(dst==="CB")return isBank(src)?Math.min(s.banks[src].advance,s.banks[src].r):0;
 const a=rec(src).bank,b=rec(dst).bank;
 return Math.max(0,Math.min(isBank(src)?maxValue:s.pockets[src],a===b?maxValue:s.banks[a].r));
}
const perTrade=()=>Math.round(bounds.tradeMax*100);
const creditRoom=id=>{
 if(!overdraft||isBank(id)||id==="CB")return 0;
 const used=s.loans.reduce((sum,l)=>sum+(l.auto&&l.state!=="paid"&&l.dst===id?l.p:0),0);
 return Math.max(0,Math.round(bounds.creditMax*100)-used);
};
function cap(src,dst){
 const regular=rawCap(src,dst);
 if(!rec(src)||!rec(dst)||src===dst||src==="CB"||dst==="CB")return regular;
 const same=rec(src).bank===rec(dst).bank;
 return Math.min(regular+creditRoom(src),same?maxValue:s.banks[rec(src).bank].r);
}
function position(id){return isBank(id)?s.banks[id].bonds:s.bonds[id];}
function transferAllowed(src,dst){
 // A customer transfer or an interbank payment. A separate bank/customer payment
 // needs an expense/income or lending category, so don't silently book it as a gift.
 return src!==dst&&isBank(src)===isBank(dst);
}
function cash(src,dst,amt){
 const a=rec(src).bank,b=rec(dst).bank;
 if(!isBank(src))s.pockets[src]-=amt;
 if(!isBank(dst))s.pockets[dst]+=amt;
 if(a!==b){s.banks[a].r-=amt;s.banks[b].r+=amt;}
}
function addEvent(type,src,dst,amt,note=""){
 s.events.unshift({type,src,dst,amt,note,tick:s.tick});if(s.events.length>50)s.events.pop();
}
function fundGap(src,amt){
 if(isBank(src)||src==="CB")return;
 const gap=amt-s.pockets[src];if(gap<=0)return;
 const bank=rec(src).bank,rate=Math.max(bounds.rateLo*100,Math.min(bounds.rateHi*100,s.rateBp+300)),due=s.tick+Math.max(bounds.termLo,Math.min(bounds.termHi,4));
 cash(bank,src,gap);
 s.loans.push({id:++s.serial,src:bank,dst:src,p:gap,charge:Math.round(gap*rate/10000),due,state:"open",auto:true});
 addEvent("余额不足 · 向开户行借款",bank,src,gap,"到期第 "+due+" 轮");
}
function policyCap(m,src,dst){
 if(m==="qe"&&src==="CB"&&dst!=="CB"&&rec(dst))return Math.min(perTrade(),position(dst));
 if(m==="qt"&&dst==="CB"&&src!=="CB"&&rec(src)){
  const capacity=isBank(src)?s.banks[src].r:Math.min(s.pockets[src],s.banks[rec(src).bank].r);
  return Math.min(perTrade(),s.cbBonds,capacity);
 }
 return m==="qe"||m==="qt"?0:Math.min(perTrade(),cap(src,dst));
}
function bondsTrade(m,src,dst,amt){
 if(!amt||amt>policyCap(m,src,dst))return "央行买债请从央行拖向持债者，卖债反向。金额不得超过持债或结算余额。";
 const buy=m==="qe",holder=buy?dst:src,delta=buy?amt:-amt;
 s.cbBonds+=delta;
 if(isBank(holder))s.banks[holder].bonds-=delta;
 else{s.bonds[holder]-=delta;s.pockets[holder]+=delta;}
 s.banks[rec(holder).bank].r+=delta;
 const via=isBank(holder)?null:rec(holder).bank;
 addEvent(buy?"央行买债":"央行卖债",src,dst,amt,via?"经 "+rec(via).name+" 结算":"商业银行以准备金结算");
 s.events[0].via=via;
 return null;
}
function record(mode,src,dst,amt,terms){
 if(mode==="qe"||mode==="qt")return bondsTrade(mode,src,dst,amt);
 if(amt>perTrade())return "金额超过高级设置中的单笔上限。";
 if((src==="CB"&&!isBank(dst))||(dst==="CB"&&!isBank(src)))return "个人、公司和非银不直接在央行开准备金账户。请选择商业银行。";
 if(src===dst||amt<=0||amt>cap(src,dst))return "金额超过可用余额或结算准备金，或起点和终点相同。";
 if(src==="CB"||dst==="CB"){
  if(src==="CB"&&mode==="loan"&&isBank(dst)){
   s.banks[dst].advance+=amt;s.banks[dst].r+=amt;
   addEvent("央行放款",src,dst,amt,"准备金增加，存款不变");return null;
  }
  if(dst==="CB"&&mode==="pay"&&isBank(src)){
   s.banks[src].advance-=amt;s.banks[src].r-=amt;
   addEvent("归还央行借款",src,dst,amt,"准备金收回，存款不变");return null;
  }
  return "央行只和商业银行交易：央行→银行选借贷，银行→央行选转账归还。";
 }
 if(mode==="pay"&&!transferAllowed(src,dst))return "普通转账请选两个存款户或两家银行；银行和客户之间可用借贷。";
 if(mode==="loan"&&!terms)return "利率和期限必须落在高级设置的范围内。";
 fundGap(src,amt);cash(src,dst,amt);
 if(mode==="pay"){s.transfers+=amt;addEvent("转账",src,dst,amt);return null;}
 const id=++s.serial,charge=Math.round(amt*terms.bps/10000);
 s.loans.push({id,src,dst,p:amt,charge,due:s.tick+terms.term,state:"open"});
 addEvent("放款",src,dst,amt,"第 "+(s.tick+terms.term)+" 轮到期 · 本息 "+money(amt+charge));
 return null;
}
function claimPay(l){
 if(l.state==="paid")return false;
 const v=l.p+l.charge;
 if(v>rawCap(l.dst,l.src)||(isBank(l.dst)&&l.charge>s.banks[l.dst].equity)){
  if(l.state!=="late"){l.state="late";addEvent("逾期",l.dst,l.src,v,"资金不足，未扣款");}return false;
 }
 cash(l.dst,l.src,v);
 if(isBank(l.src))s.banks[l.src].equity+=l.charge;
 if(isBank(l.dst))s.banks[l.dst].equity-=l.charge;
 l.state="paid";addEvent("还款",l.dst,l.src,v);return true;
}
function loanTotals(){
 const totals=Object.fromEntries(actors.map(a=>[a.id,{claims:0,due:0,performing:0}]));
 for(const l of s.loans)if(l.state!=="paid"){
  totals[l.src].claims+=l.p;totals[l.dst].due+=l.p;
  if(l.state==="open")totals[l.src].performing+=l.p;
 }
 return totals;
}
function worth(id,totals){
 if(isBank(id))return s.banks[id].equity;
 if(id==="CB")return 0;
 return s.pockets[id]+s.bonds[id]+totals[id].performing-totals[id].due;
}
const reserves=()=>bankIDs.reduce((v,id)=>v+s.banks[id].r,0);
const deposits=()=>Object.values(s.pockets).reduce((v,d)=>v+d,0);
function validate(){
 for(const id of bankIDs){
  const b=s.banks[id],d=customers.filter(x=>x.bank===id).reduce((sum,x)=>sum+s.pockets[x.id],0);
  let credit=0,debt=0;for(const l of s.loans)if(l.state!=="paid"){
   if(l.src===id)credit+=l.p;if(l.dst===id)debt+=l.p;
  }
  if(b.r<0||b.r+b.bonds+credit!==d+debt+b.advance+b.equity)throw new Error("Unbalanced bank: "+id);
 }
 if(s.cbBonds<0||Object.values(s.bonds).some(v=>v<0)||s.cbBonds+advances()!==reserves()+treasury)throw new Error("Unbalanced central bank");
 if(Object.values(s.pockets).some(v=>!Number.isSafeInteger(v)||v<0))throw new Error("Bad customer balance");
}
const advances=()=>bankIDs.reduce((v,id)=>v+s.banks[id].advance,0);
function balance(id,totals){
 if(id==="CB")return {assets:s.cbBonds+advances(),liabilities:reserves()+treasury,
  lines:[["资产 · 持有国债",s.cbBonds],["资产 · 对银行贷款",advances()],["负债 · 银行准备金",reserves()],["负债 · 财政部存款",treasury]]};
 const {claims,due}=totals[id];
 if(isBank(id)){
  const b=s.banks[id],d=customers.filter(c=>c.bank===id).reduce((sum,c)=>sum+s.pockets[c.id],0);
  return {assets:b.r+b.bonds+claims,liabilities:d+due+b.advance,
   lines:[["资产 · 准备金",b.r],["资产 · 国债",b.bonds],["资产 · 应收贷款本金",claims],["负债 · 客户存款",d],["负债 · 同业应还本金",due],["负债 · 央行借款",b.advance]]};
 }
 return {assets:s.pockets[id]+s.bonds[id]+claims,liabilities:due,lines:[["资产 · 存款",s.pockets[id]],["资产 · 所持国债",s.bonds[id]],["资产 · 应收本金",claims],["负债 · 应还本金",due]]};
}
function limits(){
 const min=readValue(distMin),max=Math.min(perTrade(),readValue(distMax));
 return min&&max&&min<=max?[min,max]:null;
}
function drawAmount(range){
 const u=rand(),w=distShape==="long"?u**4:distShape==="small"?1-Math.sqrt(1-u):u;
 return range[0]+Math.floor(w*(range[1]-range[0]+1));
}
function checkpoint(){undo.push({s:structuredClone(s),seed});if(undo.length>30)undo.shift();}
function doManual(m,src,dst,amt){
 const terms=readTerms();
 if(!amt||(m==="loan"&&src!=="CB"&&!terms)){info="请输入正金额（最多两位小数）和有效的贷款条件。";refresh();return;}
 checkpoint();
 const err=record(m,src,dst,amt,terms);
 if(err)undo.pop();
 info=err||rec(src).name+" → "+rec(dst).name+" · "+(m==="qe"?"买债扩表 ":m==="qt"?"卖债缩表 ":src==="CB"?"新增准备金 ":dst==="CB"?"收回准备金 ":m==="loan"?"放款 ":"转账 ")+money(amt);
 validate();refresh();
}
function advance(){
 const range=limits();if(!range){stopAuto();info="请输入有效的自动金额区间：最小值大于 0，且不超过最大值。";refresh();return;}
 checkpoint();s.tick++;
 for(const loan of s.loans){if(loan.due<=s.tick&&loan.state!=="paid")claimPay(loan);}
 s.loans=s.loans.filter(l=>l.state!=="paid");
 const fallback={bps:Math.round(Math.max(bounds.rateLo,Math.min(bounds.rateHi,5))*100),term:Math.max(bounds.termLo,Math.min(bounds.termHi,4))};
 const terms=readTerms()||fallback;let formed=0;
 // Two random expenditures: some go to companies, others to individuals/institutions.
 for(let i=0;i<2;i++){
  const src=pick(customers).id,dst=pick(rand()<.60?firms:customers).id;
  const v=Math.min(cap(src,dst),drawAmount(range));
  if(v>0)record("pay",src,dst,v,null);
 }
 const src=(rand()<.46?pick(bankIDs):pick(customers).id);
 const dst=pick(customers.filter(a=>a.id!==src)).id;
 const v=Math.min(cap(src,dst),drawAmount(range));
 const offered=isBank(src)?{...terms,bps:Math.max(bounds.rateLo*100,Math.min(bounds.rateHi*100,s.rateBp+300))}:terms;
 if(v>0&&!record("loan",src,dst,v,offered)){
  formed++;
  // Some borrowers spend their loan quickly; others keep the money for repayment.
  if(rand()<.55){
   const shop=pick(firms.filter(a=>a.id!==dst)).id;
   const spend=Math.min(cap(dst,shop),Math.min(range[1],Math.round(v*(.7+rand()*.7))));
   if(spend>0)record("pay",dst,shop,spend,null);
  }
 }
 info="第 "+s.tick+" 轮：结算到期债务，模拟消费和 "+formed+" 笔新贷款。";
 validate();refresh();
}
const q=id=>host?.querySelector("#nn-"+id), selected=id=>rec(id)?.name||"";
function opts(sel,hideCentral=false){return Object.keys(kinds).map(k=>'<optgroup label="'+kinds[k]+'">'+actors.filter(a=>a.kind===k&&(!hideCentral||a.id!=="CB")).map(a=>'<option value="'+a.id+'"'+(a.id===sel?' selected':'')+'>'+a.id+' · '+a.name+'</option>').join("")+'</optgroup>').join("");}
const point=(id)=>s.places[id];
function layout(){
 host.innerHTML='<h2>资金网络：把钱拖给下一个人</h2><p class="note">48 人 · 8 家公司 · 2 家商业银行 · 2 家非银机构 · 1 家央行。图与前三个实验分开记账。模拟逾期不等于现实中的失信判定。</p>'+
 '<div class="controls" id="nn-modes">'+Object.keys(modes).map(k=>'<button type="button" data-netmode="'+k+'">'+modes[k]+'</button>').join("")+
 '<button type="button" id="nn-step">跑一轮</button><button type="button" id="nn-auto">自动模拟</button><button type="button" id="nn-undo">撤回</button><button type="button" id="nn-reset">重置</button></div>'+
 '<details class="net-settings" open><summary>模拟设置</summary><div class="net-form">'+
 '<label>自动速度：<output id="nn-speedOut"></output><input type="range" id="nn-speed" aria-label="自动速度（轮/秒）" min="0.2" max="8" step="0.01" value="'+roundsPerSecond+'"></label>'+
 '<label>长按翻倍时间：<output id="nn-doubleOut"></output><input type="range" id="nn-double" aria-label="长按翻倍时间（毫秒）" min="150" max="2000" step="1" value="'+doublingMs+'"></label>'+
 '<label>随机金额分布<select id="nn-shape"><option value="uniform">均匀</option><option value="small">偏小额</option><option value="long">长尾（多数小额）</option></select></label></div>'+
 '<label class="net-toggle"><input type="checkbox" id="nn-credit"'+(overdraft?' checked':'')+'> 余额不足时，自动向开户行借差额</label>'+
 '<p class="note">开关适用于转账和对外出借，不替你自动借新还旧。银行仍有跨行结算限制，授信额度可在下方调整。</p></details>'+
 '<details class="net-settings"><summary>高级设置：各项上下限</summary><div class="net-form">'+
 '<label>随机金额最小<input inputmode="decimal" id="nn-min" value="'+distMin+'"></label><label>随机金额最大<input inputmode="decimal" id="nn-max" value="'+distMax+'"></label>'+
 boundMeta.map(([key,name,unit])=>'<label>'+name+'（'+unit+'）<input type="number" step="any" data-bound="'+key+'" value="'+bounds[key]+'"></label>').join("")+'</div>'+
 '<p class="note" id="nn-bound-note">自动金额按区间抽样，实际成交可能因余额或准备金不足而变小。调节边界不会改写旧贷款。</p></details>'+
 '<section class="card net-policy"><h3>央行控制台 <button type="button" id="nn-cbFocus">在图上选中央行</button></h3><div class="net-form">'+
 '<label>目标利率区间下沿<span><input type="range" id="nn-policyRate" aria-label="目标利率区间下沿" min="'+bounds.policyLo+'" max="'+bounds.policyHi+'" step="0.01" value="'+s.rateBp/100+'"> <output id="nn-policyOut"></output></span></label>'+
 '<label>交易对手<select id="nn-policyTarget">'+opts(policyTarget,true)+'</select></label>'+
 '<button type="button" id="nn-cbBuy">买债扩表</button><button type="button" id="nn-cbSell">卖债缩表</button></div>'+
 '<p class="note" id="nn-rates"></p><p class="note">买卖使用下方“金额”，也可选择拖拽模式。央行通过交易对手的银行处理非银交易。卖债是主动缩表示例，不是到期不续作。调整利率不直接改余额，只影响此模型的银行新贷报价。</p></section>'+
 '<p class="note" id="nn-help"></p><div class="net-legend">'+Object.keys(kinds).map(k=>'<span><i style="background:'+palette[k]+'"></i>'+kinds[k]+'</span>').join("")+'<span>金边：财富榜前 3 · 红圈：当前逾期</span><span class="net-bar-key"><b>青：资产</b> · <b>粉：负债</b>（对数刻度）</span></div>'+
 '<div class="net-wrap"><svg id="nn-map" viewBox="0 0 936 505" role="group" aria-label="可操作资金网络图">'+
 '<defs><pattern id="nn-grid" patternUnits="userSpaceOnUse" width="23" height="23"><path d="M 23 0 L 0 0 0 23" fill="none" stroke="#dde4da"/></pattern><marker id="nn-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L9,3 L0,6z" fill="#486758"/></marker></defs>'+
 '<rect width="936" height="505" fill="url(#nn-grid)"/><g id="nn-edges"></g><g id="nn-nodes">'+actors.map(a=>'<g role="button" tabindex="0" data-node="'+a.id+'" class="net-node" aria-label="'+kinds[a.kind]+' '+a.name+'"><circle class="ring" r="'+(a.kind==="person"?19:25)+'"/><circle class="disk" r="'+(a.kind==="person"?15:21)+'" style="fill:'+palette[a.kind]+'"/><text class="net-id" text-anchor="middle" y="-4">'+a.id+'</text><rect class="net-bar net-asset" x="-8" y="2" width="6" height="10" rx="1"/><rect class="net-bar net-liab" x="2" y="2" width="6" height="10" rx="1"/><text class="net-name" text-anchor="middle" y="'+(a.kind==="person"?31:37)+'">'+a.name+'</text><title></title></g>').join("")+
 '</g><path id="nn-gesture" class="net-gesture" marker-end="url(#nn-arrow)" visibility="hidden"/></svg></div>'+
 '<div id="nn-hold" class="status net-hold"></div>'+
 '<div class="net-form" aria-label="精确交易"><label>起点<select id="nn-from">'+opts(from)+'</select></label><label>终点<select id="nn-to">'+opts(to)+'</select></label><label>金额<input id="nn-input" inputmode="decimal" value="'+input+'"></label><label>一笔贷款利率 %<input id="nn-interest" inputmode="decimal" value="'+interest+'"></label><label>贷款期限（轮）<input id="nn-days" inputmode="numeric" value="'+days+'"></label><button type="button" id="nn-pay">确认转账</button><button type="button" id="nn-loan">确认借贷</button></div>'+
 '<p class="note"><strong>图上操作：</strong>央行买债时从央行拖向持债方，卖债时反向拖。银行流动性贷款仍可用借贷模式从央行拖到银行，再用转账模式反向归还。这种流动性贷款简化为手动归还、无息。</p>'+
 '<div class="tables net-panels"><section class="card"><h3>财富榜 · 简化净资产</h3><div id="nn-rich"></div><p class="note">余额 + 正常应收本金 − 欠本金。逾期应收在榜单按零估值，不代表核销。银行不参与排名。</p></section><section class="card"><h3>逾期债务</h3><div id="nn-late"></div><p class="note">本息不足时不扣款；以后每轮再尝试，可恢复为已付。</p></section><section class="card"><h3 id="nn-focus-title">账户明细</h3><div id="nn-focus"></div></section><section class="card"><h3>最近资金流</h3><div id="nn-events"></div></section></div>';
 svg=q("map");q("shape").value=distShape;q("policyTarget").value=policyTarget;host.addEventListener("click",click);host.addEventListener("input",change);host.addEventListener("change",change);
 svg.addEventListener("pointerdown",down);svg.addEventListener("pointermove",move);svg.addEventListener("pointerup",up);svg.addEventListener("pointercancel",stopGesture);window.addEventListener("keydown",keys);
 refresh();
}
function simpleRows(list){return list.length?list.map(([l,r])=>'<div class="row"><span>'+l+'</span><b>'+r+'</b></div>').join(""):'<p class="note">暂无记录</p>';}
const netStatus=l=>({open:"未到期",late:"逾期",paid:"已还"}[l.state]);
function path(src,dst){const a=point(src),b=point(dst),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
 const x=b.x-dx/d*23,y=b.y-dy/d*23;
 return "M"+a.x+","+a.y+" Q"+((a.x+x)/2+dy*.10)+","+((a.y+y)/2-dx*.10)+" "+x+","+y;
}
function drawEdges(){
 const active=s.events.filter(e=>e.type!=="逾期").slice(0,9);
 q("edges").innerHTML=bankIDs.map(b=>'<path d="'+path("CB",b)+'" class="net-policy-link"><title>央行准备金账户</title></path>').join("")+
 active.map((e,i)=>{
  const type=e.type.includes("债")?"policy":e.type.includes("放款")||e.type.includes("借款")?"credit":"";
  const chain=e.via?[e.src,e.via,e.dst]:[e.src,e.dst];
  return chain.slice(1).map((id,n)=>'<path d="'+path(chain[n],id)+'" class="net-edge '+type+'" opacity="'+Math.max(.15,.92-i*.095)+'" marker-end="url(#nn-arrow)"><title>'+e.type+' '+selected(e.src)+' → '+selected(e.dst)+' '+money(e.amt)+'</title></path>').join("");
 }).join("");
}
const pct=bp=>(bp/100).toFixed(2)+"%";
function settingsLabels(){
 q("speedOut").textContent=roundsPerSecond+" 轮/秒";q("doubleOut").textContent=doublingMs+" 毫秒";
 const set=(id,min,max,value)=>{const el=q(id);el.min=min;el.max=max;el.value=value;};
 set("speed",bounds.speedLo,bounds.speedHi,roundsPerSecond);
 set("double",bounds.holdLo,bounds.holdHi,doublingMs);
 set("policyRate",bounds.policyLo,bounds.policyHi,s.rateBp/100);
 q("policyOut").textContent=pct(s.rateBp)+"–"+pct(s.rateBp+25);
 q("rates").textContent="示例：ON RRP "+pct(s.rateBp)+" · IORB "+pct(s.rateBp+15)+" · SRP "+pct(s.rateBp+25)+" · 模拟银行新贷 "+pct(Math.max(bounds.rateLo*100,Math.min(bounds.rateHi*100,s.rateBp+300)))+"。";
}
function fixBound(e){
 const key=e.target.dataset.bound,meta=boundMeta.find(a=>a[0]===key);
 if(!meta)return;
 const low=/^(speed|hold|rate|term|policy)Lo$/.test(key), pair=low?key.replace(/Lo$/,"Hi"):key.replace(/Hi$/,"Lo");
 const v=Number(e.target.value), normalized=/^(hold|term)/.test(key)?Math.round(v):Math.round(v*100)/100;
 const minimum=/^(rate|policy)/.test(key)?0:/^(hold|term)/.test(key)?1:.01;
 if(!e.target.value||!Number.isFinite(v)||normalized<minimum||normalized>meta[4]||
   (pair!==key&&pair in bounds&&(low?normalized>bounds[pair]:normalized<bounds[pair]))){
  e.target.value=bounds[key];q("bound-note").textContent="没有应用：请确保数值有效、下限不高于上限。";return;
 }
 bounds[key]=normalized;e.target.value=normalized;
 roundsPerSecond=Math.min(bounds.speedHi,Math.max(bounds.speedLo,roundsPerSecond));
 doublingMs=Math.min(bounds.holdHi,Math.max(bounds.holdLo,doublingMs));
 s.rateBp=Math.min(Math.round(bounds.policyHi*100),Math.max(Math.round(bounds.policyLo*100),s.rateBp));
 if(timer)startAuto();q("bound-note").textContent="已应用。已有贷款不变。";refresh();
}
function refresh(){
 if(!host||!host.contains(svg))return;
 s.rateBp=Math.min(Math.round(bounds.policyHi*100),Math.max(Math.round(bounds.policyLo*100),s.rateBp));
 settingsLabels();
 metrics({deposits:deposits(),reserves:reserves(),fed:s.cbBonds+advances()});
 const totals=loanTotals();
 const sheets=Object.fromEntries(actors.map(a=>[a.id,balance(a.id,totals)]));
 const logMax=Math.log1p(Math.max(100,...Object.values(sheets).map(a=>Math.max(a.assets,a.liabilities)))/100);
 const barHeight=v=>v===0?0:Math.max(1,12*Math.log1p(v/100)/logMax);
 const overdue=s.loans.filter(l=>l.state==="late");
 const late=new Set(overdue.map(l=>l.dst));
 const rich=customers.map(a=>[a.id,worth(a.id,totals)]).sort((a,b)=>b[1]-a[1]).slice(0,5);
 for(const node of svg.querySelectorAll("[data-node]")){
  const id=node.dataset.node,p=point(id);node.setAttribute("transform","translate("+p.x+" "+p.y+")");
  node.classList.toggle("selected",id===from);node.classList.toggle("overdue",late.has(id));
  node.classList.toggle("wealth",rich.slice(0,3).some(r=>r[0]===id));
  const b=sheets[id];
  for(const [kind,v] of [["asset",b.assets],["liab",b.liabilities]]){const bar=node.querySelector(".net-"+kind), h=barHeight(v);bar.setAttribute("height",h);bar.setAttribute("y",13-h);}
  const title=selected(id)+" · 资产 "+money(b.assets)+" · 负债 "+money(b.liabilities);
  node.querySelector("title").textContent=title;node.setAttribute("aria-label",title);
  if(id==="CB")node.querySelector(".net-name").textContent="央行 · "+pct(s.rateBp)+"–"+pct(s.rateBp+25);
 }
 drawEdges();
 for(const b of q("modes").querySelectorAll("[data-netmode]"))b.setAttribute("aria-pressed",String(b.dataset.netmode===mode));
 q("help").textContent=mode==="move"?"直接拖动节点调整位置，交易不会发生。":(mode==="qe"?"从央行拖向持债者。":mode==="qt"?"从买债方拖向央行。":"")+"在起点长按，金额每 "+doublingMs+" 毫秒翻倍；拖到目标上松手。";
 q("hold").textContent=info||"第 "+s.tick+" 轮 · 选「自动模拟」观察资金和债务开始流动。";
 q("auto").textContent=timer?"暂停自动模拟":"自动模拟";q("undo").disabled=!undo.length;
 if(q("from").value!==from)q("from").value=from;if(q("to").value!==to)q("to").value=to;
 q("rich").innerHTML=simpleRows(rich.map(([id,v])=>{const d=v-initialSheets.pockets[id]-initialSheets.bonds[id];return [id+" "+selected(id),money(v)+(d?' <small class="net-change '+(d<0?'down':'')+'">('+(d>0?'+':'−')+money(Math.abs(d))+')</small>':"")];}));
 q("late").innerHTML=overdue.length?'<p><strong>'+late.size+' 个主体 / '+overdue.length+' 笔</strong></p>'+simpleRows(overdue.slice(0,6).map(l=>[selected(l.dst)+" 欠 "+selected(l.src),money(l.p+l.charge)])):'<p class="note">没有逾期。试试借钱后把存款花掉，再跑到还款日。</p>';
 q("focus-title").textContent=selected(from)+" · "+kinds[rec(from).kind];
 const sheet=sheets[from];
 q("focus").innerHTML=simpleRows([...sheet.lines.map(([k,v])=>[k,money(v)]),["资产合计",money(sheet.assets)],["负债合计",money(sheet.liabilities)],["账面净额",money(sheet.assets-sheet.liabilities)]])+
  (s.loans.some(l=>(l.dst===from||l.src===from)&&l.state!=="paid")?'<ul class="net-loans">'+s.loans.filter(l=>(l.dst===from||l.src===from)&&l.state!=="paid").slice(-8).reverse().map(l=>'<li>'+ (l.dst===from?'欠 '+selected(l.src):'应收 '+selected(l.dst))+' '+money(l.p+l.charge)+' · '+netStatus(l)+' · 第 '+l.due+' 轮'+(l.dst===from?' <button type="button" data-repay="'+l.id+'">还款</button>':'')+'</li>').join("")+'</ul>':'');
 q("events").innerHTML=simpleRows(s.events.slice(0,8).map(e=>["#"+e.tick+" "+e.type+" "+selected(e.src)+" → "+selected(e.dst),money(e.amt)]));
}
function stopAuto(){clearInterval(timer);timer=0;}
function startAuto(){stopAuto();timer=setInterval(advance,1000/roundsPerSecond); }
function click(e){
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.netmode){mode=b.dataset.netmode;info="";refresh();return;}
 switch(b.id){
 case "nn-step": advance();break;
 case "nn-auto": if(timer){stopAuto();refresh();}else{startAuto();advance();}break;
 case "nn-reset": stopAuto();seed=924753;s=start();undo=[];info="已重置资金网络。";refresh();break;
 case "nn-undo": if(undo.length){stopAuto();const prior=undo.pop();s=prior.s;seed=prior.seed;info="已撤回一步。";refresh();}break;
 case "nn-cbFocus":{
  from="CB";refresh();const node=svg.querySelector('[data-node="CB"]');
  node.scrollIntoView({block:"nearest",inline:"center"});node.focus({preventScroll:true});break;
 }
 case "nn-cbBuy": doManual("qe","CB",policyTarget,readValue(input));break;
 case "nn-cbSell": doManual("qt",policyTarget,"CB",readValue(input));break;
 case "nn-pay": doManual("pay",from,to,readValue(input));break;
 case "nn-loan": doManual("loan",from,to,readValue(input));break;
 default: if(b.dataset.repay){const loan=s.loans.find(l=>l.id===Number(b.dataset.repay));if(loan){
   const enough=rawCap(loan.dst,loan.src)>=loan.p+loan.charge&&(!isBank(loan.dst)||s.banks[loan.dst].equity>=loan.charge);
   if(enough){checkpoint();claimPay(loan);validate();}info=enough?"已归还本息。":"余额或准备金不足，未扣款。";refresh();
 }}
 }
}
function change(e){
 if(e.target.dataset.bound){if(e.type==="change")fixBound(e);return;}
 switch(e.target.id){
 case "nn-from":from=e.target.value;refresh();break;
 case "nn-to":to=e.target.value;refresh();break;
 case "nn-input":input=e.target.value.replace(/[^0-9.]/g,"");e.target.value=input;break;
 case "nn-interest":interest=e.target.value.replace(/[^0-9.]/g,"");e.target.value=interest;break;
 case "nn-days":days=e.target.value.replace(/\D/g,"");e.target.value=days;break;
 case "nn-speed":roundsPerSecond=Number(e.target.value);if(timer)startAuto();settingsLabels();break;
 case "nn-double":doublingMs=Number(e.target.value);refresh();break;
 case "nn-min":distMin=e.target.value.replace(/[^0-9.]/g,"");e.target.value=distMin;break;
 case "nn-max":distMax=e.target.value.replace(/[^0-9.]/g,"");e.target.value=distMax;break;
 case "nn-shape":distShape=e.target.value;break;
 case "nn-credit":overdraft=e.target.checked;break;
 case "nn-policyTarget":policyTarget=e.target.value;break;
 case "nn-policyRate":s.rateBp=Math.round(Number(e.target.value)*100);refresh();break;
 }
}
function pos(e){
 const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
 const xy=pt.matrixTransform(svg.getScreenCTM().inverse());return {x:xy.x,y:xy.y};
}
function target(p,src){
 let best=null,dist=27;for(const a of actors){
  if(a.id===src)continue;const c=point(a.id),d=Math.hypot(c.x-p.x,c.y-p.y);if(d<dist){dist=d;best=a.id;}
 }return best;
}
function updateDrag(t){
 if(!gesture||gesture.mode==="move")return;
 const g=gesture,p=g.p,dst=target(p,g.src),raw=amountAtHold(t-g.start);
 const effective=dst?Math.min(raw,policyCap(g.mode,g.src,dst)):raw;
 q("gesture").setAttribute("d","M"+point(g.src).x+","+point(g.src).y+" L"+p.x+","+p.y);
 q("gesture").removeAttribute("visibility");
 q("hold").textContent=selected(g.src)+" → "+(dst?selected(dst):"拖到目标")+" · "+money(effective)+(dst&&effective<raw?"（可用上限）":"")+(dst?" · 松手确认":"");
 raf=requestAnimationFrame(updateDrag);
}
function down(e){
 const node=e.target.closest("[data-node]");if(!node||gesture||e.button>0)return;
 e.preventDefault();stopAuto();from=node.dataset.node;refresh();
 const p=pos(e),prev={...point(from)};
 gesture={src:from,p,start:performance.now(),id:e.pointerId,mode,prev,offset:{x:prev.x-p.x,y:prev.y-p.y}};
 svg.setPointerCapture(e.pointerId);
 if(mode!=="move")raf=requestAnimationFrame(updateDrag);
}
function move(e){
 if(!gesture||e.pointerId!==gesture.id)return;
 const g=gesture,p=pos(e);g.p=p;
 if(g.mode==="move"){
  s.places[g.src]={x:Math.min(907,Math.max(29,p.x+g.offset.x)),y:Math.min(464,Math.max(29,p.y+g.offset.y))};
  svg.querySelector('[data-node="'+g.src+'"]').setAttribute("transform","translate("+point(g.src).x+" "+point(g.src).y+")");drawEdges();
 }
}
function stopGesture(){
 if(!gesture)return;
 const g=gesture;gesture=null;cancelAnimationFrame(raf);
 if(g.mode==="move")s.places[g.src]=g.prev;
 q("gesture")?.setAttribute("visibility","hidden");
 if(svg?.hasPointerCapture(g.id))svg.releasePointerCapture(g.id);
 refresh();
}
function up(e){
 if(!gesture||gesture.id!==e.pointerId)return;
 const g=gesture,p=pos(e);gesture=null;cancelAnimationFrame(raf);
 q("gesture").setAttribute("visibility","hidden");
 if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);
 if(g.mode==="move"){
  const final=point(g.src);if(final.x!==g.prev.x||final.y!==g.prev.y){s.places[g.src]=g.prev;checkpoint();s.places[g.src]=final;}
  refresh();return;
 }
 const dst=target(p,g.src),ms=performance.now()-g.start;
 if(!dst||ms<160){info="按住至少一小会儿，拖到另一个节点再松手。";refresh();return;}
 to=dst;const amt=Math.min(amountAtHold(ms),policyCap(g.mode,g.src,dst));
 if(!amt){info=mode==="qe"||mode==="qt"?"没有可成交金额；检查拖动方向、国债持仓和结算余额。":"起点余额或结算准备金不足。";refresh();return;}doManual(g.mode,g.src,dst,amt);
}
function keys(e){
 if(e.key==="Escape"&&gesture)stopGesture();
 const node=e.target.closest?.("[data-node]");
 if(node&&[" ","Enter"].includes(e.key)){e.preventDefault();from=node.dataset.node;refresh();}
}
return {mount(el,onMetrics){host=el;metrics=onMetrics;layout();},unmount(){if(!host)return;stopAuto();stopGesture();host.removeEventListener("click",click);host.removeEventListener("input",change);host.removeEventListener("change",change);window.removeEventListener("keydown",keys);host=null;svg=null;}};
})();
