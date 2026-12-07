import {db} from './common.js';
import {collection,getDocsFromServer,query,where,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {showRich} from './rich-editor.js?v=57quater';
const palette=['#79b9f2','#81cea1','#e4c68b','#c6a4e9','#f2a28b','#a8d8df'];
// Convert rich HTML into logical lines, preserving block boundaries and blank blocks.
function logicalText(root){
 const blocks=new Set(['DIV','P','LI','UL','OL']);
 function walk(node){
  if(node.nodeType===3)return node.data;
  if(node.nodeType!==1)return '';
  if(node.tagName==='BR')return '\n';
  const children=Array.from(node.childNodes);
  // Contenteditable uses a lone BR as a placeholder in an empty block.
  if(blocks.has(node.tagName)&&children.length===1&&children[0].tagName==='BR')return '';
  const parts=[];let inline='',hasInline=false;
  const flush=()=>{if(hasInline){parts.push(inline);inline='';hasInline=false;}};
  for(const child of children){
   if(blocks.has(child.tagName)){flush();parts.push(walk(child));}
   else {const value=walk(child);if(value){inline+=value;hasInline=true;}}
  }
  flush();return parts.join('\n');
 }
 // The synthetic root is not itself an editable paragraph.
 return walk(root);
}
function plain(value){const el=document.createElement('div');showRich(el,value);return logicalText(el);}
// Bounded diff: preserve common prefix/suffix; use LCS for small interior edits.
export function diff(a,b){let p=0,z=0;while(p<a.length&&p<b.length&&a[p]===b[p])p++;while(z<a.length-p&&z<b.length-p&&a[a.length-1-z]===b[b.length-1-z])z++;const x=a.slice(p,a.length-z),y=b.slice(p,b.length-z),ops=[];const push=(kind,text)=>{if(!text)return;if(ops.at(-1)?.kind===kind)ops.at(-1).text+=text;else ops.push({kind,text});};push('=',a.slice(0,p));if(x.length*y.length<=1000000&&x.length&&y.length){const w=y.length+1,d=new Uint16Array((x.length+1)*w);for(let i=x.length-1;i>=0;i--)for(let j=y.length-1;j>=0;j--)d[i*w+j]=x[i]===y[j]?1+d[(i+1)*w+j+1]:Math.max(d[(i+1)*w+j],d[i*w+j+1]);let i=0,j=0;while(i<x.length||j<y.length){if(i<x.length&&j<y.length&&x[i]===y[j]){push('=',x[i++]);j++;}else if(j<y.length&&(i===x.length||d[i*w+j+1]>d[(i+1)*w+j]))push('+',y[j++]);else push('-',x[i++]);}}else{push('-',x);push('+',y);}push('=',a.slice(a.length-z));return ops;}
export async function inspect(team,session,field,target,revision,host,valid){host.textContent='Chargement des contributions…';try{const [logs,members]=await Promise.all([getDocsFromServer(query(collection(db,'teams',team,'workbooks','s'+session,'contributions'),where('field','==',field))),getDocsFromServer(collection(db,'members'))]);if(!valid())return;const names=new Map(members.docs.map(d=>[d.id,d.data().name]));const roster=members.docs.filter(d=>d.data().team===team).map(d=>d.id).sort();const events=logs.docs.map(d=>d.data()).filter(e=>e.revision<=revision).sort((a,b)=>a.revision-b.revision);let text='',owners=[],last=0;const history=[];for(const e of events){const before=plain(e.before),after=plain(e.after);if(last+1!==e.revision||text!==before){text=before;owners=Array(text.length).fill(null);}const ops=diff(before,after);let pos=0,next=[];for(const op of ops){if(op.kind==='='){next.push(...owners.slice(pos,pos+op.text.length));pos+=op.text.length;}else if(op.kind==='-')pos+=op.text.length;else next.push(...Array(op.text.length).fill(e));}owners=next;text=after;last=e.revision;history.push({e,ops});}if(last!==revision||text!==plain(target)){text=plain(target);owners=Array(text.length).fill(null);}host.replaceChildren();const view=document.createElement('div');view.style.whiteSpace='pre-wrap';view.style.overflowWrap='anywhere';const name=e=>names.get(e.uid)||e.uid;const time=e=>e.at?.toDate().toLocaleString('fr-CA',{timeZone:'America/Toronto'})||'Heure inconnue';for(let i=0;i<text.length;){let j=i+1;while(j<text.length&&owners[j]===owners[i])j++;const span=document.createElement('span'),e=owners[i];span.textContent=text.slice(i,j);if(e){span.style.color=palette[Math.max(0,roster.indexOf(e.uid))%palette.length];span.title=name(e)+' — '+time(e);}else span.title='Attribution inconnue';view.append(span);i=j;}host.append(view);const legend=document.createElement('p');legend.style.cssText='font-size:14px;line-height:1.5;display:flex;flex-wrap:wrap;gap:4px 12px;margin:10px 0';for(const uid of roster){const span=document.createElement('span');span.style.color=palette[roster.indexOf(uid)%palette.length];span.textContent='● '+(names.get(uid)||uid);legend.append(span);}host.append(legend);const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Historique ('+history.length+' sauvegardes)';summary.style.cursor='pointer';details.append(summary);for(const {e,ops} of history.reverse()){const row=document.createElement('div');row.style.cssText='margin:10px 0;padding:8px 0;border-top:1px solid #40536b;font-size:14px;line-height:1.5';const h=document.createElement('strong');h.textContent=name(e)+' — '+time(e)+' — r'+e.revision;row.append(h);for(const op of ops.filter(o=>o.kind!=='=')){const line=document.createElement('div');line.style.whiteSpace='pre-wrap';line.style.color=op.kind==='+'?'#81cea1':'#f2a28b';line.textContent=op.kind+' '+op.text;row.append(line);}if(!ops.some(o=>o.kind!=='='))row.append(document.createTextNode(' — Mise en forme / structure'));details.append(row);}host.append(details);if(!events.length)host.append(document.createTextNode('Aucun historique disponible pour ce texte.'));}catch(e){if(valid())host.textContent='Historique indisponible : '+e.message;}}
