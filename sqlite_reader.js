(function(global){
function SQLiteReader(arrayBuffer){
  this.buf = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  this.dv = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
  const header = this.bytesToString(0,16);
  if(header !== 'SQLite format 3\u0000') throw new Error('不是有效的 SQLite 数据库文件');
  let ps = this.u16(16); if(ps===1) ps=65536; this.pageSize=ps; this.usableSize=ps - (this.buf[20]||0);
  this.encoding = this.u32(56) || 1;
}
SQLiteReader.prototype.bytesToString=function(off,len){let s='';for(let i=0;i<len;i++)s+=String.fromCharCode(this.buf[off+i]);return s};
SQLiteReader.prototype.u16=function(off){return (this.buf[off]<<8)|this.buf[off+1]};
SQLiteReader.prototype.u32=function(off){return ((this.buf[off]<<24)>>>0)+(this.buf[off+1]<<16)+(this.buf[off+2]<<8)+this.buf[off+3]};
SQLiteReader.prototype.i64=function(off){let hi=this.u32(off), lo=this.u32(off+4); let n=BigInt(hi)*4294967296n+BigInt(lo); if(n>=9223372036854775808n)n-=18446744073709551616n; const num=Number(n); return Number.isSafeInteger(num)?num:n.toString()};
SQLiteReader.prototype.iBE=function(off,n){let v=0n; for(let i=0;i<n;i++) v=(v<<8n)+BigInt(this.buf[off+i]); const bits=BigInt(n*8); const sign=1n<<(bits-1n); if(v&sign) v-=1n<<bits; const num=Number(v); return Number.isSafeInteger(num)?num:v.toString()};
SQLiteReader.prototype.varint=function(off){let v=0n; for(let i=0;i<9;i++){const b=this.buf[off+i]; if(i===8){v=(v<<8n)+BigInt(b); return {value:this.bigToNum(v), length:9};} v=(v<<7n)+BigInt(b&0x7f); if(!(b&0x80)) return {value:this.bigToNum(v), length:i+1};} return {value:this.bigToNum(v), length:9};};
SQLiteReader.prototype.bigToNum=function(v){const n=Number(v); return Number.isSafeInteger(n)?n:v.toString()};
SQLiteReader.prototype.pageOffset=function(pg){return (pg-1)*this.pageSize};
SQLiteReader.prototype.pageHeaderOffset=function(pg){return this.pageOffset(pg)+(pg===1?100:0)};
SQLiteReader.prototype.readPayload=function(pg, cellLocalOff, payloadLen){
  const maxLocal=this.usableSize-35;
  let local=payloadLen;
  let overflowPtr=null;
  if(payloadLen>maxLocal){
    const minLocal=Math.floor(((this.usableSize-12)*32)/255)-23;
    local=minLocal + ((payloadLen-minLocal) % (this.usableSize-4));
    if(local>maxLocal) local=minLocal;
    overflowPtr=this.u32(cellLocalOff+local);
  }
  const out=new Uint8Array(payloadLen); let pos=0;
  out.set(this.buf.slice(cellLocalOff, cellLocalOff+Math.min(local,payloadLen)),0); pos+=Math.min(local,payloadLen);
  let next=overflowPtr;
  while(pos<payloadLen && next){
    const po=this.pageOffset(next); const nnext=this.u32(po); const take=Math.min(this.usableSize-4, payloadLen-pos);
    out.set(this.buf.slice(po+4, po+4+take), pos); pos+=take; next=nnext;
  }
  return out;
};
SQLiteReader.prototype.decodeText=function(bytes){
  if(this.encoding===2){return new TextDecoder('utf-16be').decode(bytes);} if(this.encoding===3){return new TextDecoder('utf-16le').decode(bytes);} return new TextDecoder('utf-8').decode(bytes);
};
SQLiteReader.prototype.parseRecord=function(payload){
  const b=payload; const savedBuf=this.buf, savedDv=this.dv; this.buf=b; this.dv=new DataView(b.buffer,b.byteOffset,b.byteLength);
  let hv=this.varint(0); let headerSize=Number(hv.value), off=hv.length; const serials=[];
  while(off<headerSize){const v=this.varint(off); serials.push(Number(v.value)); off+=v.length;}
  let dataOff=headerSize; const vals=[];
  for(const st of serials){let val=null; if(st===0) val=null; else if(st===1){val=this.iBE(dataOff,1);dataOff+=1;} else if(st===2){val=this.iBE(dataOff,2);dataOff+=2;} else if(st===3){val=this.iBE(dataOff,3);dataOff+=3;} else if(st===4){val=this.iBE(dataOff,4);dataOff+=4;} else if(st===5){val=this.iBE(dataOff,6);dataOff+=6;} else if(st===6){val=this.i64(dataOff);dataOff+=8;} else if(st===7){val=this.dv.getFloat64(dataOff,false);dataOff+=8;} else if(st===8){val=0;} else if(st===9){val=1;} else if(st>=12){const len=Math.floor((st-12)/2); const bytes=b.slice(dataOff,dataOff+len); dataOff+=len; val=(st%2===0)?bytes:this.decodeText(bytes);} vals.push(val);}
  this.buf=savedBuf; this.dv=savedDv; return vals;
};
SQLiteReader.prototype.readBtreeTable=function(rootPage){
  const rows=[]; const visit=(pg)=>{
    const ph=this.pageHeaderOffset(pg); const type=this.buf[ph]; const n=this.u16(ph+3); const cellPtrBase=ph+(type===0x05?12:8);
    if(type===0x0d){
      for(let i=0;i<n;i++){const co=this.pageOffset(pg)+this.u16(cellPtrBase+i*2); const pl=this.varint(co); const rowid=this.varint(co+pl.length); const payloadOff=co+pl.length+rowid.length; const payload=this.readPayload(pg,payloadOff,Number(pl.value)); rows.push({rowid:rowid.value, values:this.parseRecord(payload)});}
    } else if(type===0x05){
      for(let i=0;i<n;i++){const co=this.pageOffset(pg)+this.u16(cellPtrBase+i*2); const child=this.u32(co); visit(child);} const right=this.u32(ph+8); if(right) visit(right);
    } else { throw new Error('暂不支持的 SQLite 页面类型: '+type); }
  }; visit(rootPage); return rows;
};
function splitCols(s){const out=[];let cur='',q=null,depth=0;for(let i=0;i<s.length;i++){const ch=s[i],nx=s[i+1]; if(q){cur+=ch; if(ch===q){ if((q==='"'||q==="'")&&nx===q){cur+=nx;i++;} else q=null;} continue;} if(ch==='"'||ch==="'"||ch==='`'||ch==='['){q=ch==='['?']':ch; cur+=ch; continue;} if(ch==='('){depth++;cur+=ch;continue;} if(ch===')'){depth--;cur+=ch;continue;} if(ch===','&&depth===0){out.push(cur.trim());cur='';continue;} cur+=ch;} if(cur.trim())out.push(cur.trim());return out;}
function unquote(x){x=x.trim(); if((x[0]==='"'&&x[x.length-1]==='"')||(x[0]==='`'&&x[x.length-1]==='`')||(x[0]==='['&&x[x.length-1]===']')||(x[0]==="'"&&x[x.length-1]==="'")) return x.slice(1,-1).replace(/""/g,'"').replace(/''/g,"'"); return x;}
function columnNames(sql){const start=sql.indexOf('('); if(start<0)return[];let depth=0,end=-1;for(let i=start;i<sql.length;i++){if(sql[i]==='(')depth++; else if(sql[i]===')'){depth--; if(depth===0){end=i;break;}}} const body=sql.slice(start+1,end); const defs=splitCols(body); const bad=new Set(['CONSTRAINT','PRIMARY','FOREIGN','UNIQUE','CHECK','KEY']); const cols=[]; for(const d of defs){const m=d.trim().match(/^((?:"[^"]+")|(?:`[^`]+`)|(?:\[[^\]]+\])|(?:'[^']+')|[^\s]+)/); if(!m)continue; const name=unquote(m[1]); if(!bad.has(name.toUpperCase())) cols.push(name);} return cols;}
SQLiteReader.prototype.schema=function(){const rows=this.readBtreeTable(1).map(r=>r.values); const out={}; for(const vals of rows){const [type,name,tbl_name,rootpage,sql]=vals; if(type==='table' && name && !String(name).startsWith('sqlite_')) out[name]={name,rootpage:Number(rootpage),sql,columns:columnNames(sql)};} return out;};
SQLiteReader.prototype.table=function(name){const sc=this.schema()[name]; if(!sc)return[]; return this.readBtreeTable(sc.rootpage).map(r=>{const o={}; sc.columns.forEach((c,i)=>{o[c]=r.values[i];}); if(!('id' in o)) o.rowid=r.rowid; if(('id' in o) && (o.id===null || o.id===undefined)) o.id=r.rowid; return o;});};
function val(row,names,def=null){for(const n of names){if(row && Object.prototype.hasOwnProperty.call(row,n) && row[n]!==null && row[n]!==undefined) return row[n];} return def;}
function bool(x){ if(typeof x==='boolean') return x; if(x===null||x===undefined||x==='') return false; const t=String(x).trim().toLowerCase(); return ['1','true','yes','y','是','真'].includes(t); }
function numOrNull(x){ if(x===null||x===undefined||x==='') return null; const n=Number(x); return Number.isFinite(n)?n:null; }
function nowISO(){return new Date().toISOString().slice(0,19)}
function today(){return new Date().toISOString().slice(0,10)}
function convertWindowsDbArrayBufferToPwaJson(buffer, filename='qinghe.db'){
  const r=new SQLiteReader(buffer); const table=(name)=>{try{return r.table(name)}catch(e){return[]}};
  const books=table('books'); let book=books.find(b=>Number(b.is_current||0)===1)||books[0]||{id:1,name:'Windows导入账本',created_at:nowISO()}; const bookId=Number(book.id||1); const pwaBookId=bookId; const exportedAt=nowISO();
  let groupRows=table('account_groups'); if(!groupRows.length) groupRows=table('groups');
  // Only import groups that belong to the current Windows book. Older DBs may not have book_id on groups.
  if(groupRows.length){ groupRows = groupRows.filter(g=>val(g,['book_id','bookId'],bookId)==null || Number(val(g,['book_id','bookId'],bookId))===bookId); }
  const groups=[];
  if(groupRows.length){for(const g of groupRows){const gid=Number(g.id||groups.length+1); groups.push({id:gid,bookId:pwaBookId,name:val(g,['name','group_name'],'账户组'+gid),collapsed:bool(val(g,['collapsed','is_collapsed'],0)),createdAt:val(g,['created_at','createdAt'],exportedAt)});}}
  // If the Windows DB has no account_groups table, keep accounts ungrouped instead of inventing a group for every account.
  if(!groups.length) groups.push({id:1,bookId:pwaBookId,name:'默认账户组',collapsed:false,createdAt:exportedAt});
  const logs=table('account_balance_logs').filter(x=>Number(val(x,['book_id','bookId'],bookId))===bookId); const latest={}; for(const l of logs){const aid=val(l,['account_id','accountId']); const d=val(l,['log_date','logDate']); if(aid!=null&&d&&(!latest[aid]||String(d)>String(latest[aid]))) latest[aid]=d;}
  const groupIds=new Set(groups.map(g=>Number(g.id))); const accounts=[];
  for(const a of table('accounts')){
    if(Number(val(a,['book_id','bookId'],bookId))!==bookId) continue;
    // Keep real Windows group_id only. Null/empty group_id means ungrouped, not first group.
    let gid=numOrNull(val(a,['group_id','groupId'],null));
    if(gid!==null && !groupIds.has(gid)){
      groups.push({id:gid,bookId:pwaBookId,name:'账户组'+gid,collapsed:false,createdAt:exportedAt});
      groupIds.add(gid);
    }
    const aid=Number(a.id);
    const isDebt=bool(val(a,['is_debt','isDebt'],0));
    const isHidden=bool(val(a,['is_hidden','hidden','exclude_from_liquid','excludeFromLiquid'],0));
    const isArchived=bool(val(a,['is_archived','archived'],0));
    accounts.push({id:aid,bookId:pwaBookId,groupId:gid,name:val(a,['name'],'未命名账户'),type:val(a,['account_type','type'],'账户'),balance:Number(val(a,['current_balance','balance','initial_balance'],0)||0),nature:isDebt?'debt':'asset',hidden:isHidden,archived:isArchived,balanceDate:latest[aid]||today(),note:val(a,['note'],''),createdAt:val(a,['created_at','createdAt'],exportedAt),updatedAt:val(a,['updated_at','updatedAt'],exportedAt)});
  }
  const categories=[]; for(const c of table('categories')){ if(Number(val(c,['book_id','bookId'],bookId))!==bookId) continue; const name=val(c,['name'],'未命名分类'); categories.push({id:Number(c.id),bookId:pwaBookId,type:val(c,['type'],'支出'),name,parentId:val(c,['parent_id','parentId'],null),icon:val(c,['icon'],String(name).slice(0,1)||'类'),hidden:bool(val(c,['is_hidden','hidden'],0)),createdAt:exportedAt});}
  const bills=[]; for(const b of table('bills')){ if(Number(val(b,['book_id','bookId'],bookId))!==bookId) continue; const amount=Number(val(b,['actual_amount','amount'],0)||0); const parentId=val(b,['category_id','parentCategoryId'],null); const catId=val(b,['subcategory_id','categoryId'],null)||parentId; bills.push({id:Number(b.id),bookId:pwaBookId,type:val(b,['bill_type','type'],'支出'),amount,amountExpr:String(amount),date:val(b,['bill_date','date'],today()),fromAccountId:val(b,['from_account_id','fromAccountId'],null),toAccountId:val(b,['to_account_id','toAccountId'],null),parentCategoryId:parentId,categoryId:catId,note:val(b,['note'],''),counted:!!val(b,['is_counted','counted'],1),createdAt:val(b,['created_at','createdAt'],exportedAt),updatedAt:val(b,['updated_at','updatedAt'],exportedAt)});}
  const balanceLogs=[]; let logIndex=1; for(const l of logs){balanceLogs.push({id:Number(l.id||logIndex++),bookId:pwaBookId,accountId:Number(val(l,['account_id','accountId'],0)||0),logDate:val(l,['log_date','logDate'],today()),balance:Number(val(l,['balance'],0)||0),note:val(l,['note'],'Windows余额快照'),createdAt:val(l,['created_at','createdAt'],exportedAt),updatedAt:val(l,['updated_at','updatedAt'],exportedAt)});}
  return {app:'zhangdan-pwa',version:'2.8-import-distribution-fix',exportedAt,source:'windows-sqlite-browser',sourceFile:filename,books:[{id:pwaBookId,name:`${val(book,['name'],'Windows账本')} (DB import)`,createdAt:val(book,['created_at','createdAt'],exportedAt)}],groups,accounts,categories,bills,balanceLogs,drafts:[],settings:[],summary:{accounts:accounts.length,categories:categories.length,bills:bills.length,groups:groups.length,balanceLogs:balanceLogs.length}};
}
global.SQLiteReader=SQLiteReader; global.convertWindowsDbArrayBufferToPwaJson=convertWindowsDbArrayBufferToPwaJson;
})(typeof window!=='undefined'?window:globalThis);
