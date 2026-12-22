import {marketingFiles} from './ui-site-gerado.mjs';
const canonical='https://financeiroproweb.alisododo.workers.dev';
export default {
 async fetch(request,env){
  const url=new URL(request.url),unsafe=!['GET','HEAD','OPTIONS'].includes(request.method);
  if(url.pathname==='/site/'||url.pathname==='/site/index.html')return Response.redirect(url.origin+'/site'+url.search,308);
  if(url.pathname==='/site'||url.pathname.startsWith('/site/')){
   if(!['GET','HEAD'].includes(request.method))return new Response('Método não permitido',{status:405,headers:{allow:'GET, HEAD'}});
   const page=marketingFiles[url.pathname];
   if(!page)return new Response('Página não encontrada',{status:404});
   return new Response(request.method==='HEAD'?null:page.text,{headers:{'content-type':page.type,'cache-control':'public, max-age=300','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}});
  }
  if(unsafe&&request.headers.get('origin')!==url.origin)return new Response('Origem não autorizada',{status:403});
  if(!env.FINANCEIRO_APP?.fetch)return new Response('Acesso temporariamente indisponível',{status:503});
  const upstream=new URL(url.pathname+url.search,canonical),forwarded=new Request(upstream,request);
  if(request.headers.get('origin')===url.origin)forwarded.headers.set('origin',canonical);
  const response=await env.FINANCEIRO_APP.fetch(forwarded),headers=new Headers(response.headers),location=headers.get('location');
  if(location){const target=new URL(location,canonical);if(target.origin===canonical)headers.set('location',url.origin+target.pathname+target.search+target.hash);}
  if(headers.has('set-cookie')){
   const cookies=typeof response.headers.getSetCookie==='function'?response.headers.getSetCookie():[response.headers.get('set-cookie')];
   headers.delete('set-cookie');for(const cookie of cookies)if(cookie)headers.append('set-cookie',cookie.replace(/;\s*Domain=[^;]+/gi,''));
  }
  headers.set('cache-control','no-store');headers.set('x-content-type-options','nosniff');
  return new Response(response.body,{status:response.status,headers});
 }
};
