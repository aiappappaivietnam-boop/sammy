import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {on,redis,lua} from '../server/redis.js';
import {hasKey,seal,unseal} from '../server/seal.js';
import {clean} from '../server/clean.js';

// Khóa đăng nhập (passkey) gắn chặt với địa chỉ này. Đổi địa chỉ thì phải tạo lại khóa.
const ORIGIN=(!process.env.VERCEL&&process.env.APP_ORIGIN)||'https://sammy-uni.vercel.app',RP=new URL(ORIGIN).hostname;
const NAME={parent:'Phụ huynh',student:'Học sinh'},DAY=86400,IDLE=7*DAY,MAX=30*DAY,FRESH=5*60;
const sha=s=>createHash('sha256').update(s).digest('hex'),rnd=()=>randomBytes(32).toString('base64url'),now=()=>Math.floor(Date.now()/1000);
class Fail extends Error{constructor(status,code){super(code);this.status=status;this.code=code}}
const cookie=(n,v,age)=>`__Host-${n}=${v}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
const read=(req,n)=>(req.headers.get('cookie')||'').split(/;\s*/).find(c=>c.startsWith(`__Host-${n}=`))?.slice(n.length+8)||'';
// Bản ghi bị sửa ngoài app, hoặc mã hóa bằng khóa khác, thì coi như không có.
const peek=(s,where)=>{try{return unseal(s,where)}catch{return null}};
const get=async key=>peek(await redis('GET',key),key),put=(key,v,sec)=>redis('SET',key,seal(v,key),'EX',sec);
// Vai trò đứng trước phần mã hóa để đếm được khóa của phụ huynh, và cũng được kiểm tra khi mở.
const packCred=(id,c)=>c.role+'|'+seal(c,'cred:'+id),openCred=(id,s)=>{const c=s&&peek(s.split('|')[1],'cred:'+id);return c&&s.startsWith(c.role+'|')?c:null};
const openData=d=>{if(!d)return null;const{v,e}=JSON.parse(d);try{return{v,...unseal(e,'data:'+v)}}catch{throw new Fail(500,'key')}},data=async()=>openData(await redis('GET','data'));

async function limit(name,who,max,sec){
const n=await lua("local n=redis.call('INCR',KEYS[1]) if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end return n",[`rl:${name}:${sha(who).slice(0,24)}`],sec);
if(n>max)throw new Fail(429,'slow')}
const ip=req=>req.headers.get('x-real-ip')||(req.headers.get('x-forwarded-for')||'').split(',')[0].trim()||'-';

async function log(role,e,d=''){await redis('LPUSH','log',seal({t:now(),role,e,d},'log'));await redis('LTRIM','log',0,49)}
const creds=async()=>{const a=await redis('HGETALL','creds'),o=[];for(let i=0;i<(a||[]).length;i+=2){const c=openCred(a[i],a[i+1]);if(c)o.push({id:a[i],...c})}return o};

// ---- phiên đăng nhập: cookie giữ mã ngẫu nhiên, máy chủ chỉ lưu bản băm
async function session(req){const k=read(req,'s');if(!/^[\w-]{43}$/.test(k))return null;const key='s:'+sha(k),s=await get(key);
if(!s||now()-s.at>MAX||!openCred(s.cred,await redis('HGET','creds',s.cred)))return null;
await redis('EXPIRE',key,Math.max(1,Math.min(IDLE,s.at+MAX-now())));return{...s,key}}
const need=async req=>{const s=await session(req);if(!s)throw new Fail(401,'login');return s};
const fresh=async req=>{const s=await need(req);if(now()-s.at>FRESH)throw new Fail(403,'fresh');return s};
async function open(req,role,cred,out){const old=read(req,'s');if(old)await redis('DEL','s:'+sha(old));
const t=rnd();await put('s:'+sha(t),{role,cred,at:now()},IDLE);out.push(cookie('s',t,MAX))}

// ---- thử thách dùng một lần, hết hạn sau 5 phút
async function challenge(data,out){const t=rnd();await put('c:'+sha(t),data,300);out.push(cookie('c',t,300))}
async function answer(req,type,out){const t=read(req,'c');out.push(cookie('c','',0));const c=t&&peek(await redis('GETDEL','c:'+sha(t)),'c:'+sha(t));if(!c||c.type!=type)throw new Fail(400,'expired');return c}

async function begin(role,grant,out){
await redis('SET','uid:'+role,rnd(),'NX');const uid=await redis('GET','uid:'+role);
const o=await generateRegistrationOptions({rpName:'Sổ tay vào đại học',rpID:RP,userName:NAME[role],userDisplayName:NAME[role],userID:new Uint8Array(Buffer.from(uid,'base64url')),attestationType:'none',
excludeCredentials:(await creds()).filter(c=>c.role==role).map(c=>({id:c.id,transports:c.tr})),authenticatorSelection:{residentKey:'required',userVerification:'required'}});
await challenge({type:'reg',ch:o.challenge,role,grant},out);return{role,options:o}}

async function setup(code){const want=(process.env.SETUP_CODE||'').trim();if(want.length<12)throw new Fail(403,'nocode');
const a=createHash('sha256').update(String(code||'').trim()).digest(),b=createHash('sha256').update(want).digest();if(!timingSafeEqual(a,b))throw new Fail(403,'badcode');
await redis('SET','salt',rnd(),'NX');const h=scryptSync(want,await redis('GET','salt'),32).toString('hex');
if(await redis('SISMEMBER','used',h))throw new Fail(403,'usedcode');return{k:'setup',v:h}}

const OPS={
async me(req){const s=await session(req);if(!s)return{on:true};return{on:true,role:s.role,data:await data()}},

async 'setup-start'(req,b,out){await limit('setup',ip(req),8,900);await limit('setup-all','*',100,3600);return begin('parent',await setup(b.code),out)},
async 'join-start'(req,b,out){await limit('join',ip(req),20,900);const t=String(b.token||'');const i=/^[\w-]{43}$/.test(t)&&await get('i:'+sha(t));if(!i)throw new Fail(403,'badinvite');
return begin(i.role,{k:'invite',v:'i:'+sha(t)},out)},
async 'reg-finish'(req,b,out){await limit('fin',ip(req),40,900);const c=await answer(req,'reg',out);let v;
try{v=await verifyRegistrationResponse({response:b.response,expectedChallenge:c.ch,expectedOrigin:ORIGIN,expectedRPID:RP,requireUserVerification:true})}catch{throw new Fail(400,'badkey')}
if(!v.verified)throw new Fail(400,'badkey');const k=v.registrationInfo.credential;
const label=String(b.label||'').replace(/[^\p{L}\p{N} ,.()-]/gu,'').slice(0,40)||'Thiết bị';
// Mã cài đặt hoặc lời mời bị hủy cùng lúc với việc lưu khóa, nên không ai dùng lại được.
const ok=await lua(`if redis.call('HEXISTS','creds',ARGV[2])==1 then return 0 end
if ARGV[1]=='setup' then if redis.call('SADD','used',KEYS[1])==0 then return 0 end elseif redis.call('DEL',KEYS[1])==0 then return 0 end
redis.call('HSET','creds',ARGV[2],ARGV[3]) return 1`,[c.grant.v],c.grant.k,k.id,packCred(k.id,{role:c.role,pk:Buffer.from(k.publicKey).toString('base64url'),n:k.counter,tr:(k.transports||[]).slice(0,8),label,at:now(),last:now()}));
if(!ok)throw new Fail(403,'badinvite');await open(req,c.role,k.id,out);await log(c.role,'add',label);return{role:c.role,data:await data()}},

async 'login-start'(req,b,out){await limit('login',ip(req),40,900);const o=await generateAuthenticationOptions({rpID:RP,userVerification:'required'});await challenge({type:'get',ch:o.challenge},out);return{options:o}},
async 'login-finish'(req,b,out){await limit('fin',ip(req),40,900);const c=await answer(req,'get',out),id=b.response?.id,k=typeof id=='string'&&id.length<1400?openCred(id,await redis('HGET','creds',id)):null;if(!k)throw new Fail(403,'unknown');
if(b.response.response?.userHandle!==await redis('GET','uid:'+k.role))throw new Fail(403,'unknown');let v;
try{v=await verifyAuthenticationResponse({response:b.response,expectedChallenge:c.ch,expectedOrigin:ORIGIN,expectedRPID:RP,requireUserVerification:true,credential:{id,publicKey:new Uint8Array(Buffer.from(k.pk,'base64url')),counter:k.n,transports:k.tr}})}catch{throw new Fail(403,'badkey')}
if(!v.verified)throw new Fail(403,'badkey');
// Không ghi lại khóa vừa bị gỡ.
if(!await lua("if redis.call('HEXISTS','creds',ARGV[1])==0 then return 0 end redis.call('HSET','creds',ARGV[1],ARGV[2]) return 1",[],id,packCred(id,{...k,n:v.authenticationInfo.newCounter,last:now()})))throw new Fail(403,'unknown');
await open(req,k.role,id,out);await log(k.role,'login',k.label);return{role:k.role,data:await data()}},

async save(req,b){const s=await need(req);await limit('save',s.key,300,600);const d=clean(b.s);if(!d||!Number.isInteger(b.v))throw new Fail(400,'bad');
const r=await lua(`local d=redis.call('GET','data') local v=0 if d then v=cjson.decode(d).v end
if v~=tonumber(ARGV[1]) then return {0,d or ''} end redis.call('SET','data',ARGV[2]) return {1,''}`,[],b.v,JSON.stringify({v:b.v+1,e:seal({by:s.role,at:now(),s:d},'data:'+(b.v+1))}));
return r[0]?{v:b.v+1}:{conflict:true,data:openData(r[1])}},

async invite(req,b){const s=await fresh(req);await limit('invite',s.role,20,3600);const role=b.role=='student'?'student':b.role=='parent'?'parent':null;if(!role||(s.role!='parent'&&role!=s.role))throw new Fail(403,'denied');
const t=rnd();await put('i:'+sha(t),{role},role==s.role?3600:DAY);await log(s.role,'invite',NAME[role]);return{url:`${ORIGIN}/#moi=${t}`}},
async devices(req){const s=await need(req),a=await creds(),mine=s.role=='parent'?a:a.filter(c=>c.role==s.role);
return{devices:mine.map(c=>({id:c.id,role:c.role,label:c.label,at:c.at,last:c.last,here:c.id==s.cred})).sort((x,y)=>x.at-y.at),log:s.role=='parent'?(await redis('LRANGE','log',0,19)).map(x=>peek(x,'log')).filter(Boolean):[]}},
async revoke(req,b){const s=await fresh(req),c=(await creds()).find(c=>c.id===b.id);if(!c||(s.role!='parent'&&c.role!=s.role))throw new Fail(403,'denied');
const r=await lua(`local a=redis.call('HGETALL','creds') local n=0 local role=nil
for i=1,#a,2 do local r=string.match(a[i+1],'^(%a+)|') if a[i]==ARGV[1] then role=r end if r=='parent' then n=n+1 end end
if role=='parent' and n<2 then return 0 end redis.call('HDEL','creds',ARGV[1]) return 1`,[],c.id);if(!r)throw new Fail(409,'last');await log(s.role,'revoke',c.label);return{}},
async logout(req,b,out){const t=read(req,'s');if(t)await redis('DEL','s:'+sha(t));out.push(cookie('s','',0));return{}}
};

const reply=(status,body,out=[])=>{const h=new Headers({'content-type':'application/json; charset=utf-8','cache-control':'no-store'});for(const c of out)h.append('set-cookie',c);return new Response(JSON.stringify(body),{status,headers:h})};
export default {async fetch(req){const out=[];try{
if(req.method!='POST')return reply(405,{error:'method'});
const miss=[on()?'':'REDIS',hasKey()?'':'DATA_KEY'].filter(Boolean);if(miss.length)return reply(200,{on:false,miss});
if(req.headers.get('origin')!==ORIGIN||!/^application\/json\b/.test(req.headers.get('content-type')||''))return reply(403,{error:'origin'});
const t=await req.text();if(t.length>200000)return reply(413,{error:'big'});let b;try{b=JSON.parse(t)}catch{return reply(400,{error:'bad'})}
if(!b||typeof b!='object'||!Object.hasOwn(OPS,b.op))return reply(400,{error:'bad'});
return reply(200,await OPS[b.op](req,b,out),out)}
catch(e){if(e instanceof Fail)return reply(e.status,{error:e.code},out);console.error('api',e?.message);return reply(500,{error:'server'},out)}}};
