// Stored as plain text or a versioned, strictly validated rich-text document.
const prefix='ECO-RICH-1:';
const fonts=['Arial','Georgia','Verdana','Times New Roman','monospace'];
const sizes=['10','13','16','18','24','32','48'];
const tags=new Set(['B','STRONG','I','EM','U','DIV','P','BR','SPAN','FONT','SUB','SUP','UL','OL','LI']);
function clean(html){const t=document.createElement('template');t.innerHTML=html;const out=document.createElement('div');function walk(n,p){if(n.nodeType===3){p.append(document.createTextNode(n.data));return;}if(n.nodeType!==1)return;if(!tags.has(n.tagName)){if(!['SCRIPT','STYLE','IFRAME','OBJECT'].includes(n.tagName))for(const c of n.childNodes)walk(c,p);return;}const e=document.createElement(n.tagName.toLowerCase());if(n.tagName==='FONT'){const f=n.getAttribute('face');if(fonts.includes(f))e.setAttribute('face',f);const s=n.getAttribute('size');if(/^[1-7]$/.test(s||''))e.setAttribute('size',s);}for(const k of ['fontFamily','fontSize','fontWeight','fontStyle','textDecoration']){const v=n.style[k];if(k==='fontFamily'&&fonts.includes(v.replace(/["']/g,''))||k==='fontSize'&&sizes.includes(v.replace('px',''))&&v.endsWith('px')||k==='fontWeight'&&['bold','700'].includes(v)||k==='fontStyle'&&v==='italic'||k==='textDecoration'&&v==='underline')e.style[k]=v;}for(const c of n.childNodes)walk(c,e);p.append(e);}for(const n of t.content.childNodes)walk(n,out);return out.innerHTML;}
function decode(value){if(value.startsWith(prefix)){try{return clean(JSON.parse(value.slice(prefix.length)));}catch{}}const d=document.createElement('div');d.textContent=value;return d.innerHTML.replace(/\n/g,'<br>');}
export function showRich(el,value){el.innerHTML=decode(value||'');}
export function editor(){
 const wrap=document.createElement('div'),bar=document.createElement('div'),area=document.createElement('div');
 bar.className='richBar';area.className='richArea';area.contentEditable='true';area.setAttribute('role','textbox');area.setAttribute('aria-multiline','true');area.setAttribute('aria-label','Votre contribution');wrap.append(bar,area);
 let range=null;const toggles=new Map();let fontSelect,sizeSelect;
 function inside(){const s=getSelection();return s.rangeCount&&area.contains(s.anchorNode)&&area.contains(s.focusNode);}
 function refresh(){if(!inside())return;for(const [k,b] of toggles){const active=document.queryCommandState(k);b.setAttribute('aria-pressed',String(active));}
 const f=String(document.queryCommandValue('fontName')||'').replace(/["']/g,'').split(',')[0].trim();fontSelect.value=fonts.find(x=>x.toLowerCase()===f.toLowerCase())||'';
 const n=String(document.queryCommandValue('fontSize')||'');sizeSelect.value=/^[1-7]$/.test(n)?n:'';
 }
 function remember(){if(inside()){range=getSelection().getRangeAt(0).cloneRange();refresh();}}
 for(const e of ['keyup','mouseup','input'])area.addEventListener(e,remember);
 document.addEventListener('selectionchange',()=>{if(area.isConnected&&inside())remember();});
 function restore(){const saved=range?.cloneRange();const wasInside=inside()&&document.activeElement===area;if(!wasInside)area.focus({preventScroll:true});if(!wasInside&&saved&&area.contains(saved.commonAncestorContainer)){const s=getSelection();s.removeAllRanges();s.addRange(saved);}if(!inside()){const r=document.createRange();r.selectNodeContents(area);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);}}
 function cmd(k,v){restore();document.execCommand(k,false,v);remember();area.dispatchEvent(new Event('input'));refresh();requestAnimationFrame(()=>{if(area.isConnected&&inside())refresh();});}
 function button(label,title,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onmousedown=e=>{remember();e.preventDefault();};b.onclick=e=>{e.preventDefault();fn();};bar.append(b);return b;}
 function select(label,values,fn){const s=document.createElement('select');s.setAttribute('aria-label',label);s.add(new Option('Mixte / autre',''));for(const [name,v] of values)s.add(new Option(name,v));s.onpointerdown=remember;s.onchange=()=>{if(s.value)fn(s.value);};bar.append(s);return s;}
 fontSelect=select('Police',fonts.map(f=>[f,f]),v=>cmd('fontName',v));
 const nativeSizes=['10','13','16','18','24','32','48'];sizeSelect=select('Taille',nativeSizes.map((s,i)=>[s+' px',String(i+1)]),v=>cmd('fontSize',v));fontSelect.value='Arial';sizeSelect.value='3';
 for(const [label,title,k] of [['B','Gras','bold'],['I','Italique','italic'],['U','Souligné','underline'],['x²','Exposant','superscript'],['x₂','Indice','subscript']]){const b=button(label,title,()=>cmd(k));b.setAttribute('aria-pressed','false');toggles.set(k,b);}
 const sigma=button('Σ','Insérer une équation',()=>{remember();sigma.setAttribute('aria-expanded','true');openEquation(latex=>cmd('insertText','\\('+latex+'\\)'),()=>sigma.setAttribute('aria-expanded','false'));});sigma.setAttribute('aria-haspopup','dialog');sigma.setAttribute('aria-expanded','false');
 area.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));});area.addEventListener('drop',e=>e.preventDefault());
 Object.defineProperty(area,'value',{get(){return area.innerHTML?prefix+JSON.stringify(clean(area.innerHTML)):'';},set(v){area.innerHTML=decode(v||'');range=null;}});return {wrap,area};
}
let mathPromise;export function typeset(el){if(!mathPromise)mathPromise=new Promise((resolve,reject)=>{const css=document.createElement('link');css.rel='stylesheet';css.href='https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css';document.head.append(css);const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.js';s.onload=resolve;s.onerror=reject;document.head.append(s);});mathPromise.then(()=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const nodes=[];while(w.nextNode())nodes.push(w.currentNode);for(const n of nodes){if(n.parentElement.closest('.katex'))continue;const parts=n.data.split(/(\\\([\s\S]*?\\\))/g);if(parts.length===1)continue;const f=document.createDocumentFragment();for(const p of parts){if(p.startsWith('\\(')&&p.endsWith('\\)')){const span=document.createElement('span');window.katex.render(p.slice(2,-2),span,{throwOnError:false,trust:false,maxExpand:100,maxSize:10});f.append(span);}else f.append(document.createTextNode(p));}n.replaceWith(f);}}).catch(()=>{});}

// Visual equation editor. LaTeX is only the internal storage format.
let mathLivePromise;
function loadMathLive(){
 if(customElements.get('math-field'))return Promise.resolve();
 if(!mathLivePromise)mathLivePromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/mathlive@0.105.0';
  const timer=setTimeout(()=>reject(Error('Délai de chargement dépassé')),20000);
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('MathLive indisponible'));};
  script.onload=()=>customElements.whenDefined('math-field').then(()=>{clearTimeout(timer);resolve();});
  document.head.append(script);
 }).catch(e=>{mathLivePromise=null;throw e;});
 return mathLivePromise;
}
const palettes=[
 ['Structures',[['□/□','Fraction',String.raw`\frac{#?}{#?}`],['x²','Puissance',String.raw`^{#?}`],['x₂','Indice',String.raw`_{#?}`],['√□','Racine carrée',String.raw`\sqrt{#?}`],['ⁿ√□','Racine n-ième',String.raw`\sqrt[#?]{#?}`],['|□|','Valeur absolue',String.raw`\left|#?\right|`],['(□)','Parenthèses',String.raw`\left(#?\right)`]]],
 ['Opérateurs',[['×','Multiplication',String.raw`\times`],['·','Produit',String.raw`\cdot`],['÷','Division',String.raw`\div`],['±','Plus ou moins',String.raw`\pm`],['≈','Environ égal',String.raw`\approx`],['≠','Différent',String.raw`\ne`],['≤','Inférieur ou égal',String.raw`\le`],['≥','Supérieur ou égal',String.raw`\ge`],['∝','Proportionnel',String.raw`\propto`],['∞','Infini',String.raw`\infty`],['°','Degré',String.raw`^{\circ}`],['→','Flèche',String.raw`\to`]]],
 ['Lettres grecques',Object.entries({α:'alpha',β:'beta',γ:'gamma',δ:'delta',ε:'epsilon',θ:'theta',λ:'lambda',μ:'mu',ν:'nu',π:'pi',ρ:'rho',σ:'sigma',τ:'tau',φ:'phi',ω:'omega',Δ:'Delta',Σ:'Sigma',Ω:'Omega'}).map(([symbol,name])=>[symbol,name,'\\'+name])],
 ['Fonctions et calcul',[['sin','Sinus',String.raw`\sin`],['cos','Cosinus',String.raw`\cos`],['tan','Tangente',String.raw`\tan`],['log','Logarithme',String.raw`\log`],['ln','Logarithme naturel',String.raw`\ln`],['∑','Somme',String.raw`\sum_{#?}^{#?}`],['∫','Intégrale',String.raw`\int_{#?}^{#?}`],['x⃗','Vecteur',String.raw`\vec{#?}`]]]
];
async function openEquation(insert,onClose){
 const d=document.createElement('dialog');d.className='equationDialog';
 const heading=document.createElement('h2');heading.textContent='Insérer une équation';
 const help=document.createElement('p');help.textContent='Tapez les lettres et les chiffres au clavier. Cliquez sur les symboles pour construire votre équation. Utilisez les flèches ou la souris pour passer d’une case à l’autre.';
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Chargement de l’éditeur mathématique…';
 const body=document.createElement('div'),actions=document.createElement('div');actions.className='equationActions';
 const make=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;};
 const ok=make('Insérer',()=>{});ok.disabled=true;const cancel=make('Annuler',()=>d.close());actions.append(cancel,ok);d.append(heading,help,status,body,actions);document.body.append(d);d.onclose=()=>{d.remove();onClose?.();};d.showModal();
 try{await loadMathLive();if(!d.isConnected)return;
 const mf=document.createElement('math-field');mf.setAttribute('aria-label','Équation');mf.mathVirtualKeyboardPolicy='manual';mf.setAttribute('math-virtual-keyboard-policy','manual');mf.style.setProperty('--keyboard-zindex','-1');mf.style.cssText='display:block;min-height:64px;font-size:24px;background:white;color:#172233;padding:12px;border-radius:6px';body.append(mf);window.mathVirtualKeyboard?.hide();mf.addEventListener('focusin',()=>window.mathVirtualKeyboard?.hide());
 for(const [title,items] of palettes){const label=document.createElement('h3');label.textContent=title;const row=document.createElement('div');row.className='equationPalette';for(const [symbol,name,latex] of items){const b=make(symbol,()=>{mf.focus();mf.insert(latex,{selectionMode:'placeholder'});});b.title=name;b.setAttribute('aria-label',name);b.onmousedown=e=>e.preventDefault();row.append(b);}body.append(label,row);}
 const controls=document.createElement('div');controls.className='equationPalette';for(const [label,command] of [['←','moveToPreviousChar'],['→','moveToNextChar'],['⌫','deleteBackward'],['Annuler la frappe','undo']]){const b=make(label,()=>{mf.focus();mf.executeCommand(command);});b.onmousedown=e=>e.preventDefault();controls.append(b);}controls.append(make('Effacer tout',()=>{mf.value='';mf.focus();}));body.append(controls);
 status.textContent='Aucun code LaTeX à connaître.';ok.disabled=false;ok.onclick=()=>{const latex=mf.value.trim();if(!latex||latex.includes('\\placeholder')){status.textContent='Complétez les cases de votre équation avant de l’insérer.';return;}if(latex.length>1000){status.textContent='Équation trop longue.';return;}d.close();insert(latex);};mf.focus();
 }catch(e){if(d.isConnected)status.textContent='Impossible de charger l’éditeur mathématique. Vérifiez la connexion Internet, puis réessayez. '+e.message;}
}
