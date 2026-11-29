// Shared Studio destructive-action confirmation. No native confirm dialogs for delete buttons.
export const DELETE_MIN_MS=300, DELETE_EXPIRY_MS=4000;
export function deleteDecision(armedAt,now){
 if(armedAt===null||now-armedAt>=DELETE_EXPIRY_MS)return "arm";
 return now-armedAt<DELETE_MIN_MS?"ignore":"confirm";
}
export function guardDelete(action,tr){
 let armedAt=null,timer=null,element=null,oldTitle=null,oldLabel=null;
 function reset(){
  clearTimeout(timer);timer=null;armedAt=null;
  if(!element)return;
  element.removeAttribute("data-delete-armed");
  if(oldTitle===null)element.removeAttribute("title");else element.setAttribute("title",oldTitle);
  if(oldLabel===null)element.removeAttribute("aria-label");else element.setAttribute("aria-label",oldLabel);
  element.removeEventListener("blur",reset);
  element.removeEventListener("keydown",escape);
  element=null;
 }
 function escape(e){if(e.key==="Escape"){e.preventDefault();e.stopPropagation();reset()}}
 return e=>{
  const button=e.currentTarget;if(button.disabled)return;
  const now=performance.now(),decision=deleteDecision(armedAt,now);
  if(decision==="ignore")return;
  if(decision==="confirm"){reset();action(e);return}
  reset();element=button;armedAt=now;oldTitle=button.getAttribute("title");oldLabel=button.getAttribute("aria-label");
  const hint=tr("Conferma eliminazione: clicca di nuovo","Confirm deletion: click again");
  button.dataset.deleteArmed="true";button.setAttribute("title",hint);button.setAttribute("aria-label",hint);
  button.addEventListener("blur",reset);button.addEventListener("keydown",escape);
  timer=setTimeout(reset,DELETE_EXPIRY_MS);
 };
}
