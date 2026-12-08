import {protection,validateProtected} from './diagram-protection.js?v=66protect2';
import {extendDiagram} from './diagram-continuity.js?v=66protect2';
import {auth,db} from './common.js';
import {doc,getDocFromServer,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const $=id=>document.getElementById(id);
const origin='https://embed.diagrams.net';
const templates={1:'Seance1_carte_conceptuelle.drawio',2:'Seance2_extension.drawio',3:'Seance3_extension.drawio'};
let guard=null, captain=false;
let writable=false, lease=null, autoKey=null;
export function diagramAutoOpen(){const key=session+":"+lease;if(writable&&session&&!frame&&autoKey!==key){autoKey=key;$("diagramOpen").hidden=true;$("diagramOpen").onclick();}}
export function diagramPermission(ok,key,isCaptain=false){captain=isCaptain;if(lease!==key||writable!==ok){if(frame){close();status("Droit de modification changé. Rouvrez le diagramme.");}writable=ok;lease=key;autoKey=null;controls();}}
export const diagramOpenNow=()=>!!frame;
export async function diagramFinish(){if(frame)return guardedSave(true);return !diagramHasDraft();}
let session=0,frame=null,loaded=false,initial='',timer=null,generation=0;
let capture=null, requestId=0, actionBusy=false;
let initPending=false;
// Wait for the actual iframe viewport, not merely the visibility of its host.
async function waitViewport(token, target){
 let previous='', stable=0;
 while(token===generation && frame===target && writable){
  await new Promise(resolve=>setTimeout(resolve,100));
  if(token!==generation || frame!==target || !writable)return false;
  const r=target.getBoundingClientRect();
  const visible=target.getClientRects().length>0 && r.width>=240 && r.height>=240 && document.visibilityState==='visible';
  const key=visible?`${Math.round(r.width)}:${Math.round(r.height)}`:'';
  stable=key && key===previous?stable+1:0;previous=key;
  if(stable>=3)return true;
 }
 return false;
}
async function initializeView(){
 if(initPending||loaded||!frame)return;
 initPending=true;const token=generation,target=frame;
 try{
  if(!await waitViewport(token,target))return;
  if(token!==generation||frame!==target||!writable)return;
  send({action:'load',xml:initial,autosave:1});loaded=true;clearTimeout(timer);controls();
  status(guard?'Concepts antérieurs protégés — nouveaux liens autorisés. Sauvegarde automatique après 2 secondes.':'Éditeur connecté — sauvegarde automatique du texte validé après 2 secondes.');
  if(!(revisions.get(session)||0))persist(session,true);
 }finally{if(token===generation)initPending=false;}
}
const drafts=new Map(), revisions=new Map(), saved=new Map(), pending=new Map(), delays=new Map();
const ref=n=>doc(db,'conceptMaps','s'+n);
const dirty=n=>drafts.has(n)&&drafts.get(n)!==saved.get(n);
function schedule(n){clearTimeout(delays.get(n));delays.set(n,setTimeout(()=>persist(n),2000));}
async function persist(n,manual=false){
 clearTimeout(delays.get(n));if(pending.has(n)){if(!manual)return pending.get(n);if(!await pending.get(n))return false;return persist(n,true);}if(!drafts.has(n)){if(manual&&session===n)status("Aucun diagramme chargé.");return false;}if(!dirty(n)&&(!manual||(revisions.get(n)||0)>0)){if(manual&&session===n)status("Dernier XML reçu déjà enregistré dans Firebase — révision "+revisions.get(n)+".");return true;}
 if(!writable)return false;const expectedLease=lease;
 const raw=drafts.get(n), activeGuard=guard, revision=revisions.get(n)||0;
 if(session===n)status("Enregistrement dans Firebase…");
 const job=(async()=>{try{const xml=activeGuard?await validateProtected(raw,activeGuard):raw;if(new TextEncoder().encode(xml).length>800000)throw Error('Diagramme trop volumineux (800 ko). Téléchargez une copie.');
 await runTransaction(db,async tx=>{const r=ref(n),snap=await tx.get(r),cfg=(await tx.get(doc(db,"settings","current"))).data();if(!writable||lease!==expectedLease||cfg.diagramTurn?.token!==expectedLease||cfg.diagramTurn?.released===true)throw Error("Tour de modification terminé.");if((snap.data()?.revision||0)!==revision)throw Error('Une autre version existe sur le serveur. Téléchargez votre brouillon avant de recharger.');const logRef=doc(db,"conceptMapLogs","s"+n);const next=revision+1;const slot="r"+(next%4);tx.set(r,{xml,revision:next,at:serverTimestamp()});tx.set(logRef,{[slot]:{revision:next,at:serverTimestamp(),uid:auth.currentUser.uid,tutor:cfg.diagramTurn.owner==="tutor"}},{merge:true});});
 revisions.set(n,revision+1);saved.set(n,raw);if(session===n){status(dirty(n)?'Modifications en attente…':'Dernier XML reçu enregistré dans Firebase à '+new Date().toLocaleTimeString('fr-CA'));}return true;
 }catch(e){if(session===n)status('Échec de sauvegarde : '+e.message+' — brouillon local conservé.');return false;}})();
 pending.set(n,job);const ok=await job;pending.delete(n);if(ok&&dirty(n))schedule(n);return ok;
}

const status=t=>$('diagramStatus').textContent=t;
export const diagramHasDraft=()=>[...drafts.keys()].some(dirty)||pending.size>0||!!frame;
function controls(){ $('diagramOpen').disabled=!writable||!session||!!frame; $('diagramClose').disabled=!frame; $('diagramFull').disabled=!loaded; $('diagramDownload').disabled=!drafts.has(session); $('diagramClose').disabled=!frame||(!!capture||actionBusy); $('diagramDownload').disabled=(!!capture||actionBusy)||!drafts.has(session); }
function close(){if(capture){clearTimeout(capture.timeout);capture.reject(Error('Éditeur fermé avant réception du XML.'));capture=null;}generation++;initPending=false;guard=null;clearTimeout(timer);frame?.remove();frame=null;loaded=false;initial='';controls();}
export function clearDiagrams(){close();for(const t of delays.values())clearTimeout(t);delays.clear();drafts.clear();saved.clear();revisions.clear();session=0;writable=false;lease=null;autoKey=null;controls();status('');$('diagramSession').textContent='';}
export function diagramSession(n){n=Number(n);if(!templates[n]||n===session)return;const old=session;if(old&&dirty(old))persist(old);close();session=n;$('diagramSession').textContent=`Séance ${n} — ${n===1?'gabarit initial':'carte cumulative'}`;status(drafts.has(n)?'Diagramme local disponible.':'Gabarit prêt à ouvrir.');controls();}
function validXml(xml){if(typeof xml!=='string'||xml.length>5000000)return false;const d=new DOMParser().parseFromString(xml,'application/xml');return !d.querySelector('parsererror')&&['mxfile','mxGraphModel'].includes(d.documentElement.localName);}
function captureXml(){if(!loaded||!frame)return Promise.reject(Error('Éditeur non prêt.'));if(capture)return capture.promise;const id=++requestId;let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});capture={id,promise,resolve,reject,timeout:setTimeout(()=>{capture=null;controls();reject(Error('Draw.io ne répond pas à la demande XML. Utilisez son bouton Enregistrer.'));},12000)};controls();status('Récupération du diagramme actuel…');send({action:'export',format:'xml',requestId:id});return promise;}
async function saveCurrent(){const n=session;try{await captureXml();if(n!==session)return false;return await persist(n,true);}catch(e){if(n===session)status('Échec : '+e.message);return false;}}
function send(message){frame?.contentWindow?.postMessage(JSON.stringify(message),origin);}
$('diagramOpen').onclick=async()=>{if(frame||!session||!writable)return;const token=++generation,n=session;$('diagramOpen').hidden=true;$('diagramOpen').disabled=true;status('Chargement du gabarit…');try{let xml=drafts.get(n);if(!dirty(n)||captain&&n>1){if(dirty(n))throw Error("Brouillon local non sauvegardé : téléchargez-le avant de recharger.");const snap=await getDocFromServer(ref(n));if(token!==generation||!writable)return;revisions.set(n,snap.data()?.revision||0);xml=snap.data()?.xml; if(xml){drafts.set(n,xml);saved.set(n,xml);}else{drafts.delete(n);saved.delete(n);}}if(!xml){const r=await fetch(new URL('diagram-templates/'+templates[n],import.meta.url));if(!r.ok)throw Error('Gabarit inaccessible : '+r.status);xml=await r.text();if(n>1){const previous=await getDocFromServer(ref(n-1));if(!previous.exists()||!previous.data()?.xml)throw Error('Carte de la séance '+(n-1)+' absente. Enregistrez-la avant de poursuivre.');xml=await extendDiagram(previous.data().xml,xml,n);}}if(token!==generation||!writable)return;if(new TextEncoder().encode(xml).length>800000)throw Error('Carte cumulative trop volumineuse (800 ko).');if(!validXml(xml))throw Error('Gabarit XML invalide.');if(captain&&n>1){const previous=await getDocFromServer(ref(n-1));if(!previous.data()?.xml)throw Error("Carte précédente absente : protection impossible.");const g=await protection(previous.data().xml,xml);if(token!==generation||!writable)return;guard=g;xml=g.xml;}initial=xml;drafts.set(n,xml);saved.set(n,xml);frame=document.createElement('iframe');frame.className='diagramFrame';frame.title='Éditeur Draw.io — séance '+n;frame.src=origin+'/?embed=1&proto=json&spin=1&libraries=1&lang=fr&saveAndExit=0&noExitBtn=1';$('diagramMount').append(frame);controls();status('Connexion à diagrams.net…');timer=setTimeout(()=>{if(!loaded&&token===generation){close();status('Éditeur inaccessible ou bloqué. Réessayez.');$('diagramOpen').hidden=false;}},30000);}catch(e){if(token===generation){close();status(e.message);$("diagramOpen").hidden=false;}}};
window.addEventListener('message',e=>{if(!writable||e.origin!==origin||!frame||e.source!==frame.contentWindow)return;let m;try{m=typeof e.data==='string'?JSON.parse(e.data):e.data;}catch{return;}if(!m)return;if(m.event==='init'&&!loaded){initializeView();}else if(loaded&&m.event==='export'&&capture){if(m.message?.requestId!==capture.id)return;const c=capture;capture=null;clearTimeout(c.timeout);const xml=validXml(m.xml)?m.xml:validXml(m.data)?m.data:null;if(xml){drafts.set(session,xml);c.resolve(xml);}else c.reject(Error('Réponse XML invalide.'));controls();}else if(loaded&&(m.event==='autosave'||m.event==='save')){if(!validXml(m.xml)){status('Brouillon XML invalide ou trop volumineux ; copie précédente conservée.');return;}drafts.set(session,m.xml);controls();status(dirty(session)?'Modifications en attente de sauvegarde…':'Diagramme à jour.');if(m.event==='save')persist(session,true);else if(dirty(session))schedule(session);}});
async function guardedSave(closeAfter=false){
 if(actionBusy||!loaded)return false;
 const n=session, token=generation;actionBusy=true;controls();
 try{const ok=await saveCurrent();if(!ok||n!==session||token!==generation)return false;
 if(dirty(n)){status('Des modifications supplémentaires sont en attente. Réessayez de fermer après la sauvegarde automatique.');return false;}
 if(closeAfter){close();status('Éditeur fermé — dernier XML reçu enregistré dans Firebase.');}return true;
 }finally{actionBusy=false;controls();}
}
$('diagramClose').onclick=()=>guardedSave(true);
$('diagramDownload').onclick=async()=>{let xml;try{xml=loaded?await captureXml():drafts.get(session);}catch(e){status('Téléchargement annulé : '+e.message);return;}if(!xml)return;const url=URL.createObjectURL(new Blob([xml],{type:'application/xml'}));const a=document.createElement('a');a.href=url;a.download=`ECO5063-seance${session}-brouillon.drawio`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('diagramFull').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('diagramHost').requestFullscreen();}catch(e){status('Plein écran indisponible : '+e.message);}};
window.addEventListener('beforeunload',e=>{if(diagramHasDraft()){e.preventDefault();e.returnValue='';}});
