{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const f=(n,d=2)=>n==null?'':(Math.round(n*10**d)/10**d).toLocaleString('vi-VN',{maximumFractionDigits:d});
const f1=n=>n.toLocaleString('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:2});
const link=(u,t)=>/^https:\/\//.test(u||'')?`<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`:'';
const KEY='sotay-dh',DK='sotay-dh-draft';
const ls=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch{return null}};
const draft=v=>{if(!cloud)ls(DK,v)};
const FIELDS=['cyc','sys','g10','g11','g12a','g12','math','iL','iR','iW','iS','idate','sRW','sM','al','ib','thpt','hsa','ps','syc','smc'];
const BASE=()=>({cyc:'2029',sys:'anh',syc:'com',smc:'bus',docs:{},acts:[],pins:[],custom:[]});
let S={...BASE(),...ls(KEY)},cloud=null,doc=null,touched={},timer=0,busy=false,dirty=false,editing=null,removed=null;

// ---- lưu trữ
const say=t=>{for(const i of['saved','saved2'])$(i).textContent=t};
// cloud: trang có đăng nhập (account.js). Khi đó điểm không được ghi vào trình duyệt.
function save(k){touched[k]=1;if(cloud)return cloud(k);ls(KEY,S);dirty=true;if(doc){say('Đang lưu…');clearTimeout(timer);timer=setTimeout(push,700)}else say('Đã lưu trên trình duyệt này.')}
async function push(){if(busy||!dirty||!doc)return;busy=true;dirty=false;try{await doc.set(JSON.parse(JSON.stringify(S)));say('Đã lưu vào tài khoản của bạn, chỉ bạn xem được.')}catch{dirty=true;say('Chưa lưu được vào tài khoản. Điểm vẫn còn trên trình duyệt này.')}busy=false;if(dirty&&!$('saved').textContent.startsWith('Chưa'))push()}
async function connect(){try{const use=window.claude?.use;if(!use)return;const[db,user]=await Promise.all([use('db'),use('user')]);if(!db||!user)return;const id=await user.id();if(!id)return;const d=db.doc('data/users/'+id+'/sotay');const s=await d.get();
if(s.metadata?.fromCache){say('Đang ngoại tuyến. Thay đổi chỉ lưu trên trình duyệt này.');return}
if(s.exists){const r=JSON.parse(JSON.stringify(s.data())),mine={};for(const k in touched)mine[k]=S[k];S={docs:{},acts:[],pins:[],custom:[],...r,...mine};ls(KEY,S);fill()}
doc=d;say('Điểm lưu trong tài khoản của bạn, chỉ bạn xem được.');if(Object.keys(touched).length||(!s.exists&&ls(KEY))){dirty=true;push()}render()}catch{say('Điểm đang lưu trên trình duyệt này.')}}

// ---- đọc điểm
const parse=e=>{const t=e.value.trim();if(!t)return null;const n=Number(t.replace(',','.')),[a,b,s]=e.dataset.r.split(',').map(Number);return Number.isFinite(n)&&n>=a&&n<=b&&(!s||Math.abs(n/s-Math.round(n/s))<1e-6)?n:NaN};
function num(k){const v=S[k];if(v==null||v==='')return null;const n=Number(String(v).replace(',','.')),e=$(k);if(e?.dataset.r){const[a,b,s]=e.dataset.r.split(',').map(Number);if(!(n>=a&&n<=b)||(s&&Math.abs(n/s-Math.round(n/s))>1e-6))return null}return Number.isFinite(n)?n:null}
function me(){const g=['g10','g11','g12a'].map(num),b=['iL','iR','iW','iS'].map(num),full=b.every(x=>x!=null);
const o={g10:g[0],g11:g[1],g12a:g[2],g12:num('g12'),math:num('math'),iR:b[1],iW:b[2],iS:b[3],sRW:num('sRW'),sM:num('sM'),al:num('al'),ib:num('ib'),thpt:num('thpt'),hsa:num('hsa')};
o.wg=g.every(x=>x!=null)?Math.round((g[0]*30+g[1]*30+g[2]*40))/100:null;
o.ielts=full?Math.round(b.reduce((a,c)=>a+c)/4*2)/2:null;const got=b.filter(x=>x!=null);o.band=full?Math.min(...b):null;o.low=got.length?Math.min(...got):null;
o.sat=o.sRW!=null&&o.sM!=null?o.sRW+o.sM:null;return o}

const NAME={wg:'GPA ba năm',g12:'GPA cuối cấp',math:'Toán',ielts:'IELTS tổng',band:'Kỹ năng IELTS thấp nhất',iR:'IELTS Đọc',iW:'IELTS Viết',iS:'IELTS Nói',sat:'SAT',sRW:'SAT đọc viết',thpt:'Tổng điểm thi THPT',hsa:'HSA',al:'A-Level 3 môn',ib:'IB'};
function checks(t,m=me()){const out=[];for(const k in NAME){const need=t.r[k];if(need==null||k=='al'||k=='ib')continue;let have=m[k];
if(k=='band'&&have==null&&m.low!=null&&m.low<need)have=m.low;
let ok=have==null?null:have>=need,via='';
if(k=='g12'&&ok!==true){if(t.r.al&&m.al>=t.r.al){ok=true;via=`A-Level ${f(m.al)} điểm`}else if(t.r.ib&&m.ib>=t.r.ib){ok=true;via=`IB ${f(m.ib)} điểm`}}
out.push({k,n:NAME[k],need,have,ok,via})}
if(t.any){const a=t.any.a.filter(o=>!o.vn||S.sys=='vn').map(o=>{const c=simple(o.r,m);return{...o,c,ok:c.some(x=>x.ok===false)?false:c.every(x=>x.ok)?true:null}}),hit=a.find(o=>o.ok),bad=a.filter(o=>o.ok===false);
out.push({k:'any',n:t.any.n,a,ok:hit?true:bad.length?false:null,via:hit?.n,bad})}return out}
const simple=(r,m)=>Object.keys(r).map(k=>({n:NAME[k],need:r[k],have:m[k],ok:m[k]==null?null:m[k]>=r[k]}));
const nf=n=>n>99?String(n):f(n);
const lack=o=>o.c.filter(x=>x.ok===false).map(x=>`${x.n} thiếu ${nf(x.need-x.have)}`).join(', ');
const status=c=>!c.length?'info':c.some(x=>x.ok===false)?'no':c.every(x=>x.ok)?'ok':'na';
const STX={ok:'Đạt mức tối thiểu',no:'Còn thiếu điểm',na:'Chưa đủ dữ liệu',info:'Xem điều kiện'};
const gap=c=>c.k=='any'&&c.ok===false?c.bad.map(lack).join('; '):c.ok?(c.via?`đạt nhờ ${c.via}`:'đạt'):c.ok===false?`thiếu ${f(c.need-c.have)}`:'chưa có điểm';
const all=()=>[...S.custom.map(c=>({...c,g:'Tự thêm',i:'Do bạn thêm.',own:1})),...TARGETS];

// ---- RMIT
const RM=TARGETS.find(t=>t.id=='vc');
function goal(){const m=me(),Y=+S.cyc,cs=checks(RM,m),dt=S.idate||'',from=(Y-2)+'-10-01';
const val=dt?dt>=from:null,bad=cs.filter(c=>c.ok===false).length+(val===false),na=cs.filter(c=>c.ok==null).length+(val==null),n=cs.length+1;
$('verdict').textContent=na==n?'Nhập điểm hiện có để biết còn thiếu bao nhiêu so với điều kiện học bổng.':bad?`Còn ${bad} trong ${n} điều kiện chưa đạt.`+(na?` ${na} điều kiện chưa có dữ liệu.`:''):na?`Các điểm đã nhập đều đạt. Còn ${na} điều kiện chưa có dữ liệu.`:'Đạt đủ điều kiện điểm tối thiểu. Phần quyết định còn lại là hồ sơ và phỏng vấn.';
scene([cs[1].ok,cs[2].ok,val,cs[0].ok]);const max={wg:10,ielts:9,band:9};
$('crit').innerHTML=cs.map(c=>`<div class="crit"><div><b>${c.n} từ ${f1(c.need)}</b><span class="st ${c.ok==null?'na':c.ok?'ok':'no'}">${c.have==null?'Chưa có':f1(c.have)+(c.ok?', đạt':', '+gap(c))}</span></div><div class="bar" aria-hidden="true">${c.have==null?'':`<i class="${c.ok?'':'r'}" style="width:${c.have/max[c.k]*100}%"></i>`}<u style="left:${c.need/max[c.k]*100}%"></u></div></div>`).join('')
+`<div class="crit"><div><b>IELTS còn hạn khi nhập học</b><span class="st ${val==null?'na':val?'ok':'no'}">${val==null?'Chưa có ngày thi':val?'Còn hạn':'Hết hạn, cần thi lại'}</span></div><span class="sm">Nhập học tháng 10/${Y}, nên thi từ tháng 10/${Y-2} trở đi.</span></div>`;
const L=labels();let p='';
if(m.g10!=null&&m.g11!=null&&m.g12a==null){const x=t=>(t-.3*m.g10-.3*m.g11)/.4,nine=Math.ceil(x(9)*100-1e-6)/100,half=Math.ceil(x(8.5)*100-1e-6)/100;p=`<div class="need"><b>${L[2]} cần từ ${nine>10?'trên 10, tức là không còn đạt 9,0 được':f(Math.max(0,nine))}</b> để GPA ba năm đạt 9,0. ${half>10?'Mức 8,5 cũng không còn đạt được.':`Với học bổng 50% cần từ ${f(Math.max(0,half))}.`}</div>`}
else if(m.wg!=null&&m.wg<9)p=`<div class="need">Với GPA ${f(m.wg)}, hãy xem ${m.wg>=8.5?'học bổng Thành tích học tập 50%, cần 8,5':m.wg>=8?'các học bổng ngành 50% cần 8,0':m.wg>=7?'các học bổng 50% xét portfolio, cần 7,0':'điều kiện vào học không học bổng'} trong phần <a href="#so-sanh">So sánh</a>.</div>`;
$('plan').innerHTML=p+`<p class="sm" style="margin:14px 0 0">Còn cần: quốc tịch Việt Nam, học năm cuối hoặc tốt nghiệp không quá 2 năm, có hoạt động lãnh đạo. GPA tính 30% ${L[0]}, 30% ${L[1]}, 40% ${L[2]}. ${link(RM.u,'Trang học bổng')}</p>`}
function labels(){return S.sys=='anh'?['Lớp 11 (Year 11)','Lớp 12 (Year 12)','Kỳ 1 lớp 13','Cả năm lớp 13']:['Lớp 10','Lớp 11','Kỳ 1 lớp 12','Cả năm lớp 12']}

// ---- minh họa: bốn bậc thang
function scene(st){let n=0;while(n<4&&st[n])n++;const L=['IELTS','Kỹ năng','Còn hạn','GPA'],X=i=>70+i*92,T=i=>338-i*42,sx=n?X(n-1)+46:34,sy=n?T(n-1):378;
const cloud=(x,y,k,o)=>`<path transform="translate(${x} ${y}) scale(${k})" d="M0 30a15 15 0 0 1 15-15 22 22 0 0 1 42-5 17 17 0 0 1 28 10 11 11 0 0 1 3 21H10A11 11 0 0 1 0 30z" fill="#fff" opacity="${o}"/>`;
$('scene').innerHTML=`<circle cx="452" cy="128" r="104" fill="var(--dawn)" opacity=".35"/><circle cx="452" cy="128" r="76" fill="var(--dawn)"/>${cloud(120,66,1,.9)}${cloud(268,24,.7,.6)}${cloud(20,170,.6,.45)}
<path d="M-60 378H70V${T(0)}H162V${T(1)}H254V${T(2)}H346V${T(3)}H438V170H2000V420H-60z" fill="var(--step)"/><path d="M-2000 378H70V420H-2000z" fill="var(--step)"/>
${L.map((t,i)=>`<rect x="${X(i)}" y="${T(i)}" width="92" height="42" fill="${st[i]?'#ff6f4e':'#4a5fe0'}"/><rect x="${X(i)}" y="${T(i)}" width="92" height="7" fill="${st[i]?'#ffd9c4':'#8b9bff'}"/><text x="${X(i)+46}" y="${T(i)+31}" text-anchor="middle" fill="${st[i]?'#1b0a05':'#fff'}">${t}</text>`).join('')}
<g><rect x="438" y="170" width="1600" height="8" fill="#ffd9c4"/><rect x="450" y="156" width="104" height="14" fill="#fff"/><rect x="458" y="92" width="88" height="64" fill="#ffd9c4"/><rect x="502" y="92" width="44" height="64" fill="#ffb797"/><path d="M490 156v-34a12 12 0 0 1 24 0v34z" fill="#15208c"/>${[460,476,518,534].map(x=>`<rect x="${x}" y="92" width="10" height="64" fill="#fff"/><rect x="${x+6}" y="92" width="4" height="64" fill="#c9cffa"/>`).join('')}<rect x="450" y="82" width="104" height="11" fill="#fff"/><path d="M446 82 502 50l56 32z" fill="#ff6f4e"/><path d="M502 50l56 32h-56z" fill="#d9492b"/><circle cx="502" cy="70" r="6" fill="#fff"/><path d="M502 50V18" stroke="#fff" stroke-width="3"/><path d="M503 18q14-6 28 1v16q-14-7-28-1z" fill="#ff6f4e"/></g>
<g transform="translate(${sx} ${sy})"><ellipse cx="0" cy="0" rx="20" ry="4" fill="#0b1050" opacity=".5"/><path d="M-5-26-8-2M5-26 9-2" stroke="#0b1050" stroke-width="8" stroke-linecap="round"/><rect x="-21" y="-58" width="15" height="29" rx="6" fill="#ff6f4e"/><path d="M-12-26v-22q0-13 12-13t12 13v22z" fill="#fff"/><path d="M3-61q9 1 9 13v22H3z" fill="#d5daff"/><path d="M9-50 23-64" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="24" cy="-66" r="4.5" fill="#f3b48f"/><circle cx="1" cy="-72" r="11" fill="#f3b48f"/><path d="M-10-72q-1-12 11-12t11 9q-9 1-13-3-2 5-9 6z" fill="#2a1420"/><path d="M-19-85 1-94l20 9-20 9z" fill="#0b1050"/><path d="M17-85v12" stroke="#ff6f4e" stroke-width="2.5" stroke-linecap="round"/></g>`}

// ---- trường đích
const SYD='https://www.sydney.edu.au/study/applying/application-dates.html',SMD='https://admissions.smu.edu.sg/admissions-requirements/important-dates';
function school(p,L,sel){const m=me(),t=L.find(x=>x.id==p+'-'+S[sel])||L[0],c=checks(t,m),s=status(c),any=c.find(x=>x.k=='any');
const line=(n,need,x,txt)=>`<div class="crit"><div><b>${n} ${need}</b><span class="st ${x.ok==null?'na':x.ok?'ok':'no'}">${txt}</span></div></div>`;
const tx=x=>x.have==null?'Chưa có':nf(x.have)+(x.ok?', đạt':`, thiếu ${nf(x.need-x.have)}`);
const route=o=>`<div class="crit"><div><b>${o.n} ${o.c.map((x,i)=>(i?NAME_S[x.n]||x.n:'')+' '+nf(x.need)).join(', ')}</b><span class="st ${o.ok==null?'na':o.ok?'ok':'no'}">${o.ok?'đạt':o.ok===false?lack(o):'Chưa có'}</span></div></div>`;
const ref=simple(t.ref,m)[0];
return`<p class="st ${s=='ok'?'ok':s=='no'?'no':'na'}" style="font-size:20px;margin:18px 0">${s=='ok'?(p=='sy'?'Điểm đã nhập đạt mức này':'Đủ bài thi để nộp đơn'):s=='no'?'Còn thiếu điểm':'Chưa đủ dữ liệu'}</p>`+
c.filter(x=>x.k!='any').map(x=>line(x.n,'từ '+nf(x.need),x,tx(x))).join('')+`<p class="sm" style="margin:16px 0 10px;font-weight:600">${any.n}, chỉ cần một trong các cách</p>`+any.a.map(route).join('')+
`<div class="need"><b>${p=='sy'?`SAT tham khảo: ${ref.need}`:`A-Level tham khảo: ${t.refn}`}</b><br>${ref.have==null?'Chưa có điểm.':ref.ok?`Bạn có ${nf(ref.have)}, bằng hoặc hơn.`:`Bạn có ${nf(ref.have)}, thấp hơn ${nf(ref.need-ref.have)}${p=='sy'?'':' điểm'}.`} ${p=='sy'?'Hướng dẫn của trường ghi cột SAT cho hồ sơ Mỹ, nên hỏi trước nếu muốn dùng thay A-Level.':'Đây là nhóm 10% thấp nhất đã trúng tuyển năm 2025, theo A-Level Singapore, chưa phải điểm sàn.'}</div>`}
const NAME_S={'SAT đọc viết':'đọc viết','IELTS Đọc':'đọc','IELTS Viết':'viết'};
const NOPT=(L,p)=>L.map(t=>`<option value="${t.id.slice(p.length+1)}">${t.c}</option>`).join('');
$('syc').innerHTML=NOPT(USYD,'sy');$('smc').innerHTML=NOPT(SMU,'sm');
$('sysch').innerHTML=SCH.sy.map(sch).join('');$('smsch').innerHTML=SCH.sm.map(sch).join('');
function sch([n,t,u]){return`<div class="crit"><b>${n}</b><div>${t} ${link(u,'Nguồn')}</div></div>`}
const SW={ok:['đạt mức tham khảo','đủ bài thi để nộp đơn'],no:['còn thiếu điểm','còn thiếu điểm'],na:['chưa đủ điểm để so','chưa có SAT hoặc IELTS']};
const pick=()=>[USYD.find(t=>t.id=='sy-'+S.syc)||USYD[0],SMU.find(t=>t.id=='sm-'+S.smc)||SMU[0]];
function schools(){const m=me(),[a,b]=pick(),x=status(checks(a,m)),y=status(checks(b,m));$('goalv').textContent=x=='na'&&y=='na'?'Nhập điểm và chọn ngành để biết đạt hay còn thiếu bao nhiêu ở từng trường.':`Sydney, ${a.c}: ${SW[x][0]}. SMU, ${b.c}: ${SW[y][1]}.`;$('syr').innerHTML=school('sy',USYD,'syc');$('smr').innerHTML=school('sm',SMU,'smc')}
for(const i of['syc','smc'])$(i).addEventListener('change',e=>{S[i]=e.target.value;save(i);schools()});

// ---- lịch
const today=()=>{const d=new Date();return[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-')};
const dmy=s=>{const[y,m,d]=s.split('-').map(Number);return`${d}/${m}/${y}`};
const left=s=>{const a=s.split('-').map(Number),b=today().split('-').map(Number);const n=Math.round((Date.UTC(a[0],a[1]-1,a[2])-Date.UTC(b[0],b[1]-1,b[2]))/864e5);return n==0?'Hôm nay':n>0?`còn ${n} ngày`:'đã qua'};
function events(){const Y=+S.cyc,e=Y>2027?' Dự kiến theo mốc kỳ 2027.':'',u=RM.u;
return[...EVENTS.filter(x=>Y==2027||!x[1].startsWith('Hạn nộp đơn nhập học')),[`${Y-1}-10-01`,'RMIT mở đơn học bổng','Nộp đơn nhập học trước để có mã hồ sơ.'+e,'RMIT',u],[`${Y}-03-05`,'Hạn nộp học bổng RMIT, 17 giờ','Cần điểm kỳ 1 năm cuối.'+e,'RMIT',u],[`${Y}-05-28`,'RMIT báo kết quả học bổng','Phỏng vấn khoảng tháng 3 đến 4.'+e,'RMIT',u],[`${Y}-08-18`,'Hạn gửi kết quả tốt nghiệp, A-Level hoặc IB','Điểm kỳ 2 phải từ 9,0.'+e,'RMIT',u],
...(Y==2027?[['2027-02-15','Sydney: hạn vòng 1 học bổng Vice-Chancellor, nhập học tháng 8'],['2027-03-22','Sydney: hạn vòng 2 học bổng Vice-Chancellor'],['2027-05-03','Sydney: hạn vòng 3 học bổng Vice-Chancellor']].map(([a,b])=>[a,b,'Cần có thư mời không điều kiện trước ngày này.','Sydney',SCH.sy[1][2]]):[]),
[`${Y}-05-29`,`Sydney: hạn nộp đơn vào tháng 8/${Y}`,'','Sydney',SYD],[`${Y}-12-01`,`Sydney: hạn nộp đơn vào tháng 2/${Y+1}`,'Hợp với học sinh có kết quả A-Level vào tháng 8.','Sydney',SYD],
[`${Y-1}-11-16`,'SMU mở đơn','Ghi luôn nguyện vọng học bổng trong đơn này.'+e,'SMU',SMD],[`${Y}-03-08`,'SMU: hạn nên nộp cho ngành Luật','Để kịp bài thi viết.'+e,'SMU',SMD],[`${Y}-03-19`,'SMU: hạn nộp đơn, 23 giờ 59, giờ Singapore',e.trim(),'SMU',SMD],[`${Y}-03-31`,'SMU: hạn trường gửi điểm dự đoán A-Level, IB','Giáo viên hoặc cố vấn phải xác nhận.'+e,'SMU',SMU_R]].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)}
const ev=x=>`<div class="ev"><strong>${dmy(x[0])}</strong><div>${esc(x[1])}<div class="sm">${esc(x[2])} ${link(x[4],'Nguồn')}</div></div><span class="sm">${left(x[0])}</span></div>`;
let cg='Tất cả';
function cal(){const t=today(),A=events(),up=A.filter(x=>x[0]>=t);
$('next').innerHTML=(up.filter(x=>['Sydney','SMU'].includes(x[3])).slice(0,5).map(ev).join('')||'<p>Không còn mốc nào của kỳ này. Chọn năm nhập học khác.</p>')+'<p style="margin-top:12px"><a href="#lich">Xem cả lịch SAT, RMIT và kỳ thi trong nước</a></p>';
$('rnext').innerHTML=up.filter(x=>x[3]=='RMIT').slice(0,5).map(ev).join('');
const nx=k=>up.find(x=>x[3]==k&&/hạn nộp đơn/.test(x[1])),n1=nx('Sydney'),n2=nx('SMU');
$('calv').textContent=[n1&&`Hạn Sydney gần nhất: ${dmy(n1[0])}, ${left(n1[0])}.`,n2&&`Hạn SMU: ${dmy(n2[0])}, ${left(n2[0])}.`].filter(Boolean).join(' ')||'Các hạn của kỳ này đã qua.';
$('cg').innerHTML=chips(['Tất cả','Sydney','SMU','RMIT','SAT','Trong nước'],cg);
$('cal').innerHTML=up.filter(x=>cg=='Tất cả'||x[3]==cg).map(ev).join('')||'<p>Không còn mốc nào trong nhóm này.</p>'}

// ---- so sánh
let cur='Tất cả',tg='Tất cả';
const chips=(a,on)=>a.map(x=>`<button type="button" class="f" data-c="${x}" aria-pressed="${x==on}">${x}</button>`).join('');
function item(t,m,short){const c=checks(t,m),s=status(c),pin=S.pins.includes(t.id);
return`<div class="item"><div><div><h3>${esc(t.n)} ${t.w?`<span class="tag w">${t.w}</span>`:''}</h3>${c.length?`<div class="sm">${c.map(x=>`${x.n}${x.need==null?'':' '+nf(x.need)}: <span class="${x.ok==null?'':x.ok?'ok':'no'}">${gap(x)}</span>`).join('; ')}</div>`:''}</div><span class="st ${s=='ok'?'ok':s=='no'?'no':'na'}">${STX[s]}</span></div>
${short?'':`<div style="display:block">${esc(t.i)} ${link(t.u,'Nguồn')}</div>`}<div class="row"><button type="button" class="q" data-pin="${esc(t.id)}" aria-pressed="${pin}">${pin?'Bỏ theo dõi':'Theo dõi'}</button>${t.own&&!short?`<button type="button" class="q" data-del="${esc(t.id)}">Xóa</button>`:''}</div></div>`}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
// Tên tiếng Việt để tìm được các ngành ghi bằng tiếng Anh.
const VI=[['Law','luật'],['Commerce','thương mại'],['Economics','kinh tế'],['Business','kinh doanh quản trị'],['Accountancy','kế toán'],['Engineering','kỹ thuật'],['Comput','máy tính công nghệ thông tin'],['Information Systems','hệ thống thông tin'],['Software','phần mềm'],['Psychology','tâm lý'],['Nursing','điều dưỡng'],['Architecture','kiến trúc'],['Design','thiết kế'],['Social Sciences','khoa học xã hội'],['Science','khoa học'],['Arts','nhân văn']];
function cmp(){const m=me(),A=all(),st=A.map(t=>status(checks(t,m))),n=k=>st.filter(x=>x==k).length;
$('cmpv').textContent=n('ok')+n('no')?`Đạt mức tối thiểu ở ${n('ok')} mục, còn thiếu điểm ở ${n('no')} mục trong ${A.length} mục.`:`Có ${A.length} mục để so. Nhập điểm ở phần Mục tiêu để xem kết quả.`;
$('grp').innerHTML=chips(['Tất cả','Sydney','SMU','RMIT','Trường khác','SAT','Điểm chuẩn THPT',...(S.custom.length?['Tự thêm']:[])],cur);
const q=norm($('q').value.trim()),w=$('fst').value;
const L=A.filter((t,i)=>(cur=='Tất cả'||t.g==cur)&&(!w||st[i]==w||(w=='na'&&st[i]=='info'))&&(!q||norm(t.n+' '+t.i+' '+VI.filter(([k])=>t.n.includes(k)).map(x=>x[1]).join(' ')).includes(q)));
$('cmp').innerHTML=L.map(t=>item(t,m)).join('')||'<p>Không có mục nào khớp. Thử bỏ bớt bộ lọc.</p>';
$('pins').innerHTML=S.pins.map(id=>A.find(t=>t.id==id)||HB.find(t=>t.id==id)).filter(Boolean).map(t=>item(t,m,1)).join('')||'<p>Chưa có mục nào. Bấm Theo dõi ở phần <a href="#so-sanh">So sánh</a> để giữ trường hoặc học bổng bạn quan tâm ở đây.</p>'}

// ---- học bổng
let hg='Tất cả';
function hb(){const q=norm($('hq').value.trim()),k=$('hk').value,L=HB.filter(t=>(hg=='Tất cả'||t.g==hg)&&(!k||(k=='full'?t.full:t.k==k||(t.k=='tn'&&k!='cp')))&&(!q||norm(t.n+' '+t.g+' '+t.c+' '+t.h).includes(q)));
$('hg').innerHTML=chips(['Tất cả',...new Set(HB.map(t=>t.g))],hg);$('hbv').textContent=`${HB.length} học bổng và nguồn hỗ trợ cho ngành kỹ thuật, nhập học 2029.`;$('hn').textContent=`${L.length} mục.`;
$('hb').innerHTML=L.map(t=>{const pin=S.pins.includes(t.id);return`<div class="item"><div><div><h3>${esc(t.s)}</h3><div>${esc(t.h3)}</div></div><span class="st ${t.full?'ok':'na'}">${t.full?'Đến 100% học phí':'Theo hoàn cảnh'}</span></div><dl><dt>Loại</dt><dd>${HBK[t.k]}</dd><dt>Được gì</dt><dd>${esc(t.c)}</dd><dt>Cần gì</dt><dd>${esc(t.h)}</dd><dt>Mốc</dt><dd>${esc(t.t)}</dd></dl><div class="row"><button type="button" class="q" data-pin="${t.id}" aria-pressed="${pin}">${pin?'Bỏ theo dõi':'Theo dõi'}</button> ${link(t.u,t.x?'Trang trường, đã đối chiếu 28/12/2026':'Trang trường')}</div></div>`}).join('')||'<p>Không có mục nào khớp. Thử bỏ bớt bộ lọc.</p>'}
$('hq').addEventListener('input',hb);$('hk').addEventListener('change',hb);

// ---- SAT
function sat(){const m=me(),x=s=>Math.max(0,Math.min(100,(s-400)/12)),v=m.sat;
$('satv').textContent=v==null?'Nhập điểm SAT ở phần Mục tiêu để so với từng trường.':`Điểm của bạn: ${v} (đọc viết ${m.sRW}, toán ${m.sM}).`;
$('ladder').innerHTML=SATG.map(g=>`<h2 style="margin-top:32px">${g.h}</h2><p class="sm">${g.s}</p>`+g.a.map(([n,lo,hi,u])=>{let ok=v==null?null:v>=lo;if(ok&&n.startsWith('NTU')&&m.sRW<600)ok=false;
return`<div class="lad"><span>${link(u,esc(n))}</span><div class="bar" aria-hidden="true"><i style="left:${x(lo)}%;right:auto;width:${hi?x(hi)-x(lo):1.2}%"></i>${v==null?'':`<u style="left:${x(v)}%"></u>`}</div><b class="${ok==null?'':ok?'ok':'no'}">${hi?lo+'–'+hi:lo}</b></div>`}).join('')).join('');
$('pct').innerHTML=[[1000,47],[1100,62],[1200,75],[1300,85],[1400,93],[1500,97]].map(([s,p])=>`<div class="crit"><div><b>${s}</b><span>${p}%</span></div><div class="bar" aria-hidden="true"><i style="width:${p}%"></i></div></div>`).join('')}

// ---- bài thi, hồ sơ
const TC={'Tiếng Anh':['#1d2db5','#fff'],'Năng lực quốc tế':['#ff6f4e','#1b0a05'],'Chương trình quốc tế':['#ffd9c4','#14152b'],'Trong nước':['#4a5fe0','#fff'],'Chuyên ngành':['#0b1050','#fff']};
function tests(){$('tg').innerHTML=chips(['Tất cả',...new Set(TESTS.map(t=>t.g))],tg);
$('tests').innerHTML=TESTS.filter(t=>tg=='Tất cả'||t.g==tg).map(t=>{const[c,k]=TC[t.g];return`<article style="--c:${c};--t:${k}"><header><h3>${t.n}</h3><div>${t.g}</div></header><div><p style="margin:0">${t.w}</p><dl><dt>Thang điểm</dt><dd><b>${t.s}</b></dd><dt>Lịch</dt><dd>${t.d}</dd><dt>Dùng cho</dt><dd>${t.f}</dd></dl>${link(t.u,'Mở trang thông tin')}</div></article>`}).join('')}
$('eng').innerHTML=ENG.map(([a,b])=>`<div class="ev" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><strong>${a}</strong><span style="grid-column:auto;grid-row:auto">${b}</span></div>`).join('');
const words=()=>(S.ps||'').trim().split(/\s+/).filter(Boolean).length;
function count(){const n=words(),ok=n>=300&&n<=500;$('pscount').className='st '+(!n?'na':ok?'ok':'no');$('pscount').textContent=!n?'0 từ':`${n} từ, `+(n<300?`thiếu ${300-n}`:n>500?`thừa ${n-500}`:'đúng độ dài')}
let dg='Sydney';
function docs(){const D=DOCALL[dg],n=k=>DOCALL[k].filter(x=>S.docs[x[0]]).length;$('docv').textContent=Object.keys(DOCALL).map(k=>`${k}: ${n(k)}/${DOCALL[k].length} việc`).join('. ')+'.';
$('dg').innerHTML=chips(Object.keys(DOCALL),dg);$('rafter').hidden=dg!='RMIT';
if($('docs').dataset.k!=dg){$('docs').dataset.k=dg;$('docs').innerHTML=D.map(([k,a,b])=>`<label class="chk"><input type="checkbox" id="d-${k}" data-doc="${k}"><span>${a}<span class="sm">${b}</span></span></label>`).join('')}
D.forEach(([k])=>$('d-'+k).checked=!!S.docs[k]);
$('acts').innerHTML=S.acts.map(a=>`<div class="item"><div><div><h3>${esc(a.name)}</h3><div class="sm">${[a.role,a.time,a.proof].filter(Boolean).map(esc).join('; ')}</div></div><div class="row"><button type="button" class="q" data-ed="${esc(a.id)}">Sửa</button><button type="button" class="q" data-rm="${esc(a.id)}">Xóa</button></div></div></div>`).join('')||'<p>Chưa có hoạt động nào. Bắt đầu với một việc bạn từng dẫn dắt hoặc tổ chức.</p>'}

function render(){const L=labels();['l10','l11','l12a','l12'].forEach((i,j)=>$(i).textContent=L[j]);
$('sysnote').textContent=S.sys=='anh'?'Chỉ dùng để so với RMIT và các trường xét GPA. Sydney và SMU xét A-Level hoặc IB. RMIT ghi lớp 10, 11, 12; ở đây tạm tính lớp 11, 12, 13 là tương đương.':'Sydney xét GPA cả năm lớp 12. RMIT xét ba năm theo tỷ lệ 30, 30, 40, Toán cũng vậy.';
goal();schools();cal();cmp();hb();sat();docs();count()}
function fill(){for(const k of FIELDS)if($(k)&&document.activeElement!==$(k))$(k).value=S[k]??'';valid()}
function valid(){const bad=[];document.querySelectorAll('#scores input[data-r]').forEach(e=>{const x=Number.isNaN(parse(e));e.setAttribute('aria-invalid',x);if(x)bad.push(e)});
const e=bad[0];$('ferr').textContent=e?(([a,b,s])=>`${e.closest('label').textContent.trim()}: nhập từ ${a} đến ${b}`+(s?`, bước ${f(+s)}`:'')+'.')(e.dataset.r.split(',')):''}

// ---- sự kiện
$('scores').addEventListener('submit',e=>e.preventDefault());
$('scores').addEventListener('input',e=>{if(!FIELDS.includes(e.target.id))return;S[e.target.id]=e.target.value;valid();save(e.target.id);render()});
$('ps').addEventListener('input',e=>{S.ps=e.target.value;count();save('ps')});
$('q').addEventListener('input',cmp);$('fst').addEventListener('change',cmp);
$('docs').addEventListener('change',e=>{const k=e.target.dataset.doc;if(k){S.docs={...S.docs,[k]:e.target.checked};save('docs');docs()}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
if(d.c){const p=b.parentNode.id;if(p=='grp'){cur=d.c;cmp()}else if(p=='hg'){hg=d.c;hb()}else if(p=='tg'){tg=d.c;tests()}else if(p=='dg'){dg=d.c;docs()}else{cg=d.c;cal()}[...$(p).children].find(x=>x.dataset.c==d.c)?.focus()}
if(d.pin){const box=b.closest('#pins')?'pins':b.closest('#hb')?'hb':'cmp';S.pins=S.pins.includes(d.pin)?S.pins.filter(x=>x!=d.pin):[...S.pins,d.pin];save('pins');cmp();hb();[...$(box).querySelectorAll('[data-pin]')].find(x=>x.dataset.pin==d.pin)?.focus()}
if(d.del){S.custom=S.custom.filter(x=>x.id!=d.del);S.pins=S.pins.filter(x=>x!=d.del);if(!S.custom.length&&cur=='Tự thêm')cur='Tất cả';save('custom');save('pins');cmp()}
if(d.rm){removed=S.acts.find(a=>a.id==d.rm);S.acts=S.acts.filter(a=>a.id!=d.rm);if(editing==d.rm)stop();$('undo').hidden=false;save('acts');docs()}
if(d.ed){const a=S.acts.find(a=>a.id==d.ed);editing=a.id;['name','role','time','proof'].forEach(k=>$('a-'+k).value=a[k]||'');$('asave').textContent='Lưu thay đổi';$('a-name').focus()}});
function stop(){editing=null;$('aform').reset();$('asave').textContent='Thêm hoạt động';draft({})}
$('undo').addEventListener('click',()=>{if(removed){S.acts=[...S.acts,removed];removed=null;save('acts');docs()}$('undo').hidden=true});
$('aform').addEventListener('submit',e=>{e.preventDefault();const a={id:editing||'a'+Date.now()};['name','role','time','proof'].forEach(k=>a[k]=$('a-'+k).value.trim());if(!a.name)return;S.acts=editing?S.acts.map(x=>x.id==editing?a:x):[...S.acts,a];stop();save('acts');docs()});
$('cform').addEventListener('submit',e=>{e.preventDefault();const r={};let err='';for(const k of['g12','ielts','band','sat']){const v=parse($('c-'+k));if(Number.isNaN(v))err=`${$('c-'+k).closest('label').textContent.trim()}: giá trị không hợp lệ.`;else if(v!=null)r[k]=v}
const u=$('c-url').value.trim(),n=$('c-name').value.trim();if(u&&!/^https:\/\//.test(u))err='Link cần bắt đầu bằng https://';if(!n)err='Nhập tên trường hoặc học bổng.';if(!err&&!Object.keys(r).length)err='Điền ít nhất một điều kiện điểm.';$('cerr').textContent=err;if(err)return;
S.custom=[{id:'c'+Date.now(),n,u,r},...S.custom];e.target.reset();draft({});cur='Tự thêm';save('custom');cmp();$('grp').scrollIntoView({block:'center'})});
document.addEventListener('input',e=>{if(/^[ac]-/.test(e.target.id))draft({...ls(DK),[e.target.id]:e.target.value})});
const copy=async(t,ok)=>{try{await navigator.clipboard.writeText(t);ok('Đã sao chép.')}catch{ok('Trình duyệt chặn sao chép.')}};
$('copyps').addEventListener('click',()=>copy(S.ps||'',t=>{$('copyps').textContent=t;setTimeout(()=>$('copyps').textContent='Sao chép bản nháp',2000)}));
$('copysum').addEventListener('click',()=>{const m=me();copy(['Hồ sơ vào đại học, nhập học '+S.cyc,...[...pick(),RM].flatMap(t=>[t.n+': '+STX[status(checks(t,m))],...checks(t,m).map(c=>`  ${c.n}${c.need==null?'':' '+nf(c.need)}: ${gap(c)}`)]),m.sat?'SAT: '+m.sat:'',...Object.entries(DOCALL).map(([k,D])=>`Hồ sơ ${k} còn làm: `+D.filter(x=>!S.docs[x[0]]).map(x=>x[1]).join('; ')),...S.acts.map(a=>'Hoạt động: '+[a.name,a.role,a.time,a.proof].filter(Boolean).join(', '))].filter(Boolean).join('\n'),t=>$('copied').textContent=t)});
const V=['muc-tieu','so-sanh','hoc-bong','sat','bai-thi','ho-so','rmit','lich','tai-khoan'];
function route(first){const h=V.includes(location.hash.slice(1))?location.hash.slice(1):V[0];V.forEach(v=>$('v-'+v).hidden=v!=h);document.querySelectorAll('nav a').forEach(a=>{const on=a.hash=='#'+h;on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');if(on){const p=a.parentNode;p.scrollLeft=a.offsetLeft-p.offsetLeft-40}});if(first!==true)scrollTo(0,0)}
addEventListener('hashchange',route);
fill();const dr=ls(DK)||{};for(const k in dr)if($(k))$(k).value=dr[k];
render();tests();route(true);
globalThis.SOTAY={say,esc,get:()=>S,local:()=>ls(KEY),base:BASE,
clear(){try{localStorage.removeItem(KEY);localStorage.removeItem(DK)}catch{}},
cloud(f){cloud=f},keep(){ls(KEY,S)},
set(s){S={...BASE(),...s};removed=null;$('undo').hidden=true;fill();render()}};
if(window.claude)connect();
}
