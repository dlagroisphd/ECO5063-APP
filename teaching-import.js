import {auth,db,$} from './common.js';
import {doc,getDocFromServer,writeBatch,serverTimestamp,runTransaction} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const SIZE=500000, MAX=20000000;
const root=$('fileSlots'), msg=$('fileStatus');
let busy=false;
const slots=[];
for(let session=1;session<=3;session++) for(const kind of ['pdf','drawio']) {
 const id=`s${session}-${kind}`, box=document.createElement('div'), label=document.createElement('label'), input=document.createElement('input'), button=document.createElement('button'), info=document.createElement('p');
 label.textContent=`Séance ${session} — ${kind==='pdf'?'Dossier PDF':'Carte conceptuelle Draw.io'}`;
 input.type='file';input.accept='.'+kind;label.append(input);button.textContent='Importer / remplacer';button.type='button';info.textContent='État non vérifié';box.append(label,button,info);root.append(box);
 slots.push({id,info,button});
 button.onclick=async()=>{if(busy)return;const file=input.files[0];if(!file){msg.textContent='Choisir un fichier.';return;}busy=true;slots.forEach(s=>s.button.disabled=true);try{
  const uid=auth.currentUser?.uid;if(!uid)throw Error('Connexion requise');
  if(!file.name.toLowerCase().endsWith('.'+kind)||!file.size||file.size>MAX)throw Error('Extension incorrecte ou taille supérieure à 20 Mo.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(kind==='pdf'&&new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('PDF invalide');
  if(kind==='drawio'){const xml=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');if(xml.querySelector('parsererror')||!['mxfile','mxGraphModel'].includes(xml.documentElement.localName))throw Error('Fichier Draw.io invalide');}
  const ref=doc(db,'teachingFiles',id), old=await getDocFromServer(ref);
  if(old.exists()&&!confirm('Remplacer ce fichier ? La nouvelle version restera privée.'))return;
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
  await runTransaction(db,async tx=>{const current=await tx.get(ref);if(current.data()?.version!==old.data()?.version)throw Error('Fichier modifié par un autre tuteur');tx.set(vr,{...meta,uploadedAt:serverTimestamp()});tx.set(ref,{...meta,published:false,uploadedAt:serverTimestamp()});});
  info.textContent=`${file.name} — ${count} fragment(s) — privé`;msg.textContent='Importation vérifiée (SHA-256).';input.value='';
 }catch(e){msg.textContent=e.message||String(e);}finally{busy=false;slots.forEach(s=>s.button.disabled=false);}};
}
const observer=new MutationObserver(async()=>{if($('dashboard').hidden)return;for(const s of slots){try{const snap=await getDocFromServer(doc(db,'teachingFiles',s.id));const d=snap.data();s.info.textContent=d?`${d.name} — ${d.count} fragment(s) — privé`:'Aucun fichier importé';}catch(e){s.info.textContent=e.message;}}});observer.observe($('dashboard'),{attributes:true,attributeFilter:['hidden']});
