import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {compareTV,tvBookmarklet} from './tv-reader.mjs';import {panelScript} from './release/panel.mjs';import {validateTVImport} from './tv-import.mjs';
const known=(id,valor,venc,extra={},painel)=>({id:1,nome:'Nome local',telefone:'65999990000',valor,data_vencimento:venc,referencia_tv:{id,usuario:'user'+id,plano:'Mensal',situacao:'Ativo',origem:'painel.newbr.top',...(painel?{valor:painel}:{})},...extra});
test('exclui só quem saiu do painel e só com leitura completa',()=>{
 const mine=['a','b','c','d'].map(id=>known(id,30,'2027-01-10',{},30)).concat({id:9,nome:'Manual',valor:1,data_vencimento:'2027-01-10',referencia_tv:null}),row=id=>[id,'x',30,'2027-01-10','Ativo'],full={v:1,total:3,lidos:3,filtro:false,fora:['c'],clientes:[row('a'),row('b')]};
 const r=compareTV(full,mine);assert.deepEqual(r.removed.map(c=>c.id),['d']);assert.equal(r.records.length,0);validateTVImport({registros:[],excluir:['d'],aplicar:true});
 for(const [extra,why]of [[{total:4},'incompleta'],[{total:0,lidos:4},'incompleta'],[{fora:undefined},'favorito'],[{filtro:true},'filtro']]){const x=compareTV({...full,...extra},mine);assert.equal(x.blocked,why);assert.deepEqual(x.removed,[]);}
 // Painel sem total reconhecido e favorito antigo (caso real): exclui, mas pede conferência do total.
 const real=compareTV({v:1,total:0,lidos:2,clientes:[row('a'),row('b')]},mine.filter(c=>c.referencia_tv?.id!=='c'));assert.deepEqual(real.removed.map(c=>c.id),['d']);assert.equal(real.askTotal,true);assert.equal(r.askTotal,false);
 const many=Array.from({length:12},(_,i)=>known('k'+i,30,'2027-01-10',{},30));assert.equal(compareTV({v:1,total:1,lidos:1,filtro:false,fora:[],clientes:[row('k1')]},many).blocked,'muitos');
 for(const bad of [{registros:[],excluir:[],aplicar:true},{registros:[],excluir:['x y'],aplicar:true},{registros:[],excluir:'d',aplicar:true}])assert.throws(()=>validateTVImport(bad));});
const payload=(clientes,total=clientes.length)=>({v:1,total,lidos:clientes.length,clientes});
test('favorito é código válido e não é alterado ao montar o painel',()=>{const code=decodeURIComponent(tvBookmarklet.slice(11));new vm.Script(code);assert.ok(panelScript.includes(JSON.stringify(tvBookmarklet)));assert.doesNotMatch(code,/cookie|localStorage|sessionStorage|password/i);new vm.Script(panelScript);});
test('compara, preserva dados locais e só envia o que mudou',()=>{
 const r=compareTV(payload([['a1','x',30,'2027-01-10','Ativo'],['a2','x',35,'2027-01-11','Ativo'],['a3','novo1',25,'2027-01-12',null]]),[known('a1',30,'2027-01-10',{},30),known('a2',30,'2026-12-11',{},30)]);
 assert.deepEqual(r.changes.map(c=>c.tipo),['mudou','novo']);assert.equal(r.records.length,2);assert.equal(r.records[0].nome,'usera2');assert.equal(r.records[0].plano,'Mensal');assert.equal(r.records[1].nome,'novo1');validateTVImport({registros:r.records,aplicar:true});});
test('avisa lista incompleta e recusa lista desconhecida ou inválida',()=>{
 assert.equal(compareTV(payload([['a1','x',30,'2027-01-10',null]],44),[]).incomplete,43);
 assert.throws(()=>compareTV(payload([['z','x',30,'2027-01-10',null]]),Array.from({length:10},(_,i)=>known('k'+i,1,'2027-01-01'))),/não bate/);
 for(const bad of [null,{v:2},{v:1,clientes:[]},{v:1,clientes:['x']}])assert.throws(()=>compareTV(bad,[]));});

test('mantém o valor alterado pelo usuário e segue o painel nos demais',()=>{
 const r=compareTV(payload([['a','x',40,'2027-02-10','Ativo'],['b','x',50,'2027-01-10','Ativo'],['c','x',50,'2027-01-10','Ativo']]),[known('a',35,'2027-01-10',{},40),known('b',40,'2027-01-10',{},40),known('c',35,'2027-01-10')]);
 assert.deepEqual(r.changes.map(c=>c.valor),[35,50]);assert.equal(r.kept,2);});
