import {on,redis} from '../server/redis.js';
// Vercel gọi mỗi tuần. Cơ sở dữ liệu miễn phí bị xóa nếu 30 ngày không có lượt dùng nào.
export default {async fetch(){let ok=false;try{if(on())ok=await redis('PING')=='PONG'}catch{}
return Response.json({ok},{status:ok||!on()?200:503,headers:{'cache-control':ok?'public, s-maxage=3600':'no-store'}})}};
