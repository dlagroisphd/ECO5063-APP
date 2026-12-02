import {app} from './firebase-config.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
export const auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
export const status=s=>{$('status').textContent=s};
export const fail=e=>status(e.message||String(e));
