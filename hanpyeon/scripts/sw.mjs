// 빌드 결과 전체를 미리 받아 두는 서비스 워커를 만든다
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'; import { createHash } from 'node:crypto';
const all = []; const walk = d => readdirSync('dist/' + d).forEach(f => { const p = d + f; statSync('dist/' + p).isDirectory() ? walk(p + '/') : all.push(p); }); walk('');
const files = all.filter(f => f !== 'sw.js' && !/LICENSE|\.map$|^_headers$|^vercel\.json$/.test(f)).sort(), hash = createHash('sha256'); files.forEach(f => hash.update(f).update(readFileSync('dist/' + f)));
writeFileSync('dist/sw.js', `const V='hp-${hash.digest('hex').slice(0, 12)}',F=${JSON.stringify(['./', ...files.filter(f => f !== 'index.html')])};
addEventListener('install',e=>e.waitUntil(caches.open(V).then(async c=>{for(let i=0;i<F.length;i+=12)await c.addAll(F.slice(i,i+12).map(u=>new Request(u,{cache:'reload'})))})));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('hp-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('message',e=>{if(e.data==='skip')skipWaiting()});
addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;e.respondWith(caches.open(V).then(c=>c.match(r.mode==='navigate'?'./':r,{ignoreSearch:true})).then(m=>m||fetch(r)))});
`); console.log('sw:', files.length, 'files');
