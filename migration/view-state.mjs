export const viewStateScript=String.raw`
let navigationOwner=null,restoredFor=null,currentNavigation='clients-view-btn';
const navigationIds=['clients-view-btn','due-view-btn','admin-view-btn'];
const emptyNavigation=()=>({view:'clients-view-btn',contexts:{}});
function readNavigation(){try{const s=JSON.parse(sessionStorage.getItem('fp-navigation:'+navigationOwner));return s&&navigationIds.includes(s.view)&&s.contexts&&typeof s.contexts==='object'?s:emptyNavigation();}catch{return emptyNavigation();}}
function rememberNavigation(view,context){if(!navigationOwner)return;const state=readNavigation();state.view=view;if(context)state.contexts[view]=context;try{sessionStorage.setItem('fp-navigation:'+navigationOwner,JSON.stringify(state));}catch{}}
document.addEventListener('fp:context',e=>{if(navigationIds.includes(currentNavigation))rememberNavigation(currentNavigation,e.detail);});
const canOpen=target=>target&&!target.hidden&&!target.classList.contains('hidden')&&target.getAttribute('aria-disabled')!=='true';
document.addEventListener('fp:access-ready',()=>{const app=document.getElementById('app-panel'),owner=app?.dataset.navigationOwner;if(!owner||app.classList.contains('hidden')||restoredFor===owner)return;navigationOwner=owner;restoredFor=owner;const state=readNavigation(),target=[/^#tv=/.test(globalThis.location?.hash||"")?'clients-view-btn':state.view,...navigationIds].map(id=>document.getElementById(id)).find(canOpen);if(!target)return;target.click();if(target.id==='admin-view-btn'&&/^admin-tab-(clients|plans|users|backup)$/.test(state.contexts[state.view]?.tab||''))document.getElementById(state.contexts[state.view].tab)?.click();});
document.addEventListener('click',e=>{const tab=e.target.closest('[role=tab]');if(tab?.id.startsWith('admin-tab-'))rememberNavigation('admin-view-btn',{tab:tab.id});});
`;

