import { randomBytes } from 'node:crypto';

// Replace the old offline shell on existing installations. Leave lessons and
// other device data in IndexedDB/localStorage untouched.
const worker = `
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith('workbox-') || n === 'jhw-app-shell').map(n => caches.delete(n)));
  await self.clients.claim();
  // Never wait for a navigation during activation. A navigation may
  // itself need the new worker to finish activating first.
})()));
`;

export function requireTeacher(classroom) {
  return (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    res.vary('Cookie');
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (read && req.path === '/sw.js') return res.type('js').send(worker);
    if (read && req.path === '/api/health' && !classroom.hasTeacher(req)) return res.json({ ok: true });
    if (req.method === 'POST' && ['/api/classroom/login', '/api/classroom/logout'].includes(req.path)) return next();
    if (classroom.hasTeacher(req)) return next();
    // A previous Workbox worker can forward navigations with an empty
    // destination or a generic Accept header. Only serve sign-in HTML
    // for app entry points, never for protected API calls or bundles.
    const asset = /\/[^/]+\.[^/]+$/.test(req.path) && !/\.html?$/i.test(req.path);
    if (!read || /^\/api(?:\/|$)/i.test(req.path) || asset || /^\/assets\//i.test(req.path)) {
      return res.status(401).json({ code: 'SIGN_IN_REQUIRED' });
    }
    const nonce = randomBytes(18).toString('base64');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('Content-Security-Policy', `default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; frame-ancestors 'self' https://lms.jaihind.school https://erp.jaihind.school`);
    res.type('html').send(loginPage(nonce));
  };
}

function loginPage(nonce) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Teacher sign-in · Jaihind Whiteboard</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:18px;font:16px/1.45 system-ui,sans-serif;color:#172a43;background:radial-gradient(circle at 10% 10%,#d7f5ed,transparent 52%),#f2f2ff}
main{max-width:420px;width:100%;background:white;border:1px solid #dce4ef;padding:clamp(22px,5vw,38px);border-radius:24px;box-shadow:0 14px 56px #23395b12}
header{display:flex;align-items:center;gap:12px;font-weight:700;color:#16594e;font-size:15px}
svg{background:#126555;padding:9px;border-radius:13px;flex:none}
h1{margin:28px 0 4px;font-size:28px;letter-spacing:-.8px}p{margin:0;color:#53617a}label{display:block;margin:20px 0 6px;font-weight:600;font-size:15px}
input,button{font:inherit;padding:13px;width:100%;border:1px solid #b7c3d2;border-radius:11px}button{margin-top:22px;background:#18594f;color:white;cursor:pointer;font-weight:700;border:0}
:focus-visible{outline:3px solid #8376ed;outline-offset:3px}button:disabled{opacity:.7}#error{color:#a12536;font-size:15px;margin-top:12px}#error:empty{display:none}
</style></head><body><main>
<header><svg aria-hidden="true" width="46" height="46" viewBox="0 0 28 28" fill="none" stroke="white" stroke-width="2"><rect x="3" y="4" width="22" height="16" rx="2"/><path d="M9 25h10M14 20v5M8 14l4-4 3 3 5-5"/></svg>Jaihind International School</header>
<h1>Jaihind Whiteboard</h1><p>Sign in with your class teacher ERP account.</p>
<form method="post"><label for="user">ERP username</label><input id="user" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="254">
<label for="pass">Password</label><input id="pass" type="password" autocomplete="current-password" required maxlength="1024">
<p role="alert" id="error"></p><button type="submit">Sign in to Whiteboard</button></form>
<noscript>Enable JavaScript to sign in.</noscript></main>
<script nonce="${nonce}">
const form=document.querySelector('form'), button=form.querySelector('button'), error=document.querySelector('#error');
const user=document.querySelector('#user'), password=document.querySelector('#pass');
form.onsubmit=async event=>{
  event.preventDefault();
  if(button.disabled) return;
  button.disabled=true; button.textContent='Signing in…'; error.textContent='';
  try {
    const r=await fetch('/api/classroom/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:user.value.trim(),password:password.value}),cache:'no-store'});
    const status=await r.json();
    if(r.ok && status.role==='teacher'){
      const check=await fetch('/api/classroom/access',{cache:'no-store'});
      if(check.ok && (await check.json()).session){location.reload();return;}
      error.textContent='Allow cookies for the whiteboard and try again.';
    }else error.textContent=r.status===429?'Too many attempts. Wait five minutes and try again.':status.code==='CLASS_TEACHER_REQUIRED'?'Your ERP account needs a class teacher assignment. Contact the school office.':r.status>=500?'ERP is unavailable. Please try again shortly.':'Check your ERP username and password and try again.';
  }catch{error.textContent='Cannot reach the school login service. Please try again.';}
  finally{password.value='';button.disabled=false;button.textContent='Sign in to Whiteboard';}
};
</script></body></html>`;
}
