import {auth,db,$} from './common.js';
import {doc,getDocFromServer,writeBatch,serverTimestamp,runTransaction,onSnapshot} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const SIZE=500000, MAX=20000000;
const root=$('fileSlots'), msg=$('fileStatus');
let busy=false;
const slots=[];
function show(slot,d){
 slot.current=d||null;
 slot.verified=true;
 slot.info.textContent=d?`${d.name} — ${d.count} fragment(s) — ${d.published===true?'accessible aux étudiants':'privé'}`:'Aucun fichier importé';
 slot.publish.textContent=d?.published===true?'Retirer l’accès':'Rendre disponible';
 slot.publish.disabled=busy||!d||!slot.verified;
}
function setBusy(value){busy=value;for(const s of slots){s.button.disabled=value;s.publish.disabled=value||!s.current||!s.verified;}}

for(let session=1;session<=3;session++) {
 const group=document.createElement('div'), heading=document.createElement('h3'), columns=document.createElement('div');
 group.className='teaching-session'; heading.textContent=`Séance ${session}`; columns.className='teaching-columns';
 group.append(heading,columns); root.append(group);
 for(const kind of ['pdf','drawio']) {
 const id=`s${session}-${kind}`, box=document.createElement('div'), label=document.createElement('label'), input=document.createElement('input'), button=document.createElement('button'), info=document.createElement('p');
 box.className='teaching-slot'; label.textContent=kind==='pdf'?'Dossier PDF':'Carte conceptuelle Draw.io';
 input.type='file';input.accept='.'+kind;label.append(input);button.textContent='Importer / remplacer';button.type='button';info.textContent='État non vérifié';box.append(label,button,info);columns.append(box);
 const publish=document.createElement('button');publish.type='button';publish.textContent='Rendre disponible';publish.disabled=true;box.append(publish);
 const slot={id,info,button,publish,current:null,verified:false};slots.push(slot);
 publish.onclick=async()=>{if(busy||!slot.current||!slot.verified)return;
  const expected=slot.current, next=expected.published!==true;
  if(!confirm(next?`Rendre ${expected.name} accessible aux étudiants ?`:`Retirer l’accès à ${expected.name} ? Les copies déjà téléchargées resteront disponibles. Si ce PDF est celui de la séance active, le document interactif sera verrouillé et les contributions non enregistrées pourraient être perdues.`))return;
  setBusy(true);try{
   const ref=doc(db,'teachingFiles',id);
   await runTransaction(db,async tx=>{const snap=await tx.get(ref),d=snap.data();if(!d||d.version!==expected.version||d.published!==expected.published)throw Error('État modifié : actualiser le tableau de bord.');const settings=doc(db,'settings','current');const c=kind==='pdf'&&!next?(await tx.get(settings)).data():null;tx.update(ref,{published:next});if(c?.session===session&&c.workbookOpen===true)tx.update(settings,{workbookOpen:false});});
   show(slot,{...expected,published:next});msg.textContent=next?'Document publié.':'Accès retiré.';
  }catch(e){msg.textContent=e.message||String(e);}finally{setBusy(false);}
 };
 button.onclick=async()=>{if(busy)return;const file=input.files[0];if(!file){msg.textContent='Choisir un fichier.';return;}setBusy(true);try{
  const uid=auth.currentUser?.uid;if(!uid)throw Error('Connexion requise');
  if(!file.name.toLowerCase().endsWith('.'+kind)||!file.size||file.size>MAX)throw Error('Extension incorrecte ou taille supérieure à 20 Mo.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(kind==='pdf'&&new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('PDF invalide');
  if(kind==='drawio'){const xml=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');if(xml.querySelector('parsererror')||!['mxfile','mxGraphModel'].includes(xml.documentElement.localName))throw Error('Fichier Draw.io invalide');}
  const ref=doc(db,'teachingFiles',id), old=await getDocFromServer(ref);
  if(old.exists()&&!confirm('Remplacer ce fichier ? La nouvelle version restera privée. Si ce PDF est celui de la séance active, le document interactif sera verrouillé et les contributions non enregistrées pourraient être perdues.'))return;
  const version=crypto.randomUUID(), count=Math.ceil(bytes.length/SIZE), vr=doc(ref,'versions',version);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  for(let i=0;i<count;i++){
   if(auth.currentUser?.uid!==uid)throw Error('Connexion modifiée');
   const part=bytes.subarray(i*SIZE,(i+1)*SIZE);let binary='';for(let j=0;j<part.length;j+=8192)binary+=String.fromCharCode(...part.subarray(j,j+8192));
   const batch=writeBatch(db);batch.set(doc(vr,'chunks',String(i).padStart(4,'0')),{index:i,data:btoa(binary)});await batch.commit();msg.textContent=`${id} : fragment ${i+1}/${count}`;
  }
  const meta={name:file.name,size:bytes.length,count,sha256:digest,kind,session,version};
  // Vérification serveur avant activation de la version.
  const reconstructed=new Uint8Array(bytes.length);let offset=0;
  for(let i=0;i<count;i++){const snap=await getDocFromServer(doc(vr,'chunks',String(i).padStart(4,'0')));const part=atob(snap.data().data);for(let j=0;j<part.length;j++)reconstructed[offset++]=part.charCodeAt(j);}
  const check=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',reconstructed)),b=>b.toString(16).padStart(2,'0')).join('');if(offset!==bytes.length||check!==digest)throw Error('Vérification du fichier échouée');
  await runTransaction(db,async tx=>{const current=await tx.get(ref);if(current.data()?.version!==old.data()?.version)throw Error('Fichier modifié par un autre tuteur');const settings=doc(db,'settings','current');const c=kind==='pdf'?(await tx.get(settings)).data():null;if(c?.session===session&&c.workbookOpen===true)tx.update(settings,{workbookOpen:false});tx.set(vr,{...meta,uploadedAt:serverTimestamp()});tx.set(ref,{...meta,published:false,uploadedAt:serverTimestamp()});});
  show(slot,{...meta,published:false});msg.textContent='Importation vérifiée (SHA-256).';input.value='';
 }catch(e){msg.textContent=e.message||String(e);}finally{setBusy(false);}};
}
}
let subscriptions=[];
function stopWatching(){subscriptions.forEach(stop=>stop());subscriptions=[];for(const slot of slots){slot.current=null;slot.verified=false;slot.info.textContent='État non vérifié';slot.publish.disabled=true;}}
function watchFiles(){if($('dashboard').hidden){stopWatching();return;}if(subscriptions.length)return;
 for(const slot of slots){subscriptions.push(onSnapshot(doc(db,'teachingFiles',slot.id),{includeMetadataChanges:true},snap=>{
  if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){slot.verified=false;slot.publish.disabled=true;slot.info.textContent='Disponibilité en cours de vérification…';return;}
  show(slot,snap.data());
 },e=>{slot.verified=false;slot.publish.disabled=true;slot.info.textContent='État non confirmé : '+e.message;}));}
}
const observer=new MutationObserver(watchFiles);observer.observe($('dashboard'),{attributes:true,attributeFilter:['hidden']});watchFiles();
