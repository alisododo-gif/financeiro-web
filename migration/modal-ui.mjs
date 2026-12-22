// Shared by the standalone financial page and the embedded shadow panel.
export const modalHelpers=String.raw`
async function ask(message,title='Confirmar operação'){
 const dialog=node('dialog');dialog.className='fp-dialog fp-confirm';dialog.setAttribute('aria-label',title);
 const heading=node('h2',title),text=node('p',message),actions=node('div');actions.className='account-actions';
 const cancel=node('button','Cancelar'),accept=node('button','Confirmar');cancel.type=accept.type='button';cancel.className='outlined';
 actions.append(cancel,accept);dialog.append(heading,text,actions);$('form').closest('main').append(dialog);
 return new Promise(resolve=>{let settled=false;const done=value=>{if(settled)return;settled=true;dialog.close();dialog.remove();resolve(value);};cancel.onclick=()=>done(false);accept.onclick=()=>done(true);dialog.addEventListener('cancel',e=>{e.preventDefault();done(false);});dialog.addEventListener('close',()=>done(false));dialog.showModal();cancel.focus();});
}
`;

