import {createPortalClient} from './supabase-auth-client.js';
import {createAccountService} from './supabase-auth-service.js';
import {preferenceDefaults,validatePreferences,writePreferenceHandoff} from './supabase-preferences.js';
const $=id=>document.getElementById(id);
const labels={
 it:{brand:"Formazione",skip:'Salta al contenuto',back:'Indietro',profile:'Profilo',appearance:'Aspetto',accessibility:'Accessibilità',reader:'Lettura',title:'Account',development:'Ambiente di sviluppo — accesso su invito.',retry:'Riprova',email:'Email',password:'Password',login:'Accedi',reset:'Recupera password',newPassword:'Imposta password',confirmPassword:'Conferma password',save:'Salva',organizations:'Comitati e ruoli',displayName:'Nome visualizzato',saveProfile:'Salva profilo',preferences:'Preferenze',language:'Lingua',theme:'Tema',light:'Chiaro',dark:'Scuro',system:'Sistema',scale:'Dimensione testo',contrast:'Contrasto elevato',motion:'Riduci animazioni',strongFocus:'Focus marcato',termBackground:'Sfondo termini',termBorder:'Bordo termini',savePrefs:'Salva preferenze cloud',applyLocal:'Applica preferenze salvate alla demo locale',logout:'Esci',loading:'Caricamento…',ready:'Accedi con un account autorizzato.',active:'Account autorizzato.',unassigned:'Account autenticato, ma senza un Comitato attivo. Contatta il referente.',sdk:'SDK non disponibile. Questa pagina richiede la build cloud.',error:'Servizio non disponibile. Riprova.',credentials:'Accesso non riuscito. Verifica le credenziali.',unverified:'Account non verificato o non supportato.',revoked:'Accesso non più autorizzato. Ricarica lo stato.',resetSent:'Se l’account è abilitato, riceverai le istruzioni di recupero.',resetFailed:'Richiesta non riuscita. Riprova o contatta il referente.',enterEmail:'Inserisci prima il tuo indirizzo email.',passwordMismatch:'Le password devono coincidere e contenere almeno 12 caratteri.',passwordSaved:'Password aggiornata.',passwordFailed:'Impossibile aggiornare la password. Riprova.',profileSaved:'Profilo salvato.',preferencesSaved:'Preferenze salvate.',conflict:'Salvataggio non riuscito: dati modificati altrove o permessi cambiati. Ricarica prima di riprovare.',logoutFailed:'Disconnessione non riuscita. Riprova o chiudi questa scheda.',localFailed:'Impossibile trasferire le preferenze a questo browser.',localConfirm:'Applicare le preferenze salvate al corso locale attualmente aperto?',teacher:'Docente',learner:'Allievo',reviewer:'Revisore',admin:'Amministratore'},
 en:{brand:"Learning",skip:'Skip to content',back:'Back',profile:'Profile',appearance:'Appearance',accessibility:'Accessibility',reader:'Reading',title:'Account',development:'Development environment — invite-only access.',retry:'Retry',email:'Email',password:'Password',login:'Sign in',reset:'Reset password',newPassword:'Set password',confirmPassword:'Confirm password',save:'Save',organizations:'Committees and roles',displayName:'Display name',saveProfile:'Save profile',preferences:'Preferences',language:'Language',theme:'Theme',light:'Light',dark:'Dark',system:'System',scale:'Text size',contrast:'High contrast',motion:'Reduce motion',strongFocus:'Strong focus',termBackground:'Term background',termBorder:'Term border',savePrefs:'Save cloud preferences',applyLocal:'Apply saved preferences to the local demo',logout:'Sign out',loading:'Loading…',ready:'Sign in with an authorized account.',active:'Authorized account.',unassigned:'Signed in, but no active committee membership. Contact your coordinator.',sdk:'SDK unavailable. This page requires the cloud build.',error:'Service unavailable. Try again.',credentials:'Sign-in failed. Check your credentials.',unverified:'Unverified or unsupported account.',revoked:'Access no longer authorized. Reload your account.',resetSent:'If the account is enabled, recovery instructions will be sent.',resetFailed:'Request failed. Try again or contact your coordinator.',enterEmail:'Enter your email address first.',passwordMismatch:'Passwords must match and contain at least 12 characters.',passwordSaved:'Password updated.',passwordFailed:'Unable to update password. Try again.',profileSaved:'Profile saved.',preferencesSaved:'Preferences saved.',conflict:'Unable to save: data changed elsewhere or access changed. Reload before retrying.',logoutFailed:'Sign-out failed. Try again or close this tab.',localFailed:'Unable to transfer preferences to this browser.',localConfirm:'Apply saved preferences to the currently open local course?',teacher:'Teacher',learner:'Learner',reviewer:'Reviewer',admin:'Administrator'}
};
let language=navigator.language?.toLowerCase().startsWith('en')?'en':'it',state={status:'loading'},busy=false,serial=0,client,service,recovery=false,statusKey='loading',statusError=false,hasSession=false;
const t=k=>labels[language][k]||labels.it[k]||k;
const fields=Object.keys(preferenceDefaults);
const toggle=(id,visible)=>{$(id).hidden=!visible};
function message(key,error=false,focus=false){statusKey=key;statusError=error;$('status').textContent=t(key);$('status').dataset.error=String(error);if(focus)$('status').focus()}
function translate(){
 document.documentElement.lang=language;for(const el of document.querySelectorAll('[data-label]'))el.textContent=t(el.dataset.label);
 $('lang-label').textContent=language==='it'?'English':'Italiano';$('lang-label').lang=language==='it'?'en':'it';
 for(const [id,key] of [['logout','logout'],['retry','retry']])$(id).title=t(key);
 const saveProfile=$('profile-form').querySelector('button[type=submit]');saveProfile.title=t('saveProfile');message(statusKey,statusError);
 if(state.status==='active')drawRoles();
}
function drawRoles(){const list=$('roles');list.replaceChildren();for(const r of state.roles||[]){const li=document.createElement('li');li.textContent=r.organization+' — '+t(r.role);list.append(li)}}
function applyAppearance(p){
 const html=document.documentElement;html.dataset.theme=p.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p.theme;
 html.dataset.contrast=p.contrast?'high':'normal';html.dataset.motion=p.motion?'reduce':'normal';html.dataset.focus=p.strongFocus?'strong':'subtle';html.dataset.largeText=String(p.scale>130);html.style.setProperty('--scale',p.scale+'%');
}
function clearPrivate(){
 $('account-email').textContent='';$('roles').replaceChildren();$('display-name').value='';
 for(const key of fields){const el=$('pref-'+key);if(el.type==='checkbox')el.checked=preferenceDefaults[key];else el.value=preferenceDefaults[key]}
}
function display(next,{retainStatus=false}={}){
 state=next;const active=next.status==='active';
 toggle('login-view',next.status==='signed-out'&&!recovery);
 toggle('recovery-view',recovery&&['active','unassigned','recovery'].includes(next.status));
 toggle('account-view',active&&!recovery);
 toggle('logout',!!next.user||hasSession);toggle('retry',next.status==='error'||next.status==='unassigned'||next.status==='active');
 if(!active||recovery)clearPrivate();
 else{
  $('account-email').textContent=next.user.email;$('display-name').value=next.profile?.display_name||'';drawRoles();
  for(const key of fields){const el=$('pref-'+key),v=next.preferences[key];if(el.type==='checkbox')el.checked=v;else el.value=v}
  applyAppearance(next.preferences);
 }
 if(!retainStatus)message(recovery?'newPassword':active?'active':next.status==='unassigned'?'unassigned':next.status==='signed-out'?'ready':next.status==='error'?'error':'loading',next.status==='error');
}
function setBusy(value){
 busy=value;for(const el of document.querySelectorAll('form button, form input, form select, #logout, #retry'))el.disabled=value;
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
$('lang').addEventListener('click',()=>{language=language==='it'?'en':'it';translate()});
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
 if(state.status==='active'&&state.user.id===id){state={...state,profile};$('display-name').value=profile.display_name;message('profileSaved',false,true)}
})});
$('preferences-form').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
 if(state.status!=='active')return;const values={};for(const key of fields){const el=$('pref-'+key);values[key]=el.type==='checkbox'?el.checked:key==='scale'?Number(el.value):el.value}
 const id=state.user.id,prefs=await service.savePreferences(id,validatePreferences(values),state.revision);
 if(state.status==='active'&&state.user.id===id){state={...state,...prefs};applyAppearance(prefs.preferences);message('preferencesSaved',false,true)}
})});
$('apply-local').addEventListener('click',()=>run(async()=>{
 if(state.status!=='active')return;const current=await service.access();if(current.status!=='active'||current.user.id!==state.user.id){await refresh();return}
 if(!confirm(t('localConfirm')))return;
 try{writePreferenceHandoff(sessionStorage,state.preferences);location.assign(new URL('./#settings',location.href).href)}catch{message('localFailed',true,true)}
}));
translate();
try{
 const inviteType=new URLSearchParams(location.hash.slice(1)).get('type');
 recovery=inviteType==='invite'||inviteType==='recovery';
 client=createPortalClient(globalThis.supabase?.createClient);service=createAccountService(client);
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
  try{const next=await service.access();if(next.status!=='active'||next.user.id!==state.user.id)display(next)}catch(e){display({status:'error'});message(errorKey(e),true)}
 })});
}catch{display({status:'error'});message('sdk',true);$('retry').hidden=true}
