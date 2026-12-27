import type { SliceCreator, UiSlice } from '../types';

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const createUiSlice: SliceCreator<UiSlice> = (set, get) => ({
  isPageDrawerOpen: false,
  isExportModalOpen: false,
  isSavedDocsModalOpen: false,
  isKeyboardShortcutsOpen: false,
  isClearDialogOpen: false,
  isYouTubeDialogOpen: false,
  isWebAppDialogOpen: false,
  isDocTitleEditing: false,
  isPresenterMode: false,
  additiveSelection: false,
  isTeachingPanelOpen: false,
  isVersionHistoryModalOpen: false,
  isLibraryModalOpen: false,
  libraryInitialTab: 'templates',
  toastMessage: null,
  toastAction: null,

  activeOverlayTools: [],

  togglePageDrawer: () => set((state) => ({ isPageDrawerOpen: !state.isPageDrawerOpen })),
  setExportModalOpen: (isExportModalOpen) => set({ isExportModalOpen }),
  setSavedDocsModalOpen: (isSavedDocsModalOpen) => set({ isSavedDocsModalOpen }),
  setKeyboardShortcutsOpen: (open) => set({ isKeyboardShortcutsOpen: open }),
  setClearDialogOpen: (open) => set({ isClearDialogOpen: open }),
  setYouTubeDialogOpen: (open) => set({ isYouTubeDialogOpen: open }),
  setWebAppDialogOpen: (open) => set({ isWebAppDialogOpen: open }),
  setDocTitleEditing: (editing) => set({ isDocTitleEditing: editing }),
  setPresenterMode: (active) => set({ isPresenterMode: active }),
  setAdditiveSelection: (active) => {
    // The tool reads this off the engine, the same way it reads the space key.
    get().engine?.setAdditiveSelection(active);
    set({ additiveSelection: active });
  },
  setTeachingPanelOpen: (open) => set({ isTeachingPanelOpen: open }),
  setVersionHistoryModalOpen: (open) => set({ isVersionHistoryModalOpen: open }),
  setLibraryModalOpen: (open) => set({ isLibraryModalOpen: open }),
  openLibrary: (tab = 'templates') => set({ isLibraryModalOpen: true, libraryInitialTab: tab }),

  toggleOverlayTool: (toolId) => set((state) => {
    const isActive = state.activeOverlayTools.includes(toolId);
    return {
      activeOverlayTools: isActive
        ? state.activeOverlayTools.filter(id => id !== toolId)
        : [...state.activeOverlayTools, toolId]
    };
  }),

  showToast: (message, action) => {
    clearTimeout(toastTimer);
    set({ toastMessage: message, toastAction: action ?? null });
    // Long enough to read across a room, and to reach for an Undo.
    toastTimer = setTimeout(() => get().dismissToast(), action ? 8000 : 3500);
  },
  dismissToast: () => { clearTimeout(toastTimer); set({ toastMessage: null, toastAction: null }); },
});
