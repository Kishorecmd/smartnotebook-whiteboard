import type { StateCreator } from 'zustand';
import {
  WhiteboardDocument,
  WhiteboardPage,
  ToolType,
  ToolSettings,
  CanvasBackgroundType,
  HistoryState,
  ViewportTransform,
  WhiteboardObject,
  TextEditRequest,
  Point,
  TextAlign,
  ImageObject,
  RecoveryCheckpoint,
  ArtLayer,
  EraserMode,
} from '../types';
import type { WhiteboardEngine } from '../engine';
import { StylePatch } from '../engine/commands/ChangeStyleCommand';
import { ReorderAction } from '../engine/commands/ReorderObjectsCommand';
import { HandwritingRecognitionResult } from '../services/HandwritingRecognitionService';
import { ResponsiveState } from '../core/responsive';

export interface CommitTextEditParams {
  id?: string;
  text: string;
  worldPoint: Point;
  fontSize: number;
  fontFamily: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  underline?: boolean;
  textAlign?: TextAlign;
  color: string;
  backgroundColor?: string;
  rotation?: number;
}

export interface ApplyHandwritingParams {
  text: string;
  fontSize: number;
  fontFamily: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  underline?: boolean;
  textAlign?: TextAlign;
  color: string;
  replace: boolean;
}

/** Engine reference (bridge) plus the state the engine pushes back into the store. */
export interface EngineSlice {
  engine: WhiteboardEngine | null;
  viewport: ViewportTransform;
  history: HistoryState;

  setEngine: (engine: WhiteboardEngine | null) => void;
  setViewport: (vp: ViewportTransform) => void;
  setHistoryState: (history: HistoryState) => void;

  // Quick Undo / Redo / Clear / Zoom dispatch to Engine
  undo: () => void;
  redo: () => void;
  clearActivePage: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  zoomToFit: () => void;
}

export interface DocumentSlice {
  document: WhiteboardDocument;
  activePageIndex: number;
  isDirty: boolean;

  setDocument: (doc: WhiteboardDocument) => void;
  setDocumentTitle: (title: string) => void;
  newDocument: () => void;
  /** Saves the open board to My boards on this device, and returns what was saved. */
  saveCurrentDocument: () => Promise<WhiteboardDocument>;
  loadDocumentById: (id: string) => Promise<void>;
  loadDocumentFromObject: (doc: WhiteboardDocument) => void;
  deleteDocumentById: (id: string) => Promise<void>;
  createRecoveryCheckpoint: () => Promise<boolean>;
  restoreRecoveryCheckpoint: (checkpoint: RecoveryCheckpoint) => Promise<void>;
  startDocumentFromTemplate: (doc: WhiteboardDocument) => void;
}

/** Page management. Operates on `document.pages` from DocumentSlice. */
export interface PageSlice {
  setActivePageIndex: (index: number) => void;
  addPage: (background?: string, backgroundType?: CanvasBackgroundType) => void;
  deletePage: (pageId: string) => void;
  /** Puts a page back where it was, for undoing a delete. */
  restorePage: (page: WhiteboardPage, index: number) => void;
  duplicatePage: (pageId: string) => void;
  renamePage: (pageId: string, newTitle: string) => void;
  reorderPages: (fromIndex: number, toIndex: number) => void;
  updateActivePageBackground: (color: string, type: CanvasBackgroundType) => void;
  setPageObjects: (pageIndex: number, objects: WhiteboardObject[]) => void;
}

/** Per-pen tweaks, remembered so each pen keeps the size it was last used at. */
export type PenOverrides = Record<string, { size?: number; opacity?: number; color?: string }>;

export interface ToolSlice {
  toolSettings: ToolSettings;
  /** Set briefly when a pen is chosen, so the UI can flash its name. */
  lastSelectedPenName: string | null;
  penOverrides: PenOverrides;

  setTool: (tool: ToolType) => void;
  updateToolSettings: (settings: Partial<ToolSettings>) => void;

  setActivePen: (penId: string) => void;
  /**
   * Activates the remembered pen without opening the selector. Deliberately not
   * named useLastPen: a `use` prefix marks a React Hook and trips rules-of-hooks.
   */
  activateLastPen: () => void;
  setPenSize: (size: number) => void;
  setPenOpacity: (opacity: number) => void;
  setPenColor: (color: string) => void;
  clearLastSelectedPenName: () => void;
}

/** User preferences that persist to localStorage. */
export interface PreferencesSlice {
  coloringMode: boolean;
  childFriendlyMode: boolean;
  recentColors: string[];
  favoriteColors: string[];
  favoriteTools: string[];
  recentTools: string[];

  setColoringMode: (enabled: boolean) => void;
  setChildFriendlyMode: (enabled: boolean) => void;
  addRecentColor: (color: string) => void;
  addFavoriteColor: (color: string) => void;
  removeFavoriteColor: (color: string) => void;
  toggleFavoriteTool: (toolId: string) => void;
  addRecentTool: (toolId: string) => void;
}

export interface SelectionSlice {
  selectedIds: string[];
  editingText: TextEditRequest | null;

  setSelectedIds: (ids: string[]) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  reorderSelected: (action: ReorderAction) => void;
  applySelectedStyle: (patch: StylePatch) => void;

  // In-place text editing
  startTextEditing: (req: TextEditRequest | null) => void;
  commitTextEdit: (params: CommitTextEditParams) => void;
  cancelTextEdit: () => void;
}

/** Gemini Vision is the default; Tesseract is the lightweight local fallback. */
export type RecognitionEngine = 'gemini' | 'tesseract';

export interface HandwritingSlice {
  isHandwritingModalOpen: boolean;
  isRecognizingHandwriting: boolean;
  handwritingProgress: number;
  handwritingStatus: string;
  handwritingResult: HandwritingRecognitionResult | null;
  recognitionEngine: RecognitionEngine;
  recognitionError: string | null;

  setHandwritingModalOpen: (open: boolean) => void;
  setRecognitionEngine: (engine: RecognitionEngine) => void;
  recognizeHandwritingForSelected: () => Promise<void>;
  applyHandwritingRecognition: (params: ApplyHandwritingParams) => void;
}

export interface PdfSlice {
  isPdfImportModalOpen: boolean;
  pendingPdfImages: ImageObject[];

  setPdfImportModalOpen: (open: boolean, images?: ImageObject[]) => void;
  importPdfAsSlides: () => void;
  importPdfToCanvas: () => void;
}

/** A button on a message, such as Undo. */
export interface ToastAction { label: string; run: () => void }

/** Modals, panels and other transient UI flags. */
export interface UiSlice {
  isPageDrawerOpen: boolean;
  isExportModalOpen: boolean;
  isSavedDocsModalOpen: boolean;
  isKeyboardShortcutsOpen: boolean;
  isClearDialogOpen: boolean;
  isYouTubeDialogOpen: boolean;
  isWebAppDialogOpen: boolean;
  isDocTitleEditing: boolean;
  isPresenterMode: boolean;
  additiveSelection: boolean;
  isTeachingPanelOpen: boolean;
  isVersionHistoryModalOpen: boolean;
  isLibraryModalOpen: boolean;
  libraryInitialTab: 'templates' | 'content' | 'assets';
  toastMessage: string | null;
  toastAction: ToastAction | null;

  // Active Teaching Overlay Tools (e.g. Timer, Calculator)
  activeOverlayTools: string[];

  togglePageDrawer: () => void;
  setExportModalOpen: (open: boolean) => void;
  setSavedDocsModalOpen: (open: boolean) => void;
  setKeyboardShortcutsOpen: (open: boolean) => void;
  setClearDialogOpen: (open: boolean) => void;
  setYouTubeDialogOpen: (open: boolean) => void;
  setWebAppDialogOpen: (open: boolean) => void;
  setDocTitleEditing: (editing: boolean) => void;
  setPresenterMode: (enabled: boolean) => void;
  setAdditiveSelection: (enabled: boolean) => void;
  setTeachingPanelOpen: (open: boolean) => void;
  setVersionHistoryModalOpen: (open: boolean) => void;
  setLibraryModalOpen: (open: boolean) => void;
  openLibrary: (tab?: 'templates' | 'content' | 'assets') => void;
  toggleOverlayTool: (toolId: string) => void;
  showToast: (message: string, action?: ToastAction) => void;
  dismissToast: () => void;
}

export type ArtTool = 'pencil' | 'crayon' | 'brush' | 'fill' | 'eraser' | 'shape' | 'eyedropper' | 'select';
export type SizedArtTool = 'pencil' | 'crayon' | 'brush' | 'eraser' | 'shape';

export type PencilKind = 'pencil' | 'charcoal';
export type BrushKind = 'brush' | 'watercolour' | 'spray' | 'grass' | 'flowers' | 'stars' | 'leaves' | 'smudge';
export type ArtEraserMode = EraserMode | 'soft';

/** What Art Studio remembers on this device. */
export interface ArtPreferences {
  /** The pencil and shapes draw in one colour; crayon, brush and paint bucket share another. */
  line: string;
  paint: string;
  sizes: Record<SizedArtTool, number>;
  pencilKind: PencilKind;
  brushKind: BrushKind;
  eraserMode: ArtEraserMode;
  recent: string[];
}

export interface ArtSlice {
  artOpen: boolean;
  artPreferences: ArtPreferences;
  /** The tool to go back to once a colour has been picked from the page. */
  artReturnTool: ArtTool;
  openArtStudio: () => void;
  closeArtStudio: () => void;
  chooseArtTool: (tool: ArtTool) => void;
  setArtColour: (colour: string) => void;
  /** A colour taken from the page or a picture: use it and go back to the tool in hand. */
  takeArtColour: (colour: string) => void;
  setArtSize: (size: number) => void;
  setArtKind: (kind: { pencil?: PencilKind; brush?: BrushKind }) => void;
  /** Mirror drawing, steps and drawing together, which last until the page is turned. */
  setArtOptions: (options: Partial<NonNullable<ToolSettings['art']>>) => void;
  setArtEraser: (eraser: { mode?: ArtEraserMode; target?: 'all' | ArtLayer }) => void;
  setArtLayer: (layer: ArtLayer) => void;
}

export interface ResponsiveSlice {
  responsiveState: ResponsiveState;
  setResponsiveState: (state: ResponsiveState) => void;
}

export type WhiteboardStoreState = EngineSlice &
  DocumentSlice &
  PageSlice &
  ToolSlice &
  PreferencesSlice &
  SelectionSlice &
  HandwritingSlice &
  PdfSlice &
  UiSlice &
  ArtSlice &
  ResponsiveSlice;

/**
 * Every slice is created against the full store type, so a slice can read or
 * write another slice's state through `get()` / `set()` exactly as it could
 * when the store was a single object.
 */
export type SliceCreator<T> = StateCreator<WhiteboardStoreState, [], [], T>;
