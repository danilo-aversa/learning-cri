// Minimal readiness transport; official SDK and Auth are separate follow-up work.
// Never accept a bearer token, secret key or user data for this anonymous check.
export function validateConfig(config) {
  const url = new URL(config.url);
  if (url.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname)
    || url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw Error('invalid-project-url');
  if (typeof config.publishableKey !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey))
    throw Error('invalid-publishable-key');
  if (!Number.isSafeInteger(config.foundationVersion) || config.foundationVersion < 1)
    throw Error('invalid-foundation-version');
  return url.origin;
}
export async function checkFoundation(config, {fetcher = globalThis.fetch, timeout = 8000, signal} = {}) {
  const origin = validateConfig(config);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, {once:true});
  const timer = setTimeout(abort, timeout);
  try {
    const response = await fetcher(origin + '/rest/v1/rpc/cri_foundation_version', {
      method:'POST', headers:{apikey:config.publishableKey,'Content-Type':'application/json'},
      body:'{}', cache:'no-store', credentials:'omit', redirect:'error', signal:controller.signal
    });
    if (!response.ok) return {ok:false, code:response.status === 404 ? 'migration-unavailable' :
      [401,403].includes(response.status) ? 'access-denied' : 'http-error', status:response.status};
    const version = await response.json();
    if (version !== config.foundationVersion) return {ok:false,code:'version-mismatch'};
    return {ok:true,version};
  } catch {
    return {ok:false,code:controller.signal.aborted?'cancelled-or-timeout':'network-or-response-error'};
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
  }
}
