// The build inserts the self-contained card. Secrets are supplied at runtime.
const page = /*__CARD_HTML__*/null;
const inbox = /*__ADMIN_HTML__*/null;
const headers = {
  'Cache-Control':'private, no-store',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow, noarchive',
  'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
const result = (status, body={}) => Response.json(body,{status,headers});
const enc = new TextEncoder();
const hex = s => Uint8Array.from(s.match(/../g), h => parseInt(h,16));
const day = 86400000;
const gifts = ['山姆大鸡腿','山姆苹果干','无印良品睡眠喷雾'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function readForm(request) {
  if(request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body) return;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(3072);
  let used = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    if (used + value.length > bytes.length) { await reader.cancel(); return; }
    bytes.set(value, used);
    used += value.length;
  }
  let data;
  try { data = JSON.parse(new TextDecoder().decode(bytes.subarray(0,used))); } catch { return; }
  const {id, gift, recipient, phone, station} = data || {};
  if (![id,gift,recipient,phone,station].every(s => typeof s==='string' && s.trim() &&
      s===s.trim() && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s))) return;
  if(!uuid.test(id) || !gifts.includes(gift) || recipient.length>30 || !/^1[3-9]\d{9}$/.test(phone)
      || station.length<5 || station.length>160) return;
  return {id,gift,recipient,phone,station};
}

async function seal(data, keyString) {
  const key = await crypto.subtle.importKey('raw',hex(keyString),'AES-GCM',false,['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(data.id)},key,enc.encode(JSON.stringify(data)));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(ciphertext)));
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if ((path==='/' || path==='/index.html') && ['GET','HEAD'].includes(request.method)) {
    return new Response(request.method==='HEAD' ? null : (page ?? env.PAGE),{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  }
  if (!env.DB || !env.DATA_KEY || !env.INBOX_TOKEN) return result(503);
  const now = Date.now();
  if(path==='/api/deliveries' && request.method==='POST') {
    if(request.headers.get('origin')!==url.origin) return result(403);
    const data = await readForm(request);
    if(!data) return result(400);
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const key = await crypto.subtle.importKey('raw',hex(env.INBOX_TOKEN),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const mac = await crypto.subtle.sign('HMAC',key,enc.encode(Math.floor(now/day)+'/'+ip));
    const source = btoa(String.fromCharCode(...new Uint8Array(mac)));
    const payload = await seal(data,env.DATA_KEY);
    const [,write] = await env.DB.batch([
      env.DB.prepare('DELETE FROM deliveries WHERE created < ?').bind(now-14*day),
      env.DB.prepare('INSERT OR IGNORE INTO deliveries (id,created,payload,source) SELECT ?,?,?,? WHERE (SELECT count(*) FROM deliveries WHERE source=? AND created>?)<4 AND (SELECT count(*) FROM deliveries)<100')
        .bind(data.id,now,payload,source,source,now-600000)
    ]);
    if(write.meta.changes) return result(201,{ok:true});
    const previous = await env.DB.prepare('SELECT id FROM deliveries WHERE id=? AND source=?').bind(data.id,source).first();
    return previous ? result(200,{ok:true}) : result(429);
  }
  if(path==='/admin' || path.startsWith('/admin/')) {
    // A standalone server supplies a verified decision. Only the hosted
    // Worker uses identity headers supplied by its trusted gateway.
    if (env.standalone) {
      if (!env.ownerVerified) return result(403);
    } else {
      const email = request.headers.get('oai-authenticated-user-email')?.toLowerCase();
      const authenticated = request.headers.get('oai-authenticated-user-id') && email;
      if(!authenticated && path==='/admin' && request.method==='GET') {
        return new Response(null,{status:302,headers:{...headers,Location:'/signin-with-chatgpt?return_to=%2Fadmin'}});
      }
      if(!authenticated || email!==env.INBOX_OWNER) return result(403);
    }
    if(path==='/admin' && request.method==='GET') {
      return new Response(inbox ?? env.INBOX,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
    }
    if(path==='/admin/items' && request.method==='GET') {
      const [,list] = await env.DB.batch([
        env.DB.prepare('DELETE FROM deliveries WHERE created < ?').bind(now-14*day),
        env.DB.prepare('SELECT id,created,payload FROM deliveries ORDER BY created DESC')
      ]);
      const key = await crypto.subtle.importKey('raw',hex(env.DATA_KEY),'AES-GCM',false,['decrypt']);
      const items = await Promise.all(list.results.map(async ({id,created,payload})=>{
        const bytes = Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
        const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:enc.encode(id)},key,bytes.slice(12));
        return {...JSON.parse(new TextDecoder().decode(plain)),created};
      }));
      return result(200,{items});
    }
    const id = path.slice('/admin/items/'.length);
    if(request.method==='DELETE' && path.startsWith('/admin/items/') && uuid.test(id)) {
      if(request.headers.get('origin')!==url.origin) return result(403);
      await env.DB.prepare('DELETE FROM deliveries WHERE id=?').bind(id).run();
      return result(200,{ok:true});
    }
  }
  return result(404);
}
export default {
  async fetch(request, env) {
    try { return await handle(request,env); }
    catch { return result(503); }
  }
};
