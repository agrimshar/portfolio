/* Keeps a copy of agrimshar.com on the visitor's device, so the site still opens with no internet.

   Publishing: you never have to touch this file. Pages and scripts come from the network first, so an edit shows up on the next load.
   VERSION: raise it only if you change how this file saves things. It throws the old copy away and starts a new one.
   Switching it off for good: set ON to false and push. On their next visit people's browsers delete the copy and remove this worker.
   Keep the file there afterwards. Deleting it would leave the old worker running in the browsers that already have it. */
const ON = true, VERSION = 1;

const COPY = 'agrimshar-' + VERSION;
const CORE = ['/', '/fonts/host-grotesk.woff2', '/fonts/martian-mono.woff2'];
const PAGE_WAIT = 3000, SCRIPT_WAIT = 8000;
const PICTURE = /\.(woff2?|webp|avif|png|jpe?g|gif|svg|ico)$/;

const good = r => r.status === 200 && r.type === 'basic' && !r.redirected;
const tooLong = ms => new Promise((_, no) => setTimeout(no, ms));
const page = url => { const u = new URL(url, location.origin); return u.origin + u.pathname.replace(/index\.html$/, '') };
const saved = async (url, loose) => (await caches.open(COPY)).match(url, { ignoreVary: true, ignoreSearch: !!loose });
const keep = async (url, r) => { if (good(r)) await (await caches.open(COPY)).put(url, r) };
/* fetch, and put what comes back in the copy without holding up the answer */
const get = (e, url, how) => { const net = fetch(e.request, how); e.waitUntil(net.then(r => keep(url, r.clone())).catch(() => {})); return net };

addEventListener('install', e => {
  skipWaiting();
  if (ON) e.waitUntil(Promise.all(CORE.map(u => save(page(u), true))));
});
addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('agrimshar-') && !(ON && k === COPY)) await caches.delete(k);
  await (ON ? clients.claim() : registration.unregister());
})()));

if (ON) addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  e.respondWith(r.mode === 'navigate' ? openPage(e) : PICTURE.test(u.pathname) ? picture(e) : script(e));
});

/* Pages: the network, unless it is down or slow. If the real page turns up later and it is different, tell the reader. */
const fromCopy = new Set();
async function openPage(e) {
  const url = page(e.request.url), net = get(e, url, { cache: 'no-cache' });
  try { const r = await Promise.race([net, tooLong(PAGE_WAIT)]); if (r.status < 500) return r } catch {}
  const copy = await saved(url);
  if (copy) {
    const old = copy.clone(), id = e.resultingClientId;
    fromCopy.add(id);
    e.waitUntil(net.then(async r => { if (good(r) && await r.text() !== await old.text()) (await clients.get(id))?.postMessage('newer') }).catch(() => {}));
    return copy;
  }
  if (await saved(url + '/')) return Response.redirect(url + '/');
  return net.catch(() => new Response(NOT_SAVED, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
}

/* Scripts and styles: the network too. If the page itself came from the copy, so do its scripts, so old and new never mix. */
async function script(e) {
  const url = e.request.url;
  if (fromCopy.has(e.clientId)) { const copy = await saved(url); if (copy) return copy }
  const net = get(e, url, { cache: 'no-cache' });
  return Promise.race([net, tooLong(SCRIPT_WAIT)]).catch(async () => await saved(url, true) || net);
}

/* Fonts and pictures: the copy right away, refreshed behind it for next time. */
async function picture(e) {
  const url = e.request.url, copy = await saved(url), net = get(e, url);
  return copy || net.catch(async () => await saved(url, true) || Response.error());
}

/* The home page asks for a page to be saved: itself first, then the ones it links to.
   There is no list of files to keep up to date. The worker reads the page, its styles and its scripts, and saves every file they mention on this site. */
const MENTIONS = /(?:["'(]|,\s*)((?:\.{0,2}\/)?(?:[\w-]+\/)*[\w.-]+\.(?:css|m?js|json|woff2?|webp|avif|png|jpe?g|gif|svg|ico|glb|mp3))(?=["')\s?#])/g;
addEventListener('message', e => { if (ON && e.data?.page) e.waitUntil(saveAll(e.data).then(done => e.ports[0]?.postMessage(done))) });

async function saveAll({ page: at, skip = [], again }) {
  const todo = [page(at)]; let done = true;
  for (const url of todo) {
    const r = await save(url, again);
    if (!r) done = false;
    else if (good(r) && /(\/|\.html|\.css|\.m?js)$/.test(url)) for (const [, name] of (await r.text()).matchAll(MENTIONS)) {
      if (/js$/.test(url) && !/^\.{0,2}\//.test(name)) continue; // in a script, only "./this.js" is a file. "that.js" is just words
      const f = new URL(name, url).href;
      if (f.startsWith(location.origin + '/') && f !== location.href && !todo.includes(f) && !skip.includes(f)) todo.push(f);
    }
  }
  return done;
}

/* Save one file. Gives back what is saved, or nothing if it could not be. A file that does not exist (404) counts as done. */
async function save(url, again) {
  const had = await saved(url);
  if (had && !again) return had;
  try { const r = await fetch(url, { cache: 'no-cache', priority: 'low' }); if (r.status >= 500) return had; await keep(url, r.clone()); return r } catch { return had }
}

const NOT_SAVED = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>You're offline</title>
<style>@font-face{font-family:"Host Grotesk";src:url(/fonts/host-grotesk.woff2) format("woff2");font-weight:300 700}
body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;box-sizing:border-box;background:#0c0b0a;color:#f3efe9;font:400 18px/1.5 "Host Grotesk","Helvetica Neue",Arial,sans-serif}
h1{font:400 clamp(32px,5vw,52px)/1.06 "Host Grotesk","Helvetica Neue",Arial,sans-serif;letter-spacing:-.03em;margin:0}p{margin:16px 0 0;color:#9a938b}a{color:#f3efe9;text-underline-offset:3px}</style>
<h1>You're offline</h1><p>This page isn't saved on your device. <a href="/">The home page is.</a></p></html>`;
