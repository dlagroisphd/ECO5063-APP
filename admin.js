import {auth,db,$,status,fail} from './common.js';
import {signInWithEmailAndPassword,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {doc,collection,getDoc,onSnapshot,runTransaction,updateDoc} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
let stops=[],members=[],teams={},config={total:12,session:1};
$('loginForm').onsubmit=async e=>{e.preventDefault();try{await signInWithEmailAndPassword(auth,$('email').value,$('password').value);status('')}catch(e){fail(e)}};$('logout').onclick=()=>signOut(auth).catch(fail);
function render(){ $('count').textContent=`${members.length} / ${config.total} inscrits`;const root=$('teams');root.replaceChildren();for(const id of ['1','2','3']){const s=document.createElement('section'),h=document.createElement('h2');h.textContent=`Équipe ${id} · Panneau ${(config.session-1)*3+Number(id)}`;s.append(h);

const occupancy = document.createElement('p');
const capacity = Math.floor(config.total / 3)
    + (Number(id) <= config.total % 3 ? 1 : 0);

occupancy.textContent = `${teams[id]?.count ?? '…'} / ${capacity}`;
occupancy.style.fontWeight = 'bold';
s.append(occupancy);const p=document.createElement('p');p.textContent=`${teams[id]?.credits??'…'} crédits`;s.append(p);for(const m of members.filter(m=>m.team===id).sort((a,b)=>a.name.localeCompare(b.name,'fr-CA',{numeric:true,sensitivity:'base'}))){const label=document.createElement('label');label.textContent=m.name;const sel=document.createElement('select');for(const v of ['1','2','3']){const o=document.createElement('option');o.value=v;o.textContent='Équipe '+v;sel.append(o)}sel.value=id;sel.onchange=()=>move(m,sel.value).catch(fail);label.append(sel);s.append(label)}root.append(s)}}
async function move(m,id){if(id===m.team)return;await runTransaction(db,async tx=>{const mr=doc(db,'members',m.uid),old=doc(db,'teams',m.team),next=doc(db,'teams',id);const [a,b,c]=await Promise.all([tx.get(mr),tx.get(old),tx.get(next)]);if(a.data().team!==m.team)throw Error('Inscription modifiée');tx.update(mr,{team:id});tx.update(old,{count:b.data().count-1});tx.update(next,{count:c.data().count+1});});status('Équipe modifiée.')}
onAuthStateChanged(auth,async u=>{stops.forEach(f=>f());stops=[];$('dashboard').hidden=true;$('login').hidden=false;if(!u)return;try{if(!(await getDoc(doc(db,'admins',u.uid))).exists()){await signOut(auth);throw Error('Accès tuteur refusé')} $('dashboard').hidden=false;$('login').hidden=true;stops.push(onSnapshot(collection(db,'members'),s=>{members=s.docs.map(d=>({...d.data(),uid:d.id}));render()},fail),onSnapshot(collection(db,'teams'),s=>{teams=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));render()},fail),onSnapshot(doc(db,'settings','current'),s=>{if(!s.exists()){status('Initialiser Firestore selon le README.');return}config=s.data();$('total').value=config.total;$('session').value=config.session;render()},fail));}catch(e){fail(e)}});
$('configForm').onsubmit=async e=>{e.preventDefault();try{await updateDoc(doc(db,'settings','current'),{total:Number($('total').value),session:Number($('session').value)});status('Configuration enregistrée.')}catch(e){fail(e)}};
