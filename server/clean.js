// Chỉ nhận đúng các trường app dùng, đúng kiểu và có giới hạn độ dài.
const SHORT=['cyc','sys','g10','g11','g12a','g12','math','iL','iR','iW','iS','idate','sRW','sM','al','ib','thpt','hsa','syc','smc'];
const str=(v,n)=>typeof v=='string'?v.slice(0,n):typeof v=='number'?String(v).slice(0,n):'';
const list=(v,n)=>Array.isArray(v)?v.slice(0,n):[];
const id=v=>typeof v=='string'&&/^[\w-]{1,60}$/.test(v);
export function clean(s){if(!s||typeof s!='object'||Array.isArray(s))return null;const o={};
for(const k of SHORT)if(Object.hasOwn(s,k))o[k]=str(s[k],20);
o.ps=str(s.ps,20000);
o.docs=Object.fromEntries(Object.entries(s.docs&&typeof s.docs=='object'?s.docs:{}).filter(([k,v])=>/^[a-z0-9-]{1,20}$/i.test(k)&&typeof v=='boolean').slice(0,100));
o.pins=list(s.pins,200).filter(id);
o.acts=list(s.acts,100).filter(a=>a&&id(a.id)).map(a=>({id:a.id,name:str(a.name,300),role:str(a.role,300),time:str(a.time,300),proof:str(a.proof,1000)}));
o.custom=list(s.custom,100).filter(a=>a&&id(a.id)).map(a=>({id:a.id,n:str(a.n,300),u:/^https:\/\//.test(a.u)?str(a.u,1000):'',r:Object.fromEntries(['g12','ielts','band','sat'].filter(k=>Number.isFinite(a.r?.[k])).map(k=>[k,a.r[k]]))}));
return o}
