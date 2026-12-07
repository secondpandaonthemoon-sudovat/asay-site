// Prototip için bildirim servis çalışanı: gelen anlık bildirimi gösterir, tıklanınca ilgili sayfayı açar.
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(_){d={title:'ASAY Global Connect',body:e.data?e.data.text():''}}
 e.waitUntil(self.registration.showNotification(d.title||'ASAY Global Connect',{body:d.body||'',tag:d.tag||undefined,icon:'/icon-192.png',badge:'/favicon-32.png',data:{url:d.url||'/prototip/'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=new URL((e.notification.data&&e.notification.data.url)||'/prototip/',self.location.origin).href;
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{for(const c of L){if(c.url.startsWith(self.location.origin+'/prototip')){c.navigate(url).catch(()=>{});return c.focus()}}return self.clients.openWindow(url)}))});
