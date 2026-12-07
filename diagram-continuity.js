// Append only the new extension; preserve the previous graph and its IDs.
const parse = xml => {
 const d=new DOMParser().parseFromString(xml,'application/xml');
 if(d.querySelector('parsererror'))throw Error('XML Draw.io invalide.');
 return d;
};
export async function graph(xml){
 const d=parse(xml);let model=d.documentElement;
 if(model.localName==='mxfile'){
  const pages=[...model.children].filter(x=>x.localName==='diagram');
  if(pages.length!==1)throw Error('La continuité exige une carte à une seule page Draw.io.');
  model=pages[0].querySelector('mxGraphModel');
  if(!model){const raw=atob(pages[0].textContent.trim());const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));model=parse(decodeURIComponent(await new Response(stream).text())).documentElement;}
 }
 if(model.localName!=='mxGraphModel'||!model.querySelector('root'))throw Error('Structure Draw.io non reconnue.');
 return model;
}
const cell=e=>e.localName==='mxCell'?e:e.querySelector('mxCell');
const id=e=>e.getAttribute('id')||cell(e)?.getAttribute('id');
const num=(e,k)=>Number(e.getAttribute(k)||0);
export async function extendDiagram(previous,extension,n){
 const base=await graph(previous), ext=await graph(extension), root=base.querySelector('root'), er=ext.querySelector('root');
 const existing=[...root.children], incoming=[...er.children];
 const used=new Set(existing.map(id));const anchor=n===2?'end':'s2_end', start=`s${n}_start`;
 const anchorCell=existing.find(e=>id(e)===anchor);
 if(!anchorCell||cell(anchorCell)?.getAttribute('vertex')!=='1')throw Error('Concept de transition absent : '+anchor+'. Rétablissez ce concept dans la carte précédente avant de poursuivre.');
 if(!used.has('1'))throw Error('Calque principal absent dans la carte précédente.');
 // Conservative vertical bound, including nested geometry and explicit edge points.
 let bottom=0;const byId=new Map(existing.map(e=>[id(e),e]));
 function offset(e,seen=new Set()){const p=cell(e)?.getAttribute('parent');if(!p||seen.has(p)||!byId.has(p))return 0;seen.add(p);const parent=byId.get(p),g=cell(parent)?.querySelector('mxGeometry');return (g?Math.abs(num(g,'y'))+Math.abs(num(g,'height')):0)+offset(parent,seen);}
 for(const e of existing){const g=cell(e)?.querySelector('mxGeometry');if(!g)continue;const o=offset(e);bottom=Math.max(bottom,o+num(g,'y')+Math.abs(num(g,'height')));for(const p of g.querySelectorAll('mxPoint'))bottom=Math.max(bottom,o+num(p,'y'));}
 const dy=Math.ceil((bottom+100)/10)*10-115;
 const map=new Map([['0','0'],['1','1'],[start,anchor]]);
 for(const e of incoming){const k=id(e);if(map.has(k))continue;let next=k,i=0;while(used.has(next))next=`${k}_ext${++i}`;used.add(next);map.set(k,next);}
 for(const e of incoming){const k=id(e);if(['0','1',start].includes(k))continue;const copy=root.ownerDocument.importNode(e,true),c=cell(copy);if(copy.hasAttribute('id'))copy.setAttribute('id',map.get(k));if(c.hasAttribute('id'))c.setAttribute('id',map.get(k));for(const attr of ['parent','source','target'])if(c.hasAttribute(attr)){const target=map.get(c.getAttribute(attr));if(!target)throw Error('Référence inconnue dans le gabarit.');c.setAttribute(attr,target);}const g=c.querySelector('mxGeometry');if(g&&c.getAttribute('parent')==='1'){if(c.getAttribute('vertex')==='1')g.setAttribute('y',String(num(g,'y')+dy));for(const p of g.querySelectorAll('mxPoint'))if(p.hasAttribute('y'))p.setAttribute('y',String(num(p,'y')+dy));}root.append(copy);}
 // The transition ID must remain stable for the following session.
 if(map.get(`s${n}_end`)!==`s${n}_end`&&n===2)throw Error('Identifiant de transition déjà utilisé dans la carte précédente.');
 base.setAttribute('page','0');return new XMLSerializer().serializeToString(base);
}
