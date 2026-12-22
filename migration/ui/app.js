/* Entrada, saída e administração. Clientes e Vencimentos ficam em financeiro.js.
 * Não salvar senhas, cookies ou chaves no navegador. */
'use strict';
const $ = (id) => document.getElementById(id);
const brl = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);
let adminUsers=[],isAdmin=false;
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
  isAdmin=user?.admin===true;adminUsers=[];
  $('admin-view-btn').classList.toggle('hidden',!isAdmin);$('admin-content').classList.add('hidden');
  if(user){
    $('welcome-title').textContent='Olá, '+String(user.usuario||'usuário');
    $('app-panel').dataset.navigationOwner=String(user.id);
  }
  $('app-panel').classList.toggle('hidden',!user);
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

function bind(){
 $('login-form').addEventListener('submit',login);$('logout-btn').addEventListener('click',logout);
 $('admin-view-btn').addEventListener('click',()=>{if(isAdmin){$('admin-content').classList.remove('hidden');loadAdmin();}});
 $('admin-refresh').addEventListener('click',loadAdmin);
 $('backup-form').addEventListener('submit',exportEncryptedBackup);
 $('backup-verify-form').addEventListener('submit',verifyEncryptedBackup);
 $('admin-search').addEventListener('input',renderAdminUsers);
 $('admin-create-form').addEventListener('submit',createAdminUser);
 $('admin-tbody').addEventListener('click',adminTableAction);
 $('admin-pending').addEventListener('click',adminPendingAction);
}

// Administração: a API valida a sessão e o perfil; nada é lido direto do banco pelo navegador.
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

document.getElementById('logout-btn').textContent='Sair de todos os aparelhos';bind();api('me').then(show).catch(()=>show(null));
