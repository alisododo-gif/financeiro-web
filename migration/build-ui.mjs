// Gera os módulos que o Worker e o Pages publicam a partir dos arquivos de migration/ui.
import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),ui=path.join(root,'ui');
const text=async name=>(await fs.readFile(path.join(ui,name),'utf8')).replace(/^\uFEFF/,'');
const notice='// Arquivo gerado por "npm run ui". Não edite: altere os arquivos de migration/ui.\n';
export async function renderUI(){
 const screens={appHTML:'app.html',appCSS:'app.css',appJS:'app.js',premiumCSS:'premium.css',financeiroHTML:'financeiro.html',financeiroCSS:'financeiro.css',financeiroJS:'financeiro.js'};
 let app=notice;for(const [name,file] of Object.entries(screens))app+='export const '+name+'='+JSON.stringify(await text(file))+';\n';
 app+='export const logoBase64='+JSON.stringify((await fs.readFile(path.join(ui,'financeiropro-logo.webp'))).toString('base64'))+';\n';
 return {'ui-gerado.mjs':app};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))for(const [name,content] of Object.entries(await renderUI()))await fs.writeFile(path.join(root,name),content);
