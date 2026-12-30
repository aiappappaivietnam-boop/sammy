import {neon} from '@neondatabase/serverless';
const url=()=>{const k=process.env.DATABASE_URL?'DATABASE_URL':Object.keys(process.env).find(k=>k.endsWith('_DATABASE_URL'));return k&&process.env[k]};
// Chỉ bản chính thức được chạm vào dữ liệu, bản xem thử thì không.
export const on=()=>!!url()&&(!process.env.VERCEL||process.env.VERCEL_ENV=='production');
let db,ready;
const open=()=>db??=neon(url());
// Bảng được tạo ở lần chạy đầu. Khóa để hai lần chạy cùng lúc không va nhau.
const init=()=>ready??=(async()=>{const s=open();if((await s`SELECT to_regclass('app_log') AS t`)[0].t)return;await s.transaction([s`SELECT pg_advisory_xact_lock(7001)`,
s`CREATE TABLE IF NOT EXISTS app_kv(k text PRIMARY KEY,v text NOT NULL,n int NOT NULL DEFAULT 0,exp timestamptz)`,
s`CREATE TABLE IF NOT EXISTS app_creds(id text PRIMARY KEY,role text NOT NULL,v text NOT NULL)`,
s`CREATE TABLE IF NOT EXISTS app_data(id int PRIMARY KEY CHECK(id=1),v int NOT NULL,e text NOT NULL)`,
s`CREATE TABLE IF NOT EXISTS app_log(id bigserial PRIMARY KEY,v text NOT NULL)`])})().catch(e=>{ready=null;throw e});
const q=async(...a)=>{await init();return open()(...a)};
const one=async(...a)=>(await q(...a))[0];

export const get=async k=>(await one`SELECT v FROM app_kv WHERE k=${k} AND (exp IS NULL OR exp>now())`)?.v??null;
export const put=(k,v,sec)=>q`INSERT INTO app_kv(k,v,exp) VALUES(${k},${v},now()+make_interval(secs=>${sec})) ON CONFLICT(k) DO UPDATE SET v=excluded.v,exp=excluded.exp`;
export const touch=(k,sec)=>q`UPDATE app_kv SET exp=now()+make_interval(secs=>${sec}) WHERE k=${k}`;
export const del=k=>q`DELETE FROM app_kv WHERE k=${k}`;
export const delSessions=()=>q`DELETE FROM app_kv WHERE k LIKE 's:%'`;
export const take=async k=>(await one`DELETE FROM app_kv WHERE k=${k} AND exp>now() RETURNING v`)?.v??null;
export const once=async(k,v)=>{await q`INSERT INTO app_kv(k,v) VALUES(${k},${v}) ON CONFLICT DO NOTHING`;return get(k)};
export const hit=async(k,sec)=>(await one`INSERT INTO app_kv AS t(k,v,n,exp) VALUES(${k},'',1,now()+make_interval(secs=>${sec})) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN t.exp>now() THEN t.n+1 ELSE 1 END,exp=CASE WHEN t.exp>now() THEN t.exp ELSE excluded.exp END RETURNING n`).n;

export const creds=()=>q`SELECT id,role,v FROM app_creds`;
export const cred=id=>one`SELECT id,role,v FROM app_creds WHERE id=${id}`;
// Mã cài đặt hoặc lời mời bị hủy trong cùng một lệnh với việc lưu khóa, nên không ai dùng lại được.
export const addCred=async(grant,id,role,v)=>!!(grant.k=='setup'
?await one`WITH g AS (INSERT INTO app_kv(k,v) VALUES(${grant.v},'') ON CONFLICT DO NOTHING RETURNING 1) INSERT INTO app_creds(id,role,v) SELECT ${id}::text,${role}::text,${v}::text FROM g ON CONFLICT DO NOTHING RETURNING id`
:await one`WITH g AS (DELETE FROM app_kv WHERE k=${grant.v} AND exp>now() RETURNING 1) INSERT INTO app_creds(id,role,v) SELECT ${id}::text,${role}::text,${v}::text FROM g ON CONFLICT DO NOTHING RETURNING id`);
export const setCred=async(id,v)=>!!await one`UPDATE app_creds SET v=${v} WHERE id=${id} RETURNING id`;
// Không bao giờ gỡ khóa cuối cùng của phụ huynh.
export const dropCred=async id=>{await init();const s=open();const r=await s.transaction([s`SELECT pg_advisory_xact_lock(7002)`,s`DELETE FROM app_creds WHERE id=${id} AND (role<>'parent' OR (SELECT count(*) FROM app_creds WHERE role='parent')>1) RETURNING id`]);return!!r[1].length};

export const data=()=>one`SELECT v,e FROM app_data WHERE id=1`;
export const setData=async(base,e)=>!!(base?await one`UPDATE app_data SET v=v+1,e=${e} WHERE id=1 AND v=${base} RETURNING v`:await one`INSERT INTO app_data(id,v,e) VALUES(1,1,${e}) ON CONFLICT DO NOTHING RETURNING v`);
export const addLog=async v=>{const r=await one`INSERT INTO app_log(v) VALUES(${v}) RETURNING id`;await q`DELETE FROM app_log WHERE id<=${r.id}::bigint-50`};
export const logs=()=>q`SELECT v FROM app_log ORDER BY id DESC LIMIT 20`;
export const sweep=()=>q`DELETE FROM app_kv WHERE exp<now()`;
