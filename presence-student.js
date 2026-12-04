import {app} from './firebase-config.js';
import {getDatabase,ref,onValue,set,remove,onDisconnect,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
const db=getDatabase(app);
const colors=['#56c6a9','#79aaff','#df91df','#efb56b'];
export function attachPresence(input,box,c,field){
 const label=document.createElement('p');label.style.fontSize='.85rem';label.setAttribute('role','status');box.append(label);
 const team=String(c.team),id=crypto.randomUUID(),path=`presence/${team}/s${c.session}/${field}`,mine=ref(db,`${path}/${c.uid}/${id}`);
 let connected=false,disposed=false,allowed=false,focused=false,epoch=0,rows={},offset=0,chain=Promise.resolve();
 function render(){if(disposed)return;label.replaceChildren();if(!allowed||!connected){label.textContent='Présence collaborative indisponible.';return;}const now=Date.now()+offset;const users=Object.entries(rows).filter(([uid,sessions])=>uid!==c.uid&&Object.values(sessions||{}).some(v=>now-v.at<25000&&now-v.at>=-5000));if(!users.length){label.textContent='Aucun autre membre actif dans ce champ.';return;}label.append('Actifs : ');users.forEach(([uid,sessions],i)=>{const v=Object.values(sessions).filter(v=>now-v.at<25000&&now-v.at>=-5000).sort((a,b)=>b.at-a.at)[0];const span=document.createElement('span');span.textContent='● '+v.name+'  ';span.style.color=colors[i%colors.length];label.append(span);});}
 function sync(){const token=++epoch;chain=chain.catch(()=>{}).then(async()=>{if(token!==epoch)return;if(disposed||!focused||!connected||!allowed){if(connected)await remove(mine);return;}await onDisconnect(mine).remove();if(token!==epoch||disposed||!focused||!allowed)return;await set(mine,{name:c.name,at:serverTimestamp()});}).catch(()=>{if(!disposed)label.textContent='Présence non confirmée.';});}
 const focus=()=>{focused=true;sync();},blur=()=>{focused=false;sync();};input.addEventListener('focus',focus);input.addEventListener('blur',blur);
 const vis=()=>{focused=!document.hidden&&document.activeElement===input;sync();};document.addEventListener('visibilitychange',vis);
 const stops=[onValue(ref(db,'.info/connected'),s=>{connected=s.val()===true;sync();render();}),onValue(ref(db,'.info/serverTimeOffset'),s=>{offset=s.val()||0;}),onValue(ref(db,`presenceMembers/${c.uid}`),s=>{const v=s.val();allowed=v?.team===team&&v?.name===c.name;sync();render();},()=>{allowed=false;sync();render();})];
 let stopRows=null;stops.push(onValue(ref(db,`presenceMembers/${c.uid}`),s=>{if(s.val()?.team===team&&!stopRows){stopRows=onValue(ref(db,path),v=>{rows=v.val()||{};render();},()=>{rows={};render();});}else if(s.val()?.team!==team&&stopRows){stopRows();stopRows=null;rows={};render();}}));
 const timer=setInterval(()=>{if(focused&&connected&&allowed)sync();render();},8000);render();
 return ()=>{disposed=true;focused=false;clearInterval(timer);stops.forEach(fn=>fn());stopRows?.();input.removeEventListener('focus',focus);input.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',vis);sync();};
}
