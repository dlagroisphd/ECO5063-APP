import {syncDiagramPdf} from './diagram-pdf.js?v=66pdf1';
import {auth,db} from './common.js';
import {diagramSession,diagramPermission,diagramAutoOpen,diagramFinish,diagramOpenNow,diagramHasDraft,clearDiagrams} from './diagram-admin.js?v=66protect2';
import {locked,ids} from './assignments.js?v=66bis-revised2';
import {doc,onSnapshot,runTransaction} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const $=id=>document.getElementById(id), settings=doc(db,'settings','current');
const ready=c=>locked(c)&&c.phase===8&&c.phaseSession===c.session&&ids.every(t=>typeof c.captains?.[t]==='string');
const active=c=>ready(c)&&c.diagramTurn?.session===c.session?c.diagramTurn:null;
const order=c=>ids.slice().sort((a,b)=>c.panelAssignments['s'+c.session].panels[a]-c.panelAssignments['s'+c.session].panels[b]);
const sameTurn=(a,b)=>a===b||!!a&&!!b&&["session","owner","index","token","released","resumeTeam"].every(k=>a[k]===b[k]);
let cfg=null, roster=[], busy=false, startAttempt="", studentUid=null, studentMember=null;
function describe(c,t){if(!t)return 'Carte non ouverte.';if(t.owner==='closed')return 'Carte terminée — lecture seule.';if(t.owner==='tutor')return 'Main au tuteur.'+(t.resumeTeam?' Tour de l’équipe '+t.resumeTeam+' suspendu.':'');return `Tour de l’équipe ${t.owner} — panneau ${c.panelAssignments['s'+c.session].panels[t.owner]}${t.released?' — terminé, en attente du tuteur':''}.`;}
export function stopTutorTurn(){syncDiagramPdf(0);watchLog(0);viewer(0,false);cfg=null;roster=[];startAttempt="";}
export function syncTutorTurn(c,m){
 if(!$('turnTake'))return;cfg=c;roster=m;const t=active(c), sequence=ready(c)?order(c):[], edit=t?.owner==='tutor'&&!t.released;
 const valid=ready(c)&&ids.every(x=>m.some(y=>y.uid===c.captains[x]&&y.team===x));
 $('diagramSetup').hidden=!(c.phase===8&&c.phaseSession===c.session);
 syncDiagramPdf(t?c.session:0);watchLog(t?c.session:0);renderLog();
 diagramPermission(edit,t?.token);$('diagramHost').hidden=!edit;
 viewer(c.session,!!t&&!edit);
 if(edit&&!busy)diagramAutoOpen();
 $('turnTake').disabled=busy||!t||edit||t.owner==='closed';$('turnTake').classList.toggle('turnActive',edit);$('turnTake').setAttribute('aria-pressed',String(edit));
 sequence.concat(['','','']).slice(0,3).forEach((team,i)=>{const b=$('turnTeam'+i), name=m.find(y=>y.uid===c.captains?.[team])?.name||'Capitaine non trouvé';b.replaceChildren(document.createTextNode(team?'Équipe '+team:'Équipe'),document.createElement('br'),document.createTextNode(team?name:''));const selected=t?.owner===team&&!t.released;b.classList.toggle('turnActive',selected);b.setAttribute('aria-pressed',String(selected));b.disabled=busy||!team||!t||t.owner==='closed'||selected||!valid;});
 $('turnEnd').disabled=busy||!t||t.owner==='closed'||(t.owner!=='tutor'&&!t.released);
 if(!ready(c)){startAttempt='';if(!$('diagramSetup').hidden)$('turnNotice').textContent='Équipes, panneaux et capitaines requis.';}
 else if(!t&&valid&&!busy&&startAttempt!==String(c.session)){startAttempt=String(c.session);change('start');}
 else if(!t&&!valid)$('turnNotice').textContent='En attente des capitaines.';
 $('turnRetry').hidden=!!t||!valid||busy;

}
async function change(kind,team){if(busy||!cfg)return;busy=true;const old=active(cfg),session=cfg.session;try{
 if(diagramOpenNow()&&!await diagramFinish())return;if(diagramHasDraft())throw Error('Brouillon local non sauvegardé.');
 if((kind==='take'||kind==='give')&&ids.includes(old?.owner)&&!old.released&&!confirm('Transfert forcé : le capitaine peut avoir des modifications non sauvegardées. Continuer ?'))return;
 await runTransaction(db,async tx=>{const c=(await tx.get(settings)).data(),t=active(c);if(!ready(c)||c.session!==session||!sameTurn(t,old))throw Error('État du tour modifié. Réessayez.');let owner,index=t?.index??-1,resumeTeam=null;
 if(kind==='start'){if(t)throw Error('Carte déjà ouverte');owner='tutor';}
 else if(kind==='give'){const map=await tx.get(doc(db,'conceptMaps','s'+session));if(!map.exists())throw Error('Attendez la première sauvegarde de la carte cumulative avant de céder la main.');if(!t||t.owner==='closed'||!ids.includes(team)||(t.owner===team&&!t.released))throw Error('Tour non autorisé');const member=await tx.get(doc(db,'members',c.captains[team]));if(!member.exists()||member.data().team!==team)throw Error('Capitaine non valide');owner=team;index=order(c).indexOf(team);}
 else if(kind==='take'){if(!t||t.owner==='tutor')throw Error('Carte non ouverte ou déjà au tuteur');owner='tutor';}
 else{const map=await tx.get(doc(db,'conceptMaps','s'+session));if(!map.exists())throw Error('Carte non initialisée.');if(!t||(t.owner!=='tutor'&&!t.released))throw Error('Tour non terminé');owner='closed';}
 tx.update(settings,{diagramTurn:{session,owner,index,token:crypto.randomUUID(),released:false,resumeTeam}});});$('turnNotice').textContent='';
 }catch(e){$('turnNotice').textContent=e.message;}finally{busy=false;if(cfg)syncTutorTurn(cfg,roster);}}
if($('turnTake')){ $('turnRetry').onclick=()=>{startAttempt=String(cfg.session);change('start');};for(const [id,k] of [['turnTake','take'],['turnEnd','end']])$(id).onclick=()=>change(k);for(let i=0;i<3;i++)$('turnTeam'+i).onclick=()=>{if(cfg&&ready(cfg))change('give',order(cfg)[i]);};}
let viewStop=null,viewKey='',viewGeneration=0;
async function viewXml(xml,g){try{const bytes=new TextEncoder().encode(encodeURIComponent(xml));const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));const compressed=new Uint8Array(await new Response(stream).arrayBuffer());let binary='';for(const b of compressed)binary+=String.fromCharCode(b);if(g!==viewGeneration)return;const f=document.createElement('iframe');f.className='diagramFrame';f.title='Carte conceptuelle en lecture seule';f.src='https://viewer.diagrams.net/?nav=1&layers=1#R'+encodeURIComponent(btoa(binary));$('mapViewer').replaceChildren(f);}catch(e){if(g===viewGeneration)$('mapViewer').textContent='Visualisation indisponible : '+e.message;}}
function viewer(n,enabled){const key=enabled?String(n):'';if(key===viewKey)return;viewKey=key;viewStop?.();viewStop=null;viewGeneration++;$('mapViewer').replaceChildren();if(!enabled)return;viewStop=onSnapshot(doc(db,'conceptMaps','s'+n),s=>{const g=++viewGeneration;if(s.exists())viewXml(s.data().xml,g);else $('mapViewer').textContent='En attente de la première sauvegarde du tuteur.';},e=>{$('mapViewer').textContent=e.message;});}
export function syncStudentTurn(uid,m,c){if(!$('studentDiagram'))return;studentUid=uid;studentMember=m;cfg=c;const t=active(c),visible=!!uid&&!!t&&ids.includes(m?.team),edit=visible&&t.owner===m.team&&!t.released&&c.captains[m.team]===uid;$('studentDiagram').hidden=!visible;syncDiagramPdf(visible?c.session:0);diagramPermission(edit,t?.token,true);if(!visible){viewer(0,false);if(!uid)clearDiagrams();return;}diagramSession(c.session);$('studentTurnStatus').textContent=describe(c,t)+(edit?' Vous êtes le capitaine actif.':' Lecture seule.');$('diagramHost').hidden=!edit;$('turnRelease').hidden=!edit;$('turnRelease').disabled=busy;viewer(c.session,!edit);if(edit&&!busy)diagramAutoOpen();}
if($('turnRelease'))$('turnRelease').onclick=async()=>{if(busy)return;busy=true;const t=active(cfg),uid=studentUid,team=studentMember?.team;try{if(!t||t.owner!==team||cfg.captains[team]!==uid)throw Error('Tour non autorisé');if(!confirm('Terminer votre tour ? Validez le texte de chaque boîte avant de continuer.'))return;if(!await diagramFinish())return;await runTransaction(db,async tx=>{const c=(await tx.get(settings)).data();if(c.diagramTurn?.token!==t.token||c.diagramTurn.released||c.captains[team]!==uid)throw Error('Tour modifié');tx.update(settings,{'diagramTurn.released':true});});$('studentTurnNotice').textContent='Tour terminé. Le tuteur peut attribuer la main.';}catch(e){$('studentTurnNotice').textContent=e.message;}finally{busy=false;syncStudentTurn(studentUid,studentMember,cfg);}};

let logStop=null,logSession=0,logData=null,logError='',logGeneration=0;
function renderLog(){const el=$('diagramLogRows');if(!el)return;el.replaceChildren();if(logError){el.textContent=logError;return;}const entries=Object.values(logData||{}).filter(e=>e?.at?.toDate&&Number.isInteger(e.revision)).sort((a,b)=>b.revision-a.revision).slice(0,4);if(!entries.length){el.textContent=logSession?'Aucune sauvegarde journalisée pour cette séance.':'En attente de l’activation de la carte.';return;}for(const e of entries){const row=document.createElement('div');row.style.cssText='display:grid;grid-template-columns:minmax(145px,auto) 1fr auto;gap:12px;padding:3px 0;font-variant-numeric:tabular-nums';const name=e.tutor?'Tuteur':roster.find(m=>m.uid===e.uid)?.name||'Étudiant (nom indisponible)';for(const value of [e.at.toDate().toLocaleString('fr-CA',{timeZone:'America/Toronto',hour12:false}),name,'Rév. '+e.revision]){const span=document.createElement('span');span.textContent=value;row.append(span);}el.append(row);}}
function watchLog(n){if(n===logSession)return;logStop?.();logStop=null;logSession=n;logData=null;logError='';const g=++logGeneration;renderLog();if(!n)return;logStop=onSnapshot(doc(db,'conceptMapLogs','s'+n),{includeMetadataChanges:true},s=>{if(g!==logGeneration||s.metadata.hasPendingWrites||s.metadata.fromCache)return;logData=s.data()||{};logError='';renderLog();},e=>{if(g!==logGeneration)return;logError='Journal indisponible : '+e.message;renderLog();});}
