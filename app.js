import {syncSummary} from './shared-summary.js?v=66summary65';
import {syncStudentTurn} from "./diagram-turn.js?v=66protect2";
import {assignment,validAssignment,locked,panel,label,ids} from './assignments.js?v=66bis-revised2';
import {syncCollaborative} from './collaborative.js?v=49';
import {renderPhases,archiveAccess,archiveMessage} from './phases.js?v=66bis-revised2';
import {syncTeachingDocuments} from './teaching-student.js?v=66quinquies4fix8';
import {auth,db,$,status,fail} from './common.js';
import {signInWithEmailAndPassword,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {doc,onSnapshot,runTransaction,getDoc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
let busy=false;
let metadata={}; let loadedResources={};
let stops=[],member=null,config=null,team=null,allowed=false;
function render(){ syncSummary(allowed&&member?auth.currentUser?.uid:null,config); try{syncStudentTurn(allowed&&member?auth.currentUser?.uid:null,member,config);}catch(e){console.error("Carte conceptuelle :",e);$("studentDiagram").hidden=true;status("Carte conceptuelle indisponible : "+e.message);} syncCollaborative(allowed && member ? auth.currentUser?.uid : null,member,config); renderPhases(config,!!(allowed && member)); syncTeachingDocuments(allowed && member ? auth.currentUser?.uid : null); $('registration').hidden=!allowed||!!member; $('joinForm').querySelector('button').disabled=config?.teamsLocked===true; $('dashboard').hidden=!allowed||!member; $('archives').hidden=!allowed||!member; if(member){$('identityName').textContent=member.name;$('identityCrown').hidden=!(allowed&&config?.teamsLocked===true&&!config?.resetting&&ids.includes(member.team)&&auth.currentUser?.uid&&config?.captains?.[member.team]===auth.currentUser.uid);$('assignment').textContent=!ids.includes(member.team)?"En attente de répartition par le tuteur":`Équipe ${member.team} — ${panel(config,member.team)?"Panneau "+panel(config,member.team):"Panneau en attente d’attribution"}`;$('budget').textContent=`Crédits documentaires : ${team?.credits??'…'}/3`;renderArchives();}}
$('loginForm').onsubmit=async e=>{e.preventDefault();try{const code=$('code').value.trim().toUpperCase();if(!/^ASTRO-(0[1-9]|1[0-2])$/.test(code))throw Error('Code de test inconnu');await signInWithEmailAndPassword(auth,code.toLowerCase()+'@example.invalid',code+'-test');status('');}catch(e){fail(e)}};
$('logout').onclick=()=>signOut(auth).catch(fail);
onAuthStateChanged(auth,u=>{stops.forEach(f=>f());stops=[];member=null;team=null;config=null;allowed=false;metadata={};loadedResources={};$('login').hidden=!!u;$('logout').hidden=!u;render();if(!u)return;let teamStop=()=>{};stops.push(()=>teamStop());stops.push(onSnapshot(doc(db,'allowed',u.uid),s=>{allowed=s.exists();render();if(!allowed)status('Compte non autorisé.');},fail));stops.push(onSnapshot(doc(db,'settings','current'),s=>{config=s.data();render()},fail));stops.push(onSnapshot(doc(db,'members',u.uid),s=>{member=s.data()||null;metadata={};loadedResources={};teamStop();team=null;if(member&&ids.includes(member.team))teamStop=onSnapshot(doc(db,'teams',member.team),t=>{team=t.data();render()},fail);render()},fail));});
$('joinForm').onsubmit=async e=>{e.preventDefault();try{const uid=auth.currentUser.uid,name=$('name').value.trim();if(!name)throw Error('Nom requis');await runTransaction(db,async tx=>{const m=doc(db,'members',uid),c=doc(db,'settings','current');const [ms,cs]=await Promise.all([tx.get(m),tx.get(c)]);if(ms.exists())throw Error('Déjà inscrit');if(cs.data().teamsLocked||cs.data().resetting)throw Error('Inscriptions verrouillées');tx.set(m,{name,team:''});});status('Inscription enregistrée.')}catch(e){fail(e)}};

function renderArchives(){
 const root=$('archives');root.replaceChildren();
 if(!member || !team || !config||!config.teamsLocked||config.resetting)return;
 const currentUid=auth.currentUser?.uid;
 const assigned=panel(config,member.team);
 const current=document.createElement('section');root.append(current);
 const heading=document.createElement('h2');heading.textContent='Archives de la séance en cours';current.append(heading);
 const notice=document.createElement('p');notice.id='archiveNotice';notice.textContent=archiveMessage(config);current.append(notice);
 if(!assigned)notice.textContent="Attributions non verrouillées.";
 for(let n=1;assigned&&n<=3;n++){
  const key=`p${assigned}a${n}`, revealed=(team.revealed||[]).includes(key);
  const box=document.createElement('div'), title=document.createElement('p'), button=document.createElement('button');
  title.textContent=`Archive ${n} — ${metadata[key]?.label||'Chargement…'}`;box.append(title);
  if(metadata[key]){const d=document.createElement('p');d.textContent=metadata[key].description;box.append(d);}else if(!metadata[key]){metadata[key]={label:'Chargement…',description:''};getDoc(doc(db,'archiveMetadata',key)).then(s=>{if(auth.currentUser?.uid!==currentUid)return;metadata[key]=s.exists()?s.data():{label:'Non configurée'};renderArchives();}).catch(fail);}
  button.textContent=revealed?'Déjà révélée — voir les archives accessibles':'Révéler (1 crédit)';
  button.disabled=busy||revealed||team.credits<=0||!archiveAccess(config).open;
  button.onclick=()=>openArchive(key,revealed).catch(fail);box.append(button);current.append(box);
 }
 const accessible=document.createElement('section');root.append(accessible);
 const h=document.createElement('h2');h.textContent='Archives accessibles à votre équipe';accessible.append(h);
 const keys=[...new Set(team.revealed||[])].filter(k=>/^p[1-9]a[1-3]$/.test(k)).sort();
 if(!keys.length){const p=document.createElement('p');p.className='muted';p.textContent='Aucune archive révélée pour le moment.';accessible.append(p);}
 let lastSession=0;
 for(const key of keys){
  const p=Number(key[1]),n=Number(key[3]),session=Math.ceil(p/3);
  if(session!==lastSession){const sub=document.createElement('h3');sub.textContent=`Séance ${session} — Panneau ${p}`;accessible.append(sub);lastSession=session;}
  if(loadedResources[key])appendResource(accessible,loadedResources[key]);
  else{const b=document.createElement('button');b.textContent=`Consulter — Panneau ${p}, archive ${n}`;b.disabled=busy;b.onclick=()=>openArchive(key,true).catch(fail);accessible.append(b);}
 }
}
async function openArchive(key,revealed){
 if(busy)return;
 if(!revealed&&!confirm('Utiliser un crédit commun à votre équipe ?'))return;
 busy=true;renderArchives();
 try{
 const uid=auth.currentUser.uid,id=member.team,t=doc(db,'teams',id);
 if(!revealed)await runTransaction(db,async tx=>{
  const [ts,ms,cs]=await Promise.all([tx.get(t),tx.get(doc(db,'members',uid)),tx.get(doc(db,'settings','current'))]);
  const d=ts.data(),list=d.revealed||[],assigned=panel(cs.data(),id);
  if(ms.data().team!==id||!['1','2','3'].some(n=>key===`p${assigned}a${n}`))throw Error('Équipe ou séance modifiée');
  if(list.includes(key))return;
  if(!archiveAccess(cs.data()).open)throw Error('Archives verrouillées');
  if(d.credits<=0)throw Error('Aucun crédit restant');
  tx.update(t,{credits:d.credits-1,revealed:[...list,key],lastEvent:{key,uid,name:ms.data().name,session:cs.data().session,at:serverTimestamp()}});
  tx.set(doc(db,'teams',id,'history',key),{key,uid,name:ms.data().name,session:cs.data().session,at:serverTimestamp()});
 });
 const snap=await getDoc(doc(db,'archiveResources',key));if(!snap.exists())throw Error('Ressource non configurée : '+key);loadedResources[key]=snap.data();status('Archive accessible à votre équipe.');
 }finally{busy=false;renderArchives();}
}

function appendResource(root,r){const box=document.createElement('div'),a=document.createElement('a'),d=document.createElement('p');a.textContent=r.title+' — '+r.source;const url=new URL(r.url);if(url.protocol!=='https:')return;a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';d.textContent=r.reading;box.append(a,d);root.append(box);}

let lastArchiveOpen=null;
setInterval(()=>{if(!allowed||!member||!team||!config){lastArchiveOpen=null;return;}const a=archiveAccess(config);if(a.open!==lastArchiveOpen){lastArchiveOpen=a.open;renderArchives();}const notice=$('archiveNotice');if(notice)notice.textContent=archiveMessage(config);},250);
