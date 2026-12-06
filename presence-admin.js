import {app} from './firebase-config.js';
import {auth,db,$} from './common.js';
import {getDatabase,ref,update,get} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import {doc,collection,getDocFromServer,getDocsFromServer} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const rtdb=getDatabase(app,'https://eco5063-app-default-rtdb.firebaseio.com/');
export async function execute(sync,verifyOnly=false){
 const buttons=[$('syncPresence'),$('revokePresence')];buttons.forEach(b=>b.disabled=true);
 const out=$('presenceStatus');
 try{
  const uid=auth.currentUser?.uid;if(!uid)throw Error('Connexion requise.');
  if(!(await getDocFromServer(doc(db,'admins',uid))).exists())throw Error('Accès tuteur refusé.');
  const root=ref(rtdb);
  if(!sync){await update(root,{presenceMembers:null,presenceRoster:null,presence:null});out.textContent='Permissions et présence révoquées.';return;}
  const c=(await getDocFromServer(doc(db,'settings','current'))).data();
  if(c?.teamsLocked!==true||c.resetting)throw Error('Verrouiller les équipes avant la synchronisation.');
  const rows=await getDocsFromServer(collection(db,'members'));
  const roster={};
  for(const row of rows.docs){const m=row.data();if(!['1','2','3'].includes(m.team)||typeof m.name!=='string'||!m.name.trim()||m.name.length>100)throw Error('Inscription invalide : '+row.id);roster[row.id]={team:m.team,name:m.name};}
  const index={};for(const [uid,m] of Object.entries(roster))(index[m.team]??={})[uid]=true;
  if(!verifyOnly)await update(root,{presenceMembers:roster,presenceRoster:index,presence:null});
  const check=(await get(ref(rtdb,'presenceMembers'))).val()||{};
  if(Object.keys(check).length!==Object.keys(roster).length||Object.entries(roster).some(([k,v])=>check[k]?.team!==v.team||check[k]?.name!==v.name))throw Error('Vérification de la copie échouée.');
  const actual=(await get(ref(rtdb,'presenceRoster'))).val()||{}; if(Object.keys(actual).length!==Object.keys(index).length||Object.entries(index).some(([t,v])=>Object.keys(actual[t]||{}).length!==Object.keys(v).length||Object.keys(v).some(k=>actual[t]?.[k]!==true)))throw Error('Index des équipes non synchronisé.');
  out.textContent=`${Object.keys(roster).length} inscriptions synchronisées et vérifiées.`;return true;
 }catch(e){out.textContent='Permissions non confirmées : '+(e.message||String(e));return false;}finally{buttons.forEach(b=>b.disabled=false);}
}
$('syncPresence').onclick=()=>execute(true);
$('revokePresence').onclick=()=>execute(false);
