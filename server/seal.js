import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto';
// Mọi thứ được mã hóa AES-256-GCM trước khi rời máy chủ, nên nơi lưu không đọc hay sửa lén được. DATA_KEY chỉ nằm trên Vercel.
const secret=()=>(process.env.DATA_KEY||'').trim();
export const hasKey=()=>secret().length>=32;
let key;const K=()=>key??=scryptSync(secret(),'sammy-uni/v1',32);
export function seal(v,where){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',K(),iv).setAAD(Buffer.from(where));const e=Buffer.concat([c.update(JSON.stringify(v),'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),e]).toString('base64url')}
export function unseal(s,where){if(!s)return null;const b=Buffer.from(s,'base64url'),d=createDecipheriv('aes-256-gcm',K(),b.subarray(0,12),{authTagLength:16}).setAAD(Buffer.from(where)).setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8'))}
