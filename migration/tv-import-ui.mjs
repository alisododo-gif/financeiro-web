import {compareTV,tvBookmarklet} from './tv-reader.mjs';
export const tvImportUI=String.raw`
const compareTV=${compareTV.toString()};
const tvBookmarklet=${JSON.stringify(tvBookmarklet)},tvPanelURL='https://painel.newbr.top/#/customers';
let tvEnabled=false,tvBusy=false,tvRecords=[],tvRemoved=[],tvAsk='',tvDone='';
const tvButton=node('button','Importar TV');tvButton.type='button';tvButton.className='outlined tv-import';tvButton.hidden=true;moduleActions.append(tvButton);
const tvDialog=node('dialog');tvDialog.className='fp-dialog';tvDialog.setAttribute('aria-label','Importar clientes de TV');formDialog.closest('main').append(tvDialog);
const tvBody=node('div'),tvStatus=node('p'),tvActions=node('div'),tvClose=node('button','Fechar'),tvSetup=node('button','Instalar favorito'),tvOpen=node('button','Abrir painel de TV'),tvSave=node('button','Confirmar');
tvStatus.setAttribute('role','status');tvActions.className='account-actions';for(const b of [tvClose,tvSetup,tvOpen,tvSave])b.type='button';tvClose.className=tvSetup.className='outlined';tvActions.append(tvClose,tvSetup,tvOpen,tvSave);tvDialog.append(node('h2','Importar clientes de TV'),tvBody,tvStatus,tvActions);
const tvReady=()=>{try{return localStorage.getItem('fp-tv-favorito')==='1';}catch{return false;}};
const tvDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?value.split('-').reverse().join('/'):'sem data';
function tvShow(mode){tvStatus.textContent='';tvSetup.hidden=mode!=='go';tvOpen.hidden=mode==='review';tvSave.hidden=mode!=='review';tvClose.textContent=mode==='review'?'Cancelar':'Fechar';if(!tvDialog.open)tvDialog.showModal();}
function tvGuide(){tvBody.replaceChildren(node('p','O painel abriu em outra aba. Nela, toque no favorito "Enviar ao FinanceiroPro". A lista volta para cá e você confirma antes de salvar.'));tvShow('go');}
function tvInstall(){
 const link=node('a','Enviar ao FinanceiroPro'),copy=node('button','Copiar favorito'),pc=node('ol'),phone=node('ol');link.href=tvBookmarklet;link.className='tv-bookmark';link.addEventListener('click',e=>{e.preventDefault();tvStatus.textContent='Não toque aqui: arraste este botão para a barra de favoritos.';});
 copy.type='button';copy.className='outlined';copy.onclick=async()=>{try{await navigator.clipboard.writeText(tvBookmarklet);tvStatus.textContent='Favorito copiado. Siga os passos do iPhone.';}catch{tvStatus.textContent='Não foi possível copiar neste navegador. Abra pelo Safari.';}};
 for(const t of ['Mostre a barra de favoritos: Ctrl + Shift + B.','Arraste o botão abaixo para essa barra.'])pc.append(node('li',t));
 for(const t of ['Abra este site pelo Safari, não pelo ícone da tela inicial.','Toque em Copiar favorito.','Adicione qualquer página aos Favoritos do Safari.','Edite esse favorito: dê o nome Enviar ao FinanceiroPro e cole o que foi copiado no lugar do endereço.'])phone.append(node('li',t));
 tvBody.replaceChildren(node('p','Só na primeira vez, instale o favorito que lê a lista do painel.'),node('h3','No computador'),pc,link,node('h3','No iPhone'),phone,copy);tvShow('install');
}
function tvOpenPanel(){window.open(tvPanelURL,'_blank','noopener');tvGuide();}
function tvReview(payload,customers){
 const result=compareTV(payload,customers),list=node('ul');list.className='tv-changes';tvRecords=result.records;tvRemoved=result.removed.map(c=>c.id);const gone=result.removed.length;tvAsk=gone&&result.askTotal?'O painel mostra '+payload.lidos+' clientes no total, sem busca nem filtro? Se mostrar mais, cancele: a lista veio incompleta e sairia gente errada.':'';
 for(const c of result.removed){const item=node('li','Excluir: '+c.nome+' · '+money(c.valor)+' · vence '+tvDate(c.venc));item.className='tv-remove';list.append(item);}
 for(const c of result.changes)list.append(node('li',(c.tipo==='novo'?'Novo: ':'')+c.nome+' · '+(c.antes&&c.antes.valor!==c.valor?money(c.antes.valor)+' → ':'')+money(c.valor)+' · vence '+(c.antes&&c.antes.venc!==c.venc?tvDate(c.antes.venc)+' → ':'')+tvDate(c.venc)));
 const news=result.changes.filter(c=>c.tipo==='novo').length;
 tvBody.replaceChildren(node('p',payload.clientes.length+' clientes lidos do painel · '+news+' novos · '+(result.changes.length-news)+' com mudança'+(gone?' · '+gone+' para excluir':'')+'.'));
 if(gone)tvBody.append(node('p',(gone===1?'1 cliente não está':gone+' clientes não estão')+' mais no painel e '+(gone===1?'será excluído':'serão excluídos')+' do FinanceiroPro ao confirmar.'));
 tvDone='Pronto: '+news+' novos e '+(result.changes.length-news)+' atualizados'+(gone?' · '+gone+(gone===1?' excluído':' excluídos'):'')+'.';
 const why={incompleta:'A lista do painel veio incompleta, por isso ninguém será excluído.',favorito:'Para excluir quem saiu do painel, atualize o favorito uma vez: toque em Importar TV, Instalar favorito, e troque o antigo pelo novo.',filtro:'Há uma busca preenchida no painel. Limpe a busca e toque no favorito de novo para excluir quem saiu.',muitos:result.missing+' clientes seus não vieram do painel, mais da metade. Por segurança nenhum será excluído. Confira se o painel está sem filtros.'}[result.blocked];if(why)tvBody.append(node('p',why));
 if(result.kept)tvBody.append(node('p',result.kept+(result.kept===1?' cliente ficou':' clientes ficaram')+' com o valor que está no FinanceiroPro, diferente do painel.'));
 if(result.incomplete)tvBody.append(node('p','Atenção: faltaram '+result.incomplete+' clientes. No painel, escolha 100 por página e toque no favorito de novo para trazer todos.'));
 else if(result.unknownTotal)tvBody.append(node('p','Confira se esse é o total de clientes que aparece no painel.'));
 if(result.unread)tvBody.append(node('p',result.unread+(result.unread===1?' ficou':' ficaram')+' de fora por não ter valor ou vencimento, como os testes grátis.'));
 if(result.changes.length||gone)tvBody.append(list,node('p','Nomes, telefones, valores e a situação de pagamento que você ajustou não mudam.'));else tvBody.append(node('p','Valores e vencimentos já estão em dia.'));
 tvShow('review');const idle=!tvRecords.length&&!gone;tvSave.hidden=idle;tvSave.textContent=gone?'Confirmar e excluir':'Confirmar';if(idle)tvClose.textContent='Fechar';
}
async function tvReceive(){
 if(!tvEnabled||!/^#tv=/.test(location.hash))return;const raw=location.hash.slice(4);history.replaceState(null,'',location.pathname+location.search);
 try{localStorage.setItem('fp-tv-favorito','1');}catch{}
 try{let payload;try{payload=JSON.parse(decodeURIComponent(raw));}catch{throw Error('A lista chegou incompleta. Toque no favorito de novo.');}
  if(table!=='clientes')document.getElementById('clients-view-btn')?.click();
  const response=await fetch('/api/financeiro/operacao',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-financeiro-operacao':'1'},body:JSON.stringify({tabela:'clientes',acao:'listar',dados:{},modulo:'clientes'})}),data=await response.json();if(!response.ok)throw Error(data.erro||'Não foi possível consultar seus clientes.');
  tvReview(payload,data.registros);
 }catch(e){tvBody.replaceChildren();tvShow('go');tvStatus.textContent=e.message;}
}
tvButton.onclick=()=>tvReady()?tvOpenPanel():tvInstall();tvOpen.onclick=tvOpenPanel;tvSetup.onclick=tvInstall;tvClose.onclick=()=>{if(!tvBusy)tvDialog.close();};tvDialog.addEventListener('cancel',e=>{if(tvBusy)e.preventDefault();});
tvSave.onclick=async()=>{if(tvBusy||tvAsk&&!await ask(tvAsk)||tvBusy)return;tvBusy=true;tvSave.disabled=tvClose.disabled=true;tvStatus.textContent='Salvando...';
 try{const response=await fetch('/api/clientes/importar-tv',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-financeiro-operacao':'1'},body:JSON.stringify({registros:tvRecords,excluir:tvRemoved,aplicar:true})}),result=await response.json();if(!response.ok)throw Error(result.erro||'Não foi possível importar.');
  tvRecords=[];tvRemoved=[];tvSave.hidden=true;tvClose.textContent='Fechar';tvStatus.textContent=tvDone;document.dispatchEvent(new Event('fp:data-changed'));await perform(load);
 }catch(e){tvStatus.textContent=e.message;}finally{tvBusy=false;tvSave.disabled=tvClose.disabled=false;}};
fetch('/api/clientes/integracao-tv',{cache:'no-store'}).then(r=>r.ok?r.json():{enabled:false}).then(r=>{tvEnabled=r.enabled===true;tvButton.hidden=table!=='clientes'||!tvEnabled;return tvReceive();}).catch(()=>{});
window.addEventListener('hashchange',tvReceive);
document.addEventListener('fp:session-reset',()=>{tvEnabled=false;tvButton.hidden=true;tvRecords=[];tvRemoved=[];});
`;
