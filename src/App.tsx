import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ClassroomWorkspace } from './classroom/ClassroomWorkspace';
import './whiteboard.css';
import {
  WhiteboardCanvas,
  HeaderBar,
  BottomDock,
  ChildFriendlyToolbar,
  PageDrawer,
  ExportModal,
  SavedDocumentsModal,
  VersionHistoryModal,
  LibraryModal,
  KeyboardShortcutsModal,
  ClearConfirmModal,
  YouTubeDialog,
  WebAppDialog,
  HandwritingRecognitionModal,
  PdfImportModal,
  PresenterToolbar,
  PenNameToast,
  GlobalToast,
  InputSettingsModal,
  AssessmentModal,
  StudentResponseView,
} from './components';
import { ArtStudio } from './art/ArtStudio';
import { TeachingToolsPanel, TeachingToolsOverlay, initializeTeachingTools } from './teaching-tools';
import { useWhiteboardStore } from './store';
import { StorageService } from './services';
import { ResponsiveLayoutManager } from './core/responsive';
import { lmsModeFromLocation } from './lms/bridge';
import { startRemoteNavigation } from './input/remoteNavigation';
import { accountMessage, loadAccount, saveBoardWhereItLives, takeSignInResult } from './boards/account';

const LmsWhiteboard = lazy(() => import('./lms/LmsWhiteboard'));
const Admissions = lazy(() => import('./admissions/Admissions'));

const WhiteboardApp: React.FC = () => {
  const [classroomMode, setClassroomMode] = useState(() => {
    try { return localStorage.getItem('jhw_workspace_mode') !== 'whiteboard'; } catch { return true; }
  });
  const switchWorkspace = (classroom: boolean) => {
    setClassroomMode(classroom);
    try { localStorage.setItem('jhw_workspace_mode', classroom ? 'classroom' : 'whiteboard'); } catch { /* The workspace can still be used without preferences. */ }
  };
  const { setDocument, isDirty, isPresenterMode, setPresenterMode, childFriendlyMode, setResponsiveState, showToast, artOpen } = useWhiteboardStore();

  useEffect(() => {
    const openClassroom = async () => {
      try {
        await saveBoardWhereItLives();
        await StorageService.saveAutosave(useWhiteboardStore.getState().document);
        switchWorkspace(true);
      } catch {
        useWhiteboardStore.getState().showToast('Could not save your board. Please try again before switching.');
      }
    };
    window.addEventListener('jhw-open-classroom', openClassroom);
    return () => window.removeEventListener('jhw-open-classroom', openClassroom);
  }, []);

  useEffect(() => {
    initializeTeachingTools();
    
    // Initialize and subscribe to ResponsiveLayoutManager
    const manager = ResponsiveLayoutManager.getInstance();
    const unsubscribe = manager.subscribe((state) => {
      setResponsiveState(state);
    });
    
    return unsubscribe;
  }, [setResponsiveState]);

  // Restore autosaved session on startup if present
  useEffect(() => {
    const loadSession = async () => {
      try {
        const autosave = await StorageService.loadAutosave();
        if (autosave && autosave.pages && autosave.pages.length > 0) {
          setDocument(autosave);
        } else {
          const recovery = await StorageService.loadLatestRecoveryCheckpoint();
          if (recovery) {
            setDocument(recovery.document);
            showToast('Recovered the latest available checkpoint');
          } else {
            await StorageService.collectUnusedMedia();
          }
        }
      } catch (err) {
        console.warn('Could not restore autosave:', err);
      }
    };

    const signIn = takeSignInResult();
    if (signIn) switchWorkspace(false);
    // After the open board is back on screen: a sign-in that ended may have to take it off again.
    void loadSession().then(() => loadAccount(signIn === 'connected')).then(() => {
      if (!signIn) return;
      useWhiteboardStore.getState().setSavedDocsModalOpen(true);
      showToast(accountMessage(signIn));
    });
  }, [setDocument, showToast]);

  // Protect against accidental tab closure with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Handle exiting fullscreen via ESC key or other browser means
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setPresenterMode(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [setPresenterMode]);

  // Arrow keys or a TV remote move between the board's buttons.
  useEffect(() => {
    if (classroomMode) return;
    return startRemoteNavigation(() => {
      const state = useWhiteboardStore.getState();
      return state.isPresenterMode || !!state.editingText || (state.selectedIds.length > 0 && document.activeElement?.closest('button, a') === null);
    });
  }, [classroomMode]);

  if (classroomMode) return <ClassroomWorkspace onWhiteboard={() => { useWhiteboardStore.getState().closeArtStudio(); switchWorkspace(false); }}
    onArtStudio={() => { switchWorkspace(false); useWhiteboardStore.getState().openArtStudio(); }} />;

  return (
    <div className="wb-workspace relative w-screen h-screen overflow-hidden bg-slate-950 flex flex-col select-none touch-none">
      {/* Top Application Header */}
      {!isPresenterMode && <HeaderBar />}

      {/* Main Canvas Workspace */}
      <main className={`relative flex-1 w-full h-full ${!isPresenterMode ? 'wb-canvas-shell' : ''}`}>
        <WhiteboardCanvas />

        {/* Floating Controls Layer */}
        {!isPresenterMode ? (
          <>
            {artOpen ? (
              <ArtStudio />
            ) : childFriendlyMode ? (
              <ChildFriendlyToolbar />
            ) : (
              <BottomDock />
            )}
            <PenNameToast />
            <PageDrawer />
          </>
        ) : (
          <PresenterToolbar />
        )}

        {/* Modals & Dialogs */}
        <div className="wb-ui wb-modals">
        <ExportModal />
        <SavedDocumentsModal />
        <VersionHistoryModal />
        <LibraryModal />
        <KeyboardShortcutsModal />
        <ClearConfirmModal />
        <YouTubeDialog />
        <WebAppDialog />
        <HandwritingRecognitionModal />
        <PdfImportModal />
        <InputSettingsModal />
        <AssessmentModal />
        </div>
        <TeachingToolsPanel />
        <TeachingToolsOverlay />
        <GlobalToast />
      </main>
    </div>
  );
};

const lmsMode = lmsModeFromLocation();
// Before anything autosaves: a lesson board opened from Jaihind LMS (in its frame,
// or from the classroom's Lessons panel) must not replace this device's own
// autosave or recovery history.
if (lmsMode) StorageService.isolateSession('lms');

export const App: React.FC = () => {
  if (lmsMode) return <Suspense fallback={null}><LmsWhiteboard mode={lmsMode} /></Suspense>;
  if (new URLSearchParams(window.location.search).get('experience') === 'admissions') return <Suspense fallback={<p style={{padding:40,color:'#244e40'}}>Opening your Jaihind journey…</p>}><Admissions /></Suspense>;
  const joinCode = new URLSearchParams(window.location.search).get('join')?.trim().toUpperCase();
  return joinCode ? <StudentResponseView code={joinCode} /> : <WhiteboardApp />;
};

export default App;
