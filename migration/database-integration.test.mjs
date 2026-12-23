import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {launchRows} from './launch.mjs';
import {restoreApplication} from '../tools/restore-application.mjs';
const root=new URL('../',import.meta.url);
async function database(){const db=new PGlite({extensions:{pgcrypto}});await db.exec("CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE SCHEMA extensions;CREATE EXTENSION pgcrypto WITH SCHEMA extensions;");return db;}
test('isolated PostgreSQL: migrations, exact writes, idempotency, permissions and complete restoration',async()=>{
 const db=await database();let target;
 try{
 const d=JSON.parse(await fs.readFile(new URL('test-fixtures/baseline-schema.json',root),'utf8'));
 d.routines=JSON.parse(await fs.readFile(new URL('test-fixtures/baseline-routines.json',root),'utf8')).map(x=>({definition:x.definition}));
 const baseline={format:'FinanceiroProDatabaseBackupV2',version:2,consistent:true,definition:d,tables:Object.fromEntries(d.tables.map(t=>[t.schema+'.'+t.name,[]])),counts:Object.fromEntries(d.tables.map(t=>[t.schema+'.'+t.name,0]))};
 await restoreApplication(db,baseline);await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public,financeiropro_operacoes TO service_role;');
 for(const name of ['20261120_03_sessions_validation.sql','20261120_04_owner_concurrency.sql','20261120_05_complete_backup.sql','20261120_06_delivery_status.sql','20261120_07_revoke_sessions.sql','20261120_08_delivery_visibility.sql','20261222_02_drop_unused_tables.sql','20261222_03_tv_keep_local_price.sql','20261223_01_billing_queue.sql','20261223_02_billing_same_link.sql','20261223_03_billing_last_place.sql','20261223_04_tv_remove_missing.sql','20261223_05_review_fixes.sql'])await db.exec(await fs.readFile(new URL('migration/schema/'+name,root),'utf8'));
 await db.exec("INSERT INTO public.usuarios(id,usuario,senha,status,is_admin,role) VALUES (1,'synthetic_admin',repeat('a',64),'ativo',true,'admin'),(2,'synthetic_user',repeat('b',64),'ativo',false,'user');INSERT INTO financeiropro_operacoes.access_settings(id,modules,contact) VALUES(true,'{\"contas\":true,\"novo_lancamento\":true,\"movimentacoes\":true,\"clientes\":true,\"cartoes\":true,\"visao_geral\":true,\"vencimentos\":true}','5565999990000');");
 const call=async(owner,key)=>db.query("select public.fp_financeiro_modulo_v1($1,'contas','criar',null,$2::jsonb,null,$3::uuid,'contas') result",[owner,JSON.stringify({nome:'Synthetic '+owner,saldo:0}),key]);
 const keys=Array.from({length:60},()=>crypto.randomUUID());await Promise.all(keys.map((key,i)=>call(i%2+1,key)));
 assert.equal((await db.query('select count(*)::int n from public.contas')).rows[0].n,60);
 await call(1,keys[0]);assert.equal((await db.query('select count(*)::int n from public.contas')).rows[0].n,60);
 assert.equal((await db.query("select jsonb_array_length(public.fp_financeiro_modulo_v1(1,'contas','listar',(select min(id) from public.contas where usuario_id=2),'{}',null,null,'contas')->'registros') n")).rows[0].n,0);
 const before=(await db.query('select session_version from public.usuarios where id=2')).rows[0].session_version;
 await db.exec("UPDATE public.usuarios SET senha=repeat('c',64) WHERE id=2");assert.equal(Number((await db.query('select session_version from public.usuarios where id=2')).rows[0].session_version),Number(before)+1);
 for(const gone of ['public.contas_receber','public.metas','public.orcamentos','public.recebimentos_hoje','financeiropro_operacoes.telegram_daily_alerts','financeiropro_operacoes.signup_limits'])assert.equal((await db.query('select to_regclass($1) t',[gone])).rows[0].t,null,gone);
 await assert.rejects(()=>db.query("select public.fp_financeiro_modulo_v1(1,'metas','listar',null,'{}',null,null,'visao_geral')"),/Recurso inv/);
 const snapshot=(await db.query('select public.fp_backup_snapshot_v2(1) snapshot')).rows[0].snapshot;
 assert.equal(snapshot.consistent,true);assert.ok(snapshot.definition.routines.some(r=>r.identity.includes('fp_sessions_revoke_v1')));assert.ok(Object.keys(snapshot.tables).includes('financeiropro_operacoes.access_settings'));
 await assert.rejects(()=>db.query('select public.fp_backup_snapshot_v2(2)'));
 await db.exec('SET ROLE anon');await assert.rejects(()=>db.query('select public.fp_backup_snapshot_v2(1)'));await db.exec('RESET ROLE');
 target=await database();const restored=await restoreApplication(target,snapshot);assert.ok(restored.records>=62);
 assert.equal((await target.query('select count(*)::int n from public.contas')).rows[0].n,60);
 assert.equal((await target.query('select count(*)::int n from financeiropro_operacoes.comandos')).rows[0].n,60);
 assert.equal((await target.query('select session_version from public.usuarios where id=2')).rows[0].session_version,Number(before)+1);
 assert.equal((await target.query("select has_function_privilege('anon','public.fp_backup_snapshot_v2(bigint)','execute') ok")).rows[0].ok,false);
 await assert.rejects(()=>restoreApplication(target,snapshot));
 // Vencimento criado pela tela: aparece na lista e no atalho, pode ser editado, pago e excluído.
 const account=(await target.query('select min(id)::int id from public.contas where usuario_id=2')).rows[0].id,today=(await target.query("select to_char(now() AT TIME ZONE 'America/Cuiaba','YYYY-MM-DD') d")).rows[0].d;
 const due=async(modulo,acao,id,dados,versao=null)=>(await target.query("select public.fp_financeiro_modulo_v1(2,'movimentacoes',$1,$2::bigint,$3::jsonb,$4,$5::uuid,$6) r",[acao,id,JSON.stringify(dados),versao,crypto.randomUUID(),modulo])).rows[0].r;
 const registros=launchRows({descricao:'Synthetic due',valor:50.25,data:today,tipo:'Despesa',categoria:'Outros',forma_pagamento:'Boleto',conta_id:account,cartao_id:null,tags:null,modalidade:'Único',quantidade:1});
 let row=(await due('novo_lancamento','criar_lote',null,{registros})).registros[0];
 const alerts=async()=>(await target.query('select descricao from public.movimentacoes_hoje where usuario_id=2')).rows.length;
 assert.equal(await alerts(),1);assert.equal((await due('vencimentos','listar',null,{periodo:today.slice(0,7)})).registros.length,1);
 row=(await due('movimentacoes','editar',row.id,{descricao:'Synthetic due 2',valor:60,data:today},row._versao)).registro;assert.equal(row.valor,60);assert.equal(row.conta_id,account);
 row=(await due('vencimentos','editar',row.id,{pago:true},row._versao)).registro;assert.equal(await alerts(),0);
 await due('movimentacoes','excluir',row.id,{},row._versao);assert.equal((await due('vencimentos','listar',null,{periodo:today.slice(0,7)})).registros.length,0);
 // Importação de TV: o valor alterado pelo usuário não muda; os demais seguem o painel.
 await target.exec("INSERT INTO financeiropro_operacoes.tv_integration_owner(id,usuario_id) VALUES(true,1) ON CONFLICT DO NOTHING");
 const tv=async valor=>(await target.query('select public.fp_clientes_tv_v1(1,$1::jsonb,true) r',[JSON.stringify(['t1','t2'].map(id=>({origem_id:id,nome:id,telefone:'',valor,data_vencimento:'2027-01-10',plano:null,situacao_origem:null})))])).rows[0].r;
 const prices=async()=>(await target.query("select valor::float v from public.clientes where usuario_id=1 order by referencia_tv->>'id'")).rows.map(x=>x.v);
 assert.equal((await tv(40)).novos,2);assert.equal((await tv(40)).inalterados,2);
 await target.exec("UPDATE public.clientes SET valor=35 WHERE usuario_id=1 AND referencia_tv->>'id'='t1'");
 await tv(40);assert.deepEqual(await prices(),[35,40]);await tv(50);assert.deepEqual(await prices(),[35,50]);await tv(35);await tv(60);assert.deepEqual(await prices(),[35,60]);
 // Sem preço de origem guardado (importados antigos), diferença conta como ajuste do usuário.
 await target.exec("UPDATE public.clientes SET referencia_tv=referencia_tv-'valor' WHERE usuario_id=1");await tv(70);assert.deepEqual(await prices(),[35,60]);
 // Quem saiu do painel é excluído com cópia; clientes manuais e de outros usuários ficam.
 await target.exec("INSERT INTO public.clientes(nome,telefone,valor,status,data_vencimento,usuario_id,referencia_tv) VALUES('Manual','',1,'Pendente','2027-01-10',1,NULL),('Outro dono','',1,'Pendente','2027-01-10',2,'{\"id\":\"t1\",\"origem\":\"painel.newbr.top\"}')");
 const drop=async(ids,aplicar,owner=1,regs=[])=>(await target.query('select public.fp_clientes_tv_v2($1,$2::jsonb,$3::text[],$4) r',[owner,JSON.stringify(regs),ids,aplicar])).rows[0].r,left=async()=>(await target.query('select count(*)::int n from public.clientes')).rows[0].n;
 await target.exec('SET ROLE service_role');
 assert.equal((await drop(['t1'],false)).excluidos,1);assert.equal(await left(),4);assert.equal((await drop(['t1','nada'],true)).excluidos,1);assert.equal(await left(),3);
 assert.equal((await target.query("select dados->>'nome' n from financeiropro_operacoes.clientes_tv_excluidos")).rows[0].n,'t1');assert.equal((await target.query("select count(*)::int n from public.clientes where nome in ('Manual','Outro dono')")).rows[0].n,2);
 await assert.rejects(()=>drop(['t1'],true,2),/propriet/);await assert.rejects(()=>drop([],true),/inv/);await target.exec('RESET ROLE');
 await target.exec("DELETE FROM public.clientes WHERE nome='Outro dono'");
 // Mudar módulos de quem está suspenso não reativa; liberar de propósito, sim.
 {const set=dados=>target.query("select public.fp_access_admin_v1(1,'usuario',2,$1::jsonb)",[JSON.stringify(dados)]),status=async()=>(await target.query('select status from public.usuarios where id=2')).rows[0].status;
 await target.exec("UPDATE public.usuarios SET status='inativo' WHERE id=2");await set({modules:{clientes:true}});assert.equal(await status(),'inativo');await set({mode:'licensed'});assert.equal(await status(),'ativo');}
 assert.equal((await target.query("select count(*)::int n from pg_proc where pronamespace='public'::regnamespace and prosrc like '%Sao_Paulo%'")).rows[0].n,0);assert.doesNotMatch((await target.query("select pg_get_viewdef('public.clientes_cobrar_amanha'::regclass) d")).rows[0].d,/Sao_Paulo/);
 // Fila de cobrança: uma falha não prende os outros, ninguém repete e telefone errado fica fora.
 const hash='a'.repeat(64);await target.query('INSERT INTO financeiropro_operacoes.shortcut_keys(usuario_id,token_hash) VALUES(2,$1)',[hash]);
 await target.exec("INSERT INTO public.clientes(nome,telefone,valor,status,data_vencimento,usuario_id) SELECT n,t,40,'Pendente',(now() AT TIME ZONE 'America/Cuiaba')::date+1,2 FROM (VALUES('Ana','65999990001'),('Bia','556599990002'),('Cid','55659990003'),('Davi','5565999990004')) v(n,t)");
 const lista=async(arg=hash)=>(await target.query('select public.fp_cobrar_lista_v1($1) r',[arg])).rows[0].r,nomes=async()=>(await lista()).map(x=>x.nome),enviada=async fone=>(await target.query('select public.fp_cobrar_enviada_v1($1,$2) r',[hash,fone])).rows[0].r.confirmado;
 await target.exec('SET ROLE service_role');
 assert.deepEqual(await lista(),[{nome:'Ana',telefone:'+5565999990001',valor:40},{nome:'Bia',telefone:'+556599990002',valor:40},{nome:'Davi',telefone:'+5565999990004',valor:40}]);
 assert.deepEqual(await nomes(),['Bia','Davi','Ana']);assert.equal(await enviada('+556599990002'),true);assert.equal(await enviada('+556599990002'),false);assert.equal(await enviada('123'),false);
 assert.deepEqual(await nomes(),['Ana','Davi']);assert.equal(await enviada('5565999990001'),true);
 assert.deepEqual((await target.query('select public.fp_cobrancas_v1(2) r')).rows[0].r.map(x=>x.situacao),['enviada','enviada','telefone','sem_confirmacao']);
 assert.deepEqual(await nomes(),['Davi']);assert.deepEqual(await nomes(),['Davi']);assert.equal(await enviada('65999990004'),true);assert.deepEqual(await nomes(),[]);
 // Quem falha sempre não passa na frente de quem já teve mais tentativas.
 await target.exec("UPDATE financeiropro_operacoes.cobrancas SET enviado_em=NULL,falhas=CASE WHEN cliente_id=(SELECT id FROM public.clientes WHERE nome='Davi') THEN 4 ELSE 0 END WHERE usuario_id=2");
 assert.deepEqual(await nomes(),['Bia','Davi','Ana']);assert.deepEqual(await nomes(),['Davi','Ana','Bia']);assert.deepEqual(await nomes(),['Ana','Bia','Davi']);
 await assert.rejects(()=>lista('b'.repeat(64)),/Acesso/);await target.exec('RESET ROLE;SET ROLE anon');await assert.rejects(()=>lista());await target.exec('RESET ROLE');
 await target.exec('DELETE FROM financeiropro_operacoes.shortcut_keys WHERE usuario_id=2');
 // A exclusão de usuário continua apagando só os dados dele.
 const preview=(await target.query("select public.fp_admin_excluir_usuario_v1(1,2,'synthetic_user',true,false,null) r")).rows[0].r;assert.equal(preview.contagens.contas,30);
 assert.equal((await target.query("select public.fp_admin_excluir_usuario_v1(1,2,'synthetic_user',true,true,$1) r",[preview.versao])).rows[0].r.excluido,true);
 assert.deepEqual((await target.query('select usuario_id::int u,count(*)::int n from public.contas group by 1')).rows,[{u:1,n:30}]);
 }finally{await db.close();if(target)await target.close();}
});
