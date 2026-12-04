// Conservative three-way merge: one contiguous edit per version, no overlapping edits.
const prefix='ECO-RICH-1:';
function unpack(s){if(!s)return '';if(!s.startsWith(prefix))return null;try{const v=JSON.parse(s.slice(prefix.length));return typeof v==='string'?v:null;}catch{return null;}}
function edit(b,v){let a=0,z=0;while(a<b.length&&a<v.length&&b[a]===v[a])a++;while(z<b.length-a&&z<v.length-a&&b[b.length-1-z]===v[v.length-1-z])z++;return {a,b:b.length-z,t:v.slice(a,v.length-z)};}
export function merge(base,local,remote){if(local===remote||remote===base)return local;if(local===base)return remote;const b=unpack(base),l=unpack(local),r=unpack(remote);if([b,l,r].includes(null))return null;const x=edit(b,l),y=edit(b,r);if(x.a===y.a||!(x.b<=y.a||y.b<=x.a))return null;
 // Reject edits touching markup, entities or equation delimiters: preserve rich structure.
 function safe(e){const before=b.slice(0,e.a);if(before.lastIndexOf('<')>before.lastIndexOf('>')||before.lastIndexOf('&')>Math.max(before.lastIndexOf(';'),before.lastIndexOf('>')))return false;const removed=b.slice(e.a,e.b);return !/[<>&\\]/.test(removed+e.t)&&!((before.match(/\\\(/g)||[]).length>(before.match(/\\\)/g)||[]).length);}
 if(!safe(x)||!safe(y))return null;let out=b;for(const e of [x,y].sort((a,b)=>b.a-a.a))out=out.slice(0,e.a)+e.t+out.slice(e.b);return prefix+JSON.stringify(out);}
