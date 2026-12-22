import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {invoiceDueDate,invoiceState,dueRows,shiftMonth,invoiceDueOffset} from './monthly.mjs';
import {script} from './release/financeiro.mjs';import panel from './release/dashboard.mjs';
const card={id:20,nome_cartao:'Synthetic',dia_fechamento:25,dia_vencimento:5};
const item=(id,mes_fatura,valor)=>({id,cartao_id:20,tipo:'Despesa',forma_pagamento:'Cartão de Crédito',mes_fatura,valor,pago:false,data:'2026-10-10'});
const movements=[item(1,'10/2026',40),item(2,'11/2026',70)];
test('due date rolls to the next month only when it precedes closing',()=>{
 const due=(dia_fechamento,dia_vencimento,month)=>invoiceDueDate({dia_fechamento,dia_vencimento},month);
 assert.equal(due(25,5,'2026-10'),'2026-11-05');assert.equal(due(25,5,'2026-12'),'2027-01-05');assert.equal(due(10,20,'2026-10'),'2026-10-20');assert.equal(due(10,10,'2026-10'),'2026-10-10');assert.equal(due(31,30,'2027-01'),'2027-02-28');
});
test('due screen shows and pays the invoice due in the selected month',()=>{
 class El{constructor(t,x){this.tag=t;this.text=x;this.kids=[];}append(...k){this.kids.push(...k);}replaceChildren(...k){this.kids=k;}get all(){return [this,...this.kids.flatMap(k=>k.all)];}}
 const root=new El('div'),paid=[];
 const c=vm.createContext({cards:[card],rows:movements,periodFilter:{value:'2026-11'},searchInput:{value:''},stateFilter:{value:'pending'},node:(t,x)=>new El(t,x),button:(x,f)=>Object.assign(new El('button',x),{f}),money:String,$:()=>root,compactDueCards:g=>g,syncPager(){},changeDueInvoice:(...a)=>paid.push(a),filteredCount:0,dueRows,invoiceState,shiftMonth,invoiceDueOffset,invoiceDueDate});
 vm.runInContext(script.slice(script.indexOf('function displayDue(){'),script.indexOf('async function changeDueInvoice('))+';displayDue()',c);
 const text=root.all.map(e=>e.text);assert.ok(text.includes('Vencimento: 05/11/2026'));assert.ok(text.includes('40'));assert.ok(!text.includes('70'));
 root.all.find(e=>e.text==='Registrar pagamento').f();assert.equal(paid[0][1],'2026-10');
});
test('due API selects the invoice by its real due month',async()=>{
 const saved=globalThis.fetch;globalThis.fetch=async url=>Response.json(String(url).includes('/cartoes')?[card]:movements);
 try{const r=await panel.fetch(new Request('https://example.com/api/financeiro/vencimentos?ano=2026&mes=11'),{SUPABASE_BACKEND_KEY:'sb_secret_synthetic',PROD_API:{fetch:async()=>Response.json({id:1,usuario:'synthetic'})}});
  assert.equal(r.status,200);const body=await r.json();assert.equal(body.faturas.length,1);assert.deepEqual([body.faturas[0].competencia,body.faturas[0].vencimento,body.faturas[0].total],['10/2026','2026-11-05',40]);
 }finally{globalThis.fetch=saved;}
});
test('daily alert view matches the invoice actually due today',async()=>{
 const db=new PGlite();try{
 await db.exec(`CREATE TABLE usuarios(id int,usuario text,telegram_id bigint,telefone text);CREATE TABLE cartoes(id int,usuario_id int,nome_cartao text,dia_vencimento int,dia_fechamento int);CREATE TABLE movimentacoes(usuario_id int,cartao_id int,tipo text,forma_pagamento text,mes_fatura text,pago boolean);INSERT INTO usuarios VALUES(1,'synthetic',10,null);`);
 await db.exec(await fs.readFile(new URL('./schema/20261222_01_invoice_due_month.sql',import.meta.url),'utf8'));
 // Closing day 32 is synthetic: always after today's due day, including on the 31st.
 for(const [id,closing,months] of [[1,32,1],[2,32,0],[3,1,0],[4,1,1]])await db.query("WITH t AS(SELECT now() AT TIME ZONE 'America/Cuiaba' n),c AS(INSERT INTO cartoes SELECT $1::int,1,'c',extract(day FROM n)::int,$2::int FROM t) INSERT INTO movimentacoes SELECT 1,$1::int,'Despesa','Cartão de Crédito',to_char(date_trunc('month',n)-make_interval(months=>$3::int),'MM/YYYY'),false FROM t",[id,closing,months]);
 assert.deepEqual((await db.query('SELECT cartao_id FROM faturas_vencendo_hoje ORDER BY 1')).rows.map(r=>r.cartao_id),[1,3]);
 }finally{await db.close();}
});
