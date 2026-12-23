const canonical='https://financeiroproweb.alisododo.workers.dev';
export default {
 async fetch(request,env){
  const url=new URL(request.url),unsafe=!['GET','HEAD','OPTIONS'].includes(request.method);
  // A página de apresentação foi retirada; links antigos levam ao sistema.
  if(url.pathname==='/site'||url.pathname.startsWith('/site/'))return Response.redirect(url.origin+'/',302);
  // A confirmação de cobrança vem do iPhone, sem origem: não usa cookie e exige o Authorization do atalho.
  const shortcut=request.method==='POST'&&url.pathname==='/api/atalhos/clientes_cobrar_amanha'&&!request.headers.has('origin');
  if(unsafe&&!shortcut&&request.headers.get('origin')!==url.origin)return new Response('Origem não autorizada',{status:403});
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
