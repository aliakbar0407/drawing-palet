/* ===== Chat tim, komentar drawing, tag & notifikasi ===== */
const TM={members:[],notifs:[],msgs:[],ctx:null,view:'',tok:0,ch:null,timer:0,picked:new Map(),chatNew:0,draft:{},uid:null,err:''};
const tmEl=id=>document.getElementById(id);
const tmWhen=s=>{const d=new Date(s);if(isNaN(d))return'';const t=d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});return d.toDateString()==new Date().toDateString()?t:d.toLocaleDateString('id-ID',{day:'numeric',month:'short'})+' '+t};
const tmErr=e=>{const m=String((e&&e.message)||e||'');return /could not find|does not exist|schema cache/i.test(m)?'Fitur chat belum aktif. Jalankan supabase-chat.sql di Supabase (SQL Editor).':errTxt(e)};
const tmSeenKey=()=>'palet-chatseen-'+(ME?ME.id:'x');
/* drawing yang sedang terbuka (null jika belum disimpan) */
const tmDocId=()=>RO?(VM&&VM.id)||null:curId;

function teamStart(){
 if(!SB||!ME||TM.uid===ME.id)return;teamStop();TM.uid=ME.id;
 tmLoadMembers();tmRefresh();
 try{TM.ch=SB.channel('tim-'+ME.id)
  .on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.'+ME.id},p=>{tmAlert(p.new);tmRefresh()})
  .on('postgres_changes',{event:'*',schema:'public',table:'messages'},()=>tmRefresh())
  .subscribe()}catch(e){console.warn(e)}
 TM.timer=setInterval(()=>{if(!document.hidden)tmRefresh()},30000)}
function teamStop(){clearInterval(TM.timer);if(TM.ch&&SB){try{SB.removeChannel(TM.ch)}catch(e){}}
 Object.assign(TM,{members:[],notifs:[],msgs:[],ch:null,chatNew:0,draft:{},uid:null,err:''});TM.picked.clear();tmHide();tmBadges()}

async function tmLoadMembers(){const r=await SB.rpc('team_members');if(!r.error){TM.members=r.data||[];if(TM.view=='msg')tmRenderMsgs()}}
async function tmRefresh(){
 if(!SB||!ME)return;const uid=ME.id;
 let seen=null;try{seen=localStorage.getItem(tmSeenKey())}catch(e){}
 if(!seen){seen=new Date().toISOString();try{localStorage.setItem(tmSeenKey(),seen)}catch(e){}}
 const [n,c]=await Promise.all([
  SB.from('notifications').select('*').order('created_at',{ascending:false}).limit(60),
  SB.from('messages').select('id',{count:'exact',head:true}).is('drawing_id',null).neq('author_id',uid).gt('created_at',seen)]);
 if(!ME||ME.id!==uid)return;
 TM.err=n.error?tmErr(n.error):'';
 if(!n.error)TM.notifs=n.data||[];
 if(!c.error)TM.chatNew=c.count||0;
 if(TM.view=='notif')tmRenderNotif();
 if(TM.view=='msg')await tmLoadMsgs();
 tmBadges()}

/* --- angka merah & tombol --- */
const tmCount=k=>k=='chat'?TM.chatNew:TM.notifs.filter(x=>!x.read).length;
const tmBadge=k=>{const n=tmCount(k);return `<i class="tb" data-tb="${k}"${n?'':' hidden'}>${n>99?'99+':n}</i>`};
function tmBadges(){document.querySelectorAll('[data-tb]').forEach(e=>{const n=tmCount(e.dataset.tb);e.textContent=n>99?'99+':n;e.hidden=!n})}
const tmPill=(fn,k,col,path,label)=>`<button type="button" class="kick mob" onclick="${fn}()"><span class="ti" style="background:${col}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span><span>${label}</span>${tmBadge(k)}</button>`;
const tmHomeBtns=()=>tmPill('openChat','chat','#8ecae6','<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5z"/>','Chat Tim')
 +tmPill('openNotif','notif','#b7d968','<path d="M6 9a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21h4"/>','Notifikasi');
const tmBarBtns=()=>(tmDocId()?`<button class="s" onclick="openComments()">💬 Komentar</button>`:'')+`<button class="s" onclick="openNotif()" aria-label="Notifikasi">🔔 ${tmBadge('notif')}</button>`;

/* --- panel --- */
function tmShow(view,title){
 const p=tmEl('tm');const was=p.classList.contains('on');TM.view=view;p.classList.add('on');tmEl('tmTitle').textContent=title;
 tmEl('tmForm').hidden=view!='msg';tmEl('tmSug').innerHTML='';
 if(!was)history.pushState({n:document.body.dataset.screen,tm:1},'')}
function tmHide(){const p=tmEl('tm');if(!p)return;if(TM.view=='msg')TM.draft[TM.ctx||'chat']=tmEl('tmIn').value;p.classList.remove('on');TM.view='';TM.tok++}
function closeTeam(){if(history.state&&history.state.tm)history.back();else tmHide()}
addEventListener('popstate',()=>tmHide());
addEventListener('keydown',e=>{if(e.key=='Escape'&&TM.view)closeTeam()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&TM.uid)tmRefresh()});

function openChat(){tmOpenMsgs(null,'Chat Tim')}
function openComments(){const id=tmDocId();if(id)tmOpenMsgs(id,'Komentar: '+((VM&&VM.name)||(S&&S.cust)||'drawing'))}
function tmOpenMsgs(ctx,title){
 if(TM.view=='msg')TM.draft[TM.ctx||'chat']=tmEl('tmIn').value;
 TM.ctx=ctx;TM.msgs=[];tmShow('msg',title);tmEl('tmIn').value=TM.draft[ctx||'chat']||'';
 tmEl('tmList').innerHTML='<p class="empty">Memuat…</p>';tmEl('tmNote').textContent='';
 tmLoadMembers();tmLoadMsgs(true)}
async function tmLoadMsgs(first){
 const tok=++TM.tok,ctx=TM.ctx;
 let q=SB.from('messages').select('*').order('created_at',{ascending:false}).limit(100);
 q=ctx?q.eq('drawing_id',ctx):q.is('drawing_id',null);
 const r=await q;if(tok!==TM.tok||TM.view!='msg')return;
 if(r.error){tmEl('tmList').innerHTML=`<p class="err">${esc(tmErr(r.error))}</p>`;return}
 const L=tmEl('tmList'),bottom=first||L.scrollHeight-L.scrollTop-L.clientHeight<60;
 TM.msgs=(r.data||[]).reverse();tmRenderMsgs();if(bottom)L.scrollTop=L.scrollHeight;
 if(!ctx&&TM.msgs.length){try{localStorage.setItem(tmSeenKey(),TM.msgs[TM.msgs.length-1].created_at)}catch(e){}TM.chatNew=0}
 /* notifikasi di percakapan yang sedang dibaca dianggap terbaca */
 const ids=TM.notifs.filter(n=>!n.read&&(n.drawing_id||null)===ctx).map(n=>n.id);
 if(ids.length)tmMarkRead(ids);tmBadges()}

const tmAvatar=(id,name)=>{const m=TM.members.find(x=>x.id==id),a=m&&m.avatar;
 return a&&/^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(a)?`<span class="av sm" style="background-image:url('${a}')"></span>`:`<span class="av sm">${esc(String(name||'?').charAt(0).toUpperCase())}</span>`};
const tmRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
/* cari @Nama di teks; nama terpanjang dulu supaya "Budi Santoso" tidak terbaca "Budi" */
function tmScan(text){const list=TM.members.map(m=>({k:m.name,id:m.id})).concat({k:'semua',id:'*'}).sort((a,b)=>b.k.length-a.k.length);
 const ids=new Set();if(!list.length)return{ids,re:null};
 const re=new RegExp('@('+list.map(x=>tmRe(x.k)).join('|')+')(?![\\p{L}\\p{N}_])','giu');
 for(const h of text.matchAll(re)){const k=h[1].toLowerCase(),same=list.filter(x=>x.k.toLowerCase()==k),picked=same.find(x=>TM.picked.has(x.id));
  (picked?[picked]:same).forEach(x=>x.id=='*'?TM.members.forEach(m=>ids.add(m.id)):ids.add(x.id))}
 return{ids,re}}
const tmBody=t=>{const {re}=tmScan('');return re?esc(t).replace(new RegExp('@('+TM.members.map(m=>m.name).concat('semua').sort((a,b)=>b.length-a.length).map(n=>tmRe(esc(n))).join('|')+')(?![\\p{L}\\p{N}_])','giu'),'<b class="at">$&</b>'):esc(t)};
function tmRenderMsgs(){
 if(TM.view!='msg')return;
 tmEl('tmList').innerHTML=TM.msgs.length?TM.msgs.map(m=>{const me=m.author_id==ME.id;
  return `<div class="tmm${me?' me':''}">${tmAvatar(m.author_id,m.author_name)}<div class="bb"><b>${esc(m.author_name)}</b> <small>${tmWhen(m.created_at)}</small><p>${tmBody(m.body)}</p>${me?`<button onclick="tmDel('${m.id}')">Hapus</button>`:`<button data-reply="${esc(m.author_id)}" onclick="tmReply(this.dataset.reply)">Balas</button>`}</div></div>`}).join('')
  :`<p class="empty">${TM.ctx?'Belum ada komentar. Tulis yang pertama.':'Belum ada pesan. Sapa tim kamu.'}</p>`}

/* --- mengetik & tag --- */
function tmInsert(id,name){const i=tmEl('tmIn'),p=i.selectionStart??i.value.length;
 let a=i.value.slice(0,p);const b=i.value.slice(p),m=a.match(/@[^@\n]{0,30}$/);
 if(m&&TM.typing)a=a.slice(0,m.index);else if(a&&!/\s$/.test(a))a+=' ';
 a+='@'+name+' ';i.value=a+b;TM.picked.set(id,name);TM.typing=false;tmEl('tmSug').innerHTML='';i.focus();i.setSelectionRange(a.length,a.length)}
function tmReply(id){const m=TM.members.find(x=>x.id==id);if(m){TM.typing=false;tmInsert(m.id,m.name)}}
function tmSuggest(all){
 const i=tmEl('tmIn'),m=i.value.slice(0,i.selectionStart).match(/(?:^|\s)@([^@\n]{0,30})$/);
 TM.typing=!!m;const box=tmEl('tmSug');
 if(!m&&!all){box.innerHTML='';return}
 const q=m?m[1].toLowerCase():'';
 const list=TM.members.filter(x=>x.id!=ME.id).concat({id:'*',name:'semua',jabatan:'Seluruh tim'}).filter(x=>x.name.toLowerCase().startsWith(q));
 box.innerHTML=list.slice(0,30).map(x=>`<button type="button" data-id="${esc(x.id)}">@${esc(x.name)}${x.jabatan?` <small>${esc(x.jabatan)}</small>`:''}</button>`).join('');
 box.querySelectorAll('button').forEach(b=>b.onclick=()=>{const x=list.find(v=>v.id==b.dataset.id);tmInsert(x.id,x.name)})}
async function tmSend(){
 const i=tmEl('tmIn'),btn=tmEl('tmSend'),body=i.value.trim(),ctx=TM.ctx,note=tmEl('tmNote');
 if(!body||btn.disabled)return;btn.disabled=true;note.textContent='';
 try{if(!TM.members.length)await tmLoadMembers();
  const mentions=[...tmScan(body).ids].filter(x=>x!=ME.id);
  const r=await SB.from('messages').insert({drawing_id:ctx,body,mentions});if(r.error)throw r.error;
  i.value='';TM.draft[ctx||'chat']='';TM.picked.clear();tmEl('tmSug').innerHTML='';
  await tmLoadMsgs(true);tmRefresh()
 }catch(e){note.textContent='Gagal mengirim: '+tmErr(e)}
 btn.disabled=false}
async function tmDel(id){if(!confirm('Hapus pesan ini?'))return;const r=await SB.from('messages').delete().eq('id',id);
 if(r.error)tmEl('tmNote').textContent=tmErr(r.error);else{tmLoadMsgs();tmRefresh()}}

/* --- notifikasi --- */
const TM_TXT={tanya:'bertanya kepadamu',panggil:'memanggil kamu',komentar:'mengomentari drawing kamu',jawaban:'menjawab pertanyaanmu'};
function openNotif(){tmShow('notif','Notifikasi');tmRenderNotif();tmRefresh()}
function tmRenderNotif(){
 if(TM.view!='notif')return;
 const ask=window.Notification&&Notification.permission=='default';
 tmEl('tmList').innerHTML=(TM.err?`<p class="err">${esc(TM.err)}</p>`:'')
  +(ask?'<button class="s" onclick="tmAllow()">Aktifkan notifikasi di perangkat ini</button>':'')
  +(TM.notifs.some(n=>!n.read)?'<button class="s" onclick="tmReadAll()">Tandai semua terbaca</button>':'')
  +(TM.notifs.length?TM.notifs.map(n=>`<button class="tmn${n.read?'':' new'}" onclick="tmOpenNotif('${n.id}')"><b>${esc(n.actor_name)}</b> ${TM_TXT[n.type]||''} <small>${n.drawing_id?'di komentar drawing':'di Chat Tim'} · ${tmWhen(n.created_at)}</small><span>${esc(n.excerpt)}</span>${n.type=='tanya'?`<em class="${n.answered?'ok':''}">${n.answered?'✓ Sudah dijawab':'Perlu jawaban'}</em>`:''}</button>`).join(''):TM.err?'':'<p class="empty">Belum ada notifikasi.</p>')}
async function tmMarkRead(ids){TM.notifs.forEach(n=>{if(ids.includes(n.id))n.read=true});tmBadges();await SB.from('notifications').update({read:true}).in('id',ids)}
async function tmReadAll(){await tmMarkRead(TM.notifs.filter(n=>!n.read).map(n=>n.id));tmRenderNotif()}
async function tmOpenNotif(id){
 const n=TM.notifs.find(x=>x.id==id);if(!n)return;if(!n.read)tmMarkRead([id]);
 if(!n.drawing_id){openChat();return}
 const same=document.body.dataset.screen=='editor'&&tmDocId()==n.drawing_id;
 if(!same){
  const r=await SB.from('drawings').select('id,owner_id,owner_name,name,data,created_at,updated_at').eq('id',n.drawing_id).maybeSingle();
  if(r.error||!r.data){tmEl('tmList').insertAdjacentHTML('afterbegin','<p class="err">Drawing tidak bisa dibuka (mungkin sudah dihapus).</p>');return}
  if(document.body.dataset.screen=='editor'&&!RO&&!curId&&!confirm('Gambar yang belum disimpan bisa tertimpa. Lanjut membuka drawing lain?'))return;
  tmHide();if(history.state&&history.state.tm)history.replaceState({n:history.state.n},'');
  openRow(r.data)}
 openComments()}
async function tmAllow(){try{await Notification.requestPermission()}catch(e){}tmRenderNotif()}
function tmAlert(n){
 const text=`${n.actor_name} ${TM_TXT[n.type]||''}`;
 if(!document.hidden){const t=tmEl('tmToast');t.textContent='🔔 '+text;t.classList.add('on');clearTimeout(tmAlert.t);tmAlert.t=setTimeout(()=>t.classList.remove('on'),5000);return}
 if(window.Notification&&Notification.permission=='granted'&&navigator.serviceWorker)
  navigator.serviceWorker.ready.then(r=>r.showNotification(text,{body:n.excerpt,icon:'icon-192.png',tag:n.id})).catch(()=>{})}
