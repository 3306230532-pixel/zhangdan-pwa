const DB_NAME='zhangdan_pwa_mobile_v3';
const DB_VERSION=2;
const STORES=['books','settings','accounts','groups','categories','bills','drafts','balanceLogs'];
let db; let route='home'; let state={type:'支出',parentId:null,bookId:null,deferredPrompt:null};
const COLORS=['#16805b','#f0b84d','#3f8fd2','#d96969','#7c62d6','#23a6a6','#db8a42','#679436','#a35d9d','#2f7d99'];
const TYPES=['支出','收入','转账','更多'];
const MORE_TYPES=['借入','借出','还款','收款','报销','存钱'];
const EXPENSE_TYPES=['支出','借出','还款'];
const INCOME_TYPES=['收入','借入','收款','报销'];
const TRANSFER_TYPES=['转账','存钱'];
const $=(s,el=document)=>el.querySelector(s); const $$=(s,el=document)=>[...el.querySelectorAll(s)];
const today=()=>new Date().toISOString().slice(0,10); const ym=(d=new Date())=>d.toISOString().slice(0,7);
const uid=()=>Date.now()+Math.floor(Math.random()*1000000);
const fmt=n=>`¥ ${Number(n||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
function showToast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>t.classList.remove('show'),1800)}
function evalAmount(expr){expr=String(expr||'').replace(/，/g,'.').replace(/[^0-9+\-*/().]/g,''); if(!expr)return 0; try{const v=Function(`return (${expr})`)(); return Number.isFinite(v)?Math.round(v*100)/100:0}catch{return Number(expr)||0}}
function isExpense(t){return EXPENSE_TYPES.includes(t)} function isIncome(t){return INCOME_TYPES.includes(t)} function isTransfer(t){return TRANSFER_TYPES.includes(t)}
function moneyClass(v){return Number(v)>0?'money-pos':Number(v)<0?'money-neg':'money-zero'}
function bookId(){return state.bookId}

function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=e=>{const d=e.target.result; STORES.forEach(s=>{if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:'id'});});};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function store(name,mode='readonly'){return db.transaction(name,mode).objectStore(name)}
function all(name){return new Promise(res=>{const r=store(name).getAll();r.onsuccess=()=>res(r.result||[]);});}
function get(name,id){return new Promise(res=>{const r=store(name).get(id);r.onsuccess=()=>res(r.result);});}
function put(name,val){return new Promise((res,rej)=>{const r=store(name,'readwrite').put(val);r.onsuccess=()=>res(val);r.onerror=()=>rej(r.error);});}
function del(name,id){return new Promise(res=>{const r=store(name,'readwrite').delete(id);r.onsuccess=()=>res();});}
function clearStore(name){return new Promise(res=>{const r=store(name,'readwrite').clear();r.onsuccess=()=>res();});}
async function records(name){const arr=await all(name); if(['books','settings'].includes(name))return arr; return arr.filter(x=>x.bookId===bookId());}
async function setting(id,def=null){const v=await get('settings',id); return v?v.value:def}
async function setSetting(id,value){await put('settings',{id,value})}

async function seed(){
  let books=await all('books');
  if(!books.length){const b={id:uid(),name:'默认账本',createdAt:new Date().toISOString()}; await put('books',b); await setSetting('currentBookId',b.id); books=[b];}
  state.bookId=await setting('currentBookId',books[0].id); if(!books.find(b=>b.id===state.bookId)){state.bookId=books[0].id; await setSetting('currentBookId',state.bookId)}
  if((await records('categories')).length===0) await seedCategories(state.bookId);
  if((await records('groups')).length===0) await put('groups',{id:uid(),bookId:state.bookId,name:'默认账户组',collapsed:false,createdAt:new Date().toISOString()});
  if((await records('accounts')).length===0){const groups=await records('groups');const gid=groups[0]?.id||null; for(const a of [{name:'现金',type:'现金',balance:0},{name:'微信',type:'微信',balance:0},{name:'支付宝',type:'支付宝',balance:0},{name:'银行卡',type:'银行卡',balance:0}]) await put('accounts',{id:uid(),bookId:state.bookId,groupId:gid,nature:'asset',hidden:false,archived:false,balanceDate:today(),createdAt:new Date().toISOString(),...a});}
}
async function seedCategories(bid){
 const defs=[
 ['支出','餐饮',null,'餐'],['支出','早餐','餐饮','早'],['支出','午餐','餐饮','午'],['支出','晚餐','餐饮','晚'],['支出','奶茶咖啡','餐饮','饮'],['支出','聚餐','餐饮','聚'],
 ['支出','购物',null,'购'],['支出','服装','购物','衣'],['支出','日用品','购物','用'],['支出','数码','购物','数'],['支出','交通',null,'行'],['支出','打车','交通','车'],['支出','公交地铁','交通','铁'],['支出','加油停车','交通','油'],
 ['支出','住房',null,'房'],['支出','房租','住房','租'],['支出','水电燃气','住房','水'],['支出','物业','住房','物'],['支出','学习',null,'学'],['支出','课程资料','学习','课'],['支出','医疗',null,'医'],['支出','药品门诊','医疗','药'],['支出','人情',null,'礼'],['支出','红包礼金','人情','礼'],
 ['收入','工资',null,'工'],['收入','主业工资','工资','薪'],['收入','奖金',null,'奖'],['收入','副业',null,'副'],['收入','理财收益','副业','财'],['收入','其他收入',null,'收'],
 ['借入','借入',null,'借'],['借出','借出',null,'出'],['还款','还款',null,'还'],['收款','收款',null,'收'],['报销','报销',null,'报'],['存钱','存钱',null,'存'],['转账','账户转账',null,'转']];
 const parents={};
 for(const [type,name,parentName,icon] of defs.filter(x=>!x[2])){const id=uid(); parents[`${type}|${name}`]=id; await put('categories',{id,bookId:bid,type,name,parentId:null,icon,createdAt:new Date().toISOString()});}
 for(const [type,name,parentName,icon] of defs.filter(x=>x[2])){await put('categories',{id:uid(),bookId:bid,type,name,parentId:parents[`${type}|${parentName}`]||null,icon,createdAt:new Date().toISOString()});}
}

async function render(){const books=await all('books');const b=books.find(x=>x.id===bookId());$('#bookNameTop').textContent=b?.name||'账本';$$('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.route===route)); if(route==='home')return renderHome(); if(route==='add')return renderAdd(); if(route==='accounts')return renderAccounts(); if(route==='bills')return renderBills(); if(route==='settings')return renderSettings();}
function setRoute(r){route=r;render()}

function accountIcon(a){const t=(a.type||a.name||''); if(/微信/.test(t))return '微'; if(/支付宝/.test(t))return '支'; if(/信用|花呗|白条|负债/.test(t))return '债'; if(/现金/.test(t))return '¥'; if(/银行|卡/.test(t))return '卡'; return '账'}
function categoryTypeFor(base){if(base==='更多') return MORE_TYPES; return [base]}
async function accountMap(){const a=await records('accounts');return Object.fromEntries(a.map(x=>[x.id,x]))}
async function categoryMap(){const c=await records('categories');return Object.fromEntries(c.map(x=>[x.id,x]))}

async function getStats(){const bills=await records('bills');const accounts=await records('accounts');const m=ym();let expense=0,income=0; bills.filter(b=>String(b.date).startsWith(m)).forEach(b=>{if(isExpense(b.type))expense+=Number(b.amount||0); if(isIncome(b.type))income+=Number(b.amount||0);}); const visible=accounts.filter(a=>!a.hidden&&!a.archived); const asset=visible.filter(a=>Number(a.balance)>0).reduce((s,a)=>s+Number(a.balance||0),0); const debt=visible.filter(a=>Number(a.balance)<0||a.nature==='debt').reduce((s,a)=>s+Math.abs(Number(a.balance||0)),0); return {expense,income,balance:income-expense,asset,debt,net:asset-debt,bills,accounts}}
async function renderHome(){const s=await getStats();$('#page').innerHTML=`<section class="hero"><div class="hero-title">流动净资产</div><div class="hero-value">${fmt(s.net)}</div><div class="hero-meta">流动总资产 ${fmt(s.asset)} / 总负债 ${fmt(s.debt)}<br>本月收入 ${fmt(s.income)} / 本月支出 ${fmt(s.expense)}</div></section><div class="grid3"><div class="mini-card expense"><h4>本月支出</h4><strong>${fmt(s.expense)}</strong></div><div class="mini-card income"><h4>本月收入</h4><strong>${fmt(s.income)}</strong></div><div class="mini-card balance"><h4>月结余</h4><strong class="${moneyClass(s.balance)}">${fmt(s.balance)}</strong></div></div><div class="actions"><button class="quick" data-go="add">记一笔</button><button class="quick" data-go="accounts">资金账户</button><button class="quick" data-go="bills">账单明细</button></div><div class="section-title">资金分布 <small>已分组按组汇总，未分组按账户显示</small></div><div class="card" id="assetChart"></div><div class="section-title">本月支出结构</div><div class="card" id="expenseChart"></div><div class="section-title">最近账单</div><div class="list" id="recentHome"></div>`; $$('[data-go]').forEach(b=>b.onclick=()=>setRoute(b.dataset.go)); renderDonut($('#assetChart'),await accountDistribution()); renderDonut($('#expenseChart'),await categoryExpenseDistribution()); renderRecentHome();}
async function accountDistribution(){
  const accounts=await records('accounts'), groups=await records('groups');
  const names=Object.fromEntries(groups.map(g=>[g.id,g.name]));
  const items=[];
  const grouped={};
  accounts
    .filter(a=>!a.hidden&&!a.archived&&a.nature!=='debt'&&Number(a.balance)>0)
    .forEach(a=>{
      if(a.groupId){
        const key=String(a.groupId);
        grouped[key]=(grouped[key]||0)+Number(a.balance||0);
      }else{
        // 没有账户组的账户不要合并成“未分组”，首页资金分布直接显示各账户。
        items.push({name:a.name||'未分组账户',value:Number(a.balance||0)});
      }
    });
  Object.entries(grouped).forEach(([gid,value])=>items.push({name:names[gid]||('账户组'+gid),value}));
  const total=items.reduce((s,x)=>s+Number(x.value||0),0);
  return items.map(x=>({...x,total})).sort((a,b)=>b.value-a.value).slice(0,10);
}
async function categoryExpenseDistribution(month=ym()){const bills=(await records('bills')).filter(b=>String(b.date).startsWith(month)&&isExpense(b.type)); const cats=await categoryMap(); const sums={}; bills.forEach(b=>{const p=cats[b.parentCategoryId]||cats[b.categoryId]; const name=p?.name||b.type; sums[name]=(sums[name]||0)+Number(b.amount||0)}); const total=Object.values(sums).reduce((a,b)=>a+b,0); return Object.entries(sums).map(([name,value])=>({name,value,total})).sort((a,b)=>b.value-a.value).slice(0,8)}
async function renderRecentHome(){const bills=(await records('bills')).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id-a.id).slice(0,5); $('#recentHome').innerHTML=bills.length?await billItemsHTML(bills,true):'<div class="empty">暂无账单，先记一笔</div>'}
function renderDonut(el,data){if(!data.length){el.innerHTML='<div class="empty">暂无数据</div>';return} let start=0; const segs=data.map((d,i)=>{const deg=d.total?d.value/d.total*360:0; const s=`${COLORS[i%COLORS.length]} ${start}deg ${start+deg}deg`; start+=deg; return s}).join(','); el.innerHTML=`<div class="donut-wrap"><div class="donut" style="background:conic-gradient(${segs})" data-center="合计\A${fmt(data[0].total)}"></div></div><div class="legend">${data.map((d,i)=>`<div class="legend-item"><div class="legend-name"><span class="dot" style="background:${COLORS[i%COLORS.length]}"></span>${esc(d.name)}</div><div class="legend-val">${fmt(d.value)} · ${d.total?Math.round(d.value/d.total*100):0}%</div></div>`).join('')}</div>`}

async function renderAdd(){state.parentId=null; const drafts=await records('drafts'); const activeTab=MORE_TYPES.includes(state.type)?'更多':state.type; $('#page').innerHTML=`<div class="section-title">记一笔 <small>金额支持 20+30</small></div><div class="type-tabs">${TYPES.map(t=>`<button class="chip ${activeTab===t?'active':''}" data-type="${t}">${t}</button>`).join('')}</div><div id="moreTypes" class="row-wrap ${activeTab==='更多'?'':'hide'}">${MORE_TYPES.map(t=>`<button class="chip ${state.type===t?'active':''}" data-more="${t}">${t}</button>`).join('')}</div><div class="section-title">一级分类</div><div class="cat-grid" id="parentCats"></div><div class="section-title">二级分类</div><div class="sub-grid" id="subCats"></div>`; $$('[data-type]').forEach(b=>b.onclick=()=>{state.type=b.dataset.type;renderAdd()}); $$('[data-more]').forEach(b=>b.onclick=()=>{state.type=b.dataset.more;renderCategoryPick()}); await renderCategoryPick(drafts)}
async function renderCategoryPick(drafts=null){drafts=drafts||await records('drafts'); const cats=await records('categories'); const types=categoryTypeFor(state.type); const parents=cats.filter(c=>types.includes(c.type)&&!c.parentId); const pc=$('#parentCats'), sc=$('#subCats'); if(!pc||!sc)return; pc.innerHTML=parents.map(c=>`<button class="cat-btn ${state.parentId===c.id?'active':''}" data-parent="${c.id}"><span class="cat-icon">${esc(c.icon||c.name[0])}</span><b>${esc(c.name)}</b></button>`).join('')||'<div class="empty">暂无分类，可到设置里添加</div>'; sc.innerHTML=''; $$('[data-parent]').forEach(b=>b.onclick=()=>{state.parentId=Number(b.dataset.parent); renderSubs(drafts)}); if(parents.length){state.parentId=state.parentId||parents[0].id; $$('[data-parent]').forEach(x=>x.classList.toggle('active',Number(x.dataset.parent)===state.parentId)); renderSubs(drafts)}}
async function renderSubs(drafts){const cats=await records('categories'); const subs=cats.filter(c=>c.parentId===state.parentId); const list=subs.length?subs:[cats.find(c=>c.id===state.parentId)].filter(Boolean); const draftKeys=new Set(drafts.map(d=>d.id)); $('#subCats').innerHTML=list.map(c=>{const key=`draft_${bookId()}_${state.type}_${state.parentId}_${c.id}`;return `<button class="sub-btn ${draftKeys.has(key)?'has-draft':''}" data-sub="${c.id}">${esc(c.name)}</button>`}).join(''); $$('[data-sub]').forEach(b=>b.onclick=()=>openBillForm(state.type,state.parentId,Number(b.dataset.sub)))}
async function openBillForm(type,parentId,categoryId,id=null){const old=id?await get('bills',id):null; const accs=await records('accounts'); const cats=await categoryMap(); const key=`draft_${bookId()}_${type}_${parentId}_${categoryId}`; const draft=await get('drafts',key); const v=old||draft?.value||{}; const accountOptions=accs.map(a=>`<option value="${a.id}">${esc(a.name)}（${fmt(a.balance)}）</option>`).join(''); const transfer=isTransfer(type); const income=isIncome(type); const fromLabel=transfer?'付款账户':income?'收款账户':'付款账户'; const toField=transfer?`<div class="field"><label>收款账户</label><select id="toAccountId">${accountOptions}</select></div>`:''; openModal(id?'编辑账单':`${type} · ${cats[categoryId]?.name||''}`,`<form class="form" id="billForm"><div class="field"><label>金额</label><input id="amount" value="${esc(v.amountExpr||v.amount||'')}" inputmode="decimal" placeholder="例如 20+30"></div><div class="field"><label>${fromLabel}</label><select id="fromAccountId">${accountOptions}</select></div>${toField}<div class="field"><label>日期</label><input type="date" id="date" value="${esc(v.date||today())}"></div><div class="field"><label>备注</label><textarea id="note" placeholder="请输入备注，可不填">${esc(v.note||'')}</textarea></div><div class="row-wrap"><button type="button" class="secondary-btn" id="draftBtn">暂存</button><button type="button" class="primary-btn" id="saveBtn">保存</button><button type="button" class="primary-btn" id="saveAgainBtn">保存并再记</button>${draft&&!id?'<button type="button" class="warn-btn" id="clearDraftBtn">取消暂存</button>':''}</div></form>`,()=>{if(v.fromAccountId||v.accountId)$('#fromAccountId').value=v.fromAccountId||v.accountId; if(transfer&&(v.toAccountId))$('#toAccountId').value=v.toAccountId; $('#draftBtn').onclick=async()=>{await put('drafts',{id:key,bookId:bookId(),value:collectBillForm(type,parentId,categoryId)});showToast('已暂存');closeModal();renderAdd()}; $('#saveBtn').onclick=async()=>saveBillFromForm(type,parentId,categoryId,old,false); $('#saveAgainBtn').onclick=async()=>saveBillFromForm(type,parentId,categoryId,old,true); const c=$('#clearDraftBtn'); if(c)c.onclick=async()=>{await del('drafts',key);showToast('已取消暂存');closeModal();renderAdd()};});}
function collectBillForm(type,parentId,categoryId){const expr=$('#amount').value.trim(); return {bookId:bookId(),type,parentCategoryId:parentId,categoryId,amount:evalAmount(expr),amountExpr:expr,date:$('#date').value||today(),note:$('#note').value.trim(),fromAccountId:Number($('#fromAccountId').value)||0,toAccountId:$('#toAccountId')?Number($('#toAccountId').value)||0:0}}
async function saveBillFromForm(type,parentId,categoryId,old=null,again=false){const v=collectBillForm(type,parentId,categoryId); if(!v.amount||v.amount<=0){showToast('请输入金额');return} if(isTransfer(type)&&v.fromAccountId===v.toAccountId){showToast('付款和收款账户不能相同');return} const bill={...(old||{}),...v,id:old?.id||uid(),updatedAt:new Date().toISOString(),createdAt:old?.createdAt||new Date().toISOString()}; await put('bills',bill); await applyBillToAccounts(bill,old); await del('drafts',`draft_${bookId()}_${type}_${parentId}_${categoryId}`); showToast(old?'已修改':'已保存'); if(!again)closeModal(); if(route==='bills')renderBills(); else if(route==='home')renderHome(); else if(route==='add'&&again){$('#amount').value='';$('#note').value=''} else renderAdd()}
async function upsertBalanceLog(account, logDate=today(), note='PWA自动同步余额'){
  if(!account || !account.id) return;
  const logs=await records('balanceLogs');
  const same=logs.find(x=>String(x.accountId)===String(account.id) && String(x.logDate)===String(logDate));
  const obj={...(same||{}),id:same?.id||uid(),bookId:bookId(),accountId:account.id,logDate,balance:Math.round(Number(account.balance||0)*100)/100,note,updatedAt:new Date().toISOString(),createdAt:same?.createdAt||new Date().toISOString()};
  await put('balanceLogs',obj);
}
async function applyBillToAccounts(bill,old=null){
  const accs=await records('accounts'); const by=Object.fromEntries(accs.map(a=>[a.id,a])); const touched=new Set();
  function touch(id){if(id!==undefined&&id!==null&&by[id])touched.add(id)}
  function apply(b,reverse=false){const f=reverse?-1:1, amt=Number(b.amount||0); if(isTransfer(b.type)){if(by[b.fromAccountId]){by[b.fromAccountId].balance-=amt*f;touch(b.fromAccountId)} if(by[b.toAccountId]){by[b.toAccountId].balance+=amt*f;touch(b.toAccountId)}} else if(isExpense(b.type)){if(by[b.fromAccountId]){by[b.fromAccountId].balance-=amt*f;touch(b.fromAccountId)}} else if(isIncome(b.type)){const id=b.toAccountId||b.fromAccountId;if(by[id]){by[id].balance+=amt*f;touch(id)}}}
  if(old)apply(old,true); apply(bill,false);
  for(const id of touched){const a=by[id];a.balance=Math.round(Number(a.balance||0)*100)/100; a.balanceDate=today(); await put('accounts',a); await upsertBalanceLog(a,today(),'PWA记账后同步余额')}
}

async function renderAccounts(){const s=await getStats(); const accounts=await records('accounts'), groups=await records('groups'); $('#page').innerHTML=`<div class="section-title">资金账户 <span class="row-wrap"><button class="secondary-btn" id="trendBtn">资金余额趋势图</button></span></div><div class="grid3"><div class="mini-card"><h4>流动总资产</h4><strong>${fmt(s.asset)}</strong></div><div class="mini-card"><h4>总负债</h4><strong>${fmt(s.debt)}</strong></div><div class="mini-card"><h4>流动净资产</h4><strong>${fmt(s.net)}</strong></div></div><div class="row-wrap"><button class="primary-btn" id="addAcc">添加账户</button><button class="secondary-btn" id="addGrp">添加组别</button></div><div class="list" id="accList"></div>`; $('#addAcc').onclick=()=>openAccountForm(); $('#addGrp').onclick=()=>openGroupForm(); $('#trendBtn').onclick=()=>openTrendModal('account'); const list=$('#accList'); const grouped={}; accounts.forEach(a=>{(grouped[a.groupId||0] ||= []).push(a)}); for(const g of groups){const arr=grouped[g.id]||[]; const total=arr.filter(a=>!a.hidden&&!a.archived).reduce((s,a)=>s+Number(a.balance||0),0); list.insertAdjacentHTML('beforeend',`<div class="group-head row space"><span data-toggle-group="${g.id}">${g.collapsed?'▶':'▼'} ${esc(g.name)}（${arr.length}）</span><span>${fmt(total)}</span></div><div class="table-actions"><button class="secondary-btn" data-toggle-group="${g.id}">${g.collapsed?'展开':'收起'}</button><button class="secondary-btn" data-edit-group="${g.id}">编辑组</button><button class="danger-btn" data-del-group="${g.id}">删除组</button></div>`); if(!g.collapsed)arr.forEach(a=>list.insertAdjacentHTML('beforeend',accountRow(a,true))); delete grouped[g.id]} (grouped[0]||[]).forEach(a=>list.insertAdjacentHTML('beforeend',accountRow(a,false))); $$('[data-toggle-group]').forEach(b=>b.onclick=async()=>{const g=await get('groups',Number(b.dataset.toggleGroup));g.collapsed=!g.collapsed;await put('groups',g);renderAccounts()}); $$('[data-edit-group]').forEach(b=>b.onclick=()=>openGroupForm(Number(b.dataset.editGroup))); $$('[data-del-group]').forEach(b=>b.onclick=async()=>{if(confirm('删除组别后，组内账户会变为未分组，确认？')){const id=Number(b.dataset.delGroup); for(const a of accounts.filter(x=>x.groupId===id)){a.groupId=null; await put('accounts',a)} await del('groups',id); renderAccounts()}}); $$('[data-edit-account]').forEach(b=>b.onclick=()=>openAccountForm(Number(b.dataset.editAccount))); $$('[data-flow-account]').forEach(b=>b.onclick=()=>openAccountFlow(Number(b.dataset.flowAccount))); $$('[data-delete-account]').forEach(b=>b.onclick=async()=>{if(confirm('确认删除账户？相关历史账单仍保留，但账户名可能无法显示。')){await del('accounts',Number(b.dataset.deleteAccount));renderAccounts()}})}
function accountRow(a,indent){return `<div class="item ${indent?'indent':''}"><div class="row space"><div><div class="item-title"><span class="cat-icon" style="width:28px;height:28px;border-radius:10px;margin-right:7px">${accountIcon(a)}</span>${esc(a.name)}</div><div class="item-sub">${esc(a.type||'账户')} · ${esc(a.balanceDate||'')} ${a.hidden?' · 隐藏':''}${a.archived?' · 归档':''}${a.nature==='debt'?' · 负债账户':''}</div></div><div class="${moneyClass(a.balance)}">${fmt(a.balance)}</div></div><div class="table-actions"><button class="secondary-btn" data-flow-account="${a.id}">流水</button><button class="secondary-btn" data-edit-account="${a.id}">编辑</button><button class="danger-btn" data-delete-account="${a.id}">删除</button></div></div>`}
async function openAccountForm(id=null){const a=id?await get('accounts',id):{name:'',type:'银行卡',balance:0,balanceDate:today(),nature:'asset',groupId:null,hidden:false,archived:false}; const groups=await records('groups'); openModal(id?'编辑账户':'添加账户',`<form class="form"><div class="field"><label>账户名称</label><input id="accName" value="${esc(a.name)}"></div><div class="field"><label>账户类型</label><select id="accType">${['现金','微信','支付宝','银行卡','借记卡','信用卡','花呗','白条','理财','其他'].map(t=>`<option ${a.type===t?'selected':''}>${t}</option>`).join('')}</select></div><div class="field"><label>账户组</label><select id="accGroup"><option value="">未分组</option>${groups.map(g=>`<option value="${g.id}" ${a.groupId===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select></div><div class="grid2"><div class="field"><label>余额</label><input id="accBal" value="${esc(a.balance)}" inputmode="decimal"></div><div class="field"><label>余额日期</label><input id="accDate" type="date" value="${esc(a.balanceDate||today())}"></div></div><label class="checkbox-row"><input id="accHidden" type="checkbox" ${a.hidden?'checked':''}>隐藏资产，不计入流动净资产</label><label class="checkbox-row"><input id="accArchived" type="checkbox" ${a.archived?'checked':''}>归档账户</label><label class="checkbox-row"><input id="accDebt" type="checkbox" ${a.nature==='debt'?'checked':''}>负债账户</label><button type="button" class="primary-btn" id="saveAcc">保存</button></form>`,()=>{$('#saveAcc').onclick=async()=>{const obj={...(a||{}),id:id||uid(),bookId:bookId(),name:$('#accName').value.trim()||'未命名账户',type:$('#accType').value,groupId:$('#accGroup').value?Number($('#accGroup').value):null,balance:evalAmount($('#accBal').value),balanceDate:$('#accDate').value||today(),hidden:$('#accHidden').checked,archived:$('#accArchived').checked,nature:$('#accDebt').checked?'debt':'asset',updatedAt:new Date().toISOString(),createdAt:a.createdAt||new Date().toISOString()}; await put('accounts',obj); showToast('已保存'); closeModal(); renderAccounts()}})}
async function openGroupForm(id=null){const g=id?await get('groups',id):{name:'',collapsed:false}; openModal(id?'编辑组别':'添加组别',`<form class="form"><div class="field"><label>组别名称</label><input id="grpName" value="${esc(g.name)}"></div><button type="button" class="primary-btn" id="saveGrp">保存</button></form>`,()=>{$('#saveGrp').onclick=async()=>{await put('groups',{...(g||{}),id:id||uid(),bookId:bookId(),name:$('#grpName').value.trim()||'未命名组别',collapsed:!!g.collapsed,updatedAt:new Date().toISOString(),createdAt:g.createdAt||new Date().toISOString()});closeModal();renderAccounts()}})}
async function openAccountFlow(accountId){const acc=await get('accounts',accountId); const bills=(await records('bills')).filter(b=>b.fromAccountId===accountId||b.toAccountId===accountId).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id-a.id); openModal(`${acc?.name||'账户'}流水`,bills.length?await billItemsHTML(bills,false):'<div class="empty">暂无流水</div>',()=>bindBillActions())}

async function renderBills(){const now=new Date(); const accs=await records('accounts'); $('#page').innerHTML=`<div class="section-title">账单明细 <button class="secondary-btn" id="lineBtn">收支折线图</button></div><div class="month-bar"><select id="yearSel">${Array.from({length:7},(_,i)=>now.getFullYear()-3+i).map(y=>`<option ${y===now.getFullYear()?'selected':''}>${y}</option>`).join('')}</select><select id="monthSel">${Array.from({length:12},(_,i)=>i+1).map(m=>`<option value="${String(m).padStart(2,'0')}" ${m===now.getMonth()+1?'selected':''}>${m}月</option>`).join('')}</select><button class="secondary-btn" id="recentBtn">最近账单</button><button class="secondary-btn" id="exportMonth">导出本月JSON</button></div><div class="filter-row"><input id="billKw" placeholder="搜索备注/分类/账户"><select id="billType"><option value="">全部类型</option>${[...EXPENSE_TYPES,...INCOME_TYPES,...TRANSFER_TYPES].map(t=>`<option>${t}</option>`).join('')}</select><select id="billAcc"><option value="">全部账户</option>${accs.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></div><div id="billSummary"></div><div class="section-title">日历视图</div><div class="card" id="calendar"></div><div class="section-title">账单列表</div><div class="list" id="billList"></div>`; const refresh=()=>renderBillList(`${$('#yearSel').value}-${$('#monthSel').value}`); ['yearSel','monthSel','billKw','billType','billAcc'].forEach(id=>$('#'+id).oninput=refresh); $('#recentBtn').onclick=()=>openRecentBills(); $('#lineBtn').onclick=()=>openTrendModal('incomeExpense'); $('#exportMonth').onclick=()=>exportJSON(false,`${$('#yearSel').value}-${$('#monthSel').value}`); refresh()}
async function filteredBills(month){const cats=await categoryMap(), accs=await accountMap(); const kw=($('#billKw')?.value||'').trim(); const type=$('#billType')?.value||''; const acc=$('#billAcc')?.value||''; return (await records('bills')).filter(b=>String(b.date).startsWith(month)).filter(b=>!type||b.type===type).filter(b=>!acc||String(b.fromAccountId)===acc||String(b.toAccountId)===acc).filter(b=>{if(!kw)return true; const hay=[b.type,b.note,cats[b.categoryId]?.name,cats[b.parentCategoryId]?.name,accs[b.fromAccountId]?.name,accs[b.toAccountId]?.name].join(' '); return hay.includes(kw)}).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id-a.id)}
async function renderBillList(month){const bills=await filteredBills(month); const expense=bills.filter(b=>isExpense(b.type)).reduce((s,b)=>s+Number(b.amount||0),0), income=bills.filter(b=>isIncome(b.type)).reduce((s,b)=>s+Number(b.amount||0),0); $('#billSummary').innerHTML=`<div class="grid3"><div class="kpi"><span>支出</span><b class="money-neg">${fmt(expense)}</b></div><div class="kpi"><span>收入</span><b class="money-pos">${fmt(income)}</b></div><div class="kpi"><span>结余</span><b class="${moneyClass(income-expense)}">${fmt(income-expense)}</b></div></div>`; renderCalendar($('#calendar'),month,bills); $('#billList').innerHTML=bills.length?await billItemsHTML(bills,false):'<div class="empty">本月暂无账单</div>'; bindBillActions()}
async function billItemsHTML(bills,compact=false){const cats=await categoryMap(), accs=await accountMap(); return bills.map(b=>{const sign=isExpense(b.type)?'-':isIncome(b.type)?'+':''; const c=cats[b.categoryId]||cats[b.parentCategoryId]; const accName=isTransfer(b.type)?`${accs[b.fromAccountId]?.name||''} → ${accs[b.toAccountId]?.name||''}`:(accs[b.fromAccountId]?.name||accs[b.toAccountId]?.name||''); return `<div class="item"><div class="row space"><div><div class="item-title">${esc(b.type)} · ${esc(c?.name||'无分类')}</div><div class="item-sub">${esc(b.date)} · ${esc(accName)} ${b.note?'· '+esc(b.note):''}</div></div><div class="${isExpense(b.type)?'money-neg':isIncome(b.type)?'money-pos':'money-zero'}">${sign}${fmt(b.amount)}</div></div>${compact?'':`<div class="table-actions"><button class="secondary-btn" data-edit-bill="${b.id}">编辑</button><button class="danger-btn" data-del-bill="${b.id}">删除</button></div>`}</div>`}).join('')}
function bindBillActions(){ $$('[data-edit-bill]').forEach(btn=>btn.onclick=async()=>{const b=await get('bills',Number(btn.dataset.editBill)); openBillForm(b.type,b.parentCategoryId,b.categoryId,b.id)}); $$('[data-del-bill]').forEach(btn=>btn.onclick=async()=>{if(confirm('删除这条账单？账户余额会自动回退。')){const b=await get('bills',Number(btn.dataset.delBill)); await applyBillToAccounts({amount:0,type:'空'},b); await del('bills',b.id); if($('#billList')) renderBills(); else {closeModal(); render()}}})}
function renderCalendar(el,month,bills){
  if(!el) return;
  el.innerHTML='';
  const [y,m]=month.split('-').map(Number);
  const days=new Date(y,m,0).getDate();
  const first=new Date(y,m-1,1).getDay();
  const by={};
  bills.forEach(b=>{
    const d=Number(String(b.date).slice(-2));
    by[d] ||= {in:0,out:0};
    if(isExpense(b.type)) by[d].out += Number(b.amount||0);
    if(isIncome(b.type)) by[d].in += Number(b.amount||0);
  });

  const week=document.createElement('div');
  week.className='calendar-week';
  ['日','一','二','三','四','五','六'].forEach(day=>{
    const b=document.createElement('b');
    b.textContent=day;
    week.appendChild(b);
  });
  el.appendChild(week);

  const grid=document.createElement('div');
  grid.className='calendar-grid';
  for(let i=0;i<first;i++){
    const blank=document.createElement('div');
    blank.className='calendar-blank';
    grid.appendChild(blank);
  }
  for(let d=1; d<=days; d++){
    const cell=document.createElement('div');
    cell.className='calendar-cell';
    const title=document.createElement('b');
    title.textContent=String(d);
    cell.appendChild(title);
    const v=by[d];
    if(v){
      if(v.out){
        const out=document.createElement('div');
        out.className='small money-neg';
        out.textContent='-'+Math.round(v.out);
        cell.appendChild(out);
      }
      if(v.in){
        const inc=document.createElement('div');
        inc.className='small money-pos';
        inc.textContent='+'+Math.round(v.in);
        cell.appendChild(inc);
      }
    }
    grid.appendChild(cell);
  }
  el.appendChild(grid);
}
async function openRecentBills(){const bills=(await records('bills')).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id-a.id).slice(0,50); openModal('最近账单',bills.length?await billItemsHTML(bills,false):'<div class="empty">暂无账单</div>',()=>bindBillActions())}

function bucketKey(date,gran){if(gran==='year')return date.slice(0,4); if(gran==='day')return date; return date.slice(0,7)}
async function openTrendModal(kind){const accs=await records('accounts'), grps=await records('groups'); const now=new Date(); const start=new Date(now); start.setMonth(start.getMonth()-11); openModal(kind==='account'?'资金余额趋势图':'收支折线图',`<div class="form"><div class="grid2"><div class="field"><label>开始</label><input type="date" id="trendStart" value="${start.toISOString().slice(0,10)}"></div><div class="field"><label>结束</label><input type="date" id="trendEnd" value="${today()}"></div></div><div class="grid2"><div class="field"><label>粒度</label><select id="trendGran"><option value="month">按月</option><option value="day">按日</option><option value="year">按年</option></select></div>${kind==='account'?`<div class="field"><label>账户</label><select id="trendAcc"><option value="liquid">流动净资产</option><option value="all">全部账户</option>${grps.map(g=>`<option value="group_${g.id}">组别：${esc(g.name)}</option>`).join('')}${accs.map(a=>`<option value="acc_${a.id}">${esc(a.name)}</option>`).join('')}</select></div>`:''}</div><canvas id="trendCanvas" width="920" height="420"></canvas><div id="trendInfo" class="card small muted">点击或移动到数据点查看数值</div></div>`,()=>{const refresh=async()=>{const start=$('#trendStart').value,end=$('#trendEnd').value,gran=$('#trendGran').value; const data=kind==='account'?await accountTrendData(start,end,gran,$('#trendAcc').value):await incomeExpenseTrendData(start,end,gran); drawLineChart($('#trendCanvas'),data,$('#trendInfo'),kind)}; ['trendStart','trendEnd','trendGran','trendAcc'].forEach(id=>{const el=$('#'+id); if(el)el.onchange=refresh}); refresh()})}
async function incomeExpenseTrendData(start,end,gran){const bills=(await records('bills')).filter(b=>b.date>=start&&b.date<=end); const buckets={}; bills.forEach(b=>{const k=bucketKey(b.date,gran); buckets[k] ||= {label:k,income:0,expense:0,value:0}; if(isExpense(b.type))buckets[k].expense+=Number(b.amount||0); if(isIncome(b.type))buckets[k].income+=Number(b.amount||0); buckets[k].value=buckets[k].income-buckets[k].expense}); return Object.values(buckets).sort((a,b)=>a.label.localeCompare(b.label)).map(x=>({label:x.label,value:x.value,extra:`收入 ${fmt(x.income)} / 支出 ${fmt(x.expense)}`}))}

function parseLocalDate(s){const [y,m,d]=String(s).slice(0,10).split('-').map(Number);return new Date(y,(m||1)-1,d||1)}
function fmtDateObj(d){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`}
function endOfBucketDate(label,gran){
  if(gran==='year')return `${label}-12-31`;
  if(gran==='month'){const [y,m]=label.split('-').map(Number);return fmtDateObj(new Date(y,m,0));}
  return label;
}
function buildBucketLabels(start,end,gran){
  const out=[]; let d=parseLocalDate(start); const last=parseLocalDate(end);
  if(gran==='year'){d=new Date(d.getFullYear(),0,1); while(d<=last){out.push(String(d.getFullYear())); d=new Date(d.getFullYear()+1,0,1)}}
  else if(gran==='month'){d=new Date(d.getFullYear(),d.getMonth(),1); while(d<=last){out.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`); d=new Date(d.getFullYear(),d.getMonth()+1,1)}}
  else {while(d<=last){out.push(fmtDateObj(d)); d.setDate(d.getDate()+1)}}
  return out;
}
async function accountTrendData(start,end,gran,sel){
  const accs=await records('accounts');
  const include=a=>sel==='all'||(sel==='liquid'&&!a.hidden&&!a.archived)||(sel.startsWith('group_')&&a.groupId===Number(sel.slice(6)))||(sel.startsWith('acc_')&&a.id===Number(sel.slice(4)));
  const selected=accs.filter(include);
  const selectedIds=new Set(selected.map(a=>a.id));
  const labels=buildBucketLabels(start,end,gran);
  const logs=(await records('balanceLogs')).filter(l=>selectedIds.has(l.accountId)).sort((a,b)=>String(a.logDate).localeCompare(String(b.logDate)));

  // 优先使用 Windows 桌面版导入的 account_balance_logs。这样资金趋势图会按“每月余额快照”显示，和 exe 更一致。
  if(logs.length){
    const byAcc={};
    logs.forEach(l=>{(byAcc[l.accountId] ||= []).push(l)});
    return labels.map(label=>{
      const cutoff=endOfBucketDate(label,gran) > end ? end : endOfBucketDate(label,gran);
      let total=0, used=0;
      selected.forEach(a=>{
        const arr=byAcc[a.id]||[];
        let latest=null;
        for(const l of arr){if(String(l.logDate)<=cutoff)latest=l; else break;}
        if(latest){total+=Number(latest.balance||0); used++;}
        else {total+=Number(a.initialBalance||0);}
      });
      // 最后一期用当前账户余额兜底，避免记账后当前值与趋势图不一致。
      if(label===labels[labels.length-1]) total=selected.reduce((s,a)=>s+Number(a.balance||0),0);
      return {label,value:Math.round(total*100)/100,extra:`余额快照 ${used}/${selected.length}`};
    });
  }

  // 没有余额快照时，再用账单流水反推，并补齐空月份/空年份。
  const allBills=(await records('bills')).filter(b=>b.date<=end).sort((a,b)=>a.date.localeCompare(b.date));
  let current=selected.reduce((s,a)=>s+Number(a.balance||0),0);
  function delta(b){let d=0; if(isTransfer(b.type)){if(selectedIds.has(b.fromAccountId))d-=Number(b.amount||0); if(selectedIds.has(b.toAccountId))d+=Number(b.amount||0)} else if(isExpense(b.type)&&selectedIds.has(b.fromAccountId))d-=Number(b.amount||0); else if(isIncome(b.type)&&selectedIds.has(b.toAccountId||b.fromAccountId))d+=Number(b.amount||0); return d}
  const afterEnd=allBills.filter(b=>b.date>end).reduce((s,b)=>s+delta(b),0);
  current-=afterEnd;
  const bucketD={};
  allBills.filter(b=>b.date>=start&&b.date<=end).forEach(b=>{const k=bucketKey(b.date,gran);bucketD[k]=(bucketD[k]||0)+delta(b)});
  const totalInRange=Object.values(bucketD).reduce((a,b)=>a+b,0);
  let running=current-totalInRange;
  return labels.map(label=>{const d=bucketD[label]||0; running+=d; return {label,value:Math.round(running*100)/100,extra:`本期变化 ${fmt(d)}`}});
}
function drawLineChart(canvas,data,infoEl,kind){const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h); if(!data.length){ctx.fillStyle='#6b7f75';ctx.font='18px sans-serif';ctx.fillText('暂无数据',w/2-36,h/2);return} const vals=data.map(d=>Number(d.value||0)),min=Math.min(...vals),max=Math.max(...vals); let pad=(max-min)*0.2;if(pad===0)pad=Math.max(10,Math.abs(max)*0.2); const yMin=min-pad,yMax=max+pad; const L=70,R=42,T=28,B=64; const x=i=>L+(w-L-R)*((data.length===1 ? 0.5 : i/(data.length-1))); const y=v=>T+(h-T-B)*(1-(v-yMin)/(yMax-yMin)); ctx.strokeStyle='#dceee6';ctx.lineWidth=1;ctx.fillStyle='#6b7f75';ctx.font='12px sans-serif'; for(let i=0;i<5;i++){const yy=T+(h-T-B)*i/4;ctx.beginPath();ctx.moveTo(L,yy);ctx.lineTo(w-R,yy);ctx.stroke(); const val=yMax-(yMax-yMin)*i/4;ctx.fillText(Math.round(val).toLocaleString(),8,yy+4)} ctx.strokeStyle='#16805b';ctx.lineWidth=3;ctx.beginPath(); data.forEach((d,i)=>{if(i)ctx.lineTo(x(i),y(d.value));else ctx.moveTo(x(i),y(d.value))});ctx.stroke(); ctx.fillStyle='#16805b'; data.forEach((d,i)=>{ctx.beginPath();ctx.arc(x(i),y(d.value),5,0,Math.PI*2);ctx.fill()}); ctx.fillStyle='#315347';ctx.font='12px sans-serif'; const step=Math.max(1,Math.ceil(data.length/6)); data.forEach((d,i)=>{if(i%step===0||i===data.length-1){ctx.save();ctx.translate(Math.min(Math.max(x(i),L+18),w-R-8),h-32);ctx.rotate(-0.22);ctx.fillText(d.label,-20,0);ctx.restore()}}); function pick(e){const rect=canvas.getBoundingClientRect(); const px=(e.clientX-rect.left)*canvas.width/rect.width; let idx=0,dist=Infinity; data.forEach((d,i)=>{const dd=Math.abs(x(i)-px); if(dd<dist){dist=dd;idx=i}}); const d=data[idx]; infoEl.textContent=`${d.label}：${fmt(d.value)}　${d.extra||''}`} canvas.onpointermove=pick; canvas.onclick=pick}

function formatDateTime(v){
  if(!v)return '从未备份';
  try{return new Date(v).toLocaleString('zh-CN',{hour12:false})}catch{return String(v)}
}
async function buildExportData(allBooks=false,month=null){
  const obj={version:3,app:'zhangdan_pwa',exportedAt:new Date().toISOString(),allBooks,month,currentBookId:bookId()};
  for(const s of STORES){
    let arr=await all(s);
    if(!allBooks&&!['settings','books'].includes(s))arr=arr.filter(x=>x.bookId===bookId());
    if(month&&s==='bills')arr=arr.filter(x=>String(x.date).startsWith(month));
    obj[s]=arr;
  }
  return obj;
}
function downloadObject(obj,filename){
  const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),800);
}
async function exportJSON(allBooks=false,month=null,prefix='manual'){
  const obj=await buildExportData(allBooks,month);
  const filePrefix=prefix==='auto'?'zhangdan_auto_backup':'zhangdan_backup';
  downloadObject(obj,`${filePrefix}_${allBooks?'all':'book'}_${month||today()}.json`);
  const key=prefix==='auto'?'lastAutoBackupAt':'lastBackupAt';
  await setSetting(key,obj.exportedAt);
  showToast(prefix==='auto'?'已自动导出安全备份':'已导出备份');
  if(route==='settings')setTimeout(render,300);
}
async function autoBackupAll(reason='before_change', mode='download'){
  const obj=await buildExportData(true,null);
  obj.autoBackupReason=reason;
  await setSetting('lastAutoBackupAt',obj.exportedAt);
  await setSetting('lastAutoBackupMeta',{reason,mode,exportedAt:obj.exportedAt});
  // 导入 db/json 前不再自动下载文件，避免浏览器弹出“另存为”。
  // 浏览器不能静默写入用户文件夹，所以这里改为保存一份浏览器内部快照。
  if(mode==='silent'){
    await setSetting('lastAutoSnapshot',obj);
    showToast('已生成浏览器内安全快照');
    return;
  }
  downloadObject(obj,`zhangdan_auto_${reason}_${today()}.json`);
  showToast('已自动导出安全备份');
}

async function clearCurrentBookData(){
  if(!confirm('清空当前账本会删除该账本内的账户、分类、账单、暂存。操作前会自动导出一份全部数据备份。'))return;
  const code=prompt('为避免误操作，请输入：清空当前账本');
  if(code!=='清空当前账本'){showToast('已取消');return;}
  await autoBackupAll('before_clear_current_book');
  for(const s of ['accounts','groups','categories','bills','drafts','balanceLogs']){
    for(const x of await records(s))await del(s,x.id);
  }
  await seedCategories(bookId());
  await put('groups',{id:uid(),bookId:bookId(),name:'默认账户组',collapsed:false,createdAt:new Date().toISOString()});
  showToast('当前账本已清空');
  render();
}
async function clearAllLocalData(){
  if(!confirm('这会清空浏览器里保存的所有账本和设置。操作前会自动导出一份全部数据备份。'))return;
  const code=prompt('为避免误操作，请输入：清空全部数据');
  if(code!=='清空全部数据'){showToast('已取消');return;}
  await autoBackupAll('before_clear_all_data');
  for(const s of STORES)await clearStore(s);
  state.bookId=null;
  await seed();
  showToast('已清空并重建默认账本');
  render();
}

async function renderSettings(){
  const books=await all('books');
  const current=books.find(b=>b.id===bookId());
  const lastBackup=await setting('lastBackupAt',null);
  const lastAuto=await setting('lastAutoBackupAt',null);
  $('#page').innerHTML=`
    <div class="section-title">设置 <small>PWA V2.8 导入与资金分布修正版</small></div>
    <div class="stack">
      <div class="card safety-card">
        <b>数据安全中心</b>
        <p class="muted">PWA 数据保存在当前浏览器本地。清理浏览器缓存、换浏览器、重装系统都可能导致数据丢失，建议每次正式记账后导出备份。</p>
        <div class="grid2">
          <div class="kpi"><span>上次手动备份</span><b>${formatDateTime(lastBackup)}</b></div>
          <div class="kpi"><span>上次自动安全备份</span><b>${formatDateTime(lastAuto)}</b></div>
        </div>
        <div class="row-wrap" style="margin-top:12px">
          <button class="primary-btn" id="exportAll">一键导出全部数据</button>
          <button class="secondary-btn" id="exportCur">导出当前账本</button>
          <label class="secondary-btn" style="text-align:center">导入 JSON 备份<input id="importFile" type="file" accept="application/json" hidden></label>
        </div>
        <p class="muted small">导入 JSON/db 前只生成浏览器内部安全快照，不再弹出另存为窗口；清空或删除账本前仍会下载备份文件。</p>
      </div>
      <div class="card bridge-card">
        <b>Windows 数据互通</b>
        <p class="muted">现在可以在网页里直接选择 Windows 桌面版的 qinghe.db 或 books 文件夹里的其他 .db 文件导入，不需要再运行转换脚本。</p>
        <div class="row-wrap" style="margin-top:10px">
          <label class="primary-btn" style="text-align:center">直接导入 Windows db<input id="importDbFile" type="file" accept=".db,.sqlite,.sqlite3,application/octet-stream" hidden></label>
          <span class="muted small">多个账本请分别选择每个 db，导入方式都选“作为新账本导入”。</span>
        </div>
        <div class="grid2" style="margin-top:10px">
          <div class="kpi"><span>主账本</span><b>选择 qinghe.db</b></div>
          <div class="kpi"><span>第二账本</span><b>选择 books 里的 .db</b></div>
        </div>
        <p class="muted small">导入 db 前会先生成浏览器内部安全快照，不会弹出保存 JSON 窗口；导入后请到资金账户、账单明细、资金余额趋势图核对。</p>
      </div>
      <div class="card">
        <b>当前账本</b>
        <p class="muted">${esc(current?.name||'默认账本')}</p>
        <div class="row-wrap">
          <button class="primary-btn" id="bookManage">账本管理</button>
          <button class="secondary-btn" id="catManage">分类管理</button>
          <button class="warn-btn" id="demoBtn">补充示例数据</button>
        </div>
      </div>
      <div class="card danger-zone">
        <b>危险操作</b>
        <p class="muted">以下操作会删除数据，执行前会要求二次确认，并自动导出一份备份。</p>
        <div class="row-wrap">
          <button class="danger-btn" id="clearBtn">清空当前账本</button>
          <button class="danger-btn" id="clearAllBtn">清空全部本地数据</button>
        </div>
      </div>
    </div>`;
  $('#bookManage').onclick=openBookManager;
  $('#bookBtn').onclick=openBookManager;
  $('#catManage').onclick=openCategoryManager;
  $('#exportCur').onclick=()=>exportJSON(false);
  $('#exportAll').onclick=()=>exportJSON(true);
  $('#importFile').onchange=importJSON;
  const dbInput=$('#importDbFile'); if(dbInput) dbInput.onchange=importWindowsDB;
  $('#clearBtn').onclick=clearCurrentBookData;
  $('#clearAllBtn').onclick=clearAllLocalData;
  $('#demoBtn').onclick=async()=>{await addDemoData();showToast('已补充示例数据');render()};
}
async function openBookManager(){
  const books=await all('books');
  openModal('账本管理',`<div class="list">${books.map(b=>`<div class="item"><div class="row space"><div><div class="item-title">${b.id===bookId()?'✓ ':''}${esc(b.name)}</div><div class="item-sub">${esc(b.createdAt||'')}</div></div></div><div class="table-actions"><button class="secondary-btn" data-switch-book="${b.id}">切换</button><button class="secondary-btn" data-rename-book="${b.id}">重命名</button><button class="danger-btn" data-delete-book="${b.id}">删除</button></div></div>`).join('')}</div><div class="section-title">新增账本</div><div class="row"><input id="newBookName" placeholder="账本名称"><button class="primary-btn" id="addBookBtn">添加</button></div>`,()=>{
    $$('[data-switch-book]').forEach(x=>x.onclick=async()=>{state.bookId=Number(x.dataset.switchBook);await setSetting('currentBookId',state.bookId);await seed();closeModal();render()});
    $$('[data-rename-book]').forEach(x=>x.onclick=async()=>{const b=await get('books',Number(x.dataset.renameBook));const name=prompt('新的账本名称',b.name);if(name){b.name=name;await put('books',b);closeModal();openBookManager();render()}});
    $$('[data-delete-book]').forEach(x=>x.onclick=async()=>{
      const id=Number(x.dataset.deleteBook);
      const b=books.find(v=>v.id===id);
      if(id===bookId()){showToast('不能删除当前账本，请先切换');return}
      if(!b)return;
      if(!confirm(`确认删除账本「${b.name}」及其所有数据？删除前会自动下载全部数据备份。`))return;
      const code=prompt(`为避免误操作，请输入账本名称：${b.name}`);
      if(code!==b.name){showToast('已取消');return;}
      await autoBackupAll('before_delete_book');
      for(const s of ['accounts','groups','categories','bills','drafts','balanceLogs'])for(const r of (await all(s)).filter(v=>v.bookId===id))await del(s,r.id);
      await del('books',id);
      showToast('账本已删除');
      closeModal();
      openBookManager();
      if(route==='settings')render();
    });
    $('#addBookBtn').onclick=async()=>{const name=$('#newBookName').value.trim()||'新账本'; const b={id:uid(),name,createdAt:new Date().toISOString()}; await put('books',b); state.bookId=b.id; await setSetting('currentBookId',b.id); await seedCategories(b.id); await put('groups',{id:uid(),bookId:b.id,name:'默认账户组',collapsed:false,createdAt:new Date().toISOString()}); closeModal(); render()}
  })
}
function mappedId(map, oldVal){
  if(oldVal===null || oldVal===undefined || oldVal==='') return null;
  return map.get(String(oldVal)) || null;
}
function newMappedId(map, oldVal){
  const key=String(oldVal ?? uid());
  if(!map.has(key)) map.set(key, uid());
  return map.get(key);
}
async function importPwaData(data, sourceName='import'){
  await autoBackupAll('before_import','silent');
  const asNew=confirm('点“确定”：作为新账本导入；点“取消”：覆盖当前账本。覆盖前还会要求再次确认。');
  let bid=bookId();
  if(asNew){
    const b={id:uid(),name:(data.books?.[0]?.name||sourceName.replace(/\.(json|db|sqlite3?|sqlite)$/i,''))+' 导入',createdAt:new Date().toISOString()};
    await put('books',b); bid=b.id; state.bookId=bid; await setSetting('currentBookId',bid);
  } else {
    if(!confirm('确认覆盖当前账本？当前账本内的账户、分类、账单会被导入文件替换。'))return false;
    const code=prompt('为避免误操作，请输入：覆盖当前账本');
    if(code!=='覆盖当前账本'){showToast('已取消');return false;}
    for(const st of ['accounts','groups','categories','bills','drafts','balanceLogs'])for(const r of await records(st))await del(st,r.id);
  }
  const groupMap=new Map(), accountMap=new Map(), catMap=new Map(), billMap=new Map();
  for(const item of (data.groups||[])) groupMap.set(String(item.id), uid());
  for(const item of (data.accounts||[])) accountMap.set(String(item.id), uid());
  for(const item of (data.categories||[])) catMap.set(String(item.id), uid());
  for(const item of (data.bills||[])) billMap.set(String(item.id), uid());

  for(const item of (data.groups||[])){
    await put('groups',{...item,id:groupMap.get(String(item.id)),bookId:bid});
  }
  if(!(data.groups||[]).length){
    const gid=uid();
    await put('groups',{id:gid,bookId:bid,name:'默认账户组',collapsed:false,createdAt:new Date().toISOString()});
  }
  const existingGroups=(await all('groups')).filter(g=>g.bookId===bid);
  for(const item of (data.accounts||[])){
    // Preserve ungrouped accounts as ungrouped. Do not force null groupId into the first group.
    // This is important for Windows DB imports: only accounts with a real group_id should enter that group.
    await put('accounts',{...item,id:accountMap.get(String(item.id)),bookId:bid,groupId:mappedId(groupMap,item.groupId)});
  }
  for(const item of (data.categories||[])){
    await put('categories',{...item,id:catMap.get(String(item.id)),bookId:bid,parentId:mappedId(catMap,item.parentId)});
  }
  for(const item of (data.bills||[])){
    await put('bills',{...item,id:billMap.get(String(item.id)),bookId:bid,fromAccountId:mappedId(accountMap,item.fromAccountId),toAccountId:mappedId(accountMap,item.toAccountId),parentCategoryId:mappedId(catMap,item.parentCategoryId),categoryId:mappedId(catMap,item.categoryId)});
  }
  for(const item of (data.balanceLogs||[])){
    await put('balanceLogs',{...item,id:uid(),bookId:bid,accountId:mappedId(accountMap,item.accountId)});
  }
  for(const item of (data.drafts||[])){
    await put('drafts',{...item,id:uid(),bookId:bid});
  }
  if(!(await records('categories')).length)await seedCategories(bid);
  showToast('导入完成');
  render();
  return true;
}
async function importJSON(e){
  const f=e.target.files[0]; if(!f)return;
  try{
    const data=JSON.parse(await f.text());
    await importPwaData(data,f.name);
  }catch(err){alert('导入失败：'+err.message)}
  e.target.value='';
}
async function importWindowsDB(e){
  const f=e.target.files[0]; if(!f)return;
  try{
    if(typeof convertWindowsDbArrayBufferToPwaJson!=='function') throw new Error('SQLite 导入模块未加载，请刷新页面或使用 start_server.bat 打开。');
    showToast('正在读取 db 文件...');
    const buffer=await f.arrayBuffer();
    const data=convertWindowsDbArrayBufferToPwaJson(buffer,f.name);
    const msg=`已读取：${data.summary?.accounts||0} 个账户，${data.summary?.bills||0} 条账单，${data.summary?.balanceLogs||0} 条余额快照。是否继续导入？`;
    if(!confirm(msg)){e.target.value='';return;}
    await importPwaData(data,f.name);
  }catch(err){alert('DB 导入失败：'+err.message+'\n\n请确认选择的是 Windows 桌面版账单软件的 qinghe.db 或 books 里的 .db 文件。')}
  e.target.value='';
}
async function openCategoryManager(){const cats=await records('categories'); openModal('分类管理',`<div class="row-wrap"><button class="primary-btn" id="addCatParent">新增一级分类</button><button class="secondary-btn" id="addCatSub">新增二级分类</button></div><div class="list" style="margin-top:12px">${cats.filter(c=>!c.parentId).map(c=>`<div class="item"><div class="row space"><div><div class="item-title">${esc(c.type)} · ${esc(c.name)}</div><div class="item-sub">${cats.filter(x=>x.parentId===c.id).map(x=>esc(x.name)).join('、')||'无二级分类'}</div></div></div><div class="table-actions"><button class="secondary-btn" data-edit-cat="${c.id}">编辑</button><button class="danger-btn" data-del-cat="${c.id}">删除</button></div></div>`).join('')}</div>`,()=>{$('#addCatParent').onclick=()=>openCategoryForm(); $('#addCatSub').onclick=()=>openCategoryForm(null,true); $$('[data-edit-cat]').forEach(b=>b.onclick=()=>openCategoryForm(Number(b.dataset.editCat))); $$('[data-del-cat]').forEach(b=>b.onclick=async()=>{if(confirm('确认删除分类？下级分类也会删除。历史账单不删除。')){const id=Number(b.dataset.delCat); const allc=await records('categories'); for(const c of allc.filter(x=>x.id===id||x.parentId===id))await del('categories',c.id); closeModal(); openCategoryManager()}})})}
async function openCategoryForm(id=null,sub=false){const cats=await records('categories'); const c=id?await get('categories',id):{type:'支出',name:'',icon:'',parentId:null}; const parents=cats.filter(x=>!x.parentId); openModal(id?'编辑分类':(sub?'新增二级分类':'新增一级分类'),`<form class="form"><div class="field"><label>类型</label><select id="catType">${[...EXPENSE_TYPES,...INCOME_TYPES,...TRANSFER_TYPES].map(t=>`<option ${c.type===t?'selected':''}>${t}</option>`).join('')}</select></div><div class="field"><label>上级分类</label><select id="catParent"><option value="">一级分类</option>${parents.map(p=>`<option value="${p.id}" ${c.parentId===p.id?'selected':''}>${esc(p.type)} · ${esc(p.name)}</option>`).join('')}</select></div><div class="field"><label>分类名称</label><input id="catName" value="${esc(c.name)}"></div><div class="field"><label>图标文字</label><input id="catIcon" maxlength="2" value="${esc(c.icon||'')}"></div><button type="button" class="primary-btn" id="saveCat">保存</button></form>`,()=>{if(sub)$('#catParent').value=parents[0]?.id||''; $('#saveCat').onclick=async()=>{await put('categories',{...(c||{}),id:id||uid(),bookId:bookId(),type:$('#catType').value,parentId:$('#catParent').value?Number($('#catParent').value):null,name:$('#catName').value.trim()||'未命名',icon:$('#catIcon').value.trim()||($('#catName').value.trim()[0]||'类'),updatedAt:new Date().toISOString(),createdAt:c.createdAt||new Date().toISOString()}); closeModal(); openCategoryManager()}})}
async function addDemoData(){const accs=await records('accounts'); if(!accs.length)return; const a=accs[0], b=accs[1]||accs[0]; const cats=await records('categories'); const expense=cats.find(c=>c.type==='支出'&&c.parentId), income=cats.find(c=>c.type==='收入'&&c.parentId)||cats.find(c=>c.type==='收入'); const bills=[{type:'支出',amount:28,date:today(),note:'午餐',fromAccountId:a.id,parentCategoryId:expense?.parentId,categoryId:expense?.id},{type:'收入',amount:300,date:today(),note:'示例收入',fromAccountId:b.id,toAccountId:b.id,parentCategoryId:income?.parentId||income?.id,categoryId:income?.id}]; for(const x of bills){const bill={id:uid(),bookId:bookId(),amountExpr:String(x.amount),createdAt:new Date().toISOString(),...x}; await put('bills',bill); await applyBillToAccounts(bill)}}

function openModal(title,body,onReady){const root=$('#modalRoot');root.innerHTML=`<div class="modal-backdrop"><div class="modal"><div class="modal-head"><div class="modal-title">${esc(title)}</div><button class="x" id="closeModal">×</button></div>${body}</div></div>`; $('#closeModal').onclick=closeModal; $('.modal-backdrop').onclick=e=>{if(e.target.classList.contains('modal-backdrop'))closeModal()}; if(onReady)onReady($('.modal'))}
function closeModal(){$('#modalRoot').innerHTML=''}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();state.deferredPrompt=e;const b=$('#installBtn');b.hidden=false;b.onclick=async()=>{b.hidden=true;state.deferredPrompt.prompt();await state.deferredPrompt.userChoice;state.deferredPrompt=null}});
$('#bookBtn').onclick=openBookManager; $$('.nav-item').forEach(b=>b.onclick=()=>setRoute(b.dataset.route));
if('serviceWorker' in navigator && location.protocol!=='file:') navigator.serviceWorker.register('./sw.js?v=3.0').catch(()=>{});
(async()=>{db=await openDB(); await seed(); render();})();
