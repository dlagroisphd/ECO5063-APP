import {assignment,validAssignment,locked,panel,label,ids} from './assignments.js?v=66bis';
import {auth,db,$,fail,status} from './common.js';
import {doc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const phases=[['Lecture du PROSIT',15,'Lire les trois panneaux et noter les difficultés.'],['Identification des faits et des termes',15,'Distinguer les observations, les termes inconnus et les interprétations.'],['Formulation des hypothèses',20,'Proposer des explications et les discuter.'],['Définition des objectifs de recherche',15,'Formuler les questions de recherche.'],['Pause',10,'Pause collective.'],['Recherche documentaire en sous-groupes',50,'Répartir les tâches, rechercher, discuter et préparer la restitution.'],['Mise en commun des connaissances',35,'Présenter les résultats et discuter avec les autres équipes.'],['Synthèse collective — carte conceptuelle',20,'Relier les concepts et construire la synthèse collective.']];
let latest=null,busy=false;
const validTimer=c=>c?.timer?.session===c?.session && c.timer.phase===phaseOf(c) && Number.isFinite(c.timer.remainingMs);
const remaining=(t,now=Date.now())=>t.remainingMs-(t.running&&t.anchor?.toMillis?Math.max(0,now-t.anchor.toMillis()):0);
function tick(){const n=phaseOf(latest),el=$('timerDisplay');if(!el)return;const active=!!latest&&n>=1&&n<=8; $('timerBox').hidden=!active;if(!active)return;const t=validTimer(latest)?latest.timer:null;const ms=t?remaining(t):phases[n-1][1]*60000;const sec=Math.ceil(Math.abs(ms)/1000);el.textContent=(ms<0?'+':'')+`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;el.style.color=ms<=0?'#ffadad':'#e4c68b';$('timerState').textContent=!t?'Chronomètre non démarré':(ms<=0?'Temps prévu écoulé — ':'')+(t.running?'En cours':'En pause');}
setInterval(tick,250);
export function archiveAccess(c,now=Date.now()){
 const t=c?.timer; const active=phaseOf(c)===6 && t?.session===c.session && t.phase===6 && Number.isFinite(t.researchMs);
 const elapsed=active?t.researchMs+(t.running&&t.anchor?.toMillis?Math.max(0,now-t.anchor.toMillis()):0):0;
 const left=Math.max(0,600000-elapsed);
 const auto=locked(c)&&active&&c.teamsLocked===true&&c.archiveMode==='auto';
 return {open:auto&&left===0,waiting:auto&&left>0,left};
}
export function archiveMessage(c){const a=archiveAccess(c);const sec=Math.ceil(a.left/1000);return a.open?'Nouvelles révélations autorisées.':a.waiting?`Archives accessibles dans ${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')} de recherche effective.`:'Nouvelles révélations verrouillées.';}
const fresh=(session,phase,running=true)=>({session,phase,remainingMs:phases[phase-1][1]*60000,researchMs:0,running,anchor:serverTimestamp()});
const phaseOf=c=>c?.phaseSession===c?.session && Number.isInteger(c?.phase) && c.phase>=0 && c.phase<=9?c.phase:0;
const clock=m=>`${Math.floor(m/60)}h${String(m%60).padStart(2,'0')}`;
export function renderPhases(config,visible,admin=false){
 const root=$('phasePanel');root.hidden=!visible;if(!visible){latest=null;tick();return;}latest=config;tick();
 const n=phaseOf(config);$('phaseHeading').textContent=!config?'Chargement…':`Séance ${config.session} — ${n===0?'En attente du démarrage':n===9?'Séance terminée':`Phase ${n}/8 : ${phases[n-1][0]}`}`;
 $('phaseInstruction').textContent=n>=1&&n<=8?phases[n-1][2]:n===9?'La séance est terminée.':'Le tuteur donnera le signal de départ.';
 const list=$('phaseList');list.replaceChildren();let minute=750;
 phases.forEach(([name,duration],i)=>{const p=document.createElement('div');p.className='phaseRow'+(n===i+1?' phaseActive':n>i+1?' phaseDone':'');const a=document.createElement('span'),b=document.createElement('span');a.textContent=`${n>i+1?'✓ ':''}${i+1}. ${name}`;b.textContent=`${clock(minute)}–${clock(minute+duration)} · ${duration} min`;minute+=duration;p.append(a,b);if(n===i+1)p.setAttribute('aria-current','step');list.append(p);});
 if(admin){const active=n>=1&&n<=8;for(const id of ['timerToggle','timerPlus1','timerPlus5','timerMinus1','timerReset'])$(id).disabled=busy||!active;$('timerToggle').textContent=validTimer(config)&&config.timer.running?'Mettre en pause':validTimer(config)?'Reprendre':'Démarrer le chronomètre';$('phasePrev').disabled=busy||!config||n===0;$('phaseNext').disabled=busy||!config||n===9;$('phaseReset').disabled=busy||!config||n===0;$('phaseNext').textContent=n===0?'Démarrer la séance':n===8?'Terminer la séance':'Phase suivante';}
}
export function initPhaseControls(){
 async function change(delta){if(busy||!latest||!auth.currentUser)return;const session=latest.session,old=phaseOf(latest),target=delta===0?0:old+delta;if(target<0||target>9)return;if(delta===0&&!confirm('Revenir à l’état avant démarrage ? Les crédits et documents sont conservés.'))return;busy=true;renderPhases(latest,true,true);try{await runTransaction(db,async tx=>{const ref=doc(db,'settings','current'),s=await tx.get(ref),c=s.data();if(c.session!==session||phaseOf(c)!==old)throw Error('La séance ou la phase a changé. Réessayez.');if(target===6&&!locked(c))throw Error("Verrouillez les attributions des panneaux avant la recherche.");tx.update(ref,{phase:target,phaseSession:session,...(target<6||target>8||old<6||old>8?{workbookOpen:false}:{}),timer:target>=1&&target<=8?fresh(session,target):null,archivesOpen:false,archiveMode:target===6?'auto':'locked',...(target===6?{teamsLocked:true}:{})});});status('Phase enregistrée.');}catch(e){fail(e);}finally{busy=false;if(latest)renderPhases(latest,true,true);}}
 async function edit(action){if(busy||!latest||!auth.currentUser)return;const session=latest.session,n=phaseOf(latest);if(n<1||n>8)return;busy=true;renderPhases(latest,true,true);try{await runTransaction(db,async tx=>{const ref=doc(db,'settings','current'),snap=await tx.get(ref),c=snap.data();if(c.session!==session||phaseOf(c)!==n)throw Error('La phase a changé. Réessayez.');const t=validTimer(c)?c.timer:null;let ms=t?remaining(t):phases[n-1][1]*60000;const researchMs=n===6&&t? (t.researchMs||0)+(t.running&&t.anchor?.toMillis?Math.max(0,Date.now()-t.anchor.toMillis()):0):0;let running=t?.running===true;if(action==='toggle')running=!running;else if(action==='reset')ms=phases[n-1][1]*60000;else ms+=action*60000;tx.update(ref,{timer:{session,phase:n,remainingMs:ms,researchMs,running,anchor:serverTimestamp()}});});status('Chronomètre enregistré.');}catch(e){fail(e);}finally{busy=false;if(latest)renderPhases(latest,true,true);}}
 $('timerToggle').onclick=()=>edit('toggle');$('timerPlus1').onclick=()=>edit(1);$('timerPlus5').onclick=()=>edit(5);$('timerMinus1').onclick=()=>edit(-1);$('timerReset').onclick=()=>edit('reset');
 $('phasePrev').onclick=()=>change(-1);$('phaseNext').onclick=()=>change(1);$('phaseReset').onclick=()=>change(0);
}
