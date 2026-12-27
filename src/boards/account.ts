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
/**
 * The account version this device's copy came from, that copy's `updatedAt` and its
 * name there. `sent` holds saves that were never answered: they may have arrived.
 * `deleted` is set while the board is in Recently deleted.
 */
type Link = { version: number; savedAt: number; title?: string; sent?: number[]; deleted?: boolean };
type Links = Record<string, Link>;

const USER_KEY = 'jhw_boards_user';
/** When this person signed in here. Media added before then may belong to someone else. */
const SINCE_KEY = 'jhw_boards_since';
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
  return !link || link.deleted ? 'device' : link.savedAt === doc.updatedAt ? 'account' : 'waiting';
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
export async function loadAccount(justSignedIn = false): Promise<void> {
  const known = read<AccountUser | null>(USER_KEY, null);
  let session: { available: boolean; user: AccountUser | null; lmsSignOut?: string };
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
  if (session.user && known?.id !== session.user.id) write(SINCE_KEY, Date.now());
  write(USER_KEY, session.user);
  useAccount.setState({ available: true, user: session.user, offline: false });
  // On a shared screen the LMS and ERP must not stay open for the next person. The boards do not need them.
  if (justSignedIn && session.user && !session.user.ownDevice) await signOutOfLms(session.lmsSignOut);
}

async function signOutOfLms(url?: string): Promise<void> {
  if (url) await fetch(url, { mode: 'no-cors', credentials: 'include', signal: AbortSignal.timeout(8000) }).catch(() => undefined);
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
  // A save still on its way counts once it has arrived.
  await queue;
  const { user, links } = useAccount.getState();
  if (!user) return [];
  const { document: open, isDirty } = useWhiteboardStore.getState();
  const saved = (await StorageService.listDocuments()).filter((doc) => doc.id !== open.id && boardState(doc, user, links) === 'waiting');
  const state = boardState(open, user, links);
  const openWaiting = state === 'waiting' || (state === 'device' && isDirty && open.pages.some((page) => page.objects.length > 0));
  return openWaiting ? [open, ...saved] : saved;
}

export async function signOut(): Promise<void> {
  await queue;
  const { user } = useAccount.getState();
  const { lmsSignOut } = await call<{ lmsSignOut?: string }>('/sign-out', { method: 'POST' });
  // The LMS and ERP sign-ins in this browser would let the next person straight back in.
  await signOutOfLms(lmsSignOut);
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
  await StorageService.settled();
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
  await StorageService.forgetMediaOf(removed, read(SINCE_KEY, 0));
}

// ── Saving ────────────────────────────────────────────────────────────────

let queue: Promise<unknown> = Promise.resolve();
/** One upload at a time, so two taps on Save cannot disagree about the version. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work, work);
  queue = result.catch(() => undefined);
  return result;
}

async function upload(owner: number, doc: WhiteboardDocument): Promise<void> {
  let pkg: string;
  try { pkg = await FileService.toPortableJSON(doc); } catch { throw new Error('BOARD_MEDIA_MISSING'); }
  const link = linkOf(owner, doc.id) ?? { version: 0, savedAt: 0 };
  // Written down first. A save that does not arrive shows as waiting and signing out warns about
  // it; one whose answer is lost is recognised next time (see arrivedEarlier).
  const sent = [...(link.sent ?? []).filter((time) => time !== doc.updatedAt), doc.updatedAt].slice(-10);
  setLink(owner, doc.id, { ...link, sent });
  const { version, title } = await call<{ version: number; title?: string }>(`/${encodeURIComponent(doc.id)}`, {
    method: 'PUT',
    // The name in the account wins unless it was changed here: it may have been renamed on another device.
    body: { package: pkg, expectedVersion: link.version, keepTitle: link.title !== undefined && link.title === doc.title },
  });
  const name = title || doc.title;
  setLink(owner, doc.id, { version, savedAt: doc.updatedAt, title: name });
  if (name !== doc.title) await nameHere(doc.id, doc.title, name);
}

/** Shows a board's new name on this device. The board itself has not changed, so nothing needs saving. */
async function nameHere(id: string, from: string | null, title: string): Promise<void> {
  const saved = await StorageService.loadDocument(id);
  if (saved && (from === null || saved.title === from)) await StorageService.saveDocument({ ...saved, title });
  const { document: open } = useWhiteboardStore.getState();
  if (open.id !== id || (from !== null && open.title !== from)) return;
  const named = { ...open, title };
  useWhiteboardStore.setState({ document: named });
  await StorageService.saveAutosave(named);
}

/** After a refusal: is the account's version one this device sent, whose answer never came back? */
async function arrivedEarlier(owner: number, id: string, sent: number[]): Promise<boolean> {
  if (!sent.length) return false;
  let there: { title: string; version: number; package: string };
  try { there = await call(`/${encodeURIComponent(id)}`); } catch (error) {
    if ((error as Error).message === 'BOARD_NOT_FOUND') return false;
    throw error;
  }
  const { document, updatedAt, title } = JSON.parse(there.package);
  const savedAt = document?.updatedAt ?? updatedAt;
  if (!sent.includes(savedAt)) return false;
  // Its name as it was sent, so a name changed here since then still counts as changed.
  setLink(owner, id, { version: there.version, savedAt, title: document?.title ?? title });
  return true;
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

/** Puts a board that is saved on this device into the account. 'copy' when another device had changed or deleted it. */
export function addToAccount(doc: WhiteboardDocument): Promise<'account' | 'copy'> {
  return inTurn(async () => {
    const { user } = useAccount.getState();
    if (!user) throw new Error('BOARDS_SIGN_IN');
    const sent = linkOf(user.id, doc.id)?.sent ?? [];
    try {
      try {
        await upload(user.id, doc);
      } catch (error) {
        if ((error as Error).message !== 'BOARD_CONFLICT') throw error;
        if (!await arrivedEarlier(user.id, doc.id, sent)) {
          await upload(user.id, await separateCopy(user.id, doc));
          return 'copy';
        }
        await upload(user.id, doc);
      }
      useAccount.setState({ offline: false });
      return 'account';
    } catch (error) {
      if ((error as Error).message === 'BOARDS_OFFLINE') useAccount.setState({ offline: true });
      throw error;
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

/**
 * For saves nobody asked for by name (a new board, the classroom screen). Done once the
 * board is safe on this device. One that is already in the account follows there by
 * itself, so nobody waits for the internet, and a message appears only if that fails.
 */
export async function saveBoardWhereItLives(): Promise<void> {
  const { user, links } = useAccount.getState();
  const before = boardState(useWhiteboardStore.getState().document, user, links);
  const changed = useWhiteboardStore.getState().isDirty || before === 'waiting';
  const doc = await useWhiteboardStore.getState().saveCurrentDocument();
  if (before === 'device' || !changed) return;
  void addToAccount(doc).then(
    (result) => { if (result === 'copy') useWhiteboardStore.getState().showToast(COPY_MESSAGE); },
    (error) => useWhiteboardStore.getState().showToast(`"${doc.title}" is saved on this device only. ${accountMessage((error as Error).message)}`),
  );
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
  // The board being opened may be the one still on its way.
  if (store.document.id === board.id) await queue;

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
  setLink(user.id, doc.id, { version, savedAt: doc.updatedAt, title });
  useWhiteboardStore.getState().setDocument(doc);
  return 'account';
}

function changeLink(id: string, change: Partial<Link> | null): void {
  const { user } = useAccount.getState();
  const link = user && linkOf(user.id, id);
  if (link) setLink(user.id, id, change && { ...link, ...change });
}

export async function renameAccountBoard(id: string, title: string): Promise<void> {
  await call(`/${encodeURIComponent(id)}/rename`, { method: 'POST', body: { title } });
  await nameHere(id, null, title);
  changeLink(id, { title });
}

export async function restoreAccountBoard(id: string): Promise<void> {
  await call(`/${encodeURIComponent(id)}/restore`, { method: 'POST' });
  changeLink(id, { deleted: undefined });
}

export async function eraseAccountBoard(id: string): Promise<void> {
  await call(`/${encodeURIComponent(id)}/erase`, { method: 'POST' });
  changeLink(id, null);
}

/** Moves a board to Recently deleted. This device's copy goes too, unless it is open or holds newer work. */
export async function deleteAccountBoard(id: string): Promise<void> {
  const { user } = useAccount.getState();
  await call(`/${encodeURIComponent(id)}/delete`, { method: 'POST' });
  if (!user) return;
  const here = await StorageService.loadDocument(id);
  if (here && linkOf(user.id, id)?.savedAt === here.updatedAt && useWhiteboardStore.getState().document.id !== id) await StorageService.deleteDocument(id);
  // Kept, so the board is recognised if it is brought back.
  changeLink(id, { deleted: true });
}

// ── Words ─────────────────────────────────────────────────────────────────

const MESSAGES: Record<string, string> = {
  connected: 'You are signed in to your boards.',
  BOARDS_OFFLINE: 'There is no internet right now.',
  BOARDS_UNAVAILABLE: 'Your account is not answering right now. Please try again in a few minutes.',
  BOARDS_SIGN_IN: 'Your sign-in has ended. Please sign in to your boards again.',
  BOARDS_NOT_ALLOWED: 'This account cannot keep boards. Please sign in with your own teacher account.',
  BOARDS_FULL: 'Your account is full. Delete boards you no longer need, then save again.',
  BOARD_MEDIA_MISSING: 'A picture, sound or video on this board can no longer be read. Remove it from the board, then save again.',
  BOARD_TOO_LARGE: 'This board is larger than 25 MB. Remove or shorten videos and try again.',
  BOARD_INVALID: 'This board could not be read by your account.',
  BOARD_NOT_FOUND: 'This board is no longer in your account.',
  LMS_LINK_EXPIRED: 'Signing in took too long. Please try again.',
  LMS_LINK_INVALID: 'The sign-in could not be checked. Please try again. If it keeps failing, tell the administrator.',
  TRY_LATER: 'Too many tries at once. Please wait a minute.',
};
export const COPY_MESSAGE = 'This board was changed or deleted on another device, so the version from this device is saved in your account as a copy.';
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
