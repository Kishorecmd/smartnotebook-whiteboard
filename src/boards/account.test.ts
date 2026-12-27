import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';

// The PDF reader needs a real browser, and nothing here opens a PDF.
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: vi.fn() }));

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key), key: (index: number) => [...memory.keys()][index] ?? null, get length() { return memory.size; },
});

vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, localStorage, setTimeout, clearTimeout, setInterval, clearInterval, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }));
vi.stubGlobal('document', Object.assign(new EventTarget(), { documentElement: { style: { setProperty() {} }, dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, setAttribute() {} } }));

const { addToAccount, boardsNotInAccount, boardState, deleteAccountBoard, loadAccount, openAccountBoard, saveBoard, saveBoardWhereItLives, signOut, useAccount } = await import('./account');
const { StorageService } = await import('../services');
const { useWhiteboardStore } = await import('../store');

const anita = { id: 41, name: 'Anita Sample', ownDevice: false };
type Stored = { version: number; package: string; title: string; deleted?: boolean };
let boards: Map<string, Stored>, session: typeof anita | null, online: boolean, afterSave: (() => void) | null;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** The account as the real server behaves: a save must name the version it started from. */
const server = async (path: string, { method = 'GET', body }: { method?: string; body?: string } = {}) => {
  if (!online) throw new TypeError('Failed to fetch');
  if (!path.startsWith('/api/boards')) return answer(200, {});
  const [id, action] = path.replace('/api/boards', '').split('/').filter(Boolean);
  if (id === 'session') return answer(200, { available: true, user: session });
  if (id === 'sign-out') { session = null; return answer(200, { ok: true, lmsSignOut: 'https://lms.example/auth/logout' }); }
  if (!session) return answer(403, { code: 'BOARDS_SIGN_IN' });
  const board = boards.get(id);
  if (method === 'PUT') {
    const { package: pkg, expectedVersion } = JSON.parse(body!);
    if (expectedVersion !== (board?.version ?? 0) || board?.deleted) return answer(409, { code: 'BOARD_CONFLICT' });
    boards.set(id, { version: expectedVersion + 1, package: pkg, title: JSON.parse(pkg).title });
    afterSave?.();
    return answer(200, { version: expectedVersion + 1 });
  }
  if (!board) return answer(404, { code: 'BOARD_NOT_FOUND' });
  if (action === 'delete') { board.deleted = true; return answer(200, { ok: true }); }
  return answer(200, board);
};
const calls = vi.fn(server);
vi.stubGlobal('fetch', calls);

const store = () => useWhiteboardStore.getState();
const state = (doc = store().document) => boardState(doc, useAccount.getState().user, useAccount.getState().links);
const draw = (title: string) => store().setDocumentTitle(title);
const moment = () => new Promise((resolve) => setTimeout(resolve, 5));
const elsewhere = (id: string, title: string) => { const b = boards.get(id)!; boards.set(id, { version: b.version + 1, title, package: JSON.stringify({ ...JSON.parse(b.package), title, updatedAt: Date.now() + 5000 }) }); };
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
