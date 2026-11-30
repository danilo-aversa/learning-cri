import {supabaseConfig} from './supabase-config.js';
import {checkFoundation} from './supabase-foundation.js';
const button=document.querySelector('#check'), output=document.querySelector('#result');
const messages={'migration-unavailable':'Funzione di verifica non disponibile. Controlla che la migrazione sia stata applicata e che la Data API sia attiva.','access-denied':'Accesso negato. Verifica la configurazione pubblica e i permessi della funzione.','http-error':'Il server ha restituito un errore.','version-mismatch':'Versione della migrazione diversa da quella attesa.','cancelled-or-timeout':'Tempo di connessione scaduto.','network-or-response-error':'Connessione o risposta non valida.'};
button.addEventListener('click',async()=>{
  button.disabled=true;output.textContent='Verifica in corso…';
  try {
    const result=await checkFoundation(supabaseConfig);
    output.textContent=result.ok?'Connessione riuscita — Foundation v'+result.version+'.':(messages[result.code]||'Verifica non riuscita.')+(result.status?' (HTTP '+result.status+')':'');
  } catch {output.textContent='Configurazione pubblica non valida.'}
  finally {button.disabled=false}
});
