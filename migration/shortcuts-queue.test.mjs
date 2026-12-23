import test from 'node:test';import assert from 'node:assert/strict';import {shortcutsEndpoint} from './shortcuts.mjs';
test('o mesmo link consulta e confirma as cobranças, sempre com o acesso do atalho',async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=async(url,init)=>{const name=String(url).split('/rpc/')[1];calls.push([name,JSON.parse(init.body)]);return Response.json(name==='fp_cobrar_enviada_v1'?{confirmado:true}:[]);};
 const call=(path,body,auth=true)=>shortcutsEndpoint(new Request('https://app.test/api/atalhos/'+path,{method:body===undefined?'GET':'POST',body,headers:auth?{authorization:'Bearer fp_at_'+'a'.repeat(64)}:{}}),{SUPABASE_BACKEND_KEY:'x'}),link='clientes_cobrar_amanha',sent=JSON.stringify({telefone:'+5565999990001'});
 try{
  assert.equal((await call(link,undefined,false)).status,401);assert.equal((await call(link,sent,false)).status,401);
  for(const body of ['','x','null','{}','{"telefone":""}','{"telefone":["1"]}'])assert.equal((await call(link,body)).status,400);
  assert.equal((await call('movimentacoes_hoje',sent)).status,405);assert.equal((await call('cobrar_proximo')).status,404);assert.equal(calls.length,0);
  assert.deepEqual(await(await call(link)).json(),[]);assert.deepEqual(await(await call(link,sent)).json(),{confirmado:true});await call('movimentacoes_hoje');
  assert.deepEqual(calls.map(c=>c[0]),['fp_cobrar_lista_v1','fp_cobrar_enviada_v1','fp_shortcut_read_v1']);assert.equal(calls[1][1].p_telefone,'+5565999990001');
 }finally{globalThis.fetch=original;}
});
test('a entrada do site aceita do iPhone somente a confirmação de cobrança',async()=>{
 const {default:entry}=await import('data:text/javascript;base64,'+Buffer.from((await import('node:fs')).readFileSync(new URL('./pages-dist/_worker.js',import.meta.url))).toString('base64'));
 let seen=0;const env={FINANCEIRO_APP:{fetch:async()=>{seen++;return new Response('ok');}}},post=async(path,headers={})=>(await entry.fetch(new Request('https://app.test'+path,{method:'POST',body:'{}',headers}),env)).status;
 assert.equal(await post('/api/atalhos/clientes_cobrar_amanha'),200);assert.equal(seen,1);
 assert.equal(await post('/api/atalhos/clientes_cobrar_amanha',{origin:'https://outro.test'}),403);assert.equal(await post('/api/atalhos/movimentacoes_hoje'),403);assert.equal(await post('/api/login'),403);assert.equal(await post('/api/clientes'),403);assert.equal(seen,1);
});
