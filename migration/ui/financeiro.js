
'use strict';
/*@inserir:cache-de-leitura*/
const readCache=createReadCache();
document.addEventListener('fp:session-reset',()=>readCache.clear());
document.addEventListener('fp:data-changed',()=>readCache.clear());

/*@inserir:regras-financeiras*/
const $=id=>document.getElementById(id);
const modules={clientes:'Clientes',vencimentos:'Vencimentos'};
const schemas={clientes:[['nome','Nome'],['telefone','Telefone com DDD'],['valor','Valor (R$)','number'],['data_vencimento','Vencimento','date'],['status','Situação',['Pendente','Pago']]],vencimentos:[['descricao','Descrição'],['valor','Valor (R$)','number'],['data','Vence em','date']]};
const moduleFrom=params=>Object.hasOwn(modules,params.get('modulo'))?params.get('modulo'):'clientes';
let table=moduleFrom(new URLSearchParams(location.search)),editing=null,rows=[],accounts=[],cards=[],busy=false,revision=0,pending=null,invoiceCard=null,invoiceSnapshot=null;
const definitions=()=>schemas[table];
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function notify(t){$('notice').textContent=t;for(const dialog of document.querySelectorAll('dialog[open]')){let status=dialog.querySelector('.modal-status');if(!status){status=node('p');status.className='modal-status';status.setAttribute('role','status');dialog.append(status);}status.textContent=t;}}
/*@inserir:janelas*/
// O banco libera cada gravação por módulo; um vencimento é guardado como despesa pendente.
function moduleFor(x){if(table==='clientes')return 'clientes';if(x.tabela==='contas'&&x.acao!=='listar')return 'contas';if(x.tabela==='movimentacoes'){if(x.acao==='lancar')return 'novo_lancamento';if(x.acao==='excluir'||x.acao==='editar'&&Object.keys(x.dados||{}).some(k=>k!=='pago'))return 'movimentacoes';}return 'vencimentos';}
// A entrada vale por 2 horas: quando termina, volta para a tela de entrada com a explicação.
function sessionEnded(){location.replace('/app?motivo=sessao');throw Error('Sua entrada venceu. Entre novamente.');}
const todayISO=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba'}).format(new Date()),brDate=value=>String(value).split('-').reverse().join('/');
async function api(x){const payload={...x,modulo:moduleFor(x)};const request=async()=>{const r=await fetch('/api/financeiro/operacao',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(30000),headers:{'content-type':'application/json','x-financeiro-operacao':'1'},body:JSON.stringify(payload)});if(r.status===401)sessionEnded();const d=await r.json().catch(()=>null);if(!r.ok||!d)throw Error(d?.erro||'O sistema não respondeu direito. Tente de novo em instantes.');return d;};return x.acao==='listar'?readCache.read(JSON.stringify(payload),request):request();}
// Só a ação principal de cada tela fica em destaque; as demais são discretas.
const quietActions=/^(Editar|Excluir|Desfazer|Anterior|Próxima|Limpar|Baixar|Consultar|Fechar|Atalhos|Copiar)/;
function button(text,action){const b=node('button',text);b.type='button';if(quietActions.test(text))b.classList.add('outlined');if(text.startsWith('Excluir'))b.classList.add('danger');b.addEventListener('click',()=>perform(action));return b;}
async function perform(action){if(busy)return;busy=true;const controls=[...document.querySelectorAll('button,input,select,textarea')].filter(b=>!b.disabled);controls.forEach(b=>b.disabled=true);try{await action();}catch(e){notify(e.name==='TimeoutError'?'A resposta demorou. Toque de novo: por usar a mesma chave, nada é gravado em dobro.':e.message);}finally{busy=false;controls.forEach(b=>b.disabled=false);syncPager();}}
async function mutate(x){const serialized=JSON.stringify(x);if(!pending||pending.serialized!==serialized)pending={serialized,chave:crypto.randomUUID()};const result=await api({...x,chave:pending.chave});pending=null;document.dispatchEvent(new Event('fp:data-changed'));return result;}
const pageParams=new URLSearchParams(location.search);let formVisible=false;
const formCard=$('form').parentElement,formCancel=$('cancel');
const formDialog=node('dialog');formDialog.className='fp-dialog';formDialog.setAttribute('aria-labelledby','form-title');formCard.before(formDialog);formDialog.append(formCard);
// Native validation can otherwise stop submit without an explanation in the dialog.
formDialog.addEventListener('invalid',event=>{const field=event.target;if(field!==formDialog.querySelector('input:invalid,select:invalid,textarea:invalid'))return;const label=field.closest('label');notify('Confira '+(label?.firstChild?.textContent||'o campo').trim()+': '+field.validationMessage);},true);
formDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});formDialog.addEventListener('close',()=>{formVisible=false;editing=null;pending=null;$('form').reset();formDialog.querySelector('.modal-status')?.remove();});
document.addEventListener('fp:session-reset',()=>{for(const d of document.querySelectorAll('dialog'))if(d.open)d.close();});
if(pageParams.get('embed')==='1'){$('form').closest('main').querySelector('.topbar').hidden=true;}
const createButton=button('Novo cliente',()=>{formVisible=true;form();});const moduleActions=node('div');moduleActions.className='module-actions';$('refresh').before(moduleActions);moduleActions.append(createButton,$('refresh'));$('refresh').classList.add('outlined','icon-action');$('refresh').textContent='↻';$('refresh').title='Atualizar';$('refresh').setAttribute('aria-label','Atualizar');$('module').closest('.card').classList.add('module-head');
function updateModuleHeading(){const header=$('module').closest('.card');header.querySelector('h1').textContent=modules[table];header.querySelector('p').textContent=table==='clientes'?'Seus clientes, vencimentos e cobranças em um só lugar.':'O que você precisa pagar neste mês e o que já foi pago.';}
function form(record=null){updateModuleHeading();const due=table==='vencimentos';createButton.textContent=due?'Novo vencimento':'Novo cliente';tvButton.hidden=due||!tvEnabled;formCard.hidden=!(record||formVisible);editing=record;pending=null;$('form').replaceChildren();$('form-title').textContent=record?(due?'Editar vencimento':'Editar cliente'):createButton.textContent;formCancel.hidden=false;formCancel.textContent='Cancelar';if(!formCard.hidden){if(!formDialog.open)formDialog.showModal();}else if(formDialog.open)formDialog.close();
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba'}).format(new Date());
 for(const [key,label,type] of definitions()){const wrap=node('label',label);let input;
 if(Array.isArray(type)||type==='contas'){input=node('select');const opts=Array.isArray(type)?type.map(v=>[v,v]):accounts.map(r=>[r.id,r.nome]);if(!Array.isArray(type))input.append(new Option('Selecione',''));for(const [v,t]of opts)input.append(new Option(t,v));}
 else{input=node('input');input.type=type||'text';if(type==='number'){input.step='0.01';input.max='1000000';input.min='0.01';input.inputMode='decimal';}if(type==='date'){input.min='2020-01-01';input.max='2099-12-31';}if(input.type==='text')input.maxLength=key==='descricao'?140:key==='telefone'?25:240;if(key==='telefone'){input.type='tel';input.autocomplete='off';input.placeholder='65 99999-9999';}}
 input.name=key;input.value=record?.[key]??(type==='number'?'':type==='date'?today:Array.isArray(type)?type[0]:'');input.required=!['conta_id','data_vencimento'].includes(key);if(key==='descricao')input.placeholder='Ex.: aluguel, internet, energia';if(key==='telefone'&&record?.referencia_tv){input.required=false;input.placeholder='Preencha para habilitar a cobrança';}wrap.append(input);$('form').append(wrap);}
 if(record&&!due){const reference=node('p','ID FinanceiroPro: '+record.id+(record.referencia_tv?' · TV: '+record.referencia_tv.usuario+' · Origem: '+record.referencia_tv.id:''));reference.className='muted';$('form').prepend(reference);}
 if(due&&!record)repeatFields();
 const submit=node('button',record?'Salvar edição':'Salvar');submit.type='submit';const formActions=node('div');formActions.className='account-actions';formActions.append(formCancel,submit);$('form').append(formActions);
}
function repeatFields(){
 const wrap=node('label','Repetir'),repeat=node('select'),countWrap=node('label','Por quantos meses'),count=node('input'),hint=node('p');repeat.name='repetir';repeat.append(new Option('Só uma vez','nao'),new Option('Todo mês','mensal'));count.name='quantidade';count.type='number';count.min='2';count.max='60';count.step='1';count.value='12';hint.className='repeat-hint';hint.setAttribute('role','status');wrap.append(repeat);countWrap.append(count);
 const sync=()=>{const monthly=repeat.value==='mensal',n=Number(count.value),v=Number($('form').elements.namedItem('valor').value);countWrap.hidden=!monthly;count.disabled=!monthly;hint.hidden=!monthly;hint.textContent=monthly&&n>1&&v>0?n+' vencimentos de '+money(v)+', um por mês.':'';};
 repeat.addEventListener('change',sync);count.addEventListener('input',sync);$('form').elements.namedItem('valor').addEventListener('input',sync);$('form').append(wrap,countWrap,hint);sync();
}
// Todo vencimento precisa de uma conta no banco; quem ainda não tem ganha uma padrão.
async function defaultAccount(){if(!accounts.length){const created=await mutate({tabela:'contas',acao:'criar',dados:{nome:'Conta principal',saldo:0}});accounts=[created.registro];}return accounts[0].id;}
async function saveDue(dados){
 if(editing){await mutate({tabela:'movimentacoes',acao:'editar',id:editing.id,versao:editing._versao,dados});return;}
 const fields=$('form').elements,monthly=fields.namedItem('repetir').value==='mensal',quantidade=monthly?Number(fields.namedItem('quantidade').value):1;
 await mutate({tabela:'movimentacoes',acao:'lancar',dados:{...dados,tipo:'Despesa',categoria:'Outros',forma_pagamento:'Boleto',conta_id:await defaultAccount(),cartao_id:null,tags:null,modalidade:monthly?'Fixo / Recorrente':'Único',quantidade}});
}
const searchLabel=node('label','Buscar registros');const searchInput=node('input');searchInput.type='search';searchLabel.append(searchInput);searchInput.addEventListener('input',()=>{currentPage=1;display();});
const listFilters=node('div');listFilters.className='list-filters';$('rows').before(listFilters);
searchLabel.firstChild.textContent='Buscar cliente';searchInput.placeholder='Nome ou telefone';searchInput.setAttribute('aria-label','Buscar cliente por nome ou telefone');searchLabel.className='customer-name-filter';listFilters.append(searchLabel);
// Vencidos e próximos só existem em Clientes; o iPhone não esconde opções, então a lista é refeita.
function stateChoices(){const kept=stateFilter.value,options=[['','Todas'],...(table==='clientes'?[['late','Vencidos'],['soon','Vencem em 3 dias']]:[]),['pending','Pendentes'],['done','Pagos']];if(stateFilter.dataset.table===table)return;stateFilter.dataset.table=table;stateFilter.replaceChildren(...options.map(([v,t])=>new Option(t,v)));stateFilter.value=options.some(([v])=>v===kept)?kept:table==='vencimentos'?'pending':'';}
const periodLabel=node('label','Per\u00edodo'),periodFilter=node('input');periodFilter.type='month';periodFilter.value=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba'}).format(new Date()).slice(0,7);periodLabel.append(periodFilter);listFilters.append(periodLabel);
const stateLabel=node('label','Situa\u00e7\u00e3o'),stateFilter=node('select');stateLabel.append(stateFilter);listFilters.append(stateLabel);
stateChoices();if(table==='vencimentos')stateFilter.value='pending';
const clearFilters=button('Limpar filtros',()=>{searchInput.value='';periodFilter.value=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba'}).format(new Date()).slice(0,7);stateFilter.value=table==='vencimentos'?'pending':'';currentPage=1;return load();});listFilters.append(clearFilters);
periodFilter.addEventListener('change',()=>{currentPage=1;perform(load);});
stateFilter.addEventListener('change',()=>{currentPage=1;display();});
const money=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value||0);
let currentPage=1,filteredCount=0;
const pageSize=50,summaryCard=node('section');summaryCard.className='module-summary';formDialog.before(summaryCard);
const pager=node('div');pager.className='pager';const pageLabel=node('span');
const previousPage=button('Anterior',()=>{currentPage--;display();listTop();}),nextPage=button('Próxima',()=>{currentPage++;display();listTop();});pager.append(previousPage,pageLabel,nextPage);$('rows').after(pager);
function listTop(){listFilters.scrollIntoView({block:'start'});}
function syncPager(){const pages=Math.max(1,Math.ceil(filteredCount/pageSize));previousPage.disabled=currentPage<=1;nextPage.disabled=currentPage>=pages;pageLabel.textContent='Página '+currentPage+' de '+pages;pager.hidden=filteredCount<=pageSize;clearFilters.hidden=!searchInput.value&&stateFilter.value===(table==='vencimentos'?'pending':'')&&(periodLabel.hidden||periodFilter.value===new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba'}).format(new Date()).slice(0,7));}
function renderSummary(){const due=table==='vencimentos';searchLabel.hidden=due;periodLabel.hidden=!due;stateChoices();$('rows').parentElement.querySelector('h2').textContent=due?'Contas do mês':'Lista de clientes';summaryCard.replaceChildren();const metrics=node('div');metrics.className='summary-metrics';
 const metric=(label,value)=>{const item=node('article');item.className='summary-metric';item.dataset.tone=/vencidos/i.test(label)&&value?'expense':/vencem|pagar/i.test(label)?'warning':/pago/i.test(label)?'income':'info';item.append(node('small',label),node('strong',value));metrics.append(item);};
 if(due){const t=dueTotals();metric('A pagar',money(t.pending));metric('Já pago',money(t.paid));metric('Total do mês',money(t.pending+t.paid));}
 else{metric('Clientes',rows.length);const today=todayISO();metric('Vencidos',customerList(rows,'','late',today).length);metric('Valor total',money(rows.reduce((s,r)=>s+Number(r.valor||0),0)));}
 summaryCard.append(metrics);
}
function dueInvoices(month){return cards.map(card=>{const invoiceMonthKey=shiftMonth(month,-invoiceDueOffset(card)),state=invoiceState(card,rows,invoiceMonthKey);return {card,pago:state.pending===0,state,month:invoiceMonthKey};}).filter(entry=>entry.state.count);}
function dueTotals(){const month=periodFilter.value,cents=n=>Math.round(Number(n||0)*100);let pending=0,paid=0;for(const r of dueRows(rows,month))if(r.pago)paid+=cents(r.valor);else pending+=cents(r.valor);for(const {state} of dueInvoices(month)){pending+=cents(state.pending);paid+=cents(state.total)-cents(state.pending);}return {pending:pending/100,paid:paid/100};}
// Mesma regra do banco (telefone_br_v1): DDD + 8 ou 9 dígitos, com ou sem o 55.
const validPhone=value=>{const digits=String(value||'').replace(/\D/g,'');return /^[1-9][1-9](9\d{8}|[2-9]\d{7})$/.test(/^55\d{10,11}$/.test(digits)?digits.slice(2):digits);};
function displayCustomers(){
 const today=todayISO(),selected=customerList(rows,searchInput.value,stateFilter.value,today),grid=node('div');grid.className='customer-grid';
 filteredCount=selected.length;currentPage=Math.max(1,Math.min(currentPage,Math.ceil(filteredCount/pageSize)||1));
 for(const r of selected.slice((currentPage-1)*pageSize,currentPage*pageSize)){
  const card=node('article');card.className='customer-compact';const head=node('header'),name=node('h3',r.nome),id=node('small','ID '+r.id);id.className='customer-id';head.append(name,id);card.append(head);
  const phone=node('p',r.telefone||'Telefone não informado');phone.className='customer-phone';if(r.telefone&&!validPhone(r.telefone)){phone.textContent+=' · confira o número';phone.classList.add('phone-wrong');}card.append(phone);
  const facts=node('div');facts.className='customer-facts';for(const [label,value]of [['Valor',money(r.valor)],['Vencimento',r.data_vencimento?brDate(r.data_vencimento):'Sem data']]){const item=node('div');item.append(node('small',label),node('strong',value));facts.append(item);}card.append(facts);
  const status=node('div'),[text,tone]=dueLabel(r.data_vencimento,r.status==='Pago',today);status.className='customer-status';const badge=node('span',text);badge.className='status-pill '+tone;status.append(badge);card.append(status);
  if(r.referencia_tv){const source=node('details');source.append(node('summary','Origem TV'),node('span',r.referencia_tv.usuario+' · '+r.referencia_tv.id));card.append(source);}
  const actions=node('div');actions.className='customer-actions';actions.append(button('Editar',()=>form(r)),button('Excluir',async()=>{if(!await ask('Excluir '+r.nome+'?'))return;await mutate({tabela:'clientes',acao:'excluir',id:r.id,versao:r._versao});await load();notify('Cliente excluído.');}));
  if(validPhone(r.telefone)&&r.status!=='Pago'){const link=node('a','WhatsApp'),digits=String(r.telefone).replace(/\D/g,'');link.href='https://wa.me/'+([10,11].includes(digits.length)?'55'+digits:digits)+'?text='+encodeURIComponent('Olá, '+r.nome+'! Seu pagamento de '+money(r.valor)+(!r.data_vencimento?' está pendente':daysUntil(r.data_vencimento,today)<0?' venceu em '+brDate(r.data_vencimento):daysUntil(r.data_vencimento,today)===0?' vence hoje':' vence em '+brDate(r.data_vencimento))+'. Podemos confirmar?');link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Preparar cobrança de '+r.nome+' no WhatsApp');actions.append(link);}card.append(actions);grid.append(card);
 }
 const range=selected.length?' · Exibindo '+((currentPage-1)*pageSize+1)+'–'+Math.min(currentPage*pageSize,selected.length):'';const count=node('p',selected.length+' de '+rows.length+' clientes'+range);count.className='customer-list-count';count.setAttribute('role','status');$('rows').replaceChildren(count,selected.length?grid:node('p',rows.length?'Nenhum cliente encontrado com essa busca.':'Você ainda não tem clientes. Toque em Novo cliente para começar.'));syncPager();
}
function compactDueCards(grid){grid.classList.add('financial-grid');for(const card of grid.querySelectorAll('article')){card.classList.add('financial-compact');const actions=node('div');actions.className='record-actions';actions.append(...card.querySelectorAll('button'));card.append(actions);}return grid;}
function display(){renderSummary();if(table==='vencimentos')displayDue();else displayCustomers();}
function billCard(r,today){const paid=Boolean(r.pago),[text,tone]=dueLabel(r.data,paid,today),pill=node('span',text);pill.className='status-pill '+tone;const card=node('article');card.className='planning-card';card.append(node('h3',r.descricao),node('strong',money(r.valor)),node('p','Vencimento: '+brDate(r.data)),pill);
   card.append(button(paid?'Desfazer pagamento':'Marcar pago',async()=>{if(!await ask((paid?'Desfazer':'Confirmar')+' o pagamento de '+r.descricao+'?'))return;await mutate({tabela:'movimentacoes',acao:'editar',id:r.id,dados:{pago:!paid},versao:r._versao});await load();notify(paid?'Pagamento desfeito.':'Pagamento registrado.');}),button('Editar',()=>form(r)),button('Excluir',async()=>{if(!await ask('Excluir '+r.descricao+' de '+String(r.data).split('-').reverse().join('/')+'?'))return;await mutate({tabela:'movimentacoes',acao:'excluir',id:r.id,versao:r._versao});await load();notify('Vencimento excluído.');}));return card;}
function displayDue(){
 const month=periodFilter.value,items=dueRows(rows,month),query=searchInput.value.trim().toLocaleLowerCase('pt-BR'),grid=node('div');grid.className='planning-grid';
 const debtCards=dueInvoices(month),today=todayISO();
 let count=0;
 // Conta sem pagar de meses anteriores continua à vista até ser paga.
 const late=month===today.slice(0,7)&&stateFilter.value!=='done'?rows.filter(r=>!r.pago&&r.tipo==='Despesa'&&r.forma_pagamento!=='Cartão de Crédito'&&String(r.data||'')<month+'-01').sort((a,b)=>String(a.data).localeCompare(String(b.data))):[];
 if(late.length){const title=node('h2','Atrasadas de outros meses · '+money(late.reduce((s,r)=>s+Math.round(Number(r.valor)*100),0)/100));title.className='due-section-title late';grid.append(title);for(const r of late){count++;grid.append(billCard(r,today));}}
 for(const paid of [false,true]){
  const bills=items.filter(r=>Boolean(r.pago)===paid&&(!query||String(r.descricao||'').toLocaleLowerCase('pt-BR').includes(query))),invoices=debtCards.filter(r=>r.pago===paid&&(!query||r.card.nome_cartao.toLocaleLowerCase('pt-BR').includes(query)));
  if((stateFilter.value==='pending'&&paid)||(stateFilter.value==='done'&&!paid)||!bills.length&&!invoices.length)continue;
  const heading=node('h2',paid?'Pagos':'Pendentes');heading.className='due-section-title';grid.append(heading);
  for(const entry of invoices){count++;const card=node('article');card.className='planning-card';card.append(node('h3',entry.card.nome_cartao),node('strong',money(paid?entry.state.total:entry.state.pending)),node('p','Fatura: '+entry.state.status),node('p','Vence em '+invoiceDueDate(entry.card,entry.month).split('-').reverse().join('/')));card.append(button(paid?'Consultar fatura paga':'Consultar fatura',async()=>{invoiceCard=entry.card;openInvoice();invoiceMonth.value=entry.month;await consultInvoice();}),button(paid?'Desfazer pagamento':'Marcar pago',()=>changeDueInvoice(entry.card,entry.month,paid)));grid.append(card);}
  for(const r of bills){count++;grid.append(billCard(r,today));
  }
 }
 $('rows').replaceChildren(count?compactDueCards(grid):node('p',stateFilter.value==='pending'?'Nada pendente neste mês.':'Nenhum vencimento neste mês.'));filteredCount=0;syncPager();
}

async function changeDueInvoice(card,month,paid){const competencia=month.slice(5,7)+'/'+month.slice(0,4);const snapshot=await api({tabela:'cartoes',acao:'fatura',id:card.id,dados:{competencia}});if(!snapshot.registros.length||paid&&snapshot.registros.some(r=>!r.pago)||!paid&&snapshot.registros.every(r=>r.pago))throw Error('A situação da fatura mudou. Atualize a tela.');if(!await ask((paid?'Desfazer o pagamento':'Registrar o pagamento')+' da fatura de '+card.nome_cartao+' · '+competencia+'?'))return;await mutate({tabela:'cartoes',acao:paid?'reabrir_fatura':'quitar_fatura',id:card.id,dados:{competencia},versao:snapshot._versao});await load();notify(paid?'Pagamento da fatura desfeito.':'Pagamento da fatura registrado.');}
async function load(){updateModuleHeading();summaryCard.hidden=true;listFilters.hidden=true;pager.hidden=true;$('rows').replaceChildren(node('p','Carregando registros...'));const serial=++revision;const list=(tabela,dados={})=>api({tabela,acao:'listar',dados});let results;
 // Vêm todos os meses: trocar de mês é na hora e as contas atrasadas não somem.
 try{results=await Promise.all(table==='vencimentos'?[list('contas'),list('cartoes'),list('movimentacoes')]:[{registros:[]},{registros:[]},list('clientes')]);}catch(error){if(serial===revision)$('rows').replaceChildren(node('p','Não foi possível carregar esta tela. Verifique sua conexão e toque em Atualizar.'));throw error;}
 if(serial!==revision)return;const [a,c,data]=results;summaryCard.hidden=false;listFilters.hidden=false;accounts=a.registros;cards=c.registros;rows=data.registros;form();display();closeInvoice();invoiceCard=null;invoiceSnapshot=null;}
const invoicePanel=node('section');invoicePanel.className='card';invoicePanel.hidden=true;invoicePanel.id='invoice-panel';
const invoiceTitle=node('h2','Fatura'),invoiceLabel=node('label','Mês da fatura'),invoiceMonth=node('input');invoiceMonth.id='invoice-month';invoiceMonth.type='month';invoiceMonth.min='2020-01';invoiceMonth.max='2099-12';invoiceLabel.append(invoiceMonth);
const invoiceSummary=node('p'),invoiceItems=node('div'),invoiceSettle=button('Quitar fatura',async()=>{if(!invoiceSnapshot||!invoiceCard)return;const competence=invoiceMonth.value.slice(5,7)+'/'+invoiceMonth.value.slice(0,4);if(competence!==invoiceSnapshot.competencia)throw Error('Consulte a competência escolhida antes de quitar.');if(!await ask('Confirmar pagamento da fatura de '+invoiceCard.nome_cartao+'?'))return;await mutate({tabela:'cartoes',acao:'quitar_fatura',id:invoiceCard.id,dados:{competencia:competence},versao:invoiceSnapshot._versao});await consultInvoice();await load();notify('Fatura quitada.');});invoiceSettle.hidden=true;
const invoiceQuery=node('div');invoiceQuery.className='invoice-query';invoiceQuery.append(invoiceLabel,button('Consultar fatura',consultInvoice));invoicePanel.append(invoiceTitle,invoiceQuery,invoiceSummary,invoiceItems,node('div'));invoicePanel.lastChild.className='account-actions';invoicePanel.lastChild.append(button('Fechar fatura',()=>{closeInvoice();invoiceSnapshot=null;}),invoiceSettle);const invoiceDialog=node('dialog');invoiceDialog.className='fp-dialog fp-invoice';invoiceDialog.setAttribute('aria-label','Consultar fatura');$('rows').parentElement.before(invoiceDialog);invoiceDialog.append(invoicePanel);
function openInvoice(){invoicePanel.hidden=false;if(!invoiceDialog.open)invoiceDialog.showModal();}
function closeInvoice(){invoicePanel.hidden=true;if(invoiceDialog.open)invoiceDialog.close();}
invoiceDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});invoiceDialog.addEventListener('close',()=>{invoicePanel.hidden=true;invoiceSnapshot=null;invoiceDialog.querySelector('.modal-status')?.remove();});
async function consultInvoice(){invoiceSnapshot=null;invoiceSettle.hidden=true;invoiceItems.replaceChildren();invoiceSummary.textContent='Consultando...';if(!invoiceCard||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(invoiceMonth.value))throw Error('Escolha o mês da fatura.');const competencia=invoiceMonth.value.slice(5,7)+'/'+invoiceMonth.value.slice(0,4);const result=await api({tabela:'cartoes',acao:'fatura',id:invoiceCard.id,dados:{competencia}});invoiceSnapshot={...result,competencia};const pendingRows=result.registros.filter(m=>!m.pago),total=pendingRows.reduce((s,m)=>s+Math.round(Number(m.valor)*100),0)/100;invoiceTitle.textContent='Fatura · '+invoiceCard.nome_cartao+' · '+competencia;invoiceSummary.textContent=pendingRows.length+' compras pendentes · '+new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(total);const list=node('div');list.className='planning-grid';for(const r of result.registros){const item=node('article');item.className='planning-card';item.append(node('h3',r.descricao),node('strong',money(r.valor)),node('p',r.pago?'Pago':'Pendente'));list.append(item);}invoiceItems.append(list);invoiceSettle.hidden=pendingRows.length===0;}
for(const [value,label]of Object.entries(modules))$('module').append(new Option(label,value));
$('module').value=table;
$('module').addEventListener('change',()=>perform(async()=>{table=$('module').value;currentPage=1;searchInput.value='';stateFilter.value=table==='vencimentos'?'pending':'';await load();}));$('refresh').addEventListener('click',()=>{readCache.clear();perform(load);});formCancel.addEventListener('click',()=>{formVisible=false;form();});
$('form').addEventListener('submit',e=>{e.preventDefault();perform(async()=>{const dados={};for(const [key,,type]of definitions()){const raw=$('form').elements.namedItem(key).value;dados[key]=type==='number'||key.endsWith('_id')?(raw===''?null:Number(raw)):(key==='data_vencimento'&&raw===''?null:raw.trim());}
 if(table==='clientes'&&dados.telefone&&dados.telefone!==editing?.telefone&&!validPhone(dados.telefone))throw Error('Confira o telefone: use DDD e número, como 65 99999-9999.');
 if(table==='vencimentos'){await saveDue(dados);periodFilter.value=dados.data.slice(0,7);if(stateFilter.value==='done'&&!editing)stateFilter.value='pending';rememberContext();}
 else await mutate({tabela:table,acao:editing?'editar':'criar',...(editing?{id:editing.id,versao:editing._versao}:{}),dados});
 formVisible=false;currentPage=1;await load();notify('Salvo com sucesso.');});});
function rememberContext(){document.dispatchEvent(new CustomEvent('fp:context',{detail:{period:periodFilter.value}}));}
function restoreContext(raw){try{const {period}=JSON.parse(raw||'{}');if(typeof period==='string'&&/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(period))periodFilter.value=period;}catch{}}
periodFilter.addEventListener('change',rememberContext);
/*@inserir:importacao-tv*/
/*@inserir:atalhos-clientes*/
perform(load);
