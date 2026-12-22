// Gera os módulos que o Worker e o Pages publicam a partir dos arquivos de migration/ui.
import crypto from 'node:crypto';import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),ui=path.join(root,'ui');
const text=async name=>(await fs.readFile(path.join(ui,name),'utf8')).replace(/^\uFEFF/,'');
const notice='// Arquivo gerado por "npm run ui". Não edite: altere os arquivos de migration/ui.\n';
// Muda sempre que alguma tela muda: vai no endereço dos arquivos para o navegador não reaproveitar os antigos.
async function versionOf(){
 const hash=crypto.createHash('sha256');
 for(const dir of [root,path.join(root,'release'),ui])for(const name of (await fs.readdir(dir)).sort())if(/\.(mjs|js|css|html)$/.test(name)&&!/\.test\.mjs$|gerado\.mjs$/.test(name))hash.update(name).update((await fs.readFile(path.join(dir,name),'utf8')).replace(/\r/g,''));
 return hash.digest('hex').slice(0,10);
}
export async function renderUI(){
 const versao=await versionOf(),links=html=>html.replace(/(\/static\/[\w-]+\.(?:js|css))(?:\?v=[^"]*)?"/g,'$1?v='+versao+'"');
 const screens={appHTML:'app.html',appCSS:'app.css',appJS:'app.js',premiumCSS:'premium.css',financeiroHTML:'financeiro.html',financeiroCSS:'financeiro.css',financeiroJS:'financeiro.js'};
 let app=notice+'export const versao='+JSON.stringify(versao)+';\n';for(const [name,file] of Object.entries(screens))app+='export const '+name+'='+JSON.stringify(file.endsWith('.html')?links(await text(file)):await text(file))+';\n';
 app+='export const logoBase64='+JSON.stringify((await fs.readFile(path.join(ui,'financeiropro-logo.webp'))).toString('base64'))+';\n';
 return {'ui-gerado.mjs':app};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))for(const [name,content] of Object.entries(await renderUI()))await fs.writeFile(path.join(root,name),content);
