import {createPortalClient} from './supabase-auth-client.js';
import {createAccountService} from './supabase-auth-service.js';
import {localPreferences} from './supabase-preferences.js';
import {personalGreeting} from './personal-greeting.js?v=0.5.79';
import {createCourseCloud} from './course-cloud.js?v=home-dashboard1';
import {parseCoursePackage} from './course-package.js?v=0.5.105';
const $=id=>document.getElementById(id);
const labels={
 it:{brand:"Formazione",skip:'Salta al contenuto',back:'Indietro',profile:'Profilo',personalArea:'Area personale',settings:'Impostazioni',title:'Account',development:'Ambiente di sviluppo — accesso su invito.',retry:'Riprova',email:'Email',password:'Password',login:'Accedi',reset:'Recupera password',newPassword:'Imposta password',confirmPassword:'Conferma password',save:'Salva',organizations:'Comitati e ruoli',displayName:'Nome visualizzato',saveProfile:'Salva',logout:'Esci',loading:'Caricamento…',ready:'Accedi con un account autorizzato.',active:'Account autorizzato.',unassigned:'Account autenticato, ma senza un Comitato attivo. Contatta il referente.',sdk:'SDK non disponibile. Questa pagina richiede la build cloud.',error:'Servizio non disponibile. Riprova.',credentials:'Accesso non riuscito. Verifica le credenziali.',unverified:'Account non verificato o non supportato.',revoked:'Accesso non più autorizzato. Ricarica lo stato.',resetSent:'Se l’account è abilitato, riceverai le istruzioni di recupero.',resetFailed:'Richiesta non riuscita. Riprova o contatta il referente.',enterEmail:'Inserisci prima il tuo indirizzo email.',passwordMismatch:'Le password devono coincidere e contenere almeno 12 caratteri.',passwordSaved:'Password aggiornata.',passwordFailed:'Impossibile aggiornare la password. Riprova.',profileSaved:'Profilo salvato.',conflict:'Salvataggio non riuscito: dati modificati altrove o permessi cambiati. Ricarica prima di riprovare.',logoutFailed:'Disconnessione non riuscita. Riprova o chiudi questa scheda.',teacher:'Docente',learner:'Allievo',reviewer:'Revisore',admin:'Amministratore'},
 en:{brand:"Learning",skip:'Skip to content',back:'Back',profile:'Profile',personalArea:'My area',settings:'Settings',title:'Account',development:'Development environment — invite-only access.',retry:'Retry',email:'Email',password:'Password',login:'Sign in',reset:'Reset password',newPassword:'Set password',confirmPassword:'Confirm password',save:'Save',organizations:'Committees and roles',displayName:'Display name',saveProfile:'Save',logout:'Sign out',loading:'Loading…',ready:'Sign in with an authorized account.',active:'Authorized account.',unassigned:'Signed in, but no active committee membership. Contact your coordinator.',sdk:'SDK unavailable. This page requires the cloud build.',error:'Service unavailable. Try again.',credentials:'Sign-in failed. Check your credentials.',unverified:'Unverified or unsupported account.',revoked:'Access no longer authorized. Reload your account.',resetSent:'If the account is enabled, recovery instructions will be sent.',resetFailed:'Request failed. Try again or contact your coordinator.',enterEmail:'Enter your email address first.',passwordMismatch:'Passwords must match and contain at least 12 characters.',passwordSaved:'Password updated.',passwordFailed:'Unable to update password. Try again.',profileSaved:'Profile saved.',conflict:'Unable to save: data changed elsewhere or access changed. Reload before retrying.',logoutFailed:'Sign-out failed. Try again or close this tab.',teacher:'Teacher',learner:'Learner',reviewer:'Reviewer',admin:'Administrator'}
};
// Read the same current local settings as the portal, without changing any stored data.
function readPortalPreferences(){
 let key='learning-cri-v01';
 try{const packed=localStorage.getItem('learning-cri-local-course-v1');if(packed){const course=parseCoursePackage(packed);key='learning-cri-course-state/'+course.id+'/'+course.version}}catch{}
 try{const raw=JSON.parse(localStorage.getItem(key)||'null');return localPreferences(raw?.schemaVersion===1?raw:null)}catch{return localPreferences(null)}
}
let appearance=readPortalPreferences(),language=appearance.language,state={status:'loading'},busy=false,serial=0,client,service,recovery=false,statusKey='loading',statusError=false,hasSession=false;
const t=k=>labels[language][k]||labels.it[k]||k;
const tr=(it,en)=>language==='en'?en:it;
let invitations=[],invitationService=null,invitationSerial=0;
function clearInvitations(){++invitationSerial;invitations=[];drawInvitations()}
function drawInvitations(){const section=$('invitations'),list=$('invitation-list');if(!section||!list)return;section.hidden=!invitations.length;list.replaceChildren();$('invitation-heading').textContent=tr('Inviti ricevuti','Received invitations');for(const i of invitations){const row=document.createElement('div');row.className='account-invitation-row';const copy=document.createElement('div');const title=document.createElement('strong');title.textContent=i.course_label||i.edition_label||tr('Corso','Course');const meta=document.createElement('p');meta.className='small muted';meta.textContent=[i.kind==='collaborator'?tr('Collaborazione','Collaboration'):tr('Iscrizione al corso','Course enrollment'),i.edition_label,i.teacher_label].filter(Boolean).join(' · ');copy.append(title,meta);const actions=document.createElement('div');actions.className='actions';for(const accept of [false,true]){const btn=document.createElement('button');btn.type='button';btn.className='btn'+(accept?' primary':'');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',accept?'M20 6 9 17l-5-5':'M18 6 6 18 M6 6l12 12');svg.append(path);btn.append(svg,document.createTextNode(accept?tr('Accetta','Accept'):tr('Rifiuta','Decline')));btn.disabled=busy;btn.addEventListener('click',()=>run(async()=>{if(state.status!=='active'||!invitationService)return;const user=state.user.id;if(accept)await invitationService.accept(user,i.id);else await invitationService.revoke(user,i.id);await refreshInvitations()}));actions.append(btn)}row.append(copy,actions);list.append(row)}}
async function refreshInvitations(){const ticket=++invitationSerial;if(!invitationService||state.status!=='active'||recovery)return;const user=state.user.id;try{const result=await invitationService.receivedInvitations();if(ticket!==invitationSerial||state.status!=='active'||state.user.id!==user||result.user!==user)return;invitations=result.invitations;drawInvitations()}catch{if(ticket===invitationSerial){invitations=[];drawInvitations()}}}
const toggle=(id,visible)=>{$(id).hidden=!visible};
function message(key,error=false,focus=false){statusKey=key;statusError=error;if(key==='loading'&&!error)$('status').dataset.loadScope=['login-view','recovery-view','account-view'].every(id=>$(id).hidden)?'page':'inline';else delete $('status').dataset.loadScope;$('status').textContent=t(key);$('status').dataset.error=String(error);if(focus)$('status').focus()}
function translate(){
 document.documentElement.lang=language;document.title=t('brand')+' — '+t('title');for(const el of document.querySelectorAll('[data-label]'))el.textContent=t(el.dataset.label);
 $('header-settings').title=t('settings');updateGreeting();
 for(const [id,key] of [['logout','logout'],['retry','retry']])$(id).title=t(key);
 const saveProfile=$('profile-form').querySelector('button[type=submit]');saveProfile.title=t('saveProfile');message(statusKey,statusError);
 if(state.status==='active')drawRoles();drawInvitations();
}
function updateGreeting(){
 $('header-profile-label').textContent=personalGreeting(state.status==='active'&&!recovery?state.profile?.display_name:'',language,t('personalArea'));
}
function drawRoles(){const list=$('roles');list.replaceChildren();for(const r of state.roles||[]){const li=document.createElement('li');li.textContent=r.organization+' — '+t(r.role);list.append(li)}}
function applyAppearance(p){
 const html=document.documentElement;html.dataset.theme=p.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p.theme;
 html.dataset.contrast=p.contrast?'high':'normal';html.dataset.motion=p.motion?'reduce':'normal';html.dataset.focus=p.strongFocus?'strong':'subtle';html.dataset.largeText=String(p.scale>130);html.style.setProperty('--scale',p.scale+'%');
}
function clearPrivate(){
 $('account-email').textContent='';$('roles').replaceChildren();$('display-name').value='';clearInvitations();
}
function display(next,{retainStatus=false}={}){
 state=next;const active=next.status==='active';
 toggle('login-view',next.status==='signed-out'&&!recovery);
 toggle('recovery-view',recovery&&['active','unassigned','recovery'].includes(next.status));
 toggle('account-view',active&&!recovery);
 toggle('logout',!!next.user||hasSession);toggle('retry',next.status==='error'||next.status==='unassigned'||next.status==='active');
 if(!active||recovery)clearPrivate();
 else{
  $('account-email').textContent=next.user.email;$('display-name').value=next.profile?.display_name||'';drawRoles();clearInvitations();void refreshInvitations();
 }
 updateGreeting();
 if(!retainStatus)message(recovery?'newPassword':active?'active':next.status==='unassigned'?'unassigned':next.status==='signed-out'?'ready':next.status==='error'?'error':'loading',next.status==='error');
}
function setBusy(value){
 busy=value;for(const el of document.querySelectorAll('form button, form input, form select, #logout, #retry, #invitation-list button'))el.disabled=value;
 $('account-main').setAttribute('aria-busy',String(value));
}
function errorKey(e){return {'credentials':'credentials','account-unverified':'unverified','access-revoked':'revoked','reset-failed':'resetFailed','password-length':'passwordMismatch','password-failed':'passwordFailed','logout-failed':'logoutFailed','conflict':'conflict'}[e?.code]||'error'}
async function refresh(){
 const ticket=++serial;
 try{
  const user=recovery?await service.verifiedUser():null;
  const next=recovery&&user?{status:'recovery',user}:await service.snapshot();if(ticket!==serial)return;
  if(next.status==='signed-out'){recovery=false;hasSession=false}else if(next.user)hasSession=true;display(next);
 }catch(e){if(ticket!==serial)return;display({status:'error'});message(errorKey(e),true)}
}
async function run(fn){
 if(busy||!service)return;setBusy(true);
 try{await fn()}catch(e){message(errorKey(e),true,true)}
 finally{setBusy(false)}
}
$('retry').addEventListener('click',()=>run(refresh));
$('login').addEventListener('submit',e=>{e.preventDefault();run(async()=>{const email=$('email').value,password=$('password').value;$('password').value='';message('loading');await service.login(email,password);await refresh()})});
$('reset').addEventListener('click',()=>run(async()=>{
 if(!$('email').checkValidity()){message('enterEmail',true,true);$('email').focus();return}
 await service.reset($('email').value,new URL('./account.html',location.href).href);message('resetSent',false,true);
}));
$('recovery').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
 const p=$('new-password').value,c=$('confirm-password').value;$('new-password').value='';$('confirm-password').value='';
 if(p!==c||p.length<12){message('passwordMismatch',true,true);return}
 await service.changePassword(p);recovery=false;await refresh();message('passwordSaved',false,true);
})});
$('logout').addEventListener('click',()=>run(async()=>{
 await service.logout();++serial;recovery=false;hasSession=false;clearPrivate();$('email').value='';display({status:'signed-out'});
}));
$('profile-form').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
 if(state.status!=='active')return;const id=state.user.id,exists=!!state.profile;
 const profile=await service.saveProfile(id,$('display-name').value,exists);
 if(state.status==='active'&&state.user.id===id){state={...state,profile};$('display-name').value=profile.display_name;updateGreeting();message('profileSaved',false,true)}
})});
applyAppearance(appearance);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(appearance.theme==='system')applyAppearance(appearance)});
window.addEventListener('storage',()=>{appearance=readPortalPreferences();language=appearance.language;applyAppearance(appearance);translate()});
translate();
try{
 const inviteType=new URLSearchParams(location.hash.slice(1)).get('type');
 recovery=inviteType==='invite'||inviteType==='recovery';
 client=createPortalClient(globalThis.supabase?.createClient);service=createAccountService(client);invitationService=createCourseCloud({clientFactory:async()=>createPortalClient(globalThis.supabase?.createClient)});
 // No asynchronous Supabase calls inside the callback: schedule work after the SDK lock is released.
 client.auth.onAuthStateChange((event,session)=>{
  if(event==='PASSWORD_RECOVERY')recovery=true;
  hasSession=!!session;
  if(event==='SIGNED_OUT'){++serial;recovery=false;clearPrivate();display({status:'signed-out'});return}
  if(event==='TOKEN_REFRESHED'||event==='USER_UPDATED'||(event==='SIGNED_IN'&&state.status==='active'&&session?.user?.id===state.user.id&&!recovery))return;
  if(event==='INITIAL_SESSION'||event==='SIGNED_IN'||event==='PASSWORD_RECOVERY')setTimeout(()=>{if(!busy)refresh()},0);
 });
 // Recheck access after returning to the tab without replacing dirty forms when still authorized.
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&state.status==='active'&&!busy)run(async()=>{
  try{const next=await service.access();if(next.status!=='active'||next.user.id!==state.user.id)display(next);else await refreshInvitations()}catch(e){display({status:'error'});message(errorKey(e),true)}
 })});
}catch{display({status:'error'});message('sdk',true);$('retry').hidden=true}
