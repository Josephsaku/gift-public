import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createHash, timingSafeEqual} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {isIP} from 'node:net';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import card from './card.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(join(root, file), 'utf8');
const digest = value => createHash('sha256').update(value).digest();

export function validateOrigin(value) {
  const url = new URL(value);
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if (!(url.protocol==='https:' || (local && url.protocol==='http:')) ||
      url.username || url.password || url.search || url.hash || url.pathname!=='/') {
    throw Error('PUBLIC_ORIGIN must be an HTTPS origin, or localhost for development');
  }
  return url.origin;
}

// Serve only the existing card, inlined at startup. Never expose a directory.
function renderCard() {
  let html = read('index.html').replace('<html lang="zh-CN">','<html lang="zh-CN" data-delivery="enabled">')
    .replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+read('styles.css')+'</style>');
  const scripts = ['config.js','app.js'];
  for (const file of scripts) html=html.replace('<script defer src="'+file+'"></script>','');
  html=html.replace('</body>',()=>'<script>'+scripts.map(read).join('\n')+'</script></body>');
  return html.replace(/assets\/([a-z]+)\.(webp|jpg)/g,(path,_,ext)=>{
    const type=ext==='jpg'?'jpeg':ext;
    return 'data:image/'+type+';base64,'+readFileSync(join(root,path)).toString('base64');
  });
}

function openDatabase(directory) {
  mkdirSync(directory,{recursive:true,mode:0o700});
  const db=new DatabaseSync(join(directory,'gifts.sqlite'));
  db.exec('PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;');
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='deliveries'").get()){
    db.exec(read('drizzle/0000_deliveries.sql'));
  }
  const clean=()=>db.prepare('DELETE FROM deliveries WHERE created < ?').run(Date.now()-14*86400000);
  clean();
  const timer=setInterval(()=>{try{clean()}catch{console.error('Database cleanup failed')}},3600000);
  timer.unref();
  return {
    prepare(sql) {
      const stmt=db.prepare(sql);
      return {
        bind(...args){this.args=args;return this},
        first(){return stmt.get(...(this.args||[]))},
        run(){return stmt.run(...(this.args||[]))},
        execute(){
          return sql.startsWith('SELECT') ? {results:stmt.all(...(this.args||[]))} : {meta:this.run()};
        }
      };
    },
    batch(statements){
      db.exec('BEGIN IMMEDIATE');
      try {
        const rows=statements.map(s=>s.execute());
        db.exec('COMMIT');
        return rows;
      }catch(err){db.exec('ROLLBACK');throw err}
    },
    close(){clearInterval(timer);db.close()}
  };
}

export function makeServer(settings) {
  const origin=validateOrigin(settings.PUBLIC_ORIGIN);
  const {DATA_KEY,INBOX_TOKEN,ADMIN_PASSWORD}=settings;
  if (![DATA_KEY,INBOX_TOKEN].every(s=>typeof s==='string' && /^[a-f0-9]{64}$/i.test(s)) ||
      !ADMIN_PASSWORD || !/^[!-~]{24,128}$/.test(ADMIN_PASSWORD) ||
      new Set([DATA_KEY,INBOX_TOKEN,ADMIN_PASSWORD]).size!==3) {
    throw Error('Missing or invalid secrets. Run npm run init once, then keep .env private.');
  }
  const credential=digest('Basic '+Buffer.from('admin:'+ADMIN_PASSWORD).toString('base64'));
  const PAGE=renderCard(), INBOX=read('server/inbox.html');
  const DB=openDatabase(resolve(root,settings.DATA_DIR||'data'));
  const server=createServer({requestTimeout:15000,headersTimeout:10000}, async (req,res)=>{
    const fail = (status,extra={})=>{
      res.writeHead(status,{'Cache-Control':'no-store','Content-Type':'application/json',...extra});
      res.end('{}');
    };
    try{
      const path=req.url.split('?')[0];
      if(!/^\/[a-zA-Z0-9.\/-]*$/.test(path) || path.includes('..') || path.includes('//')) return fail(404);
      if(req.headers.host!==new URL(origin).host) return fail(400);
      const admin=path==='/admin'||path.startsWith('/admin/');
      if(admin && !timingSafeEqual(digest(req.headers.authorization||''),credential)) {
        return fail(401,{'WWW-Authenticate':'Basic realm="Gift inbox", charset="UTF-8"'});
      }
      if(!['GET','HEAD','POST','DELETE'].includes(req.method))return fail(405);
      const forwarded=req.headers['x-real-ip'];
      const client=settings.TRUST_PROXY==='1' && typeof forwarded==='string' && isIP(forwarded)
        ? forwarded : req.socket.remoteAddress;
      // Explicit allowlist: ignore all visitor-provided identity and proxy headers.
      const headers={'CF-Connecting-IP':client,'Content-Type':req.headers['content-type']||'',
                     'Origin':req.headers.origin||''};
      let body;
      if(req.method==='POST'){
        if(Number(req.headers['content-length'])>3072) return fail(413,{Connection:'close'});
        const chunks=[];
        let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>3072) return fail(413,{Connection:'close'});
          chunks.push(chunk);
        }
        body=Buffer.concat(chunks);
      }
      const request = new Request(origin+path,{method:req.method,headers,body});
      const response=await card.fetch(request,{PAGE,INBOX,DB,DATA_KEY,INBOX_TOKEN,standalone:true,ownerVerified:admin});
      const bytes=Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(bytes);
    }catch{
      if(!res.headersSent)fail(500);
      else res.destroy();
    }
  });
  server.on('close',()=>DB.close());
  return server;
}

if(import.meta.main){
  process.umask(0o077);
  const file=join(root,'.env');
  if(existsSync(file)) process.loadEnvFile(file);
  const host=process.env.HOST||'127.0.0.1';
  const port=Number(process.env.PORT||4173);
  const server=makeServer(process.env);
  server.listen(port,host,()=>console.log('Gift server listening on '+host+':'+port));
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>server.close());
}
