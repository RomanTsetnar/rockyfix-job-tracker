// Business logic of the Rockyfix Job Tracker, copied verbatim from index.html
// so it can be unit tested in Node. Keep the two in sync: tests/unit/sync.test.js checks it.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const money=n=>'$'+(Number(n)||0).toFixed(2).replace(/\.00$/,'');
const TYPES=['Rock chip','Star break','Combo break','Crack'];
const itemsOf=j=>Array.isArray(j.items)&&j.items.length?j.items:[{type:j.type||'Repair',length:j.length||'',spot:j.spot||''}];
function summary(j){const it=itemsOf(j);if(it.length===1){const i=it[0];return(i.type||'Repair')+(i.length?` · ${i.length} in`:'')}
  const n={};it.forEach(i=>{const t=i.type||'Repair';n[t]=(n[t]||0)+1});
  return it.length+' repairs: '+Object.entries(n).map(([t,c])=>c===1?t.toLowerCase():c+' '+t.toLowerCase()+'s').join(', ')}
const PAID=['Square (card)','Cash','Not paid yet','Insurance covers all'];
const num=v=>{const n=parseFloat(String(v??'').replace(/[^0-9.]/g,''));return isNaN(n)?0:n};
const hasTotal=j=>j.total!==''&&j.total!=null&&!isNaN(parseFloat(j.total));
const jTotal=j=>hasTotal(j)?+j.total:(+j.charge||0)+(+j.insAmt||0);
const insCovers=j=>j.paid==='Insurance covers all'||j.paid==='Insurance';
const insPending=j=>((+j.insAmt||0)>0||insCovers(j))&&j.insStatus!=='Check received';
const custUnpaid=j=>j.paid==='Not paid yet';
const insOwed=j=>(+j.insAmt||0)>0?+j.insAmt:insCovers(j)?jTotal(j):0;
const VW=[8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];
const tv=c=>/\d/.test(c)?+c:'ABCDEFGH'.includes(c)?'ABCDEFGH'.indexOf(c)+1:'JKLMN'.includes(c)?'JKLMN'.indexOf(c)+1:c==='P'?7:c==='R'?9:'STUVWXYZ'.includes(c)?'STUVWXYZ'.indexOf(c)+2:-1;
function vinCheck(v){v=norm(v);if(!v)return'';if(v.length!==17)return'VIN should be 17 characters (this one has '+v.length+').';if(/[IOQ]/.test(v))return'VINs never use I, O or Q. Check for 1 or 0.';let s=0;for(let i=0;i<17;i++){const t=tv(v[i]);if(t<0)return'Unexpected character in VIN.';s+=t*VW[i]}const c=s%11===10?'X':String(s%11);return c===v[8]?'':'Check digit doesn’t match. Double-check the VIN (older and non-US cars can differ).'}
function vinYear(v){v=norm(v);if(v.length!==17)return'';const i='ABCDEFGHJKLMNPRSTVWXY123456789'.indexOf(v[9]);if(i<0)return'';let y=1980+i;if(y+30<=new Date().getFullYear()+1)y+=30;return String(y)}
function tally(js,ivs=[]){let billed=0,coll=0,owed=0,card=0,cash=0,ins=0,reps=0,insR=0,insW=0,custOwed=0,dlr=0,dlrP=0,dlrO=0;
  for(const i of ivs){const o=invOwed(i);billed+=i.amt;dlr+=i.amt;coll+=i.amt-o;owed+=o;dlrP+=i.amt-o;dlrO+=o}
  for(const j of js){const t=jTotal(j),io=insOwed(j),cp=custUnpaid(j)?Math.max(0,t-io):(+j.charge||0);billed+=t;reps+=itemsOf(j).length;
    if(custUnpaid(j)){owed+=cp;custOwed+=cp}else{coll+=cp;if(j.paid==='Cash')cash+=cp;else card+=cp}
    if(io){ins+=io;if(insPending(j)){owed+=io;insW+=io}else{coll+=io;insR+=io}}}
  return{billed,coll,owed,card,cash,ins,reps,insR,insW,custOwed,dlr,dlrP,dlrO,invs:ivs.length,visits:js.length}}
// Dealer invoices (read from Square)
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const pd=s=>{const[y,m,d]=s.split('-');return new Date(+y,m-1,+d)};
const COUNTED=['UNPAID','SCHEDULED','PARTIALLY_PAID','PAID','PAYMENT_PENDING'];
const invName=r=>(r&&(r.company_name||[r.given_name,r.family_name].filter(Boolean).join(' ')))||'Unknown';
const locDate=iso=>iso?ymd(new Date(iso)):'';
function normInv(x){const pr=(x.payment_requests||[]);const amt=pr.reduce((s,p)=>s+((p.computed_amount_money||{}).amount||0),0)/100,paid=pr.reduce((s,p)=>s+((p.total_completed_amount_money||{}).amount||0),0)/100;
  const due=pr.map(p=>p.due_date).filter(Boolean).sort().pop()||'';
  return{id:x.id,num:x.invoice_number||'',name:invName(x.primary_recipient),title:(x.title||'').slice(0,140),amt,paid:x.status==='PAID'?amt:paid,status:x.status||'',date:x.sale_or_service_date||locDate(x.created_at),due,paidOn:x.status==='PAID'?locDate(x.updated_at):'',url:/^https:\/\/(app\.)?squareup\.com\//.test(x.public_url||'')?x.public_url:''}}
const invOwed=i=>Math.max(0,Math.round((i.amt-i.paid)*100)/100);
const invOverdue=i=>invOwed(i)>0&&i.due&&i.due<today();
const daysLate=i=>Math.round((pd(today())-pd(i.due))/864e5);
function paySum(d){const t=num(d.total),c=insCovers(d)?num(d.charge):num(d.charge),i=num(d.insAmt);if(!t&&!c&&!i)return'';
  const parts=[c?`Customer ${money(c)}`:'',i?`Insurance ${money(i)}`:''].filter(Boolean).join(' + ');
  if(!t)return`<div class="note okn">${parts||''} · Add the total price to check the math.</div>`;
  const diff=Math.round((t-c-i)*100)/100;
  return diff===0?`<div class="note okn">${parts} = ${money(t)} total ✓</div>`:`<div class="note">${parts||'Nothing entered'} = ${money(c+i)}, but the total is ${money(t)} (${diff>0?money(diff)+' not accounted for':money(-diff)+' too much'}).</div>`}

module.exports={esc,norm,money,TYPES,itemsOf,summary,PAID,num,hasTotal,jTotal,insCovers,insPending,custUnpaid,insOwed,vinCheck,vinYear,tally,paySum,today,ymd,pd,COUNTED,invName,locDate,normInv,invOwed,invOverdue,daysLate};
