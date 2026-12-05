import {renderPhases,initPhaseControls,archiveAccess,archiveMessage} from './phases.js?v=58';
import {auth,db,$,status,fail} from './common.js';
import {signInWithEmailAndPassword,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {doc,collection,getDoc,onSnapshot,runTransaction,updateDoc,getDocs,writeBatch,deleteField} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
let stops=[],members=[],teams={},config={total:12,session:1};
$('loginForm').onsubmit=async e=>{e.preventDefault();try{await signInWithEmailAndPassword(auth,$('email').value,$('password').value);status('')}catch(e){fail(e)}};$('logout').onclick=()=>signOut(auth).catch(fail);
function render(){ renderWorkbook(); renderPhases(config,!$('dashboard').hidden,true); $('toggleTeams').textContent=config.teamsLocked===true?'Déverrouiller les équipes':'Verrouiller les équipes'; renderHistory(); $('count').textContent=`${members.length} / ${config.total} inscrits`;const root=$('teams');root.replaceChildren();for(const id of ['1','2','3']){const s=document.createElement('section'),h=document.createElement('h2');h.textContent=`Équipe ${id} · Panneau ${(config.session-1)*3+Number(id)}`;s.append(h);const occupancy=document.createElement('p');const capacity=Math.floor(config.total/3)+(Number(id)<=config.total%3?1:0);occupancy.textContent=`${teams[id]?.count??'…'} / ${capacity}`;occupancy.style.fontWeight='bold';s.append(occupancy);const p=document.createElement('p');p.textContent=`${teams[id]?.credits??'…'} crédits`;s.append(p);for(const m of members.filter(m=>m.team===id).sort((a,b)=>a.name.localeCompare(b.name,'fr-CA',{numeric:true,sensitivity:'base'}))){const label=document.createElement('label');label.textContent=m.name;const sel=document.createElement('select');for(const v of ['1','2','3']){const o=document.createElement('option');o.value=v;o.textContent='Équipe '+v;sel.append(o)}sel.value=id;sel.disabled=config.teamsLocked===true;sel.onchange=()=>move(m,sel.value).catch(fail);label.append(sel);s.append(label)}root.append(s)}}
async function move(m,id){if(id===m.team)return;if(config.teamsLocked===true)throw Error('Équipes verrouillées');await runTransaction(db,async tx=>{const mr=doc(db,'members',m.uid),old=doc(db,'teams',m.team),next=doc(db,'teams',id);const [a,b,c]=await Promise.all([tx.get(mr),tx.get(old),tx.get(next)]);if(a.data().team!==m.team)throw Error('Inscription modifiée');tx.update(mr,{team:id});tx.update(old,{count:b.data().count-1});tx.update(next,{count:c.data().count+1});});status('Équipe modifiée.')}
onAuthStateChanged(auth,async u=>{stops.forEach(f=>f());stops=[];$('dashboard').hidden=true;renderPhases(null,false,true);$('login').hidden=false;if(!u)return;try{if(!(await getDoc(doc(db,'admins',u.uid))).exists()){await signOut(auth);throw Error('Accès tuteur refusé')} $('dashboard').hidden=false;$('login').hidden=true;stops.push(onSnapshot(collection(db,'members'),s=>{members=s.docs.map(d=>({...d.data(),uid:d.id}));render()},fail),onSnapshot(collection(db,'teams'),s=>{teams=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));render()},fail),onSnapshot(doc(db,'settings','current'),s=>{if(!s.exists()){status('Initialiser Firestore selon le README.');return}config=s.data();$('total').value=config.total;$('session').value=config.session;render()},fail));for(const id of ['1','2','3'])stops.push(onSnapshot(collection(db,'teams',id,'history'),s=>{history[id]=s.docs.map(d=>d.data());renderHistory()},fail));}catch(e){fail(e)}});
$('configForm').onsubmit=async e=>{e.preventDefault();try{await runTransaction(db,async tx=>{const ref=doc(db,'settings','current'),snap=await tx.get(ref),session=Number($('session').value);tx.update(ref,{total:Number($('total').value),session,...(snap.data().session!==session?{phase:0,phaseSession:session,timer:null,workbookOpen:false,archivesOpen:false,archiveMode:'locked'}:{})});});status('Configuration enregistrée.')}catch(e){fail(e)}};

let history={};
function renderHistory(){
 refreshArchiveState();
 const root=$('history');root.replaceChildren();
 const events=Object.entries(history).flatMap(([id,rows])=>rows.map(e=>({...e,id}))).sort((a,b)=>(b.at?.toMillis()||0)-(a.at?.toMillis()||0));
 if(!events.length)root.textContent='Aucune révélation enregistrée depuis la V2.1.';
 for(const e of events){const p=document.createElement('p');p.textContent=`${e.at?.toDate().toLocaleString('fr-CA')||'En cours'} — ${e.name} · Équipe ${e.id} · Séance ${e.session} · ${e.key}`;root.append(p);}
}
function refreshArchiveState(){
 if($('dashboard').hidden)return;
 $('archiveState').textContent=archiveMessage(config);
 const active=config.phase===6&&config.phaseSession===config.session;
 $('toggleArchives').disabled=!active||config.teamsLocked!==true;
 $('toggleArchives').textContent=config.archiveMode==='auto'?'Verrouiller les révélations':'Réactiver le déverrouillage automatique';
}
setInterval(refreshArchiveState,250);
$('toggleArchives').onclick=async()=>{try{await runTransaction(db,async tx=>{const ref=doc(db,'settings','current'),snap=await tx.get(ref),c=snap.data();if(c.phase!==6||c.phaseSession!==c.session||c.teamsLocked!==true)throw Error('Phase 6 et équipes verrouillées requises.');tx.update(ref,{archivesOpen:false,archiveMode:c.archiveMode==='auto'?'locked':'auto'});});}catch(e){fail(e)}};
$('resetArchives').onclick=async()=>{if(!confirm('Effacer toutes les révélations et leur historique, et rendre 3 crédits à chaque équipe ? Les inscriptions seront conservées.'))return;const b=$('resetArchives'),t=$('toggleArchives');b.disabled=t.disabled=true;try{
 await updateDoc(doc(db,'settings','current'),{archivesOpen:false,archiveMode:'locked'});
 const batch=writeBatch(db);
 for(const id of ['1','2','3']){const rows=await getDocs(collection(db,'teams',id,'history'));for(const row of rows.docs)batch.delete(row.ref);batch.update(doc(db,'teams',id),{credits:3,revealed:[],lastEvent:deleteField()});}
 await batch.commit();status('Archives réinitialisées. Révélations verrouillées.');
 }catch(e){fail(e)}finally{b.disabled=t.disabled=false;}};

$('toggleTeams').onclick=async()=>{try{if(config.teamsLocked===true && !confirm('Autoriser exceptionnellement les changements d’équipe ?'))return;await updateDoc(doc(db,'settings','current'),{teamsLocked:config.teamsLocked!==true,...(config.teamsLocked===true?{archivesOpen:false,archiveMode:'locked'}:{})});}catch(e){fail(e)}};
$('importCatalogue').onclick=async()=>{try{const file=$('catalogue').files[0];if(!file)throw Error('Choisir le catalogue JSON privé');const data=JSON.parse(await file.text());const batch=writeBatch(db);for(let p=1;p<=9;p++)for(let a=1;a<=3;a++){const k=`p${p}a${a}`,m=data.archiveMetadata[k],r=data.archiveResources[k];if(!m?.label||!m.description||!r?.title||!r.source||!r.reading||new URL(r.url).protocol!=='https:')throw Error('Archive invalide : '+k);batch.set(doc(db,'archiveMetadata',k),m);batch.set(doc(db,'archiveResources',k),r);}await batch.commit();status('27 archives importées.');}catch(e){fail(e)}};

import './teaching-import.js?v=3.0-layout49';

initPhaseControls();

function renderWorkbook(){
 const enabled=config.session===1&&config.phaseSession===1&&config.phase>=6&&config.phase<=8;
 const opened=enabled&&config.workbookOpen===true;
 $('workbookState').textContent=config.session!==1?'Document interactif : pilote disponible uniquement pour la séance 1.':opened?'Document interactif : déverrouillé.':'Document interactif : verrouillé (déverrouillage à partir de la phase 6).';
 $('toggleWorkbook').disabled=!enabled;
 $('toggleWorkbook').textContent=opened?'Verrouiller le document interactif':'Déverrouiller le document interactif';
}
$('toggleWorkbook').onclick=async()=>{try{await runTransaction(db,async tx=>{const ref=doc(db,'settings','current'),s=await tx.get(ref),c=s.data();if(c.session!==1||c.phaseSession!==1||c.phase<6||c.phase>8)throw Error('Phase 6 à 8 de la séance 1 requise.');const opened=c.workbookOpen===true;if(opened&&!confirm('Verrouiller le document ? Les contributions non enregistrées risquent d’être perdues.'))return;tx.update(ref,{workbookOpen:!opened});});}catch(e){fail(e)}};

import './presence-admin.js?v=61bis5';

// Load optional live monitoring only when requested, independently of authentication.
const liveButton=$('liveToggle');
liveButton.onclick=async()=>{
 liveButton.disabled=true;
 try{
  await import('./tutor-live.js?v=63bis');
  liveButton.disabled=false;
  liveButton.onclick();
 }catch(error){
  console.error('Suivi en direct :',error);
  status('Suivi en direct indisponible : '+error.message);
  liveButton.disabled=false;
 }
};

const summaryButton=$('summaryToggle');
summaryButton.onclick=async()=>{
 summaryButton.disabled=true;
 try{const m=await import('./tutor-summary.js?v=64');summaryButton.onclick=m.toggleSummary;m.toggleSummary();}
 catch(error){console.error('Synthèse collective :',error);status('Synthèse indisponible : '+error.message);}
 finally{summaryButton.disabled=false;}
};
