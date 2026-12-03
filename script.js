/* So'zlar words/part-XX.js fayllarida. Har bir so'z: [inglizcha so'z, turi, o'zbekcha ta'rif, inglizcha gap (___), gapning o'zbekcha tarjimasi]. Har bir paketda 6 ta so'z. */
const ALL=[];
Object.keys(window.WORDS_PARTS||{}).map(Number).sort((a,b)=>a-b).forEach(n=>window.WORDS_PARTS[n].forEach(w=>ALL.push(w)));
const PACKS=[];
for(let i=0;i<ALL.length;i+=6)PACKS.push({words:ALL.slice(i,i+6)});
PACKS.forEach((p,i)=>{p.id="p"+(i+1);p.label=(i*6+1)+"–"+(i*6+p.words.length);p.words.forEach((w,j)=>w.n=i*6+j+1)});
const TOTAL=ALL.length;
const MODE_NAME={recall:"Eslash",match:"Juftlash",context:"Kontekstda"};
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const reduced=()=>window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
const replay=(el,cls)=>{el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls)};
const fmtDate=iso=>{try{return new Date(iso).toLocaleString("en-GB",{dateStyle:"short",timeStyle:"short"})}catch(e){return iso||""}};
const fmtClock=d=>d.toLocaleTimeString("en-GB");

/* ---------- server bilan aloqa ---------- */
let me=null;   // {username, role}
let mem={};    // {so'z: daraja 0..3} (faqat oddiy foydalanuvchi uchun)
const queue=[];
let flushT=null,flushing=false;
async function api(path,method,data){
  try{
    const r=await fetch("/api/"+path,{method:method||"GET",credentials:"same-origin",cache:"no-store",
      headers:data?{"Content-Type":"application/json"}:undefined,body:data?JSON.stringify(data):undefined});
    let j=null;try{j=await r.json()}catch(e){}
    if(r.status===401&&me&&path!=="login")sessionLost();
    return{ok:r.ok,status:r.status,data:j||{}};
  }catch(e){return{ok:false,status:0,data:{error:"Internet bilan aloqa yo'q. Ulanishni tekshiring."}}}
}
function sessionLost(){me=null;mem={};queue.length=0;setChrome();go("auth")}

const lvl=w=>Math.min(3,mem[w]||0);
const credit=(w,ok)=>{
  if(!ok||!me||me.role!=="user")return;
  mem[w]=Math.min(3,(mem[w]||0)+1);queue.push(w);
  clearTimeout(flushT);flushT=setTimeout(flush,queue.length>=20?0:1200);
};
async function flush(){
  if(flushing||!queue.length)return;
  flushing=true;
  const batch=queue.splice(0,30);
  const r=await api("progress","POST",{credits:batch});
  flushing=false;
  if(!r.ok&&(r.status===0||r.status>=429)){queue.unshift(...batch);clearTimeout(flushT);flushT=setTimeout(flush,6000);return}
  if(queue.length)flush();
}
function flushBeacon(){
  if(!queue.length||!navigator.sendBeacon)return;
  navigator.sendBeacon("/api/progress",new Blob([JSON.stringify({credits:queue.splice(0,30)})],{type:"application/json"}));
}
window.addEventListener("pagehide",flushBeacon);
document.addEventListener("visibilitychange",()=>{if(document.hidden)flushBeacon()});

const packDone=p=>p.words.filter(w=>lvl(w[0])>=3).length;
const dots=n=>'<span class="dots" role="img" aria-label="3 tadan '+n+'">'+[0,1,2].map(i=>'<i class="'+(i<n?'on':'')+'"></i>').join("")+'</span>';
const getPack=id=>PACKS.find(p=>p.id===id);

let P={pack:PACKS[0].id,mode:"recall"};
let selIdx=0,S=null,animIn=true;

/* ---------- mavzu (kunduzgi / tungi) ---------- */
const isDark=()=>{const t=document.documentElement.dataset.theme;return t?t==="dark":(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches)};
const themeLabel=()=>{$("#themeBtn").textContent=isDark()?"Kunduzgi rejim":"Tungi rejim"};
try{const t=localStorage.getItem("bright-sat-theme");if(t)document.documentElement.dataset.theme=t}catch(e){}
$("#themeBtn").addEventListener("click",()=>{
  const t=isDark()?"light":"dark";document.documentElement.dataset.theme=t;
  try{localStorage.setItem("bright-sat-theme",t)}catch(e){}
  themeLabel();
});
themeLabel();

/* ---------- kirish ---------- */
$("#authForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const u=$("#authUser").value.trim().toLowerCase(),p=$("#authPass").value,err=$("#authErr"),btn=$("#authBtn");
  if(!u||!p){err.textContent="Login va parolni kiriting.";return}
  err.textContent="";btn.disabled=true;
  const r=await api("login","POST",{username:u,password:p});
  btn.disabled=false;
  if(!r.ok){err.textContent=r.data.error||"Xatolik yuz berdi. Qayta urinib ko'ring.";return}
  $("#authPass").value="";
  await boot();
  go(me&&me.role==="admin"?"admin":"home");
});
$("#logoutBtn").addEventListener("click",async()=>{
  flushBeacon();
  await api("logout","POST",{});
  me=null;mem={};queue.length=0;setChrome();go("auth");
});

async function boot(){
  const r=await api("me");
  me=r.ok&&r.data.user?r.data.user:null;
  mem={};
  if(me&&me.role==="user"){
    const p=await api("progress");
    if(p.ok)mem=p.data.levels||{};
  }
  setChrome();
}
function setChrome(){
  $$("[data-role]").forEach(a=>{const r=a.dataset.role;a.hidden=!me||(r!=="all"&&r!==me.role)});
  $("#who").hidden=!me;
  $("#whoName").textContent=me?me.username:"";
  $("#heroLine").textContent=TOTAL+" ta so'zdan oraliqni tanlang. Bir vaqtda oltitadan o'rganing.";
}

/* ---------- bosh sahifa ---------- */
const PER=20;let rangePage=0;
function renderHome(){
  const pages=Math.ceil(PACKS.length/PER);
  rangePage=Math.max(0,Math.min(rangePage,pages-1));
  const r=$("#ranges");
  r.classList.toggle("enter",animIn);
  r.innerHTML=PACKS.slice(rangePage*PER,rangePage*PER+PER).map((p,k)=>{const i=rangePage*PER+k;
    return '<button class="range" style="--i:'+k+'" data-i="'+i+'" aria-pressed="'+(i===selIdx)+'"><span class="num">'+p.label+'</span><span class="cnt">'+packDone(p)+'/'+p.words.length+'</span></button>'}).join("");
  animIn=false;
  $("#pgPrev").disabled=rangePage===0;
  $("#pgNext").disabled=rangePage>=pages-1;
  $("#pgInfo").textContent=(rangePage+1)+" / "+pages+" sahifa";
  $("#jumpIn").max=TOTAL;
  const p=PACKS[selIdx],done=packDone(p);
  const pn=$("#panel");replay(pn,"flipx");
  pn.innerHTML='<div class="eyebrow">Tanlangan oraliq</div><h2>'+p.label+' so\'zlar</h2>'+
    '<ul class="wl">'+p.words.map(w=>'<li'+(lvl(w[0])>=3?' class="got"':'')+'>'+esc(w[0])+'</li>').join("")+'</ul>'+
    '<div class="actions"><button class="btn primary" data-go="recall">'+p.label+' so\'zlarni o\'rganish</button>'+
    '<button class="btn" data-go="match">Juftlash</button><button class="btn" data-go="context">Kontekstda</button></div>'+
    '<ul class="words">'+p.words.map(w=>'<li><span><b>'+esc(w[0])+'</b><em>'+esc(w[1])+'</em></span><span class="def">'+esc(w[2])+'</span>'+dots(lvl(w[0]))+'</li>').join("")+'</ul>'+
    '<p class="meta">'+p.words.length+' ta so\'z · 3 ta mashq rejimi · '+done+' ta o\'rganilgan</p>';
}
$("#ranges").addEventListener("click",e=>{
  const b=e.target.closest("[data-i]");if(!b)return;
  selIdx=+b.dataset.i;renderHome();
});
$("#pgPrev").addEventListener("click",()=>{rangePage--;animIn=true;renderHome()});
$("#pgNext").addEventListener("click",()=>{rangePage++;animIn=true;renderHome()});
$("#jump").addEventListener("submit",e=>{
  e.preventDefault();
  const n=Math.round(+$("#jumpIn").value);if(!n)return;
  selIdx=Math.floor((Math.max(1,Math.min(TOTAL,n))-1)/6);
  rangePage=Math.floor(selIdx/PER);animIn=true;renderHome();
});
$("#rndBtn").addEventListener("click",()=>{
  let i;do{i=Math.floor(Math.random()*PACKS.length)}while(i===selIdx&&PACKS.length>1);
  selIdx=i;rangePage=Math.floor(i/PER);animIn=true;renderHome();
});
$("#panel").addEventListener("click",e=>{
  const b=e.target.closest("[data-go]");if(!b)return;
  P.pack=PACKS[selIdx].id;P.mode=b.dataset.go;S=null;location.hash="practice";
});

/* ---------- mashq ---------- */
$("#packSel").innerHTML=PACKS.map(p=>'<option value="'+p.id+'">'+p.label+' · '+esc(p.words.slice(0,3).map(w=>w[0]).join(", "))+'…</option>').join("");
$("#packSel").addEventListener("change",e=>{P.pack=e.target.value;startSession()});
$("#modeSeg").addEventListener("click",e=>{const b=e.target.closest("[data-mode]");if(!b)return;P.mode=b.dataset.mode;startSession()});
function syncControls(){
  $("#packSel").value=P.pack;
  document.querySelectorAll("#modeSeg button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.mode===P.mode));
}
function startSession(){
  const pack=getPack(P.pack);
  S={pack,words:shuffle(pack.words),i:0,score:0,answered:false,match:null};
  if(P.mode==="match")S.match={left:null,right:null,done:{},missed:{},defs:shuffle(pack.words.map(w=>w[0])),locked:false};
  syncControls();
  renderStage(true);
}
function head(total){
  const w=(S.i>0?S.i-1:0)/total*100;
  return '<div class="step"><span>'+MODE_NAME[P.mode]+' · '+S.pack.label+' so\'zlar</span><span>'+Math.min(S.i+1,total)+' / '+total+'</span></div>'+
    '<div class="prog"><i style="width:'+w+'%"></i></div>';
}
function growBar(st,total){
  requestAnimationFrame(()=>{const b=st.querySelector(".prog i");if(b)b.style.width=(S.i/total*100)+"%"});
}
function renderStage(fresh){
  const st=$("#stage");
  st.onclick=null;
  if(fresh)replay(st,"flip");
  if(P.mode==="match")return renderMatch(st);
  if(S.i>=S.words.length)return renderResult(st,S.score,S.words.length,"to'g'ri javob");
  const w=S.words[S.i],total=S.words.length;
  if(P.mode==="recall"){
    const hint=w[0][0]+" "+Array(w[0].length-1).fill("_").join(" ");
    st.innerHTML=head(total)+'<p class="q">'+esc(w[2])+'<small>'+esc(w[1])+' · '+hint+'</small></p>'+
      '<form class="recall" id="rf"><label class="field" style="flex:1 1 200px"><span style="position:absolute;left:-9999px">Javobingiz</span>'+
      '<input type="text" id="recallIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Inglizcha so\'zni yozing"></label>'+
      '<button class="btn primary" type="submit" id="chk">Tekshirish</button></form><p class="fb" id="fb" aria-live="polite"></p>';
    growBar(st,total);
    $("#recallIn").focus({preventScroll:true});
    $("#rf").addEventListener("submit",ev=>{
      ev.preventDefault();
      if(S.answered){nextQ();return}
      const v=$("#recallIn").value.trim().toLowerCase();if(!v)return;
      const ok=v===w[0];S.answered=true;if(ok){S.score++;credit(w[0],true)}
      $("#recallIn").disabled=true;
      const fb=$("#fb");fb.className="fb "+(ok?"good":"bad");
      fb.textContent=ok?"To'g'ri!":"To'g'ri javob: “"+w[0]+"”.";
      $("#chk").textContent=S.i+1>=total?"Natijani ko'rish":"Keyingi so'z";
      $("#chk").focus();
    });
  }else{
    const others=shuffle(S.pack.words.filter(x=>x[0]!==w[0])).slice(0,3).map(x=>x[0]);
    const opts=shuffle([w[0]].concat(others));
    const sent=esc(w[3]).replace("___",'<span class="blank" id="blank">&nbsp;&nbsp;&nbsp;&nbsp;</span>');
    st.innerHTML=head(total)+'<p class="q">'+sent+'<small>Gapga mos inglizcha so\'zni tanlang.</small></p><div class="opts" id="opts">'+
      opts.map(o=>'<button class="opt" data-o="'+esc(o)+'">'+esc(o)+'</button>').join("")+'</div><p class="fb" id="fb" aria-live="polite"></p><p class="tr" id="tr"></p><div id="nx"></div>';
    growBar(st,total);
    $("#opts").addEventListener("click",ev=>{
      const b=ev.target.closest(".opt");if(!b||S.answered)return;
      S.answered=true;const ok=b.dataset.o===w[0];
      if(ok){S.score++;credit(w[0],true)}
      document.querySelectorAll("#opts .opt").forEach(x=>{x.disabled=true;if(x.dataset.o===w[0])x.classList.add("right")});
      if(!ok)b.classList.add("wrong");
      const bl=$("#blank");bl.textContent=w[0];bl.classList.add("filled");
      const fb=$("#fb");fb.className="fb "+(ok?"good":"bad");
      fb.textContent=(ok?"To'g'ri! ":"Noto'g'ri. ")+w[0]+" — "+w[2];
      $("#tr").textContent="Tarjimasi: "+w[4];
      $("#nx").innerHTML='<button class="btn primary next" id="nb">'+(S.i+1>=total?"Natijani ko'rish":"Keyingi savol")+'</button>';
      $("#nb").addEventListener("click",nextQ);$("#nb").focus();
    });
  }
}
function nextQ(){S.i++;S.answered=false;renderStage(true)}

function renderMatch(st){
  const m=S.match,words=S.pack.words,n=words.length;
  if(Object.keys(m.done).length===n){
    return renderResult(st,words.filter(w=>!m.missed[w[0]]).length,n,"birinchi urinishda juftlandi");
  }
  const def=k=>words.find(w=>w[0]===k)[2];
  st.innerHTML='<div class="step"><span>'+MODE_NAME.match+' · '+S.pack.label+' so\'zlar</span><span id="mcount"></span></div>'+
    '<div class="prog"><i id="mbar" style="width:0%"></i></div>'+
    '<p class="q" style="margin-bottom:16px">So\'zni bosing, so\'ng uning ma\'nosini bosing.</p><div class="pair"><div class="col">'+
    S.words.map(w=>'<button class="opt w" data-l="'+esc(w[0])+'">'+esc(w[0])+'</button>').join("")+
    '</div><div class="col">'+
    m.defs.map(k=>'<button class="opt" data-r="'+esc(k)+'">'+esc(def(k))+'</button>').join("")+'</div></div>';
  const sess=S;
  const sync=()=>{
    st.querySelectorAll("[data-l]").forEach(b=>{const k=b.dataset.l;b.classList.toggle("done",!!m.done[k]);b.classList.toggle("sel",m.left===k);b.disabled=!!m.done[k]});
    st.querySelectorAll("[data-r]").forEach(b=>{const k=b.dataset.r;b.classList.toggle("done",!!m.done[k]);b.classList.toggle("sel",m.right===k);b.disabled=!!m.done[k]});
    const d=Object.keys(m.done).length;
    $("#mcount").textContent=d+" / "+n+" juftlandi";
    requestAnimationFrame(()=>{const bar=$("#mbar");if(bar)bar.style.width=(d/n*100)+"%"});
  };
  const flash=(els,cls,ms)=>{els.forEach(e=>e&&e.classList.add(cls));setTimeout(()=>els.forEach(e=>e&&e.classList.remove(cls)),ms)};
  sync();
  st.onclick=ev=>{
    if(m.locked)return;
    const l=ev.target.closest("[data-l]"),r=ev.target.closest("[data-r]");
    if(l&&!l.disabled)m.left=l.dataset.l===m.left?null:l.dataset.l;
    else if(r&&!r.disabled)m.right=r.dataset.r===m.right?null:r.dataset.r;
    else return;
    if(m.left&&m.right){
      const a=m.left,b=m.right;
      const ea=st.querySelector('[data-l="'+a+'"]'),eb=st.querySelector('[data-r="'+b+'"]');
      m.left=m.right=null;
      if(a===b){
        m.done[a]=true;if(!m.missed[a])credit(a,true);
        sync();flash([ea,eb],"new",500);
        if(Object.keys(m.done).length===n){
          m.locked=true;
          setTimeout(()=>{if(S===sess)renderStage(true)},700);
        }
      }else{
        m.missed[a]=true;sync();flash([ea,eb],"miss",350);
      }
    }else sync();
  };
}
function countUp(el,to,total){
  if(reduced()||to===0){el.textContent=to+"/"+total;return}
  const t0=performance.now(),dur=800;
  (function f(t){const k=Math.min(1,(t-t0)/dur);el.textContent=Math.round(to*(1-Math.pow(1-k,3)))+"/"+total;if(k<1)requestAnimationFrame(f)})(t0);
}
function renderResult(st,score,total,label){
  st.onclick=null;
  const rest=Object.keys(MODE_NAME).filter(m=>m!==P.mode);
  st.innerHTML='<div class="result"><div class="big" id="big">0/'+total+'</div><p>'+S.pack.label+" so'zlar: "+label+'.</p>'+
    '<div class="actions"><button class="btn primary" id="again">Qayta boshlash</button>'+
    rest.map(m=>'<button class="btn" data-sw="'+m+'">'+MODE_NAME[m]+' rejimi</button>').join("")+
    '<a class="btn" href="#progress">Natijalarni ko\'rish</a></div></div>';
  countUp($("#big"),score,total);
  $("#again").addEventListener("click",startSession);
  st.querySelectorAll("[data-sw]").forEach(b=>b.addEventListener("click",()=>{P.mode=b.dataset.sw;startSession()}));
}

/* ---------- so'zlar ---------- */
const WORDS_STEP=100;let wordsShown=WORDS_STEP;
function renderWords(reset){
  if(reset)wordsShown=WORDS_STEP;
  const q=$("#wq").value.trim().toLowerCase();
  const list=q?ALL.filter(w=>w[0].includes(q)||w[2].toLowerCase().includes(q)):ALL;
  const part=list.slice(0,wordsShown);
  const showDots=me&&me.role==="user";
  $("#wordsLine").textContent=list.length+" ta so'z topildi (jami "+TOTAL+").";
  $("#allWords").innerHTML=part.length?part.map(w=>'<li><span class="idx">'+w.n+'</span><span><b>'+esc(w[0])+'</b><em>'+esc(w[1])+'</em></span><span class="def">'+esc(w[2])+'</span>'+(showDots?dots(lvl(w[0])):'<span></span>')+'</li>').join(""):'<li class="none" style="display:block">Hech narsa topilmadi. Boshqa so\'z bilan urinib ko\'ring.</li>';
  const more=$("#moreWords");
  more.hidden=list.length<=wordsShown;
  more.textContent="Yana "+Math.min(WORDS_STEP,list.length-wordsShown)+" ta so'zni ko'rsatish";
}
$("#wq").addEventListener("input",()=>renderWords(true));
$("#moreWords").addEventListener("click",()=>{wordsShown+=WORDS_STEP;renderWords(false)});

/* ---------- natijalar ---------- */
function renderProgress(){
  const done=PACKS.reduce((n,p)=>n+packDone(p),0);
  const started=PACKS.reduce((n,p)=>n+p.words.filter(w=>lvl(w[0])>0).length,0);
  $("#stats").innerHTML=[[done,"o'rganilgan so'z"],[started-done,"jarayonda"],[TOTAL-started,"boshlanmagan"]].map(s=>'<div class="stat"><b>'+s[0]+'</b><span>'+s[1]+'</span></div>').join("");
  const G=10,rows=[];
  for(let g=0;g<PACKS.length;g+=G){
    const grp=PACKS.slice(g,g+G),cnt=grp.reduce((n,p)=>n+p.words.length,0),d=grp.reduce((n,p)=>n+packDone(p),0);
    rows.push('<div class="row" style="--i:'+(g/G)+'"><b>'+(g*6+1)+'–'+(g*6+cnt)+'</b><div class="meter"><i style="width:'+(d/cnt*100)+'%"></i></div><span>'+d+' / '+cnt+'</span></div>');
  }
  const r=$("#rows");r.classList.add("enter");r.innerHTML=rows.join("");
}
let confirmReset=false;
$("#resetBtn").addEventListener("click",async()=>{
  if(!confirmReset){confirmReset=true;$("#resetBtn").textContent="Tasdiqlash uchun yana bosing";return}
  confirmReset=false;$("#resetBtn").textContent="Natijalarni tozalash";
  queue.length=0;
  const r=await api("progress","POST",{reset:true});
  if(r.ok)mem={};
  renderProgress();
});

/* ---------- reyting ---------- */
let boardT=null;
async function loadBoard(){
  const r=await api("leaderboard");
  const list=$("#boardList");
  if(!r.ok){list.innerHTML='<li class="none">'+esc(r.data.error||"Reytingni yuklab bo'lmadi.")+'</li>';return}
  const d=r.data;
  list.innerHTML=d.top.length?d.top.map(u=>'<li'+(me&&u.username===me.username?' class="me"':'')+'><span class="rk">'+u.rank+'</span><span class="nm">'+esc(u.username)+(me&&u.username===me.username?'<i>siz</i>':'')+'</span><span class="n"><b>'+u.learned+'</b> o\'rganilgan</span><span class="n2">'+u.started+' ta boshlangan</span></li>').join(""):'<li class="none">Hozircha hech kim natija to\'plamagan.</li>';
  $("#boardMe").textContent=me&&me.role==="user"?(d.me?"Sizning o'rningiz: "+d.me.rank+"-o'rin, "+d.me.learned+" ta so'z o'rganilgan. Ishtirokchilar: "+d.total+" ta.":"Hali reytingda emassiz."):"Ishtirokchilar: "+d.total+" ta.";
  $("#boardMeta").textContent="Har 10 soniyada o'zi yangilanadi. Oxirgi yangilanish: "+fmtClock(new Date());
}

/* ---------- admin ---------- */
let adminT=null,adminUsers=[],adminSel=null,confirmDel=false;
async function loadAdmin(){
  const r=await api("admin");
  if(!r.ok){$("#adminList").innerHTML='<li class="none">'+esc(r.data.error||"Yuklab bo'lmadi.")+'</li>';return}
  adminUsers=r.data.users;
  $("#adminLine").textContent="Foydalanuvchilar: "+adminUsers.length+" ta. Ro'yxat har 10 soniyada o'zi yangilanadi.";
  renderAdminList();
}
function renderAdminList(){
  const q=$("#aq").value.trim().toLowerCase();
  const list=q?adminUsers.filter(u=>u.username.includes(q)):adminUsers;
  $("#adminList").innerHTML=list.length?list.map(u=>'<li><button type="button" class="row-btn" data-u="'+esc(u.username)+'" aria-pressed="'+(u.username===adminSel)+'"><span class="rk">'+u.rank+'</span><span class="nm">'+esc(u.username)+'</span><span class="n"><b>'+u.learned+'</b> o\'rganilgan</span><span class="n2">'+u.started+' boshlangan</span></button></li>').join(""):'<li class="none">'+(adminUsers.length?"Hech narsa topilmadi.":"Hali foydalanuvchi yo'q.")+'</li>';
}
$("#aq").addEventListener("input",renderAdminList);
$("#addUserBtn").addEventListener("click",()=>{
  adminSel=null;confirmDel=false;renderAdminList();
  $("#adminDetail").innerHTML='<div class="eyebrow">Yangi foydalanuvchi</div><h2>Login yozing</h2>'+
    '<form id="newUserForm" novalidate><div class="field"><label class="lbl" for="newLogin">Login</label>'+
    '<input id="newLogin" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="30"></div>'+
    '<p class="meta">3-30 ta kichik harf, raqam, nuqta yoki pastki chiziq. Parolni tizim o\'zi yaratadi.</p>'+
    '<p class="fb bad" id="newUserErr" role="alert"></p>'+
    '<button type="submit" class="btn primary" id="newUserBtn">Hisob yaratish</button></form>';
  setTimeout(()=>{const f=$("#newLogin");f&&f.focus()},50);
});
$("#adminDetail").addEventListener("submit",async e=>{
  if(e.target.id!=="newUserForm")return;
  e.preventDefault();
  const login=$("#newLogin").value.trim().toLowerCase(),err=$("#newUserErr"),btn=$("#newUserBtn"),box=$("#adminDetail");
  if(!/^[a-z0-9_.]{3,30}$/.test(login)){err.textContent="Login 3-30 ta kichik harf, raqam, nuqta yoki pastki chiziqdan iborat bo'lsin.";return}
  err.textContent="";btn.disabled=true;
  const r=await api("admin","POST",{action:"create",username:login});
  btn.disabled=false;
  if(!r.ok){err.textContent=r.data.error||"Foydalanuvchi yaratib bo'lmadi. Qayta urinib ko'ring.";return}
  const d=r.data;
  box.innerHTML='<div class="eyebrow">Yangi foydalanuvchi</div><h2>Hisob tayyor</h2>'+
    '<div class="cred"><div class="cred-row"><span class="lbl">Login</span><code id="credUser">'+esc(d.username)+'</code><button type="button" class="btn" data-copy="credUser">Nusxalash</button></div>'+
    '<div class="cred-row"><span class="lbl">Parol</span><code id="credPass">'+esc(d.password)+'</code><button type="button" class="btn" data-copy="credPass">Nusxalash</button></div></div>'+
    '<p class="meta">Parol faqat hozir ko\'rsatiladi, keyin ko\'rib bo\'lmaydi. Nusxalab, foydalanuvchiga bering. Bu login faqat shu odamniki bo\'ladi, hisob o\'chirilmaguncha boshqa hech kim egallay olmaydi.</p>';
  await loadAdmin();
});
$("#adminList").addEventListener("click",e=>{
  const b=e.target.closest("[data-u]");if(!b)return;
  adminSel=b.dataset.u;confirmDel=false;renderAdminList();loadAdminDetail();
});
async function loadAdminDetail(){
  const box=$("#adminDetail");
  if(!adminSel){box.innerHTML='<div class="eyebrow">Tanlang</div><p class="meta">Natijalarini ko\'rish uchun ro\'yxatdan foydalanuvchini tanlang.</p>';return}
  const name=adminSel;
  const r=await api("admin?user="+encodeURIComponent(name));
  if(adminSel!==name)return;
  if(!r.ok){box.innerHTML='<p class="fb bad">'+esc(r.data.error||"Yuklab bo'lmadi.")+'</p>';return}
  const d=r.data;
  const info=new Map(ALL.map(w=>[w[0],w]));
  box.innerHTML='<div class="eyebrow">Foydalanuvchi</div><h2>'+esc(d.username)+'</h2>'+
    '<p class="adm-facts"><span><b>'+d.learned+'</b> o\'rganilgan</span><span><b>'+d.started+'</b> boshlangan</span><span>Ro\'yxatdan o\'tgan: <b>'+esc(fmtDate(d.created_at))+'</b></span></p>'+
    '<ul class="words">'+(d.words.length?d.words.slice(0,300).map(w=>{const x=info.get(w.word);return '<li><span><b>'+esc(w.word)+'</b>'+(x?'<em>'+esc(x[2].replace(/[.]$/,""))+'</em>':'')+'</span>'+dots(w.level)+'</li>'}).join(""):'<li><span class="meta">Hali so\'z boshlanmagan.</span></li>')+'</ul>'+
    (d.words.length>300?'<p class="meta">Eng so\'nggi 300 ta so\'z ko\'rsatildi (jami '+d.words.length+').</p>':'')+
    '<div class="adm-tools"><form class="row2" id="passForm"><div class="field" style="flex:1 1 180px"><label class="lbl" for="newPass">Yangi parol</label><input type="text" id="newPass" autocomplete="off" maxlength="100"></div><button class="btn" type="submit">Parolni almashtirish</button></form>'+
    '<p class="fb" id="admMsg" aria-live="polite"></p>'+
    '<div><button type="button" class="btn danger" id="delBtn">Foydalanuvchini o\'chirish</button></div></div>';
}
$("#adminDetail").addEventListener("submit",async e=>{
  if(e.target.id!=="passForm")return;
  e.preventDefault();
  const msg=$("#admMsg"),p=$("#newPass").value;
  if(p.length<6){msg.className="fb bad";msg.textContent="Parol kamida 6 ta belgidan iborat bo'lsin.";return}
  const r=await api("admin","POST",{action:"setpass",username:adminSel,password:p});
  msg.className="fb "+(r.ok?"good":"bad");
  msg.textContent=r.ok?"Parol almashtirildi.":(r.data.error||"Xatolik yuz berdi.");
  if(r.ok)$("#newPass").value="";
});
$("#adminDetail").addEventListener("click",async e=>{
  const cp=e.target.closest("[data-copy]");
  if(cp){
    const t=$("#"+cp.dataset.copy).textContent;
    try{await navigator.clipboard.writeText(t);cp.textContent="Nusxalandi"}
    catch(err){const rg=document.createRange();rg.selectNodeContents($("#"+cp.dataset.copy));const sel=getSelection();sel.removeAllRanges();sel.addRange(rg);cp.textContent="Belgilandi, nusxalang"}
    return;
  }
  if(e.target.id!=="delBtn")return;
  const b=e.target;
  if(!confirmDel){confirmDel=true;b.textContent="“"+adminSel+"” va uning natijalarini o'chirish uchun yana bosing";return}
  const r=await api("admin","POST",{action:"delete",username:adminSel});
  confirmDel=false;
  if(r.ok){adminSel=null;await loadAdmin();loadAdminDetail()}
  else{const m=$("#admMsg");m.className="fb bad";m.textContent=r.data.error||"O'chirib bo'lmadi.";b.textContent="Foydalanuvchini o'chirish"}
});

/* ---------- yo'naltirish ---------- */
const VIEWS=["auth","home","practice","words","board","progress","admin"];
const ALLOWED={user:["home","practice","words","board","progress"],admin:["admin","board","words"]};
let lastView=null;
function go(v){if(location.hash.slice(1)===v)route();else location.hash=v}
function route(){
  let v=(location.hash||"#home").slice(1);
  if(!VIEWS.includes(v))v="home";
  if(!me){if(v!=="auth"){location.hash="auth";return}}
  else{const ok=ALLOWED[me.role];if(!ok.includes(v)){location.hash=ok[0];return}}
  clearInterval(boardT);clearInterval(adminT);
  VIEWS.forEach(x=>{$("#v-"+x).hidden=x!==v});
  $$("[data-nav]").forEach(a=>{if(a.dataset.nav===v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  if(v!==lastView)replay($("#v-"+v),"view-in");
  if(v==="auth"){$("#authErr").textContent="";setTimeout(()=>$("#authUser").focus({preventScroll:true}),0)}
  if(v==="home"){animIn=v!==lastView;renderHome()}
  if(v==="practice"){if(!S||S.pack.id!==P.pack)startSession();else{syncControls();renderStage(false)}}
  if(v==="words")renderWords(v!==lastView);
  if(v==="progress"){confirmReset=false;$("#resetBtn").textContent="Natijalarni tozalash";renderProgress()}
  if(v==="board"){loadBoard();boardT=setInterval(()=>{if(!document.hidden)loadBoard()},10000)}
  if(v==="admin"){loadAdmin();loadAdminDetail();adminT=setInterval(()=>{if(!document.hidden)loadAdmin()},10000)}
  lastView=v;
}
window.addEventListener("hashchange",route);
boot().then(()=>{
  if(!me){go("auth");return}
  route();
});
