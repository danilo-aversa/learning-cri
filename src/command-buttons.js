// Semantic command defaults for legacy text buttons. Explicit supported icons win.
export function isContinueCommand(label){
 return /^(?:continua(?:\s|$)|continue(?:\s|$)|next$)/i.test(String(label).trim());
}
const patterns=[
 [/^(?:indietro|precedente|torna|back|previous|return)(?:\s|$)/i,'arrow-left'],
 [/^(?:continua|continue|next|avanti)(?:\s|$)/i,'arrow-right'],
 [/^(?:salva|save|applica|apply)(?:\s|$)/i,'save'],
 [/^(?:annulla|chiudi|cancel|close|rifiuta|reject|ritira|withdraw)(?:\s|$)/i,'x'],
 [/^(?:elimina|rimuovi|cancella|delete|remove|discard|clear)(?:\s|$)/i,'trash-2'],
 [/^(?:modifica|edit|rinomina|rename)(?:\s|$)/i,'pencil'],
 [/^(?:nuov[oa]|aggiungi|crea|new|add|create)(?:\s|$)/i,'plus'],
 [/^(?:riprova|ricarica|aggiorna|retry|try again|reload|refresh)(?:\s|$)/i,'refresh-cw'],
 [/^(?:ripristina|restore|reset|azzera|nuovo tentativo)(?:\s|$)/i,'rotate-ccw'],
 [/^(?:stampa|print)(?:\s|$)/i,'printer'],
 [/^(?:esporta|scarica|export|download)(?:\s|$)/i,'download'],
 [/^(?:importa|carica|import|upload|load)(?:\s|$)/i,'upload'],
 [/^(?:copia|duplica|copy|duplicate)(?:\s|$)/i,'copy'],
 [/^(?:conferma|verifica|approva|concludi|completa|confirm|check|approve|finish|complete|submit|consegna)(?:\s|$)/i,'check'],
 [/^(?:cerca|search|find)(?:\s|$)/i,'search'],
 [/^(?:mostra suggerimento|show hint|suggerimento|hint)(?:\s|$)/i,'lightbulb'],
 [/^(?:anteprima|preview|mostra|show)(?:\s|$)/i,'eye'],
 [/^(?:classroom|proiezione|presenta|projection|present)(?:\s|$)/i,'presentation'],
 [/^(?:accedi|account|sign in|log in|profilo|profile)(?:\s|$)/i,'user-round'],
 [/^(?:esci|disconnetti|termina sessione|sign out|disconnect|end session)(?:\s|$)/i,'power'],
 [/^(?:inizia|avvia|riprendi|start|begin|resume)(?:\s|$)/i,'play'],
 [/^(?:pausa|pause|metti in pausa)(?:\s|$)/i,'timer'],
 [/^(?:ripassa|ripasso|review|lezion[ei]|lesson|courses?|corsi)(?:\s|$)/i,'book-open'],
 [/^(?:esercitati|esercitazione|practice|compiti|homework|invia in revisione)(?:\s|$)/i,'clipboard-check'],
 [/^(?:impostazioni|settings|configure|configura)(?:\s|$)/i,'settings'],
 [/^(?:storico|history)(?:\s|$)/i,'history'],
 [/^(?:enciclopedia|encyclop[ae]edia|library)(?:\s|$)/i,'library-big'],
 [/^(?:\d+\s*min)(?:\s|$)/i,'clock']
];
export function commandIcon(label){
 const text=String(label||'').trim();
 if(!text||!/[\p{L}]{2}/u.test(text))return null; // numbers, formula keys and symbols are controls, not text commands.
 return patterns.find(([re])=>re.test(text))?.[1]||'chevron-right';
}
export function decorateCommand(el,{hasIcon,makeIcon}){
 if(!el.matches('button.btn,a.btn,button.reader-nav-button'))return el;
 const label=el.textContent.trim();
 if(!label)return el;
 const fallback=commandIcon(label);
 const existing=Array.from(el.querySelectorAll('i[data-lucide]'));
 // Existing specialised icon-only controls must keep their authored semantics.
 for(const node of existing)if(!hasIcon(node.getAttribute('data-lucide'))&&fallback)node.replaceWith(makeIcon(fallback));
 if(fallback&&!el.querySelector('svg,i[data-lucide],.icon'))el.prepend(makeIcon(fallback));
 if(isContinueCommand(label))el.setAttribute('data-command-icon-side','end');
 return el;
}
