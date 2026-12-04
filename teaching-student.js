import {auth,db,$} from './common.js';
import {collection,query,where,onSnapshot,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const root=$('teachingList'), section=$('teachingDocuments'), status=$('teachingStatus');
let uid=null, stop=null, generation=0, files=new Map(), busy=false, ready=false;
export function syncTeachingDocuments(next){
 next=next||null;
 if(next===uid)return;
 generation++;stop?.();stop=null;uid=next;files.clear();busy=false;ready=false;status.textContent='';section.hidden=!uid;render();
 if(!uid)return;
 const token=generation;
 stop=onSnapshot(query(collection(db,'teachingFiles'),where('published','==',true)),{includeMetadataChanges:true},snap=>{
  if(token!==generation)return;
  if(snap.metadata.fromCache){files.clear();ready=false;render();return;}
  files=new Map(snap.docs.map(s=>[s.id,s.data()]));ready=true;render();
 },e=>{if(token!==generation)return;files.clear();ready=false;render();status.textContent='Documents indisponibles : '+e.message;});
}
function render(){
 root.replaceChildren();if(!uid)return;
 if(!ready){root.textContent='Vérification de la disponibilité…';return;}
 for(let session=1;session<=3;session++){
  const group=document.createElement('div'),h=document.createElement('h3');h.textContent=`Séance ${session}`;group.append(h);root.append(group);
  for(const kind of ['pdf','drawio']){
   if(session===1 && kind==='pdf')continue;
   const id=`s${session}-${kind}`,d=files.get(id),line=document.createElement('p'),b=document.createElement('button');
   const label=kind==='pdf'?'Dossier PDF':'Carte conceptuelle Draw.io';
   if(!d){line.textContent=label+' — Non disponible';line.className='muted';group.append(line);continue;}
   line.textContent=label+' — '+d.name;group.append(line);
   b.type='button';b.textContent=kind==='pdf'?'Consulter le PDF':'Télécharger le fichier Draw.io';b.disabled=busy;b.onclick=()=>retrieve(id,d,kind);group.append(b);
  }
 }
}
async function retrieve(id,meta,kind){
 if(busy||!uid)return;
 const token=generation, owner=uid;
 const tab=kind==='pdf'?window.open('about:blank','_blank'):null;
 if(tab){tab.opener=null;tab.document.body.textContent='Chargement du PDF…';}
 busy=true;render();
 const guard=()=>{if(token!==generation||auth.currentUser?.uid!==owner||files.get(id)?.version!==meta.version)throw Error('Accès modifié ou retiré.');};
 try{
  guard();const ref=doc(db,'teachingFiles',id), initial=(await getDocFromServer(ref)).data();
  if(!initial?.published||initial.version!==meta.version)throw Error('Document non disponible.');
  if(!Number.isInteger(meta.size)||meta.size<1||meta.size>20000000||meta.count!==Math.ceil(meta.size/500000))throw Error('Métadonnées invalides.');
  const bytes=new Uint8Array(meta.size);let offset=0;
  for(let i=0;i<meta.count;i++){
   guard();status.textContent=`Chargement : fragment ${i+1}/${meta.count}`;
   const s=await getDocFromServer(doc(ref,'versions',meta.version,'chunks',String(i).padStart(4,'0'))),d=s.data();
   if(!d||d.index!==i)throw Error('Fragment manquant ou invalide.');
   const part=atob(d.data);if(part.length!==Math.min(500000,meta.size-offset))throw Error('Taille de fragment invalide.');
   for(let j=0;j<part.length;j++)bytes[offset++]=part.charCodeAt(j);
  }
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(offset!==meta.size||hash!==meta.sha256)throw Error('Vérification SHA-256 échouée.');
  const final=(await getDocFromServer(ref)).data();guard();if(!final?.published||final.version!==meta.version)throw Error('Accès retiré.');
  const url=URL.createObjectURL(new Blob([bytes],{type:kind==='pdf'?'application/pdf':'application/octet-stream'}));
  if(tab&&!tab.closed)tab.location.replace(url);else{const a=document.createElement('a');a.href=url;a.download=meta.name;document.body.append(a);a.click();a.remove();}
  setTimeout(()=>URL.revokeObjectURL(url),300000);status.textContent='Document vérifié (SHA-256).';
 }catch(e){if(tab&&!tab.closed)tab.close();if(token===generation)status.textContent=e.message||String(e);}
 finally{if(token===generation){busy=false;render();}}
}
