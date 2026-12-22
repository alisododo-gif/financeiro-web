import {deleteUserEndpoint} from './delete-user.mjs';
import {appIcon} from '../app-icons.mjs';
import {financialMonth} from '../monthly.mjs';
import {appManifest,appServiceWorker,mobileAppScript} from '../mobile-app.mjs';
import {shortcutsEndpoint} from '../shortcuts.mjs';
import {tvImportEndpoint} from '../tv-import.mjs';
import {premiumCSS} from './premium.mjs';
import {createEnvironment} from './services.mjs';
import {accessEndpoint,accessGate,accessRPC} from './access.mjs';
import {accessScript} from './access-ui.mjs';
import {parityScript} from '../parity.mjs';
import {changePassword} from './account.mjs';
import {signup,signupScript} from './signup.mjs';
import {experience} from './experience.mjs';
import {panelScript} from './panel.mjs';
import {navigation} from './navigation.mjs';
import {handle,html,script,css} from './financeiro.mjs';
export default {
 async fetch(request,bindings){
  const env=createEnvironment(bindings);
  const url=new URL(request.url);
  if(url.pathname==='/api/admin/entregas'){
   if(request.method!=='GET')return Response.json({erro:'Método não permitido'},{status:405});
   const response=await env.PROD_API.fetch(new Request(url.origin+'/api/me',{headers:{cookie:request.headers.get('cookie')||''}}));
   if(!response.ok)return Response.json({erro:'Entre novamente'},{status:401});const user=await response.json();
   if(user.admin!==true)return Response.json({erro:'Somente administrador'},{status:403});
   try{return Response.json(await accessRPC(env,'fp_delivery_status_v1',{p_actor:user.id}),{headers:{'cache-control':'no-store'}});}catch{return Response.json({erro:'Consulta indisponível'},{status:503});}
  }
  if(/^\/api\/admin\/usuarios\/\d+\/exclusao$/.test(url.pathname)||(request.method==='DELETE'&&/^\/api\/admin\/usuarios\/\d+$/.test(url.pathname)))return deleteUserEndpoint(request,env);
  const icon=appIcon(url.pathname);if(icon&&['GET','HEAD'].includes(request.method))return icon;
  if(url.pathname==='/manifest.webmanifest')return Response.json(appManifest,{headers:{'content-type':'application/manifest+json','cache-control':'no-cache'}});
  if(url.pathname==='/app-sw.js')return new Response(appServiceWorker,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-cache','service-worker-allowed':'/'}});
  if(url.pathname==='/static/mobile-app.js')return new Response(mobileAppScript,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}});
  if(['/api/admin/atalhos','/api/conta/atalhos'].includes(url.pathname)||url.pathname.startsWith('/api/atalhos/'))return shortcutsEndpoint(request,env);
  if(['/api/clientes/importar-tv','/api/clientes/integracao-tv'].includes(url.pathname))return tvImportEndpoint(request,env);
  if(url.pathname==='/api/acesso'||url.pathname==='/api/admin/acessos')return accessEndpoint(request,env);
  if(url.pathname==='/static/access.js')return new Response(accessScript,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}});
  if(!env.REVIEW_API){const denied=await accessGate(request,env);if(denied)return denied;}
  if(url.pathname==='/api/health'&&request.method==='GET')return Response.json({status:'ok',aplicacao:'FinanceiroPro Web',estrutura:'unificada'},{headers:{'cache-control':'no-store'}});
  if(url.pathname==='/api/conta/senha')return changePassword(request,env);
  if(url.pathname==='/api/conta/cadastro')return signup(request,env);
  if(url.pathname==='/api/financeiro/ano'&&request.method==='GET'){
   const year=url.searchParams.get('ano');if(!/^20\d{2}$/.test(year||''))return Response.json({erro:'Ano inválido'},{status:400});
   const headers=new Headers(request.headers);headers.set('origin',url.origin);headers.set('content-type','application/json');headers.set('x-financeiro-operacao','1');
   const result=await handle(new Request(url.origin+'/api/financeiro/operacao',{method:'POST',headers,body:JSON.stringify({tabela:'movimentacoes',acao:'listar',modulo:'visao_geral',dados:{ano:year}})}),env);
   if(!result.ok)return result;
   const data=await result.json(),registros=data.registros.filter(row=>financialMonth(row).startsWith(year+'-'));
   return Response.json({ano:Number(year),registros,total:registros.length},{headers:{'cache-control':'no-store'}});
  }
  if(url.pathname==='/app'||(url.pathname==='/financeiro'&&!url.searchParams.has('modulo')))return Response.redirect(url.origin+'/'+url.search,302);
  if(url.pathname==='/api/financeiro/operacao'){
   if(env.REVIEW_API?.fetch){
    if(request.method!=='POST'||request.headers.get('origin')!==url.origin||request.headers.get('x-financeiro-operacao')!=='1')return Response.json({erro:'Origem não autorizada'},{status:403});
    let input;try{input=await request.clone().json();}catch{return Response.json({erro:'JSON inválido'},{status:400});}
    if(!['listar','fatura'].includes(input?.acao))return Response.json({erro:'Homologação somente leitura'},{status:403});
    const forward=new Request('https://financeiroproweb.alisododo.workers.dev/api/financeiro/operacao',request);forward.headers.set('origin','https://financeiroproweb.alisododo.workers.dev');return env.REVIEW_API.fetch(forward);
   }
   return handle(request,env);
  }
  if(url.pathname.startsWith('/api/lab/'))return new Response('Laboratorio encerrado',{status:410,headers:{'cache-control':'no-store'}});
  if(url.pathname.startsWith('/api/homologacao/'))return new Response('Rota indisponível',{status:404});
  if(url.pathname==='/financeiro')return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-frame-options':'DENY','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});
  if(url.pathname==='/static/financeiro.js')return new Response(script,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
  if(url.pathname==='/static/financeiro.css')return new Response(css,{headers:{'content-type':'text/css; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
  if(url.pathname==='/static/premium.css')return new Response(premiumCSS,{headers:{'content-type':'text/css; charset=utf-8','cache-control':'no-store'}});
  if(url.pathname==='/static/experience.js')return new Response(experience,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}});
  if(url.pathname==='/static/parity.js')return new Response(parityScript,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}});
  if(url.pathname==='/static/signup.js')return new Response(signupScript,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}});
  if(url.pathname==='/static/financial-panel.js')return new Response(panelScript,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}});
  if(url.pathname==='/static/production-navigation.js')return new Response(navigation,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}});
  if(!env.LEGACY_API?.fetch)return new Response('Acesso temporariamente indisponível',{status:503});
  const upstream=new URL((url.pathname==='/'?'/app':url.pathname)+url.search,'https://financeiropro-homologacao.alisododo.workers.dev');
  const forwarded=new Request(upstream,request);
  if(!['GET','HEAD','OPTIONS'].includes(request.method)&&request.headers.get('origin')===url.origin)forwarded.headers.set('origin',upstream.origin);
  const response=await env.LEGACY_API.fetch(forwarded);
  // Os textos das telas ficam em migration/ui; aqui só se ajustam os cabeçalhos.
  if(url.pathname==='/static/app.js'&&response.ok){
   const headers=new Headers(response.headers);headers.delete('content-length');headers.delete('etag');headers.set('cache-control','no-store');
   return new Response(response.body,{status:response.status,headers});
  }
  if(url.pathname==='/'&&response.ok){
   const headers=new Headers(response.headers);headers.delete('content-length');headers.set('cache-control','no-store');headers.set('content-security-policy',(headers.get('content-security-policy')||"default-src 'self'")+"; manifest-src 'self'; worker-src 'self'");
   return new Response(response.body,{status:response.status,headers});
  }
  return response;
 }
};

