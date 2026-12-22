import {fill} from '../ui-fill.mjs';
import {financeiroHTML,financeiroCSS,financeiroJS} from '../ui-gerado.mjs';
import {tvImportUI} from '../tv-import-ui.mjs';
import {clientShortcutsUI} from '../client-shortcuts-ui.mjs';
import {modalHelpers} from '../modal-ui.mjs';
import {quickLaunchUI} from '../quick-launch-ui.mjs';
import {goalProgress,budgetProgress,receivableTotals,cardBalances,cardMonthRows} from '../legacy-rules.mjs';
import { launchRows } from '../launch.mjs';
import {monthlyRows,monthlyTotals,invoiceState,closingNotice,dueRows,goalAmount,shiftMonth,invoiceDueOffset,invoiceDueDate} from '../monthly.mjs';
import {reportBrowser} from '../reports.mjs';
import {customerPeriodMatches} from '../customer-period.mjs';
import {createReadCache} from '../read-cache.mjs';
function customerList(rows,query='',state=''){
 const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
 const term=normalize(query);
 return rows.filter(r=>(!term||normalize(r.nome).includes(term))&&(!state||(state==='done'?r.status==='Pago':r.status!=='Pago'))).sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR',{sensitivity:'base'})||Number(a.id)-Number(b.id));
}

const RPC='https://hkfyvhthfshnddduckjs.supabase.co/rest/v1/rpc/fp_financeiro_modulo_v1';
const TABLES=['contas','cartoes','movimentacoes','contas_receber','metas','orcamentos','clientes'];
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
export async function handle(request,env){
 const url=new URL(request.url);
 if(request.method!=='POST') return json({erro:'Método não permitido'},405);
 if(request.headers.get('origin')!==url.origin||request.headers.get('x-financeiro-operacao')!=='1') return json({erro:'Origem não autorizada'},403);
 if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({erro:'Envie JSON'},415);
 if(!env.PROD_API?.fetch||!env.SUPABASE_BACKEND_KEY) return json({erro:'Serviço indisponível'},503);
 let stage='sessao';
 try{
  const auth=await env.PROD_API.fetch(new Request('https://financeiropro-migracao-preview.alisododo.workers.dev/api/me',{headers:{cookie:request.headers.get('cookie')||''}}));
  if(!auth.ok) return json({erro:'Entre novamente pelo login legado'},auth.status===401?401:503);
  const user=await auth.json();
  if(!Number.isSafeInteger(Number(user?.id))||Number(user.id)<=0) return json({erro:'Sessão inválida'},403);
  stage='leitura';
  const reader=request.body?.getReader();let size=0;const chunks=[];
  if(reader){while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();return json({erro:'Dados muito grandes'},413);}chunks.push(value);}}
  const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length;}
  let input;try{input=JSON.parse(new TextDecoder().decode(bytes));}catch{return json({erro:'JSON inválido'},400);}
  if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).some(k=>!['tabela','acao','id','dados','versao','chave','modulo'].includes(k)))return json({erro:'Campos não permitidos'},400);
  if(!TABLES.includes(input.tabela)||!['listar','criar','lancar','editar','excluir','fatura','quitar_fatura','reabrir_fatura'].includes(input.acao))return json({erro:'Operação inválida'},400);
  if(input.id!==undefined&&(!Number.isSafeInteger(input.id)||input.id<1))return json({erro:'ID inválido'},400);
  if(input.acao!=='listar'&&input.acao!=='fatura'&&!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.chave||''))return json({erro:'Chave inválida'},400);
  if(url.pathname!=='/api/financeiro/operacao')return json({erro:'Rota inexistente'},404);
  if(input.acao==='lancar'){
   if(input.tabela!=='movimentacoes')return json({erro:'Recurso inválido'},400);
   try{input.dados={registros:launchRows(input.dados)};input.acao='criar_lote';}catch(e){return json({erro:e.message},400);}
  }
  if(!['listar','fatura'].includes(input.acao)&&env.FINANCIAL_WRITES_ENABLED!=='true')return json({erro:'Acesso em validação. As gravações serão liberadas após a conferência do novo endereço.'},503);
  stage='banco';
  const response=await fetch(RPC,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{apikey:env.SUPABASE_BACKEND_KEY,...(env.SUPABASE_BACKEND_KEY.startsWith('eyJ')?{authorization:'Bearer '+env.SUPABASE_BACKEND_KEY}:{}),'content-type':'application/json'},body:JSON.stringify({p_usuario:Number(user.id),p_tabela:input.tabela,p_acao:input.acao,p_id:input.id??null,p_dados:input.dados??{},p_versao:input.versao??null,p_chave:input.chave??null,p_modulo:input.modulo??null})});
  if(!response.ok){const error=await response.json().catch(()=>({}));const status=error.code==='40001'||error.code==='23503'?409:error.code==='42501'?403:error.code==='P0002'?404:['22023','22007','22008','22P02','23502','23514','23505'].includes(error.code)?400:502;
   return json({erro:status===502?'Banco temporariamente indisponível':error.code==='23503'?'O registro tem movimentações associadas. Preserve o histórico.':error.message},status);}
  stage='resposta';
  return json(await response.json());
 }catch(error){console.error('Homologacao request failed',stage,error?.name);return json({erro:'Não foi possível concluir. Código H-'+stage+'. Atualize e tente novamente com a mesma chave.'},502);}
}
// Telas em migration/ui/financeiro.{html,css,js}. Aqui entram só as regras compartilhadas com o servidor.
export const html=financeiroHTML;
export const css=financeiroCSS;
export const script=fill(financeiroJS,{
 'cache-de-leitura':String.raw`const createReadCache=${createReadCache.toString()};`,
 'regras-financeiras':String.raw`const customerPeriodMatches=${customerPeriodMatches.toString()};
const customerList=${customerList.toString()};
const monthlyRows=${monthlyRows.toString()};const monthlyTotals=${monthlyTotals.toString()};const invoiceState=${invoiceState.toString()};const closingNotice=${closingNotice.toString()};const dueRows=${dueRows.toString()};const shiftMonth=${shiftMonth.toString()};const invoiceDueOffset=${invoiceDueOffset.toString()};const invoiceDueDate=${invoiceDueDate.toString()};
const goalAmount=${goalAmount.toString()};
${reportBrowser}
const goalProgress=${goalProgress.toString()};const budgetProgress=${budgetProgress.toString()};const receivableTotals=${receivableTotals.toString()};
const cardBalances=${cardBalances.toString()};
const cardMonthRows=${cardMonthRows.toString()};`,
 'janelas':String.raw`${modalHelpers}`,
 'lancamento-rapido':String.raw`${quickLaunchUI}`,
 'importacao-tv':String.raw`${tvImportUI}`,
 'atalhos-clientes':String.raw`${clientShortcutsUI}`
});
