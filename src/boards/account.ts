import { create } from 'zustand';
import { FileService, StorageService } from '../services';
import { useWhiteboardStore } from '../store';
import type { WhiteboardDocument } from '../types';
import { generateId } from '../utils';

/**
 * A teacher's own boards, kept in their school account so they open on any device
 * (docs/BOARD_SYNC_PLAN.md). Every save goes to this device first and then to the
 * account. Boards already on a device are never sent on their own: on a shared
 * classroom screen nobody can tell whose they are, so a teacher adds each one.
 *
 * The sign-in itself is an HttpOnly cookie this code cannot read.
 */
export type AccountUser = { id: number; name: string; ownDevice: boolean };
export type AccountBoard = { id: string; title: string; pages: number; size: number; version: number; updatedAt: number; deletedAt: number | null };
export type AccountBoards = { user: AccountUser; boards: AccountBoard[]; deleted: AccountBoard[]; used: number; allowance: number };
/** The account version this device's copy came from, and that copy's `updatedAt`. */
type Link = { version: number; savedAt: number };
type Links = Record<string, Link>;

const USER_KEY = 'jhw_boards_user';
const LINKS_KEY = 'jhw_board_links_v1';

function read<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) || 'null') as T) ?? fallback; } catch { return fallback; }
}
function write(key: string, value: unknown): void {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing: this visit still works. */ }
}

type AccountState = { available: boolean; user: AccountUser | null; offline: boolean; links: Links };
export const useAccount = create<AccountState>(() => ({ available: false, user: null, offline: false, links: read<Links>(LINKS_KEY, {}) }));

const linkKey = (owner: number, id: string) => `${owner}:${id}`;
function setLink(owner: number, id: string, link: Link | null): void {
  // Another tab may have saved since this one started.
  const links = { ...read<Links>(LINKS_KEY, useAccount.getState().links) };
  if (link) links[linkKey(owner, id)] = link; else delete links[linkKey(owner, id)];
  write(LINKS_KEY, links);
  useAccount.setState({ links });
}
const linkOf = (owner: number, id: string): Link | undefined => useAccount.getState().links[linkKey(owner, id)];

/** Where a board on this device stands with an account. */
export function boardState(doc: Pick<WhiteboardDocument, 'id' | 'updatedAt'>, user: AccountUser | null, links: Links): 'device' | 'waiting' | 'account' {
  const link = user && links[linkKey(user.id, doc.id)];
  return !link ? 'device' : link.savedAt === doc.updatedAt ? 'account' : 'waiting';
}

async function call<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/boards${path}`, {
      method, credentials: 'same-origin', cache: 'no-store',
      ...(method === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
    });
  } catch { throw new Error('BOARDS_OFFLINE'); }
  const data = await response.json().catch(() => null) as (T & { code?: string }) | null;
  if (response.ok && data) return data;
  const code = data?.code || 'BOARDS_UNAVAILABLE';
  if (code === 'BOARDS_SIGN_IN') await sessionEnded();
  throw new Error(code);
}

// ── Sign-in ───────────────────────────────────────────────────────────────

/** Finds out who is signed in to their boards on this device. */
export async function loadAccount(): Promise<void> {
  const known = read<AccountUser | null>(USER_KEY, null);
  let session: { available: boolean; user: AccountUser | null };
  try {
    session = await call('/session');
    if (typeof session.available !== 'boolean') throw new Error('BOARDS_UNAVAILABLE');
  } catch {
    // No internet, or a server without this feature. Someone signed in stays so: their saves wait here.
    useAccount.setState({ available: !!known, user: known, offline: !!known });
    return;
  }
  if (!session.available) return useAccount.setState({ available: false, user: null, offline: false });
  if (known && known.id !== session.user?.id) await forgetBoardsOf(known.id);
  write(USER_KEY, session.user);
  useAccount.setState({ available: true, user: session.user, offline: false });
}

/** Leaves for the school sign-in. The open board is saved here first, so coming back finds it. */
export async function signIn(ownDevice: boolean): Promise<void> {
  if (useWhiteboardStore.getState().isDirty) await useWhiteboardStore.getState().saveCurrentDocument();
  await StorageService.saveAutosave(useWhiteboardStore.getState().document);
  const { url } = await call<{ url: string }>('/start', { method: 'POST', body: { ownDevice } });
  window.location.assign(url);
}

/** Boards that signing out would leave only on this device: changed since they were last in the account, or open and never added. */
export async function boardsNotInAccount(): Promise<WhiteboardDocument[]> {
  const { user, links } = useAccount.getState();
  if (!user) return [];
  const { document: open, isDirty } = useWhiteboardStore.getState();
  const saved = (await StorageService.listDocuments()).filter((doc) => doc.id !== open.id && boardState(doc, user, links) === 'waiting');
  const state = boardState(open, user, links);
  const openWaiting = state === 'waiting' || (state === 'device' && isDirty && open.pages.some((page) => page.objects.length > 0));
  return openWaiting ? [open, ...saved] : saved;
}

export async function signOut(): Promise<void> {
  const { user } = useAccount.getState();
  const { lmsSignOut } = await call<{ lmsSignOut?: string }>('/sign-out', { method: 'POST' });
  // The LMS and ERP sign-ins in this browser would let the next person straight back in.
  if (lmsSignOut) await fetch(lmsSignOut, { mode: 'no-cors', credentials: 'include', signal: AbortSignal.timeout(8000) }).catch(() => undefined);
  if (user) await forgetBoardsOf(user.id);
  write(USER_KEY, null);
  useAccount.setState({ user: null, offline: false });
}

async function sessionEnded(): Promise<void> {
  const { user } = useAccount.getState();
  write(USER_KEY, null);
  useAccount.setState({ user: null, offline: false });
  if (user) await forgetBoardsOf(user.id);
}

/** Takes a person's boards off this device. Work that is not in their account yet always stays. */
async function forgetBoardsOf(owner: number): Promise<void> {
  const links = useAccount.getState().links;
  const mine = Object.keys(links).filter((key) => key.startsWith(`${owner}:`)).map((key) => key.slice(`${owner}:`.length));
  const removed: WhiteboardDocument[] = [];
  for (const id of mine) {
    const link = links[linkKey(owner, id)];
    const { document: open, isDirty } = useWhiteboardStore.getState();
    const isOpen = open.id === id;
    const saved = await StorageService.loadDocument(id);
    if ((isOpen && (isDirty || open.updatedAt !== link.savedAt)) || (saved && saved.updatedAt !== link.savedAt)) continue;
    // The copy waiting to be restored when the board starts, before it is on screen.
    const autosaved = isOpen ? null : await StorageService.loadAutosave();
    if (autosaved?.id === id) {
      if (autosaved.updatedAt !== link.savedAt) continue;
      useWhiteboardStore.getState().newDocument();
    }
    if (isOpen) useWhiteboardStore.getState().newDocument();
    removed.push(...[isOpen ? open : autosaved?.id === id ? autosaved : null, saved].filter((doc): doc is WhiteboardDocument => !!doc));
    await StorageService.settled();
    await StorageService.deleteDocument(id);
    setLink(owner, id, null);
  }
  await StorageService.settled();
  await StorageService.forgetMediaOf(removed);
}

// ── Saving ────────────────────────────────────────────────────────────────

let queue: Promise<unknown> = Promise.resolve();
/** One upload at a time, so two taps on Save cannot disagree about the version. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work, work);
  queue = result.catch(() => undefined);
  return result;
}

async function upload(owner: number, doc: WhiteboardDocument, expectedVersion: number): Promise<void> {
  const pkg = await FileService.toPortableJSON(doc);
  const { version } = await call<{ version: number }>(`/${encodeURIComponent(doc.id)}`, { method: 'PUT', body: { package: pkg, expectedVersion } });
  setLink(owner, doc.id, { version, savedAt: doc.updatedAt });
}

/** Gives this device's version of a board its own identity, so it and the account's version both survive. */
async function separateCopy(owner: number, doc: WhiteboardDocument): Promise<WhiteboardDocument> {
  const suffix = ' (copy from this device)';
  const copy = { ...doc, id: generateId('doc'), title: `${doc.title.replace(suffix, '').slice(0, 170)}${suffix}` };
  await StorageService.saveDocument(copy);
  const { document: open } = useWhiteboardStore.getState();
  if (open.id === doc.id) {
    // Keep whatever was drawn meanwhile; only the identity changes.
    const renamed = { ...open, id: copy.id, title: copy.title };
    useWhiteboardStore.setState({ document: renamed });
    await StorageService.saveAutosave(renamed);
  }
  await StorageService.settled();
  await StorageService.deleteDocument(doc.id);
  setLink(owner, doc.id, null);
  return copy;
}

/** Puts a board that is saved on this device into the account. 'copy' when another device had changed it. */
export function addToAccount(doc: WhiteboardDocument): Promise<'account' | 'copy'> {
  return inTurn(async () => {
    const { user } = useAccount.getState();
    if (!user) throw new Error('BOARDS_SIGN_IN');
    // Marked first, so a save that does not arrive shows as waiting, and signing out warns about it.
    if (!linkOf(user.id, doc.id)) setLink(user.id, doc.id, { version: 0, savedAt: 0 });
    try {
      await upload(user.id, doc, linkOf(user.id, doc.id)?.version ?? 0);
      useAccount.setState({ offline: false });
      return 'account';
    } catch (error) {
      const code = (error as Error).message;
      if (code === 'BOARDS_OFFLINE') useAccount.setState({ offline: true });
      if (code !== 'BOARD_CONFLICT') throw error;
      await upload(user.id, await separateCopy(user.id, doc), 0);
      return 'copy';
    }
  });
}

/**
 * The Save button: on this device first, then to the account of whoever is signed
 * in. Throws only when nothing was saved at all.
 */
export async function saveBoard(): Promise<{ saved: 'device' | 'account' | 'copy'; problem?: string }> {
  const doc = await useWhiteboardStore.getState().saveCurrentDocument();
  if (!useAccount.getState().user) return { saved: 'device' };
  try {
    return { saved: await addToAccount(doc) };
  } catch (error) {
    return { saved: 'device', problem: accountMessage((error as Error).message) };
  }
}

/** For saves nobody asked for by name (a new board, the classroom screen): only boards already in the account go there. */
export async function saveBoardWhereItLives(): Promise<{ saved: 'device' | 'account' | 'copy'; problem?: string }> {
  const { user, links } = useAccount.getState();
  if (user && boardState(useWhiteboardStore.getState().document, user, links) !== 'device') return saveBoard();
  await useWhiteboardStore.getState().saveCurrentDocument();
  return { saved: 'device' };
}

// ── The account's list ────────────────────────────────────────────────────

export async function listAccountBoards(): Promise<AccountBoards> {
  try {
    const result = await call<AccountBoards>('');
    useAccount.setState({ offline: false });
    return result;
  } catch (error) {
    if ((error as Error).message === 'BOARDS_OFFLINE') useAccount.setState({ offline: true });
    throw error;
  }
}

/** Opens a board from the account. Returns 'device' when this device holds newer work that was never sent. */
export async function openAccountBoard(board: Pick<AccountBoard, 'id' | 'version'>): Promise<'account' | 'device'> {
  const { user } = useAccount.getState();
  if (!user) throw new Error('BOARDS_SIGN_IN');
  const store = useWhiteboardStore.getState();
  if (store.isDirty && store.document.pages.some((page) => page.objects.length > 0)) await saveBoardWhereItLives();

  const here = await StorageService.loadDocument(board.id);
  const link = linkOf(user.id, board.id);
  if (here && link?.savedAt !== here.updatedAt) {
    if (link?.version === board.version) {
      useWhiteboardStore.getState().setDocument(here);
      return 'device';
    }
    await separateCopy(user.id, here);
  }
  const { title, version, package: pkg } = await call<{ title: string; version: number; package: string }>(`/${encodeURIComponent(board.id)}`);
  const doc = { ...await FileService.fromPortableJSON(pkg), id: board.id, title };
  // Kept here as well, so it still opens if the internet goes. Signing out removes it.
  await StorageService.saveDocument(doc);
  setLink(user.id, doc.id, { version, savedAt: doc.updatedAt });
  useWhiteboardStore.getState().setDocument(doc);
  return 'account';
}

export const renameAccountBoard = (id: string, title: string) => call(`/${encodeURIComponent(id)}/rename`, { method: 'POST', body: { title } });
export const restoreAccountBoard = (id: string) => call(`/${encodeURIComponent(id)}/restore`, { method: 'POST' });
export const eraseAccountBoard = (id: string) => call(`/${encodeURIComponent(id)}/erase`, { method: 'POST' });

/** Moves a board to Recently deleted. This device's copy goes too, unless it is open or holds newer work. */
export async function deleteAccountBoard(id: string): Promise<void> {
  const { user } = useAccount.getState();
  await call(`/${encodeURIComponent(id)}/delete`, { method: 'POST' });
  if (!user) return;
  const here = await StorageService.loadDocument(id);
  if (here && linkOf(user.id, id)?.savedAt === here.updatedAt && useWhiteboardStore.getState().document.id !== id) await StorageService.deleteDocument(id);
  setLink(user.id, id, null);
}

// ── Words ─────────────────────────────────────────────────────────────────

const MESSAGES: Record<string, string> = {
  connected: 'You are signed in to your boards.',
  BOARDS_OFFLINE: 'There is no internet right now.',
  BOARDS_UNAVAILABLE: 'Your account is not answering right now. Please try again in a few minutes.',
  BOARDS_SIGN_IN: 'Your sign-in has ended. Please sign in to your boards again.',
  BOARDS_NOT_ALLOWED: 'This account cannot keep boards. Please sign in with your own teacher account.',
  BOARDS_FULL: 'Your account is full. Delete boards you no longer need, then save again.',
  BOARD_TOO_LARGE: 'This board is larger than 25 MB. Remove or shorten videos and try again.',
  BOARD_INVALID: 'This board could not be read by your account.',
  BOARD_NOT_FOUND: 'This board is no longer in your account.',
  LMS_LINK_EXPIRED: 'Signing in took too long. Please try again.',
  LMS_LINK_INVALID: 'The sign-in could not be checked. Please try again. If it keeps failing, tell the administrator.',
  TRY_LATER: 'Too many tries at once. Please wait a minute.',
};
export const accountMessage = (code: string) => MESSAGES[code] || MESSAGES.BOARDS_UNAVAILABLE;

/** What the sign-in left in the address bar, removed so a reload does not repeat it. */
export function takeSignInResult(): string | null {
  const url = new URL(window.location.href);
  const result = url.searchParams.get('boards');
  if (!result) return null;
  url.searchParams.delete('boards');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  return /^[A-Za-z_]{1,40}$/.test(result) ? result : null;
}
