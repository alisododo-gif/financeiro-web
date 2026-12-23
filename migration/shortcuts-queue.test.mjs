import test from 'node:test';import assert from 'node:assert/strict';import {shortcutsEndpoint} from './shortcuts.mjs';
test('fila de cobrança usa as funções certas e exige o acesso do atalho',async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=async(url,init)=>{calls.push([String(url).split('/rpc/')[1],JSON.parse(init.body)]);return Response.json(String(url).includes('enviada')?{confirmado:true}:[]);};
 const get=(path,auth)=>shortcutsEndpoint(new Request('https://app.test/api/atalhos/'+path,auth?{headers:{authorization:'Bearer fp_at_'+'a'.repeat(64)}}:{}),{SUPABASE_BACKEND_KEY:'x'});
 try{
  assert.equal((await get('cobrar_proximo')).status,401);assert.equal(calls.length,0);
  assert.deepEqual(await(await get('cobrar_proximo',true)).json(),[]);assert.deepEqual(await(await get('cobranca_enviada',true)).json(),{confirmado:true});await get('clientes_cobrar_amanha',true);
  assert.deepEqual(calls.map(c=>[c[0],Object.keys(c[1]).length]),[['fp_cobranca_proximo_v1',1],['fp_cobranca_enviada_v1',1],['fp_shortcut_read_v1',2]]);
  assert.equal((await get('constructor',true)).status,404);
 }finally{globalThis.fetch=original;}
});
