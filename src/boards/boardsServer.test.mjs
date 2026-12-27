import { createHmac, randomBytes } from 'node:crypto';
import express from 'express';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { boardsRouter } from '../../server/boards.mjs';
import { verifyLmsAssertion } from '../../server/classroom-lms.mjs';

const lms = { secret: 's'.repeat(40), token: 't'.repeat(40), base: 'https://lms.jaihind.school' };
const deviceToken = 'd'.repeat(64);
let server, base, upstream, time, replies;
const reply = (status, data) => ({ status, ok: status < 300, json: async () => (status < 300 ? { success: true, data } : { success: false, message: 'private detail' }) });
const listen = async config => {
  const app = express(); app.set('trust proxy', 'loopback');
  app.use('/api/boards', boardsRouter({ lms: config, fetchImpl: upstream, now: () => time }));
  server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${server.address().port}`;
};
const stop = () => new Promise(resolve => server.close(resolve));

beforeEach(async () => {
  time = Date.parse('2026-12-28T04:00:00Z');
  replies = {
    start: () => reply(200, { device_token: deviceToken, user_id: 41, name: 'Anita Sample' }),
    end: () => reply(200, {}),
    session: () => reply(200, { user_id: 41, name: 'Anita Sample', own_device: true }),
    list: () => reply(200, { user_id: 41, name: 'Anita Sample', own_device: true, used_bytes: 9, allowance_bytes: 100, boards: [{ id: 'doc_1', title: 'Fractions', pages: 2, size: 9, version: 3, updated_at: 10, deleted_at: null }], deleted: [] }),
    open: () => reply(200, { title: 'Fractions', version: 3, package: '{}' }),
    save: () => reply(200, { version: 4, title: 'Plants' }),
    rename: () => reply(200, {}), delete: () => reply(200, {}), restore: () => reply(200, {}), erase: () => reply(200, {}),
  };
  upstream = vi.fn(async (url, options) => {
    expect(url.origin).toBe(lms.base);
    expect(options).toMatchObject({ method: 'POST', redirect: 'error' });
    expect(options.headers.Authorization).toBe(`Bearer ${lms.token}`);
    expect(url.search).toBe('');
    return replies[url.pathname.replace('/api/whiteboard/my-boards/', '')]();
  });
  await listen(lms);
});
afterEach(stop);

const request = (path, { method = 'GET', body, cookie, origin = base } = {}) => fetch(`${base}/api/boards${path}`, {
  method, headers: { Origin: origin, ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}) }, ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
});
const assertion = (changes = {}) => {
  const iat = Math.floor(time / 1000);
  const body = Buffer.from(JSON.stringify({ iss: 'lms.jaihind.school', aud: 'whiteboard.jaihind.school', iat, exp: iat + 120, nonce: randomBytes(16).toString('hex'), purpose: 'boards', user: { id: 7, user_id: 41, role: 'teacher', name: 'Anita Sample' }, ...changes })).toString('base64url');
  return `${body}.${createHmac('sha256', lms.secret).update(body).digest('base64url')}`;
};
const start = async ownDevice => (await request('/start', { method: 'POST', body: { ownDevice } })).headers.get('set-cookie').split(';')[0];
const callback = (value, cookie, origin = lms.base) => fetch(`${base}/api/boards/callback`, { method: 'POST', redirect: 'manual', headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { Cookie: cookie } : {}) }, body: new URLSearchParams({ assertion: value }) });
const outcome = response => new URL(response.headers.get('location'), base).searchParams.get('boards');
const signedIn = `jhw_boards=${deviceToken}`;
const sent = action => upstream.mock.calls.filter(([url]) => url.pathname.endsWith(`/${action}`)).map(([, options]) => JSON.parse(options.body));

it('signs a teacher in without the class teacher sign-in, and never shows the browser code the token', async () => {
  const response = await callback(assertion(), await start(true));
  expect([response.status, outcome(response)]).toEqual([303, 'connected']);
  const set = response.headers.getSetCookie().find(c => c.startsWith('jhw_boards='));
  expect(set).toContain(deviceToken);
  for (const part of ['HttpOnly', 'SameSite=Strict', 'Path=/api/boards', 'Max-Age=2592000']) expect(set).toContain(part);
  expect(sent('start')).toEqual([{ own_device: true }]);
  const [, options] = upstream.mock.calls[0];
  expect(JSON.parse(Buffer.from(options.headers['X-Whiteboard-Actor'], 'base64url').toString())).toEqual({ id: 7, user_id: 41, role: 'teacher', name: 'Anita Sample' });

  const session = await request('/session', { cookie: signedIn });
  expect(session.headers.get('cache-control')).toContain('no-store');
  expect(await session.json()).toEqual({ available: true, user: { id: 41, name: 'Anita Sample', ownDevice: true }, lmsSignOut: 'https://lms.jaihind.school/auth/logout' });
});

it('keeps a shared screen signed in only until the browser closes', async () => {
  const response = await callback(assertion(), await start(false));
  expect(response.headers.getSetCookie().find(c => c.startsWith('jhw_boards='))).not.toMatch(/max-age|expires/i);
  expect(sent('start')).toEqual([{ own_device: false }]);
});

it('accepts a hand-off once, only from the LMS, and only where the sign-in began', async () => {
  const cookie = await start(false), once = assertion();
  expect(outcome(await callback(once))).toBe('LMS_LINK_EXPIRED');
  expect((await callback(once, cookie, 'https://example.com')).status).toBe(403);
  expect(outcome(await callback(once, cookie))).toBe('connected');
  expect(outcome(await callback(once, cookie))).toBe('LMS_LINK_EXPIRED');
  expect(outcome(await callback(`${assertion()}x`, cookie))).toBe('LMS_LINK_INVALID');
  expect(outcome(await callback(assertion({ exp: Math.floor(time / 1000) - 1 }), cookie))).toBe('LMS_LINK_EXPIRED');
});

it('keeps the boards hand-off and the lessons hand-off apart', async () => {
  expect(outcome(await callback(assertion({ purpose: undefined }), await start(false)))).toBe('LMS_LINK_INVALID');
  expect(verifyLmsAssertion(assertion(), { secret: lms.secret, now: time, seen: new Map() })).toEqual({ error: 'LMS_LINK_INVALID' });
});

it('says so when the ERP does not allow the account', async () => {
  replies.start = () => reply(403);
  expect(outcome(await callback(assertion(), await start(false)))).toBe('BOARDS_NOT_ALLOWED');
});

it('lists, opens and saves with the device token only', async () => {
  const list = await (await request('/', { cookie: signedIn })).json();
  expect(list).toMatchObject({ boards: [{ id: 'doc_1', title: 'Fractions', version: 3, updatedAt: 10_000 }], used: 9, allowance: 100 });
  expect(await (await request('/doc_1', { cookie: signedIn })).json()).toEqual({ title: 'Fractions', version: 3, package: '{}' });
  expect(await (await request('/doc_1', { method: 'PUT', cookie: signedIn, body: { package: '{"a":1}', expectedVersion: 3, keepTitle: true, user_id: 99, device_token: 'x' } })).json()).toEqual({ version: 4, title: 'Plants' });
  expect(sent('save')).toEqual([{ device_token: deviceToken, board_id: 'doc_1', package: '{"a":1}', expected_version: 3, keep_title: true }]);
  for (const action of ['rename', 'delete', 'restore', 'erase']) expect((await request(`/doc_1/${action}`, { method: 'POST', cookie: signedIn, body: { title: 'New' } })).status).toBe(200);
  expect(sent('rename')).toEqual([{ device_token: deviceToken, board_id: 'doc_1', title: 'New' }]);
});

it('turns each refusal into a plain code and keeps details to itself', async () => {
  for (const [status, expected, code] of [[404, 404, 'BOARD_NOT_FOUND'], [409, 409, 'BOARD_CONFLICT'], [413, 413, 'BOARD_TOO_LARGE'], [422, 422, 'BOARD_INVALID'], [507, 507, 'BOARDS_FULL'], [401, 503, 'BOARDS_UNAVAILABLE'], [500, 503, 'BOARDS_UNAVAILABLE']]) {
    replies.save = () => reply(status);
    const response = await request('/doc_1', { method: 'PUT', cookie: signedIn, body: { package: '{}', expectedVersion: 0 } });
    expect([response.status, await response.json()]).toEqual([expected, { code }]);
  }
});

it('ends the sign-in here when the ERP has ended it, but not when the ERP is away', async () => {
  replies.session = () => reply(500);
  const away = await request('/session', { cookie: signedIn });
  expect([away.status, away.headers.get('set-cookie')]).toEqual([503, null]);
  replies.session = replies.list = () => reply(403);
  const ended = await request('/session', { cookie: signedIn });
  expect(await ended.json()).toEqual({ available: true, user: null });
  expect(ended.headers.get('set-cookie')).toMatch(/^jhw_boards=;/);
  const list = await request('/', { cookie: signedIn });
  expect([list.status, await list.json()]).toEqual([403, { code: 'BOARDS_SIGN_IN' }]);
});

it('signs out in the ERP and here, even when the ERP cannot be told', async () => {
  replies.end = () => { throw new Error('offline'); };
  const response = await request('/sign-out', { method: 'POST', cookie: signedIn });
  expect(await response.json()).toEqual({ ok: true, lmsSignOut: 'https://lms.jaihind.school/auth/logout' });
  expect(response.headers.get('set-cookie')).toMatch(/^jhw_boards=;/);
  expect(sent('end')).toEqual([{ device_token: deviceToken }]);
});

it('refuses other sites, missing sign-ins and odd board ids before asking the LMS', async () => {
  expect((await request('/doc_1', { method: 'PUT', cookie: signedIn, origin: 'https://example.com', body: {} })).status).toBe(403);
  expect((await request('/')).status).toBe(403);
  expect((await request('/doc%2F..%2Fx', { cookie: signedIn })).status).toBe(404);
  expect((await request('/doc_1/publish', { method: 'POST', cookie: signedIn })).status).toBe(404);
  expect((await request('/doc_1', { method: 'PUT', cookie: signedIn, body: { package: '{}', expectedVersion: -1 } })).status).toBe(422);
  for (const action of ['save', 'open', 'list', 'erase']) expect(sent(action)).toEqual([]);
});

it('stays switched off until it is configured', async () => {
  await stop(); await listen(null);
  expect(await (await request('/session', { cookie: signedIn })).json()).toEqual({ available: false, user: null });
  expect((await request('/', { cookie: signedIn })).status).toBe(404);
  expect(outcome(await callback(assertion(), 'jhw_boards_start=a.own'))).toBe('BOARDS_UNAVAILABLE');
  expect(upstream).not.toHaveBeenCalled();
});

it('reads a board only after the ERP has confirmed the sign-in', async () => {
  const put = (cookie, body) => fetch(`${base}/api/boards/doc_1`, { method: 'PUT', headers: { Origin: base, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body });
  // Broken JSON answers 400 once it is read, so 403 shows that it was not.
  expect((await put('', '{broken')).status).toBe(403);
  replies.session = () => reply(403);
  expect((await put(signedIn, '{broken')).status).toBe(403);
  replies.session = () => reply(200, { user_id: 41, name: 'Anita Sample' });
  expect((await put(signedIn, '{broken')).status).toBe(400);
  const big = JSON.stringify({ package: 'x'.repeat(24 * 1024 * 1024), expectedVersion: 0 });
  expect((await put(signedIn, big)).status).toBe(200);
  expect((await request('/start', { method: 'POST', body: { ownDevice: 'x'.repeat(20_000) } })).status).toBe(413);
  // Confirmed once, not before every save.
  expect(sent('session')).toHaveLength(2);
});

it('stops a flood of made-up sign-ins without stopping the teachers', async () => {
  await request('/session', { cookie: signedIn });
  replies.list = () => reply(403);
  const statuses = [];
  for (let i = 0; i < 200; i++) statuses.push((await request('/', { cookie: `jhw_boards=${randomBytes(32).toString('hex')}` })).status);
  expect(sent('list').length).toBeLessThan(120);
  expect(statuses.at(-1)).toBe(429);
  replies.list = () => reply(200, { user_id: 41, name: 'Anita Sample' });
  expect((await request('/', { cookie: signedIn })).status).toBe(200);
  time += 61_000;
  expect((await request('/', { cookie: `jhw_boards=${'e'.repeat(64)}` })).status).toBe(200);
});
