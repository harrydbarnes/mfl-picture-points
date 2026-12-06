'use strict';
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const title=typeof data.title==='string'?data.title:'Picture Points update';
 const body=typeof data.body==='string'?data.body:'There is a new update for your films.';
 let url=new URL('./#feed',self.registration.scope).href;
 try{const candidate=new URL(data.url,self.registration.scope);if(candidate.origin===self.location.origin&&candidate.href.startsWith(self.registration.scope))url=candidate.href}catch{}
 event.waitUntil(self.registration.showNotification(title,{body,icon:'icons/icon-192.png',badge:'icons/icon-192.png',tag:typeof data.tag==='string'?data.tag:'picture-points-update',data:{url}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const url=event.notification.data?.url||self.registration.scope;
 event.waitUntil((async()=>{for(const client of await clients.matchAll({type:'window',includeUncontrolled:true})){if(client.url.startsWith(self.registration.scope)){await client.focus();if('navigate' in client)await client.navigate(url);return}}await clients.openWindow(url)})());
});
