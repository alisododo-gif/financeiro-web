import {validUsername} from '../username.mjs';
import {getAccess} from './access.mjs';
const fpCookieName='fp_session';
const fpText=new TextEncoder();
const fpJson=(x,code=200,headers={})=>new Response(JSON.stringify(x),{status:code,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY',...headers}});
const fpSessionValue=r=>(r.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(fpCookieName+'='))?.slice(fpCookieName.length+1);
function fpB64(bytes){let s='';for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function fpUnb64(s){const v=atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'='));return Uint8Array.from(v,c=>c.charCodeAt(0))}
async function fpKey(env){return crypto.subtle.importKey('raw',fpText.encode(env.SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function fpMakeSession(env,id,sv=0){const now=Math.floor(Date.now()/1000);const b=fpB64(fpText.encode(JSON.stringify({id,sv,iat:now,exp:now+7200})));const sig=fpB64(await crypto.subtle.sign('HMAC',await fpKey(env),fpText.encode('v1.'+b)));return 'v1.'+b+'.'+sig}
async function fpReadSession(env,req){try{const token=fpSessionValue(req),parts=(token||'').split('.');if(parts.length!==3||parts[0]!=='v1')return null;const valid=await crypto.subtle.verify('HMAC',await fpKey(env),fpUnb64(parts[2]),fpText.encode('v1.'+parts[1]));if(!valid)return null;const s=JSON.parse(new TextDecoder().decode(fpUnb64(parts[1])));const now=Math.floor(Date.now()/1000);return Number.isSafeInteger(s.id)&&s.id>0&&s.exp>now&&s.iat<=now+30&&s.exp-s.iat<=7200?s:null}catch{return null}}
function fpEnvironmentOkay(env){return typeof env?.SUPABASE_URL==='string'&&env.SUPABASE_URL.startsWith('https://')&&typeof env.SUPABASE_BACKEND_KEY==='string'&&env.SUPABASE_BACKEND_KEY.startsWith('sb_secret_')&&typeof env.SESSION_SECRET==='string'&&env.SESSION_SECRET.length>=32}
async function fpDB(env,table,filters={},columns='*',limit=100,offset=0){const allowed=['usuarios'];if(!allowed.includes(table))throw Error('TABLE');const url=new URL('/rest/v1/'+table,env.SUPABASE_URL);url.searchParams.set('select',columns);for(const [key,value] of Object.entries(filters))url.searchParams.append(key,'eq.'+value);url.searchParams.set('limit',String(limit));if(offset)url.searchParams.set('offset',String(offset));const response=await fetch(url,{headers:{apikey:env.SUPABASE_BACKEND_KEY,accept:'application/json'},redirect:'follow'});if(!response.ok)throw Error('DATABASE_'+response.status);return response.json()}
async function fpUser(env,req){const token=await fpReadSession(env,req);if(!token)return null;const rows=await fpDB(env,'usuarios',{id:token.id},'id,usuario,status,role,is_admin,session_version',1);const u=rows[0];return u?.status==='ativo'&&Number(token.sv??0)===Number(u.session_version??0)?{id:u.id,usuario:u.usuario,admin:u.role==='admin'||u.is_admin===true}:null}
async function fpLogin(req,env){if(!env.LOGIN_LIMITER?.limit)return fpJson({erro:'Proteção do login indisponível'},503);const ip=req.headers.get('cf-connecting-ip')||'sem-ip';const rate=await env.LOGIN_LIMITER.limit({key:'ip:'+ip});if(!rate.success)return fpJson({erro:'Muitas tentativas. Tente novamente em um minuto.'},429,{'retry-after':'60'});let body;try{const text=await req.text();if(text.length>3000) return fpJson({erro:'Requisição muito grande'},413);body=JSON.parse(text)}catch{return fpJson({erro:'Formato inválido'},400)}const name=String(body?.usuario||'').trim(),password=body?.senha;if(!validUsername(name,1)||typeof password!=='string'||password.length>1024||password.length<1)return fpJson({erro:'Credenciais inválidas'},401);const userRate=await env.LOGIN_LIMITER.limit({key:'user:'+name.toLowerCase()});if(!userRate.success)return fpJson({erro:'Muitas tentativas para esse usuário'},429,{'retry-after':'60'});const rows=await fpDB(env,'usuarios',{usuario:name},'id,usuario,status,session_version',1);const user=rows[0];const digest=await crypto.subtle.digest('SHA-256',fpText.encode(password));const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');const verified=await fetch(new URL('/rest/v1/rpc/fp_password_verify_v1',env.SUPABASE_URL),{method:'POST',headers:{apikey:env.SUPABASE_BACKEND_KEY,'content-type':'application/json'},body:JSON.stringify({p_usuario:user?.id??0,p_digest:hash}),signal:AbortSignal.timeout(15000)});if(!verified.ok)throw Error('PASSWORD_VERIFY');if((await verified.json())!==true||!user||user.status!=='ativo')return fpJson({erro:'Usuário, senha ou status inválido'},401);const cookie=fpCookieName+'='+await fpMakeSession(env,user.id,Number(user.session_version??0))+'; Path=/; Max-Age=7200; HttpOnly; Secure; SameSite=Strict';return fpJson({ok:true},200,{'set-cookie':cookie})}

const fpActiveHandler = { async fetch(req,env){
 const u=new URL(req.url);
 if(!u.pathname.startsWith('/api/')||u.pathname==='/api/preflight')return fpJson({erro:'Rota inválida'},404);
 if(!fpEnvironmentOkay(env))return fpJson({erro:'Conexão ainda não configurada'},503);
 if(u.pathname==='/api/health')return fpJson({status:'ok',fase:5,modo:'consulta',escrita:'bloqueada'});
 if(['POST','PUT','PATCH','DELETE'].includes(req.method) && req.headers.get('origin')!==u.origin)return fpJson({erro:'Origem não autorizada'},403);
 if(!['GET','POST'].includes(req.method))return fpJson({erro:'Operação não disponível'},405);
 try{
   if(u.pathname==='/api/login'&&req.method==='POST')return await fpLogin(req,env);
   if(u.pathname==='/api/logout'&&req.method==='POST'){
    const token=await fpReadSession(env,req);
    if(token){const response=await fetch(new URL('/rest/v1/rpc/fp_sessions_revoke_v1',env.SUPABASE_URL),{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{apikey:env.SUPABASE_BACKEND_KEY,'content-type':'application/json'},body:JSON.stringify({p_usuario:token.id,p_version:token.sv??0})});if(!response.ok)return fpJson({erro:'Não foi possível encerrar as sessões. Tente novamente.'},503);}
    return fpJson({ok:true},200,{'set-cookie':fpCookieName+'=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict'});
   }
   const user=await fpUser(env,req);if(!user)return fpJson({erro:'Sessão expirada ou acesso não autorizado'},401);
   if(u.pathname==='/api/me'&&req.method==='GET')return fpJson({...user,access:await getAccess(env,user.id)});
   return fpJson({erro:'Rota inválida'},404);
 }catch(e){console.error('FinanceiroPro API error',e?.name);return fpJson({erro:'Falha ao consultar dados. Verifique a conexão e tente novamente.'},500)}
}};

export default fpActiveHandler;


