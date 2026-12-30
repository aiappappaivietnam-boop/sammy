import {createHash} from 'node:crypto';
// Đăng nhập Google theo OpenID Connect, kiểu máy chủ, có PKCE và nonce. Danh sách Gmail được vào chỉ nằm trên Vercel, không nằm trong mã.
const env=k=>(process.env[k]||'').trim();
const NEED=['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','PARENT_GMAIL'];
// Gmail bỏ qua dấu chấm và phần sau dấu cộng, nên so theo dạng rút gọn.
const norm=m=>{const[a,d]=String(m).trim().toLowerCase().split('@');return!d?'':/^(gmail|googlemail)\.com$/.test(d)?a.split('+')[0].replace(/\./g,'')+'@gmail.com':a+'@'+d};
const list=k=>env(k).split(/[\s,;]+/).filter(m=>/^[^@]+@[^@]+$/.test(m));
export const missing=()=>NEED.filter(k=>k=='PARENT_GMAIL'?!list(k).length:!env(k));
export const on=()=>!missing().length;
export const people=me=>[...list('PARENT_GMAIL').map(mail=>({role:'parent',mail})),...list('STUDENT_GMAIL').map(mail=>({role:'student',mail}))].map(p=>({...p,you:!!me&&norm(p.mail)==norm(me)}));
export const role=mail=>{const m=norm(mail);return m?people().find(p=>norm(p.mail)==m)?.role||null:null};
const back=origin=>origin+'/google';
export const url=(origin,c)=>'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:env('GOOGLE_CLIENT_ID'),response_type:'code',scope:'openid email',redirect_uri:back(origin),state:c.state,nonce:c.nonce,code_challenge:createHash('sha256').update(c.ver).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'});
export async function finish(origin,code,c){
const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code,client_id:env('GOOGLE_CLIENT_ID'),client_secret:env('GOOGLE_CLIENT_SECRET'),redirect_uri:back(origin),grant_type:'authorization_code',code_verifier:c.ver}),signal:AbortSignal.timeout(10000)});
const j=await r.json();if(!r.ok)throw Error(String(j.error||r.status));
// Token nhận thẳng từ Google qua HTTPS kèm client secret nên không cần kiểm chữ ký, nhưng vẫn kiểm mọi thông tin bên trong.
const t=JSON.parse(Buffer.from(j.id_token.split('.')[1],'base64url').toString('utf8')),now=Date.now()/1000;
if(!['https://accounts.google.com','accounts.google.com'].includes(t.iss))throw Error('iss');
if(t.aud!==env('GOOGLE_CLIENT_ID'))throw Error('aud');
if(!(t.exp>now-60))throw Error('exp');
if(t.nonce!==c.nonce)throw Error('nonce');
// Google chỉ chắc chắn về chủ của địa chỉ @gmail.com hoặc địa chỉ thuộc Google Workspace.
if(t.email_verified!==true||typeof t.email!='string'||!(/@gmail\.com$/i.test(t.email)||t.hd))throw Error('email');
return t.email.toLowerCase()}
