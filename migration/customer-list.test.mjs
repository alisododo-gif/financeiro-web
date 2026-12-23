import test from 'node:test';import assert from 'node:assert/strict';
import {customerList,dueLabel} from './monthly.mjs';
const today='2026-12-23',c=(id,nome,data_vencimento,status='Pendente',telefone='')=>({id,nome,data_vencimento,status,telefone});
const rows=[c(1,'Zé','2026-12-20'),c(2,'Ana','2027-02-01'),c(3,'Bia','2026-12-26'),c(4,'Cid',null),c(5,'Davi','2026-12-01','Pago'),c(6,'Eva','2026-12-23','Pendente','5565999990000')];
const ids=(q='',s='')=>customerList(rows,q,s,today).map(r=>r.id);
test('clients who need attention come first; paid ones last',()=>assert.deepEqual(ids(),[1,6,3,2,4,5]));
test('filters by situation, name without accents and phone',()=>{
 assert.deepEqual(ids('','late'),[1]);assert.deepEqual(ids('','soon'),[6,3]);assert.deepEqual(ids('','done'),[5]);assert.deepEqual(ids('','pending'),[1,6,3,2,4]);
 assert.deepEqual(ids('ze'),[1]);assert.deepEqual(ids('99999-0000'),[6]);
});
test('labels say when it is due',()=>{
 const t=(d,p=false)=>dueLabel(d,p,today);
 assert.deepEqual(t('2026-12-22'),['Vencido há 1 dia','late']);assert.deepEqual(t('2026-12-23'),['Vence hoje','soon']);assert.deepEqual(t('2026-12-24'),['Vence amanhã','soon']);assert.deepEqual(t('2026-12-26'),['Vence em 3 dias','soon']);assert.deepEqual(t('2027-01-01'),['Vence em 9 dias','']);assert.deepEqual(t('2026-12-01',true),['Pago','paid']);assert.deepEqual(t(null),['Sem data','']);
});
