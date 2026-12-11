const cache='watercolor-notebook-69';
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['./index.html','./app.js','./photo-palette.js','./layout.js','./studio.css','./details.js','./paints.js','./pigments.js','./manifest.webmanifest','./aniforce.png']))));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(cache).then(async c=>(await c.match(e.request))||fetch(e.request).catch(()=>e.request.mode==='navigate'?c.match('./index.html'):Response.error())))});
