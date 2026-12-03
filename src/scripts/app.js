import { APP } from '../config';
import { COLORS, AREAS, HUBS, HB, CATS, TAGS, PL, HIST } from '../data/places.js';

/* ---------- state ---------- */
const S={step:1,room:'Main Sabtu',when:'Sabtu, 15.00',members:[
 {id:1,name:'Nana',area:'depok',mode:'krl',c:COLORS[0],me:1},
 {id:2,name:'Raka',area:'bekasi',mode:'motor',c:COLORS[1]},
 {id:3,name:'Sasa',area:'bsd',mode:'mobil',c:COLORS[2]},
 {id:4,name:'Dimas',area:'kebonjeruk',mode:'motor',c:COLORS[3]}],
 fair:'adil',custom:null,f:{cats:new Set(['kafe']),tags:new Set(['colokan']),max:60,close:0,cap:0},rush:true,ai:null,thinking:false,recs:[],act:0,votes:{},locked:null,alt:null,altUsed:false};
const EXTRA=[['Tia','cibubur','mobil'],['Bima','gading','motor'],['Ayu','ciputat','krl'],['Fajar','kemayoran','krl'],['Laras','pasming','krl'],['Yoga','tangerang','mobil']];
let nid=5,timers=[];

/* ---------- geo + travel ---------- */
const km=(a,b)=>Math.hypot((a.lat-b.lat)*110.6,(a.lng-b.lng)*110.1);
const nearRail=p=>HUBS.some(h=>h.rail&&km(h,p)<1.6);
function eta(m,p){const o=AREAS[m.area],d=km(o,p)*1.22;let v,ov;
 if(m.mode==='motor'){v=30/(S.rush?1.2:1);ov=4}
 else if(m.mode==='mobil'){v=34/(S.rush?1.45:1);ov=6}
 else if(o.rail&&nearRail(p)){v=36/(S.rush?1.05:1);ov=13}
 else{v=20/(S.rush?1.15:1);ov=12}
 return Math.max(5,Math.round(d/v*60+ov))}
const stats=e=>{const mx=Math.max(...e),mn=Math.min(...e);return{mx,mn,sp:mx-mn,avg:e.reduce((a,b)=>a+b,0)/e.length}};
const fairScore=e=>{const s=stats(e);return Math.max(0,Math.min(100,Math.round(100-s.sp*1.1-Math.max(0,s.mx-50)*.5)))};
function bestHub(){let best=null;for(const h of HUBS){const e=S.members.map(m=>eta(m,h)),s=stats(e),c=s.mx+s.sp*.3;if(!best||c<best.c)best={h,c,e}}return best.h}
function center(){if(S.fair==='custom'&&S.custom)return S.custom;const h=bestHub();return{lat:h.lat,lng:h.lng,label:h.n}}
const fitF=p=>{const f=S.f;return(!f.cats.size||f.cats.has(p.cat))&&[...f.tags].every(t=>p.tags.includes(t))&&p.price<=f.max&&p.close>=f.close&&p.cap>=f.cap};
function candidates(){const c=center();return PL.filter(fitF).map(p=>{const e=S.members.map(m=>eta(m,p)),s=stats(e),d=km(c,p);return{p,e,s,d,score:s.mx+s.sp*.35+d*(S.fair==='custom'?7:2)-(p.rate-4)*12}})}
function recommend(){const all=candidates();let pool=all.filter(x=>x.d<4);if(pool.length<3)pool=all.filter(x=>x.d<9);if(pool.length<3)pool=all;
 S.recs=pool.sort((a,b)=>a.score-b.score).slice(0,5);S.act=0;S.votes={};S.locked=null;S.altUsed=false;clearT();S.alt=compromise(all)}
function compromise(all){const t=S.recs[0];if(!t||S.members.length<2)return null;const fi=t.e.indexOf(t.s.mx);
 let best=null;for(const x of all){if(x.p.id===t.p.id)continue;const save=t.e[fi]-x.e[fi];if(save<10)continue;
  const inc=x.e.map((v,i)=>i===fi?0:v-t.e[i]).filter((v,i)=>i!==fi);const avgInc=inc.reduce((a,b)=>a+b,0)/Math.max(1,inc.length);
  if(avgInc>12||x.s.mx>t.s.mx+4)continue;const sc=x.s.sp-save*.5;if(!best||sc<best.sc)best={x,save,avgInc,fi,sc}}
 return best}

/* ---------- map projection & view ---------- */
const LNG0=106.55,LAT0=-6.06,K=20/ (1/110.1); // 20 units per km
const U=(lat,lng)=>[(lng-LNG0)*110.1*20,(LAT0-lat)*110.6*20];
const inv=(x,y)=>({lng:x/(110.1*20)+LNG0,lat:LAT0-y/(110.6*20)});
const mapEl=document.getElementById('map'),base=document.getElementById('base'),ov=document.getElementById('ov');
let V={x:0,y:0,s:1},VT=null,raf=0;
const isWide=()=>innerWidth>=900;
function visRect(){const W=innerWidth,H=innerHeight;if(isWide())return{l:446,t:24,r:W-24,b:H-24};const sh=document.getElementById('sheet').getBoundingClientRect().top;return{l:14,t:78,r:W-14,b:Math.max(170,sh-14)}}
function targetPts(){const pts=S.members.map(m=>AREAS[m.area]);const c=center();pts.push(c);if(S.step===3)S.recs.forEach(r=>pts.push(r.p));return pts}
function fit(anim=true){const pts=targetPts().map(p=>U(p.lat,p.lng));let x0=Math.min(...pts.map(p=>p[0])),x1=Math.max(...pts.map(p=>p[0])),y0=Math.min(...pts.map(p=>p[1])),y1=Math.max(...pts.map(p=>p[1]));
 const R=visRect(),pad=36,w=Math.max(60,x1-x0),h=Math.max(60,y1-y0);let s=Math.min((R.r-R.l-pad*2)/w,(R.b-R.t-pad*2)/h);s=Math.max(.12,Math.min(s,4));
 const cx=(x0+x1)/2,cy=(y0+y1)/2;const T={s,x:cx-((R.l+R.r)/2)/s,y:cy-((R.t+R.b)/2)/s};
 if(!anim||matchMedia('(prefers-reduced-motion:reduce)').matches){V=T;draw();return}
 const F={...V},t0=performance.now();cancelAnimationFrame(raf);
 const step=now=>{let k=Math.min(1,(now-t0)/600);k=1-Math.pow(1-k,3);V={s:F.s*Math.pow(T.s/F.s,k),x:F.x+(T.x-F.x)*k,y:F.y+(T.y-F.y)*k};draw();if(k<1)raf=requestAnimationFrame(step)};raf=requestAnimationFrame(step)}
const P=(lat,lng)=>{const u=U(lat,lng);return[(u[0]-V.x)*V.s,(u[1]-V.y)*V.s]};
const path=(arr,close)=>arr.map((p,i)=>{const u=U(p[1],p[0]);return(i?'L':'M')+u[0].toFixed(1)+' '+u[1].toFixed(1)}).join('')+(close?'Z':'');

function drawBase(){
 const coast=[[106.40,-6.03],[106.55,-6.04],[106.65,-6.065],[106.72,-6.095],[106.77,-6.105],[106.80,-6.118],[106.83,-6.124],[106.86,-6.112],[106.89,-6.108],[106.93,-6.098],[106.98,-6.08],[107.05,-6.06],[107.2,-6.03],[107.2,-5.8],[106.4,-5.8]];
 const ciliwung=[[106.835,-6.45],[106.828,-6.40],[106.838,-6.35],[106.846,-6.30],[106.852,-6.26],[106.857,-6.235],[106.85,-6.21],[106.835,-6.18],[106.822,-6.15],[106.815,-6.125]];
 const pesanggrahan=[[106.76,-6.42],[106.765,-6.33],[106.772,-6.27],[106.768,-6.22],[106.76,-6.16],[106.75,-6.11]];
 const kanal=[[106.87,-6.26],[106.93,-6.245],[107.0,-6.235]];
 const roads=[
  [[106.827,-6.175],[106.822,-6.195],[106.815,-6.215],[106.805,-6.228],[106.799,-6.244],[106.79,-6.27],[106.775,-6.29]],
  [[106.79,-6.17],[106.81,-6.185],[106.835,-6.19],[106.86,-6.195],[106.87,-6.215],[106.869,-6.244],[106.84,-6.245],[106.81,-6.23],[106.795,-6.21],[106.79,-6.17]],
  [[106.775,-6.29],[106.81,-6.295],[106.84,-6.29],[106.869,-6.244]],
  [[106.869,-6.244],[106.92,-6.25],[106.96,-6.245],[107.05,-6.25]],
  [[106.869,-6.244],[106.875,-6.30],[106.885,-6.37],[106.89,-6.45]],
  [[106.79,-6.17],[106.74,-6.18],[106.68,-6.18],[106.60,-6.19]],
  [[106.775,-6.29],[106.74,-6.285],[106.70,-6.295],[106.64,-6.31]],
  [[106.84,-6.29],[106.835,-6.33],[106.826,-6.37],[106.822,-6.43]],
  [[106.87,-6.215],[106.90,-6.17],[106.91,-6.13]],
  [[106.79,-6.17],[106.80,-6.14],[106.81,-6.125]]];
 const rails=[
  [[106.814,-6.137],[106.83,-6.175],[106.842,-6.199],[106.85,-6.21],[106.845,-6.284],[106.834,-6.33],[106.823,-6.39],[106.80,-6.45]],
  [[106.85,-6.21],[106.87,-6.215],[106.93,-6.22],[106.995,-6.237],[107.05,-6.24]],
  [[106.811,-6.186],[106.80,-6.21],[106.783,-6.237],[106.75,-6.27],[106.70,-6.29],[106.652,-6.302],[106.60,-6.33]],
  [[106.823,-6.192],[106.815,-6.215],[106.799,-6.244],[106.785,-6.27],[106.774,-6.289]],
  [[106.79,-6.167],[106.72,-6.17],[106.632,-6.178]]];
 const parks=[[106.827,-6.175,1.0,.8],[106.802,-6.218,1.1,.8],[106.82,-6.31,1.6,1.3],[106.895,-6.30,1.5,1.2],[106.857,-6.237,.6,.4],[106.784,-6.255,.8,.6]];
 const k=20;
 base.innerHTML=`<rect x="-4000" y="-4000" width="10000" height="10000" fill="var(--land)"/>
 <path d="${path(coast,1)}" fill="var(--sea)"/>
 ${parks.map(p=>{const u=U(p[1],p[0]);return`<ellipse cx="${u[0]}" cy="${u[1]}" rx="${p[2]*k}" ry="${p[3]*k}" fill="var(--park)"/>`}).join('')}
 ${[ciliwung,pesanggrahan,kanal].map(r=>`<path d="${path(r)}" fill="none" stroke="var(--river)" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
 ${roads.map(r=>`<path d="${path(r)}" fill="none" stroke="var(--roadc)" stroke-width="7" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
 ${roads.map(r=>`<path d="${path(r)}" fill="none" stroke="var(--road)" stroke-width="4.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
 ${rails.map(r=>`<path d="${path(r)}" fill="none" stroke="var(--rail)" stroke-width="1.6" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>`).join('')}`}
const REG=[['Teluk Jakarta',-6.085,106.83,1],['Jakarta Pusat',-6.182,106.835],['Jakarta Selatan',-6.275,106.815],['Jakarta Timur',-6.23,106.905],['Jakarta Barat',-6.17,106.735],['Jakarta Utara',-6.135,106.89],['Depok',-6.40,106.80],['Bekasi',-6.265,107.0],['Tangerang Selatan',-6.29,106.705],['Tangerang',-6.20,106.635]];
const ICON={motor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M8.5 16.5h5l3-6h-4l-2 3H7M15 6h3l1.5 4.5"/></svg>',
 mobil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 16V12l2-5h12l2 5v4zM4 16v2M20 16v2"/><circle cx="8" cy="13" r="1"/><circle cx="16" cy="13" r="1"/></svg>',
 krl:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 20l-2 2M15 20l2 2M9 13h.01M15 13h.01"/></svg>'};
const MODEL={motor:'Motor',mobil:'Mobil',krl:'KRL/MRT'};
const SPARK='<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L20 10l-5.8 1.9L12 18l-2.2-6.1L4 10l5.8-1.7zM19 15l1 2.6 2.5 1-2.5.9-1 2.5-.9-2.5-2.6-.9 2.6-1z"/></svg>';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function draw(){const W=innerWidth,H=innerHeight;base.setAttribute('viewBox',`${V.x} ${V.y} ${W/V.s} ${H/V.s}`);
 const c=center();let tgt=c;const rec=S.recs[S.act];
 if(S.locked)tgt=S.locked.p;else if(S.step===3&&rec)tgt=rec.p;
 const T=P(tgt.lat,tgt.lng);let o='';
 o+=REG.map(r=>{const p=P(r[1],r[2]);return`<text x="${p[0]}" y="${p[1]}" text-anchor="middle" font-size="${r[3]?13:12}" font-weight="700" fill="var(--lbl)" ${r[3]?'font-style="italic"':''} letter-spacing=".04em" opacity=".9">${r[0]}</text>`}).join('');
 if(S.step===2){candidates().forEach(x=>{const p=P(x.p.lat,x.p.lng);o+=`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--mg)" opacity=".45"/>`})}
 S.members.forEach(m=>{const a=AREAS[m.area],p=P(a.lat,a.lng);o+=`<line x1="${p[0]}" y1="${p[1]}" x2="${T[0]}" y2="${T[1]}" stroke="${m.c}" stroke-width="3.5" class="flow"/>`});
 S.members.forEach(m=>{const a=AREAS[m.area],p=P(a.lat,a.lng),e=eta(m,tgt),mx=p[0]+(T[0]-p[0])*.5,my=p[1]+(T[1]-p[1])*.5,lab=e+' mnt',w=lab.length*7+14;
  o+=`<g><rect x="${mx-w/2}" y="${my-11}" width="${w}" height="22" rx="11" fill="var(--card)" stroke="${m.c}" stroke-width="1.5"/><text x="${mx}" y="${my+4.5}" text-anchor="middle" font-size="12" font-weight="800" fill="var(--ink)">${lab}</text></g>`});
 if(S.step===3&&!S.locked)S.recs.forEach((r,i)=>{if(i===S.act)return;const p=P(r.p.lat,r.p.lng);o+=`<g class="pin" data-i="${i}" style="cursor:pointer"><circle cx="${p[0]}" cy="${p[1]}" r="13" fill="var(--ink)" stroke="var(--card)" stroke-width="2.5"/><text x="${p[0]}" y="${p[1]+4.5}" text-anchor="middle" font-size="12" font-weight="800" fill="var(--card)">${i+1}</text></g>`});
 S.members.forEach(m=>{const a=AREAS[m.area],p=P(a.lat,a.lng);o+=`<g><circle cx="${p[0]}" cy="${p[1]}" r="19" fill="${m.c}" stroke="var(--card)" stroke-width="3"/><text x="${p[0]}" y="${p[1]+5.5}" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">${esc(m.name[0])}</text><text x="${p[0]}" y="${p[1]+36}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink)" class="halo">${esc(m.name)}</text></g>`});
 const lab=S.locked?S.locked.p.n:(S.step===3&&rec)?(S.act+1)+'. '+rec.p.n:(S.fair==='custom'&&S.custom?'Area pilihanmu · ':'Titik tengah · ')+c.label;
 const lw=Math.min(260,lab.length*7.4+26);
 o+=`<circle cx="${T[0]}" cy="${T[1]}" r="12" fill="var(--mg)" class="pulse"/><circle cx="${T[0]}" cy="${T[1]}" r="12" fill="var(--mg)" stroke="var(--card)" stroke-width="3.5"/><circle cx="${T[0]}" cy="${T[1]}" r="4" fill="#fff"/>
 <g><rect x="${T[0]-lw/2}" y="${T[1]-50}" width="${lw}" height="28" rx="14" fill="var(--mg)"/><path d="M${T[0]-6} ${T[1]-23}l6 7 6-7z" fill="var(--mg)"/><text x="${T[0]}" y="${T[1]-31.5}" text-anchor="middle" font-size="13" font-weight="800" fill="var(--onmg)">${esc(lab)}</text></g>`;
 ov.innerHTML=o}

/* ---------- AI (simulasi) ---------- */
function parseAI(t){const s=t.toLowerCase(),f={cats:new Set(),tags:new Set(),max:150,close:0,cap:0},why=[];
 const has=re=>re.test(s);
 if(has(/kafe|cafe|kopi|ngopi|nongkrong/))f.cats.add('kafe');
 if(has(/buku|baca|literasi/))f.cats.add('buku');
 if(has(/cowork|wfc|meeting|kerja kelompok/))f.cats.add('kerja');
 if(has(/makan|lapar|kuliner|bakmi|sate|dinner|lunch/))f.cats.add('makan');
 if(has(/taman|piknik|jalan sore|jogging/))f.cats.add('taman');
 if(has(/nugas|kerja|laptop|wfc/)){f.tags.add('colokan');f.tags.add('wifi')}
 if(has(/colokan|charger/))f.tags.add('colokan');
 if(has(/wifi|wi-fi|internet/))f.tags.add('wifi');
 if(has(/tenang|sepi|fokus|quiet/))f.tags.add('tenang');
 if(has(/mushola|musala|sholat|salat/))f.tags.add('mushola');
 if(has(/outdoor|udara terbuka|smoking|rokok/))f.tags.add('outdoor');
 if(has(/parkir|bawa mobil/))f.tags.add('parkir');
 if(has(/rame-rame|rame rame|seru|rombongan/))f.tags.add('rame');
 let m=s.match(/(?:di ?bawah|max|maks|budget|<)\s*(?:rp\.?\s*)?(\d+)\s*(rb|ribu|k)?/);if(m)f.max=+m[1]>=1000?Math.round(m[1]/1000):+m[1];else if(has(/murah|hemat|kantong/))f.max=40;
 m=s.match(/(?:sampai|sampe|tutup|buka)\s*(?:jam)?\s*(\d{1,2})/);if(m){let h=+m[1];if(h<12&&has(/malam|malem/))h+=12;f.close=h}else if(has(/dini hari|tengah malam|begadang/))f.close=24;else if(has(/malam|malem/))f.close=22;
 m=s.match(/(\d+)\s*orang/);if(m)f.cap=+m[1];
 if(!f.cats.size)f.cats.add('kafe');
 return f}
function describe(f){const a=[...f.cats].map(c=>CATS[c]);[...f.tags].forEach(t=>a.push(TAGS[t]));if(f.max<150)a.push('≤ Rp'+f.max+'rb/orang');if(f.close)a.push('buka sampai ≥ '+(f.close>24?String(f.close-24).padStart(2,'0'):f.close)+'.00');if(f.cap)a.push('muat '+f.cap+' orang');return a}

/* ---------- sheet render ---------- */
const sheet=document.getElementById('sheet'),body=document.getElementById('body'),steps=document.getElementById('steps');
function renderTop(){document.getElementById('roompill').innerHTML=`<b>${esc(S.room)}</b> · ${S.members.length} orang · ${esc(S.when)}`;
 const L=['Geng','Tujuan','Pilih'];steps.innerHTML=L.map((l,i)=>`<button data-step="${i+1}" class="${S.step===i+1?'on':S.step>i+1?'done':''}"><i>${S.step>i+1?'✓':i+1}</i>${l}</button>`).join('')}
function render(){renderTop();document.getElementById('hint').hidden=!(S.step===2&&S.fair==='custom');
 body.innerHTML=S.step===1?v1():S.step===2?v2():S.locked?vDone():v3();
 if(S.step===3&&!S.locked)bindCards();draw()}
function memRow(m){const c=center(),e=eta(m,c);return`<div class="mem"><div class="av" style="background:${m.c}">${esc(m.name[0])}</div>
 <div><div class="nm">${esc(m.name)}${m.me?' <small style="color:var(--mut);font-weight:500">(kamu)</small>':''}</div>
 <select data-area="${m.id}" aria-label="Lokasi ${esc(m.name)}">${Object.entries(AREAS).map(([k,a])=>`<option value="${k}" ${k===m.area?'selected':''}>${a.l} ▾</option>`).join('')}</select></div>
 <button class="mode" data-mode="${m.id}" aria-label="Ganti moda ${esc(m.name)}">${ICON[m.mode]}${MODEL[m.mode]}</button>
 <div class="row" style="gap:2px"><div class="eta">${e}<small>mnt</small></div>${m.me?'':`<button class="x" data-rm="${m.id}" aria-label="Hapus ${esc(m.name)}">×</button>`}</div></div>`}
function v1(){const c=center(),e=S.members.map(m=>eta(m,c)),s=stats(e);return`<h2>Ngumpul di mana, ya?</h2>
 <p class="sub">Titik tengah sementara: <b style="color:var(--mg)">${esc(c.label)}</b>. Paling lama ${s.mx} menit, selisih ${s.sp} menit.</p>
 ${S.members.map(memRow).join('')}
 <div class="inv"><div class="link">${APP.shareHost}/r/main-sabtu-k7q2</div><button id="copyLink">Salin link</button><button id="addF" style="background:var(--soft);color:var(--ink)">+ Teman</button></div>
 <p class="note" style="margin-top:0">Teman cukup buka link dan isi area, tanpa daftar akun. Lokasi dibulatkan ke area, bukan alamat persis.</p>
 <div class="sticky"><button class="btn" data-go="2">Lanjut: mau ke mana?</button></div>`}
function v2(){const f=S.f,n=candidates().length;const ai=S.thinking?`<div class="parsed"><span class="think"></span></div>`:S.ai?`<div class="parsed"><b>AI nangkep:</b> ${describe(f).map(esc).join(' · ')}</div>`:'';
 return`<h2>Mau ke mana?</h2><p class="sub">Ceritain aja maunya, nanti filter terisi sendiri.</p>
 <div class="seg"><button data-fair="adil" class="${S.fair==='adil'?'on':''}">Adil waktu tempuh<small>dihitung otomatis</small></button><button data-fair="custom" class="${S.fair==='custom'?'on':''}">Pilih area sendiri<small>${S.custom?esc(S.custom.label):'ketuk peta'}</small></button></div>
 ${S.fair==='custom'?`<div class="chips" style="margin:-4px 0 14px">${['Blok M','Tebet','Cikini','Kemang','Manggarai','Pasar Minggu'].map(h=>`<button class="chip ${S.custom&&S.custom.label===h?'on':''}" data-hub="${h}">${h}</button>`).join('')}</div>`:''}
 <div class="ai"><label>${SPARK} Tanya AI</label><form id="aiForm"><input id="aiIn" placeholder="mis. kafe tenang buat nugas, di bawah 50rb" value="${esc(S.ai||'')}" autocomplete="off" enterkeyhint="search"><button aria-label="Proses">${SPARK}</button></form></div>
 <div class="ex">${['kafe tenang buat nugas, ada colokan, di bawah 50rb','makan malam rame-rame 8 orang, ada mushola','toko buku yang tenang','nongkrong sampai tengah malam, murah'].map(t=>`<button data-ex="${esc(t)}">${esc(t)}</button>`).join('')}</div>
 ${ai}
 <div class="lbl">Jenis tempat</div><div class="chips">${Object.entries(CATS).map(([k,l])=>`<button class="chip ${f.cats.has(k)?'on':''}" data-cat="${k}">${l}</button>`).join('')}</div>
 <div class="lbl">Harus ada</div><div class="chips">${Object.entries(TAGS).map(([k,l])=>`<button class="chip ${f.tags.has(k)?'on':''}" data-tag="${k}">${l}</button>`).join('')}</div>
 <div class="lbl">Budget per orang: <b id="maxL" style="color:var(--ink)">${f.max>=150?'bebas':'≤ Rp'+f.max+'rb'}</b></div>
 <input type="range" id="max" min="20" max="150" step="5" value="${f.max}" aria-label="Budget per orang">
 <div class="tog"><div><b>Hitung jam macet</b><small>${esc(S.when)}: motor +20%, mobil +45%</small></div><button class="sw ${S.rush?'on':''}" id="rush" aria-label="Hitung jam macet" aria-pressed="${S.rush}"></button></div>
 <div class="sticky"><button class="btn" data-go="3" ${n?'':'disabled'}>${n?'Cari tempat ('+n+' cocok)':'Belum ada yang cocok, longgarkan filter'}</button></div>`}
function card(r,i){const v=Object.entries(S.votes).filter(([,p])=>p===r.p.id).map(([id])=>S.members.find(m=>m.id==id)).filter(Boolean);const me=S.members.find(m=>m.me);const myv=S.votes[me.id]===r.p.id;const fs=fairScore(r.e);
 return`<article class="pc ${i===S.act?'act':''}" data-i="${i}"><div class="top"><div class="rk">${i+1}</div><div><h3>${esc(r.p.n)}</h3><div class="meta">${CATS[r.p.cat]} · ${esc(r.p.hub)} · ★ ${r.p.rate} · ${r.p.price?'Rp'+r.p.price+'rb':'Gratis'} · tutup ${r.p.close>24?String(r.p.close-24).padStart(2,'0'):r.p.close}.00</div></div>
 <div class="fair"><b style="color:${fs>=85?'var(--ok)':fs>=70?'var(--ink)':'var(--mg)'}">${fs}</b><small>skor adil</small></div></div>
 <div class="tags">${r.p.tags.map(t=>`<span>${TAGS[t]}</span>`).join('')}<span>muat ${r.p.cap}</span></div>
 <div class="sum"><div class="h">${SPARK} Ringkasan AI dari ${String(r.p.rev).replace('.',',')} rb ulasan</div>${esc(r.p.sum)}</div>
 <div class="bars">${S.members.map((m,j)=>`<div class="bar"><div class="av s" style="background:${m.c}">${esc(m.name[0])}</div><div class="tr"><i style="width:${Math.min(100,r.e[j]/1.1)}%;background:${m.c}"></i></div><b>${r.e[j]} mnt</b></div>`).join('')}</div>
 <div class="vote"><button class="btn ${myv?'voted':''}" data-vote="${i}">${myv?'✓ Vote kamu':'Vote tempat ini'}</button><div class="voters">${v.map(m=>`<div class="av s" style="background:${m.c}" title="${esc(m.name)}">${esc(m.name[0])}</div>`).join('')}</div></div></article>`}
function v3(){if(!S.recs.length)return`<h2>Belum ada yang cocok</h2><p class="sub">Coba longgarkan filter atau naikkan budget.</p><button class="btn" data-go="2">Ubah filter</button>`;
 const a=S.alt,me=S.members.find(m=>m.me);let tip;
 if(a&&!S.altUsed){const nm=S.members[a.fi].name,h=HIST[nm];tip=`<div class="tip"><div class="h">${SPARK} Saran kompromi AI</div>${esc(nm)} paling jauh (${S.recs[0].e[a.fi]} mnt)${h?' dan sudah '+h+'x jadi yang paling jauh di kumpul sebelumnya':''}. Geser ke <b>${esc(a.x.p.n)}</b> di ${esc(a.x.p.hub)}: ${esc(nm)} hemat ${a.save} menit, yang lain rata-rata cuma ${a.avgInc<=0?'tidak bertambah':'+'+Math.round(a.avgInc)+' menit'}.<br><button id="useAlt">Pakai saran ini</button></div>`}
 else{const s=S.recs[0].s,fi=S.recs[0].e.indexOf(s.mx),nm=S.members[fi].name;tip=s.sp<=25?`<div class="tip calm"><div class="h">${SPARK} Cek keadilan AI</div>${S.altUsed?'Saran dipakai. ':''}Selisih waktu tempuh di pilihan teratas cuma ${s.sp} menit. Aman, nggak ada yang ngalah banget.</div>`:`<div class="tip"><div class="h">${SPARK} Cek keadilan AI</div>${esc(nm)} masih ${s.sp} menit lebih jauh dari yang lain. Coba ganti moda ${esc(nm)} ke KRL/MRT atau longgarkan filter biar ada pilihan di tengah.</div>`}
 const n=Object.keys(S.votes).length,all=n===S.members.length;let st;
 if(!n)st=`Vote dulu tempat favoritmu, teman-teman nyusul.`;else if(!all)st=`${n} dari ${S.members.length} sudah vote…`;else{const w=winner();st=`Semua sudah vote. Pemenang: <b style="color:var(--ink)">${esc(w.p.n)}</b>`}
 return`${tip}<div class="nav"><span><b style="color:var(--ink)">${S.recs.length} rekomendasi</b> · geser kartu</span><span class="row" style="gap:6px"><button data-nav="-1" aria-label="Sebelumnya">‹</button><button data-nav="1" aria-label="Berikutnya">›</button></span></div>
 <div class="cards" id="cards" tabindex="0">${S.recs.map(card).join('')}</div>
 <div class="status">${st}</div>
 <div class="sticky"><button class="btn" id="lock" ${all?'':'disabled'}>${all?'Kunci '+esc(winner().p.n):'Tunggu semua vote'}</button></div>`}
function winner(){const t={};Object.values(S.votes).forEach(id=>t[id]=(t[id]||0)+1);return S.recs.slice().sort((a,b)=>(t[b.p.id]||0)-(t[a.p.id]||0)||a.score-b.score)[0]}
function hhmm(min){const [h,m]=S.when.match(/(\d+)\.(\d+)/).slice(1).map(Number);let t=h*60+m-min;return String(Math.floor(t/60)).padStart(2,'0')+'.'+String(t%60).padStart(2,'0')}
function vDone(){const r=S.locked,maps=`https://www.google.com/maps/search/?api=1&query=${r.p.lat.toFixed(5)},${r.p.lng.toFixed(5)}`;
 return`<div class="final"><div class="big"><small>Fix, ketemu di</small><h3>${esc(r.p.n)}</h3><div style="font-size:14px;opacity:.85">${esc(r.p.addr)} · ${esc(S.when)}</div></div>
 <div class="lbl" style="margin-top:0">Jam berangkat biar nggak telat</div>
 ${S.members.map((m,j)=>`<div class="dep"><div class="av s" style="width:28px;height:28px;background:${m.c}">${esc(m.name[0])}</div><div><b>${esc(m.name)}</b> <span style="color:var(--mut);font-size:13px">· ${MODEL[m.mode]} ${r.e[j]} mnt</span></div><b>${hhmm(r.e[j]+5)}</b></div>`).join('')}
 <div class="acts"><a class="btn" href="${maps}" target="_blank" rel="noopener">Buka di Google Maps</a>
 <button class="btn ghost" id="cpAddr">Salin alamat buat Gojek / Grab</button>
 <button class="btn ghost" id="cpWA">Salin ringkasan buat grup WA</button>
 <button class="btn ghost" id="redo">Ubah lagi</button></div>
 <p class="note">Ini prototipe: nama tempat, ulasan, dan waktu tempuh adalah contoh. Fitur AI masih simulasi.</p></div>`}

/* ---------- cards ---------- */
function bindCards(){const el=document.getElementById('cards');if(!el)return;let tm;
 el.addEventListener('scroll',()=>{clearTimeout(tm);tm=setTimeout(()=>{const cs=[...el.children],mid=el.scrollLeft+el.clientWidth/2;let bi=0,bd=1e9;cs.forEach((c,i)=>{const d=Math.abs(c.offsetLeft+c.offsetWidth/2-mid);if(d<bd){bd=d;bi=i}});if(bi!==S.act){S.act=bi;cs.forEach((c,i)=>c.classList.toggle('act',i===bi));draw()}},80)});
 el.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(e.key==='ArrowRight'?1:-1)}})}
function go(d){const el=document.getElementById('cards');if(!el)return;const i=Math.max(0,Math.min(S.recs.length-1,S.act+d));el.children[i].scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'})}
function clearT(){timers.forEach(clearTimeout);timers=[]}
function simulateVotes(){clearT();const top=S.recs.slice(0,3);S.members.filter(m=>!m.me&&!S.votes[m.id]).forEach((m,k)=>{timers.push(setTimeout(()=>{const j=S.members.indexOf(m);const mine=S.votes[S.members.find(x=>x.me).id];let pick=top.slice().sort((a,b)=>a.e[j]-b.e[j])[0].p.id;if(mine!=null&&Math.random()<.55)pick=mine;S.votes[m.id]=pick;const sl=document.getElementById('cards')?.scrollLeft;render();const c=document.getElementById('cards');if(c&&sl!=null)c.scrollLeft=sl;toast(m.name+' sudah vote')},1100+k*900))})}

/* ---------- events ---------- */
let tt;function toast(t){const e=document.getElementById('toast');e.textContent=t;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),1600)}
async function copy(t,msg){try{await navigator.clipboard.writeText(t);toast(msg)}catch(e){toast('Tidak bisa menyalin di sini')}}
function setStep(n){S.step=n;if(n===3&&!S.recs.length)recommend();render();body.scrollTop=0;snapTo(n===3?.66:.54);setTimeout(()=>fit(),340)}
function changed(){S.recs=[];S.locked=null;render();fit()}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.step){const n=+d.step;if(n===3)recommend();setStep(n)}
 else if(d.go){if(+d.go===3)recommend();setStep(+d.go)}
 else if(d.mode){const m=S.members.find(x=>x.id==d.mode),o=['motor','mobil','krl'];m.mode=o[(o.indexOf(m.mode)+1)%3];changed()}
 else if(d.rm){S.members=S.members.filter(x=>x.id!=d.rm);changed()}
 else if(d.fair){S.fair=d.fair;if(d.fair==='adil')S.custom=null;changed()}
 else if(d.hub){const h=HB[d.hub];S.custom={lat:h.lat,lng:h.lng,label:h.n};changed()}
 else if(d.cat){S.f.cats.has(d.cat)?S.f.cats.delete(d.cat):S.f.cats.add(d.cat);S.ai=null;changed()}
 else if(d.tag){S.f.tags.has(d.tag)?S.f.tags.delete(d.tag):S.f.tags.add(d.tag);S.ai=null;changed()}
 else if(d.ex){runAI(d.ex)}
 else if(d.vote!=null){const r=S.recs[+d.vote],me=S.members.find(m=>m.me);S.votes[me.id]=r.p.id;const sl=document.getElementById('cards').scrollLeft;render();document.getElementById('cards').scrollLeft=sl;simulateVotes()}
 else if(d.nav){go(+d.nav)}
 else if(b.id==='rush'){S.rush=!S.rush;changed()}
 else if(b.id==='copyLink'||b.id==='shareTop')copy('https://'+APP.shareHost+'/r/main-sabtu-k7q2','Link room disalin, tinggal kirim ke grup')
 else if(b.id==='addF'){const x=EXTRA.find(x=>!S.members.some(m=>m.name===x[0]));if(!x){toast('Demo: maksimal 10 orang');return}S.members.push({id:nid++,name:x[0],area:x[1],mode:x[2],c:COLORS[(S.members.length)%COLORS.length]});toast(x[0]+' gabung lewat link');changed()}
 else if(b.id==='useAlt'){const a=S.alt.x;S.recs=[a,...S.recs.filter(r=>r.p.id!==a.p.id)].slice(0,5);S.act=0;S.altUsed=true;S.votes={};clearT();render();fit()}
 else if(b.id==='lock'){S.locked=winner();clearT();render();body.scrollTop=0;fit()}
 else if(b.id==='cpAddr')copy(S.locked.p.n+', '+S.locked.p.addr,'Alamat disalin')
 else if(b.id==='cpWA')copy(`Fix ketemu di ${S.locked.p.n} (${S.locked.p.addr}), ${S.when}.\n`+S.members.map((m,j)=>`${m.name}: berangkat ${hhmm(S.locked.e[j]+5)} (${S.locked.e[j]} mnt)`).join('\n')+'\nvia '+APP.name,'Ringkasan disalin')
 else if(b.id==='redo'){S.locked=null;S.votes={};render();fit()}});
document.addEventListener('change',e=>{if(e.target.dataset.area){S.members.find(m=>m.id==e.target.dataset.area).area=e.target.value;changed()}else if(e.target.id==='max'){S.f.max=+e.target.value;changed()}});
document.addEventListener('input',e=>{if(e.target.id==='max'){const v=+e.target.value;document.getElementById('maxL').textContent=v>=150?'bebas':'≤ Rp'+v+'rb'}});
document.addEventListener('submit',e=>{if(e.target.id==='aiForm'){e.preventDefault();const v=document.getElementById('aiIn').value.trim();if(v)runAI(v)}});
function runAI(t){S.ai=t;S.thinking=true;render();setTimeout(()=>{S.f=parseAI(t);S.thinking=false;S.recs=[];render();fit()},750)}

/* map tap for custom area */
let down=null;
mapEl.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
mapEl.addEventListener('pointerup',e=>{if(!down)return;const moved=Math.hypot(e.clientX-down[0],e.clientY-down[1]);down=null;if(moved>8)return;
 const pin=e.target.closest('.pin');if(pin){S.act=+pin.dataset.i;render();setTimeout(()=>go(0),30);return}
 if(S.step===2&&S.fair==='custom'){const g=inv(e.clientX/V.s+V.x,e.clientY/V.s+V.y);const h=HUBS.slice().sort((a,b)=>km(a,g)-km(b,g))[0];S.custom={lat:g.lat,lng:g.lng,label:'dekat '+h.n};changed()}});

/* sheet drag */
const grab=document.getElementById('grab');let dr=null,snap=.54;
function snapTo(f){if(isWide())return;snap=f;sheet.style.height=Math.round(innerHeight*f)+'px'}
grab.addEventListener('pointerdown',e=>{if(isWide())return;dr={y:e.clientY,h:sheet.offsetHeight,m:0};grab.setPointerCapture(e.pointerId)});
grab.addEventListener('pointermove',e=>{if(!dr)return;const dy=e.clientY-dr.y;dr.m=Math.max(dr.m,Math.abs(dy));if(dr.m<6)return;sheet.classList.add('drag');sheet.style.height=Math.max(120,Math.min(innerHeight*.92,dr.h-dy))+'px'});
grab.addEventListener('pointerup',e=>{if(!dr)return;sheet.classList.remove('drag');if(dr.m>=6){const f=sheet.offsetHeight/innerHeight,sn=[.3,.54,.66,.9];snapTo(sn.sort((a,b)=>Math.abs(a-f)-Math.abs(b-f))[0]);setTimeout(()=>fit(),340)}dr=null});
let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{snapTo(snap);fit(false)},120)});

drawBase();snapTo(.54);render();fit(false);