import { randomBytes } from 'node:crypto';
import express from 'express';
import { clean } from './classroom-adapter.mjs';
import { BOARD_MAX_BYTES, verifyLmsAssertion } from './classroom-lms.mjs';

/**
 * A teacher's own boards, on every device they sign in to (docs/BOARD_SYNC_PLAN.md).
 *
 * This server keeps nothing: the browser holds a random device token in an HttpOnly
 * cookie, and each request goes through the LMS to the ERP, which decides from that
 * token whose boards these are. So a restart here signs nobody out, and a disabled
 * account is refused at once. This is separate from the class teacher's sign-in:
 * subject teachers have boards too, on whichever classroom's screen they use.
 */
const COOKIE = 'jhw_boards';
const START_COOKIE = 'jhw_boards_start';
const OWN_DEVICE_MS = 30 * 24 * 60 * 60_000;
/** How long a device token the ERP confirmed is let in without asking again. Every ERP call still checks it. */
const KNOWN_MS = 5 * 60_000;
const failure = (status, code) => Object.assign(new Error(code), { status, code });
const cookie = (req, name) => new RegExp(`(?:^|;\\s*)${name}=([a-z0-9.]{1,80})(?:;|$)`).exec(req.headers.cookie || '')?.[1];
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && ['127.0.0.1', 'localhost', '[::1]'].includes(req.hostname);

export function boardsRouter({ lms, fetchImpl = fetch, now = Date.now } = {}) {
  const router = express.Router();
  const nonces = new Map();
  const counts = new Map();
  const known = new Map();
  const cookieOptions = req => ({ httpOnly: true, secure: req.secure, sameSite: 'strict', path: '/api/boards' });

  /** Refuses more than `max` calls a minute. Generous by address: a school shares one. */
  function limit(key, max) {
    if (counts.size > 5000) for (const [k, c] of counts) if (c.until <= now()) counts.delete(k);
    const bucket = counts.get(key);
    if (!bucket || bucket.until <= now()) counts.set(key, { count: 1, until: now() + 60_000 });
    else if (++bucket.count > max) throw failure(429, 'TRY_LATER');
  }

  async function ask(action, body, user) {
    let response, payload = null;
    try {
      response = await fetchImpl(new URL(`/api/whiteboard/my-boards/${action}`, lms.base), {
        method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(['open', 'save'].includes(action) ? 90_000 : 15_000),
        headers: {
          Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${lms.token}`,
          ...(user ? { 'X-Whiteboard-Actor': Buffer.from(JSON.stringify(user)).toString('base64url') } : {}),
        },
        body: JSON.stringify(body),
      });
      payload = await response.json();
    } catch { throw failure(503, 'BOARDS_UNAVAILABLE'); }
    if (response.ok && payload?.success === true) return payload.data ?? {};
    const code = { 403: 'BOARDS_SIGN_IN', 404: 'BOARD_NOT_FOUND', 409: 'BOARD_CONFLICT', 413: 'BOARD_TOO_LARGE', 422: 'BOARD_INVALID', 507: 'BOARDS_FULL' }[response.status];
    throw code ? failure(response.status, code) : failure(503, 'BOARDS_UNAVAILABLE');
  }

  /** The device's token, if it looks like one. The limits keep made-up tokens from reaching the LMS and ERP in numbers. */
  function device(req) {
    const token = cookie(req, COOKIE);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) throw failure(403, 'BOARDS_SIGN_IN');
    if (!(known.get(token) > now())) limit(`check:${req.ip}`, 120);
    limit(`device:${token}`, 120);
    return token;
  }
  const remember = token => {
    if (known.size > 5000) for (const [k, until] of known) if (until <= now()) known.delete(k);
    known.set(token, now() + KNOWN_MS);
  };
  /** Before anything large is read: a sign-in the ERP has confirmed in the last few minutes. */
  async function signedIn(req, res, next) {
    try {
      const token = device(req);
      if (!(known.get(token) > now())) {
        await ask('session', { device_token: token });
        remember(token);
      }
      next();
    } catch (error) { next(error); }
  }
  const person = data => ({ id: Number(data.user_id), name: clean(data.name, 150), ownDevice: data.own_device === true });
  const boardId = req => {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(req.params.id)) throw failure(404, 'BOARD_NOT_FOUND');
    return req.params.id;
  };
  const route = work => async (req, res, next) => {
    try { await work(req, res); } catch (error) { next(error); }
  };

  router.use((req, res, next) => {
    res.set({ 'Cache-Control': 'no-store, private', Pragma: 'no-cache', 'Cross-Origin-Resource-Policy': 'same-origin' });
    res.removeHeader('Access-Control-Allow-Origin');
    if (!req.secure && !isLocal(req)) return res.status(403).json({ code: 'HTTPS_REQUIRED' });
    next();
  });

  // The LMS posts its signed hand-off here as a page navigation, so this comes
  // before the same-origin check: only the LMS's origin is accepted, and only in
  // the browser that asked to sign in (its start cookie), at most ten minutes ago.
  router.post('/callback', express.urlencoded({ extended: false, limit: '16kb' }), async (req, res) => {
    const back = code => res.redirect(303, `/?boards=${code}`);
    if (!lms) return back('BOARDS_UNAVAILABLE');
    if (req.get('origin') !== lms.base || !req.is('application/x-www-form-urlencoded')) return res.status(403).json({ code: 'ORIGIN_DENIED' });
    const started = cookie(req, START_COOKIE);
    res.clearCookie(START_COOKIE, cookieOptions(req));
    if (!started) return back('LMS_LINK_EXPIRED');
    try {
      limit(`callback:${req.ip}`, 60);
      for (const [nonce, until] of nonces) if (until <= now()) nonces.delete(nonce);
      const result = verifyLmsAssertion(req.body?.assertion, { secret: lms.secret, now: now(), seen: nonces, purpose: 'boards' });
      if (result.error) return back(result.error);
      const ownDevice = started.endsWith('.own');
      const data = await ask('start', { own_device: ownDevice }, result.user);
      if (!/^[a-f0-9]{64}$/.test(data.device_token)) throw failure(503, 'BOARDS_UNAVAILABLE');
      const previous = cookie(req, COOKIE);
      if (previous) void ask('end', { device_token: previous }).catch(() => {});
      res.cookie(COOKIE, data.device_token, { ...cookieOptions(req), ...(ownDevice ? { maxAge: OWN_DEVICE_MS } : {}) });
      back('connected');
    } catch (error) { back(error.code === 'BOARDS_SIGN_IN' ? 'BOARDS_NOT_ALLOWED' : error.code || 'BOARDS_UNAVAILABLE'); }
  });

  router.use((req, res, next) => {
    const expected = isLocal(req) && !req.secure ? `http://${req.get('host')}` : 'https://whiteboard.jaihind.school';
    const origin = req.get('origin');
    if ((origin && origin !== expected) || (req.method !== 'GET' && origin !== expected) || req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({ code: 'ORIGIN_DENIED' });
    if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ code: 'JSON_REQUIRED' });
    if (!lms) return req.path === '/session' ? res.json({ available: false, user: null }) : res.status(404).json({ code: 'BOARDS_UNAVAILABLE' });
    next();
  });
  // JSON escaping makes the request larger than the board inside it.
  router.put('/:id', signedIn, express.json({ limit: '40mb', type: 'application/json' }));
  router.use(express.json({ limit: '16kb', type: 'application/json' }));

  router.get('/session', route(async (req, res) => {
    if (!cookie(req, COOKIE)) return res.json({ available: true, user: null });
    try {
      const token = device(req);
      const user = person(await ask('session', { device_token: token }));
      remember(token);
      // Where a shared screen signs out of the LMS and ERP, which nothing here needs once the boards are open.
      res.json({ available: true, user, lmsSignOut: `${lms.base}/auth/logout` });
    } catch (error) {
      if (error.code !== 'BOARDS_SIGN_IN') throw error;
      res.clearCookie(COOKIE, cookieOptions(req));
      res.json({ available: true, user: null });
    }
  }));
  router.post('/start', route(async (req, res) => {
    limit(`start:${req.ip}`, 60);
    res.cookie(START_COOKIE, `${randomBytes(16).toString('hex')}.${req.body?.ownDevice === true ? 'own' : 'shared'}`, { ...cookieOptions(req), maxAge: 10 * 60_000 });
    res.json({ url: `${lms.base}/auth/whiteboard?for=boards` });
  }));
  router.post('/sign-out', route(async (req, res) => {
    const token = cookie(req, COOKIE);
    known.delete(token);
    // Only this cookie holds the token, so clearing it ends the sign-in here even if the ERP cannot be told.
    if (token) await ask('end', { device_token: token }).catch(() => {});
    res.clearCookie(COOKIE, cookieOptions(req));
    // The page then signs this browser out of the LMS and ERP, or the next person here could walk straight in.
    res.json({ ok: true, lmsSignOut: `${lms.base}/auth/logout` });
  }));

  router.get('/', route(async (req, res) => {
    const data = await ask('list', { device_token: device(req) });
    const item = b => ({ id: String(b.id), title: clean(b.title, 200), pages: Number(b.pages) || 0, size: Number(b.size) || 0, version: Number(b.version) || 0, updatedAt: (Number(b.updated_at) || 0) * 1000, deletedAt: b.deleted_at ? Number(b.deleted_at) * 1000 : null });
    const list = value => (Array.isArray(value) ? value : []).map(item);
    res.json({ user: person(data), boards: list(data.boards), deleted: list(data.deleted), used: Number(data.used_bytes) || 0, allowance: Number(data.allowance_bytes) || 0 });
  }));
  router.get('/:id', route(async (req, res) => {
    const data = await ask('open', { device_token: device(req), board_id: boardId(req) });
    if (typeof data.package !== 'string') throw failure(503, 'BOARDS_UNAVAILABLE');
    res.json({ title: clean(data.title, 200), version: Number(data.version) || 0, package: data.package });
  }));
  router.put('/:id', route(async (req, res) => {
    const token = device(req), id = boardId(req);
    const pkg = req.body?.package, expected = req.body?.expectedVersion;
    if (typeof pkg !== 'string' || !pkg || !Number.isInteger(expected) || expected < 0) throw failure(422, 'BOARD_INVALID');
    if (Buffer.byteLength(pkg) > BOARD_MAX_BYTES) throw failure(413, 'BOARD_TOO_LARGE');
    const data = await ask('save', { device_token: token, board_id: id, package: pkg, expected_version: expected, keep_title: req.body.keepTitle === true });
    if (!Number.isInteger(data.version)) throw failure(503, 'BOARDS_UNAVAILABLE');
    res.json({ version: data.version, title: clean(data.title, 200) });
  }));
  router.post('/:id/:action', route(async (req, res) => {
    const token = device(req), id = boardId(req), { action } = req.params;
    if (!['rename', 'delete', 'restore', 'erase'].includes(action)) throw failure(404, 'BOARD_NOT_FOUND');
    const title = clean(req.body?.title, 200);
    if (action === 'rename' && !title) throw failure(422, 'BOARD_INVALID');
    await ask(action, { device_token: token, board_id: id, ...(action === 'rename' ? { title } : {}) });
    res.json({ ok: true });
  }));

  router.use((error, req, res, _next) => {
    if (error.code === 'BOARDS_SIGN_IN') {
      known.delete(cookie(req, COOKIE));
      res.clearCookie(COOKIE, cookieOptions(req));
    }
    if (error.type === 'entity.too.large') return res.status(413).json({ code: 'BOARD_TOO_LARGE' });
    res.status(error.status || 503).json({ code: error.type ? 'BOARD_INVALID' : error.code || 'BOARDS_UNAVAILABLE' });
  });
  return router;
}
