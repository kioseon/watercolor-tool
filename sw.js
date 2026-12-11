const cache='watercolor-notebook-82';
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(cache);
  const files=['index.html','app.js','photo-palette.js','layout.js','studio.css','details.js','paints.js','pigments.js','manifest.webmanifest','aniforce.png'];
  await c.addAll(files.map(f=>new Request('./'+f+(/\.(js|css)$/.test(f)?'?v=82':''),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(cache).then(async c=>(await c.match(e.request))||fetch(e.request).catch(()=>e.request.mode==='navigate'?c.match('./index.html'):Response.error())))});
