import {makeServer} from './selfhost.mjs';
import {once} from 'node:events';
import {randomBytes, randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const key=()=>randomBytes(32).toString('hex');
const origin='https://gift.example';
const data=mkdtempSync(join(tmpdir(),'gift-test-'));
const settings={PUBLIC_ORIGIN:origin,DATA_KEY:key(),INBOX_TOKEN:key(),ADMIN_PASSWORD:key(),DATA_DIR:data};
const auth={authorization:'Basic '+Buffer.from('admin:'+settings.ADMIN_PASSWORD).toString('base64')};
const form={id:randomUUID(),recipient:'模拟收件人',gift:'山姆苹果干',phone:'1'+'30'+'0'.repeat(8),station:'虚拟测试区测试驿站'};
let server;
async function open(){
  server=makeServer(settings);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
}
const close=()=>new Promise(resolve=>server.close(resolve));
function send(path,method='GET',headers={},payload){
  return new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:server.address().port,path,method,
      headers:{host:'gift.example',origin,'content-type':'application/json',...headers}},res=>{
      let text='';
      res.setEncoding('utf8');
      res.on('data',s=>text+=s);
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text}));
    });
    req.on('error',reject);
    req.end(payload?JSON.stringify(payload):undefined);
  });
}
try{
  assert.throws(()=>makeServer({...settings,ADMIN_PASSWORD:''}));
  assert.throws(()=>makeServer({...settings,PUBLIC_ORIGIN:'http://gift.example'}));
  await open();
  const html=await send('/');
  assert.equal(html.status,200);
  assert.match(html.text,/data-delivery="enabled"/);
  assert(!html.text.includes('assets/'));
  for(const token of [settings.DATA_KEY,settings.ADMIN_PASSWORD,settings.INBOX_TOKEN]) assert(!html.text.includes(token));
  for(const path of ['/.env','/server/selfhost.mjs','/data/gifts.sqlite']) assert.equal((await send(path)).status,404);
  assert.equal((await send('/admin')).status,401);
  assert.equal((await send('/admin/items','GET',{'oai-authenticated-user-id':'admin','oai-authenticated-user-email':'owner@example.invalid'})).status,401);
  assert.equal((await send('/admin','GET',auth)).status,200);
  assert.equal((await send('/api/deliveries','POST',{origin:'https://other.example'},form)).status,403);
  assert.equal((await send('/api/deliveries','POST',{}, {...form,station:'x'.repeat(4100)})).status,413);
  assert.equal((await send('/api/deliveries','POST',{},form)).status,201);
  assert.equal((await send('/api/deliveries','POST',{},form)).status,200);
  await close();
  const raw=readFileSync(join(data,'gifts.sqlite'));
  for(const value of [form.recipient,form.station,form.phone]) assert(!raw.includes(value));
  await open();
  const result=await send('/admin/items','GET',auth);
  assert.equal(result.status,200);
  const rows=JSON.parse(result.text).items;
  assert.equal(rows.length,1);
  for(const k in form) assert.equal(rows[0][k],form[k]);
  assert.equal((await send('/admin/items/'+form.id,'DELETE')).status,401);
  assert.equal((await send('/admin/items/'+form.id,'DELETE',{...auth,origin:'https://other.example'})).status,403);
  assert.equal((await send('/admin/items/'+form.id,'DELETE',auth)).status,200);
  assert.deepEqual(JSON.parse((await send('/admin/items','GET',auth)).text).items,[]);
  console.log('PASS: standalone HTTP, Basic auth, private files, submission, persistence across restart, deletion');
}finally{
  if(server?.listening) await close();
  rmSync(data,{recursive:true,force:true});
}
