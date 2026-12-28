import {on,sweep} from '../server/store.js';
// Vercel gọi mỗi tuần để dọn phiên hết hạn và giữ cơ sở dữ liệu có lượt dùng.
export default {async fetch(){let ok=false;try{if(on()){await sweep();ok=true}}catch(e){console.error('ping',e?.message)}
return Response.json({ok},{status:ok||!on()?200:503,headers:{'cache-control':ok?'public, s-maxage=3600':'no-store'}})}};
