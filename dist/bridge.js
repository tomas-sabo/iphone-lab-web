const REPO='tomas-sabo/bridge',PREFIX='operator/requests';
const SOURCES=[['architekt','Architekt'],['tinder','Tinder'],['rafi','Rafi'],['robota','Robota'],['whatsapp','WhatsApp'],['instagram','Instagram'],['inactive','Neaktívni']];
const VPN_BASE='https://tomass-macbook-pro.tail0f292f.ts.net';
const API=VPN_BASE+'/api';
let vpnSnapshot=null;
const VPN_PAIRING_KEY='iphone-lab-vpn-pairing-v1';
const $=id=>document.getElementById(id);
let token='',items=[],working=false,backgroundRefresh=null,operatorPointerBusy=false;
const decisionMessages=new Map();
let inactiveRequestIds=new Set(),operatorIndexSnapshot=null;
let appBadgeConfirmed=false,appBadgeValue=null,appBadgeQueue=Promise.resolve();
const NO_ACTION_REFRESH_PATH='/contents/operator/tinder-no-action-refresh.json',NO_ACTION_PENDING_KEY='iphone-lab-no-action-refresh-v1';
let noActionRefreshBusy=false,noActionRefreshPending=null,noActionRefreshMessage='',noActionRefreshChecked=0;
try{noActionRefreshPending=JSON.parse(localStorage.getItem(NO_ACTION_PENDING_KEY)||'null')}catch{}
let noActionTimeElements=[],noActionChats=[],incomingScannedAt=null,noActionVisible=100,bridgeHealthText='';
let inactiveTimeElements=[],inactiveSendingProgress=null;
let inactiveChats=[],inactiveStatus='Pripoj bridge na načítanie neaktívnych chatov.',progressUpdatedAt=null;
let whatsappControl=null,whatsappSaving=false,whatsappPending=false,whatsappDesired=null,whatsappControlError='',whatsappPendingUntil=0;
let whatsappNames=[],whatsappUnassigned=[],whatsappManual=[],whatsappListStatus='Pripoj bridge na načítanie kontaktov.';
let instagramTimeElements=[];
let instagramContacts=[],instagramControl=null,instagramSaving=false,instagramPending=false,instagramDesired=null,instagramControlError='',instagramPendingUntil=0;
const REQUEST_DRAFTS_KEY='iphone-lab-request-drafts-v1';
function storedRequestDrafts(){try{const value=JSON.parse(localStorage.getItem(REQUEST_DRAFTS_KEY)||'[]');return Array.isArray(value)?value.filter(row=>Array.isArray(row)&&typeof row[0]==='string'&&typeof row[1]==='string'&&row[1].length<=3000):[]}catch{return []}}
const drafts=new Map(storedRequestDrafts()),groupOpen=new Map();
function saveRequestDrafts(){try{if(drafts.size)localStorage.setItem(REQUEST_DRAFTS_KEY,JSON.stringify([...drafts]));else localStorage.removeItem(REQUEST_DRAFTS_KEY)}catch{}}
function editingPanel(){const active=document.activeElement;return Boolean(operatorPointerBusy||active&&(active.tagName==='TEXTAREA'||active.isContentEditable)||$('conversation-dialog').open||$('manual-dialog').open)}
let renderDeferred=false;
function flushDeferredRender(){if(renderDeferred&&!editingPanel())render()}
document.addEventListener('pointerdown',event=>{if(event.target?.closest?.('button,a,summary'))operatorPointerBusy=true},true);
document.addEventListener('click',()=>{operatorPointerBusy=false;setTimeout(flushDeferredRender,0)});
document.addEventListener('pointerup',()=>setTimeout(()=>{operatorPointerBusy=false;flushDeferredRender()},400));
document.addEventListener('pointercancel',()=>{operatorPointerBusy=false;setTimeout(flushDeferredRender,0)});
// Never replace a button between textarea blur and its subsequent tap/click.
document.addEventListener('focusout',event=>{if(event.relatedTarget?.closest?.('button,a,summary')||operatorPointerBusy)return;setTimeout(flushDeferredRender,0)});
for(const id of ['conversation-dialog','manual-dialog'])$(id).addEventListener?.('close',flushDeferredRender);

let lastApiCall=0,lastRefresh=0;
let refreshController=null;
const REFRESH_TIMEOUT_MS=45000;
let embeddedInactive=null;
const RATE_KEY='iphone-lab-github-pause-until';
function readPause(){if(typeof VPN_BASE!=='undefined')return 0;try{const value=Number(localStorage.getItem(RATE_KEY))||0,now=Date.now();if(value<=now||value>now+7200000){localStorage.removeItem(RATE_KEY);return 0}return value}catch{return 0}}
function pauseUntil(t){try{const now=Date.now();localStorage.setItem(RATE_KEY,String(Math.max(now+1000,Math.min(Number(t)||now+60000,now+7200000))))}catch{}}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const PAIRING_KEY='iphone-lab-bridge-pairing-v1';
function forgetPairing(){vpnSnapshot=null;try{localStorage.setItem(VPN_PAIRING_KEY,'off')}catch{};embeddedInactive=null;appBadgeConfirmed=false;appBadgeValue=null;whatsappControl=null;whatsappPending=false;whatsappSaving=false;whatsappDesired=null;whatsappPendingUntil=0;whatsappControlError='';whatsappWatch++;decisionMessages.clear();operatorIndexSnapshot=null;noActionRefreshPending=null;noActionRefreshMessage='';try{localStorage.removeItem(NO_ACTION_PENDING_KEY)}catch{};inactiveRequestIds.clear();noActionChats=[];incomingScannedAt=null;bridgeHealthText='';instagramContacts=[];instagramControl=null;instagramPending=false;instagramDesired=null;instagramPendingUntil=0;instagramControlError='';drafts.clear();saveRequestDrafts();try{localStorage.removeItem(PAIRING_KEY)}catch{}}
function savedPairing(){try{const state=localStorage.getItem(VPN_PAIRING_KEY);return state==='off'?'':(localStorage.getItem(PAIRING_KEY)||'vpn')}catch{return 'vpn'}}
function rememberPairing(){try{localStorage.setItem(VPN_PAIRING_KEY,'on');return true}catch{return false}}
function connected(){ $('connect').hidden=true;$('disconnect').hidden=false; }

const encoder=new TextEncoder();
export function canonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'}
export async function hash(v){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(canonical(v))))).map(v=>v.toString(16).padStart(2,'0')).join('')}
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export async function validate(record,id){const r=record?.request;if(record?.schema_version!==1||!r||!UUID.test(r.id)||r.id!==id||!SOURCES.some(([source])=>source===r.source))throw Error('Neplatná požiadavka.');if(r.chat_url!==undefined){if(!['tinder','rafi','inactive'].includes(r.source))throw Error('Neplatný zdroj odkazu.');validateTinderChatUrl(r.chat_url)}for(const [k,n] of [['title',160],['body',6000],['proposed_action',3000],['context_ref',200]])if(typeof r[k]!=='string'||!r[k].trim()||r[k].length>n)throw Error('Neplatný obsah požiadavky.');const created=Date.parse(r.created_at),expires=Date.parse(r.expires_at);if(!Number.isFinite(created)||!Number.isFinite(expires)||created>=expires||expires-created>7*86400000||!/^[a-f0-9]{64}$/.test(r.context_sha256)||await hash(r)!==record.request_digest)throw Error('Kontrola požiadavky zlyhala.');if(r.kind==='work_file'){const f=r.file_change;if(!f||!['write','delete'].includes(f.operation)||typeof f.path!=='string'||!f.path.startsWith('/')||f.path.length>2000||!['before_sha256','after_sha256'].every(k=>f[k]===null||/^[a-f0-9]{64}$/.test(f[k]))||f.operation==='write'&&!f.after_sha256||f.operation==='delete'&&(!f.before_sha256||f.after_sha256!==null)||await hash(f)!==r.context_sha256)throw Error('Neplatný rozsah zmeny súboru.')}const d=record.decision;if(d!==null){if(!d||!['approved','rejected','commented'].includes(d.outcome)||d.operator!=='Tomy'||d.request_digest!==record.request_digest||!Number.isFinite(Date.parse(d.decided_at))||Date.parse(d.decided_at)<created||Date.parse(d.decided_at)>expires)throw Error('Neplatné rozhodnutie.');if(d.outcome==='commented'&&(typeof d.comment!=='string'||!d.comment.trim()||d.comment.length>3000))throw Error('Neplatné vyjadrenie.');if(r.kind==='work_file'&&d.outcome==='approved'&&!['once','always'].includes(d.permission))throw Error('Chýba rozsah povolenia.');if(d.permission&&(r.kind!=='work_file'||d.outcome!=='approved'))throw Error('Neplatný rozsah povolenia.');if(d.revoked_at&&(d.permission!=='always'||!Number.isFinite(Date.parse(d.revoked_at))||Date.parse(d.revoked_at)<Date.parse(d.decided_at)))throw Error('Neplatné odvolanie povolenia.')}return record}
function encode(v){let b='';for(const byte of encoder.encode(JSON.stringify(v)))b+=String.fromCharCode(byte);return btoa(b)}
function decode(v){return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(v.replace(/\s/g,'')),c=>c.charCodeAt(0))))}
async function vpnFetch(path,options={}){
 const response=await fetch(VPN_BASE+path,{...options,credentials:'omit',redirect:'error',cache:'no-store',headers:{'X-Dashboard-Client':'1',...(options.body?{'Content-Type':'application/json'}:{})},signal:refreshController?.signal||AbortSignal.timeout(15000)});
 if(!response.ok){
  const error=Error(response.status===401?'VPN nepotvrdila tvoje zariadenie. Zapni Tailscale s rovnakým účtom ako na MacBooku.':response.status===409?'Údaj sa medzitým zmenil. Obnov Dashboard a skús znova.':`VPN bridge nie je dostupný (HTTP ${response.status}).`);error.status=response.status;throw error;
 }
 return response.json();
}
async function api(path,options={}){
 if(refreshController?.signal.aborted)throw Error('Obnovenie bolo prerušené. Zopakuj synchronizáciu.');
 const method=options.method||'GET';
 if(method==='GET'&&vpnSnapshot&&path.startsWith('/contents/')){
  const key=path.slice('/contents/'.length).split('?')[0];
  const value=vpnSnapshot.files[key]??vpnSnapshot.directories[key];
  if(value!==undefined)return structuredClone(value);
 }
 const clean={...options};delete clean.authProbe;
 try{return await vpnFetch('/api'+path,clean)}catch(error){
  if(error instanceof TypeError)throw Error('Spojenie s MacBookom cez VPN zlyhalo. Zapni Tailscale a skús synchronizáciu znova. Uložené údaje zostali zachované.');
  throw error;
 }finally{if(method!=='GET')vpnSnapshot=null}
}
async function loadVpnSnapshot(){
 const value=await vpnFetch('/snapshot');
 if(value?.schema_version!==1||value.transport!=='vpn'||!value.files||!value.directories)throw Error('Neplatný VPN snapshot.');
 vpnSnapshot=value;
}

function message(text){$('bridge-status').textContent=text}
function element(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e}
export function validateTinderChatUrl(value){if(typeof value!=='string'||value.length>320)throw Error('Neplatný odkaz na chat.');const u=new URL(value);if(u.protocol!=='https:'||u.hostname!=='tinder.com'||u.username||u.password||u.port||u.search||u.hash||!/^\/app\/messages\/[A-Za-z0-9_-]{3,160}$/.test(u.pathname))throw Error('Neplatný odkaz na chat.');return u.href}
async function copyDraft(draft){if(typeof draft!=='string'||!draft.trim()||draft.length>1500)throw Error('Návrh nie je aktuálny.');try{await navigator.clipboard.writeText(draft);message('Návrh je skopírovaný. Vlož ho do Tinderu a odoslanie potvrď manuálne.')}catch{message('Návrh sa nepodarilo skopírovať. Skopíruj ho z karty ručne.')}}
function inactiveRequestChatLink(item){
 const request=item.record.request;
 if(request.source!=='inactive')return null;
 if(item.open_url||request.chat_url)return validateTinderChatUrl(item.open_url||request.chat_url);
 // Legacy reactivation records explicitly store their link in a Chat: line.
 // Read this exact URL for navigation only; never infer identity from a name.
 const links=request.body.split(/\r?\n/).filter(line=>line.startsWith('Chat: ')).map(line=>line.slice(6).trim());
 if(links.length!==1)return null;
 try{return validateTinderChatUrl(links[0])}catch{return null}
}
function appendTinderActions(parent,url,draft=null){url=validateTinderChatUrl(url);const link=element('a','Otvoriť chat v Tinderi','tinder-chat-open');link.href=url;link.target='_blank';link.rel='noopener noreferrer';parent.append(link);if(draft){const copy=element('button','Skopírovať návrh','secondary tinder-draft-copy');copy.type='button';copy.onclick=()=>copyDraft(draft);parent.append(copy)}}
export function manualContactNames(manual,index){return [...new Set([...manual,...index.map(c=>c.name)])]}
function pendingOperatorItem(item,now=Date.now()){const r=item.record.request;return item.record.decision===null&&now>=Date.parse(r.created_at)&&now<Date.parse(r.expires_at)}
function operatorItems(){const byId=new Map();for(const item of items){const r=item.record.request;if(inactiveRequestIds.has(r.id)||!isInstagramOperatorQuestion(r)||r.source==='inactive'&&!pendingOperatorItem(item))continue;const old=byId.get(r.id);if(!old||!old.record.decision)byId.set(r.id,item)}return [...byId.values()].sort((a,b)=>Number(pendingOperatorItem(b))-Number(pendingOperatorItem(a))||Date.parse(b.record.request.created_at)-Date.parse(a.record.request.created_at))}
function pendingDraftItems(){return operatorItems().filter(item=>pendingOperatorItem(item)&&(drafts.get(item.record.request.id)||'').trim())}
let renderedPendingIds=new Set();
function syncAppBadge(count){
 if(!appBadgeConfirmed||!Number.isSafeInteger(count)||count<0||count===appBadgeValue)return;
 appBadgeValue=count;
 appBadgeQueue=appBadgeQueue.catch(()=>{}).then(async()=>{
  if(count===0){if(navigator.clearAppBadge)await navigator.clearAppBadge();else if(navigator.setAppBadge)await navigator.setAppBadge(0)}
  else if(navigator.setAppBadge)await navigator.setAppBadge(count);
 }).catch(()=>{appBadgeValue=null});
}
function syncBadge(){const count=pendingDraftItems().length;$('sync-count').textContent=String(count);$('sync-count').hidden=!count}
function rememberNoActionRefresh(command){noActionRefreshPending=command;try{if(command)localStorage.setItem(NO_ACTION_PENDING_KEY,JSON.stringify(command));else localStorage.removeItem(NO_ACTION_PENDING_KEY)}catch{}}
function validateNoActionRefreshDocument(data){
 if(!data||data.schema_version!==1)throw Error('Neplatný stav obnovenia chatov.');
 const r=data.request;
 if(r){const grouped=r.scope!==undefined,ids=grouped?r.match_ids:r.case_ids,max=grouped?1000:10,pattern=grouped?/^[A-Za-z0-9_-]{3,160}$/:/^case-[a-f0-9]{24}$/;
 if(!UUID.test(r.id)||r.operator!=='Tomy'||grouped&&!['active','inactive'].includes(r.scope)||!Array.isArray(ids)||!ids.length||ids.length>max||new Set(ids).size!==ids.length||ids.some(k=>!pattern.test(k))||!Number.isFinite(Date.parse(r.created_at))||!Number.isFinite(Date.parse(r.expires_at))||Date.parse(r.expires_at)<=Date.parse(r.created_at)||Date.parse(r.expires_at)-Date.parse(r.created_at)>(grouped?86400000:600000))throw Error('Neplatný príkaz obnovenia chatov.');} 
 if(data.status&&(!['idle','queued','processing','processed','expired','invalid'].includes(data.status.state)||data.status.request_id!==r?.id))throw Error('Neplatné potvrdenie obnovenia chatov.');
 return data;
}
function applyNoActionRefresh(data){
 const request=data.request,status=data.status;
 if(request&&status?.request_id===request.id&&status.state==='processed'){
  rememberNoActionRefresh(null);const count=Number.isSafeInteger(status.prepared)?status.prepared:0;
  noActionRefreshMessage=`Mac spracoval obnovenie: ${count} nových príprav${Number.isSafeInteger(status.completed)?' z '+status.completed+' kontaktov':''}. Priebeh sleduj v Priebeh chatov; medzi aktívne sa presunú po úspešnom odoslaní.`;
 }else if(request&&Date.parse(request.expires_at)>Date.now()&&!['invalid','expired'].includes(status?.state)){
  rememberNoActionRefresh(request);noActionRefreshMessage=status?.state==='processing'?`Príprava dávky: ${status.completed||0} / ${status.total||request.match_ids?.length||0}. Hotové návrhy sleduj v Priebeh chatov.`:'Obnovenie čaká na Mac. Potom ho uvidíš v Priebeh chatov. Správa ešte nie je odoslaná.';
 }else{rememberNoActionRefresh(null);noActionRefreshMessage='Príkaz už nie je aktívny. Over Priebeh chatov pred ďalším obnovením.'}
}
async function loadNoActionRefresh(){
 if(!token||noActionRefreshBusy||!noActionRefreshPending||Date.now()-noActionRefreshChecked<60000)return;
 noActionRefreshChecked=Date.now();
 try{const file=await api(NO_ACTION_REFRESH_PATH+'?ref=main');applyNoActionRefresh(validateNoActionRefreshDocument(decode(file.content)))}
 catch(e){noActionRefreshMessage='Potvrdenie obnovenia sa nepodarilo načítať. Synchronizuj znova; príkaz sa automaticky neopakuje.';if(noActionRefreshPending&&Date.parse(noActionRefreshPending.expires_at)<=Date.now())rememberNoActionRefresh(null)}
}
async function requestNoActionRefresh(caseIds){
 if(!token||working||noActionRefreshBusy||noActionRefreshPending)return;
 if(!caseIds.length||caseIds.length>10||caseIds.some(id=>!/^case-[a-f0-9]{24}$/.test(id)||!noActionChats.some(c=>c.case_id===id)))return;
 noActionRefreshBusy=true;renderNoAction();let submitted=false;
 try{
  let file=null,data={schema_version:1,request:null,status:null};
  try{file=await api(NO_ACTION_REFRESH_PATH+'?ref=main');data=validateNoActionRefreshDocument(decode(file.content))}catch(e){if(e.status!==404)throw e}
  if(data.request&&Date.parse(data.request.expires_at)>Date.now()&&!['processed','invalid','expired'].includes(data.status?.state)){applyNoActionRefresh(data);return}
  const created=Date.now(),command={id:crypto.randomUUID(),operator:'Tomy',case_ids:caseIds,created_at:new Date(created).toISOString(),expires_at:new Date(created+600000).toISOString()};
  rememberNoActionRefresh(command);submitted=true;
  const document={schema_version:1,request:command,status:null};
  await api(NO_ACTION_REFRESH_PATH,{method:'PUT',body:JSON.stringify({branch:'main',...(file?{sha:file.sha}:{}),message:'Request contextual no-action chat refresh',content:encode(document)})});
  noActionRefreshChecked=0;noActionRefreshMessage='Požiadavka odoslaná na Mac. Prípravu a odoslanie sleduj v Priebeh chatov.';
 }catch(e){noActionRefreshMessage=submitted?'Doručenie príkazu sa nepodarilo potvrdiť. Použi synchronizáciu; príkaz sa nebude automaticky posielať znova.':e.message||'Obnovenie sa nepodarilo pripraviť.'}
 finally{noActionRefreshBusy=false;renderNoAction()}
}
function refreshUnavailable(){return !token||working||noActionRefreshBusy||Boolean(noActionRefreshPending)}
function matchFromChat(row){return row.match_id||new URL(validateTinderChatUrl(row.open_url)).pathname.split('/').at(-1)}
function refreshChatButton(scope,rows,all=false){const selection=rows.slice(0,10),button=element('button',all?'↻ Nová téma (max. 10)':'↻ Nová téma','secondary no-action-refresh');button.type='button';button.disabled=refreshUnavailable()||!selection.length;button.onclick=()=>requestChatRefresh(scope,selection.map(matchFromChat));return button}
async function requestChatRefresh(scope,ids){
 if(refreshUnavailable()||!['active','inactive'].includes(scope)||!ids.length||ids.length>1000)return;
 const rows=scope==='active'?activeChatRows||[]:inactiveChats.filter(c=>c.state==='inactive');const allowed=new Set(rows.map(matchFromChat));
 if(new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id)))return;
 if(ids.length>1&&!confirm(`Pripraviť jednu novú správu na inú tému pre všetkých ${ids.length} kontaktov tejto sekcie? Každý chat sa najprv overí. Existujúce kontroly pred odoslaním zostávajú zachované.`))return;
 noActionRefreshBusy=true;render();drawActive();
 try{
  let file=null,data={schema_version:1,request:null,status:null};
  try{file=await api(NO_ACTION_REFRESH_PATH+'?ref=main');data=validateNoActionRefreshDocument(decode(file.content))}catch(e){if(e.status!==404)throw e}
  if(data.request&&Date.parse(data.request.expires_at)>Date.now()&&!['processed','invalid','expired'].includes(data.status?.state)){applyNoActionRefresh(data);return}
  const at=Date.now(),command={id:crypto.randomUUID(),operator:'Tomy',scope,match_ids:ids,created_at:new Date(at).toISOString(),expires_at:new Date(at+86400000).toISOString()};
  const document={schema_version:1,request:command,status:null};
  await api(NO_ACTION_REFRESH_PATH,{method:'PUT',body:JSON.stringify({branch:'main',...(file?{sha:file.sha}:{}),message:'Queue selected chats for one new topic',content:encode(document)})});
  rememberNoActionRefresh(command);noActionRefreshChecked=0;noActionRefreshMessage=`Na prípravu novej témy čaká ${ids.length} kontaktov. Priebeh sleduj v Priebeh chatov.`;message(noActionRefreshMessage);
 }catch(e){message(e.message||'Požiadavku sa nepodarilo uložiť.')}
 finally{noActionRefreshBusy=false;render();drawActive()}
}
function renderNoAction(){
 $('tinder-no-action-count').textContent=String(noActionChats.length);
 $('tinder-no-action-status').textContent=noActionRefreshMessage||(!token?'Pripoj bridge na načítanie uzavretých chatov.':noActionChats.length?'Tieto konverzácie boli ukončené bez ďalšej správy. Nová prijatá správa sa znovu posúdi.':'Zatiaľ nie sú načítané žiadne takto uzavreté chaty.');
 const list=$('tinder-no-action-list');list.replaceChildren();noActionTimeElements=[];
 const batch=$('tinder-no-action-refresh');batch.textContent='↻ Obnoviť konverzácie'+(noActionChats.length>10?' (10 najstarších)':'');batch.disabled=!token||working||noActionRefreshBusy||Boolean(noActionRefreshPending)||!noActionChats.length;batch.onclick=()=>requestNoActionRefresh(noActionChats.slice(0,10).map(c=>c.case_id));
 for(const c of noActionChats.slice(0,noActionVisible)){const row=element('li'),head=element('div',undefined,'waiting-chat-header'),clock=element('time',c.waiting_since?waitingDuration(c.waiting_since):'Čas nedostupný','waiting-chat-time');if(c.waiting_since){clock.dateTime=c.waiting_since;noActionTimeElements.push([clock,c.waiting_since])}clock.title='Čas od poslednej prijatej správy';head.append(element('strong',c.name),clock);row.append(head,element('p','Ukončené bez ďalšej správy · '+c.reason,'hint'));appendTinderActions(row,c.open_url);const refresh=element('button','↻ Obnoviť chat','secondary no-action-refresh');refresh.type='button';refresh.disabled=!token||working||noActionRefreshBusy||Boolean(noActionRefreshPending);refresh.onclick=()=>requestNoActionRefresh([c.case_id]);row.append(refresh);list.append(row)}
 if(noActionChats.length>noActionVisible){const more=element('button','Zobraziť ďalších 100','secondary');more.type='button';more.onclick=()=>{noActionVisible+=100;render()};list.append(more)}
}
function render(){
 const scrollTop=window.scrollY;
 if(instagramPending&&instagramPendingUntil&&instagramPendingUntil<=Date.now()){instagramPending=false;instagramDesired=null;instagramPendingUntil=0;}instagramTimeElements=[];
 if(editingPanel()){renderDeferred=true;return}renderDeferred=false;
 const visible=operatorItems(),pendingIds=new Set(visible.filter(item=>pendingOperatorItem(item)).map(item=>item.record.request.id));
 syncBadge();renderNoAction();$('requests').replaceChildren();
 for(const [source,name] of SOURCES){
  if(source==='inactive')continue;
  const group=element('details',undefined,'request-group');
  const matches=visible.filter(item=>item.record.request.source===source).sort((a,b)=>Number(b.priority==='urgent'||b.record.request.priority==='urgent')-Number(a.priority==='urgent'||a.record.request.priority==='urgent'));
  const pending=matches.filter(item=>pendingOperatorItem(item)).length;
  if(matches.some(item=>pendingIds.has(item.record.request.id)&&!renderedPendingIds.has(item.record.request.id)))groupOpen.set(source,true);
  const afterQuestions=[];
  group.open=groupOpen.has(source)?groupOpen.get(source):(source!=='whatsapp'&&pending>0);
  const heading=element('summary',name,'group-heading');
  heading.onclick=()=>groupOpen.set(source,!group.open);
  heading.append(element('span',`${pending}/${source==='whatsapp'?whatsappNames.filter(name=>!whatsappManual.includes(name)).length:matches.length}`,'group-count'));

  group.append(heading);
  if(source==='instagram'){
   const list=element('ul',undefined,'contact-list');
   for(const contact of instagramContacts){const row=element('li');const head=element('div',undefined,'instagram-chat-heading');head.append(element('strong',contact.name));if(contact.state==='paired'){const state=instagramControl?.contacts?.[contact.username],pending=instagramPending===contact.username,checked=state?.enabled===true;const toggle=element('button',checked?'ON':'OFF','instagram-toggle');toggle.type='button';toggle.setAttribute?.('role','switch');toggle.setAttribute?.('aria-label','Automatické odpovede pre '+contact.name);toggle.setAttribute?.('aria-checked',String(checked));toggle.setAttribute?.('aria-busy',String(pending));toggle.disabled=!token||instagramSaving||Boolean(instagramPending);toggle.title=instagramPending===contact.username?'Čaká na potvrdenie z MacBooku':state?'Automatické odpovede':'Overiť dostupnosť automatických odpovedí';toggle.onclick=e=>{e.preventDefault();e.stopPropagation();changeInstagramAutomation(contact.username)};head.append(toggle)}row.append(head);if(contact.state==='paired'){appendInstagramActivity(row,contact);row.append(element('p','@'+contact.username+(contact.api_verified?' · Overené cez API':' · Spárované'),'hint'));const link=element('a','Otvoriť chat v Instagrame','tinder-chat-open');link.href=instagramChatLink(contact);link.target='_blank';link.rel='noopener noreferrer';row.append(link);const profile=element('a','Otvoriť profil','secondary');profile.href='https://www.instagram.com/'+contact.username+'/';profile.target='_blank';profile.rel='noopener noreferrer';row.append(profile)}else row.append(element('p','Čaká na spárovanie','hint'));list.append(row)}
   const contacts=element('details',undefined,'unassigned-contacts');
   contacts.append(element('summary',`Instagram kontakty (${instagramContacts.length})`),list,element('p',instagramControlError?instagramControlError:instagramPending?'Oranžový prepínač čaká na potvrdenie z MacBooku…':!instagramControl?.contacts?'Stavy automatických odpovedí sa načítavajú.':'Automatické odpovede zapni alebo vypni pri jednotlivých chatoch.','hint'));
   afterQuestions.push(contacts);
  }
  if(source==='tinder')group.append(element('p',bridgeHealthText,'hint'),element('p',incomingScannedAt?'Snímka kontroly správ z: '+new Date(incomingScannedAt).toLocaleString('sk-SK'):'Čas poslednej kontroly nových správ zatiaľ nie je dostupný.','hint'));
  if(source==='whatsapp'){
   group.append(element('h3','Priradené kontakty','contact-heading'));
   const list=element('ul',undefined,'contact-list');
   for(const name of whatsappNames.filter(name=>!whatsappUnassigned.includes(name)&&!whatsappManual.includes(name)))list.append(contactEntry(name));
   group.append(list);
   const unassigned=element('details',undefined,'unassigned-contacts');
   unassigned.open=groupOpen.get('whatsapp-unassigned')||false;
   const toggle=element('summary',`Nepriradení (${whatsappUnassigned.filter(name=>!whatsappManual.includes(name)).length})`);
   toggle.onclick=()=>groupOpen.set('whatsapp-unassigned',!unassigned.open);
   const pendingList=element('ul',undefined,'contact-list');
   for(const name of whatsappUnassigned.filter(name=>!whatsappManual.includes(name)))pendingList.append(contactEntry(name));
   unassigned.append(toggle,pendingList);
   if(!whatsappUnassigned.some(name=>!whatsappManual.includes(name)))unassigned.append(element('p','Žiadne nepriradené kontakty.','group-empty'));
   group.append(unassigned,element('p',whatsappControlError|| (whatsappPending?'Oranžový prepínač čaká na potvrdenie z MacBooku…':whatsappListStatus),'group-empty'));
  }
  if(!matches.length)group.append(element('p','Zatiaľ žiadne požiadavky.','group-empty'));
  $('requests').append(group);
  for(const item of matches){
   const r=item.record.request,d=item.record.decision,expired=Date.now()>=Date.parse(r.expires_at),notStarted=Date.now()<Date.parse(r.created_at),done=Boolean(d)||expired||notStarted;
   const card=element(done?'details':'article',undefined,done?'request request-done':'request');card.id='operator-request-'+r.id;
   if(done)card.append(element('summary',r.title,'request-title'));
   card.append(element('span',name,'source'));
   if(!done)card.append(element('h3',(item.priority==='urgent'&&!r.title.startsWith('URGENT')?'URGENT — ':'')+r.title,'request-title'));
   const chatUrl=item.open_url||r.chat_url;if(chatUrl&&['tinder','rafi'].includes(source))appendTinderActions(card,chatUrl,item.draft);
   card.append(element('p',r.body,'context'),element('h4','Čo schvaľuješ'),element('p',r.proposed_action,'action'));
   if(item.sha===null)card.append(element('p','Stav doručenia zatiaľ nie je potvrdený. Pri odoslaní overím aktuálny dotaz priamo v bridge.','hint'));
   card.append(element('small',`Referencia: ${r.context_ref} · Platí do ${new Date(r.expires_at).toLocaleString('sk-SK')}`));
   if(d){
    card.append(element('p',d.revoked_at?'Trvalé povolenie odvolané':d.permission==='always'?'Povolené trvalo':({approved:'Schválené ✓',rejected:'Zamietnuté',commented:'Vyjadrenie odoslané'})[d.outcome],'decision'));
    if(d.outcome==='commented')card.append(element('p',d.comment,'context'));
    if(d.permission==='always'&&!d.revoked_at){const revoke=element('button','Odvolať trvalé povolenie','secondary');revoke.type='button';revoke.disabled=working;revoke.onclick=()=>revokePermission(item);card.append(revoke)}
   }else if(expired)card.append(element('p','Platnosť vypršala. Vyžiadaj novú požiadavku.'));
   else if(notStarted)card.append(element('p','Dotaz ešte nie je platný. Skontroluj čas zariadenia.'));
   else{
    const controls=element('div',undefined,'decision-buttons');
    for(const [outcome,label,permission] of (r.kind==='work_file'?[['approved','Povoliť raz','once'],['approved','Povoliť trvalo','always'],['rejected','Zakázať']]:[['approved','Schváliť'],['rejected','Zamietnuť']])){const b=element('button',label,outcome==='rejected'?'secondary':'');b.type='button';b.disabled=working;b.onclick=()=>decide(item,outcome,'',permission);controls.append(b)}
    card.append(controls);
    const label=element('label','Tvoje vyjadrenie');label.htmlFor='comment-'+r.id;
    const input=element('textarea');input.id=label.htmlFor;input.rows=3;input.maxLength=3000;input.placeholder='Napíš odpoveď alebo doplnenie…';input.value=drafts.get(r.id)||'';input.disabled=working;input.oninput=()=>{drafts.set(r.id,input.value);saveRequestDrafts();syncBadge()};
    if(r.source==='tinder'&&r.kind!=='work_file'){
     const styles=element('div',undefined,'decision-buttons');
     for(const v of ['Kratšie','Bez otázky','Bez oslovenia','Bez emoji','Neopakuj tému']){
      const b=element('button',v,'secondary');b.type='button';b.disabled=working;
      b.onclick=()=>{if(!input.value.trim()){input.value=v;input.oninput()}else{input.focus()}};
      styles.append(b);
     }
     card.append(element('small','Oprava štýlu vyplní prázdne vyjadrenie. Pred odoslaním ho môžeš upraviť.'),styles);
    }
    const send=element('button','Odoslať vyjadrenie','secondary');send.type='button';send.disabled=working;send.onclick=()=>decide(item,'commented',input.value,null,true);
    const feedback=element('p',decisionMessages.get(r.id)||'','hint');feedback.id='operator-feedback-'+r.id;feedback.setAttribute?.('role','status');const box=element('div',undefined,'comment-box');box.append(label,input,send,feedback,element('small','Vyjadrenie odošle odpoveď zdroju. Neznamená schválenie akcie.'));card.append(box);
   }
   group.append(card);
  }
  group.append(...afterQuestions);
 }

 const manualNames=manualContactNames(whatsappManual,conversationIndex);
 const manual=element('details',undefined,'request-group manual-contacts');manual.open=groupOpen.get('manual-contacts')||false;
 const title=element('summary','Manuálne','group-heading');title.append(element('span',`0/${manualNames.length}`,'group-count'));title.onclick=()=>groupOpen.set('manual-contacts',!manual.open);
 const list=element('ul',undefined,'contact-list');for(const name of manualNames)list.append(contactEntry(name,true));
 manual.append(title,list);if(conversationStatus)manual.append(element('p',conversationStatus,'group-empty'));if(!manualNames.length)manual.append(element('p','Podrž kontakt a vyber Áno.','group-empty'));
 $('requests').append(manual);
 const pendingInactive=visible.filter(i=>i.record.request.source==='inactive');
 const inactive=element('details',undefined,'request-group inactive-contacts');inactive.open=groupOpen.get('inactive-contacts')||pendingInactive.length>0;
 const inactiveTitle=element('summary','Neaktívni','group-heading');inactiveTitle.append(element('span',`${pendingInactive.length}/${inactiveChats.filter(c=>c.state==='inactive').length}`,'group-count'));inactiveTitle.onclick=()=>groupOpen.set('inactive-contacts',!inactive.open);
 inactive.append(inactiveTitle);
 const progress=inactiveSendingProgress||{sent:0,total:inactiveChats.filter(c=>c.state==='inactive').length};if(progress){const label=element('p',`${progress.sent} / ${progress.total} odoslaných`,'inactive-send-count'),bar=element('progress');bar.max=progress.total||1;bar.value=progress.sent;bar.setAttribute('aria-label','Potvrdene odoslané správy neaktívnym kontaktom');inactive.append(label,bar)}
 inactive.append(refreshChatButton('inactive',inactiveChats.filter(c=>c.state==='inactive'),true));
 if(noActionRefreshPending?.scope==='inactive')inactive.append(element('p',noActionRefreshMessage,'hint'));inactiveTimeElements=[];
 for(const item of pendingInactive){const card=element('article',undefined,'request');card.append(element('h3',item.record.request.title));const chatUrl=inactiveRequestChatLink(item);if(chatUrl)appendTinderActions(card,chatUrl);card.append(element('p',item.record.request.body));const controls=element('div',undefined,'decision-buttons');for(const [outcome,label] of [['approved','Áno, zaradiť medzi aktívne'],['rejected','Nie, ponechať neaktívny']]){const button=element('button',label);button.type='button';button.disabled=working;button.onclick=()=>decide(item,outcome);controls.append(button)}card.append(controls);inactive.append(card)}
 const inactiveList=element('ul',undefined,'contact-list');
 for(const chat of [...inactiveChats].sort((a,b)=>Number(b.state==='reactivation_pending')-Number(a.state==='reactivation_pending')||a.name.localeCompare(b.name))){const row=element('li'),link=element('a',chat.name,'contact-name');link.href=chat.open_url;link.target='_blank';link.rel='noopener noreferrer';row.append(link);const since=typeof chat.inactive_since==='number'?new Date(chat.inactive_since*1000).toISOString():chat.inactive_since,clock=element('time',since&&Number.isFinite(Date.parse(since))?'Neaktívny: '+waitingDuration(since):'Čas neaktivity nie je dostupný','waiting-chat-time');if(since&&Number.isFinite(Date.parse(since))){clock.dateTime=since;inactiveTimeElements.push([clock,since])}row.append(clock,element('p',chat.state==='reactivation_pending'?'Nová správa · čaká na tvoje potvrdenie reaktivácie.':'Neaktívny · automatické spracovanie je vypnuté.','hint'));if(chat.state==='inactive')row.append(refreshChatButton('inactive',[chat]));inactiveList.append(row)}
 inactive.append(inactiveList,element('p',inactiveStatus,'group-empty'));
 $('requests').append(inactive);
 if(activeChatRows!==null)drawActive();
 renderedPendingIds=pendingIds;
 syncAppBadge(pendingIds.size);
 $('operator-summary').textContent=`Čakajúce požiadavky: ${pendingIds.size} · Spolu: ${visible.length}`;
 if(Math.abs(window.scrollY-scrollTop)>1)window.scrollTo(0,scrollTop);
 requestAnimationFrame(()=>{if(Math.abs(window.scrollY-scrollTop)>1)window.scrollTo(0,scrollTop)});
}
let progressLoading=null;
let statisticsManifest=null,statisticsData=null,statisticsLoading=false,statisticsMonth='',statisticsMetric='totalMD';
function resetStatistics(){resetOriginalStatistics();statisticsManifest=null;statisticsData=null;$('statistics-body').replaceChildren();$('statistics-status').textContent='Pripoj bridge na načítanie súkromného reportu.';clearWaiting();clearActive()}
const SHA256=/^[a-f0-9]{64}$/;
const WAITING_CASE=/^case-[a-f0-9]{24}$/;
const WAITING_STATES=new Set(['needs_user','uncertain','attempt_started','rejected','transport_blocked','open_pending','stale','prepared','dispatched','reviewed','user_approved','queued','awaiting_reply']);
const PIPELINE_STAGES=new Set(['loaded','waiting_rafi','waiting_send','sending','held','sent','rafi_question','tinder_question']);
const PROGRESS_STATES=new Set(['queued','processing','delayed_unknown','needs_user','safety_hold','verification_required','truly_stuck','sent']);
export function waitingStageLabel(row){
 const tag=row.channel==='instagram'?'I':'T';
 if(row.unblock?.route==='operator')return (row.unblock.owner==='Rafi'?'Rafi čaká na dotaz':row.unblock.owner==='Tinder'?'Tinder čaká na dotaz':'Čaká na dotaz')+' '+tag;
 if(row.progress_state)return (({queued:'Čaká vo fronte',processing:'Spracúva sa',delayed_unknown:'Stav sa overuje',needs_user:'Čaká na tvoju odpoveď',safety_hold:'Bezpečnostná kontrola',verification_required:'Overuje sa doručenie',truly_stuck:'Technicky zaseknuté',sent:'Odoslané'})[row.progress_state]||'Stav sa overuje')+' '+tag;
 return (({loaded:'Načítané',waiting_rafi:'Rafi pripravuje',waiting_send:'Pripravené na odoslanie',sending:'Odosielané',sent:'Odoslané',held:'Technická kontrola'})[row.pipeline_stage]||({queued:'Načítané',prepared:'Načítané',dispatched:'Rafi pripravuje',reviewed:'Pripravené na odoslanie',user_approved:'Načítané'})[row.state]||'Technická kontrola')+' '+tag;
}
function validateUnblock(task){
 if(!task||!['operator','technical'].includes(task.route)||!['published','delivering','open'].includes(task.status)||typeof task.question!=='string'||!task.question.trim()||task.question.length>1000||typeof task.id!=='string'||!(task.route==='operator'?UUID.test(task.id):/^recovery-[a-f0-9]{24}$/.test(task.id)))throw Error('Neplatný dotaz na odblokovanie.');
 if(task.owner!==undefined&&!['Rafi','Tinder','Instagram'].includes(task.owner))throw Error('Neplatný zdroj dotazu.');
 return task;
}
function appendUnblock(card,row){
 if(!row.unblock)return;
 const task=row.unblock,box=element('details',undefined,'unblock-request');box.append(element('summary',task.route==='operator'?'Dotaz pre teba':'Požiadavka na odblokovanie · supervízor'),element('p',task.question));
 if(task.route==='operator'){
  const button=element('button',task.status==='published'?'Odpovedať na dotaz':'Dotaz sa doručuje…','secondary');button.type='button';button.disabled=working;button.onclick=()=>{const item=items.find(i=>i.record.request.id===task.id);if(!item){message('Dotaz sa ešte načítava. Stlač synchronizáciu.');return}groupOpen.set(item.record.request.source,true);render();document.getElementById('operator-request-'+task.id)?.scrollIntoView?.({behavior:'smooth',block:'center'})};box.append(button);
 }else box.append(element('small','Evidované pre supervízora. Technické overenie nevyžaduje tvoje schválenie.'));
 card.append(box);
}
export function isInstagramOperatorQuestion(request){return request.source!=='instagram'||request.kind==='operator_question'||request.context_ref.startsWith('instagram-operator-')}
async function applyOperatorInbox(p,authoritative=false){
 if(p.operator_inbox===undefined&&p.operator_questions===undefined&&p.instagram_operator_questions===undefined)return;
 const scoped=p.operator_inbox??[],all=p.operator_questions??[],instagram=p.instagram_operator_questions??[],inactive=p.operator_inactive_ids??[];
 if(!Array.isArray(scoped)||!Array.isArray(all)||!Array.isArray(instagram)||scoped.length>100||all.length+instagram.length>100||!Array.isArray(inactive)||inactive.length>10000||inactive.some(id=>!UUID.test(id)))throw Error('Neplatný snapshot dotazov.');
 const linked=new Map((p.awaiting_details||[]).filter(r=>r.unblock?.route==='operator').map(r=>[r.unblock.id,r.case_id])),fresh=new Map(),removed=new Set([...inactive,...inactiveRequestIds]);
 for(const [list,requireLink,instagramOnly] of [[scoped,true,false],[all,false,false],[instagram,false,true]])for(const item of list){
  const id=item?.record?.request?.id;
  if(!UUID.test(id)||(requireLink&&!linked.has(id))||(item.sha!==null&&!/^[a-f0-9]{40}$/.test(item.sha)))throw Error('Neplatný snapshot dotazu.');
  const record=await validate(item.record,id);
  if(requireLink&&record.request.context_ref!==linked.get(id))throw Error('Dotaz patrí inému prípadu.');
  if(instagramOnly&&record.request.source!=='instagram')throw Error('Neplatný Instagram snapshot dotazu.');
  if(!isInstagramOperatorQuestion(record.request))continue;
  const prior=fresh.get(id);if(prior&&prior.record.request_digest!==record.request_digest)throw Error('Konfliktný snapshot dotazu.');
  fresh.set(id,{sha:item.sha??prior?.sha??null,record,priority:item.priority==='urgent'||record.request.priority==='urgent'?'urgent':'normal',from_progress:true,open_url:record.request.chat_url||null});
 }
 // Missing entries in a projection are not retirement. Only explicit tombstones remove verified cards.
 const byId=new Map(items.filter(i=>!removed.has(i.record.request.id)).map(i=>[i.record.request.id,i]));
 for(const [id,item] of fresh){
  if(removed.has(id))continue;
  const old=items.find(i=>i.record.request.id===id),same=old?.record.request_digest===item.record.request_digest;
  byId.set(id,same&&old.record.decision?old:{...old,...item,sha:item.sha??(same?old.sha:null)??null});
 }
 items=[...byId.values()];inactiveRequestIds=removed;appBadgeConfirmed=true;syncAppBadge(operatorItems().filter(item=>pendingOperatorItem(item)).length);if(authoritative)operatorIndexSnapshot=[...all,...instagram];if(!editingPanel())render();
}
export function validateWaitingDetails(value){
 if(value===undefined)return null;
 if(!Array.isArray(value)||value.length>10000)throw Error('Neplatné detaily čakajúcich chatov.');
 return value.map(row=>{
  if(!row||!WAITING_CASE.test(row.case_id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>120||typeof row.reason!=='string'||!row.reason.trim()||row.reason.length>1000||!WAITING_STATES.has(row.state)||typeof row.waiting_since!=='string')throw Error('Neplatný čakajúci chat.');
  const since=Date.parse(row.waiting_since);if(!Number.isFinite(since)||since>Date.now()+300000)throw Error('Neplatný čas čakajúceho chatu.');
  let open_url=null;if(row.open_url!==undefined)open_url=validateTinderChatUrl(row.open_url);
  if(row.stalled!==undefined&&typeof row.stalled!=='boolean')throw Error('Neplatný stav čakania.');
  if(row.automatic_resolution!==undefined&&typeof row.automatic_resolution!=='boolean')throw Error('Neplatný stav automatického riešenia.');
  if(row.stalled===true&&row.automatic_resolution===true)throw Error('Čakanie nemôže byť zároveň operátorské aj automatické.');
  if(row.unblock!==undefined)validateUnblock(row.unblock);
  if(row.pipeline_stage!==undefined&&!PIPELINE_STAGES.has(row.pipeline_stage))throw Error('Neplatná fáza čakania.');
  if(['rafi_question','tinder_question'].includes(row.pipeline_stage)&&(!row.stalled||row.unblock?.route!=='operator'||row.unblock.owner!==({rafi_question:'Rafi',tinder_question:'Tinder'})[row.pipeline_stage]))throw Error('Fáza dotazu nemá priradený dotaz.');
  const progress_state=row.progress_state??(row.pipeline_stage==='sent'?'sent':'delayed_unknown');if(!PROGRESS_STATES.has(progress_state))throw Error('Neplatný stav priebehu.');
  const dates={};for(const key of ['stage_since','evidence_at'])if(row[key]!==undefined){const at=Date.parse(row[key]);if(!Number.isFinite(at)||at>Date.now()+30000)throw Error('Neplatný dôkaz priebehu.');dates[key]=row[key]}
  if(dates.stage_since&&dates.evidence_at&&Date.parse(dates.stage_since)>Date.parse(dates.evidence_at))throw Error('Čas fázy je novší než jej dôkaz.');
  if(row.progress_contract_version!==undefined&&row.progress_contract_version!==1)throw Error('Neplatná verzia priebehu.');
  if(row.evidence_code!==undefined&&(typeof row.evidence_code!=='string'||!row.evidence_code.trim()||row.evidence_code.length>120))throw Error('Neplatný dôvod priebehu.');
  if(progress_state==='truly_stuck'&&(!dates.evidence_at||!row.evidence_code||row.evidence_code==='legacy_projection'))throw Error('Zaseknutie nemá trvalý dôkaz.');
  return {case_id:row.case_id,...(row.progress_contract_version===1?{progress_contract_version:1}:{}),...(row.pipeline_stage?{pipeline_stage:row.pipeline_stage}:{}),name:row.name.trim(),reason:row.reason.trim(),state:row.state,waiting_since:row.waiting_since,stalled:row.stalled??row.state==='needs_user',automatic_resolution:row.automatic_resolution??['uncertain','attempt_started','rejected','transport_blocked','open_pending','stale','reviewed'].includes(row.state),progress_state,...dates,...(row.evidence_code?{evidence_code:row.evidence_code}:{}),...(row.unblock?{unblock:row.unblock}:{}),...(open_url?{open_url}:{})};
 });
}
export function validateActiveDetails(value){
 if(value===undefined)return null;
 if(!Array.isArray(value)||value.length>10000)throw Error('Neplatný zoznam aktívnych chatov.');
 const ids=new Set();return value.map(row=>{
  if(row?.state!=='awaiting_reply'||ids.has(row.case_id)||!row.open_url)throw Error('Neplatný aktívny chat.');
  const checked=validateWaitingDetails([row])[0];ids.add(checked.case_id);return checked;
 });
}
export function validatePipelineDetails(value){
 if(!Array.isArray(value)||value.length>10000)throw Error('Neplatný priebeh chatov.');
 const ids=new Set();return value.map(row=>{
  const ig=row?.channel==='instagram',incident=ig&&/^ig-delivery-[a-f0-9]{24}$/.test(row.incident_id||'')&&row.display_category==='technical'&&row.automatic_resolution===true&&row.operator_actionable===false&&row.state==='transport_blocked',stable=new RegExp('^'+(incident?'instagram-incident':ig?'instagram':'tinder')+':[a-f0-9]{24}$');if(!['tinder','instagram'].includes(row?.channel)||!new RegExp(ig?'^ig-[a-f0-9]{24}$':'^case-[a-f0-9]{24}$').test(row.case_id)||!stable.test(row.stable_chat_id)||ids.has(row.stable_chat_id))throw Error('Neplatná identita priebehu.');ids.add(row.stable_chat_id);
  const sent=row.state==='sent';const checked=validateWaitingDetails([{...row,case_id:ig?'case-'+row.case_id.slice(3):row.case_id,state:sent?'reviewed':row.state,...(ig?{open_url:undefined}:{})}])[0];
  if(ig&&(!incident||row.open_url!==undefined)){const url=new URL(row.open_url);if(!((url.origin==='https://www.instagram.com'&&/^\/direct\/t\/\d{5,30}\/$/.test(url.pathname))||(url.origin==='https://ig.me'&&/^\/m\/[A-Za-z0-9_.]{1,30}$/.test(url.pathname)))||url.search||url.hash||url.username||url.password)throw Error('Neplatný Instagram chat.');checked.open_url=url.href}
  if(sent){const end=Date.parse(row.confirmed_at),expiry=Date.parse(row.expires_at);if(row.pipeline_stage!=='sent'||checked.progress_state!=='sent'||row.stalled!==false||!Number.isFinite(end)||end<Date.parse(row.waiting_since)||end>Date.now()+30000||expiry!==end+300000||row.completed_at!==row.confirmed_at)throw Error('Neplatné potvrdenie odoslania.');checked.completed_at=row.completed_at;checked.confirmed_at=row.confirmed_at;checked.expires_at=row.expires_at}
  else if(row.pipeline_stage==='sent'||row.completed_at!==undefined||row.expires_at!==undefined)throw Error('Odoslanie nie je potvrdené.');
  if(row.incoming_received_at!==undefined){const received=Date.parse(row.incoming_received_at);if(!Number.isFinite(received)||received<=0||received>Date.parse(row.waiting_since))throw Error('Neplatný čas prijatia správy.');checked.incoming_received_at=row.incoming_received_at}
  return {...checked,case_id:row.case_id,stable_chat_id:row.stable_chat_id,channel:row.channel,state:row.state};
 });
}
function displayExpiry(row){return row.expires_at}
export function visiblePipelineRows(rows,now=Date.now()){return rows.filter(row=>!displayExpiry(row)||Date.parse(displayExpiry(row))>now)}
export function pipelineBucketCounts(rows){
 const counts={queued:0,processing:0,delayed_unknown:0,needs_user:0,safety_hold:0,verification_required:0,truly_stuck:0,sent:0};
 for(const row of rows){const key=row.progress_state??(row.pipeline_stage==='sent'?'sent':'delayed_unknown');counts[key]=(counts[key]||0)+1}
 return counts;
}
export function projectionFresh(value,now=Date.now(),maxAge=5*60000){const stamp=Date.parse(value);return Number.isFinite(stamp)&&stamp<=now+30000&&now-stamp<=maxAge}
export function preserveProgressOnFailure(){
 if(waitingRows!==null&&projectionFresh(progressUpdatedAt)){$('tinder-waiting-status').textContent='Obnovenie zlyhalo. Zobrazený je posledný čerstvý priebeh; skús synchronizáciu.';return true}
 clearActive();
 clearWaiting('Priebeh sa zatiaľ nepodarilo načítať. Skús synchronizáciu.');return false;
}
export function pipelineDuration(row,now=Date.now()){const end=row.confirmed_at?Date.parse(row.confirmed_at):now,start=Date.parse(row.incoming_received_at||row.waiting_since),seconds=Math.max(0,Math.floor((end-start)/1000));return seconds<60?seconds+' s':seconds<3600?Math.floor(seconds/60)+' min '+seconds%60+' s':Math.floor(seconds/3600)+' h '+Math.floor(seconds%3600/60)+' min '+seconds%60+' s'}
export function preloadWaitText(row){if(!row.incoming_received_at)return '—';return pipelineDuration({waiting_since:row.incoming_received_at,confirmed_at:row.waiting_since})}
export function chatProjections(p){
 const active=validateActiveDetails(p.active_details);
 if(active&&(!Number.isSafeInteger(p.active_count)||p.active_count!==active.length))throw Error('Počet aktívnych chatov nesúhlasí so súhrnom.');
 const pipeline=validatePipelineDetails(p.pipeline_details??[]).filter(row=>row.unblock?.route!=='operator');
 return {waiting:pipeline,waitingCount:pipeline.length,active};
}
export function waitingDuration(value,now=Date.now()){
 const minutes=Math.max(0,Math.floor((now-Date.parse(value))/60000));
 if(minutes<1)return 'práve teraz';if(minutes<60)return `${minutes} min`;
 const hours=Math.floor(minutes/60);if(hours<24)return `${hours} h ${minutes%60} min`;
 const days=Math.floor(hours/24);return `${days} d ${hours%24} h`;
}
let waitingTimeElements=[],waitingVisible=100,waitingSignature='',waitingRows=null,pipelineStateFilter='all';
function expirePipelineRows(){if(waitingRows?.some(row=>displayExpiry(row)&&Date.parse(displayExpiry(row))<=Date.now()))renderWaiting(visiblePipelineRows(waitingRows),0)}
function refreshWaitingDurations(){syncBadge();for(const [node,latest] of instagramTimeElements)node.textContent=instagramActivityText(latest);for(const [node,since,row] of [...waitingTimeElements,...activeTimeElements,...noActionTimeElements])node.textContent=row?pipelineDuration(row):waitingDuration(since);for(const [node,since] of inactiveTimeElements)node.textContent='Neaktívny: '+waitingDuration(since)}
function clearWaiting(messageText='Pripoj bridge na načítanie čakajúcich chatov.'){
 waitingRows=null;waitingTimeElements=[];pipelineStateFilter='all';$('tinder-waiting-count').textContent='0';$('tinder-waiting-buckets').replaceChildren();$('tinder-waiting-list').replaceChildren();$('tinder-waiting-status').textContent=messageText;
}
function renderWaiting(details,aggregate){
 waitingRows=details;details=details===null?null:visiblePipelineRows(details);
 const signature=JSON.stringify(details);if(signature!==waitingSignature){waitingSignature=signature;waitingVisible=100}
 const count=$('tinder-waiting-count'),status=$('tinder-waiting-status'),buckets=$('tinder-waiting-buckets'),list=$('tinder-waiting-list');waitingTimeElements=[];buckets.replaceChildren();list.replaceChildren();
 if(details===null){count.textContent=String(aggregate||0);status.textContent=aggregate?'Podrobnosti čakajúcich chatov ešte nie sú v súhrne bridge. Obnov synchronizáciu po aktualizácii MacBooku.':'Žiadny chat nečaká na tvoju odpoveď.';return}
 const grouped=pipelineBucketCounts(details),open=details.length-grouped.sent,allDetails=details;
 count.textContent=String(open);status.textContent=open?`Rozpracované chaty: ${open}${waitingVisible<details.length?' · Zobrazené '+waitingVisible+' z '+details.length:''}. Blokované a technické prípady nezastavujú pripravené odpovede.`:'Žiadny chat nečaká na našu odpoveď.';
 const labels={queued:'Čaká vo fronte',processing:'Spracúva sa',delayed_unknown:'Stav sa overuje',needs_user:'Čaká na teba',safety_hold:'Bezpečnostná kontrola',verification_required:'Overenie doručenia',truly_stuck:'Technicky zaseknuté',sent:'Práve odoslané'};
 const classes={queued:'is-ready',safety_hold:'is-technical',verification_required:'is-technical',truly_stuck:'is-stuck',sent:'is-sent'};
 for(const key of Object.keys(labels))if(grouped[key]){const chip=element('button',labels[key]+' ','waiting-bucket '+(classes[key]||'')+(pipelineStateFilter===key?' is-selected':''));chip.type='button';chip.setAttribute?.('aria-pressed',String(pipelineStateFilter===key));chip.append(element('strong',String(grouped[key])));chip.onclick=()=>{pipelineStateFilter=pipelineStateFilter===key?'all':key;renderWaiting(waitingRows,aggregate)};buckets.append(chip)}
 details=pipelineStateFilter==='all'?allDetails:allDetails.filter(row=>row.progress_state===pipelineStateFilter);
 for(const row of details.slice(0,waitingVisible)){const attention=['needs_user','truly_stuck'].includes(row.progress_state),resolving=['safety_hold','verification_required','delayed_unknown'].includes(row.progress_state),card=element('article',undefined,'waiting-chat'+(attention?' is-stalled':'')+(resolving?' is-resolving':'')+(row.progress_state==='sent'?' is-sent':'')),head=element('div',undefined,'waiting-chat-header'),clock=element('time',pipelineDuration(row),'waiting-chat-time');clock.dateTime=row.waiting_since;if(!row.completed_at)waitingTimeElements.push([clock,row.waiting_since,row]);const times=element('div',undefined,'waiting-chat-times');times.append(clock,element('small',preloadWaitText(row),'waiting-load-delay'));head.append(element('span',row.name,'waiting-chat-name'),times);card.append(head);card.append(element('strong',waitingStageLabel(row),attention?'waiting-stalled-label':resolving?'waiting-resolving-label':'waiting-stage-label'));if(row.progress_state==='processing')card.append(element('small','Aktívne spracovanie je potvrdené lease dôkazom.','waiting-stage-label'));else if(resolving)card.append(element('small','Nevyžaduje tvoje schválenie.','waiting-resolving-label'));card.append(element('p',row.reason,'waiting-chat-reason'));appendUnblock(card,row);if(row.open_url){if(row.channel==='instagram'){const link=element('a','Otvoriť chat v Instagrame','tinder-chat-open');link.href=row.open_url;link.target='_blank';link.rel='noopener noreferrer';card.append(link)}else appendTinderActions(card,row.open_url)}list.append(card)}
 if(waitingVisible<details.length){const more=element('button','Zobraziť ďalších '+Math.min(100,details.length-waitingVisible),'secondary');more.type='button';more.onclick=()=>{waitingVisible+=100;renderWaiting(waitingRows,aggregate)};list.append(more)}
}

let activeChatRows=null,activeVisible=100,activeTimeElements=[],activeSignature='';
function clearActive(){activeChatRows=null;activeSignature='';activeTimeElements=[];activeVisible=100;$('tinder-active-list').replaceChildren();$('tinder-active-count').textContent='0';$('tinder-active-status').textContent='Pripoj bridge na načítanie aktívnych chatov.'}
function renderActive(rows){
 const signature=JSON.stringify([rows,working,noActionRefreshBusy,noActionRefreshPending?.id||null,noActionRefreshMessage]);if(signature===activeSignature)return;
 activeSignature=signature;activeChatRows=rows;drawActive();
}
function drawActive(){
 const rows=activeChatRows,list=$('tinder-active-list');list.replaceChildren();activeTimeElements=[];
 $('tinder-active-count').textContent=String(rows?.length||0);
 if(rows===null){$('tinder-active-status').textContent='Aktívne chaty zatiaľ nie sú v súhrne bridge. Zopakuj synchronizáciu po obnovení dát na MacBooku.';return}
 const shown=Math.min(activeVisible,rows.length);
 $('tinder-active-status').textContent=rows.length?`Čakáme na odpoveď druhej strany: ${rows.length}${shown<rows.length?' · Zobrazené '+shown+' z '+rows.length:''}.`:'Žiadny aktívny chat nečaká na odpoveď druhej strany.';
 if(rows.length)list.append(refreshChatButton('active',rows,true));if(noActionRefreshPending?.scope==='active')list.append(element('p',noActionRefreshMessage,'hint'));
 for(const row of rows.slice(0,shown)){
  const card=element('article',undefined,'waiting-chat'),head=element('div',undefined,'waiting-chat-header'),clock=element('time',pipelineDuration(row),'waiting-chat-time');clock.dateTime=row.waiting_since;activeTimeElements.push([clock,row.waiting_since]);
  head.append(element('span',row.name,'waiting-chat-name'),clock);card.append(head,element('p',row.reason,'waiting-chat-reason'));appendTinderActions(card,row.open_url);card.append(refreshChatButton('active',[row]));list.append(card);
 }
 if(shown<rows.length){const more=element('button','Zobraziť ďalších '+Math.min(100,rows.length-shown),'secondary');more.type='button';more.onclick=()=>{activeVisible+=100;drawActive()};list.append(more)}
}

function statisticsPointer(data){
 if(data.schema_version!==1||!SHA256.test(data.source_sha256)||!/^\d{4}-\d{2}-\d{2}$/.test(data.start)||!/^\d{4}-\d{2}-\d{2}$/.test(data.end)||data.start>data.end||!Number.isFinite(Date.parse(data.fetched_at))||!data.files||!data.files['overview.json']||Object.keys(data.files).length>64)throw Error('Neplatný manifest štatistiky.');
 for(const [name,file] of Object.entries(data.files))if(!/^(overview|p\d{2})\.json$/.test(name)||!SHA256.test(file.sha256)||!Number.isSafeInteger(file.bytes)||file.bytes<=0||file.bytes>900000)throw Error('Neplatná časť štatistiky.');
 return data;
}
async function readStatisticsPart(manifest,name){
 const expected=manifest.files[name];if(!expected)throw Error('Chýba časť reportu.');
 const file=await api(`/contents/operator/statistics/reports/${manifest.source_sha256}/${name}?ref=main`);
 if(typeof file.content!=='string'||file.content.length>1300000||file.size!==undefined&&file.size!==expected.bytes)throw Error('Neplatná veľkosť reportu.');
 const bytes=Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
 if(bytes.length!==expected.bytes||actual!==expected.sha256)throw Error('Kontrola integrity reportu zlyhala.');
 const data=JSON.parse(new TextDecoder().decode(bytes));if(data.schema_version!==1||data.source_sha256!==manifest.source_sha256)throw Error('Nesprávna verzia reportu.');return data;
}
function validateStatistics(data){
 const numeric=v=>Number.isFinite(v)&&v>=0&&v<=100000000;
 if(!Array.isArray(data.people)||!data.people.length||data.people.length>50||!data.counts||data.counts.people!==data.people.length||!Number.isSafeInteger(data.counts.humanPRs)||data.counts.humanPRs<0)throw Error('Neplatné súhrnné dáta.');
 if(new Set(data.people.map(p=>p.id)).size!==data.people.length)throw Error('Duplicitná identita v reporte.');
 for(const p of data.people){
  if(!/^p\d{2}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>160||p.jiraIdentityMatched!==true||!['totalMD','prMD','jiraOnlyMD','lowerMD','upperMD'].every(k=>numeric(p[k]))||p.lowerMD>p.totalMD||p.totalMD>p.upperMD||!p.counts||!Number.isSafeInteger(p.counts.prs)||p.counts.prs<0||!Array.isArray(p.months)||p.months.length>24)throw Error('Neplatný riadok reportu.');
  for(const m of p.months)if(!/^\d{4}-\d{2}$/.test(m.month)||!['totalMD','prMD','jiraOnlyMD','lowerMD','upperMD'].every(k=>numeric(m[k])))throw Error('Neplatný mesačný údaj.');
 }
 if(data.people.reduce((sum,p)=>sum+p.counts.prs,0)!==data.counts.humanPRs)throw Error('Počet PR nesúhlasí so súhrnom.');
 return data;
}
function md(value){return Number(value).toLocaleString('sk-SK',{maximumFractionDigits:2})}
function dateOnly(value){return new Date(value+'T12:00:00Z').toLocaleDateString('sk-SK')}
function statisticsTable(headings,rows){const wrap=element('div',undefined,'statistics-table');const table=element('table'),head=element('thead'),tr=element('tr');for(const h of headings)tr.append(element('th',h));head.append(tr);table.append(head);const body=element('tbody');for(const values of rows){const row=element('tr');for(const value of values)row.append(element('td',String(value??'—')));body.append(row)}table.append(body);wrap.append(table);return wrap}
function renderStatistics(){
 if(!statisticsData)return;const data=statisticsData,body=$('statistics-body');body.replaceChildren();
 body.append(element('p',`${dateOnly(data.start)} – ${dateOnly(data.end)} · ${data.counts.people} ľudí · ${data.counts.humanPRs} PR`,'statistics-summary'),element('p',`Dáta získané ${new Date(data.fetched_at).toLocaleString('sk-SK')}. Všetky Jira identity sú spárované.`,'hint'),element('p','Odhad pracnosti v MD, nie výkaz odpracovaných hodín. 1 MD = 8 hodín. Rozpätie je scenárový odhad, nie štatistický interval spoľahlivosti.','hint'));
 const controls=element('div',undefined,'statistics-controls'),monthLabel=element('label','Obdobie odhadu'),month=element('select');month.id='statistics-month';const all=element('option','Celé obdobie');all.value='';month.append(all);
 const months=[...new Set(data.people.flatMap(p=>p.months.map(m=>m.month)))].sort();for(const name of months){const option=element('option',name);option.value=name;month.append(option)}month.value=months.includes(statisticsMonth)?statisticsMonth:'';statisticsMonth=month.value;month.onchange=()=>{statisticsMonth=month.value;renderStatistics()};monthLabel.append(month);controls.append(monthLabel);
 const metricLabel=element('label','Porovnanie'),metric=element('select');metric.id='statistics-metric';for(const [key,name] of [['totalMD','Spolu MD'],['prMD','PR MD'],['jiraOnlyMD','Jira bez PR MD']]){const option=element('option',name);option.value=key;metric.append(option)}metric.value=statisticsMetric;metric.onchange=()=>{statisticsMetric=metric.value;renderStatistics()};metricLabel.append(metric);controls.append(metricLabel);body.append(controls);
 const value=p=>statisticsMonth?p.months.find(m=>m.month===statisticsMonth)?.[statisticsMetric]||0:p[statisticsMetric];const people=[...data.people].sort((a,b)=>value(b)-value(a)||a.name.localeCompare(b.name));const max=Math.max(1,...people.map(value));
 for(const person of people){
  const card=element('details',undefined,'statistics-person');card.append(element('summary',`${person.name} · ${md(value(person))} MD`));const meter=element('progress');meter.max=max;meter.value=value(person);meter.setAttribute?.('aria-label',`${person.name}: ${md(value(person))} MD`);card.append(meter,element('p',`Celé obdobie: ${person.counts.prs} PR · ${person.counts.merged??0} merged · ${person.counts.open??0} open · ${person.counts.jira??0} Jira.`, 'hint'),element('p',`Spolu ${md(person.totalMD)} MD · rozpätie ${md(person.lowerMD)} – ${md(person.upperMD)} MD. PR ${md(person.prMD)} MD + Jira bez PR ${md(person.jiraOnlyMD)} MD.`));
  card.append(statisticsTable(['Mesiac','Spolu MD','PR MD','Jira bez PR MD','Rozpätie MD'],person.months.map(m=>[m.month,md(m.totalMD),md(m.prMD),md(m.jiraOnlyMD),`${md(m.lowerMD)} – ${md(m.upperMD)}`])));
  const details=element('div'),button=element('button','Načítať detail PR / Jira','secondary');button.type='button';button.onclick=()=>loadStatisticsPerson(person,button,details);card.append(button,details);body.append(card);
 }
 const method=element('details',undefined,'statistics-method');method.append(element('summary','Metodika a obmedzenia'));
 for(const [key,value] of Object.entries(data.methodology||{}))if(typeof value==='string')method.append(element('h4',({unit:'Jednotka',scenario:'Scenár',date:'Priradenie dátumu',inclusion:'Zahrnutie',deduplication:'Odstránenie duplicít',sizing:'Odhad veľkosti',uncertainty:'Neistota',limitations:'Obmedzenia'})[key]||key),element('p',value,'context'));
 body.append(method);
}
async function loadStatisticsPerson(person,button,target){
 if(!token||!statisticsManifest)return;const manifest=statisticsManifest;button.disabled=true;target.replaceChildren(element('p','Načítavam súkromný detail…'));
 try{
  const data=await readStatisticsPart(manifest,person.id+'.json');
  if(data.id!==person.id||data.name!==person.name||!Array.isArray(data.prs)||!Array.isArray(data.jira)||data.prs.length>5000||data.jira.length>5000)throw Error('Neplatný detail štatistiky.');
  if(statisticsManifest!==manifest||!token)return;
  target.replaceChildren();const prs=element('details'),jira=element('details');prs.append(element('summary',`PR (${data.prs.length})`),statisticsTable(['PR','Názov','Dátum','Stav','MD','Zahrnuté'],data.prs.map(p=>[`#${p.number}`,p.title,p.date,p.state,md(p.md||0),p.included?'Áno':'Nie'])));jira.append(element('summary',`Jira (${data.jira.length})`),statisticsTable(['Kľúč','Názov','Stav','Vyriešené','Jira bez PR MD','Zaradenie'],data.jira.map(j=>[j.key,j.title,j.status,j.resolved,md(j.jiraOnlyMD||0),j.decision])));target.append(prs,jira);
 }catch(e){target.replaceChildren(element('p',e.message||'Detail sa nepodarilo načítať.'))}
 finally{button.disabled=false}
}
async function loadStatistics(){
 if(statisticsLoading)return;if(!token){$('statistics-status').textContent='Najprv pripoj súkromný bridge.';return}
 statisticsLoading=true;$('statistics-load').disabled=true;$('statistics-status').textContent='Načítavam súkromnú štatistiku…';
 try{
  const file=await api('/contents/operator/statistics/index.json?ref=main');if(typeof file.content!=='string'||file.content.length>64000)throw Error('Neplatná veľkosť manifestu.');
  const manifest=statisticsPointer(decode(file.content)),data=validateStatistics(await readStatisticsPart(manifest,'overview.json'));
  if(data.start!==manifest.start||data.end!==manifest.end||data.fetched_at!==manifest.fetched_at)throw Error('Verzie reportu nesúhlasia.');
  statisticsManifest=manifest;statisticsData=data;renderStatistics();$('statistics-status').textContent=`Súkromný report · načítané ${new Date().toLocaleTimeString('sk-SK')}.`;
 }catch(e){$('statistics-status').textContent=e.status===404?'Štatistika zatiaľ nie je v súkromnom bridge.':`${e.message||'Report sa nepodarilo načítať.'}${statisticsData?' Zobrazený report je predchádzajúci snapshot.':''}`}
 finally{statisticsLoading=false;$('statistics-load').disabled=false}
}
$('statistics-load').onclick=loadStatistics;

// Private conversation details are fetched only after an explicit contact tap.
const CONVERSATION_DRAFTS_KEY='iphone-lab-conversation-work-v1';
let conversationIndex=[],conversationStatus='',activeConversation=null,conversationBusy=false;
function conversationWork(){try{return JSON.parse(localStorage.getItem(CONVERSATION_DRAFTS_KEY)||'{}')}catch{return {}}}
function rememberConversationWork(){
 if(!activeConversation)return;
 const data=conversationWork();data[activeConversation.record.id]={text:$('conversation-text').value,notes:$('conversation-notes').value,snapshot_sha256:activeConversation.record.snapshot_sha256};
 try{localStorage.setItem(CONVERSATION_DRAFTS_KEY,JSON.stringify(data))}catch{$('conversation-feedback').textContent='Zariadenie neuložilo pracovný text. Použi Uložiť pracovný text.'}
}
function resetConversations(forget=false){resetStatistics();conversationIndex=[];activeConversation=null;$('conversation-dialog').close?.();$('conversation-body').replaceChildren();if(forget)try{localStorage.removeItem(CONVERSATION_DRAFTS_KEY)}catch{}}
async function loadConversationIndex(){
 try{
  const file=await api('/contents/operator/conversations/index.json?ref=main'),data=decode(file.content);
  if(data.schema_version!==1||!Array.isArray(data.contacts)||data.contacts.length>20||!data.contacts.every(c=>UUID.test(c.id)&&typeof c.name==='string'&&c.name.length<=160&&['user','rafi'].includes(c.owner)))throw Error('Invalid private index');
  conversationIndex=data.contacts.map(c=>{const open_url=c.open_url===undefined?null:validateTinderChatUrl(c.open_url);if(c.draft!==undefined&&(!open_url||typeof c.draft!=='string'||!c.draft.trim()||c.draft.length>1500))throw Error('Invalid private index');return {...c,open_url,draft:c.draft??null}});conversationStatus='';render();return true;
 }catch(e){if(e.status===404)conversationIndex=[];else conversationStatus='Detail manuálnych komunikácií sa neobnovil. Zopakuj synchronizáciu.'}
 render();return false;
}
async function validateConversation(record,id){
 if(record.schema_version!==1||record.id!==id||!UUID.test(id)||!UUID.test(record.revision)||typeof record.name!=='string'||record.name.length>160||!['user','rafi'].includes(record.owner))throw Error('Neplatný detail komunikácie.');
 const s=record.snapshot;
 if(!s||!s.profile||typeof s.profile!=='object'||!Array.isArray(s.history)||!s.history.length||s.history.length>10000||!s.history.every(m=>['user','other'].includes(m.sender)&&typeof m.text==='string'&&m.text.length<=20000&&Number.isFinite(Date.parse(m.sent_at)))||await hash(s)!==record.snapshot_sha256)throw Error('Prázdny alebo neplatný snapshot.');
 if(typeof record.rafi_draft?.text!=='string'||record.rafi_draft.text.length>10000||typeof record.operator_text!=='string'||record.operator_text.length>10000||typeof record.operator_notes!=='string'||record.operator_notes.length>20000)throw Error('Neplatný pracovný text.');
 if(record.rafi_draft.snapshot_sha256!==record.snapshot_sha256&&record.rafi_draft.status!=='stale')throw Error('Návrh nepatrí k snapshotu.');
 const h=record.handoff;
 if(h){if(!UUID.test(h.id)||!['pending','accepted','stale'].includes(h.status)||h.snapshot_sha256!==record.snapshot_sha256||await hash({snapshot_sha256:record.snapshot_sha256,operator_text:record.operator_text,operator_notes:record.operator_notes,handoff_id:h.id})!==h.context_sha256)throw Error('Neplatné odovzdanie.');}
 return record;
}
function ownerText(record){return record.handoff?.status==='pending'?'Tomy → Rafi: čaká na spracovanie':record.handoff?.status==='stale'?'Tomy: konflikt snapshotu, návrat je zablokovaný':record.owner==='user'?'Komunikáciu riadi Tomy':'Rafi: iba príprava nového návrhu'}
function profileText(value){if(value===null)return '';if(Array.isArray(value))return value.map(profileText).filter(Boolean).join('\n');if(typeof value==='object')return Object.entries(value).map(([key,v])=>{const t=profileText(v);return t?`${({name:'Názov',title:'Pozícia',company:'Firma'})[key]||key}: ${t}`:''}).filter(Boolean).join('\n');return String(value)}
function showConversation(record,sha){
 activeConversation={record,sha};const body=$('conversation-body');body.replaceChildren();
 body.append(element('h2',record.name),element('p',ownerText(record),'conversation-owner'),element('p',`Historický Tinder snapshot · ${record.snapshot.history.length} správ · posledná správa ${new Date(record.snapshot.history.at(-1).sent_at).toLocaleString('sk-SK')}. Nové, zmazané ani WhatsApp správy nemusia byť zahrnuté.`,'hint'));
 const profile=element('details',undefined,'conversation-profile');profile.append(element('summary','Profil'));
 for(const [key,value] of Object.entries(record.snapshot.profile)){const t=profileText(value);if(t)profile.append(element('h4',({name:'Meno',bio:'O nej',jobs:'Práca',schools:'Školy',selected_descriptors:'Charakteristiky',relationship_intent:'Zámer'})[key]||key),element('p',t,'context'))}
 body.append(profile);
 const history=element('details',undefined,'conversation-history');history.append(element('summary','Celá dostupná história'));
 const list=element('ol');for(const m of [...record.snapshot.history].sort((a,b)=>Date.parse(a.sent_at)-Date.parse(b.sent_at))){const row=element('li');row.append(element('strong',m.sender==='user'?'Tomy':record.snapshot.profile.name||'Kontakt'),element('small',new Date(m.sent_at).toLocaleString('sk-SK')),element('p',m.text,'context'));list.append(row)}history.append(list);body.append(history);
 const proposal=element('details',undefined,'conversation-proposal');proposal.append(element('summary',record.rafi_draft.status==='stale'?'Predošlý návrh — vyžaduje prepracovanie':'Návrh Rafiho — neodoslaný'),element('p',record.rafi_draft.text,'context'),element('small','Návrh na tvoju úpravu. Osobné tvrdenia treba overiť; text nie je schválená správa ani záväzok stretnutia.'));body.append(proposal);
 const mapped=conversationIndex.find(c=>c.id===record.id&&c.open_url);if(mapped)appendTinderActions(body,mapped.open_url,mapped.draft);
 const work=conversationWork()[record.id];
 const label=element('label','Tvoj pracovný text — neodoslaný');label.htmlFor='conversation-text';const input=element('textarea');input.id=label.htmlFor;input.rows=6;input.maxLength=10000;input.value=work?.text??record.operator_text;input.oninput=rememberConversationWork;
 const noteLabel=element('label','Nové informácie alebo poznámky pre Rafiho');noteLabel.htmlFor='conversation-notes';const notes=element('textarea');notes.id=noteLabel.htmlFor;notes.rows=4;notes.maxLength=20000;notes.value=work?.notes??record.operator_notes;notes.oninput=rememberConversationWork;
 const locked=record.owner!=='user'||Boolean(record.handoff);input.disabled=locked;notes.disabled=locked;
 const save=element('button','Uložiť pracovný text');save.type='button';save.disabled=locked;save.onclick=()=>saveConversation(false);
 const back=element('button','Vrátiť Rafimu','secondary');back.type='button';back.disabled=locked;back.onclick=()=>saveConversation(true);
 const feedback=element('p',decisionMessages.get(r.id)||'','hint');feedback.id='conversation-feedback';feedback.setAttribute?.('role','status');
 if(work&&work.snapshot_sha256!==record.snapshot_sha256){feedback.textContent='Snapshot sa zmenil. Tvoj text zostal zachovaný; pred odovzdaním vyrieš konflikt.';save.disabled=true;back.disabled=true;}
 body.append(label,input,noteLabel,notes,element('small','Uloženie ani návrat Rafimu správu neodošle. Poznámky sa nezapisujú do histórie ako odoslané správy.'),save,back,feedback);
}
async function openConversation(id){
 if(!token||working||conversationBusy||$('manual-dialog').open||!conversationIndex.some(c=>c.id===id))return;
 conversationBusy=true;message('Načítavam súkromný detail…');
 try{const file=await api(`/contents/operator/conversations/${id}.json?ref=main`),record=await validateConversation(decode(file.content),id);showConversation(record,file.sha);$('conversation-dialog').showModal();message('Súkromný detail bol načítaný.')}
 catch(e){message(e.message||'Detail sa nepodarilo načítať.')}
 finally{conversationBusy=false}
}
async function saveConversation(returnToRafi){
 if(!activeConversation||!token||conversationBusy||activeConversation.record.owner!=='user'||activeConversation.record.handoff)return;
 const text=$('conversation-text').value,notes=$('conversation-notes').value;rememberConversationWork();
 if(returnToRafi&&!confirm('Vrátiť komunikáciu Rafimu na prípravu NOVÉHO návrhu?\n\nPracovný text a poznámky sa zachovajú. Nič sa neodošle a odosielanie zostane pozastavené.'))return;
 conversationBusy=true;
 try{
  const id=activeConversation.record.id,file=await api(`/contents/operator/conversations/${id}.json?ref=main`),record=await validateConversation(decode(file.content),id);
  if(file.sha!==activeConversation.sha||record.revision!==activeConversation.record.revision||record.snapshot_sha256!==activeConversation.record.snapshot_sha256||record.owner!=='user'||record.handoff)throw Error('Detail sa zmenil. Tvoj text zostal lokálne uložený; zavri detail a znovu ho otvor.');
  record.operator_text=text;record.operator_notes=notes;record.revision=crypto.randomUUID();record.updated_at=new Date().toISOString();
  if(returnToRafi){const hid=crypto.randomUUID();record.owner='rafi';record.sync_status='return_pending';record.handoff={id:hid,status:'pending',created_at:record.updated_at,snapshot_sha256:record.snapshot_sha256,context_sha256:await hash({snapshot_sha256:record.snapshot_sha256,operator_text:text,operator_notes:notes,handoff_id:hid})};}
  const saved=await api(`/contents/operator/conversations/${id}.json`,{method:'PUT',body:JSON.stringify({branch:'main',sha:file.sha,message:returnToRafi?'Request private conversation handoff':'Save private operator work text',content:encode(record)})});
  const local=conversationWork();delete local[id];try{localStorage.setItem(CONVERSATION_DRAFTS_KEY,JSON.stringify(local))}catch{}
  showConversation(record,saved.content?.sha||file.sha);$('conversation-feedback').textContent=returnToRafi?'Žiadosť je uložená. Čaká na lokálne spracovanie; nič sa neodoslalo.':'Pracovný text je súkromne uložený. Nič sa neodoslalo.';
 }catch(e){$('conversation-feedback').textContent=e.message||'Uloženie zlyhalo. Pracovný text zostal v tomto zariadení.'}
 finally{conversationBusy=false}
}
$('conversation-close').onclick=()=>{rememberConversationWork();$('conversation-dialog').close();activeConversation=null};
$('conversation-dialog').oncancel=()=>{rememberConversationWork();activeConversation=null};

function validateContacts(data){
 if(data.schema_version!==1||!Array.isArray(data.names)||data.names.length>2000||!data.names.every(name=>typeof name==='string'&&name.length<=160&&name.trim().length>0&&!/[\u0000-\u001f]/.test(name))||new Set(data.names).size!==data.names.length)throw Error('Invalid contact list');
 const assigned=data.paired_names,unassigned=data.unpaired_names;
 if(assigned!==undefined||unassigned!==undefined){
  if(!Array.isArray(assigned)||!Array.isArray(unassigned))throw Error('Invalid contact groups');
  const combined=[...assigned,...unassigned];
  if(combined.length!==data.names.length||new Set(combined).size!==combined.length||!combined.every(name=>data.names.includes(name)))throw Error('Invalid contact groups');
 }
 const manual=data.manual_names||[];
 if(!Array.isArray(manual)||new Set(manual).size!==manual.length||!manual.every(name=>data.names.includes(name)))throw Error('Invalid manual contacts');
 return data;
}
function applyContacts(data){whatsappNames=data.names;whatsappUnassigned=data.unpaired_names===undefined?[...data.names]:data.unpaired_names;whatsappManual=data.manual_names||[];whatsappListStatus='Uložené WhatsApp kontakty.'}
async function loadWhatsAppNames(){
 try{const file=await api('/contents/operator/whatsapp-contacts.json?ref=main');applyContacts(validateContacts(decode(file.content)));const ok=await loadWhatsAppAutomation();render();return ok}
 catch(e){whatsappListStatus=e.status===404?'Zoznam kontaktov zatiaľ nie je pripravený.':'Kontakty sa neobnovili; zobrazený zoznam môže byť starší.'}
 render();return false;
}
export function instagramChatLink(contact){
 if(typeof contact?.username!=='string'||!/^[A-Za-z0-9_.]{1,30}$/.test(contact.username))throw Error('Neplatné Instagram meno.');
 return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent||'')?'https://ig.me/m/'+contact.username:contact.open_url;
}
const INSTAGRAM_CONTROL_PATH='/contents/operator/instagram-automation.json';
function validInstagramStatus(s){return freshAutomation(s)&&s.contacts&&typeof s.contacts==='object'&&!Array.isArray(s.contacts)&&Object.entries(s.contacts).every(([u,v])=>/^[A-Za-z0-9_.]{1,30}$/.test(u)&&v&&typeof v.enabled==='boolean')}
async function loadInstagramAutomation(){
 try{const doc=decode((await api(INSTAGRAM_CONTROL_PATH+'?ref=main')).content);if(doc.schema_version!==1||!validInstagramStatus(doc.status))throw Error('Neplatný stav Instagramu.');if(!token)return false;instagramControl=doc.status;instagramControlError='';instagramPending=doc.request&&doc.request.id!==doc.status.receipt?.id&&Date.parse(doc.request.expires_at)>Date.now()?(doc.request.username||'*'):false;instagramPendingUntil=instagramPending?Date.parse(doc.request.expires_at):0;if(!instagramPending)instagramDesired=null;else if(doc.request?.username)instagramDesired=doc.request.enabled;return true}catch{instagramControlError='Stav Instagramu sa neobnovil. Zobrazuje sa posledný známy stav; prepnutie ho najprv overí.';if(instagramPendingUntil<=Date.now()){instagramPending=false;instagramDesired=null;instagramPendingUntil=0}return false}
}
let instagramWatch=0;
async function watchInstagramConfirmation(id){
 const generation=++instagramWatch;
 for(const delay of [2000,5000,10000,20000,30000]){
  await wait(delay);if(generation!==instagramWatch||!token||!instagramPending)return;
  await loadInstagramAutomation();render();
  if(!instagramControl){message('Potvrdenie z MacBooku sa nepodarilo načítať. Skús synchronizáciu.');return}
  if(!instagramPending){message(instagramControl.receipt?.id===id&&instagramControl.receipt.result==='applied'?'Nastavenie Instagram chatu je potvrdené z MacBooku.':'Zmena nebola potvrdená. Zobrazuje sa posledný overený stav.');return}
 }
 message('Zmena čaká na MacBook. Skontroluj ju tlačidlom synchronizácie.');
}
async function changeInstagramAutomation(username){
 if(!token||instagramSaving)return;
 if(instagramPending&&instagramPendingUntil>Date.now()){message('Predošlá zmena ešte čaká na MacBook.');return}
 const known=instagramControl?.contacts?.[username];let desired=known?!known.enabled:null;
 instagramDesired=desired;instagramPending=username;instagramPendingUntil=Date.now()+120000;instagramSaving=true;instagramControlError='';render();
 try{
  const file=await api(INSTAGRAM_CONTROL_PATH+'?ref=main'),doc=decode(file.content);
  if(doc.schema_version!==1||!validInstagramStatus(doc.status))throw Error('Stav Instagramu sa nepodarilo overiť. Skús prepínač znova.');
  if(!doc.status.contacts[username])throw Error('Automatizácia pre tento chat zatiaľ nie je povolená na MacBooku.');
  if(doc.request&&doc.request.id!==doc.status.receipt?.id&&Date.parse(doc.request.expires_at)>Date.now())throw Error('Predošlá zmena ešte čaká na MacBook.');
  if(desired===null)desired=!doc.status.contacts[username].enabled;
  instagramControl=doc.status;instagramDesired=desired;
  doc.request={id:crypto.randomUUID(),operator:'Tomy',username,enabled:desired,expected_revision:doc.status.revision,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+120000).toISOString()};
  instagramPendingUntil=Date.parse(doc.request.expires_at);
  await api(INSTAGRAM_CONTROL_PATH,{method:'PUT',body:JSON.stringify({branch:'main',sha:file.sha,message:'Request Instagram chat autopilot change',content:encode(doc)})});
  message('Zmena uložená. Čakám na potvrdenie z MacBooku.');watchInstagramConfirmation(doc.request.id);
 }catch(e){instagramPending=false;instagramDesired=null;instagramPendingUntil=0;instagramControlError=e.message;message(e.message)}
 finally{instagramSaving=false;render()}
}
const WHATSAPP_CONTROL_PATH='/contents/operator/whatsapp-automation.json';
function validWhatsAppStatus(s){return freshAutomation(s)&&s.contacts&&typeof s.contacts==='object'&&!Array.isArray(s.contacts)&&Object.entries(s.contacts).every(([u,v])=>typeof u==='string'&&u.length>0&&u.length<=160&&v&&typeof v.enabled==='boolean')}
async function loadWhatsAppAutomation(){
 try{const doc=decode((await api(WHATSAPP_CONTROL_PATH+'?ref=main')).content);if(doc.schema_version!==1||!validWhatsAppStatus(doc.status))throw Error('Neplatný stav WhatsAppu.');if(!token)return false;whatsappControl=doc.status;whatsappControlError='';whatsappPending=doc.request&&doc.request.id!==doc.status.receipt?.id&&Date.parse(doc.request.expires_at)>Date.now()?(doc.request.username||'*'):false;whatsappPendingUntil=whatsappPending?Date.parse(doc.request.expires_at):0;if(!whatsappPending)whatsappDesired=null;else if(doc.request?.username)whatsappDesired=doc.request.enabled;return true}catch{whatsappControlError='Stav WhatsAppu sa neobnovil. Zobrazuje sa posledný známy stav; prepnutie ho najprv overí.';if(whatsappPendingUntil<=Date.now()){whatsappPending=false;whatsappDesired=null;whatsappPendingUntil=0}return false}
}
let whatsappWatch=0;
async function watchWhatsAppConfirmation(id){
 const generation=++whatsappWatch;
 for(const delay of [2000,5000,10000,20000,30000]){
  await wait(delay);if(generation!==whatsappWatch||!token||!whatsappPending)return;
  await loadWhatsAppAutomation();render();
  if(!whatsappControl){message('Potvrdenie z MacBooku sa nepodarilo načítať. Skús synchronizáciu.');return}
  if(!whatsappPending){message(whatsappControl.receipt?.id===id&&whatsappControl.receipt.result==='applied'?'Nastavenie WhatsApp chatu je potvrdené z MacBooku.':'Zmena nebola potvrdená. Zobrazuje sa posledný overený stav.');return}
 }
 message('Zmena čaká na MacBook. Skontroluj ju tlačidlom synchronizácie.');
}
async function changeWhatsAppAutomation(username){
 if(!token||whatsappSaving)return;
 if(whatsappPending&&whatsappPendingUntil>Date.now()){message('Predošlá zmena ešte čaká na MacBook.');return}
 const known=whatsappControl?.contacts?.[username];let desired=known?!known.enabled:null;
 whatsappDesired=desired;whatsappPending=username;whatsappPendingUntil=Date.now()+120000;whatsappSaving=true;whatsappControlError='';render();
 try{
  const file=await api(WHATSAPP_CONTROL_PATH+'?ref=main'),doc=decode(file.content);
  if(doc.schema_version!==1||!validWhatsAppStatus(doc.status))throw Error('Stav WhatsAppu sa nepodarilo overiť. Skús prepínač znova.');
  if(!doc.status.contacts[username])throw Error('Automatizácia pre tento chat zatiaľ nie je povolená na MacBooku.');
  if(doc.request&&doc.request.id!==doc.status.receipt?.id&&Date.parse(doc.request.expires_at)>Date.now())throw Error('Predošlá zmena ešte čaká na MacBook.');
  if(desired===null)desired=!doc.status.contacts[username].enabled;
  whatsappControl=doc.status;whatsappDesired=desired;
  doc.request={id:crypto.randomUUID(),operator:'Tomy',username,enabled:desired,expected_revision:doc.status.revision,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+120000).toISOString()};
  whatsappPendingUntil=Date.parse(doc.request.expires_at);
  await api(WHATSAPP_CONTROL_PATH,{method:'PUT',body:JSON.stringify({branch:'main',sha:file.sha,message:'Request WhatsApp chat autopilot change',content:encode(doc)})});
  message('Zmena uložená. Čakám na potvrdenie z MacBooku.');watchWhatsAppConfirmation(doc.request.id);
 }catch(e){whatsappPending=false;whatsappDesired=null;whatsappPendingUntil=0;whatsappControlError=e.message;message(e.message)}
 finally{whatsappSaving=false;render()}
}
export function instagramActivityText(latest,now=Date.now()){
 if(!latest)return 'Čas poslednej správy nedostupný';
 const arrow=latest.direction==='incoming'?'↓':'↑';
 return arrow+' '+(latest.at?waitingDuration(latest.at,now):'Čas nedostupný');
}
function appendInstagramActivity(row,contact){
 const latest=contact.last_message,box=element('div',undefined,'instagram-activity'+(latest?' is-'+latest.direction:''));
 const clock=element('time',instagramActivityText(latest),'instagram-message-time');
 if(latest?.at){clock.dateTime=latest.at;instagramTimeElements.push([clock,latest])}
 clock.title=latest?.at?(latest.time_source==='send_confirmation'?'Čas od potvrdeného odoslania: ':'Čas poslednej správy: ')+new Date(latest.at).toLocaleString('sk-SK'):'';
 box.append(clock,element('span',latest?(latest.direction==='incoming'?'Čaká na našu odpoveď':'Čakáme na odpoveď'):'Posledná správa ešte nie je načítaná','hint'));row.append(box);
}
export function validateInstagramContacts(data){
 if(data?.schema_version!==1||!Array.isArray(data.contacts)||data.contacts.length>1000)throw Error('Neplatné Instagram kontakty.');
 const ids=new Set();return data.contacts.map(c=>{
  if(!c||typeof c.name!=='string'||!c.name.trim()||c.name.length>160||!['paired','unpaired'].includes(c.state))throw Error('Neplatný Instagram kontakt.');
  if(c.state==='unpaired'||(c.api_verified===true&&c.open_url==='https://ig.me/m/'+c.username)){
   if(c.api_verified===true){
    if(typeof c.username!=='string'||!/^[A-Za-z0-9_.]{1,30}$/.test(c.username)||c.open_url!=='https://ig.me/m/'+c.username||ids.has('api:'+c.username))throw Error('Neplatné Instagram API párovanie.');
    ids.add('api:'+c.username);return {name:c.name,state:'paired',api_verified:true,username:c.username,open_url:c.open_url};
   }
   return {name:c.name,state:c.state};
  }
  if(typeof c.username!=='string'||!/^[A-Za-z0-9_.]{1,30}$/.test(c.username)||typeof c.thread_id!=='string'||!/^\d{5,30}$/.test(c.thread_id)||ids.has(c.thread_id)||c.open_url!=='https://www.instagram.com/direct/t/'+c.thread_id+'/')throw Error('Neplatné Instagram párovanie.');
  let latest=null;
  if(c.last_message!=null){const m=c.last_message;if(!['incoming','outgoing'].includes(m.direction)||!['message','send_confirmation'].includes(m.time_source)||(m.at!==null&&(typeof m.at!=='string'||!/(Z|[+-]\d{2}:\d{2})$/.test(m.at)||!Number.isFinite(Date.parse(m.at))||Date.parse(m.at)>Date.now()+60000)))throw Error('Neplatný čas Instagram správy.');latest={direction:m.direction,at:m.at,time_source:m.time_source}}
  ids.add(c.thread_id);return {name:c.name,state:c.state,username:c.username,thread_id:c.thread_id,open_url:c.open_url,...(latest?{last_message:latest}:{})};
 });
}
async function loadInstagramContacts(){
 try{const file=await api('/contents/operator/instagram-contacts.json?ref=main'),rows=validateInstagramContacts(decode(file.content));if(token)instagramContacts=rows;const ok=await loadInstagramAutomation();render();return ok}catch(e){if(e.status===404)instagramContacts=[]}
 render();return false;
}
export function validateInactiveChats(data){
 if(data?.schema_version!==1||!projectionFresh(data.updated_at)||!Array.isArray(data.chats)||data.chats.length>10000||data.total!==data.chats.length||!Number.isSafeInteger(data.pending)||data.pending!==data.chats.filter(c=>c?.state==='reactivation_pending').length)throw Error('Neplatný alebo zastaraný zoznam neaktívnych chatov.');
 const ids=new Set(),rows=data.chats.map(c=>{if(!c||typeof c.match_id!=='string'||!/^[A-Za-z0-9_-]{3,160}$/.test(c.match_id)||ids.has(c.match_id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>160||!['inactive','reactivation_pending'].includes(c.state))throw Error('Neplatný neaktívny chat.');ids.add(c.match_id);const open_url=validateTinderChatUrl(c.open_url);if(new URL(open_url).pathname!=='/app/messages/'+c.match_id)throw Error('Nesúhlasí odkaz na chat.');return {...c,name:c.name.trim(),open_url}});const p=data.sending_progress;if(p!==undefined&&p!==null&&(!Number.isSafeInteger(p.sent)||!Number.isSafeInteger(p.total)||p.sent<0||p.total<1||p.sent>p.total))throw Error('Neplatný priebeh odosielania.');return {rows,updated_at:data.updated_at,sending_progress:p||null};
}
async function loadInactiveChats(){
 try{const value=embeddedInactive&&projectionFresh(embeddedInactive.updated_at)?embeddedInactive:decode((await api('/contents/operator/tinder-inactive.json?ref=main')).content);const projection=validateInactiveChats(value);if(!token)return;inactiveChats=projection.rows;inactiveSendingProgress=projection.sending_progress;inactiveStatus=projection.rows.length?'Aktuálny zoznam podľa presných match ID.':'Žiadne neaktívne chaty.';render();return true}
 catch{inactiveChats=[];inactiveStatus='Zoznam neaktívnych chatov nie je čerstvý. Staré údaje boli skryté; skús synchronizáciu znova.'}
 render();return false;
}
let selectedManualContact=null;
function showManualChoice(name){
 const detail=conversationIndex.find(c=>c.name===name);if(detail)return openConversation(detail.id);
 if(working||!token||!whatsappNames.includes(name)||$('manual-dialog').open)return;
 selectedManualContact=name;$('manual-contact-name').textContent=name;$('manual-dialog').showModal();
}
function contactEntry(name,manual=false){
 const row=element('li'),button=element('button',name,'contact-name');const detail=conversationIndex.find(c=>c.name===name);if(detail)button.onclick=()=>openConversation(detail.id);button.type='button';button.disabled=working;
 button.setAttribute?.('aria-label',`${name} — podržať pre voľbu Manuálne`);
 let hold=null,start=null;
 const cancel=()=>{if(hold!==null)clearTimeout(hold);hold=null;start=null};
 button.onpointerdown=e=>{if(e.button!==undefined&&e.button!==0)return;cancel();start=[e.clientX,e.clientY];hold=setTimeout(()=>{hold=null;showManualChoice(name)},600)};
 button.onpointermove=e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>10)cancel()};
 button.onpointerup=cancel;button.onpointercancel=cancel;button.onpointerleave=cancel;
 button.oncontextmenu=e=>{e.preventDefault();cancel();showManualChoice(name)};
 button.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();detail?openConversation(detail.id):showManualChoice(name)}};
 const head=element('div',undefined,'instagram-chat-heading');head.append(button);
 const state=whatsappControl?.contacts?.[name],pending=whatsappPending===name,checked=state?.enabled===true;
 const toggle=element('button',checked?'ON':'OFF','instagram-toggle');toggle.type='button';
 toggle.setAttribute?.('role','switch');toggle.setAttribute?.('aria-label','Automatické odpovede WhatsApp pre '+name);
 toggle.setAttribute?.('aria-checked',String(checked));toggle.setAttribute?.('aria-busy',String(pending));
 toggle.disabled=!token||whatsappSaving||Boolean(whatsappPending)||!state;
 toggle.title=!state?'Autopilot pre kontakt ešte nie je pripravený':pending?'Čaká na potvrdenie z MacBooku':'Autopilot WhatsApp';
 toggle.onclick=e=>{e.preventDefault();e.stopPropagation();changeWhatsAppAutomation(name)};head.append(toggle);row.append(head);
 if(manual){const mapped=conversationIndex.filter(c=>c.name===name&&c.open_url);if(mapped.length===1)appendTinderActions(row,mapped[0].open_url,mapped[0].draft)}
 return row;
}
async function saveManualChoice(manual){
 const name=selectedManualContact;$('manual-dialog').close();selectedManualContact=null;
 if(working||!token||!name)return;
 working=true;render();
 try{
  const file=await api('/contents/operator/whatsapp-contacts.json?ref=main'),data=validateContacts(decode(file.content));
  if(!data.names.includes(name))throw Error('Kontakt sa zmenil. Obnov zoznam.');
  const names=new Set(data.manual_names||[]);const before=names.has(name);manual?names.add(name):names.delete(name);
  if(before!==manual){data.manual_names=data.names.filter(n=>names.has(n));await api('/contents/operator/whatsapp-contacts.json',{method:'PUT',body:JSON.stringify({branch:'main',sha:file.sha,message:'Set operator manual contact preference',content:encode(data)})})}
  applyContacts(data);message(manual?'Kontakt je v menu Manuálne.':'Kontakt sa vrátil do pôvodného zoznamu.');
 }catch(e){message(e.message||'Voľbu sa nepodarilo uložiť. Zopakuj synchronizáciu.')}
 finally{working=false;render()}
}
$('manual-yes').onclick=()=>saveManualChoice(true);
$('manual-no').onclick=()=>saveManualChoice(false);
$('manual-close').onclick=()=>{$('manual-dialog').close();selectedManualContact=null};
$('manual-dialog').oncancel=()=>{selectedManualContact=null};

const AUTOMATION_PATH='/contents/operator/tinder-automation.json';
const AUTOMATION_PENDING_KEY='iphone-lab-automation-pending-v1';
let automationState=null,automationSaving=false,automationPending=null;
try{automationPending=JSON.parse(localStorage.getItem(AUTOMATION_PENDING_KEY)||'null')}catch{}
function saveAutomationPending(value){automationPending=value;try{if(value)localStorage.setItem(AUTOMATION_PENDING_KEY,JSON.stringify(value));else localStorage.removeItem(AUTOMATION_PENDING_KEY)}catch{}}
function freshAutomation(s){return s&&typeof s.enabled==='boolean'&&/^[a-f0-9]{64}$/.test(s.revision)&&Number.isFinite(Date.parse(s.checked_at))&&Date.parse(s.checked_at)<=Date.now()+30000}
async function loadTinderAutomation(){
 try{
  const file=await api('/contents/operator/tinder-automation.json?ref=main');if(!token)return;
  const doc=decode(file.content);
  if(doc.schema_version!==1||!freshAutomation(doc.status))throw Error('Neplatný stav automatizácie.');
  showAutomation(doc.status,'Stav automatizácie overený samostatne; prehľad chatov sa neobnovil.');
 }catch{showAutomation(null,'Stav automatizácie sa nepodarilo overiť. Skús synchronizáciu.');}
}
function showAutomation(s,error=''){
 automationState=freshAutomation(s)?s:null;
 const button=$('tinder-automation-toggle');
 button.setAttribute?.('aria-checked',String(automationState?.enabled===true));
 button.disabled=!token||!automationState||automationSaving||!!automationPending;
 button.textContent=automationState?(automationState.enabled?'Zapnuté':'Vypnuté'):'Stav neznámy';
 let notice=error;
 if(automationPending&&s?.receipt?.id===automationPending.id){
  notice=s.receipt.result==='applied'?'Zmena potvrdená MacBookom.':s.receipt.result==='expired'?'Požiadavka vypršala. Zopakuj zmenu.':'Stav sa medzitým zmenil. Skontroluj ho a zopakuj zmenu.';
  saveAutomationPending(null);button.disabled=!token||!automationState||automationSaving;
 }else if(automationPending&&automationState&&Date.parse(s.checked_at)>Date.parse(automationPending.expires_at)){
  saveAutomationPending(null);notice='Potvrdenie zmeny neprišlo včas. Skontroluj stav a zopakuj zmenu.';button.disabled=!token||automationSaving;
 }
 $('tinder-automation-status').textContent=automationPending?'Čakám na potvrdenie z MacBooku… Zobrazený prepínač je posledný potvrdený stav.':notice||(automationState?`Potvrdené na MacBooku: ${new Date(s.checked_at).toLocaleTimeString('sk-SK')}.`:'Aktuálny stav sa nepodarilo overiť. Skontroluj pripojenie MacBooku.');
}
$('tinder-automation-toggle').onclick=async()=>{
 if(!token||automationSaving||automationPending||!freshAutomation(automationState))return;
 const enabled=!automationState.enabled;
 if(!confirm(enabled?'Zapnúť automatické odpovedanie Tinder + Rafi podľa existujúcich pravidiel?':'Vypnúť nové automatické spracovanie a odosielanie Tinder + Rafi? Už odoslanú správu nemožno vrátiť.'))return;
 automationSaving=true;let failure='';showAutomation(automationState,'Odosielam požiadavku…');
 try{
  const file=await api(AUTOMATION_PATH+'?ref=main'),data=decode(file.content);
  if(data.schema_version!==1||!freshAutomation(data.status)||data.status.revision!==automationState?.revision)throw Error('Stav sa zmenil. Obnov panel a skús znova.');
  if(data.request&&data.request.id!==data.status.receipt?.id&&Date.parse(data.request.expires_at)>Date.now())throw Error('Predchádzajúca zmena ešte čaká na potvrdenie.');
  const request={id:crypto.randomUUID(),operator:'Tomy',enabled,expected_revision:data.status.revision,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+120000).toISOString()};
  data.request=request;
  // Keep the ID even on an uncertain HTTP response; never blindly retry a write.
  saveAutomationPending({id:request.id,expires_at:request.expires_at});
  await api(AUTOMATION_PATH,{method:'PUT',body:JSON.stringify({branch:'main',sha:file.sha,message:'Request Tinder automation change',content:encode(data)})});
  showAutomation(automationState);
 }catch(e){failure=e.message||'Zmenu sa nepodarilo potvrdiť.'}
 finally{automationSaving=false;await loadProgress();showAutomation(automationState,failure)}
};
export function bridgeHealthMessage(health){
 if(!health||!['ok','partial','error','deferred','sync_failed','sync_timeout','credential_unavailable','macos_file_access_blocked'].includes(health.state)||!Number.isFinite(Date.parse(health.checked_at)))return 'Stav synchronizácie s MacBookom zatiaľ nie je dostupný.';
 const stamp=Date.parse(health.checked_at);if(stamp>Date.now()+30000)return 'Stav synchronizácie sa nepodarilo overiť.';
 if(Date.now()-stamp>20*60000)return 'Údaje z MacBooku sú staršie než 20 minút. Synchronizácia môže byť prerušená.';
 const when=health.progress_success_at&&Number.isFinite(Date.parse(health.progress_success_at))?' · potvrdené doručenie '+new Date(health.progress_success_at).toLocaleTimeString('sk-SK'):'';
 return (health.state==='ok'?'Synchronizácia s MacBookom funguje.':health.state==='partial'?'Panel sa synchronizuje; iná časť bridge hlási chybu.':health.state==='deferred'?'Synchronizácia čaká na povolený ďalší pokus.':'Synchronizácia s MacBookom hlási chybu.')+when;
}
export function validateNoActionDetails(rows){
 if(rows===undefined)return [];
 if(!Array.isArray(rows)||rows.length>10000)throw Error('Neplatné uzavreté chaty.');const ids=new Set();
 return rows.map(row=>{if(!row||typeof row.case_id!=='string'||!/^[A-Za-z0-9_-]{1,160}$/.test(row.case_id)||ids.has(row.case_id)||row.state!=='no_action'||typeof row.name!=='string'||!row.name.trim()||row.name.length>120||typeof row.reason!=='string'||!row.reason.trim()||row.reason.length>1000)throw Error('Neplatný uzavretý chat.');validateTinderChatUrl(row.open_url);if(row.waiting_since!==undefined&&(typeof row.waiting_since!=='string'||!Number.isFinite(Date.parse(row.waiting_since))||Date.parse(row.waiting_since)<=0||Date.parse(row.waiting_since)>Date.now()+300000))throw Error('Neplatný čas prijatej správy.');ids.add(row.case_id);return row}).filter(row=>row.waiting_since&&Date.now()-Date.parse(row.waiting_since)<=3*86400000).sort((a,b)=>(a.waiting_since?Date.parse(a.waiting_since):Infinity)-(b.waiting_since?Date.parse(b.waiting_since):Infinity)||a.case_id.localeCompare(b.case_id));
}
export function renderChannelTotals(channels,unavailable='Počet evidovaných odoslaní zatiaľ nie je dostupný.'){
 for(const channel of ['instagram','whatsapp']){
  const data=channels?.[channel],count=$(channel+'-overall-count'),meter=$(channel+'-overall-meter');
  const valid=data?.available===true&&Number.isSafeInteger(data.sent)&&data.sent>=0&&Number.isSafeInteger(data.in_resolution)&&data.in_resolution>=0&&data.sent+data.in_resolution<=1000000;
  count.textContent=valid?`Odoslané celkovo: ${data.sent} · V riešení: ${data.in_resolution}`:unavailable;
  meter.max=valid?Math.max(1,data.sent+data.in_resolution):1;meter.value=valid?data.sent:0;meter.setAttribute?.('aria-valuetext',valid?String(data.sent):'Údaj nedostupný');
 }
}
function loadProgress(){if(!progressLoading)progressLoading=readProgress().finally(()=>{progressLoading=null});return progressLoading}
async function readProgress(){
 try{
  const file=await api('/contents/operator/tinder-progress.json?ref=main');if(!token)return;const p=decode(file.content);
  if(p.schema_version!==1||p.scope!=='initial_round'||!['sent','total','blocked','ready','uncertain','stale'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0&&p[k]<=100000)||p.sent>p.total||!projectionFresh(p.updated_at))throw Error('Invalid or stale progress');const closed=validateNoActionDetails(p.no_action_details);const chats=chatProjections(p);await applyOperatorInbox(p);noActionChats=closed;await loadNoActionRefresh();progressUpdatedAt=p.updated_at;embeddedInactive=p.inactive_projection?{...p.inactive_projection,updated_at:p.updated_at}:null;bridgeHealthText=bridgeHealthMessage(p.bridge_health);incomingScannedAt=Number.isFinite(Date.parse(p.incoming_scanned_at))&&Date.parse(p.incoming_scanned_at)<=Date.now()+30000?p.incoming_scanned_at:null;renderWaiting(chats.waiting,chats.waitingCount);renderActive(chats.active);
  showAutomation(p.automation);
  renderChannelTotals(p.channels);
  const batchOk=['current_batch_total','current_batch_sent','current_batch_resolved','current_batch_in_resolution'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)&&p.current_batch_resolved<=p.current_batch_total;
  if(Number.isSafeInteger(p.messages_sent_overall)&&p.messages_sent_overall>=0){
   $('tinder-overall-count').textContent=`Odoslané celkovo: ${p.messages_sent_overall}`;
   const q=p.quality_v4;
   if(Array.isArray(p.technical_alerts)){
    const why={unchanged:'nezmenená história · prever posledný návrh a limit pokusov',no_live_history:'bez histórie · over, či zhoda ešte existuje',unverified:'neoverená história · obnov posledné správy a skontroluj autora'};
    for(const a of p.technical_alerts){
     if(!a||!['intro','reply'].includes(a.kind)||!Object.hasOwn(why,a.reason)||!/^[a-f0-9]{10}$/.test(a.ref)||!Number.isSafeInteger(a.hours)||a.hours<0)continue;
     $('tinder-overall-count').append(element('p',`Technická kontrola · ${a.kind==='intro'?'úvodná správa':'odpoveď'} · ${a.hours} h · ${why[a.reason]} · ${a.ref}`));
    }
   }
   if(q&&['at','up','flat','down','switches','multiple','edits'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0)&&Math.abs(Date.now()/1000-q.at)<172800){
    $('tinder-overall-count').append(element('small',` · Vývoj hodnotenia po kontaktoch ↑ ${q.up} → ${q.flat} ↓ ${q.down} · Preveriť zmenu témy ${q.switches} · Krátke odpovede na viac otázok ${q.multiple} · Overené vyjadrenia ${q.edits}`));
   }
   if(q&&['at','streaks','one_sided','links','live_cases','live_calls','uncached','live_ms'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0)&&Math.abs(Date.now()/1000-q.at)<172800){
     const n=q.live_cases;
     const usage=n?`Merané odpovede ${n} · priemer ${(q.live_calls/n).toFixed(2)} volaní · ${Math.round(q.uncached/n)} tokenov bez cache · ${(q.live_ms/n/1000).toFixed(1)} s`:'Čaká sa na merania';
     $('tinder-overall-count').append(element('small',` · ${usage} · História s otázkou a reakciou ${q.links} · Série otázok ${q.streaks} · Možná jednostrannosť ${q.one_sided}`));
   }
   if(q&&['at','ui_pairs','ui_differences','weekly_alerts','personal'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0)&&Math.abs(Date.now()/1000-q.at)<172800){
     const check=q.ui_pairs?`Porovnané reakcie ${q.ui_pairs}, rozdiely ${q.ui_differences}`:'Zhoda reakcií s aplikáciou zatiaľ neoverená';
     $('tinder-overall-count').append(element('small',` · ${check} · Vlastné vzorky ${q.personal} · Týždenné upozornenia ${q.weekly_alerts}`));
   }
   if(q&&['at','hearts','likes','reviews','verified'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0)&&Math.abs(Date.now()/1000-q.at)<172800){
     $('tinder-overall-count').append(element('small',` · História TI (${new Date(q.at*1000).toLocaleString('sk-SK')}) · ❤️ na správe ${q.hearts} · všeobecné lajky ${q.likes} · možné opakovania ${q.reviews} · hodnotené odpovede RAFI ${q.verified}`));
   }
   $('tinder-overall-meter').max=Math.max(1,p.messages_sent_overall+(batchOk?p.current_batch_in_resolution:0));$('tinder-overall-meter').value=p.messages_sent_overall;
  }else $('tinder-overall-count').textContent='Celkový údaj zatiaľ nie je dostupný.';
  $('tinder-count').textContent=batchOk?(p.current_batch_source==='manual'?`Aktuálna várka: ${p.current_batch_sent} / ${p.current_batch_total} odoslaných`:`Aktuálna várka: ${p.current_batch_resolved} / ${p.current_batch_total} vybavených`):'Údaj o aktuálnej várke zatiaľ nie je dostupný.';
  $('tinder-meter').max=batchOk?(p.current_batch_total||1):1;$('tinder-meter').value=batchOk?p.current_batch_resolved:0;
  $('tinder-detail').textContent=batchOk?`Aktuálne v riešení: ${p.current_batch_in_resolution}${Number.isSafeInteger(p.current_batch_held)&&p.current_batch_held>0?' · Držané: '+p.current_batch_held:''} · Z várky odoslané: ${p.current_batch_sent} · Posledná zmena: ${new Date(p.updated_at).toLocaleString('sk-SK')} · Načítané: ${new Date().toLocaleTimeString('sk-SK')}`:'Obnovenie aktuálnej várky zlyhalo.';
  $('tinder-eta').textContent=Number.isSafeInteger(p.current_batch_held)&&p.current_batch_held>0?`${p.current_batch_held} prípady zostávajú držané. Odhad dokončenia zatiaľ nie je dostupný.`:p.phase==='complete'?'Séria je dokončená.':p.phase==='paused'?'Odosielanie je pozastavené.':p.phase==='awaiting_operator'?'Odhad dokončenia: čaká na tvoje odpovede.':p.phase==='attention'?'Pokračovanie potrebuje kontrolu.':Number.isFinite(p.eta_seconds)&&p.eta_seconds>=0?`Odhad zostávajúceho času: približne ${Math.max(1,Math.ceil(p.eta_seconds/60))} min.`:'Odhad sa zobrazí po získaní aktuálneho tempa odosielania.';
  return true;
 }catch{await loadTinderAutomation();const kept=preserveProgressOnFailure();$('tinder-overall-count').textContent='Aktuálny počet nie je overený.';$('tinder-count').textContent='Aktuálny stav nie je overený.';$('tinder-overall-meter').value=0;$('tinder-meter').value=0;renderChannelTotals(null,'Aktuálny počet nie je overený.');$('tinder-detail').textContent=kept?'Obnovenie zlyhalo. Zobrazené sú iba ešte čerstvé údaje.':'Obnovenie zlyhalo. Zastarané chaty boli skryté.';$('tinder-eta').textContent='Skontroluj pripojenie MacBooku a zopakuj synchronizáciu.';return false}
}
export function validateRequestStatus(data){const chat_links=data?.chat_links===undefined?{}:data.chat_links,chat_actions=data?.chat_actions===undefined?{}:data.chat_actions;if(data?.schema_version!==1||!Array.isArray(data.inactive_ids)||data.inactive_ids.length>10000||!data.inactive_ids.every(id=>UUID.test(id))||!chat_links||typeof chat_links!=='object'||Array.isArray(chat_links)||Object.keys(chat_links).length>100||!chat_actions||typeof chat_actions!=='object'||Array.isArray(chat_actions)||Object.keys(chat_actions).length>100)throw Error('Stav aktívnych dotazov má neplatný formát.');const links=new Map(),actions=new Map();for(const [id,url] of Object.entries(chat_links)){if(!UUID.test(id))throw Error('Stav aktívnych dotazov má neplatný formát.');links.set(id,validateTinderChatUrl(url))}for(const [id,action] of Object.entries(chat_actions)){if(!UUID.test(id)||!action||typeof action!=='object'||Object.keys(action).some(k=>!['open_url','draft'].includes(k))||typeof action.draft!=='string'||!action.draft.trim()||action.draft.length>1500)throw Error('Stav aktívnych dotazov má neplatný formát.');const open_url=validateTinderChatUrl(action.open_url);if(links.get(id)!==open_url)throw Error('Stav aktívnych dotazov má neplatný formát.');actions.set(id,{open_url,draft:action.draft})}return {inactive:new Set(data.inactive_ids),links,actions}}
async function requestStatus(){const file=await api('/contents/operator/request-status.json?ref=main'),data=decode(file.content),status=validateRequestStatus(data);if(data.operator_questions!==undefined||data.instagram_operator_questions!==undefined){await applyOperatorInbox({operator_questions:data.operator_questions,instagram_operator_questions:data.instagram_operator_questions,operator_inactive_ids:[...new Set([...inactiveRequestIds,...status.inactive])]},true)}return status}
async function refresh(){
 const controller=new AbortController();refreshController=controller;
 const timer=setTimeout(()=>controller.abort(),REFRESH_TIMEOUT_MS);
 try{await loadVpnSnapshot();return await refreshContents()}catch(e){if(controller.signal.aborted)throw Error('Obnovenie trvalo príliš dlho. Skontroluj spojenie a zopakuj synchronizáciu.');throw e}
 finally{vpnSnapshot=null;clearTimeout(timer);if(refreshController===controller)refreshController=null}
}
async function refreshContents(){const missing=[...(vpnSnapshot?.projection_errors||[])];let questionsOk=false;try{if(await loadProgress()===false)missing.push('Priebeh chatov');const status=await requestStatus(),inactive=status.inactive;inactiveRequestIds=new Set([...inactiveRequestIds,...inactive]);items=items.filter(i=>!inactiveRequestIds.has(i.record.request.id));const list=await api(`/contents/${PREFIX}?ref=main`);if(!Array.isArray(list)||list.length>=1000)throw Error('Fronta má neplatný formát alebo prekročila limit.');const files=list.filter(f=>f.type==='file'&&UUID.test(f.name.replace(/\.json$/,''))&&f.name.endsWith('.json')&&!inactive.has(f.name.slice(0,-5)));if(files.length>100)throw Error('Fronta prekročila 100 záznamov. Najprv archivuj vybavené požiadavky.');const next=[];for(const f of files){const id=f.name.slice(0,-5),open_url=status.links.get(id),action=status.actions.get(id);const previous=items.find(i=>i.record.request.id===id&&i.sha===f.sha);if(previous){next.push({...previous,...(open_url?{open_url}:{open_url:null}),...(action?{draft:action.draft}:{draft:null})});continue}const file=await api(`/contents/${PREFIX}/${id}.json?ref=main`),record=await validate(decode(file.content),id);next.push({sha:file.sha,record,...(open_url&&['tinder','rafi','inactive'].includes(record.request.source)?{open_url,draft:action?.draft??null}:{})})}for(const item of items.filter(i=>!inactiveRequestIds.has(i.record.request.id)))if(!next.some(n=>n.record.request.id===item.record.request.id))next.push(item);lastRefresh=Date.now();items=next.map(item=>{const old=items.find(i=>i.record.request.id===item.record.request.id);return old?.record.decision&&old.record.request_digest===item.record.request_digest&&!item.record.decision?old:item}).sort((a,b)=>Date.parse(b.record.request.created_at)-Date.parse(a.record.request.created_at)||b.record.request.id.localeCompare(a.record.request.id));render();questionsOk=true;}catch(e){render();message('Obnovenie dotazov zlyhalo. Posledné overené dotazy zostávajú zobrazené; skús synchronizáciu znova.');throw e}finally{if(token&&!refreshController?.signal.aborted){for(const [label,load] of [['Neaktívne chaty',loadInactiveChats],['WhatsApp',loadWhatsAppNames],['Instagram',loadInstagramContacts],['Manuálne chaty',loadConversationIndex]]){
 if(refreshController?.signal.aborted){missing.push(label);continue}
 try{if(await load()===false)missing.push(label)}catch{missing.push(label)}
 }
 if(questionsOk)message(missing.length?'Čiastočne načítané. Neobnovilo sa: '+missing.join(', ')+'.':`Dashboard načítaný cez VPN ${new Date().toLocaleTimeString('sk-SK')}.`);
 }}}
function decisionFeedback(item,text){decisionMessages.set(item.record.request.id,text);const feedback=$('operator-feedback-'+item.record.request.id);if(feedback)feedback.textContent=text;message(text)}
async function decide(item,outcome,comment='',permission=null,confirmed=false){if(working){decisionFeedback(item,'Prebieha iné ukladanie. Po jeho dokončení skús odoslať znova.');return}if(!token){decisionFeedback(item,'Bridge nie je pripojený. Obnov pripojenie tlačidlom synchronizácie.');return}comment=comment.trim();if(outcome==='commented'&&(!comment||comment.length>3000)){decisionFeedback(item,'Napíš vyjadrenie od 1 do 3000 znakov.');return}const prompt=item.record.request.kind==='work_file'&&outcome==='approved'?`${permission==='always'?'Povoliť trvalo pre tento presný súbor a túto operáciu, aj pre budúce zmeny':'Povoliť iba túto jednu presnú zmenu'}?\n\n${item.record.request.file_change.path}\nOperácia: ${item.record.request.file_change.operation}\n\n${item.record.request.proposed_action}`:outcome==='commented'?`Odoslať tvoje vyjadrenie?\n\n${item.record.request.title}\n\n${comment}`:`${outcome==='approved'?'Schváliť':'Zamietnuť'} túto presnú požiadavku?\n\n${item.record.request.title}\n\n${item.record.request.proposed_action}`;if(!confirmed&&!confirm(prompt)){decisionFeedback(item,'Potvrdenie sa neuskutočnilo. Rozhodnutie nebolo odoslané.');return}working=true;document.activeElement?.blur?.();decisionFeedback(item,outcome==='commented'?'Odosielam vyjadrenie…':'Ukladám rozhodnutie…');render();try{if(backgroundRefresh){refreshController?.abort();try{await backgroundRefresh}catch{}}const id=item.record.request.id;const file=await api(`/contents/${PREFIX}/${id}.json?ref=main`),record=await validate(decode(file.content),id);if((item.sha!==null&&file.sha!==item.sha)||record.request_digest!==item.record.request_digest||record.decision!==null||Date.now()<Date.parse(record.request.created_at)||Date.now()>=Date.parse(record.request.expires_at))throw Error('Požiadavka sa zmenila, bola vybavená alebo vypršala. Obnov zoznam.');record.decision={outcome,operator:'Tomy',decided_at:new Date().toISOString(),request_digest:record.request_digest,...(outcome==='commented'?{comment}:{}),...(permission?{permission}:{})};const saved=await api(`/contents/${PREFIX}/${id}.json`,{method:'PUT',body:JSON.stringify({branch:'main',sha:file.sha,message:`Tomy ${outcome} ${id}`,content:encode(record)})});item.record=record;item.sha=saved.content?.sha||file.sha;items=items.map(current=>current.record.request.id===id?{...current,record,sha:item.sha}:current);drafts.delete(id);saveRequestDrafts();render();decisionFeedback(item,outcome==='commented'?'Vyjadrenie je uložené v bridge a pripravené pre zdrojovú aplikáciu.':'Rozhodnutie je uložené v bridge. Vykonanie akcie zostáva na zdrojovej aplikácii.');return true}catch(e){decisionFeedback(item,e.status===404?'Dotaz ešte nie je doručený do bridge. Tvoje vyjadrenie zostalo uložené; skús synchronizáciu.':e.message||'Rozhodnutie sa nepodarilo uložiť. Obnov zoznam pred ďalším pokusom.')}finally{working=false;render()}}
async function revokePermission(item){
 if(working||!token)return;
 if(!confirm(`Odvolať trvalé povolenie pre tento súbor?\n\n${item.record.request.file_change.path}\n${item.record.request.file_change.operation}\nBudúce zmeny budú opäť potrebovať schválenie.`))return;
 working=true;render();
 try{
  const id=item.record.request.id,file=await api(`/contents/${PREFIX}/${id}.json?ref=main`),record=await validate(decode(file.content),id);
  if(file.sha!==item.sha||record.request_digest!==item.record.request_digest||record.decision?.permission!=='always'||record.decision.revoked_at)throw Error('Povolenie sa zmenilo. Obnov zoznam.');
  record.decision.revoked_at=new Date().toISOString();
  const saved=await api(`/contents/${PREFIX}/${id}.json`,{method:'PUT',body:JSON.stringify({branch:'main',sha:file.sha,message:`Revoke work-file permission ${id}`,content:encode(record)})});
  item.record=record;item.sha=saved.content?.sha||item.sha;message('Trvalé povolenie bolo odvolané.');
 }catch(e){message(e.message||'Odvolanie sa nepodarilo.')}
 finally{working=false;render()}
}
async function connectBridge(candidate){
 if(working||!candidate)return;
 working=true;token=candidate;$('connect-button').disabled=true;
 let verified=false;
 try{
  const repo=await api('',{authProbe:true});
  if(repo.private!==true||repo.full_name!==REPO){forgetPairing();throw Error('Bridge musí byť súkromný repozitár.')}
  verified=true;const remembered=rememberPairing();connected();
  await refresh();
  if(!remembered)message('Pripojené, ale zariadenie nedovolilo uložiť párovanie. Po zatvorení sa bude treba pripojiť znova.');
 }catch(e){
  if(!verified){token='';instagramContacts=[];items=[];$('connect').hidden=false;$('disconnect').hidden=true;render()}
  message((!verified&&savedPairing()?'Párovanie je uložené. Spojenie teraz nie je dostupné; skús tlačidlo synchronizácie. ':'')+(e.message||'Pripojenie zlyhalo.'));
 }finally{working=false;$('connect-button').disabled=false;render()}
}
$('connect').onsubmit=async e=>{e.preventDefault();$('bridge-token').value='';await connectBridge('vpn')};
$('refresh').onclick=async()=>{
 if(working)return;
 if(!token){if(savedPairing()){await restorePairing();return}await connectBridge('vpn');return}
 const button=$('refresh');button.disabled=true;let submitted=false;
 try{
  // Only explicit synchronization sends unsent text, using the same per-request confirmation and SHA validation.
  let pendingDrafts=pendingDraftItems();
  if(pendingDrafts.length&&!confirm(`Odoslať všetky vyplnené vyjadrenia (${pendingDrafts.length}) a potom načítať nový stav? Zrušiť = iba načítať.`))pendingDrafts=[];
  if(pendingDrafts.length)message(`Odosielam vyjadrenia: 0 / ${pendingDrafts.length}…`);
  let sentDrafts=0;
  for(const item of pendingDrafts){
   const sent=await decide(item,'commented',drafts.get(item.record.request.id)||'',null,true);if(!sent)return;submitted=true;
   sentDrafts++;message(`Odosielam vyjadrenia: ${sentDrafts} / ${pendingDrafts.length}…`);
  }
  working=true;render();if(backgroundRefresh){refreshController?.abort();try{await backgroundRefresh}catch{}}message('Načítavam požiadavky…');await refresh();
 }catch(e){message(e.message||'Synchronizácia sa nepodarila.')}
 finally{working=false;button.disabled=false;render()}
};
$('disconnect').onclick=()=>{showAutomation(null);forgetPairing();resetConversations(true);token='';instagramContacts=[];items=[];inactiveChats=[];inactiveStatus='Pripoj bridge na načítanie neaktívnych chatov.';whatsappNames=[];whatsappUnassigned=[];whatsappManual=[];whatsappListStatus='Pripoj bridge na načítanie kontaktov.';lastRefresh=0;render();$('connect').hidden=false;$('disconnect').hidden=true;$('tinder-overall-count').textContent='Pripoj bridge na načítanie priebehu.';$('tinder-overall-meter').value=0;renderChannelTotals(null,'Pripoj bridge na načítanie priebehu.');$('tinder-count').textContent='Pripoj bridge na načítanie priebehu.';$('tinder-meter').value=0;$('tinder-detail').textContent='';$('tinder-eta').textContent='Odhad dokončenia zatiaľ nie je dostupný.';message('Párovanie je odstránené z tohto zariadenia.')};
window.addEventListener('pagehide',()=>{refreshController?.abort();rememberConversationWork();saveRequestDrafts();$('bridge-token').value=''});

function restorePairing(){if(!token&&!working){const saved=savedPairing();if(saved){message('Pripájam Dashboard cez VPN…');return connectBridge(saved)}}}
window.addEventListener('pageshow',restorePairing);
window.addEventListener('online',()=>{if(!token&&document.visibilityState!=='hidden')restorePairing()});
showAutomation(null);render();restorePairing();

// Keep all read-only private projections current while the app is visible.
// User drafts and decisions remain manual and are never submitted by this timer.
async function pollBridge(){
 if(editingPanel()||working||backgroundRefresh||document.visibilityState==='hidden'||navigator.onLine===false||Date.now()<readPause())return;
 if(!token)return restorePairing();
 const pending=refresh();backgroundRefresh=pending;
 try{await pending}catch(e){if(!working)message(e.message||'Synchronizácia sa nepodarila.')}
 finally{if(backgroundRefresh===pending)backgroundRefresh=null;if(!working)render()}
}
async function pollProgress(){
 if(!token||working||backgroundRefresh||progressLoading||editingPanel()||document.visibilityState==='hidden'||navigator.onLine===false||Date.now()<readPause())return;
 try{await requestStatus()}catch{}
 await loadProgress();
}
setInterval(pollProgress,60000);
setInterval(pollBridge,300000);setInterval(refreshWaitingDurations,1000);setInterval(expirePipelineRows,1000);
document.addEventListener('visibilitychange',async()=>{
 if(document.visibilityState==='hidden'||working||editingPanel())return;
 if(!token){await restorePairing();return}
 working=true;render();
 try{await refresh()}catch(e){message(e.message||'Požiadavky sa nepodarilo obnoviť.')}
 finally{working=false;render()}
});

// Original report is fetched only from the paired private repository. It runs
// in an opaque sandbox with no network, storage, navigation or token access.
const PAGE_FILES=['index.html','chart.umd.js','people.csv','events.csv','pull-requests.csv','jira.csv','estimates.json'];
let pageGeneration=0,pageFrame=null,pageURL=null,pageDownloadURL=null,pageManifest=null,pageNonce='';
async function byteHash(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('')}
async function pagePointer(m){
 if(m?.schema_version!==1||!SHA256.test(m.report_sha256)||!/^\d{4}-\d{2}-\d{2}$/.test(m.start)||!/^\d{4}-\d{2}-\d{2}$/.test(m.end)||m.start>m.end||!Number.isFinite(Date.parse(m.fetched_at))||!m.files||Object.keys(m.files).length!==PAGE_FILES.length)throw Error('Neplatný manifest stránky.');
 let total=0,chunks=0;const hashes={};
 for(const name of PAGE_FILES){const f=m.files[name];if(!f||!SHA256.test(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<=0||f.bytes>10000000||!Array.isArray(f.chunks)||!f.chunks.length||f.chunks.length>40)throw Error('Neplatný súbor stránky.');let size=0;for(const c of f.chunks){if(!Number.isSafeInteger(c.bytes)||c.bytes<1||c.bytes>500000||!SHA256.test(c.sha256))throw Error('Neplatná časť stránky.');size+=c.bytes;chunks++}if(size!==f.bytes)throw Error('Neplatná veľkosť stránky.');total+=size;hashes[name]=f.sha256}
 if(total>20000000||chunks>80||await hash(hashes)!==m.report_sha256)throw Error('Kontrola manifestu stránky zlyhala.');return m;
}
async function readPageAsset(m,name){
 if(!PAGE_FILES.includes(name))throw Error('Nepovolený export.');const f=m.files[name],out=new Uint8Array(f.bytes);let offset=0;
 for(let i=0;i<f.chunks.length;i++){const c=f.chunks[i],v=await api(`/contents/operator/statistics-page/reports/${m.report_sha256}/${name}.${i}.bin?ref=main`);if(typeof v.content!=='string'||v.content.length>700000||v.size!==undefined&&v.size!==c.bytes)throw Error('Nesprávna veľkosť časti stránky.');const bytes=Uint8Array.from(atob(v.content.replace(/\s/g,'')),x=>x.charCodeAt(0));if(bytes.length!==c.bytes||await byteHash(bytes)!==c.sha256)throw Error('Kontrola integrity stránky zlyhala.');out.set(bytes,offset);offset+=bytes.length}
 if(await byteHash(out)!==f.sha256)throw Error('Kontrola súboru stránky zlyhala.');return out;
}
function resetOriginalStatistics(){
 pageGeneration++;pageFrame=null;pageManifest=null;pageNonce='';
 $('statistics-page-frame').replaceChildren();$('statistics-page-dialog').close?.();
 if(pageURL)URL.revokeObjectURL(pageURL);if(pageDownloadURL)URL.revokeObjectURL(pageDownloadURL);pageURL=pageDownloadURL=null;
 $('statistics-page-download').hidden=true;$('statistics-open').disabled=false;
}
function isolatedReport(html,chart,nonce){
 const doc=new DOMParser().parseFromString(html,'text/html');let libraries=0;
 for(const script of doc.querySelectorAll('script:not([src])'))if(/const report\s*=/.test(script.textContent))script.textContent=enhanceOriginalScript(script.textContent,nonce);
 for(const n of doc.querySelectorAll('base,iframe,object,embed,form,meta[http-equiv]'))n.remove();
 for(const n of doc.querySelectorAll('*'))for(const a of [...n.attributes])if(/^on/i.test(a.name)||['srcset','action','formaction'].includes(a.name))n.removeAttribute(a.name);
 for(const n of doc.querySelectorAll('[src]')){if(n.tagName==='SCRIPT'&&/^([.]\/)?chart[.]umd[.]js$/.test(n.getAttribute('src'))){n.removeAttribute('src');n.textContent=chart.replace(/<\/script/gi,'<\\/script');libraries++}else n.remove()}
 if(libraries!==1)throw Error('Report neobsahuje očakávanú knižnicu grafov.');
 for(const a of doc.querySelectorAll('[href]')){const name=a.getAttribute('href').replace(/^\.\//,'');a.removeAttribute('href');if(PAGE_FILES.slice(2).includes(name)){a.setAttribute('href','#');a.setAttribute('data-private-export',name)}}
 for(const style of doc.querySelectorAll('style'))style.textContent=style.textContent.replace(/@media\s*\(max-width:\s*700px\)/g,'@media(max-width:0px)');
 const periodStyle=doc.createElement('style');periodStyle.textContent='.end-label b{font-size:14px}.end-label{gap:8px}#report-period{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:18px 0;font:15px system-ui}#report-period label{display:flex;align-items:center;gap:8px}#report-period input,#report-period button{font:inherit;padding:8px}#report-period-status{width:100%;font-size:13px;color:#53665e}';doc.head.append(periodStyle);
 const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; worker-src 'none'; frame-src 'none'; child-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";doc.head.prepend(csp);
 const bridge=doc.createElement('script');bridge.textContent=`document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;e.preventDefault();e.stopImmediatePropagation();const name=a.getAttribute('data-private-export');if(name)parent.postMessage({type:'PRIVATE_REPORT_EXPORT',request_id:${JSON.stringify(nonce)},name},'*')},true);`;doc.head.append(bridge);
 return '<!doctype html>'+doc.documentElement.outerHTML;
}
async function openOriginalStatistics(){
 if(!token){$('statistics-page-status').textContent='Najprv pripoj bridge.';return}
 resetOriginalStatistics();const generation=pageGeneration;$('statistics-open').disabled=true;$('statistics-page-status').textContent='Načítavam a overujem pôvodnú stránku…';
 try{const m=await pagePointer(decode((await api('/contents/operator/statistics-page/index.json?ref=main')).content));const html=await readPageAsset(m,'index.html'),chart=await readPageAsset(m,'chart.umd.js');if(generation!==pageGeneration||!token)return;
 const nonce=crypto.randomUUID(),safe=isolatedReport(new TextDecoder('utf-8',{fatal:true}).decode(html),new TextDecoder('utf-8',{fatal:true}).decode(chart),nonce);const frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.title='Pôvodná štatistika';frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'");frame.srcdoc=safe;pageFrame=frame;pageNonce=nonce;pageManifest=m;$('statistics-page-frame').replaceChildren(frame);fitOriginalReport();$('statistics-page-info').textContent=`Obdobie ${m.start} – ${m.end}`;$('statistics-page-dialog').showModal();fitOriginalReport();$('statistics-page-status').textContent='Pôvodná stránka otvorená. Ide o posledný prenesený report.';
 }catch(e){if(generation===pageGeneration)$('statistics-page-status').textContent=e.status===404?'Report sa ešte prenáša. Skús otvoriť znova.':e.message}
 finally{if(generation===pageGeneration)$('statistics-open').disabled=false}
}
$('statistics-open').onclick=openOriginalStatistics;
$('statistics-page-close').onclick=resetOriginalStatistics;
$('statistics-page-dialog').addEventListener?.('cancel',e=>{e.preventDefault();resetOriginalStatistics()});
window.addEventListener('message',async e=>{
 const v=e.data;if(!pageFrame||e.source!==pageFrame.contentWindow||v?.type!=='PRIVATE_REPORT_EXPORT'||v.request_id!==pageNonce||!PAGE_FILES.slice(2).includes(v.name)||!token)return;
 const generation=pageGeneration;$('statistics-page-info').textContent='Pripravujem export…';
 try{const bytes=await readPageAsset(pageManifest,v.name);if(generation!==pageGeneration||!token)return;if(pageDownloadURL)URL.revokeObjectURL(pageDownloadURL);pageDownloadURL=URL.createObjectURL(new Blob([bytes],{type:v.name.endsWith('.json')?'application/json':'text/csv;charset=utf-8'}));const a=$('statistics-page-download');a.href=pageDownloadURL;a.download=v.name;a.textContent='Stiahnuť '+v.name;a.hidden=false;$('statistics-page-info').textContent='Export je pripravený v hornej lište.'}catch(err){if(generation===pageGeneration)$('statistics-page-info').textContent=err.message}
});

function fitOriginalReport(){
 if(!pageFrame)return;
 pageFrame.style.width='100%';pageFrame.style.height='100%';pageFrame.style.transform='none';
}
// Date arithmetic is independent of rendering and never modifies the saved snapshot.
function filterReportPeriod(full,start,end){
 const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 if(!valid(start)||!valid(end)||start>end||start<full.start||end>full.end)throw Error('Vyber platné obdobie v dostupných dátach. Dátum Od musí byť najneskôr Do.');
 const inside=v=>typeof v==='string'&&v>=start&&v<=end;
 const people=full.people.map(p=>{const prs=p.prs.filter(x=>inside(x.date)),jira=p.jira.filter(x=>inside(x.created));if(jira.some(x=>typeof x.key!=='string'||!x.key))throw Error('Report ešte nemá údaje pre dátumový filter. Skús ho otvoriť znova po synchronizácii.');return {...p,events:p.events.filter(x=>inside(x.date)),prs,jira,counts:{...p.counts,prs:prs.length,merged:prs.filter(x=>x.state==='merged').length,open:prs.filter(x=>x.state==='open').length,jira:jira.length}}});
 return {...full,start,end,days:full.days.filter(inside),people,counts:{...full.counts,people:people.length,humanPRs:people.reduce((n,p)=>n+p.prs.length,0),uniqueJira:new Set(people.flatMap(p=>p.jira.map(x=>x.key))).size}};
}
function originalPeriodRuntime(){
 const full={...report,people:report.people,days:report.days,counts:report.counts};
 const form=document.createElement('form');form.id='report-period';form.innerHTML='<label>Od <input id="report-from" type="date" required></label><label>Do <input id="report-to" type="date" required></label><button type="button" id="report-apply">Zobraziť obdobie</button><button type="button" id="report-all">Celé obdobie</button><span id="report-period-status" role="status"></span>';
 document.querySelector('header').after(form);
 for(const warning of document.querySelectorAll('p.warning'))if(warning.textContent.includes('Pocet PR je kumulovany'))warning.textContent='PR sa počítajú podľa vytvorenia, Jira podľa vytvorenia tiketu, MD podľa odovzdania alebo uzavretia. Započítané sú iba dátumy Od–Do vrátane, bez staršieho počiatočného stavu. Merged a Open sú stavy pri exporte. Jira bez PR / Iba merged PR upravujú odhady MD, nie inventárne počty. Exporty zostávajú za celé pôvodné obdobie.';
 const from=document.getElementById('report-from'),to=document.getElementById('report-to'),status=document.getElementById('report-period-status');
 for(const input of [from,to]){input.min=full.start;input.max=full.end}from.value=full.start;to.value=full.end;
 function apply(){
  try{const next=filterReportPeriod(full,from.value,to.value);Object.assign(report,next);chart.options.scales.x.min=timestamp(next.start);chart.options.scales.x.max=timestamp(next.end)+(next.start===next.end?86400000:0);chart.options.scales.x.title.text='Dátum ('+next.start+' – '+next.end+')';
   const stats=document.querySelectorAll('.stats strong'),labels=document.querySelectorAll('.stats span');stats[0].textContent=next.people.length;stats[1].textContent=next.counts.humanPRs;stats[2].textContent=next.counts.uniqueJira;labels[2].textContent='jedinečné Jira vytvorené vo vybranom období';
   const time=document.querySelector('header time');if(time)time.textContent=next.start+' — '+next.end;
   const coverage=[...document.querySelectorAll('.notes p')].find(p=>p.textContent.startsWith('Pokrytie:'));if(coverage){const text=coverage.textContent,at=text.indexOf(' v rovnakych');if(at>=0)coverage.textContent='Pokrytie: ľudské PR vytvorené od '+next.start+' do '+next.end+text.slice(at)}
   const intro=document.querySelector('header p');if(intro)intro.textContent='Kumulatívne MD za vybrané obdobie / rovnaký model pre každého / 1 MD = 8 h';
   update();status.textContent='Zobrazené '+next.start+' – '+next.end+'. Exporty obsahujú pôvodný úplný report.';
   document.body.dataset.periodStart=next.start;document.body.dataset.periodEnd=next.end;
  }catch(e){status.textContent=e.message}
 }
 document.getElementById('report-apply').onclick=apply;form.addEventListener('submit',e=>e.preventDefault());form.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply()}});document.getElementById('report-all').onclick=()=>{from.value=full.start;to.value=full.end;apply()};
 // Release GPU backing storage when leaving the private report.
 window.addEventListener('pagehide',()=>chart.destroy(),{once:true});
 apply();
}
function enhanceOriginalScript(source,nonce){
 if(!source.includes('const chart=new Chart(')||!source.includes('function update(){'))throw Error('Neznámy formát štatistiky.');
 const legendStart=source.indexOf('function positionEndLegend(instance) {'),legendEnd=source.indexOf('\nconst chart=new Chart(',legendStart);
 if(legendStart<0||legendEnd<0)throw Error('Neznámy formát legendy.');
 source=source.slice(0,legendStart)+readableEndLegend.toString().replace('function readableEndLegend','function positionEndLegend')+'\n'+source.slice(legendEnd);
 source=source.replace('const chart=new Chart(',"const reportViewport=("+reportViewportRuntime.toString()+")("+JSON.stringify(nonce)+");Chart.defaults.devicePixelRatio=1;const canvas=document.getElementById('chart');canvas.width=1256;canvas.height=650;\nconst chart=new Chart(");
 source=source.replace('responsive:true,maintainAspectRatio:false','responsive:false,maintainAspectRatio:false');
 source=source.replace('options:{layout:{padding:{right:300}}',"options:{devicePixelRatio:1,resizeDelay:150,layout:{padding:{right:420}}");
 source=source.replace('data:smoothSeries(data,smoothDays),borderColor:',"data:[{x:timestamp(report.start),y:0},...smoothSeries(data,smoothDays).map(point=>report.days.length===1?{x:point.x+86399999,y:point.y}:point)],borderColor:");
 return source+'\n'+filterReportPeriod.toString()+'\n('+originalPeriodRuntime.toString()+')();';
}

function reportViewportRuntime(nonce){
 const body=document.body,scroll=document.createElement('div'),space=document.createElement('div'),content=document.createElement('div');
 scroll.id='report-scroll';scroll.tabIndex=0;scroll.setAttribute('aria-label','Posúvanie celého reportu');space.id='report-space';content.id='report-content';
 while(body.firstChild)content.append(body.firstChild);
 space.append(content);scroll.append(space);body.append(scroll);
 Object.assign(document.documentElement.style,{height:'100%',overflow:'hidden'});Object.assign(body.style,{margin:'0',width:'100%',height:'100%',overflow:'hidden'});
 Object.assign(scroll.style,{position:'fixed',inset:'0',overflow:'auto',overscrollBehavior:'contain',touchAction:'pan-x pan-y',WebkitOverflowScrolling:'touch'});
 Object.assign(space.style,{position:'relative',overflow:'hidden'});Object.assign(content.style,{position:'absolute',left:'0',top:'0',width:'1320px',transformOrigin:'top left'});
 let scale=1,fit=true,pinch=null;
 function fittedScale(){return Math.min(1,scroll.clientWidth/1320,scroll.clientHeight/Math.max(1,content.scrollHeight))}
 space.style.marginInline='auto';
 function size(){space.style.width=(1320*scale)+'px';space.style.height=(content.scrollHeight*scale)+'px';content.style.transform='scale('+scale+')'}
 function zoom(value,x=scroll.clientWidth/2,y=scroll.clientHeight/2){const old=scale,ax=(scroll.scrollLeft+x)/old,ay=(scroll.scrollTop+y)/old;scale=Math.max(fittedScale(),Math.min(2,value));size();scroll.scrollLeft=ax*scale-x;scroll.scrollTop=ay*scale-y;scroll.dataset.scale=String(scale)}
 function fitAll(){fit=true;scale=fittedScale();size();scroll.scrollLeft=0;scroll.scrollTop=0;scroll.dataset.scale=String(scale)}
 fitAll();new ResizeObserver(()=>{if(fit)fitAll();else size()}).observe(content);
 window.addEventListener('resize',()=>{if(fit)fitAll();else size()});
 window.addEventListener('message',e=>{const v=e.data;if(e.source!==parent||v?.type!=='PRIVATE_REPORT_ZOOM'||v.request_id!==nonce)return;if(v.action==='fit')fitAll();else if(['in','out'].includes(v.action)){fit=false;zoom(scale*(v.action==='in'?1.4:1/1.4))}});
 const midpoint=touches=>({x:(touches[0].clientX+touches[1].clientX)/2,y:(touches[0].clientY+touches[1].clientY)/2,d:Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY)});
 scroll.addEventListener('touchstart',e=>{if(e.touches.length===2){const m=midpoint(e.touches);pinch={...m,scale,ax:(scroll.scrollLeft+m.x)/scale,ay:(scroll.scrollTop+m.y)/scale};e.preventDefault()}},{passive:false});
 scroll.addEventListener('touchmove',e=>{if(pinch&&e.touches.length===2){e.preventDefault();fit=false;const m=midpoint(e.touches);scale=Math.max(fittedScale(),Math.min(2,pinch.scale*m.d/Math.max(1,pinch.d)));size();scroll.scrollLeft=pinch.ax*scale-m.x;scroll.scrollTop=pinch.ay*scale-m.y;scroll.dataset.scale=String(scale)}},{passive:false});
 const end=()=>{pinch=null};scroll.addEventListener('touchend',end);scroll.addEventListener('touchcancel',end);
 return {fitAll};
}
for(const [id,action] of [['statistics-zoom-in','in'],['statistics-zoom-out','out'],['statistics-zoom-fit','fit']])$(id).onclick=()=>{if(pageFrame)pageFrame.contentWindow.postMessage({type:'PRIVATE_REPORT_ZOOM',request_id:pageNonce,action},'*')};

function readableEndLegend(instance){
 if(!endLegendRows.length||!instance.chartArea)return;
 const area=instance.chartArea,top=area.top+17,bottom=area.bottom-17,legend=document.getElementById('end-legend'),svg=document.getElementById('end-connectors');
 const datasets=new Map(instance.data.datasets.map(d=>[d.login,d]));
 const items=endLegendRows.map((row,order)=>{const d=datasets.get(row.login),last=d&&d.data.at(-1);return {row,order,anchorY:last?instance.scales.y.getPixelForValue(last.y):top+(bottom-top)*order/Math.max(1,endLegendRows.length-1),anchorX:last?instance.scales.x.getPixelForValue(last.x):area.right,hasLine:!!last}});
 const labelX=legend.offsetLeft,gap=labelX-area.right,paths=[];svg.setAttribute('viewBox','0 0 '+instance.width+' '+instance.height);
 for(const item of layoutEndLabels(items,top,bottom,32)){
  const row=item.row,visible=visibility.get(row.login);row.label.style.top=(item.labelY-16)+'px';row.label.classList.toggle('is-hidden',!visible);row.input.checked=visible;
  if(!visible||!item.hasLine)continue;
  const color=row.color,id='arrow-'+row.login,y=Math.max(area.top,Math.min(area.bottom,item.anchorY));
  const path='M'+(labelX-8)+' '+item.labelY+' C'+(labelX-gap*.42)+' '+item.labelY+' '+(area.right+gap*.38)+' '+y+' '+(area.right+12)+' '+y+' L'+item.anchorX+' '+y;
  paths.push('<defs><marker id="'+id+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="11" markerHeight="11" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L10 5L0 10Z" fill="'+color+'"/></marker></defs><path d="'+path+'" style="fill:none;stroke:white;stroke-width:6;stroke-linecap:round"/><path class="end-connector" data-login="'+escape(row.login)+'" d="'+path+'" style="stroke:'+color+';stroke-width:2.6" marker-end="url(#'+id+')"/><circle cx="'+item.anchorX+'" cy="'+y+'" r="3" fill="'+color+'"/>');
 }
 svg.innerHTML=paths.join('');
}

// The public VAPID key authorizes this app; the private signing key stays on Mac.
const PUSH_PUBLIC_KEY='BKEwNKruCnFfPNkEFEe6H6pQaPWPDkMAMi5UcTl7VQRdERZPDj9jhPZQ4RltPekPdHasw-8KeSVmnjXivu1a5C0';
const PUSH_DEVICE_KEY='iphone-lab-push-device-v1';
function pushKey(value){const raw=atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
function pushEngine(worker){return new Promise(resolve=>{if(!worker)return resolve(false);const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(false)},2000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.push===true)};worker.postMessage({type:'PUSH_STATUS'},[channel.port2])})}
let pushRegistration=null,pushSubscription=null,pushReady=false;
async function preparePush(){
 const button=$('push-enable'),status=$('push-status');if(!button||!status)return;
 if(!('serviceWorker' in navigator)||!('PushManager' in window)){button.disabled=true;status.textContent='Na iPhone otvor aplikáciu z ikony na ploche. Upozornenia vyžadujú iOS 16.4 alebo novší.';return}
 pushRegistration=await navigator.serviceWorker.ready;
 if(!await pushEngine(navigator.serviceWorker.controller)){status.textContent='Najprv stlač hore Aktualizovať, aby sa pripravil aj systém upozornení.';return}
 pushSubscription=await pushRegistration.pushManager.getSubscription();pushReady=true;
 if(typeof Notification!=='undefined'&&Notification.permission==='granted')button.textContent='Vyskúšať upozornenie';
}
async function enablePush(){
 const button=$('push-enable'),status=$('push-status');if(!button||!status)return;
 if(!token){status.textContent='Najprv pripoj bridge.';return}
 if(!pushRegistration||!pushReady){status.textContent='Najprv stlač Aktualizovať a potom skús upozornenia znova.';return}
 button.disabled=true;
 try{
  // Subscription must start from this user gesture; iOS shows its own consent.
  const subscribing=pushSubscription?Promise.resolve(pushSubscription):pushRegistration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushKey(PUSH_PUBLIC_KEY)});
  const subscription=await subscribing;pushSubscription=subscription;
  let id=localStorage.getItem(PUSH_DEVICE_KEY);if(!UUID.test(id||'')){id=crypto.randomUUID();localStorage.setItem(PUSH_DEVICE_KEY,id)}
  let file=null,document={schema_version:1,devices:{}};
  try{file=await api('/contents/operator/push-subscriptions.json?ref=main');document=decode(file.content)}catch(error){if(error.status!==404)throw error}
  if(document?.schema_version!==1||!document.devices||typeof document.devices!=='object'||Array.isArray(document.devices)||Object.keys(document.devices).length>10)throw Error('Neplatné nastavenie upozornení.');
  const before=document.devices[id],now=new Date().toISOString();
  document.devices[id]={subscription:subscription.toJSON(),enabled_at:before?.enabled_at||now,test_id:crypto.randomUUID()};
  if(Object.keys(document.devices).length>10)throw Error('Je pripojených priveľa zariadení.');
  await api('/contents/operator/push-subscriptions.json',{method:'PUT',body:JSON.stringify({branch:'main',message:'Enable private operator notifications',content:encode(document),...(file?{sha:file.sha}:{})})});
  button.textContent='Vyskúšať upozornenie';status.textContent='Upozornenia sú zapnuté. Skúšobné príde po najbližšej synchronizácii MacBooku. Zvuk a vibrácie povoľ v nastaveniach upozornení iPhonu.';
 }catch(error){status.textContent=typeof Notification!=='undefined'&&Notification.permission==='denied'?'Upozornenia sú zakázané. Povoľ ich pre iPhone Lab v Nastaveniach iPhonu.':error.message}
 finally{button.disabled=false}
}
$('push-enable')?.addEventListener?.('click',enablePush);
preparePush().catch(()=>{if($('push-status'))$('push-status').textContent='Upozornenia sa zatiaľ nepodarilo pripraviť. Skús Aktualizovať.'});

function setupQualityReview(){
 const open=$('quality-open'),panel=$('quality-panel');
 if(!open||!panel)return;
 let pending=false;
 async function loadReview(ballot){
  if(pending)return;
  pending=true;open.disabled=true;panel.hidden=false;panel.textContent='Načítavam…';
  try{
   const data=await vpnFetch('/quality-review',ballot?{method:'PUT',body:JSON.stringify(ballot)}:{});
   panel.replaceChildren();
   for(const [i,w] of data.weeks.entries()){
    const u=data.usage[i];
    panel.append(element('p',(i?'Predchádzajúci':'Posledný')+' týždeň · kladné skóre '+(w.positive||0)+' / '+(w.n||0)+' · merané behy '+u.cases+' · vstup bez cache '+u.uncached+' · výstup '+u.output+' tokenov'));
   }
   const labels={simple:'Jednoduché',standard:'Bežné',complex:'Zložité'};
   for(const [tier,x] of Object.entries(data.efficiency||{})){
    if(!Object.hasOwn(labels,tier))continue;
    panel.append(element('p',labels[tier]+' · '+x.n+' behov za 14 dní · medián '+x.median+' tokenov bez cache · '+x.median_seconds+' s · nad rozpočtom '+x.budget+' tokenov '+x.over+'× · anomálie '+(x.anomalies??'málo dát')));
   }
   const f=data.follow;
   if(f&&Number.isInteger(f.positive))panel.append(element('p','Po troch výmenách · pozitívne '+f.positive+' · neutrálne '+f.neutral+' · preveriť '+f.caution+' · neúplné '+f.incomplete));
   if(data.manual){
    const m=data.manual;
    panel.append(element('strong','Autorstvo · zostáva '+data.manual_count),element('p',new Date(m.at*1000).toLocaleString('sk-SK')+' · '+m.text,'context'));
    const controls=element('div',undefined,'decision-buttons');
    for(const authored of [true,false]){
     const b=element('button',authored?'Napísal som sám':'Vynechať','secondary');b.type='button';
     b.onclick=()=>loadReview({manual_id:m.id,authored});controls.append(b);
    }
    panel.append(controls);
   }
   const c=data.card;
   if(!c){panel.append(element('p','Všetky dostupné dvojice sú vyhodnotené'));return}
   panel.append(element('strong','Zostáva '+data.remaining+' · hodnotenie nič neodošle kontaktom'));
   for(const line of c.history)panel.append(element('p',line,'context'));
   panel.append(element('p','A · '+c.a),element('p','B · '+c.b));
   const group=element('div',undefined,'decision-buttons');
   ['Lepšia A','Lepšia B','Rovnako','Ani jedna'].forEach((label,choice)=>{
    const b=element('button',label,'secondary');b.type='button';
    b.onclick=()=>loadReview({id:c.id,choice});group.append(b);
   });
   panel.append(group);
  }catch(e){panel.textContent='Hodnotenie sa nepodarilo overiť. Zavri panel a znova ho otvor cez VPN.'}
  finally{pending=false;open.disabled=false;open.textContent='Zavrieť hodnotenie'}
 }
 open.onclick=()=>{if(panel.hidden)loadReview();else{panel.replaceChildren();panel.hidden=true;open.textContent='Kvalita · týždenný prehľad a A/B'}};
}
setupQualityReview();
