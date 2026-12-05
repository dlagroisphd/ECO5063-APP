export const ids=['1','2','3'];
export function assignment(c,s=c?.session){return c?.panelAssignments?.['s'+s]||null;}
export function validAssignment(a,s){return [1,2,3].includes(Number(s))&&a?.panels&&ids.every(t=>Number.isInteger(a.panels[t])&&a.panels[t]>=3*(s-1)+1&&a.panels[t]<=3*s)&&new Set(ids.map(t=>a.panels[t])).size===3;}
export function locked(c,s=c?.session){const a=assignment(c,s);return c?.teamsLocked===true&&c?.resetting!==true&&a?.locked===true&&validAssignment(a,s);}
export function panel(c,t,s=c?.session){return locked(c,s)?assignment(c,s).panels[t]:null;}
export function label(c,t,s,sessions){const p=panel(c,t,s);return p?sessions[s].questions[(p-1)%3].label:'Panneau non attribué / non verrouillé';}
