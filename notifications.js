'use strict';
(()=>{
 const $=s=>document.querySelector(s), root=$('#notificationSettings');if(!root)return;
 const status=$('#notificationStatus'), frequency=$('#notificationFrequency'), enable=$('#notificationEnable'), disable=$('#notificationDisable');
 const tokenKey='picturepoints-push-token',prefsKey='picturepoints-push-cadence',activeKey='picturepoints-push-active',teamKey='picturepoints-2026-27';
 let config=null,registration=null,working=false;
 const say=message=>{status.textContent=message};
 const films=()=>{try{return JSON.parse(localStorage.getItem(teamKey)||'{}').films||[]}catch{return []}};
 const token=()=>{let t=localStorage.getItem(tokenKey);if(!t){const bytes=crypto.getRandomValues(new Uint8Array(32));t=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');localStorage.setItem(tokenKey,t)}return t};
 function keyBytes(value){const raw=atob((value+'='.repeat((4-value.length%4)%4)).replaceAll('-','+').replaceAll('_','/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
 async function call(method,body,existingToken){const res=await fetch(config.serviceUrl.replace(/\/$/,'')+'/subscription',{method,headers:{'Content-Type':'application/json','Authorization':'Bearer '+(existingToken||token())},body:body?JSON.stringify(body):undefined});if(!res.ok)throw Error('Could not save notification settings. Please try again.');}
 async function saveSubscription(sub){if(!films().length)throw Error('Choose your films first so updates can be matched to your team.');await call('POST',{subscription:sub.toJSON(),films:films(),cadence:frequency.value});localStorage.setItem(prefsKey,frequency.value);localStorage.setItem(activeKey,'yes')}
 async function current(){return registration?.pushManager.getSubscription()}
 async function display(){
  if(!config?.serviceUrl||!config?.vapidPublicKey){root.hidden=false;say('Push alerts are unavailable. You can add upcoming dates to your calendar in Updates.');enable.hidden=true;frequency.disabled=true;return}
  root.hidden=false;
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios&&!window.matchMedia('(display-mode: standalone)').matches&&!navigator.standalone){say('On iPhone or iPad, add this site to your Home Screen, then open it from there to turn on notifications.');enable.disabled=true;return}
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){say('This browser does not support notifications.');enable.disabled=true;return}
  if(Notification.permission==='denied'){say('Notifications are blocked in your browser or device settings.');enable.disabled=true;return}
  registration=await navigator.serviceWorker.register('service-worker.js',{scope:'./'});await navigator.serviceWorker.ready;
  const sub=await current();const subscribed=!!sub&&localStorage.getItem(activeKey)==='yes';
  enable.disabled=working;enable.textContent=subscribed?'Save preferences':'Turn on notifications';disable.hidden=!subscribed;frequency.disabled=working;
  say(subscribed?'Notifications are on for the films saved on this device.':'Choose your films, then turn on notifications.');
 }
 frequency.value=localStorage.getItem(prefsKey)||'instant';
 enable.addEventListener('click',async()=>{
  if(working)return;
  if(!films().length){say('Choose your films first so updates can be matched to your team.');return}
  working=true;enable.disabled=true;
  try{
   // Request permission directly from this button press, as required by iOS.
   const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
   if(permission!=='granted')throw Error('Notifications were not allowed. You can change this in your device settings.');
   registration=registration||await navigator.serviceWorker.register('service-worker.js',{scope:'./'});
   let sub=await current();if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config.vapidPublicKey)});
   await saveSubscription(sub);say('Notifications are on for your films.');
  }catch(e){say(e.message||'Could not turn on notifications. Please try again.')}finally{working=false;enable.disabled=false;disable.hidden=!(await current()&&localStorage.getItem(activeKey)==='yes')}
 });
 disable.addEventListener('click',async()=>{
  if(working)return;working=true;disable.disabled=true;
  try{const t=localStorage.getItem(tokenKey);if(t)await call('DELETE',null,t);const sub=await current();if(sub)await sub.unsubscribe();localStorage.removeItem(tokenKey);localStorage.removeItem(prefsKey);localStorage.removeItem(activeKey);disable.hidden=true;enable.textContent='Turn on notifications';say('Notifications are off on this device.');}catch{say('Could not turn off notifications. Please try again.')}finally{working=false;disable.disabled=false}
 });
 let syncQueue=Promise.resolve();
 document.addEventListener('picturepoints:filmschanged',()=>{
  if(!registration||localStorage.getItem(activeKey)!=='yes')return;
  syncQueue=syncQueue.then(async()=>{
   const sub=await current();if(!sub)return;
   if(films().length)await saveSubscription(sub);
   else{await call('DELETE',null,localStorage.getItem(tokenKey));await sub.unsubscribe();localStorage.removeItem(tokenKey);localStorage.removeItem(activeKey);disable.hidden=true;enable.textContent='Turn on notifications';say('Notifications are off because your line-up is empty.')}
  }).catch(()=>say('Your films changed, but notification settings could not be updated. Try saving preferences again.'));
 });
 fetch('notifications-config.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(c=>{config=c;return display()}).catch(()=>say('Notification settings are temporarily unavailable.'));
})();
