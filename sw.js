// Guarda la app en el móvil: abre al instante, también sin cobertura, y se actualiza por detrás.
const C='casa-2',FIJOS=['supabase-2.120.0.js','geist.woff2'];
const PROPIOS=['./','config.js','manifest.webmanifest','icon-192.png','icon-512.png','schema.sql',...FIJOS];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.all(PROPIOS.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.startsWith('casa-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));

// Pide la app a la red y, si ha cambiado, la guarda y avisa a la que esté abierta.
let mirando=null;
const mira=()=>mirando||=(async()=>{
 const c=await caches.open(C),x=await fetch('./',{cache:'no-cache'});if(!x.ok)return x;
 const vieja=await c.match('./'),a=vieja&&await vieja.text(),b=await x.clone().text();
 await c.put('./',x.clone());
 if(a&&a!==b)for(const w of await self.clients.matchAll({type:'window'}))w.postMessage('nueva');
 return x})().finally(()=>{mirando=null});

self.addEventListener('message',e=>{if(e.data==='mira')e.waitUntil(mira().catch(()=>{}))});
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 const nombre=u.pathname.split('/').pop();
 if(r.mode==='navigate'){ // la guardada al momento; la red, por detrás
  const red=new Promise(k=>setTimeout(k,1200)).then(mira); // un respiro, para que la app esté ya escuchando
  e.waitUntil(red.catch(()=>{}));
  e.respondWith(caches.open(C).then(async c=>await c.match('./')||mira()));
 }else if(FIJOS.includes(nombre)){
  e.respondWith(caches.open(C).then(async c=>await c.match(r)||fetch(r).then(x=>{if(x.ok)c.put(r,x.clone());return x})));
 }else if(/\.(sql|ts)$/.test(nombre)){ // código para copiar: siempre el último
  e.respondWith(fetch(r,{cache:'no-cache'}).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x}).catch(async()=>await caches.match(r)||Response.error()));
 }else{
  const red=fetch(r,{cache:'no-cache'}).then(async x=>{if(x.ok){const y=x.clone();await(await caches.open(C)).put(r,y)}return x});
  e.waitUntil(red.catch(()=>{}));
  e.respondWith(caches.open(C).then(async c=>await c.match(r)||red));
 }
});

self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}
 e.waitUntil(self.registration.showNotification(d.t||'Gastos de casa',{body:d.b||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l.length?l[0].focus():self.clients.openWindow('./')))});
