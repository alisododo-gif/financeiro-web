import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {pathToFileURL} from 'node:url';
import {renderUI} from './build-ui.mjs';import {pagesWorkerSource} from './build-pages-static.mjs';import {fill} from './ui-fill.mjs';import vm from 'node:vm';import {experience} from './release/experience.mjs';import {panelScript} from './release/panel.mjs';import {navigation} from './release/navigation.mjs';import {mobileAppScript} from './mobile-app.mjs';import {appHTML} from './ui-gerado.mjs';
test('generated screens match the editable files (run "npm run ui" after editing migration/ui)',async()=>{
 for(const [name,content] of Object.entries(await renderUI()))assert.ok(await fs.readFile(new URL('./'+name,import.meta.url),'utf8')===content,name+' desatualizado: execute npm run ui');
});
test('Pages worker is a single self-contained file that sends the old landing page to the system',async()=>{
 const source=await pagesWorkerSource();assert.doesNotMatch(source,/^import /m);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fp-pages-'));try{
  const file=path.join(dir,'worker.mjs');await fs.writeFile(file,source);const worker=(await import(pathToFileURL(file))).default;
  for(const route of ['/site','/site/styles.css','/site/script.js']){const r=await worker.fetch(new Request('https://example.com'+route),{});assert.equal(r.status,302);assert.equal(r.headers.get('location'),'https://example.com/');}
 }finally{await fs.rm(dir,{recursive:true});}
});
test('missing, repeated or unfilled screen markers stop the build',()=>{
 assert.equal(fill('a/*@inserir:x*/b',{x:'$&'}),'a$&b');
 for(const source of ['a','/*@inserir:x*//*@inserir:x*/','/*@inserir:x*//*@inserir:y*/'])assert.throws(()=>fill(source,{x:'1'}));
});
test('simplified interface scripts are valid',()=>{for(const source of [experience,panelScript,navigation])new vm.Script(source);});
test('only Clientes and Vencimentos are offered in the menu, the dock and the page',()=>{
 assert.deepEqual(experience.match(/const entries=(\[.*\]);/)[1].match(/[a-z]+-view-btn/g),['clients-view-btn','due-view-btn','admin-view-btn']);
 assert.deepEqual(mobileAppScript.match(/const routes=(\[.*\]);/)[1].match(/[a-z]+-view-btn/g),['clients-view-btn','due-view-btn']);
 assert.deepEqual(appHTML.match(/id="[a-z]+-content"/g),['id="admin-content"']);
});
