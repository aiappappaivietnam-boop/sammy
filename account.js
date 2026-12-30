// Đăng nhập (Gmail, hoặc khóa của máy khi chưa cài Google) và lưu điểm vào tài khoản chung. Bản chạy trong Claude có cách lưu riêng nên bỏ qua tệp này.
if(!window.claude){
const $=i=>document.getElementById(i),{say,esc}=SOTAY;
const ROLE={parent:'Phụ huynh',student:'Học sinh'};
const ERR={gmail:'Gmail này không có trong danh sách được vào.',gbad:'Google không xác nhận được. Hãy bấm đăng nhập lại.',gsecret:'Google từ chối mã của trang. Kiểm tra GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trên Vercel.',denied:'Tài khoản này không có quyền làm việc đó.',key:'Không giải mã được dữ liệu. Kiểm tra DATA_KEY trên Vercel có bị đổi không.',slow:'Thử quá nhiều lần. Đợi 15 phút rồi thử lại.',login:'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',nocode:'Trang chưa có mã cài đặt, hoặc mã ngắn hơn 12 ký tự. Kiểm tra SETUP_CODE trên Vercel.',badcode:'Mã cài đặt không đúng.',usedcode:'Mã này đã dùng rồi. Muốn tạo khóa mới, hãy đổi SETUP_CODE trên Vercel.',badinvite:'Link mời đã dùng hoặc đã hết hạn. Hãy nhờ phụ huynh tạo link mới.',expired:'Đã quá 5 phút. Hãy bấm lại.',badkey:'Không xác nhận được khóa. Hãy thử lại.',unknown:'Khóa này không còn quyền vào tài khoản. Hãy nhờ phụ huynh tạo link mời.',last:'Đây là khóa cuối cùng của phụ huynh nên không gỡ được. Hãy thêm máy khác trước.',net:'Không kết nối được. Kiểm tra mạng rồi thử lại.',cancel:'Bạn đã hủy, hoặc máy chờ quá lâu.',have:'Máy này đã có khóa. Hãy bấm Đăng nhập.',nokey:'Trình duyệt này không hỗ trợ khóa đăng nhập. Hãy mở trang bằng Chrome, Safari hoặc Edge, không mở trong Zalo hay Facebook.'};
let gg=false,miss=[],mail='',people=null,on=false,role=null,ver=0,stamp=null,mode='in',token='',msg='',list=null,link='',old=null,working=false,ask='';
let touched=new Set(),timer=0,busy=false;

const fail=c=>Object.assign(new Error(c),{code:c});
async function api(op,b={},opt){let r,j;try{r=await fetch('/api/app',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op,...b}),...opt});j=await r.json()}catch{throw fail('net')}if(!r.ok)throw Object.assign(fail(j.error),{more:j.more});return j}

// ---- khóa của máy
const dec=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const enc=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ids=a=>(a||[]).map(c=>({...c,id:dec(c.id)}));
const guard=e=>{throw fail(e.name=='InvalidStateError'?'have':e.name=='NotAllowedError'||e.name=='AbortError'?'cancel':e.name=='NotSupportedError'||e.name=='SecurityError'?'nokey':'badkey')};
const can=()=>!!(window.PublicKeyCredential&&navigator.credentials);
async function register(start){if(!can())throw fail('nokey');const{options:o}=start;
const c=await navigator.credentials.create({publicKey:{...o,challenge:dec(o.challenge),user:{...o.user,id:dec(o.user.id)},excludeCredentials:ids(o.excludeCredentials)}}).catch(guard);
return api('reg-finish',{label:device(),response:{id:c.id,rawId:c.id,type:c.type,clientExtensionResults:{},response:{clientDataJSON:enc(c.response.clientDataJSON),attestationObject:enc(c.response.attestationObject),transports:c.response.getTransports?.()||[]}}})}
async function login(){if(!can())throw fail('nokey');const{options:o}=await api('login-start');
const c=await navigator.credentials.get({publicKey:{...o,challenge:dec(o.challenge),allowCredentials:ids(o.allowCredentials)}}).catch(guard),r=c.response;
return api('login-finish',{response:{id:c.id,rawId:c.id,type:c.type,clientExtensionResults:{},response:{clientDataJSON:enc(r.clientDataJSON),authenticatorData:enc(r.authenticatorData),signature:enc(r.signature),userHandle:r.userHandle?enc(r.userHandle):undefined}}})}
function device(){const u=navigator.userAgent,s=/iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?'Android':/Windows/.test(u)?'Windows':/Mac/.test(u)?'Mac':'Máy khác';return s+', '+(/Edg/.test(u)?'Edge':/Chrome|CriOS/.test(u)?'Chrome':/Firefox|FxiOS/.test(u)?'Firefox':/Safari/.test(u)?'Safari':'trình duyệt khác')}
// Việc quan trọng cần xác nhận lại bằng khóa nếu đã đăng nhập hơn 5 phút.
async function strict(op,b){try{return await api(op,b)}catch(e){if(e.code!='fresh')throw e;const r=await login();if(r.role!=role){enter(r);throw fail('cancel')}return api(op,b)}}

// ---- lưu điểm
SOTAY.cloud(k=>{if(!on)return hold(k);touched.add(k);if(!role)return say('Chưa đăng nhập nên điểm chưa được lưu.');say('Đang lưu…');clearTimeout(timer);timer=setTimeout(flush,700)});
let held=[];const hold=k=>held.push(k);
const pick=(s,keys)=>Object.fromEntries([...keys].map(k=>[k,s[k]]));
const same=(a,b)=>JSON.stringify(a)==JSON.stringify(b);
const saved=()=>say('Đã lưu vào tài khoản. Phụ huynh và học sinh đều xem được.');
async function flush(){clearTimeout(timer);if(busy||!role||!touched.size)return;busy=true;const keys=touched;touched=new Set();let again=0;
try{const r=await api('save',{v:ver,s:SOTAY.get()});
if(r.conflict){const s=SOTAY.get();ver=r.data?.v||0;for(const k of keys)touched.add(k);SOTAY.set({...r.data?.s,...pick(s,touched)});again=1}
else{ver=r.v;stamp={by:role,at:Date.now()/1000};if(!touched.size)saved();else again=1}}
catch(e){for(const k of keys)touched.add(k);if(e.code=='login'){role=null;draw();say('Phiên đăng nhập đã hết nên điểm chưa được lưu. Hãy đăng nhập lại, điểm vừa nhập vẫn còn.')}
else if(e.code=='bad'||e.code=='big')say('Nội dung quá dài nên chưa lưu được. Hãy rút ngắn bớt.');
else{say('Chưa lưu được. Đừng đóng trang, app sẽ tự thử lại.');timer=setTimeout(flush,8000)}}
busy=false;if(again)flush()}
function take(d){ver=d?.v||0;stamp=d&&{by:d.by,at:d.at}}
function enter(r){role=r.role;mail=r.mail||'';people=null;mode='in';msg='';link='';list=null;const d=r.data,mine=pick(SOTAY.get(),touched),l=SOTAY.local();take(d);
if(d){SOTAY.set({...d.s,...mine});old=l&&Object.keys(l).some(k=>!empty(l[k])&&!same(l[k],d.s[k])&&!same(l[k],SOTAY.base()[k]))?l:null;if(l&&!old)SOTAY.clear()}
else if(l){SOTAY.set({...l,...mine});for(const k of Object.keys(l))touched.add(k);old=null;flush().then(()=>{if(ver)SOTAY.clear()})}
else SOTAY.set({...SOTAY.base(),...mine});
if(touched.size)flush();else say('Điểm lưu trong tài khoản. Phụ huynh và học sinh đều xem được.');draw();devices()}
const empty=v=>v==null||v===''||(typeof v=='object'&&!Object.keys(v).length);
function leave(){role=null;list=null;link='';old=null;ver=0;touched.clear();clearTimeout(timer);SOTAY.set(SOTAY.local()||{});say('Chưa đăng nhập nên điểm chưa được lưu.');draw()}
async function devices(){if(gg){try{people=await api('people')}catch{people=null}return draw()}try{list=await api('devices')}catch{list=null}draw()}
async function check(){if(!on||busy||touched.size||working)return;try{const r=await api('me');if(role&&!r.role)leave();else if(role&&(r.role!=role||(r.mail||'')!=mail))enter(r);else if(role&&r.data&&r.data.v!=ver){take(r.data);SOTAY.set(r.data.s);draw()}}catch{}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else check()});
addEventListener('pageshow',e=>{if(e.persisted)check()});
addEventListener('beforeunload',e=>{if(role&&(touched.size||busy))e.preventDefault()});

// ---- giao diện
const when=t=>new Date(t*1000).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'});
const btn=(a,t,c='')=>`<button type="button" data-a="${a}" class="${c}" ${working?'disabled':''}>${t}</button>`;
const EV={login:'đăng nhập',add:'thêm khóa',invite:'tạo link mời',revoke:'gỡ khóa',out:'đăng xuất mọi máy'};
const logs=x=>role=='parent'&&x?.log.length?`<details style="margin-top:24px"><summary>Hoạt động gần đây</summary>${x.log.map(l=>`<p class="sm" style="margin:8px 0 0">${when(l.t)}: ${ROLE[l.role]} ${EV[l.e]||''}${l.d?', '+esc(l.d):''}</p>`).join('')}</details>`:'';
const gmail=()=>`<h2 style="margin-top:32px">Gmail được vào</h2>`+(people?people.people.map(p=>`<div class="item"><div><div><h3>${ROLE[p.role]}${p.you?' (bạn)':''}</h3><div class="sm">${esc(p.mail)}</div></div></div></div>`).join('')+(people.people.some(p=>p.role=='student')?'':'<div class="need">Chưa có Gmail của học sinh. Thêm biến STUDENT_GMAIL trên Vercel rồi Redeploy.</div>'):'<p>Đang tải…</p>')
+(role=='parent'?'<p class="sm">Muốn thêm hoặc bỏ người, sửa PARENT_GMAIL và STUDENT_GMAIL trên Vercel rồi Redeploy.</p>':'')+logs(people);
function draw(){$('acct').hidden=!on;$('acct').textContent=role?'Tài khoản':'Đăng nhập';
$('acv').textContent=!on?'Trang chưa bật đăng nhập.':role?`Đang vào với vai ${ROLE[role].toLowerCase()}.`:mode=='setup'?'Tạo tài khoản phụ huynh.':mode=='join'?'Nhận lời mời.':'Đăng nhập để lưu điểm và xem trên mọi máy.';
const er=`<p class="err" role="alert">${esc(msg)}</p>`;let h='';
if(mode=='key'){$('acv').textContent='Tạo khóa mã hóa.';h=`<h2>Khóa mã hóa dữ liệu</h2><p>Khóa vừa được tạo ngẫu nhiên ngay trên máy này và không gửi đi đâu. Hãy sao chép cả dòng, rồi dán vào ô Key ở trang Environment Variables trên Vercel.</p><p class="link" id="lk">${link}</p><p>${btn('copy','Sao chép cả dòng')}</p>${msg?`<p role="status">${esc(msg)}</p>`:''}<p>Đừng gửi khóa này cho ai. Khi đã lưu trên Vercel thì đừng đổi hay xóa, vì mất khóa là mất hết điểm đã lưu.</p>`;return $('acb').innerHTML=h}
if(on&&!role){
if(mode=='setup')h=`<h2>Tạo khóa đầu tiên cho phụ huynh</h2><p>Nhập mã cài đặt bạn đã đặt trên Vercel. Mỗi mã chỉ dùng được một lần.</p><form id="sf"><input hidden autocomplete="username" value="Phụ huynh"><label>Mã cài đặt<input id="code" type="password" autocomplete="off" required></label><p style="margin-top:14px">${btn('setup','Tạo khóa trên máy này').replace('type="button"','type="submit"')}</p></form>${er}`;
else if(mode=='join')h=`<h2>Tạo khóa trên máy này</h2><p>Máy sẽ hỏi vân tay, khuôn mặt hoặc mã PIN. Bạn không cần đặt mật khẩu.</p><p>${btn('join','Tạo khóa')}</p>${er}`;
else if(gg)h=`<h2>Đăng nhập</h2><p>Dùng tài khoản Gmail của bạn. Chỉ Gmail của phụ huynh và học sinh trong danh sách mới vào được.</p><p>${btn('google','Đăng nhập bằng Google')}</p>${er}<p class="sm">Nếu mở trang từ Zalo hay Facebook, Google sẽ chặn. Hãy mở bằng Chrome hoặc Safari.</p>`;
else h=`<h2>Đăng nhập</h2><p>Dùng vân tay, khuôn mặt hoặc mã PIN của máy, không cần mật khẩu. Chỉ người được phụ huynh mời mới vào được.</p><p>${btn('login','Đăng nhập')}</p>${er}`;
if(!gg&&miss.length&&miss.length<3)h+=`<div class="need">Đăng nhập bằng Google chưa bật vì trên Vercel còn thiếu: ${miss.join(', ')}.</div>`;
if(!gg&&!can())h+=`<div class="need">${ERR.nokey}</div>`}
else if(role){const D=list?.devices||[];
h=er+(old?`<div class="need"><b>Máy này còn điểm lưu từ trước</b><br>Điểm đó khác với điểm trong tài khoản.<div class="row" style="margin-top:10px">${btn('import','Chép vào tài khoản')} ${btn('drop','Xóa khỏi máy này','q')}</div></div>`:'')
+`<p>${stamp?`${ROLE[stamp.by]||''} sửa điểm lần cuối lúc ${when(stamp.at)}.`:'Chưa có điểm nào trong tài khoản.'} Phụ huynh và học sinh đều xem và sửa được mọi điểm, hoạt động và bài luận ở đây.</p>
`+(gg?gmail():`<h2 style="margin-top:32px">Thêm người hoặc máy</h2><p class="row">${role=='parent'?btn('inv-student','Mời học sinh')+' ':''}${btn('inv-me','Thêm máy của tôi','f')}</p>`
+(link?`<p>${ask=='student'?'Gửi link này cho học sinh. Link dùng một lần, hết hạn sau 24 giờ. Ai có link đều vào được, nên chỉ gửi riêng.':'Mở link này trên máy kia. Link dùng một lần, hết hạn sau 1 giờ.'} Nếu gửi qua Zalo, hãy mở link bằng Chrome hoặc Safari.</p><p class="link" id="lk">${esc(link)}</p><p>${btn('copy','Sao chép link','f')}</p>`:'')
+`<h2 style="margin-top:32px">Khóa đang có quyền vào</h2>`+(D.map(d=>`<div class="item"><div><div><h3>${ROLE[d.role]}: ${esc(d.label)}${d.here?' (máy này)':''}</h3><div class="sm">Thêm ${when(d.at)}. Dùng gần nhất ${when(d.last)}.</div></div><div class="row"><button type="button" class="q" data-a="rev" data-id="${esc(d.id)}" ${working?'disabled':''}>${ask==d.id?'Bấm lần nữa để gỡ':'Gỡ quyền'}</button></div></div></div>`).join('')||'<p>Đang tải…</p>')
+logs(list))
+`<p class="row" style="margin-top:32px">${btn('out','Đăng xuất','f')}${gg&&role=='parent'?' '+btn('outall',ask=='all'?'Bấm lần nữa để đăng xuất mọi máy':'Đăng xuất mọi máy','q'):''}</p>`}
const c=$('code')?.value;$('acb').innerHTML=h;if(c&&$('code'))$('code').value=c}

const ACT={
async login(){enter(await login())},
// Sang trang Google thì trang này đóng lại, nên giữ tạm phần vừa nhập trong thẻ trình duyệt này.
async google(){const{url}=await api('google-start');if(touched.size)sessionStorage.setItem(HOLD,JSON.stringify(pick(SOTAY.get(),touched)));location.assign(url);await new Promise(r=>setTimeout(r,8000))},
async outall(){if(ask!='all'){ask='all';return}ask='';await flush();if(touched.size)throw fail('net');await api('logout-all');leave()},
async setup(){const code=$('code').value;enter(await register(await api('setup-start',{code})))},
async join(){const t=token;enter(await register(await api('join-start',{token:t})));token=''},
async 'inv-student'(){link=(await strict('invite',{role:'student'})).url;ask='student';devices()},
async 'inv-me'(){link=(await strict('invite',{role})).url;ask='me';devices()},
async copy(){try{await navigator.clipboard.writeText(link);msg='Đã sao chép.'}catch{getSelection().selectAllChildren($('lk'));msg='Hãy giữ vào link để sao chép.'}},
async rev(b){const id=b.dataset.id;if(ask!=id){ask=id;return}ask='';await strict('revoke',{id});const r=await api('me');if(!r.role)return leave();await devices()},
async import(){const s=SOTAY.get(),l=pick(old,Object.keys(old).filter(k=>!empty(old[k])));SOTAY.set({...s,...l});for(const k in l)touched.add(k);await flush();if(touched.size)throw fail('net');SOTAY.clear();old=null},
async drop(){SOTAY.clear();old=null},
async return(){enter(await api('google-finish',back))},
async out(){await flush();if(touched.size)throw fail('net');await api('logout');leave()}};
async function run(a,b){if(working)return;working=true;msg='';const act=ACT[a];const p=act(b);draw();try{await p}catch(e){msg=(ERR[e.code]||'Có lỗi ở máy chủ. Hãy thử lại sau.')+(e.more?` Bạn vừa chọn ${e.more}.`:'');if(e.code=='login'&&role){role=null}}working=false;draw()}
$('acb').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&b.type!='submit')run(b.dataset.a,b)});
$('acb').addEventListener('submit',e=>{e.preventDefault();run('setup')});

const HOLD='sotay-cho';
// Google trả người dùng về /google kèm mã dùng một lần. Xóa mã khỏi thanh địa chỉ ngay.
let back=null;if(location.pathname=='/google'){const q=new URLSearchParams(location.search);back={code:q.get('code')||'',state:q.get('state')||''};history.replaceState(null,'','/#tai-khoan');dispatchEvent(new Event('hashchange'))}
function restore(){try{const s=JSON.parse(sessionStorage.getItem(HOLD));sessionStorage.removeItem(HOLD);if(s){SOTAY.set({...SOTAY.get(),...s});for(const k in s)touched.add(k)}}catch{}}
// Mã mời nằm sau dấu # nên không gửi lên máy chủ, và được xóa khỏi thanh địa chỉ ngay.
function hash(){const h=location.hash;if(h.startsWith('#moi=')){token=h.slice(5);mode='join'}else if(h=='#cai-dat')mode='setup';else if(h=='#tao-khoa'){mode='key';link='DATA_KEY='+enc(crypto.getRandomValues(new Uint8Array(32)))}else return;
history.replaceState(null,'','#tai-khoan');dispatchEvent(new Event('hashchange'));draw()}
addEventListener('hashchange',hash);hash();
(async()=>{let r;try{r=await api('me')}catch(e){r={on:false,down:1}}
if(!r.on){SOTAY.cloud(null);draw();if(r.down&&mode!='key')$('acv').textContent=ERR.net;if(held.length)SOTAY.keep();return}
on=true;gg=!!r.google;miss=r.miss||[];if(gg&&mode!='key')mode='in';for(const k of held)touched.add(k);restore();
if(back){draw();return run('return')}
if(r.role&&mode!='join'&&mode!='key')enter(r);else{if(r.role)role=null;say('Chưa đăng nhập nên điểm chưa được lưu.');draw()}})();
}
