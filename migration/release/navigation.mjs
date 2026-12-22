import {versao} from '../ui-gerado.mjs';
import {viewStateScript} from '../view-state.mjs';
export const navigation=String.raw`
(()=>{'use strict';
let panel;
${viewStateScript}
document.addEventListener('fp:session-reset',()=>{panel?.remove();panel=null;navigationOwner=null;restoredFor=null;delete document.getElementById('app-panel').dataset.navigationOwner;document.getElementById('operations-script')?.remove();});
const clientNav=document.createElement('button');clientNav.id='clients-view-btn';clientNav.type='button';clientNav.textContent='Clientes';document.querySelector('.view-nav')?.prepend(clientNav);
const routes={'clients-view-btn':'clientes','due-view-btn':'vencimentos'};
document.addEventListener('click',event=>{
 const b=event.target.closest('button');if(!b)return;
 if(b.id==='logout-btn')document.dispatchEvent(new Event('fp:close-menu'));
 if(!navigationIds.includes(b.id))return;
 document.dispatchEvent(new Event('fp:close-menu'));currentNavigation=b.id;rememberNavigation(b.id);
 const host=document.getElementById('app-panel'),module=routes[b.id];
 for(const id of navigationIds)document.getElementById(id)?.classList.toggle('view-active',id===b.id);
 if(!module){if(panel)panel.hidden=true;return;}
 event.preventDefault();event.stopImmediatePropagation();
 document.getElementById('admin-content').classList.add('hidden');
 if(!panel){panel=document.createElement('section');panel.id='operations-content';host.append(panel);}
 panel.hidden=false;
 panel.dataset.context=JSON.stringify(navigationOwner?readNavigation().contexts[currentNavigation]||{}:{});
 panel.dataset.query='modulo='+module+'&embed=1';
 if(panel.shadowRoot){panel.dispatchEvent(new CustomEvent('fp:navigate'));}
 else if(!document.getElementById('operations-script')){const script=document.createElement('script');script.id='operations-script';script.src='/static/financial-panel.js?v=${versao}';document.head.append(script);}
 panel.scrollIntoView({behavior:'auto',block:'start'});
},true);
})();
`;
