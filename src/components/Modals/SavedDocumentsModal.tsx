import React, { useCallback, useEffect, useState } from 'react';
import { CloudUpload, FileText, FolderOpen, LogOut, Pencil, RotateCcw, Trash2, Upload, UserRound, X } from 'lucide-react';
import { WhiteboardDocument } from '../../types';
import { StorageService, FileService } from '../../services';
import { useWhiteboardStore } from '../../store';
import {
  accountMessage, addToAccount, COPY_MESSAGE, boardsNotInAccount, boardState, deleteAccountBoard, eraseAccountBoard, listAccountBoards,
  openAccountBoard, renameAccountBoard, restoreAccountBoard, saveBoardWhereItLives, signIn, signOut, useAccount,
  type AccountBoard, type AccountBoards,
} from '../../boards/account';

const when = (time: number) => new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const pageCount = (count: number) => `${count} ${count === 1 ? 'page' : 'pages'}`;
const megabytes = (bytes: number) => `${bytes > 0 ? Math.max(1, Math.round(bytes / 1048576)) : 0} MB`;
const codeOf = (error: unknown) => (error instanceof Error ? error.message : '');

/** `forLesson`: choosing a board for an LMS lesson. The open lesson belongs to the LMS and is never saved here. */
export const SavedDocumentsModal: React.FC<{ forLesson?: boolean }> = ({ forLesson = false }) => {
  const isOpen = useWhiteboardStore((state) => state.isSavedDocsModalOpen);
  // Mounted fresh each time, so it never shows the last visit's list or question.
  return isOpen ? <MyBoards forLesson={forLesson} /> : null;
};

const MyBoards: React.FC<{ forLesson: boolean }> = ({ forLesson }) => {
  const { setSavedDocsModalOpen, setDocument, showToast } = useWhiteboardStore();
  const { available, user, offline, links } = useAccount();
  const [tab, setTab] = useState<'account' | 'device'>(user ? 'account' : 'device');
  const [documents, setDocuments] = useState<WhiteboardDocument[] | null>(null);
  const [account, setAccount] = useState<AccountBoards | null>(null);
  const [problem, setProblem] = useState('');
  /** The board or button being worked on, so it can say so and the rest can wait. */
  const [busy, setBusy] = useState('');
  const [ownDevice, setOwnDevice] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [asking, setAsking] = useState<{ kind: 'erase' | 'delete-device'; id: string; title: string } | { kind: 'sign-out'; waiting: WhiteboardDocument[] } | null>(null);
  const userId = user?.id;
  const close = () => setSavedDocsModalOpen(false);

  const loadDevice = useCallback(async () => {
    const list = await StorageService.listDocuments();
    setDocuments(list.sort((a, b) => b.updatedAt - a.updatedAt));
  }, []);
  const loadAccountBoards = useCallback(async () => {
    try {
      setAccount(await listAccountBoards());
      setProblem('');
    } catch (error) {
      setProblem(accountMessage(codeOf(error)));
    }
  }, []);

  useEffect(() => {
    void loadDevice();
    setAccount(null);
    setTab(userId ? 'account' : 'device');
    if (userId) void loadAccountBoards();
  }, [userId, loadDevice, loadAccountBoards]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setSavedDocsModalOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setSavedDocsModalOpen]);

  const run = async (name: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    setProblem('');
    try { await work(); } catch (error) { setProblem(accountMessage(codeOf(error))); } finally { setBusy(''); }
  };

  const openFromAccount = (board: AccountBoard) => run(board.id, async () => {
    const from = await openAccountBoard(board);
    close();
    if (from === 'device') showToast('This device had newer work on this board, so that is open. Tap Save to put it in your account.');
  });
  const openFromDevice = (doc: WhiteboardDocument) => run(doc.id, async () => {
    if (forLesson) { setDocument(doc); close(); return; }
    const { isDirty, document: open } = useWhiteboardStore.getState();
    if (isDirty && open.id !== doc.id && open.pages.some((page) => page.objects.length > 0)) await saveBoardWhereItLives();
    setDocument(open.id === doc.id && isDirty ? open : doc);
    close();
  });
  const add = (doc: WhiteboardDocument) => run(doc.id, async () => {
    try {
      const result = await addToAccount(doc);
      showToast(result === 'copy' ? COPY_MESSAGE : `"${doc.title}" is in your account.`);
    } finally { await Promise.all([loadDevice(), loadAccountBoards()]); }
  });
  const rename = () => renaming && run(renaming.id, async () => {
    const title = renaming.title.trim();
    if (title) {
      await renameAccountBoard(renaming.id, title);
      await loadAccountBoards();
    }
    setRenaming(null);
  });
  const remove = (board: AccountBoard) => run(board.id, async () => {
    await deleteAccountBoard(board.id);
    await Promise.all([loadDevice(), loadAccountBoards()]);
    showToast(`"${board.title}" is in Recently deleted.`, {
      label: 'Undo',
      run: () => void restoreAccountBoard(board.id).then(loadAccountBoards).catch((error) => showToast(accountMessage(codeOf(error)))),
    });
  });
  const removeFromDevice = (id: string) => run(id, async () => {
    await StorageService.deleteDocument(id);
    setAsking(null);
    await loadDevice();
  });
  const startSignIn = () => run('sign-in', () => signIn(ownDevice));
  const leave = async () => { await signOut(); setAsking(null); showToast('You are signed out of your boards.'); };
  const askSignOut = () => run('sign-out', async () => {
    const waiting = await boardsNotInAccount();
    if (waiting.length) setAsking({ kind: 'sign-out', waiting }); else await leave();
  });
  const saveThenSignOut = () => run('sign-out', async () => {
    const waiting = await boardsNotInAccount();
    const open = useWhiteboardStore.getState();
    for (const doc of waiting) await addToAccount(doc.id === open.document.id ? await open.saveCurrentDocument() : doc);
    await leave();
  });

  const importFile = async () => {
    try {
      const imported = await FileService.importFromJHW();
      await StorageService.saveDocument(imported);
      setDocument(imported);
      close();
    } catch (error) {
      if (!/cancel|no file/i.test(codeOf(error))) setProblem('That file could not be opened. Choose a .jhw board file.');
    }
  };

  // A board that is safely in the account is listed there; the device list is for the rest.
  const onDevice = documents?.filter((doc) => boardState(doc, user, links) !== 'account' || offline) ?? null;
  const waitingIds = new Set(documents?.filter((doc) => boardState(doc, user, links) === 'waiting').map((doc) => doc.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md select-none">
      <div role="dialog" aria-modal="true" aria-label="My boards" className="wb-boards">
        <header>
          <FolderOpen aria-hidden />
          <h2>My boards</h2>
          <button type="button" aria-label="Close my boards" onClick={close}><X /></button>
        </header>

        {asking ? (
          <section className="wb-boards-ask" role="alertdialog" aria-label="Please confirm">
            {asking.kind === 'sign-out' ? <>
              <h3>{asking.waiting.length === 1 ? 'One board is not in your account yet' : `${asking.waiting.length} boards are not in your account yet`}</h3>
              <p>{asking.waiting.map((doc) => doc.title).slice(0, 5).join(', ')}{asking.waiting.length > 5 ? '…' : ''}. If you leave {asking.waiting.length === 1 ? 'it' : 'them'} on this device, anyone using it can open {asking.waiting.length === 1 ? 'it' : 'them'}.</p>
              <button type="button" className="is-main" disabled={!!busy} onClick={saveThenSignOut}>{busy ? 'Saving…' : 'Save to my account and sign out'}</button>
              <button type="button" disabled={!!busy} onClick={() => run('sign-out', leave)}>Leave on this device and sign out</button>
            </> : <>
              <h3>Delete "{asking.title}" for good?</h3>
              <p>{asking.kind === 'erase' ? 'It will be removed from your account on every device.' : 'It is only on this device.'} You cannot get it back.</p>
              <button type="button" className="is-danger" disabled={!!busy} onClick={() => asking.kind === 'erase'
                ? run(asking.id, async () => { await eraseAccountBoard(asking.id); setAsking(null); await loadAccountBoards(); })
                : removeFromDevice(asking.id)}>Delete for good</button>
            </>}
            <button type="button" disabled={!!busy} onClick={() => setAsking(null)}>Cancel</button>
            {problem && <p role="alert" className="wb-boards-problem">{problem}</p>}
          </section>
        ) : <>
          {available && !user && (
            <section className="wb-boards-sign-in">
              <div><strong>Open your boards on any device</strong><p>Sign in with your school account. Then Save keeps your boards there.</p>
                <label><input type="checkbox" checked={ownDevice} onChange={(event) => setOwnDevice(event.target.checked)} />This is my own device. Keep me signed in for 30 days.</label></div>
              <button type="button" className="is-main" disabled={!!busy} onClick={startSignIn}>{busy === 'sign-in' ? 'Opening…' : 'Sign in'}</button>
            </section>
          )}
          {user && <>
            <section className="wb-boards-user">
              <UserRound aria-hidden /><strong>{user.name}</strong>
              {account && <small>{megabytes(account.used)} of {megabytes(account.allowance)} used</small>}
              <button type="button" disabled={!!busy} onClick={askSignOut}><LogOut aria-hidden />{busy === 'sign-out' ? 'Signing out…' : 'Sign out'}</button>
            </section>
            <div className="wb-boards-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'account'} onClick={() => setTab('account')}>My account</button>
              <button type="button" role="tab" aria-selected={tab === 'device'} onClick={() => setTab('device')}>This device{onDevice?.length ? ` (${onDevice.length})` : ''}</button>
            </div>
          </>}
          {problem && <p role="alert" className="wb-boards-problem">{problem}{user && offline && ' Boards on this device still open, and Save keeps your work here.'}</p>}

          <div className="wb-boards-list">
            {user && tab === 'account' ? <>
              {!account && !problem && <p className="wb-boards-empty">Loading your boards…</p>}
              {!account && problem && <button type="button" className="wb-boards-wide" onClick={() => run('list', loadAccountBoards)}>Try again</button>}
              {account?.boards.length === 0 && <p className="wb-boards-empty">No boards in your account yet. Tap Save at the top of a board to put it here.</p>}
              {account?.boards.map((board) => (
                <div key={board.id} className="wb-boards-row" aria-busy={busy === board.id}>
                  {renaming?.id === board.id ? (
                    <form onSubmit={(event) => { event.preventDefault(); void rename(); }}>
                      <input aria-label="Board name" autoFocus maxLength={100} value={renaming.title} onChange={(event) => setRenaming({ id: board.id, title: event.target.value })}
                        onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setRenaming(null); } }} />
                      <button type="submit" className="is-main" disabled={!!busy}>Save name</button>
                    </form>
                  ) : <>
                    <button type="button" className="wb-boards-open" disabled={!!busy} onClick={() => openFromAccount(board)}>
                      <FileText aria-hidden /><span><b>{board.title}</b><small>{busy === board.id ? 'Please wait…' : `${pageCount(board.pages)} · ${when(board.updatedAt)}${waitingIds.has(board.id) ? ' · newer work on this device' : ''}`}</small></span>
                    </button>
                    <button type="button" aria-label={`Rename ${board.title}`} title="Rename" disabled={!!busy} onClick={() => setRenaming({ id: board.id, title: board.title })}><Pencil /></button>
                    <button type="button" aria-label={`Delete ${board.title}`} title="Delete" disabled={!!busy} onClick={() => remove(board)}><Trash2 /></button>
                  </>}
                </div>
              ))}
              {!!account?.deleted.length && (
                <details><summary>Recently deleted ({account.deleted.length})</summary>
                  <p>Boards stay here for 30 days.</p>
                  {account.deleted.map((board) => (
                    <div key={board.id} className="wb-boards-row is-deleted">
                      <span className="wb-boards-open"><FileText aria-hidden /><span><b>{board.title}</b><small>Deleted {when(board.deletedAt ?? 0)}</small></span></span>
                      <button type="button" className="has-text" aria-label={`Restore ${board.title}`} disabled={!!busy} onClick={() => run(board.id, async () => { await restoreAccountBoard(board.id); await loadAccountBoards(); })}><RotateCcw aria-hidden />Restore</button>
                      <button type="button" aria-label={`Delete ${board.title} for good`} title="Delete for good" disabled={!!busy} onClick={() => setAsking({ kind: 'erase', id: board.id, title: board.title })}><Trash2 /></button>
                    </div>
                  ))}
                </details>
              )}
            </> : <>
              {!onDevice && <p className="wb-boards-empty">Loading saved boards…</p>}
              {onDevice?.length === 0 && <p className="wb-boards-empty">{user ? 'Nothing is only on this device.' : 'No saved boards yet. Tap Save at the top of a board to keep it here.'}</p>}
              {onDevice?.map((doc) => (
                <div key={doc.id} className="wb-boards-row" aria-busy={busy === doc.id}>
                  <button type="button" className="wb-boards-open" disabled={!!busy} onClick={() => openFromDevice(doc)}>
                    <FileText aria-hidden /><span><b>{doc.title}</b><small>{pageCount(doc.pages.length)} · {when(doc.updatedAt)}{waitingIds.has(doc.id) ? ' · not in your account yet' : ''}</small></span>
                  </button>
                  {user && boardState(doc, user, links) !== 'account' && <button type="button" className="has-text" aria-label={`Add ${doc.title} to my account`} disabled={!!busy} onClick={() => add(doc)}><CloudUpload aria-hidden />{busy === doc.id ? 'Adding…' : 'Add to my account'}</button>}
                  <button type="button" aria-label={`Delete ${doc.title} from this device`} title="Delete" disabled={!!busy} onClick={() => setAsking({ kind: 'delete-device', id: doc.id, title: doc.title })}><Trash2 /></button>
                </div>
              ))}
              <button type="button" className="wb-boards-wide" onClick={importFile}><Upload aria-hidden />Open a board file (.jhw)</button>
            </>}
          </div>
        </>}
      </div>
    </div>
  );
};
