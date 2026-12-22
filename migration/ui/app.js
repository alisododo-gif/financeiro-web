/*@inserir:mes-financeiro*/
/* Somente consultas: toda a autenticação e acesso a dados ocorre no Worker original.
 * Não salvar senhas, cookies ou chaves no navegador. */
'use strict';
const $ = (id) => document.getElementById(id);
const brl = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);
const months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const moduleNames = {movimentacoes:'Movimentações',contas:'Contas',cartoes:'Cartões',contas_receber:'Contas a receber',metas:'Metas',orcamentos:'Orçamentos',clientes:'Clientes'};
const labels = {id:'ID',data:'Data',tipo:'Tipo',descricao:'Descrição',valor:'Valor',pago:'Pago',categoria:'Categoria',forma_pagamento:'Pagamento',nome:'Nome',saldo:'Saldo',limite:'Limite',nome_cartao:'Cartão',status:'Situação',telefone:'Telefone',valor_alvo:'Meta',valor_poupado:'Acumulado',data_recebimento:'Recebimento',recebido:'Recebido',dia_vencimento:'Vencimento',dia_fechamento:'Fechamento',prazo:'Prazo'};
let activeTable='movimentacoes', page=1, navSerial=0, dashboardSerial=0, loadedMovements=null, loadedYear=null, invoiceSerial=0, receivableSerial=0, dueSerial=0, receivableRows=[];
let adminUsers=[],isAdmin=false,activeView='financeiro';
async function api(path, init={}) {
  const response=await fetch('/api/'+path,{credentials:'same-origin',cache:'no-store',...init});
  let data;
  try{data=await response.json()}catch{throw new Error('Resposta inesperada do servidor.');}
  if(!response.ok)throw new Error(data?.erro||'Não foi possível concluir a consulta.');
  return data;
}
function setMessage(id,msg,visible=true){const node=$(id);node.textContent=msg;const show=Boolean(visible)&&Boolean(msg);node.hidden=!show;node.classList.toggle('hidden',!show);}
function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
function show(user){document.dispatchEvent(new Event('fp:session-reset'));
  $('login-panel').classList.toggle('hidden',!!user);
  $('app-panel').classList.toggle('hidden',!user);
  if(!user){loadedMovements=null;loadedYear=null;loadedCards=[];invoiceSerial++;receivableSerial++;dueSerial++;receivableRows=[];$('receivables-csv').disabled=true;isAdmin=false;adminUsers=[];activeView='financeiro';$('admin-view-btn').classList.add('hidden');labRows=[];labSeq++;$('lab-table').replaceChildren();$('status').textContent='Homologação • Finanças reais em consulta';launchAccounts=[];launchCards=[];launchRefresh++;$('launch-account').replaceChildren();hideLaunchPreview();manageCurrent=null;manageToken++;manageReset();return;}
  $('status').textContent='Conectado • Finanças reais em consulta';
  $('welcome-title').textContent='Olá, '+String(user.usuario||'usuário');
  document.getElementById('app-panel').dataset.navigationOwner=String(user.id);isAdmin=user.admin===true;$('admin-view-btn').classList.toggle('hidden',!isAdmin);switchView('financeiro');
  dashboard();
}
async function login(event){
  event.preventDefault();setMessage('login-error','',false);
  const btn=$('login-btn');btn.disabled=true;btn.textContent='Verificando...';
  try{
    await api('login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usuario:$('usuario').value,senha:$('senha').value})});
    $('senha').value='';try{localStorage.setItem('fp-last-activity',String(Date.now()));}catch{}location.replace('/app');
  }catch(error){setMessage('login-error',error.message);}finally{btn.disabled=false;btn.textContent='Entrar com segurança';}
}
async function logout(){try{await api('logout',{method:'POST'});document.dispatchEvent(new Event('fp:session-reset'));location.replace('/app');}catch(error){setMessage('app-error','Nao foi possivel sair. Tente novamente.');}}
function applyPeriod(){
 const now=new Intl.DateTimeFormat('en-US',{timeZone:'America/Cuiaba',month:'2-digit',year:'numeric'}).formatToParts(new Date());
 const m=now.find(x=>x.type==='month')?.value||'01',y=now.find(x=>x.type==='year')?.value||'2026';
 $('month').value=m;$('invoice-month').value=m;$('receivables-month').value=m;$('due-month').value=m;if([...$('year').options].some(x=>x.value===y))$('year').value=y;if([...$('invoice-year').options].some(x=>x.value===y))$('invoice-year').value=y;for(const target of ['receivables-year','due-year'])if([...$(target).options].some(x=>x.value===y))$(target).value=y;
}
function periodQuery(){return new URLSearchParams({mes:$('month').value,ano:$('year').value});}
async function dashboard(){
 const token=++dashboardSerial,mes=$('month').value,ano=$('year').value;
 $('period-caption').textContent=(mes==='Todos'?'Ano inteiro':months[Number(mes)-1])+' / '+ano;
 setMessage('app-error','',false);
 for(const id of ['income','expense','balance','efficiency'])$(id).textContent='...';
 try{
   const data=await api('dashboard?'+periodQuery());if(token!==dashboardSerial)return;
   $('income').textContent=brl(data.receitas);
   $('expense').textContent=brl(data.despesas);
   $('balance').textContent=brl(data.saldo);
   $('efficiency').textContent=((Number(data.receitas)>0?Number(data.saldo)/Number(data.receitas)*100:0)).toFixed(1).replace('.',',')+'%';
 }catch(error){if(token===dashboardSerial){setMessage('app-error','Não foi possível atualizar o Dashboard: '+error.message);for(const id of ['income','expense','balance','efficiency'])$(id).textContent='—';}}
 renderCharts().catch(()=>{});
}
function tableFilter(rows){if(activeTable!=='movimentacoes')return rows;const ano=$('year').value,mes=$('month').value;
  // O extrato antigo filtra pela data da movimentação, não mês da fatura.
  return rows.filter(x=>String(x.data||'').startsWith(mes==='Todos'?ano+'-':ano+'-'+mes+'-'));
}
let fpMovementRead=null,fpMovementEpoch=0,fpMovementLoaded=0,fpDashboardDirty=false;
async function allMovements(){
 const year=$('year').value,epoch=fpMovementEpoch;
 if(loadedMovements!==null&&loadedYear===year&&Date.now()-fpMovementLoaded<120000)return loadedMovements;
 if(fpMovementRead?.year===year&&fpMovementRead.epoch===epoch)return fpMovementRead.promise;
 const promise=(async()=>{const response=await api('financeiro/ano?'+new URLSearchParams({ano:year}));
 if(!Array.isArray(response.registros))throw Error('Extrato anual indisponível.');
 if(epoch===fpMovementEpoch&&year===$('year').value){loadedMovements=response.registros;loadedYear=year;fpMovementLoaded=Date.now();}
 return response.registros;})();
 fpMovementRead={year,epoch,promise};try{return await promise;}finally{if(fpMovementRead?.promise===promise)fpMovementRead=null;}
}
function renderFlow(rows){
 const year=$('year').value,rec=Array(12).fill(0),des=Array(12).fill(0);
 for(const m of rows){const d=(financialMonth(m)+'-01');if(!d.startsWith(year+'-'))continue;
  const month=Number(d.slice(5,7))-1;if(month<0||month>11)continue;
  const value=Number(m.valor||0);if(!Number.isFinite(value))continue;
  if(m.tipo==='Receita')rec[month]+=value;else if(m.tipo==='Despesa')des[month]+=value;
 }
 const max=Math.max(...rec,...des,1),chart=$('chart');chart.replaceChildren();
 for(let i=0;i<12;i++){
  const group=el('div','chart-group'),bars=el('div','chart-bars');
  for(const [value,kind,display] of [[rec[i],'', 'Receitas'],[des[i],'des','Despesas']]){
   const bar=el('div','chart-bar '+kind);bar.style.height=Math.max(1,value/max*175)+'px';bar.title=display+' '+months[i]+': '+brl(value);bars.append(bar);
  }
  group.append(bars,el('small','',months[i]));chart.append(group);
 }
}
function renderCategories(rows){
 const mes=$('month').value,ano=$('year').value,byCategory=new Map();
 // Categorias do extrato por data. Painel anual/ano financeiro lê mes_fatura na API original.
 for(const m of rows){const d=(financialMonth(m)+'-01');if(!d.startsWith(mes==='Todos'?ano+'-':ano+'-'+mes+'-')||m.tipo!=='Despesa')continue;
  const cat=String(m.categoria||'Sem categoria'),value=Number(m.valor||0);if(!Number.isFinite(value))continue;
  byCategory.set(cat,(byCategory.get(cat)||0)+value);
 }
 const data=[...byCategory.entries()].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);
 const target=$('categories');target.replaceChildren();
 if(!data.length){target.append(el('p','muted','Nenhuma despesa no extrato deste período.'));return;}
 const max=Math.max(data[0].value,1);
 for(const item of data.slice(0,6)){
  const row=el('div','category-row'),heading=el('div','category-name');heading.append(el('span','',item.name),el('b','',brl(item.value)));
  const prog=el('div','progress'),fill=el('span','');fill.style.width=Math.max(0,Math.min(100,item.value/max*100))+'%';prog.append(fill);row.append(heading,prog);target.append(row);
 }
}
async function renderCharts(){
 const serial=dashboardSerial,year=$('year').value,month=$('month').value;
 try{const records=await allMovements();if(serial!==dashboardSerial||year!==$('year').value||month!==$('month').value)return;
  renderFlow(records);renderCategories(records);
 }catch(error){if(serial!==dashboardSerial)return;for(const id of ['chart','categories'])$(id).replaceChildren(el('p','muted','Gráfico indisponível: '+error.message));}
}
function renderRows(rows){
 const area=$('table-area');area.replaceChildren();
 if(!rows.length){area.append(el('p','muted','Nenhum registro encontrado no período.'));return;}
 const table=el('table'),thead=el('thead'),tr=el('tr');
 const cols=Object.keys(rows[0]).filter(key=>!['usuario_id','conta_id','cartao_id','senha'].includes(key));
 for(const col of cols)tr.append(el('th','',labels[col]||col));if(activeTable==='movimentacoes')tr.append(el('th','','Ações'));thead.append(tr);table.append(thead);
 const tbody=el('tbody');for(const row of rows){const rowNode=el('tr');for(const c of cols){let value=row[c];
  if(['valor','saldo','limite','valor_alvo','valor_poupado'].includes(c))value=brl(value);
  else if(typeof value==='boolean')value=value?'Sim':'Não';
  else if(value===null||value===undefined)value='—';
  else if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))value=value.slice(8)+'/'+value.slice(5,7)+'/'+value.slice(0,4);
  rowNode.append(el('td','',String(value)));
 }
 if(activeTable==='movimentacoes'&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0){
  const cell=el('td');const button=el('button','manage-inline-action','🛠️ Gerenciar');
  button.type='button';button.dataset.manageId=String(row.id);cell.append(button);rowNode.append(cell);
 }
 tbody.append(rowNode);}table.append(tbody);area.append(table);
}
async function loadTable(){
 const serial=++navSerial,table=activeTable;
 $('table-area').textContent='Consultando...';$('pager').classList.add('hidden');
 try{
  let rows,totalPages=1,displayPage=page;
  if(table==='movimentacoes'){
   const records=tableFilter(await allMovements());
   totalPages=Math.max(1,Math.ceil(records.length/100));if(page>totalPages)page=totalPages;
   displayPage=page;rows=records.slice((page-1)*100,page*100);
  }else{const response=await api(table);rows=response.registros||[];}
  if(serial!==navSerial||table!==activeTable)return;
  renderRows(rows);$('pager').classList.toggle('hidden',table!=='movimentacoes');
  if(table==='movimentacoes'){
   $('page-text').textContent='Página '+displayPage+' de '+totalPages;
   $('prev-btn').disabled=displayPage<=1;$('next-btn').disabled=displayPage>=totalPages;
  }
 }catch(error){if(serial===navSerial)$('table-area').textContent='Falha na consulta: '+error.message;}
}
function setTable(event){const target=event.target.closest('button[data-table]');if(!target)return;
 activeTable=target.dataset.table;page=1;
 for(const btn of $('tabs').querySelectorAll('button'))btn.classList.toggle('active',btn===target);
 $('table-title').textContent=moduleNames[activeTable]||activeTable;loadTable();
}
function onPeriod(){page=1;dashboard();if(activeTable==='movimentacoes')loadTable();}
function bind(){
 $('finance-view-btn').addEventListener('click',()=>switchView('financeiro'));
 $('invoices-view-btn').addEventListener('click',()=>{switchView('faturas');loadInvoices();});
 $('receivables-view-btn').addEventListener('click',()=>{switchView('receber');loadReceivables();});
 $('due-view-btn').addEventListener('click',()=>{switchView('vencimentos');loadDue();});
 for(const id of ['receivables-month','receivables-year','receivables-status'])$(id).addEventListener('change',loadReceivables);
 $('receivables-refresh').addEventListener('click',loadReceivables);
 $('receivables-csv').addEventListener('click',exportReceivablesCsv);
 for(const id of ['due-month','due-year'])$(id).addEventListener('change',loadDue);
 $('due-refresh').addEventListener('click',loadDue);
 $('invoice-card').addEventListener('change',loadInvoices);
 $('invoice-month').addEventListener('change',loadInvoices);
 $('invoice-year').addEventListener('change',loadInvoices);
 $('invoice-refresh').addEventListener('click',()=>loadInvoices(true));
 $('launch-view-btn').addEventListener('click',()=>{switchView('lancar');loadLaunchAccounts()});
 $('manage-view-btn').addEventListener('click',()=>switchView('gestao'));
 $('lab-view-btn').addEventListener('click',()=>{switchView('laboratorio');loadLab()});
 $('lab-form').addEventListener('submit',createLab);
 $('lab-refresh').addEventListener('click',loadLab);
 $('lab-table').addEventListener('click',labAction);
 $('lab-form').addEventListener('input',()=>labDraftKey=null);
 $('manage-search').addEventListener('click',loadManagement);
 $('manage-form').addEventListener('submit',previewManagement);
 $('manage-id').addEventListener('input',()=>{manageCurrent=null;manageToken++;manageReset();});
 $('manage-action').addEventListener('change',renderManageAction);
 $('table-area').addEventListener('click',event=>{const btn=event.target.closest('button[data-manage-id]');if(!btn)return;
   $('manage-id').value=btn.dataset.manageId;switchView('gestao');loadManagement();});
 $('launch-form').addEventListener('submit',previewLaunch);
 $('launch-payment').addEventListener('change',renderLaunchAccounts);
 $('launch-mode').addEventListener('change',renderLaunchMode);
 $('launch-type').addEventListener('change',renderLaunchCategories);
 $('launch-description-choice').addEventListener('change',renderLaunchDescription);
 $('admin-view-btn').addEventListener('click',()=>{if(isAdmin){switchView('admin');loadAdmin();}});
 $('admin-refresh').addEventListener('click',loadAdmin);
 $('backup-form').addEventListener('submit',exportEncryptedBackup);
 $('backup-verify-form').addEventListener('submit',verifyEncryptedBackup);
 $('admin-search').addEventListener('input',renderAdminUsers);
 $('admin-create-form').addEventListener('submit',createAdminUser);
 $('admin-tbody').addEventListener('click',adminTableAction);
 $('admin-pending').addEventListener('click',adminPendingAction);
 $('login-form').addEventListener('submit',login);$('logout-btn').addEventListener('click',logout);
 $('month').addEventListener('change',onPeriod);$('year').addEventListener('change',onPeriod);
 $('tabs').addEventListener('click',setTable);$('refresh-btn').addEventListener('click',()=>{loadedMovements=null;loadedYear=null;dashboard();loadTable();});
 $('prev-btn').addEventListener('click',()=>{if(page>1){page--;loadTable();}});
 $('next-btn').addEventListener('click',()=>{page++;loadTable();});
}
/* Inicialização executada após a definição dos módulos e constantes. */


// Consultas de faturas são resolvidas no backend a partir da sessão autenticada.
let loadedCards=[];
async function loadInvoices(refresh=false){
 if(activeView!=='faturas')return;
 const seq=++invoiceSerial;
 setMessage('invoice-error','',false);
 for(const id of ['invoice-total','invoice-available','invoice-limit'])$(id).textContent='…';
 $('invoice-area').replaceChildren(el('p','muted','Consultando fatura...'));
 try{
  if(refresh||!loadedCards.length){
   const all=await api('cartoes');
   loadedCards=Array.isArray(all.registros)?all.registros:[];
   const input=$('invoice-card'),old=input.value;
   input.replaceChildren(el('option','', 'Selecione um cartão'));
   input.firstChild.value='';
   for(const card of loadedCards){const option=el('option','',card.nome_cartao||'Cartão');option.value=String(card.id);input.append(option);}
   input.value=loadedCards.some(v=>String(v.id)===old)?old:String(loadedCards[0]?.id||'');
  }
  if(seq!==invoiceSerial)return;
  const cardId=$('invoice-card').value;
  if(!cardId){
   $('invoice-area').replaceChildren(el('p','invoice-empty','Nenhum cartão cadastrado nesta conta.'));
   $('invoice-status').textContent='Sem cartão';$('invoice-cycle').textContent='';
   for(const id of ['invoice-total','invoice-available','invoice-limit'])$(id).textContent='—';
   return;
  }
  const params=new URLSearchParams({cartao_id:cardId,mes:$('invoice-month').value,ano:$('invoice-year').value});
  const result=await api('financeiro/fatura?'+params);
  if(seq!==invoiceSerial)return;
  $('invoice-total').textContent=brl(result.total);
  $('invoice-available').textContent=brl(result.limite_disponivel);
  $('invoice-limit').textContent=brl(result.cartao?.limite);
  $('invoice-status').textContent=result.quantidade===0?'Sem compras':result.pago?'✅ Fatura paga':'⏳ '+brl(result.pendente)+' pendente';
  const dt=s=>String(s||'').replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3/$2/$1');
  $('invoice-cycle').textContent=`${result.cartao.nome} · Fecha dia ${result.cartao.dia_fechamento} · Vence dia ${result.cartao.dia_vencimento} · Período de compras ${dt(result.ciclo.inicio)} até ${dt(result.ciclo.fim)}. Compras a partir de ${dt(result.ciclo.virada)} entram na fatura seguinte.`;
  const container=$('invoice-area');container.replaceChildren();
  if(!result.compras?.length){container.append(el('p','invoice-empty','Nenhuma compra registrada para esta fatura.'));return;}
  const table=el('table'),header=el('thead'),thRow=el('tr');
  for(const label of ['Data','Descrição','Categoria','Valor','Situação'])thRow.append(el('th','',label));
  header.append(thRow);table.append(header);
  const body=el('tbody');
  for(const item of result.compras){
   const row=el('tr');
   for(const value of [dt(item.data),item.descricao||'—',item.categoria||'—',brl(item.valor),item.pago?'Pago':'Pendente'])row.append(el('td','',value));
   body.append(row);
  }
  table.append(body);container.append(table);
 }catch(error){
  if(seq!==invoiceSerial)return;
  setMessage('invoice-error','Falha ao consultar faturas: '+error.message);
  $('invoice-area').replaceChildren(el('p','invoice-empty','Não foi possível carregar as compras.'));
  for(const id of ['invoice-total','invoice-available','invoice-limit'])$(id).textContent='—';
 }
}

// Administração: dados nunca são obtidos diretamente do navegador ao Supabase.
// A API valida a sessão existente, além de is_admin/role no Supabase.
function switchView(next){
 if(next==='admin'&&!isAdmin)return;
 activeView=next;
 $('finance-content').classList.toggle('hidden',next!=='financeiro');
 $('invoices-content').classList.toggle('hidden',next!=='faturas');
 $('receivables-content').classList.toggle('hidden',next!=='receber');
 $('due-content').classList.toggle('hidden',next!=='vencimentos');
 $('admin-content').classList.toggle('hidden',next!=='admin');
 $('finance-view-btn').classList.toggle('view-active',next==='financeiro');
 $('invoices-view-btn').classList.toggle('view-active',next==='faturas');
 $('receivables-view-btn').classList.toggle('view-active',next==='receber');
 $('due-view-btn').classList.toggle('view-active',next==='vencimentos');
 $('admin-view-btn').classList.toggle('view-active',next==='admin');
 $('manage-content').classList.toggle('hidden',next!=='gestao');
 $('manage-view-btn').classList.toggle('view-active',next==='gestao');
 $('launch-content').classList.toggle('hidden',next!=='lancar');
 $('launch-view-btn').classList.toggle('view-active',next==='lancar');
 $('lab-content').classList.toggle('hidden',next!=='laboratorio');
 $('lab-view-btn').classList.toggle('view-active',next==='laboratorio');
}
function adminMessage(text,success=false){const dialog=document.getElementById('admin-create-form')?.closest('dialog');if(dialog?.open){let message=dialog.querySelector('.admin-modal-message');if(!message){message=document.createElement('p');message.className='admin-modal-message';message.setAttribute('role','status');dialog.append(message);}message.textContent=text;}
 setMessage(success?'admin-success':'admin-error',text,!!text);
 if(success)setMessage('admin-error','',false);else setMessage('admin-success','',false);
}
function adminStatus(status){return status==='ativo'?'Ativo':status==='pendente'?'Pendente':'Inativo';}
async function loadAdmin(){
 if(!isAdmin)return;
 adminMessage('');$('admin-tbody').replaceChildren(el('tr','',undefined));
 $('admin-tbody').firstChild.append(el('td','', 'Atualizando usuários...'));
 try{
  const payload=await api('admin/usuarios');
  adminUsers=Array.isArray(payload.usuarios)?payload.usuarios:[];
  $('admin-total').textContent=String(payload.resumo?.total??0);
  $('admin-ativos').textContent=String(payload.resumo?.ativos??0);
  $('admin-pendentes').textContent=String(payload.resumo?.pendentes??0);
  $('admin-mrr').textContent=brl(payload.resumo?.mrr??0);
  renderAdminUsers();renderPendingAdmin();
 }catch(err){adminUsers=[];adminMessage(err.message);
  $('admin-tbody').replaceChildren(el('tr',''));$('admin-tbody').firstChild.append(el('td','',err.message));
  $('admin-pending').replaceChildren(el('p','muted','Usuários ainda não disponíveis.'));
 }
}
function adminActionButton(text,action,user,extra=''){
 const b=el('button',extra,text);
 b.type='button';b.dataset.action=action;b.dataset.userId=String(user.id);
 return b;
}
function renderPendingAdmin(){
 const pending=adminUsers.filter(u=>u.status==='pendente'&&u.is_admin!==true&&u.role!=='admin');
 const root=$('admin-pending');root.replaceChildren();
 if(!pending.length){root.append(el('p','muted','Nenhum cliente aguardando liberação.'));return;}
 for(const user of pending){
  const card=el('div','admin-pending-user');card.append(el('b','',user.usuario));
  card.append(el('small','',`Mensalidade: ${brl(user.valor_mensalidade)} · Telefone: ${user.telefone||'—'}`));
  const acts=el('div','admin-actions');acts.style.marginTop='12px';
  acts.append(adminActionButton('✅ Ativar','ativar',user),adminActionButton('✏️ Mensalidade','mensalidade',user,'light'));
  card.append(acts);root.append(card);
 }
}
function renderAdminUsers(){
 const filter=$('admin-search').value.trim().toLocaleLowerCase('pt-BR');
 const root=$('admin-tbody');root.replaceChildren();
 const found=adminUsers.filter(u=>u.is_admin!==true&&u.role!=='admin'&&String(u.usuario).toLocaleLowerCase('pt-BR').includes(filter));
 if(!found.length){const row=el('tr','');const cell=el('td','','Nenhum cliente encontrado.');cell.colSpan=5;row.append(cell);root.append(row);return;}
 for(const user of found){
  const row=el('tr','admin-row');row.append(el('td','',user.usuario));
  const statusCell=el('td',''),badge=el('span','admin-badge '+user.status,adminStatus(user.status));statusCell.append(badge);row.append(statusCell);
  row.append(el('td','',user.telefone||'—'),el('td','admin-monetary',brl(user.valor_mensalidade)));
  const cell=el('td',''),actions=el('div','admin-actions');
  actions.append(adminActionButton(user.status==='ativo'?'🚫 Suspender':'✅ Ativar',user.status==='ativo'?'suspender':'ativar',user));
  actions.append(adminActionButton('💵 Mensalidade','mensalidade',user,'light'),adminActionButton('📞 Telefone','telefone',user,'light'));
  actions.append(adminActionButton('🗑 Excluir','excluir',user,'danger'));
  cell.append(actions);row.append(cell);root.append(row);
 }
}
async function adminWrite(path,method,data){
 return api(path,{method,headers:{'content-type':'application/json','x-financeiro-admin':'1'},body:JSON.stringify(data)});
}
async function createAdminUser(event){
 event.preventDefault();if(!isAdmin)return;
 const btn=event.currentTarget.querySelector('button[type=submit]');
 const username=$('new-usuario').value.trim(),pass=$('new-senha').value;
 const mensalidade=Number($('new-mensalidade').value);
 if(pass.length<8){adminMessage('A senha inicial deve ter pelo menos 8 caracteres.');return;}
 const data={usuario:username,senha:pass,telefone:$('new-telefone').value.trim(),valor_mensalidade:mensalidade,status:$('new-status').value};
 btn.disabled=true;
 try{await adminWrite('admin/usuarios','POST',data);$('admin-create-form').reset();$('new-senha').value='';$('admin-create-form').closest('dialog')?.close();
  await loadAdmin();adminMessage('Cliente criado. As permissões e a situação foram registradas.',true);
 }catch(err){adminMessage(err.message)}finally{btn.disabled=false}
}
async function adminPendingAction(event){return adminActionFromClick(event)}
async function adminTableAction(event){return adminActionFromClick(event)}
async function adminActionFromClick(event){
 const btn=event.target.closest('button[data-action]');if(!btn||!isAdmin)return;
 const user=adminUsers.find(u=>String(u.id)===btn.dataset.userId);if(!user)return;
 const name=user.usuario,action=btn.dataset.action;
 let method='PATCH',payload={};
 if(action==='ativar'||action==='suspender'){
  payload={status:action==='ativar'?'ativo':'inativo'};
  if(!await window.fpDialog(`${action==='ativar'?'Ativar':'Suspender'} o acesso de ${name}?`))return;
 }else if(action==='mensalidade'){
  const result=await window.fpPrompt(`Nova mensalidade de ${name} (R$):`,String(Number(user.valor_mensalidade||0).toFixed(2)));
  if(result===null)return;const val=Number(result.replace(',','.'));
  if(!Number.isFinite(val)||val<0||val>1000000){adminMessage('Mensalidade inválida.');return;}
  payload={valor_mensalidade:Math.round(val*100)/100};
 }else if(action==='telefone'){
  const phone=await window.fpPrompt(`Telefone atualizado de ${name}:`,user.telefone||'');if(phone===null)return;
  payload={telefone:phone.trim()};
 }else if(action==='excluir'){
  const typed=await window.fpPrompt('Excluir o usuário '+name+'? Digite o nome exato para continuar.');
  if(typed===null)return;
  if(typed!==name){adminMessage('O nome informado não confere. Nada foi excluído.');return;}
  btn.disabled=true;
  try{
   const preview=await adminWrite('admin/usuarios/'+encodeURIComponent(user.id)+'/exclusao','POST',{confirmar:typed});
   const labels={movimentacoes:'movimentações',recebimentos:'recebimentos',clientes:'clientes',cartoes:'cartões',contas:'contas',metas:'metas',orcamentos:'orçamentos',operacoes:'operações',permissoes:'permissões',atalhos:'acessos de atalhos',alertas:'alertas',historico_acesso:'registros de acesso'};
   const summary=Object.entries(preview.contagens||{}).filter(([,n])=>n>0).map(([key,n])=>n+' '+(labels[key]||key)).join(', ');
   const question=preview.total>0?'Confirma excluir '+name+' e TODOS os dados vinculados? Serão removidos: '+summary+'. Não há desfazer.':'Confirma excluir definitivamente '+name+'? Não há dados vinculados e não há desfazer.';
   if(!await window.fpDialog(question))return;
   await adminWrite('admin/usuarios/'+encodeURIComponent(user.id),'DELETE',{confirmar:typed,apagar_dados:preview.total>0,versao:preview.versao});
   await loadAdmin();adminMessage('Usuário e dados vinculados excluídos.',true);
  }catch(error){adminMessage(error.message);}finally{btn.disabled=false;}
  return;
 }else{return;}
 btn.disabled=true;
 try{await adminWrite('admin/usuarios/'+encodeURIComponent(user.id),method,payload);
  await loadAdmin();adminMessage(`Operação concluída para ${name}.`,true);
 }catch(err){adminMessage(err.message)}finally{btn.disabled=false}
}

/* Fase 11 — novos módulos somente leitura: contas a receber e vencimentos.
 * Os dados vêm do Worker (sessão HttpOnly); nenhum SELECT é feito diretamente no navegador. */
const ptDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(String(date||''))?`${date.slice(8)}/${date.slice(5,7)}/${date.slice(0,4)}`:'—';
function noticeRows(targetId, message){$(targetId).replaceChildren(el('p','muted',message));}
function dataTable(targetId, headers, rows){
 const container=$(targetId);container.replaceChildren();
 if(!rows.length){container.append(el('p','muted','Nenhum registro encontrado para este mês.'));return;}
 const table=el('table'),head=el('thead'),row=el('tr');
 for(const name of headers)row.append(el('th','',name));head.append(row);table.append(head);
 const body=el('tbody');for(const values of rows){const tr=el('tr','');for(const value of values){
  const td=el('td','');if(value instanceof HTMLElement)td.append(value);else td.textContent=String(value??'—');tr.append(td);
 }body.append(tr)}table.append(body);container.append(table);
}
function statusBadge(name){
 const text=name==='recebido'?'✅ Recebido':name==='atrasado'?'🔴 Data ultrapassada':name==='paga'?'✅ Paga':name==='vencida'?'🔴 Vencida':'⏳ Pendente';
 return el('span','fp-status '+(['recebido','paga'].includes(name)?'paid':['atrasado','vencida'].includes(name)?'late':''),text);
}
async function loadReceivables(){
 if(activeView!=='receber')return;
 const seq=++receivableSerial,params=new URLSearchParams({ano:$('receivables-year').value,mes:$('receivables-month').value,situacao:$('receivables-status').value});
 $('receivables-csv').disabled=true;receivableRows=[];setMessage('receivables-error','',false);
 noticeRows('receivables-list','Consultando os recebimentos...');
 for(const id of ['receivables-total','receivables-pending','receivables-paid','receivables-overdue'])$(id).textContent='…';
 try{
  const res=await api('financeiro/recebimentos?'+params);
  if(seq!==receivableSerial||activeView!=='receber')return;
  const sum=res.resumo||{};
  $('receivables-total').textContent=brl(sum.total);
  $('receivables-pending').textContent=brl(sum.pendente);
  $('receivables-paid').textContent=brl(sum.recebido);
  $('receivables-overdue').textContent=brl(sum.atrasado);
  $('receivables-count').textContent=`${res.quantidade??0} registro(s) exibido(s)`;
  receivableRows=Array.isArray(res.registros)?res.registros:[];
  const tableRows=receivableRows.map(row=>[
   ptDate(row.data_recebimento),row.descricao||'—',brl(row.valor),statusBadge(row.situacao)
  ]);
  dataTable('receivables-list',['Data prevista','Descrição','Valor','Situação'],tableRows);
  $('receivables-csv').disabled=!receivableRows.length;
 }catch(error){
  if(seq!==receivableSerial)return;
  setMessage('receivables-error','Falha ao consultar recebimentos: '+error.message);
  noticeRows('receivables-list','A consulta não pôde ser concluída. Nenhum dado foi alterado.');
  for(const id of ['receivables-total','receivables-pending','receivables-paid','receivables-overdue'])$(id).textContent='—';
 }
}
function csvCell(value){
 let raw=String(value??'').replace(/\r|\n/g,' ');
 // Previne injeção de fórmulas ao abrir CSV no Excel/LibreOffice.
 if(/^[\s]*[=+\-@\t]/.test(raw))raw="'"+raw;
 return '"'+raw.replace(/"/g,'""')+'"';
}
function exportReceivablesCsv(){
 if(activeView!=='receber'||!receivableRows.length)return;
 const lines=[['Data prevista','Descrição','Valor (R$)','Situação']];
 for(const r of receivableRows)lines.push([ptDate(r.data_recebimento),r.descricao||'',Number(r.valor||0).toFixed(2).replace('.',','),r.situacao]);
 const output='\ufeff'+lines.map(row=>row.map(csvCell).join(';')).join('\r\n');
 const blob=new Blob([output],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a','');
 a.href=url;a.download=`FinanceiroPro_Receber_${$('receivables-year').value}_${$('receivables-month').value}.csv`;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function loadDue(){
 if(activeView!=='vencimentos')return;
 const seq=++dueSerial,params=new URLSearchParams({ano:$('due-year').value,mes:$('due-month').value});
 setMessage('due-error','',false);noticeRows('due-invoice-list','Consultando faturas...');noticeRows('due-bills-list','Consultando lançamentos...');
 for(const id of ['due-invoices','due-bills','due-total'])$(id).textContent='…';
 try{
  const res=await api('financeiro/vencimentos?'+params);
  if(seq!==dueSerial||activeView!=='vencimentos')return;
  $('due-invoices').textContent=String(res.resumo?.faturas??0);
  $('due-bills').textContent=String(res.resumo?.lancamentos??0);
  $('due-total').textContent=brl(res.resumo?.total_pendente);
  dataTable('due-invoice-list',['Cartão','Vencimento','Pendente','Situação'],(res.faturas||[]).map(x=>[
   x.nome_cartao||'Cartão',ptDate(x.vencimento),brl(x.pendente),statusBadge(x.situacao)
  ]));
  dataTable('due-bills-list',['Descrição','Data lançamento*','Valor'],(res.boletos_recorrentes||[]).map(x=>[
   x.descricao||'—',ptDate(x.data_lancamento),brl(x.valor)
  ]));
 }catch(error){
  if(seq!==dueSerial)return;
  setMessage('due-error','Falha ao consultar vencimentos: '+error.message);
  noticeRows('due-invoice-list','Não foi possível carregar as faturas.');noticeRows('due-bills-list','Não foi possível carregar os lançamentos.');
  for(const id of ['due-invoices','due-bills','due-total'])$(id).textContent='—';
 }
}

// A prévia faz validação duplicada no servidor; nenhuma chamada financeira de escrita é permitida.
/* Fase 13 — leitura e simulação das ações que o Streamlit aplica aos lançamentos. */
let manageCurrent=null,manageToken=0;
function manageReset(){
 $('manage-form').classList.add('hidden');$('manage-result').classList.add('hidden');
 setMessage('manage-error','',false);
 $('manage-current').textContent='Escolha um lançamento pelo ID ou clique em “Gerenciar” no extrato financeiro.';
 $('manage-diff').replaceChildren();
}
function renderManageAction(){
 const editing=$('manage-action').value==='editar_categoria';
 $('manage-category-label').classList.toggle('hidden',!editing);
 $('manage-result').classList.add('hidden');
}
async function loadManagement(){
 const id=String($('manage-id').value),seq=++manageToken;
 manageReset();
 if(!/^\d{1,10}$/.test(id)||Number(id)<1){setMessage('manage-error','Informe o ID numérico de um lançamento.');return;}
 $('manage-current').textContent='Consultando lançamento...';
 try{
  const data=await api('planejamento/alteracao?'+new URLSearchParams({id}));
  if(seq!==manageToken||id!==$('manage-id').value)return;
  manageCurrent=data.registro;
  $('manage-current').textContent=`ID ${manageCurrent.id} · ${manageCurrent.descricao} · ${brl(manageCurrent.valor)} · ${manageCurrent.data} · ${manageCurrent.pago?'Pago':'Pendente'} · ${manageCurrent.forma_pagamento}`;
  const opts=$('manage-category');opts.replaceChildren();
  for(const cat of launchCategories[manageCurrent.tipo]||[]){const option=el('option','',cat);option.value=cat;opts.append(option);}
  if([...(opts.options)].some(o=>o.value===manageCurrent.categoria))opts.value=manageCurrent.categoria;
  $('manage-action').value='marcar_pago';$('manage-form').classList.remove('hidden');renderManageAction();
 }catch(err){if(seq!==manageToken)return;setMessage('manage-error',err.message);$('manage-current').textContent='Não foi possível encontrar este lançamento.';}
}
async function previewManagement(e){
 e.preventDefault();if(!manageCurrent){setMessage('manage-error','Consulte um lançamento primeiro.');return;}
 const id=manageCurrent.id,action=$('manage-action').value,seq=++manageToken;
 setMessage('manage-error','',false);$('manage-result').classList.add('hidden');
 const submit=$('manage-submit');submit.disabled=true;submit.textContent='Calculando prévia...';
 try{
  const response=await api('planejamento/alteracao',{method:'POST',headers:{'content-type':'application/json','x-financeiro-preview':'1'},
    body:JSON.stringify({id,acao:action,categoria:$('manage-category').value})});
  if(seq!==manageToken)return;
  $('manage-diff').replaceChildren();
  if(action==='quitar_fatura'){
   $('manage-summary').textContent=`Fatura ${response.competencia} · ${response.resumo.quantidade_na_fatura} compra(s) · ${response.resumo.quantidade_afetada} baixa(s) previstas · Valor pendente: ${brl(response.resumo.total_pendente)}`;
   const table=el('table'),h=el('tr');for(const t of ['ID','Compra','Valor','Situação atual','Na prévia'])h.append(el('th','',t));const head=el('thead');head.append(h);table.append(head);
   const body=el('tbody');for(const item of response.itens){const row=el('tr');for(const t of [item.id,item.descricao||'—',brl(item.valor),item.pago?'Pago':'Pendente',item.alteraria?'Marcar pago':'Sem mudança'])row.append(el('td','',String(t)));body.append(row);}table.append(body);$('manage-diff').append(table);
  }else{
   const names={marcar_pago:'Marcar como pago',marcar_pendente:'Voltar para pendente',editar_categoria:'Alterar categoria',excluir:'Excluir lançamento'};
   $('manage-summary').textContent=`${names[action]||action} · ${response.registro.descricao} · ${brl(response.registro.valor)} · ${response.alteraria?'1 registro seria afetado.':'O registro já está nesse estado.'}`;
   const table=el('table'),h=el('tr');for(const name of ['Campo','Atual','Prévia'])h.append(el('th','',name));const head=el('thead');head.append(h);table.append(head);
   const body=el('tbody');for(const [name,current,next] of [['Situação',response.antes.pago?'Pago':'Pendente',response.depois===null?'Excluído':response.depois.pago?'Pago':'Pendente'],['Categoria',response.antes.categoria||'—',response.depois===null?'Excluído':response.depois.categoria||'—']]){
    const row=el('tr');for(const v of [name,current,next])row.append(el('td','',v));body.append(row);
   }table.append(body);$('manage-diff').append(table);
  }
  $('manage-result').classList.remove('hidden');
 }catch(err){if(seq===manageToken)setMessage('manage-error',err.message);}finally{submit.disabled=false;submit.textContent='🧪 Conferir consequência (não salva)';}
}

const launchCategories={Despesa:['Alimentação','Transporte','Cartão de Crédito','Cartão de Débito','Pix','Moradia','Lazer','Saúde','Educação','Assinaturas/Serviços','Outros'],Receita:['Salário','Freelance','Investimentos','Presente/Prêmio']};
let launchAccounts=[],launchCards=[],launchSeq=0,launchRefresh=0;
function renderLaunchCategories(){
 const input=$('launch-category'),current=input.value;input.replaceChildren();
 for(const label of (launchCategories[$('launch-type').value]||[])){const option=el('option','',label);option.value=label;input.append(option)}
 if([...input.options].some(x=>x.value===current))input.value=current;
 hideLaunchPreview();
}
function hideLaunchPreview(){$('launch-preview-results').classList.add('hidden');setMessage('launch-error','',false);setMessage('launch-success','',false)}
function renderLaunchDescription(){
 const custom=$('launch-description-choice').value==='Outros';$('launch-custom-description-label').classList.toggle('hidden',!custom);$('launch-custom-description').required=custom;
 hideLaunchPreview();
}
function renderLaunchMode(){
 const mode=$('launch-mode').value;
 $('launch-count-label').classList.toggle('hidden',mode==='Único');
 $('launch-count').required=mode!=='Único';$('launch-count').max=mode==='Fixo / Recorrente'?'60':'72';
 if(mode!=='Único')$('launch-count').value=mode==='Fixo / Recorrente'?'12':'2';
 $('launch-amount').closest('label').firstChild.textContent=mode==='Parcelado'?'Valor total da compra (R$)':'Valor de cada lançamento (R$)';
 hideLaunchPreview();
}
function renderLaunchAccounts(){
 const credit=$('launch-payment').value==='Cartão de Crédito';
 const select=$('launch-account'),selected=select.value;
 select.replaceChildren();const items=credit?launchCards:launchAccounts;
 const placeholder=el('option','','Selecione '+(credit?'um cartão':'uma conta'));
 placeholder.value='';select.append(placeholder);
 for(const row of items){const option=el('option','',credit?`${row.nome_cartao} (Fecha dia ${row.dia_fechamento})`:row.nome);
  option.value=String(row.id);select.append(option)}
 select.value=items.some(x=>String(x.id)===selected)?selected:'';
 hideLaunchPreview();
}
async function loadLaunchAccounts(){
 const seq=++launchRefresh;
 try{
  const [accounts,cards]=await Promise.all([api('contas'),api('cartoes')]);
  if(seq!==launchRefresh)return;
  launchAccounts=accounts.registros||[];launchCards=cards.registros||[];
  renderLaunchAccounts();
 }catch(err){if(seq!==launchRefresh)return;setMessage('launch-error','Não foi possível carregar contas e cartões: '+err.message)}
}
function initializeLaunch(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const get=t=>parts.find(x=>x.type===t)?.value||'01';
 $('launch-date').value=get('year')+'-'+get('month')+'-'+get('day');
 renderLaunchCategories();renderLaunchMode();renderLaunchDescription();
}
async function previewLaunch(event){
 event.preventDefault();hideLaunchPreview();
 const value=$('launch-amount').value;
 const quantity=$('launch-mode').value==='Único'?1:Number($('launch-count').value);
 const payment=$('launch-payment').value,credit=payment==='Cartão de Crédito';
 const payload={modalidade:$('launch-mode').value,tipo:$('launch-type').value,
   descricao:$('launch-description-choice').value==='Outros'?$('launch-custom-description').value:$('launch-description-choice').value,
   forma_pagamento:payment,categoria:$('launch-category').value,valor:value,quantidade:quantity,
   data:$('launch-date').value,tags:$('launch-tags').value,
   conta_id:credit?null:Number($('launch-account').value),cartao_id:credit?Number($('launch-account').value):null};
 const button=$('launch-submit');button.disabled=true;button.textContent='Calculando...';
 try{
  const response=await api('planejamento/lancamento',{method:'POST',headers:{'content-type':'application/json','x-financeiro-preview':'1'},body:JSON.stringify(payload)});
  const items=response.registros||[],target=$('launch-preview-list');target.replaceChildren();
  const table=el('table'),thead=el('thead'),tr=el('tr');
  for(const title of ['Nº','Data','Descrição','Valor','Mês da fatura'])tr.append(el('th','',title));
  thead.append(tr);table.append(thead);
  const tbody=el('tbody');for(const row of items){const tr=el('tr');for(const value of [row.numero,String(row.data).split('-').reverse().join('/'),row.descricao,brl(row.valor),row.mes_fatura||'—'])tr.append(el('td','',String(value)));tbody.append(tr)}
  table.append(tbody);target.append(table);
  $('launch-preview-total').textContent=brl(response.resumo.total_estimado);
  const rounding=Number(response.resumo.diferenca_arredondamento)||0;
  $('launch-preview-subtitle').textContent=`${response.resumo.quantidade} lançamento(s) previstos • ${response.recurso.nome} • Valor por lançamento: ${brl(response.resumo.valor_parcela)}`+(rounding?' • Ajuste de arredondamento: '+brl(rounding):'');
  $('launch-preview-results').classList.remove('hidden');
  setMessage('launch-success','Prévia calculada. Nenhum registro foi gravado no banco.');
 }catch(err){setMessage('launch-error',err.message)}finally{button.disabled=false;button.textContent='🔎 Conferir prévia (não salva)'}
}


// Laboratório independente. Nunca altera as tabelas financeiras reais.
let labRows=[],labSeq=0,labDraftKey=null;
function labMessage(message,good=false){
 setMessage(good?'lab-success':'lab-error',message,Boolean(message));
 setMessage(good?'lab-error':'lab-success','',false);
}
function labFormatDate(date){return /^\d{4}-\d{2}-\d{2}$/.test(String(date||''))?date.slice(8)+'/'+date.slice(5,7)+'/'+date.slice(0,4):String(date||'—')}
async function loadLab(){
 if(activeView!=='laboratorio')return;
 const seq=++labSeq;labMessage('');$('lab-table').replaceChildren(el('p','muted','Consultando testes...'));
 try{
  const result=await api('lab/movimentacoes');if(seq!==labSeq)return;
  if(result.laboratorio!==true||result.gravacao_real!==false)throw new Error('O laboratório não confirmou isolamento dos dados.');
  labRows=result.registros||[];
  $('lab-count').textContent=labRows.length+' de '+result.limite+' registros de laboratório';
  renderLab();
 }catch(err){if(seq===labSeq){labRows=[];$('lab-table').replaceChildren();labMessage('Falha ao consultar os testes: '+err.message);}}
}
function renderLab(){
 const area=$('lab-table');area.replaceChildren();
 if(!labRows.length){area.append(el('p','muted','Você ainda não criou lançamentos fictícios. Use o formulário acima para testar.'));return}
 const table=el('table','lab-table'),thead=el('thead'),head=el('tr');
 for(const title of ['ID','Data','Descrição','Tipo','Valor','Categoria','Situação','Versão','Ações'])head.append(el('th','',title));
 thead.append(head);table.append(thead);
 const tbody=el('tbody');
 for(const item of labRows){
  const tr=el('tr');for(const value of [item.id,labFormatDate(item.data),item.descricao,item.tipo,brl(item.valor),item.categoria,item.pago?'✅ Pago':'⏳ Pendente',item.versao])tr.append(el('td','',String(value)));
  const cell=el('td',''),actions=el('div','lab-actions');
  for(const [label,kind] of [[item.pago?'↩️ Estornar':'✅ Baixar','toggle'],['🏷️ Categoria','category'],['🗑️ Excluir teste','delete']]){
   const button=el('button',kind==='delete'?'lab-delete':'',label);button.type='button';button.dataset.labId=String(item.id);button.dataset.labAction=kind;actions.append(button);
  }
  cell.append(actions);tr.append(cell);tbody.append(tr);
 }
 table.append(tbody);area.append(table);
}
async function createLab(e){
 e.preventDefault();labMessage('');const submit=$('lab-create');submit.disabled=true;
 try{
  if(!labDraftKey)labDraftKey=crypto.randomUUID();
  const data={descricao:$('lab-description').value.trim(),tipo:$('lab-type').value,valor:Number($('lab-value').value),data:$('lab-date').value,categoria:$('lab-category').value.trim(),chave_idempotencia:labDraftKey};
  const result=await api('lab/movimentacoes',{method:'POST',headers:{'content-type':'application/json','x-financeiro-lab':'1'},body:JSON.stringify(data)});
  if(result.laboratorio!==true||result.gravacao_real!==false)throw new Error('Confirmação de isolamento ausente.');
  labDraftKey=null;labMessage(result.duplicado?'Repetição reconhecida; nenhum registro duplicado.':'Registro criado apenas no laboratório.',true);
  $('lab-description').value='';
  await loadLab();labMessage(result.duplicado?'Operação repetida identificada; sem duplicação.':'Registro fictício gravado com sucesso.',true);
 }catch(err){labMessage('Falha no teste: '+err.message)}finally{submit.disabled=false}
}
async function labAction(e){
 const btn=e.target.closest('button[data-lab-id]');if(!btn)return;
 const item=labRows.find(v=>String(v.id)===btn.dataset.labId);if(!item)return;
 const kind=btn.dataset.labAction;
 let data={versao:Number(item.versao)},method='PATCH';
 if(kind==='toggle'){data.pago=!item.pago;}
 else if(kind==='category'){const cat=await window.fpPrompt('Nova categoria para este lançamento de teste:',item.categoria||'Outros');if(cat===null)return;data.categoria=cat.trim();if(!data.categoria){labMessage('Informe uma categoria para o teste.');return}}
 else if(kind==='delete'){if(!await window.fpDialog('Excluir somente este lançamento FICTÍCIO do laboratório?'))return;method='DELETE';data.confirmar='EXCLUIR TESTE';}
 else return;
 btn.disabled=true;labMessage('');
 try{
  const result=await api('lab/movimentacoes/'+item.id,{method,headers:{'content-type':'application/json','x-financeiro-lab':'1'},body:JSON.stringify(data)});
  if(result.laboratorio!==true||result.gravacao_real!==false)throw new Error('Confirmação de isolamento ausente.');
  await loadLab();labMessage(kind==='delete'?'Teste excluído. Nenhum dado real foi afetado.':'Teste atualizado. Nenhum dado real foi afetado.',true);
 }catch(err){labMessage('Não foi possível alterar o registro de teste: '+err.message);await loadLab();}finally{btn.disabled=false}
}
function initializeLab(){
 const now=new Intl.DateTimeFormat('en-US',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const date=t=>now.find(p=>p.type===t)?.value||'01';
 $('lab-date').value=date('year')+'-'+date('month')+'-'+date('day');
}

document.getElementById('logout-btn').textContent='Sair de todos os aparelhos';applyPeriod();bind();initializeLaunch();initializeLab();api('me').then(show).catch(()=>show(null));

/* Descarga protegida e conferência local: a frase nunca fica em armazenamento.
 * A autenticação do backup é sempre verificada no servidor.
 */
const BACKUP_SIGNATURE='FPWB1';
const backupUtf8=new TextDecoder();
const backupExpectedTables=['usuarios','contas','cartoes','clientes','contas_receber','metas','orcamentos','movimentacoes'];
function backupNotice(msg,good=false){setMessage(good?'backup-success':'backup-error',msg,Boolean(msg));setMessage(good?'backup-error':'backup-success','',false);}
function backupB64urlDecode(s){if(!/^[A-Za-z0-9_-]+$/.test(s)||s.length>80)throw Error('Arquivo inválido.');const x=s.replace(/-/g,'+').replace(/_/g,'/');const raw=atob(x+'='.repeat((4-x.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function backupDecrypt(buffer,passphrase){
 const bytes=new Uint8Array(buffer);
 if(bytes.length<32||backupUtf8.decode(bytes.slice(0,5))!==BACKUP_SIGNATURE)throw Error('Não é um backup FinanceiroPro reconhecido.');
 const len=new DataView(buffer).getUint32(5,false);
 if(len<20||len>2048||9+len>=bytes.length)throw Error('Cabeçalho do backup inválido.');
 const headerBytes=bytes.subarray(9,9+len),head=JSON.parse(backupUtf8.decode(headerBytes));
 if(head.format!=='FinanceiroProWebBackupV1'||head.version!==1||head.cipher!=='AES-256-GCM'||head.kdf!=='PBKDF2-SHA256'||![100000,250000].includes(head.iterations))throw Error('Versão de backup não suportada.');
 const salt=backupB64urlDecode(head.salt),iv=backupB64urlDecode(head.iv);
 if(salt.length!==16||iv.length!==12)throw Error('Parâmetros criptográficos inválidos.');
 const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:head.iterations},base,{name:'AES-GCM',length:256},false,['decrypt']);
 let data;
 try{data=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:headerBytes},key,bytes.subarray(9+len));}
 catch{throw Error('Não foi possível abrir o arquivo. Verifique a frase de proteção e a integridade.');}
 let plain;try{plain=JSON.parse(backupUtf8.decode(data))}catch{throw Error('Conteúdo descriptografado não reconhecido.')}
 if(!['FinanceiroProWebBackupV1','FinanceiroProDatabaseBackupV2'].includes(plain?.format)||![1,2].includes(plain.version)||!(plain.tables||plain.tabelas)||!(plain.counts||plain.contagens))throw Error('O backup não segue o formato esperado.');
 const tables=plain.tables||plain.tabelas,counts=plain.counts||plain.contagens;const names=plain.version===2?Object.keys(counts):backupExpectedTables;let total=0;for(const name of names){
  if(!Array.isArray(tables[name])||counts[name]!==tables[name].length)throw Error('Quantidade inconsistente na tabela '+name+'.');
  total+=counts[name];
 }
 return {total,tables:Object.fromEntries(names.map(t=>[t,counts[t]])),date:plain.created_at||plain.termino};
}
async function exportEncryptedBackup(e){
 e.preventDefault();if(!isAdmin)return;
 const first=$('backup-pass'),repeat=$('backup-repeat'),button=$('backup-export');
 backupNotice('');
 if(first.value.length<16||first.value!==repeat.value){backupNotice('A frase precisa ter ao menos 16 caracteres e ser igual nos dois campos.');return;}
 button.disabled=true;button.textContent='Gerando backup protegido...';
 try{
  const response=await fetch('/api/backup/export',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json','x-financeiro-backup':'1'},body:JSON.stringify({frase:first.value})});
  if(!response.ok){const info=await response.json().catch(()=>({}));throw Error(info.erro||'Falha ao exportar backup.');}
  if(response.headers.get('x-financeiro-encrypted-backup')!=='1')throw Error('O servidor não confirmou criptografia.');
  const blob=await response.blob();if(blob.size<128||blob.size>20*1024*1024)throw Error('Arquivo de backup com tamanho inesperado.');
  const objectUrl=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=objectUrl;link.download='financeiropro-'+new Date().toISOString().slice(0,10)+'.fpbackup';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
  backupNotice('Arquivo criptografado preparado. Confirme que foi salvo e use o verificador abaixo. Guarde a frase de proteção separadamente.',true);
 }catch(error){backupNotice(error.message);}finally{first.value='';repeat.value='';button.disabled=false;button.textContent='⬇️ Exportar backup criptografado';}
}
async function verifyEncryptedBackup(e){
 e.preventDefault();if(!isAdmin)return;backupNotice('');
 const file=$('backup-file').files[0],field=$('backup-verify-pass'),button=$('backup-verify');
 if(!file||file.size>20*1024*1024){backupNotice('Selecione um arquivo .fpbackup de até 20 MB.');return;}
 button.disabled=true;button.textContent='Conferindo cópia local...';
 try{
  const summary=await backupDecrypt(await file.arrayBuffer(),field.value);
  const report=Object.keys(summary.tables).map(name=>name+': '+summary.tables[name]).join(' · ');
  backupNotice('Cópia descriptografada e conferida LOCALMENTE. '+summary.total+' registros. '+report+'. Ainda falta testar a restauração em PostgreSQL independente.',true);
 }catch(error){backupNotice(error.message)}finally{field.value='';button.disabled=false;button.textContent='🔎 Verificar cópia local';}
}

(()=>{let last=0;document.addEventListener('click',async event=>{
 if(!event.target.closest('#admin-view-btn')||Date.now()-last<60000)return;last=Date.now();
 const pane=document.getElementById('admin-pane-clients');if(!pane)return;
 let notice=pane.querySelector('[data-delivery-status]');if(!notice){notice=document.createElement('p');notice.dataset.deliveryStatus='1';notice.setAttribute('role','status');pane.prepend(notice);}
 try{const response=await fetch('/api/admin/entregas',{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('Indisponível');const s=await response.json();notice.textContent='Alertas do bot hoje: '+(s.sent||0)+' confirmados · '+(s.failed||0)+' falharam · '+(s.retry||0)+' aguardam nova tentativa · '+(s.uncertain||0)+' sem confirmação. Entregas incertas não são repetidas automaticamente.';}
 catch{notice.textContent='Não foi possível consultar a situação dos alertas do bot.';last=0;}
 });})();
function fpInvalidateOverview(){fpMovementEpoch++;fpMovementRead=null;loadedMovements=null;loadedYear=null;fpMovementLoaded=0;fpDashboardDirty=true;}
document.addEventListener('fp:data-changed',fpInvalidateOverview);
document.addEventListener('fp:session-reset',()=>{fpInvalidateOverview();dashboardSerial++;});
const fpOverview=document.getElementById('finance-content');
if(fpOverview)new MutationObserver(()=>{if(fpDashboardDirty&&!fpOverview.classList.contains('hidden')&&!document.getElementById('app-panel').classList.contains('hidden')){fpDashboardDirty=false;dashboard();}}).observe(fpOverview,{attributes:true,attributeFilter:['class']});
