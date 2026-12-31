import './olderBrowsers';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register';

function start() {
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
}

// The server protects every board request. Also lock already-rendered tabs on
// logout, session changes, expired sessions and history restoration.
function watchTeacher() {
  let session = '';
  let activity = false;
  let generation = 0;
  let locked = false;
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('jhw-logout') : null;
  const hide = () => { document.documentElement.style.visibility = 'hidden'; };
  const leave = () => {
    if (locked) return;
    locked = true;
    hide();
    location.reload();
  };
  if (channel) channel.onmessage = leave;
  window.addEventListener('jhw-signed-out', () => { channel?.postMessage('logout'); leave(); });
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, event => { if (event.isTrusted) activity = true; }, { capture: true, passive: true });
  }
  const check = async () => {
    if (locked || document.hidden) return;
    const ticket = ++generation;
    const touch = activity && session;
    activity = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch('/api/classroom/access', {
        cache: 'no-store', signal: controller.signal,
        ...(touch ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session }) } : {}),
      });
      if (response.status === 401 || response.status === 403) return leave();
      const data = response.ok && await response.json();
      if (locked || ticket !== generation || document.hidden) return;
      if (!data.session) throw new Error('Session unavailable');
      if (session && session !== data.session) return leave();
      if (!session) { session = data.session; start(); }
      document.getElementById('jhw-offline')?.remove();
      document.documentElement.style.visibility = '';
    } catch {
      if (locked || ticket !== generation) return;
      hide();
      if (!document.getElementById('jhw-offline')) {
        const cover = document.createElement('div');
        cover.id = 'jhw-offline';
        cover.style.cssText = 'visibility:visible;position:fixed;inset:0;display:grid;place-content:center;background:#fff;color:#164740;z-index:2147483647;padding:20px';
        cover.textContent = 'Whiteboard locked. Reconnecting to the school…';
        document.body.append(cover);
      }
    } finally { clearTimeout(timeout); }
  };
  const suspend = () => { generation++; hide(); };
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', e => { if (e.persisted) void check(); });
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : void check());
  setInterval(() => void check(), 15000);
  void check();
}

if (location.hostname === 'whiteboard.jaihind.school') watchTeacher();
else {
  registerSW({ immediate: true });
  start();
}

