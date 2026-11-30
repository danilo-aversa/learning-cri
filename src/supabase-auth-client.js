import {supabaseConfig} from './supabase-config.js';
import {validateConfig} from './supabase-foundation.js';
// The vendor script is copied from a pinned, lockfile-installed package during build:cloud.
export function createPortalClient(createClient,config=supabaseConfig,storage){
  if(typeof createClient!=='function')throw Error('sdk-unavailable');
  const origin=validateConfig(config);
  // Shared classroom PC: no persistent authentication in localStorage. Reload in the same tab works.
  // If sessionStorage is blocked, SDK falls back to memory; do not silently use localStorage.
  const memory=new Map();
  let selected=storage;
  try{selected=selected??globalThis.sessionStorage;const probe='learning-cri-auth-probe';selected.setItem(probe,'1');selected.removeItem(probe)}catch{selected={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}}
  return createClient(origin,config.publishableKey,{auth:{storage:selected,storageKey:'learning-cri-auth-dev-v1',autoRefreshToken:true,persistSession:true,detectSessionInUrl:true,flowType:'pkce'}});
}
