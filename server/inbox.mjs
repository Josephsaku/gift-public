const page = __ADMIN_HTML__;
const headers = {
  'Cache-Control':'private, no-store',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow, noarchive',
  'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
const reply = (status,body={}) => Response.json(body,{headers,status});
async function handle(req,env) {
  // The host only admits the owner. Do not accept anonymous service calls.
  if(!req.headers.get('oai-authenticated-user-id')) return reply(403);
  const url = new URL(req.url);
  if(url.pathname==='/' && req.method==='GET') return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  const read = url.pathname==='/items' && req.method==='GET';
  const remove = /^\/items\/[a-f0-9-]{36}$/.test(url.pathname) && req.method==='DELETE';
  if(!read && !remove) return reply(404);
  if(remove && req.headers.get('origin')!==url.origin) return reply(403);
  if(!env.INBOX_TOKEN || !env.CARD_ORIGIN || !env.DATA_KEY) return reply(503);
  const endpoint = env.CARD_ORIGIN+'/internal/inbox'+url.pathname.slice('/items'.length);
  const upstream = await fetch(endpoint,{method:req.method,headers:{'X-Inbox-Key':env.INBOX_TOKEN},redirect:'error'});
  if(!upstream.ok) return reply(502);
  const response = await upstream.json();
  if(remove) return reply(200,{ok:response.ok});
  const raw = Uint8Array.from(env.DATA_KEY.match(/../g),h=>parseInt(h,16));
  const key = await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  const items = await Promise.all(response.items.map(async ({id,created,payload})=>{
    const bytes = Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(id)},key,bytes.slice(12));
    return {...JSON.parse(new TextDecoder().decode(plain)),created};
  }));
  return reply(200,{items});
}
export default {
  async fetch(req,env) {
    try { return await handle(req,env); } catch { return reply(503); }
  }
};
