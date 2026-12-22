// Guarda la app en el móvil para que abra al instante y también sin cobertura.
// La app propia se pide siempre primero a la red, así que las versiones nuevas llegan solas.
const C='casa-1';
const LIB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.all(['./','config.js','manifest.webmanifest','icon-192.png','icon-512.png','schema.sql',LIB].map(u=>c.add(u).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.startsWith('casa-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET')return;
 if(u.origin===location.origin){
  const clave=r.mode==='navigate'?'./':r;
  e.respondWith((async()=>{
   const c=await caches.open(C),red=fetch(r.mode==='navigate'?u.pathname:r,{cache:'no-cache'}).then(x=>{if(x.ok)c.put(clave,x.clone());return x});
   red.catch(()=>{});
   const guardada=await c.match(clave);
   if(!guardada)return red;
   return Promise.race([red.catch(()=>guardada),new Promise(k=>setTimeout(()=>k(guardada),2500))]);
  })());
 }else if(/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.host)){
  e.respondWith(caches.open(C).then(async c=>await c.match(r.url)||fetch(r).then(x=>{if(x.ok||x.type==='opaque')c.put(r.url,x.clone());return x})));
 }
});

self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}
 e.waitUntil(self.registration.showNotification(d.t||'Gastos de casa',{body:d.b||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l.length?l[0].focus():self.clients.openWindow('./')))});
