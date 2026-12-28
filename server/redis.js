const env=end=>{const k=Object.keys(process.env).find(k=>k.endsWith(end));return k&&process.env[k]};
const url=()=>env('KV_REST_API_URL')||env('UPSTASH_REDIS_REST_URL'),token=()=>env('KV_REST_API_TOKEN')||env('UPSTASH_REDIS_REST_TOKEN');
// Chỉ bản chính thức được chạm vào dữ liệu, bản xem thử thì không.
export const on=()=>!!(url()&&token())&&(!process.env.VERCEL||process.env.VERCEL_ENV=='production');
export async function redis(...cmd){
const r=await fetch(url(),{method:'POST',headers:{authorization:'Bearer '+token(),'content-type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});
const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error('redis '+r.status+' '+cmd[0]);return j.result}
export const lua=(src,keys,...args)=>redis('EVAL',src,keys.length,...keys,...args);
