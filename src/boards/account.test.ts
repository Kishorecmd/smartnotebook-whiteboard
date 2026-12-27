import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';

// The PDF reader needs a real browser, and nothing here opens a PDF.
vi.mock('../media/pdf/pdfjs', () => ({ GlobalWorkerOptions: {}, getDocument: vi.fn() }));

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key), key: (index: number) => [...memory.keys()][index] ?? null, get length() { return memory.size; },
});

vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, localStorage, setTimeout, clearTimeout, setInterval, clearInterval, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }));
vi.stubGlobal('document', Object.assign(new EventTarget(), { documentElement: { style: { setProperty() {} }, dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, setAttribute() {} } }));

vi.stubGlobal('FileReader', class {
  result = ''; onload: (() => void) | null = null;
  readAsDataURL(blob: Blob) { void blob.arrayBuffer().then((bytes) => { this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`; this.onload?.(); }); }
});

const { addToAccount, boardsNotInAccount, boardState, deleteAccountBoard, loadAccount, openAccountBoard, renameAccountBoard, restoreAccountBoard, saveBoard, saveBoardWhereItLives, signOut, useAccount } = await import('./account');
const { StorageService } = await import('../services');
const { useWhiteboardStore } = await import('../store');
const { MediaManager } = await import('../media/MediaManager');

const anita = { id: 41, name: 'Anita Sample', ownDevice: false };
type Stored = { version: number; package: string; title: string; deleted?: boolean };
let boards: Map<string, Stored>, session: typeof anita | null, online: boolean, afterSave: (() => void) | null;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** The account as the real server behaves: a save must name the version it started from. */
const server = async (path: string, { method = 'GET', body }: { method?: string; body?: string } = {}) => {
  if (!online) throw new TypeError('Failed to fetch');
  if (!path.startsWith('/api/boards')) return answer(200, {});
  const [id, action] = path.replace('/api/boards', '').split('/').filter(Boolean);
  if (id === 'session') return answer(200, { available: true, user: session, lmsSignOut: 'https://lms.example/auth/logout' });
  if (id === 'sign-out') { session = null; return answer(200, { ok: true, lmsSignOut: 'https://lms.example/auth/logout' }); }
  if (!session) return answer(403, { code: 'BOARDS_SIGN_IN' });
  const board = boards.get(id);
  if (method === 'PUT') {
    const { package: pkg, expectedVersion, keepTitle } = JSON.parse(body!);
    if (expectedVersion !== (board?.version ?? 0) || board?.deleted) return answer(409, { code: 'BOARD_CONFLICT' });
    const parsed = JSON.parse(pkg);
    const title = board && keepTitle ? board.title : (parsed.document ?? parsed).title;
    boards.set(id, { version: expectedVersion + 1, package: pkg, title });
    afterSave?.();
    return answer(200, { version: expectedVersion + 1, title });
  }
  if (!board) return answer(404, { code: 'BOARD_NOT_FOUND' });
  if (action === 'delete' || action === 'restore') { board.deleted = action === 'delete'; return answer(200, { ok: true }); }
  if (action === 'rename') { board.title = JSON.parse(body!).title; return answer(200, { ok: true }); }
  if (board.deleted) return answer(404, { code: 'BOARD_NOT_FOUND' });
  return answer(200, board);
};
const calls = vi.fn(server);
vi.stubGlobal('fetch', calls);

const store = () => useWhiteboardStore.getState();
const state = (doc = store().document) => boardState(doc, useAccount.getState().user, useAccount.getState().links);
/** Two changes by a person never fall in the same millisecond, which is how the app tells them apart. */
const draw = (title: string) => {
  const before = Date.now();
  while (Date.now() === before) { /* the clock moves on within a millisecond */ }
  store().setDocumentTitle(title);
};
const moment = () => new Promise((resolve) => setTimeout(resolve, 5));
const elsewhere = (id: string, title: string) => { const b = boards.get(id)!; boards.set(id, { version: b.version + 1, title, package: JSON.stringify({ ...JSON.parse(b.package), title, updatedAt: Date.now() + 5000 }) }); };
const uploads = () => calls.mock.calls.filter(([, options]) => options?.method === 'PUT').length;
const arrived = () => vi.waitFor(() => expect(state()).toBe('account'));
const onDevice = async () => (await StorageService.listDocuments()).map((doc) => doc.title).sort();

beforeEach(async () => {
  for (const doc of await StorageService.listDocuments()) await StorageService.deleteDocument(doc.id);
  memory.clear(); boards = new Map(); session = anita; online = true; afterSave = null;
  useAccount.setState({ available: false, user: null, offline: false, links: {} });
  store().newDocument(); await StorageService.settled();
  await loadAccount(); calls.mockClear();
});

it('saves to the account and opens there on another device', async () => {
  draw('Fractions');
  expect(await saveBoard()).toEqual({ saved: 'account' });
  const { id } = store().document;
  expect([state(), store().isDirty, boards.get(id)?.version]).toEqual(['account', false, 1]);
  draw('Fractions 2');
  expect(state()).toBe('waiting');
  expect(await saveBoard()).toEqual({ saved: 'account' });

  // The other device: nothing here yet.
  await StorageService.deleteDocument(id); memory.clear(); useAccount.setState({ links: {} }); store().newDocument();
  expect(await openAccountBoard({ id, version: 2 })).toBe('account');
  expect([store().document.id, store().document.title, state()]).toEqual([id, 'Fractions 2', 'account']);
});

it('sends nothing by itself: not on sign-in, not for boards already on the device', async () => {
  session = null; await loadAccount();
  draw('Someone else’s board');
  expect(await saveBoard()).toEqual({ saved: 'device' });
  session = anita; await loadAccount();
  draw('Still theirs');
  await saveBoardWhereItLives();
  expect(boards.size).toBe(0);
  expect(await addToAccount(store().document)).toBe('account');
  expect(boards.size).toBe(1);
});

it('keeps both versions when another device saved first', async () => {
  draw('Plants'); await saveBoard();
  const { id } = store().document;
  elsewhere(id, 'Plants from the phone');
  draw('Plants from the TV');
  expect(await saveBoard()).toEqual({ saved: 'copy' });
  expect(boards.get(id)?.title).toBe('Plants from the phone');
  expect(store().document.title).toBe('Plants from the TV (copy from this device)');
  expect(boards.get(store().document.id)?.title).toBe('Plants from the TV (copy from this device)');
  expect([store().document.id === id, state(), await onDevice()]).toEqual([false, 'account', ['Plants from the TV (copy from this device)']]);
});

it('keeps working offline and sends the board on the next Save', async () => {
  online = false;
  draw('Offline work');
  expect(await saveBoard()).toEqual({ saved: 'device', problem: 'There is no internet right now.' });
  expect([state(), useAccount.getState().offline, await onDevice()]).toEqual(['waiting', true, ['Offline work']]);
  await loadAccount();
  expect(useAccount.getState()).toMatchObject({ user: anita, offline: true });
  online = true;
  expect(await saveBoard()).toEqual({ saved: 'account' });
  expect(boards.size).toBe(1);
});

it('keeps what is drawn while a save is on its way', async () => {
  draw('Before');
  afterSave = () => draw('During');
  await saveBoard();
  expect([store().document.title, store().isDirty, state()]).toEqual(['During', true, 'waiting']);
});

it('opens newer work left on this device instead of the older account version', async () => {
  draw('One'); await saveBoard();
  const { id } = store().document;
  online = false; draw('Two, offline'); await saveBoard(); online = true;
  store().newDocument();
  expect(await openAccountBoard({ id, version: 1 })).toBe('device');
  expect(store().document.title).toBe('Two, offline');

  // And when the account has moved on too, neither is lost.
  store().newDocument(); elsewhere(id, 'Two, phone');
  expect(await openAccountBoard({ id, version: 2 })).toBe('account');
  expect(store().document.title).toBe('Two, phone');
  expect(await onDevice()).toEqual(['Two, offline (copy from this device)', 'Two, phone']);
});

it('signing out takes sent boards off a shared screen and keeps unsent work', async () => {
  draw('Sent'); await saveBoard();
  const sent = store().document;
  store().newDocument(); draw('Not sent'); online = false; await saveBoard(); online = true;
  expect((await boardsNotInAccount()).map((doc) => doc.title)).toEqual(['Not sent']);
  await openAccountBoard({ id: sent.id, version: 1 });
  await signOut();
  expect(await onDevice()).toEqual(['Not sent']);
  expect(store().document.id).not.toBe(sent.id);
  await StorageService.settled();
  expect(await StorageService.listRecoveryCheckpoints(sent.id)).toEqual([]);
  expect((await StorageService.loadAutosave())?.id).not.toBe(sent.id);
  expect(useAccount.getState().user).toBeNull();
  expect(calls).toHaveBeenCalledWith('https://lms.example/auth/logout', expect.objectContaining({ credentials: 'include' }));
  expect(boards.size).toBe(1);
});

it('also clears them when the sign-in ends by itself', async () => {
  // Drawn a moment before it is saved, as always happens for real.
  draw('Sent'); await moment(); await saveBoard();
  session = null;
  // A new visit: the board waits to be restored but is not on screen.
  await StorageService.settled();
  useWhiteboardStore.setState({ document: { ...store().document, id: 'doc_other', pages: [] } });
  await loadAccount();
  expect([await onDevice(), useAccount.getState().user]).toEqual([[], null]);
  expect((await StorageService.loadAutosave())?.title).not.toBe('Sent');
});

it('a deleted board leaves the device too, but newer work stays', async () => {
  draw('Old'); await saveBoard(); const old = store().document.id;
  store().newDocument(); draw('Edited'); await saveBoard(); const edited = store().document.id;
  online = false; draw('Edited later'); await saveBoard(); online = true;
  store().newDocument();
  await deleteAccountBoard(old); await deleteAccountBoard(edited);
  expect(await onDevice()).toEqual(['Edited later']);
});

it('turning pages is not a change: nothing is sent, and nothing stays on a shared screen', async () => {
  draw('Marks'); store().addPage(); await saveBoard();
  const { id } = store().document;
  await moment(); store().setActivePageIndex(0);
  expect([store().activePageIndex, store().isDirty, state()]).toEqual([0, false, 'account']);
  calls.mockClear();
  await saveBoardWhereItLives();
  expect([uploads(), boards.get(id)?.version, await boardsNotInAccount()]).toEqual([0, 1, []]);
  session = null; await loadAccount();
  expect([await onDevice(), store().document.id === id]).toEqual([[], false]);
});

it('signs a shared screen out of the LMS as soon as the boards are open, but not a personal device', async () => {
  const left = () => calls.mock.calls.filter(([url]) => url === 'https://lms.example/auth/logout').length;
  await loadAccount();
  expect(left()).toBe(0);
  await loadAccount(true);
  expect([left(), useAccount.getState().user]).toEqual([1, anita]);
  session = { ...anita, ownDevice: true };
  await loadAccount(true);
  expect(left()).toBe(1);
});

it('signing out leaves pictures that were in the library before', async () => {
  const add = (fileName: string) => MediaManager.putAsset(new Blob([fileName], { type: 'image/png' }), 'image', { fileName });
  session = null; await loadAccount();
  const logo = await add('school-logo.png');
  await moment(); session = anita; await loadAccount(); await moment();
  const own = await add('from-anita.png');
  const { document } = store(), now = Date.now();
  const picture = (asset: { id: string }, zIndex: number) => ({ id: `image_${zIndex}`, type: 'image', assetId: asset.id, x: 0, y: 0, width: 5, height: 5, rotation: 0, opacity: 1, zIndex, locked: false, visible: true, src: '', createdAt: now, updatedAt: now, mimeType: 'image/png', originalWidth: 5, originalHeight: 5 }) as never;
  useWhiteboardStore.setState({ isDirty: true, document: { ...document, pages: [{ ...document.pages[0], objects: [picture(logo, 0), picture(own, 1)] }] } });
  expect(await saveBoard()).toEqual({ saved: 'account' });
  // Opening it from the account stores both again, which must not make the logo look new.
  const { id } = store().document;
  store().newDocument(); await openAccountBoard({ id, version: 1 });
  await signOut();
  expect(MediaManager.listAssets().map((asset) => asset.fileName)).toEqual(['school-logo.png']);
  expect([!!await MediaManager.getBlob(logo.id), !!await MediaManager.getBlob(own.id)]).toEqual([true, false]);
});

it('says what is wrong when a picture can no longer be read', async () => {
  const { document } = store(), now = Date.now();
  useWhiteboardStore.setState({ isDirty: true, document: { ...document, pages: [{ ...document.pages[0], objects: [{ id: 'i', type: 'image', assetId: 'gone', x: 0, y: 0, width: 5, height: 5, rotation: 0, opacity: 1, zIndex: 0, locked: false, visible: true, src: '', createdAt: now, updatedAt: now, mimeType: 'image/png', originalWidth: 5, originalHeight: 5 } as never] }] } });
  expect((await saveBoard()).problem).toContain('can no longer be read');
  expect(state()).toBe('device');
});

it('does not hold up a new board or the classroom screen while a board is sent', async () => {
  draw('Big'); await saveBoard(); draw('Big, changed');
  let finish = () => {};
  const slow = new Promise<void>((resolve) => { finish = resolve; });
  calls.mockImplementationOnce(async (path, options) => { await slow; return server(path, options); });
  await saveBoardWhereItLives();
  expect([await onDevice(), state()]).toEqual([['Big, changed'], 'waiting']);
  finish(); await arrived();

  // Nobody is waiting, so trouble has to announce itself.
  online = false; draw('Big, offline'); await saveBoardWhereItLives();
  await vi.waitFor(() => expect(store().toastMessage).toContain('saved on this device only'));
});

it('an older copy does not undo a new name', async () => {
  draw('Fractions'); await saveBoard();
  const { id } = store().document;
  boards.get(id)!.title = 'Plants';
  useWhiteboardStore.setState({ isDirty: true });
  expect(await saveBoard()).toEqual({ saved: 'account' });
  expect([boards.get(id)?.title, store().document.title, state(), await onDevice()]).toEqual(['Plants', 'Plants', 'account', ['Plants']]);
  // A name changed on this device still counts, even back to the first one.
  draw('Fractions'); await saveBoard();
  expect(boards.get(id)?.title).toBe('Fractions');
  // And renaming from the list leaves the open board saved.
  await renameAccountBoard(id, 'Maps');
  expect([store().document.title, store().isDirty, state()]).toEqual(['Maps', false, 'account']);
});

it('deleting the open board and undoing it does not make a second one', async () => {
  draw('Open'); await saveBoard(); const { id } = store().document;
  await deleteAccountBoard(id);
  expect(state()).toBe('device');
  await restoreAccountBoard(id);
  expect(state()).toBe('account');
  draw('Open, changed');
  expect(await saveBoard()).toEqual({ saved: 'account' });
  expect(boards.size).toBe(1);
  // Not brought back: the work is kept as a copy.
  await deleteAccountBoard(id); draw('After deleting');
  expect(await saveBoard()).toEqual({ saved: 'copy' });
});

it('recognises its own save when the answer was lost', async () => {
  draw('Slow wifi');
  afterSave = () => { throw new TypeError('lost'); };
  expect((await saveBoard()).saved).toBe('device');
  afterSave = null;
  await moment(); draw('Slow wifi, more');
  expect(await saveBoard()).toEqual({ saved: 'account' });
  expect([...boards.values()].map((board) => [board.title, board.version])).toEqual([['Slow wifi, more', 2]]);
});
