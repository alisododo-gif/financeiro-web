import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {script} from './release/financeiro.mjs';import {launchRows} from './launch.mjs';import {shortcutsEndpoint} from './shortcuts.mjs';import {accessScript} from './release/access-ui.mjs';
const part=(from,to)=>{const i=script.indexOf(from),j=script.indexOf(to,i);assert.ok(i>=0&&j>i,from);return script.slice(i,j);};
function fixture({accounts=[{id:5}],repetir='nao',quantidade='12',editing=null}={}){
 const sent=[],fields={repetir:{value:repetir},quantidade:{value:quantidade}};
 const c=vm.createContext({accounts,editing,$:()=>({elements:{namedItem:n=>fields[n]}}),mutate:async x=>{sent.push(JSON.parse(JSON.stringify(x)));return {registro:{id:77}};}});
 vm.runInContext(part('async function defaultAccount()','const searchLabel='),c);return {sent,save:dados=>{c.dados=dados;return vm.runInContext('saveDue(dados)',c);}};
}
const dados={descricao:'Internet',valor:119.9,data:'2026-12-28'};
test('a new due item is saved as a pending boleto expense',async()=>{
 const f=fixture();await f.save(dados);assert.equal(f.sent.length,1);assert.equal(f.sent[0].acao,'lancar');
 const [row,...rest]=launchRows(f.sent[0].dados);assert.equal(rest.length,0);
 assert.deepEqual([row.descricao,row.valor,row.data,row.tipo,row.forma_pagamento,row.pago,row.conta_id],['Internet',119.9,'2026-12-28','Despesa','Boleto',false,5]);
});
test('a monthly due item repeats the full value and keeps month ends valid',async()=>{
 const f=fixture({repetir:'mensal',quantidade:'3'});await f.save({...dados,data:'2026-12-31'});
 const rows=launchRows(f.sent[0].dados);assert.deepEqual(rows.map(r=>r.data),['2026-12-31','2027-01-31','2027-02-28']);assert.ok(rows.every(r=>r.valor===119.9));
});
test('someone without an account gets a default one before the first due item',async()=>{
 const f=fixture({accounts:[]});await f.save(dados);assert.deepEqual(f.sent.map(x=>[x.tabela,x.acao]),[['contas','criar'],['movimentacoes','lancar']]);assert.equal(f.sent[1].dados.conta_id,77);
});
test('editing changes only the visible fields of that due item',async()=>{
 const f=fixture({editing:{id:9,_versao:'v'}});await f.save(dados);assert.deepEqual(f.sent,[{tabela:'movimentacoes',acao:'editar',id:9,versao:'v',dados}]);
});
test('each operation asks the database for the module that allows it',()=>{
 const c=vm.createContext({table:'vencimentos'});vm.runInContext(part('function moduleFor(','async function api('),c);
 const get=(table,x)=>{c.table=table;c.x=x;return vm.runInContext('moduleFor(x)',c);};
 assert.equal(get('vencimentos',{tabela:'movimentacoes',acao:'lancar'}),'novo_lancamento');
 assert.equal(get('vencimentos',{tabela:'movimentacoes',acao:'editar',dados:{pago:true}}),'vencimentos');
 assert.equal(get('vencimentos',{tabela:'movimentacoes',acao:'editar',dados}),'movimentacoes');
 assert.equal(get('vencimentos',{tabela:'movimentacoes',acao:'excluir'}),'movimentacoes');
 assert.equal(get('vencimentos',{tabela:'contas',acao:'listar'}),'vencimentos');assert.equal(get('vencimentos',{tabela:'contas',acao:'criar'}),'contas');
 assert.equal(get('clientes',{tabela:'contas',acao:'listar'}),'clientes');
});
test('shortcuts answer only for clients and due items; removed ones return an empty list',async()=>{
 const saved=globalThis.fetch,asked=[];globalThis.fetch=async(url,init)=>{asked.push(JSON.parse(init.body).p_recurso||String(url).split('/rpc/')[1]);return Response.json([{nome:'x'}]);};
 const get=(resource,headers={authorization:'Bearer fp_at_'+'a'.repeat(64)})=>shortcutsEndpoint(new Request('https://example.com/api/atalhos/'+resource,{headers}),{SUPABASE_BACKEND_KEY:'sb_secret_x'});
 try{
  for(const resource of ['clientes_cobrar_amanha','movimentacoes_hoje','faturas_vencendo_hoje']){const r=await get(resource);assert.equal(r.status,200);assert.equal((await r.json()).length,1);}
  for(const resource of ['usuarios','recebimentos_hoje']){const r=await get(resource);assert.equal(r.status,200);assert.deepEqual(await r.json(),[]);}
  assert.equal((await get('clientes_cobrar_amanha',{})).status,401);assert.equal((await get('outra')).status,404);
  assert.deepEqual(asked,['fp_cobrar_lista_v1','movimentacoes_hoje','faturas_vencendo_hoje']);
 }finally{globalThis.fetch=saved;}
});
test('blocking Vencimentos also blocks the permissions it relies on',()=>{
 const c=vm.createContext({});vm.runInContext(accessScript.slice(accessScript.indexOf('const dueModules='),accessScript.indexOf('const nav='))+accessScript.slice(accessScript.indexOf('function readFields('),accessScript.indexOf('async function loadAdmin(')),c);
 c.grid={querySelectorAll:()=>[{name:'vencimentos',value:'false'},{name:'clientes',value:'default'}]};
 assert.deepEqual({...vm.runInContext('readFields(grid)',c)},{vencimentos:false,novo_lancamento:false,movimentacoes:false,cartoes:false,contas:false});
});
