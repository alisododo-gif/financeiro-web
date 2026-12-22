import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {pathToFileURL} from 'node:url';
import {renderUI} from './build-ui.mjs';import {pagesWorkerSource} from './build-pages-static.mjs';import {fill} from './ui-fill.mjs';import vm from 'node:vm';import {experience} from './release/experience.mjs';import {parityScript} from './parity.mjs';import {panelScript} from './release/panel.mjs';import {navigation} from './release/navigation.mjs';
test('generated screens match the editable files (run "npm run ui" after editing migration/ui)',async()=>{
 for(const [name,content] of Object.entries(await renderUI()))assert.ok(await fs.readFile(new URL('./'+name,import.meta.url),'utf8')===content,name+' desatualizado: execute npm run ui');
});
test('Pages worker is a single self-contained file that serves the site',async()=>{
 const source=await pagesWorkerSource();assert.doesNotMatch(source,/^import /m);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fp-pages-'));try{
  const file=path.join(dir,'worker.mjs');await fs.writeFile(file,source);const worker=(await import(pathToFileURL(file))).default;
  for(const route of ['/site','/site/styles.css','/site/script.js']){const r=await worker.fetch(new Request('https://example.com'+route),{});assert.equal(r.status,200);assert.ok((await r.text()).length>100);}
 }finally{await fs.rm(dir,{recursive:true});}
});
test('missing, repeated or unfilled screen markers stop the build',()=>{
 assert.equal(fill('a/*@inserir:x*/b',{x:'$&'}),'a$&b');
 for(const source of ['a','/*@inserir:x*//*@inserir:x*/','/*@inserir:x*//*@inserir:y*/'])assert.throws(()=>fill(source,{x:'1'}));
});
test('simplified interface scripts are valid',()=>{for(const source of [experience,parityScript,panelScript,navigation])new vm.Script(source);});
test('menu group does not rewrite an unchanged hidden state (it would loop its own observer)',()=>{
 const start=experience.indexOf('const syncGroups='),body=experience.slice(start,experience.indexOf('new MutationObserver(syncGroups)',start));let writes=0,hidden=false;
 const more={get hidden(){return hidden;},set hidden(v){hidden=v;writes++;},querySelectorAll:()=>[{hidden:true}],querySelector:()=>null};
 vm.runInNewContext(body+'syncGroups();syncGroups();',{more});assert.equal(hidden,true);assert.equal(writes,1);
});
