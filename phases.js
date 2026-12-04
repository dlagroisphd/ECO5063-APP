import {auth,db,$,fail,status} from './common.js';
import {doc,runTransaction} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const phases=[['Lecture du PROSIT',15,'Lire les trois panneaux et noter les difficultés.'],['Identification des faits et des termes',15,'Distinguer les observations, les termes inconnus et les interprétations.'],['Formulation des hypothèses',20,'Proposer des explications et les discuter.'],['Définition des objectifs de recherche',15,'Formuler les questions de recherche.'],['Pause',10,'Pause collective.'],['Recherche documentaire en sous-groupes',50,'Répartir les tâches, rechercher, discuter et préparer la restitution.'],['Mise en commun des connaissances',35,'Présenter les résultats et discuter avec les autres équipes.'],['Synthèse collective — carte conceptuelle',20,'Relier les concepts et construire la synthèse collective.']];
let latest=null,busy=false;
const phaseOf=c=>c?.phaseSession===c?.session && Number.isInteger(c?.phase) && c.phase>=0 && c.phase<=9?c.phase:0;
const clock=m=>`${Math.floor(m/60)}h${String(m%60).padStart(2,'0')}`;
export function renderPhases(config,visible,admin=false){
 const root=$('phasePanel');root.hidden=!visible;if(!visible){latest=null;return;}latest=config;
 const n=phaseOf(config);$('phaseHeading').textContent=!config?'Chargement…':`Séance ${config.session} — ${n===0?'En attente du démarrage':n===9?'Séance terminée':`Phase ${n}/8 : ${phases[n-1][0]}`}`;
 $('phaseInstruction').textContent=n>=1&&n<=8?phases[n-1][2]:n===9?'La séance est terminée.':'Le tuteur donnera le signal de départ.';
 const list=$('phaseList');list.replaceChildren();let minute=750;
 phases.forEach(([name,duration],i)=>{const p=document.createElement('div');p.className='phaseRow'+(n===i+1?' phaseActive':n>i+1?' phaseDone':'');const a=document.createElement('span'),b=document.createElement('span');a.textContent=`${n>i+1?'✓ ':''}${i+1}. ${name}`;b.textContent=`${clock(minute)}–${clock(minute+duration)} · ${duration} min`;minute+=duration;p.append(a,b);if(n===i+1)p.setAttribute('aria-current','step');list.append(p);});
 if(admin){$('phasePrev').disabled=busy||!config||n===0;$('phaseNext').disabled=busy||!config||n===9;$('phaseReset').disabled=busy||!config||n===0;$('phaseNext').textContent=n===0?'Démarrer la séance':n===8?'Terminer la séance':'Phase suivante';}
}
export function initPhaseControls(){
 async function change(delta){if(busy||!latest||!auth.currentUser)return;const session=latest.session,old=phaseOf(latest),target=delta===0?0:old+delta;if(target<0||target>9)return;if(delta===0&&!confirm('Revenir à l’état avant démarrage ? Les crédits et documents sont conservés.'))return;busy=true;renderPhases(latest,true,true);try{await runTransaction(db,async tx=>{const ref=doc(db,'settings','current'),s=await tx.get(ref),c=s.data();if(c.session!==session||phaseOf(c)!==old)throw Error('La séance ou la phase a changé. Réessayez.');tx.update(ref,{phase:target,phaseSession:session,...(target!==6?{archivesOpen:false}:{})});});status('Phase enregistrée.');}catch(e){fail(e);}finally{busy=false;if(latest)renderPhases(latest,true,true);}}
 $('phasePrev').onclick=()=>change(-1);$('phaseNext').onclick=()=>change(1);$('phaseReset').onclick=()=>change(0);
}
