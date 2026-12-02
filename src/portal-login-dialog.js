import {bindModalDialog} from './application-overlays.js?v=1';
import {createAccountService} from './supabase-auth-service.js?v=0.5.79';
/** Same-tab sign-in: the existing account service still enforces verified identities. */
export function createPortalLoginDialog({h,icon,tr,btn,stack,actions,refreshIcons,client,onSuccess}){
 let active=null;
 function open(){
  if(active?.open)return;
  const dialog=h('dialog',{class:'portal-login-dialog','aria-labelledby':'portal-login-title'});active=dialog;
  const email=h('input',{id:'portal-login-email',type:'email',required:true,autocomplete:'username',placeholder:tr('Indirizzo email','Email address')});
  const password=h('input',{id:'portal-login-password',type:'password',required:true,autocomplete:'current-password',placeholder:tr('Inserisci password','Enter password')});
  const status=h('p',{role:'status',class:'small muted'});
  const cancel=btn(tr('Annulla','Cancel'),()=>dialog.close(),false,'x');
  const submit=btn(tr('Accedi','Sign in'),null,true,'log-in',{type:'submit'});
  let busy=false;
  const form=h('form',{class:'stack compact',onSubmit:async e=>{
   e.preventDefault();if(busy)return;busy=true;cancel.disabled=submit.disabled=email.disabled=password.disabled=true;
   status.textContent=tr('Accesso in corso…','Signing in…');
   try{const service=createAccountService(await client());await service.login(email.value,password.value);password.value='';dialog.close();onSuccess()}
   catch(err){password.value='';status.textContent=err?.code==='credentials'?tr('Accesso non riuscito. Verifica le credenziali.','Sign-in failed. Check your credentials.'):tr('Servizio non disponibile. Riprova.','Service unavailable. Try again.');busy=false;cancel.disabled=submit.disabled=email.disabled=password.disabled=false;password.focus()}
  }},h('label',{class:'field'},h('span',{},tr('Email','Email')),email),h('label',{class:'field'},h('span',{},tr('Password','Password')),password),status,actions(cancel,submit),h('a',{href:'./account.html'},tr('Recupera password','Reset password')));
  dialog.append(stack(h('h2',{id:'portal-login-title'},tr('Accedi','Sign in')),form));
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  dialog.addEventListener('close',()=>{password.value='';if(active===dialog)active=null;dialog.remove()},{once:true});
  document.body.append(dialog);refreshIcons(dialog);bindModalDialog(dialog).open();email.focus();
 }
 return Object.freeze({open});
}
