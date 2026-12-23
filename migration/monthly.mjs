export function shiftMonth(month,offset){const index=Number(month.slice(0,4))*12+Number(month.slice(5,7))-1+offset;return String(Math.floor(index/12)).padStart(4,'0')+'-'+String(index%12+1).padStart(2,'0');}
// A due day before the closing day belongs to the month after the invoice.
export function invoiceDueOffset(card){return Number(card.dia_vencimento||1)<Number(card.dia_fechamento||1)?1:0;}
export function invoiceDueDate(card,month){const due=shiftMonth(month,invoiceDueOffset(card)),last=new Date(Date.UTC(Number(due.slice(0,4)),Number(due.slice(5,7)),0)).getUTCDate();return due+'-'+String(Math.max(1,Math.min(Number(card.dia_vencimento)||1,last))).padStart(2,'0');}
export function invoiceState(card,rows,month){const competence=month.slice(5,7)+'/'+month.slice(0,4);const selected=rows.filter(r=>String(r.cartao_id)===String(card.id)&&r.tipo==='Despesa'&&r.forma_pagamento==='Cartão de Crédito'&&r.mes_fatura===competence&&(card.usuario_id==null||Number(card.usuario_id)===Number(r.usuario_id)));const pending=selected.filter(r=>!r.pago);return {total:selected.reduce((n,r)=>n+Math.round(Number(r.valor||0)*100),0)/100,status:!selected.length?'Sem compras':!pending.length?'Paga':pending.length===selected.length?'Pendente':'Parcialmente paga',pending:pending.reduce((n,r)=>n+Math.round(Number(r.valor||0)*100),0)/100,count:selected.length};}
export function dueRows(rows,month){return rows.filter(r=>r.tipo==='Despesa'&&r.forma_pagamento!=='Cartão de Crédito'&&String(r.data||'').slice(0,7)===month).sort((a,b)=>Number(Boolean(a.pago))-Number(Boolean(b.pago))||String(a.data).localeCompare(String(b.data))||Number(a.id)-Number(b.id));}


export function daysUntil(date,today){return Math.round((Date.parse(String(date).slice(0,10)+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);}
export function dueLabel(date,paid,today){
 if(paid)return ['Pago','paid'];if(!date)return ['Sem data',''];
 const n=daysUntil(date,today);
 return n<0?['Vencido há '+-n+(n===-1?' dia':' dias'),'late']:n===0?['Vence hoje','soon']:n===1?['Vence amanhã','soon']:['Vence em '+n+' dias',n<=3?'soon':''];
}
// Quem precisa de atenção primeiro: vencidos, depois os próximos; sem data e pagos no fim.
export function customerList(rows,query,state,today){
 const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
 const term=normalize(query),digits=/^[\d\s()+-]+$/.test(term)?term.replace(/\D/g,''):'',paid=r=>r.status==='Pago',days=r=>r.data_vencimento?daysUntil(r.data_vencimento,today):Infinity;
 const inState=r=>!state||(state==='done'?paid(r):!paid(r)&&(state==='pending'||(state==='late'?days(r)<0:days(r)>=0&&days(r)<=3)));
 return rows.filter(r=>inState(r)&&(!term||normalize(r.nome).includes(term)||digits.length>2&&String(r.telefone||'').includes(digits))).sort((a,b)=>Number(paid(a))-Number(paid(b))||(days(a)===days(b)?0:days(a)-days(b))||String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR',{sensitivity:'base'})||Number(a.id)-Number(b.id));
}
