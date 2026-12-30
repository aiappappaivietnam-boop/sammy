import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import * as db from '../server/store.js';
import {hasKey,seal,unseal} from '../server/seal.js';
import {clean} from '../server/clean.js';
import * as google from '../server/google.js';

// Khi đã cài Google thì chỉ còn đăng nhập bằng Gmail. Chưa cài thì vẫn dùng khóa của máy.
// Khóa đăng nhập (passkey) gắn chặt với địa chỉ này. Đổi địa chỉ thì phải tạo lại khóa.
const ORIGIN=(!process.env.VERCEL&&process.env.APP_ORIGIN)||'https://sammy-uni.vercel.app',RP=new URL(ORIGIN).hostname;
const NAME={parent:'Phụ huynh',student:'Học sinh'},DAY=86400,IDLE=7*DAY,MAX=30*DAY,FRESH=5*60;
const sha=s=>createHash('sha256').update(s).digest('hex'),rnd=()=>randomBytes(32).toString('base64url'),now=()=>Math.floor(Date.now()/1000);
class Fail extends Error{constructor(status,code,more){super(code);this.status=status;this.code=code;this.more=more}}
const cookie=(n,v,age)=>`__Host-${n}=${v}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
const read=(req,n)=>(req.headers.get('cookie')||'').split(/;\s*/).find(c=>c.startsWith(`__Host-${n}=`))?.slice(n.length+8)||'';
// Bản ghi bị sửa ngoài app, hoặc mã hóa bằng khóa khác, thì coi như không có.
const peek=(s,where)=>{try{return unseal(s,where)}catch{return null}};
const get=async key=>peek(await db.get(key),key),put=(key,v,sec)=>db.put(key,seal(v,key),sec);
// Vai trò nằm trong cả cột và phần mã hóa, hai chỗ phải khớp nhau.
const packCred=(id,c)=>seal(c,'cred:'+id),openCred=r=>{const c=r&&peek(r.v,'cred:'+r.id);return c&&c.role==r.role?{id:r.id,...c}:null};
const openData=d=>{if(!d)return null;const{v,e}=d;try{return{v,...unseal(e,'data:'+v)}}catch{throw new Fail(500,'key')}},data=async()=>openData(await db.data());

async function limit(name,who,max,sec){
const n=await db.hit(`rl:${name}:${sha(who).slice(0,24)}`,sec);
if(n>max)throw new Fail(429,'slow')}
const ip=req=>req.headers.get('x-real-ip')||(req.headers.get('x-forwarded-for')||'').split(',')[0].trim()||'-';

const log=(role,e,d='')=>db.addLog(seal({t:now(),role,e,d},'log'));
const creds=async()=>(await db.creds()).map(openCred).filter(Boolean);

// ---- phiên đăng nhập: cookie giữ mã ngẫu nhiên, máy chủ chỉ lưu bản băm
async function session(req){const k=read(req,'s');if(!/^[\w-]{43}$/.test(k))return null;const key='s:'+sha(k),s=await get(key);
if(!s||now()-s.at>MAX)return null;
// Gmail bị bỏ khỏi danh sách trên Vercel thì phiên cũ cũng mất hiệu lực.
if(google.on()?!s.mail||google.role(s.mail)!=s.role:!s.cred||!openCred(await db.cred(s.cred)))return null;
await db.touch(key,Math.max(1,Math.min(IDLE,s.at+MAX-now())));return{...s,key}}
const need=async req=>{const s=await session(req);if(!s)throw new Fail(401,'login');return s};
const fresh=async req=>{const s=await need(req);if(now()-s.at>FRESH)throw new Fail(403,'fresh');return s};
async function open(req,role,who,out){const old=read(req,'s');if(old)await db.del('s:'+sha(old));
const t=rnd();await put('s:'+sha(t),{role,...who,at:now()},IDLE);out.push(cookie('s',t,MAX))}

// ---- thử thách dùng một lần, hết hạn sau 5 phút
async function challenge(data,out){const t=rnd();await put('c:'+sha(t),data,300);out.push(cookie('c',t,300))}
async function answer(req,type,out){const t=read(req,'c');out.push(cookie('c','',0));const c=t&&peek(await db.take('c:'+sha(t)),'c:'+sha(t));if(!c||c.type!=type)throw new Fail(400,'expired');return c}

async function begin(role,grant,out){
const uid=await db.once('uid:'+role,rnd());
const o=await generateRegistrationOptions({rpName:'Sổ tay vào đại học',rpID:RP,userName:NAME[role],userDisplayName:NAME[role],userID:new Uint8Array(Buffer.from(uid,'base64url')),attestationType:'none',
excludeCredentials:(await creds()).filter(c=>c.role==role).map(c=>({id:c.id,transports:c.tr})),authenticatorSelection:{residentKey:'required',userVerification:'required'}});
await challenge({type:'reg',ch:o.challenge,role,grant},out);return{role,options:o}}

async function setup(code){const want=(process.env.SETUP_CODE||'').trim();if(want.length<12)throw new Fail(403,'nocode');
const a=createHash('sha256').update(String(code||'').trim()).digest(),b=createHash('sha256').update(want).digest();if(!timingSafeEqual(a,b))throw new Fail(403,'badcode');
const h='used:'+scryptSync(want,await db.once('salt',rnd()),32).toString('hex');
if(await db.get(h)!=null)throw new Fail(403,'usedcode');return{k:'setup',v:h}}

const OPS={
async me(req){const s=await session(req);const way={on:true,google:google.on(),miss:google.missing()};if(!s)return way;return{...way,role:s.role,mail:s.mail,data:await data()}},

async 'google-start'(req,b,out){await limit('login',ip(req),40,900);const c={type:'google',state:rnd(),nonce:rnd(),ver:rnd()};await challenge(c,out);return{url:google.url(ORIGIN,c)}},
async 'google-finish'(req,b,out){await limit('fin',ip(req),40,900);const c=await answer(req,'google',out);if(typeof b.state!='string'||b.state!==c.state)throw new Fail(400,'expired');
if(typeof b.code!='string'||!b.code||b.code.length>2000)throw new Fail(400,'cancel');let mail;
try{mail=await google.finish(ORIGIN,b.code,c)}catch(e){console.error('google',e?.message);throw new Fail(403,e?.message=='invalid_client'?'gsecret':'gbad')}
const role=google.role(mail);if(!role)throw new Fail(403,'gmail',mail);
await open(req,role,{mail},out);await log(role,'login',mail);return{role,mail,data:await data()}},
async people(req){const s=await need(req);return{people:google.people(s.mail),log:s.role=='parent'?(await db.logs()).map(x=>peek(x.v,'log')).filter(Boolean):[]}},
async 'logout-all'(req,b,out){const s=await need(req);if(s.role!='parent')throw new Fail(403,'denied');await db.delSessions();await log(s.role,'out');out.push(cookie('s','',0));return{}},

async 'setup-start'(req,b,out){await limit('setup',ip(req),8,900);await limit('setup-all','*',100,3600);return begin('parent',await setup(b.code),out)},
async 'join-start'(req,b,out){await limit('join',ip(req),20,900);const t=String(b.token||'');const i=/^[\w-]{43}$/.test(t)&&await get('i:'+sha(t));if(!i)throw new Fail(403,'badinvite');
return begin(i.role,{k:'invite',v:'i:'+sha(t)},out)},
async 'reg-finish'(req,b,out){await limit('fin',ip(req),40,900);const c=await answer(req,'reg',out);let v;
try{v=await verifyRegistrationResponse({response:b.response,expectedChallenge:c.ch,expectedOrigin:ORIGIN,expectedRPID:RP,requireUserVerification:true})}catch{throw new Fail(400,'badkey')}
if(!v.verified)throw new Fail(400,'badkey');const k=v.registrationInfo.credential;
const label=String(b.label||'').replace(/[^\p{L}\p{N} ,.()-]/gu,'').slice(0,40)||'Thiết bị';
const ok=await db.addCred(c.grant,k.id,c.role,packCred(k.id,{role:c.role,pk:Buffer.from(k.publicKey).toString('base64url'),n:k.counter,tr:(k.transports||[]).slice(0,8),label,at:now(),last:now()}));
if(!ok)throw new Fail(403,'badinvite');await open(req,c.role,{cred:k.id},out);await log(c.role,'add',label);return{role:c.role,data:await data()}},

async 'login-start'(req,b,out){await limit('login',ip(req),40,900);const o=await generateAuthenticationOptions({rpID:RP,userVerification:'required'});await challenge({type:'get',ch:o.challenge},out);return{options:o}},
async 'login-finish'(req,b,out){await limit('fin',ip(req),40,900);const c=await answer(req,'get',out),id=b.response?.id,k=typeof id=='string'&&id.length<1400?openCred(await db.cred(id)):null;if(!k)throw new Fail(403,'unknown');
if(b.response.response?.userHandle!==await db.get('uid:'+k.role))throw new Fail(403,'unknown');let v;
try{v=await verifyAuthenticationResponse({response:b.response,expectedChallenge:c.ch,expectedOrigin:ORIGIN,expectedRPID:RP,requireUserVerification:true,credential:{id,publicKey:new Uint8Array(Buffer.from(k.pk,'base64url')),counter:k.n,transports:k.tr}})}catch{throw new Fail(403,'badkey')}
if(!v.verified)throw new Fail(403,'badkey');
// Không ghi lại khóa vừa bị gỡ.
if(!await db.setCred(id,packCred(id,{...k,id:undefined,n:v.authenticationInfo.newCounter,last:now()})))throw new Fail(403,'unknown');
await open(req,k.role,{cred:id},out);await log(k.role,'login',k.label);return{role:k.role,data:await data()}},

async save(req,b){const s=await need(req);await limit('save',s.key,300,600);const d=clean(b.s);if(!d||!Number.isInteger(b.v)||b.v<0||b.v>2e9)throw new Fail(400,'bad');
if(await db.setData(b.v,seal({by:s.role,at:now(),s:d},'data:'+(b.v+1))))return{v:b.v+1};return{conflict:true,data:await data()}},

async invite(req,b){const s=await fresh(req);await limit('invite',s.role,20,3600);const role=b.role=='student'?'student':b.role=='parent'?'parent':null;if(!role||(s.role!='parent'&&role!=s.role))throw new Fail(403,'denied');
const t=rnd();await put('i:'+sha(t),{role},role==s.role?3600:DAY);await log(s.role,'invite',NAME[role]);return{url:`${ORIGIN}/#moi=${t}`}},
async devices(req){const s=await need(req),a=await creds(),mine=s.role=='parent'?a:a.filter(c=>c.role==s.role);
return{devices:mine.map(c=>({id:c.id,role:c.role,label:c.label,at:c.at,last:c.last,here:c.id==s.cred})).sort((x,y)=>x.at-y.at),log:s.role=='parent'?(await db.logs()).map(x=>peek(x.v,'log')).filter(Boolean):[]}},
async revoke(req,b){const s=await fresh(req),c=(await creds()).find(c=>c.id===b.id);if(!c||(s.role!='parent'&&c.role!=s.role))throw new Fail(403,'denied');
const r=await db.dropCred(c.id);if(!r)throw new Fail(409,'last');await log(s.role,'revoke',c.label);return{}},
async logout(req,b,out){const t=read(req,'s');if(t)await db.del('s:'+sha(t));out.push(cookie('s','',0));return{}}
};

// Mỗi lúc chỉ mở một cách đăng nhập.
const KEYS=['setup-start','join-start','reg-finish','login-start','login-finish','invite','devices','revoke'],GOOGLE=['google-start','google-finish','people','logout-all'];
const reply=(status,body,out=[])=>{const h=new Headers({'content-type':'application/json; charset=utf-8','cache-control':'no-store'});for(const c of out)h.append('set-cookie',c);return new Response(JSON.stringify(body),{status,headers:h})};
export default {async fetch(req){const out=[];try{
if(req.method!='POST')return reply(405,{error:'method'});
const miss=[db.on()?'':'DATABASE',hasKey()?'':'DATA_KEY'].filter(Boolean);if(miss.length)return reply(200,{on:false,miss});
if(req.headers.get('origin')!==ORIGIN||!/^application\/json\b/.test(req.headers.get('content-type')||''))return reply(403,{error:'origin'});
const t=await req.text();if(t.length>200000)return reply(413,{error:'big'});let b;try{b=JSON.parse(t)}catch{return reply(400,{error:'bad'})}
if(!b||typeof b!='object'||!Object.hasOwn(OPS,b.op))return reply(400,{error:'bad'});
if((google.on()?KEYS:GOOGLE).includes(b.op))return reply(403,{error:'method'});
return reply(200,await OPS[b.op](req,b,out),out)}
catch(e){if(e instanceof Fail)return reply(e.status,{error:e.code,more:e.more},out);console.error('api',e?.message);return reply(500,{error:'server'},out)}}};
