import {graph} from './diagram-continuity.js?v=66protect2';
const cell=e=>e.localName==='mxCell'?e:e.querySelector('mxCell');
const id=e=>e.getAttribute('id')||cell(e)?.getAttribute('id');
const entries=m=>[...m.querySelector('root').children];
const content=e=>cell(e)?.hasAttribute('vertex')||cell(e)?.hasAttribute('edge')||!['0','1'].includes(id(e))&&cell(e)?.getAttribute('parent')!=='0';
const keys=['editable','movable','resizable','deletable','rotatable','bendable','disconnectable','cloneable','locked'];
const styleMap=s=>new Map(s.split(';').filter(Boolean).map(x=>{const i=x.indexOf('=');return i<0?[x,null]:[x.slice(0,i),x.slice(i+1)];}));
const styleString=m=>[...m].map(([k,v])=>v===null?k:k+'='+v).join(';')+';';
const serial=m=>new XMLSerializer().serializeToString(m);
function canonical(e){return JSON.stringify([e.localName,[...e.attributes].map(a=>[a.name,a.name==='style'?[...styleMap(a.value)].sort():a.value]).sort((a,b)=>a[0].localeCompare(b[0])),[...e.childNodes].filter(n=>n.nodeType===1||n.nodeType===3&&n.textContent.trim()).map(n=>n.nodeType===1?canonical(n):n.textContent)]);}
export async function protection(previous,current){
 const old=await graph(previous), model=await graph(current), inherited=new Set(entries(old).filter(content).map(id));
 const baseline=new Map(entries(model).filter(e=>inherited.has(id(e))).map(e=>[id(e),e.cloneNode(true)]));
 // Include ancestors of inherited cells, including layers, to prevent indirect movement/deletion.
 const all=new Map(entries(model).map(e=>[id(e),e]));
 for(const e of baseline.values()){let p=cell(e)?.getAttribute('parent');while(p&&p!=='0'&&all.has(p)&&!baseline.has(p)){const a=all.get(p);baseline.set(p,a.cloneNode(true));p=cell(a)?.getAttribute('parent');}}
 const locked=new Set([...baseline].filter(([,e])=>content(e)).map(([k])=>k));
 for(const e of entries(model)){if(!locked.has(id(e)))continue;const c=cell(e),s=styleMap(c.getAttribute('style')||'');for(const k of keys)s.set(k,k==='locked'?'1':'0');c.setAttribute('style',styleString(s));}
 return {baseline,locked,xml:serial(model)};
}
export async function validateProtected(xml,p){
 const model=await graph(xml), all=new Map();for(const e of entries(model)){const k=id(e);if(!k||all.has(k))throw Error('Identifiant Draw.io absent ou dupliqué.');all.set(k,e);}
 for(const [k,original] of p.baseline){const e=all.get(k);if(!e)throw Error('Élément antérieur supprimé : '+k);if(p.locked.has(k)){const c=cell(e),o=cell(original),s=styleMap(c.getAttribute('style')||''),before=styleMap(o.getAttribute('style')||'');for(const key of keys){if(before.has(key))s.set(key,before.get(key));else s.delete(key);}if(s.size||o.hasAttribute('style'))c.setAttribute('style',s.size?styleString(s):'');else c.removeAttribute('style');}if(canonical(e)!==canonical(original))throw Error('Modification d’un élément protégé : '+k);}
 for(const [k,e] of all){if(!p.baseline.has(k)&&p.locked.has(cell(e)?.getAttribute('parent')))throw Error('Ajout dans un groupe protégé interdit. Créez le concept à l’extérieur du groupe.');}
 return serial(model);
}
