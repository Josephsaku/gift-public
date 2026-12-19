import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {validateOrigin} from './selfhost.mjs';

const origin = validateOrigin(process.argv[2] || 'http://127.0.0.1:4173');
const key = () => randomBytes(32).toString('hex');
const settings = [
  'PUBLIC_ORIGIN=' + origin,
  'ADMIN_PASSWORD=' + key(),
  'DATA_KEY=' + key(),
  'INBOX_TOKEN=' + key(),
  'HOST=127.0.0.1',
  'PORT=4173',
  'TRUST_PROXY=0',
  ''
].join('\n');
try {
  writeFileSync(new URL('../.env',import.meta.url),settings,{flag:'wx',mode:0o600});
  console.log('已生成 .env。管理员账号为 admin，密码见 ADMIN_PASSWORD。请妥善备份，勿提交此文件。');
} catch(e) {
  if(e.code !== 'EEXIST') throw e;
  console.error('.env 已存在，未覆盖原有密钥。');
  process.exitCode=1;
}
