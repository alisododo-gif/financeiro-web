import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {compareTV,tvBookmarklet} from './tv-reader.mjs';import {panelScript} from './release/panel.mjs';import {validateTVImport} from './tv-import.mjs';
const known=(id,valor,venc,extra={},painel)=>({id:1,nome:'Nome local',telefone:'65999990000',valor,data_vencimento:venc,referencia_tv:{id,usuario:'user'+id,plano:'Mensal',situacao:'Ativo',origem:'painel.newbr.top',...(painel?{valor:painel}:{})},...extra});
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
