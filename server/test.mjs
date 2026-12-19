import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import card from '../dist/card.mjs';


const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../drizzle/0000_deliveries.sql',import.meta.url),'utf8'));
const DB={
  prepare(sql){
    const s=db.prepare(sql);
    return {bind(...args){this.args=args;return this}, run(){return s.run(...this.args)},first(){return s.get(...this.args)},
      exec(){return sql.startsWith('SELECT')?{results:s.all(...(this.args||[]))}:{meta:s.run(...this.args)}}};
  },
  batch:async stmts=>stmts.map(s=>s.exec())
};
const env={DB,INBOX_OWNER:'owner@example.invalid',CARD_ORIGIN:'https://card.example',DATA_KEY:randomBytes(32).toString('hex'),INBOX_TOKEN:randomBytes(32).toString('hex')};
const req=(p,init)=>card.fetch(new Request(env.CARD_ORIGIN+p,init),env);
const owner=(path='/items',method='GET',origin=env.CARD_ORIGIN,email=env.INBOX_OWNER)=>req('/admin'+path,{method,headers:{origin,'oai-authenticated-user-id':'owner','oai-authenticated-user-email':email}});
const submit=(data,origin=env.CARD_ORIGIN)=>req('/api/deliveries',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
const form={id:crypto.randomUUID(),recipient:'测试',station:'测试区虚拟驿站',gift:'无印良品睡眠喷雾',phone:'1'+'30'+'0'.repeat(8)};
assert.equal((await req('/admin')).status,302);
assert.equal((await req('/admin/items')).status,403);
assert.equal((await owner('/items','GET',env.CARD_ORIGIN,'someone@example.invalid')).status,403);
assert.equal((await owner('')).status,200);
assert.equal((await req('/api/deliveries')).status,404);
assert.equal((await submit(form,'https://other.example')).status,403);
assert.equal((await submit({...form,phone:'000'})).status,400);
assert.equal((await submit({...form,station:'x'.repeat(5000)})).status,400);
assert.equal((await submit(form)).status,201);
assert.equal((await submit(form)).status,200);
assert(!JSON.stringify(db.prepare('SELECT * FROM deliveries').all()).includes(form.station));
let rows=(await (await owner()).json()).items;
assert.equal(rows.length,1);
assert.equal(rows[0].phone,form.phone);
assert.equal(rows[0].station,form.station);
assert.equal((await owner('/items/'+form.id,'DELETE','https://other.example')).status,403);
assert.equal((await owner('/items/'+form.id,'DELETE')).status,200);
assert.equal((await (await owner()).json()).items.length,0);
for(let i=0;i<4;i++)assert.equal((await submit({...form,id:crypto.randomUUID()})).status,201);
assert.equal((await submit({...form,id:crypto.randomUUID()})).status,429);
db.exec('UPDATE deliveries SET created=0');
assert.equal((await (await owner()).json()).items.length,0);
console.log('PASS: privacy, consent endpoint, validation, duplicate retries, encryption, inbox, deletion, rate limiting, retention');
