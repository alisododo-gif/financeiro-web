// Favorito "Enviar ao FinanceiroPro": roda no painel de TV, no navegador do proprietário,
// lê apenas a tabela de clientes visível e abre o FinanceiroPro com a lista no endereço (#tv=).
// Não lê senhas, cookies ou tokens e não altera nada no painel.
// Usa "d" no lugar de document porque o painel financeiro reescreve essas chamadas ao ser montado.
export async function readTVPanel(){
 const d=document,wait=ms=>new Promise(r=>setTimeout(r,ms)),app='https://financeiroproweb.pages.dev/';
 try{
  if(location.hostname!=='painel.newbr.top'){alert('Este favorito funciona dentro do painel de TV. Abra o painel e toque nele de novo.');return;}
  const selector='a[href*="customers/edit/"]',links=()=>[...d.querySelectorAll(selector)];
  if(!links().length){if(!location.hash.startsWith('#/customers'))location.hash='#/customers';for(let i=0;i<40&&!links().length;i++)await wait(300);}
  if(!links().length){alert('Não encontrei a lista de clientes. Entre no painel, abra Clientes, escolha a visão em tabela e toque no favorito de novo.');return;}
  const found=new Map(),ids=new Set();
  const texts=el=>{const out=[],w=d.createTreeWalker(el,4);while(w.nextNode()){const t=w.currentNode.nodeValue.trim();if(t)out.push(t);}return out;};
  const money=t=>{const m=/R\$\s*(\d[\d.,]*)/.exec(t);if(!m)return null;let v=m[1].replace(/[.,]$/,'');v=v.includes(',')?v.replace(/\./g,'').replace(',','.'):/\.\d{1,2}$/.test(v)?v:v.replace(/\./g,'');v=Number(v);return v>0?Math.round(v*100)/100:null;};
  const dates=t=>[...t.matchAll(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/g)].map(m=>m[3]+'-'+m[2]+'-'+m[1]);
  const read=()=>{for(const a of links()){
   const id=/customers\/edit\/([A-Za-z0-9_-]{1,80})/.exec(a.getAttribute('href'))?.[1],row=a.closest('tr,[role=row]');if(!id||!row)continue;ids.add(id);
   const cells=[...row.children].map(texts),all=cells.flat().join(' '),every=[...new Set(dates(all))];
   const nome=(cells[0]||[]).find(t=>t!==id&&/^[^\s\/]{3,80}$/.test(t)&&/[A-Za-z]/.test(t))||id;
   const venc=dates((cells[1]||[]).join(' '))[0]||(every.length===1?every[0]:null),valor=money(all),sit=/\b(Ativo|Vencido)\b/i.exec(all)?.[1];
   if(venc&&valor)found.set(id,[id,nome,valor,venc,sit?sit[0].toUpperCase()+sit.slice(1).toLowerCase():null]);
  }};
  const range=/\d+\s*(?:[-–—]|a|to)\s*\d+\s*(?:of|de)\s*(\d+)/i;
  // Rodapé pela classe; se o painel usar outra, pelo menor bloco com "1-40 de 40" e botões.
  const footer=()=>[...d.querySelectorAll('[class*="footer"],[class*="pagina"]')].find(e=>range.test(e.textContent)&&e.querySelector('button'))||[...d.querySelectorAll('div,nav')].filter(e=>!e.querySelector(selector)&&e.querySelector('button')&&range.test(e.textContent)).pop();
  const total=()=>Number(range.exec(footer()?.textContent||'')?.[1]||0);
  read();
  for(let page=0;page<80&&ids.size<total();page++){
   const next=[...footer().querySelectorAll('button')].find(b=>/next|pr[oó]xim/i.test((b.getAttribute('aria-label')||'')+' '+(b.title||''))&&!b.disabled);if(!next)break;
   const first=links()[0]?.getAttribute('href');next.click();let changed=false;for(let i=0;i<30&&!changed;i++){await wait(250);const now=links()[0]?.getAttribute('href');changed=!!now&&now!==first;}
   if(!changed)break;await wait(250);read();
  }
  // Uma busca preenchida esconde clientes: avisa o site para não tratar os escondidos como excluídos.
  const expected=total(),filtro=[...d.querySelectorAll('input')].some(e=>/^(text|search)$/.test(e.type)&&!e.readOnly&&e.value.trim()&&e.offsetParent&&!footer()?.contains(e));
  if(!found.size){alert('Encontrei os clientes, mas não consegui ler valor e vencimento. Avise quem cuida do sistema.');return;}
  location.href=app+'#tv='+encodeURIComponent(JSON.stringify({v:1,total:expected,lidos:ids.size,filtro,fora:[...ids].filter(id=>!found.has(id)),clientes:[...found.values()]}));
 }catch(error){alert('Não foi possível ler a lista: '+error.message);}
}
export const tvBookmarklet='javascript:'+encodeURIComponent('('+readTVPanel.toString()+')()');
// Compara a lista do painel com os clientes já cadastrados e prepara o envio.
export function compareTV(payload,customers){
 if(payload?.v!==1||!Array.isArray(payload.clientes)||!payload.clientes.length||payload.clientes.length>2000)throw Error('A lista recebida do painel não é válida. Toque no favorito de novo.');
 const known=new Map(customers.filter(c=>c.referencia_tv?.id).map(c=>[String(c.referencia_tv.id),c])),records=[],baseline=[],changes=[];let kept=0;
 for(const item of payload.clientes){
  if(!Array.isArray(item))throw Error('A lista recebida do painel não é válida. Toque no favorito de novo.');
  const [id,nome,valor,venc,situacao]=item,old=known.get(String(id)),ref=old?.referencia_tv;
  const record={origem_id:String(id),nome:String(ref?.usuario||nome),telefone:'',valor,data_vencimento:venc,plano:ref?.plano??null,situacao_origem:situacao||ref?.situacao||null};
  const before=old&&{valor:Number(old.valor),venc:String(old.data_vencimento||'').slice(0,10)};
  // Mesma regra do banco: valor diferente do último preço do painel foi alterado pelo usuário e não muda.
  const follows=!old||ref.valor!=null&&Number(ref.valor)===before.valor,price=follows?valor:before.valor;
  if(price!==valor)kept++;
  if(!old)changes.push({tipo:'novo',nome:record.nome,valor,venc});
  else if(before.valor!==price||before.venc!==venc)changes.push({tipo:'mudou',nome:old.nome,valor:price,venc,antes:before});
  else if(ref.valor==null){baseline.push(record);continue;}
  else if((ref.situacao??null)===record.situacao_origem)continue;
  records.push(record);
 }
 const recognized=payload.clientes.filter(i=>known.has(String(i[0]))).length;
 if(known.size>=10&&!recognized)throw Error('A lista do painel não bate com nenhum cliente seu. Nada foi alterado.');
 if(records.length)records.push(...baseline);
 // Só trata como excluído no painel quando se conhecem todos os IDs lidos e não há sinal de lista parcial. Sem o total do painel, quem confere é o usuário.
 const present=new Set(payload.clientes.map(i=>String(i[0])).concat(Array.isArray(payload.fora)?payload.fora.map(String):[]));
 const missing=[...known].filter(([id,c])=>!present.has(id)&&c.referencia_tv.origem==='painel.newbr.top').map(([id,c])=>({id,nome:c.nome,valor:Number(c.valor),venc:String(c.data_vencimento||'').slice(0,10)}));
 const blocked=!missing.length?'':!Array.isArray(payload.fora)&&present.size!==payload.lidos?'favorito':payload.total&&payload.total!==payload.lidos||present.size!==payload.lidos?'incompleta':payload.filtro?'filtro':missing.length>3&&missing.length*2>known.size?'muitos':'';
 return {askTotal:!payload.total||!Array.isArray(payload.fora),removed:blocked?[]:missing,missing:missing.length,blocked,kept,records,changes,recognized,incomplete:payload.total>payload.lidos?payload.total-payload.lidos:0,unread:Math.max(0,payload.lidos-payload.clientes.length),unknownTotal:!payload.total};
}
