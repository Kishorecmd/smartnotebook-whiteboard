import React, { useState, useRef, useEffect } from 'react';
import {
  FilePlus,
  FolderOpen,
  Download,
  HelpCircle,
  Check,
  Edit2,
  Image as ImageIcon,
  Play,
  Smile,
  Menu,
  FileUp,
  type LucideIcon,
  ExternalLink,
  Cloud,
  CloudUpload,
  RefreshCw,
  History,
  LibraryBig,
  Settings2,
  ClipboardCheck,
  LayoutDashboard,
  Palette,
} from 'lucide-react';
import { useWhiteboardStore } from '../../store';
import { FileImportService, FileService } from '../../services';
import { visibleWorldBox } from '../../utils';
import { Point } from '../../types';
import { boardState, COPY_MESSAGE, saveBoard, saveBoardWhereItLives, useAccount } from '../../boards/account';
import { LayoutMode, loadUiSize, ResponsiveLayoutManager, UI_SIZES, type UiSize } from '../../core/responsive';


const inkColours = [['Black','#0f172a'],['Blue','#2563eb'],['Red','#dc2626'],['Green','#00835d'],['Violet','#7c3aed']] as const;

function QuickInk() {
  const settings = useWhiteboardStore(s => s.toolSettings);
  const setPenColor = useWhiteboardStore(s => s.setPenColor);
  const addRecentColor = useWhiteboardStore(s => s.addRecentColor);
  if (settings.tool !== 'pen') return null;
  const ink = settings.penColorOverride || settings.color;
  return <div className="wb-quick-ink" role="group" aria-label="Quick pen colours">
    {inkColours.map(([name, value]) => <button key={name} type="button" aria-label={name + ' ink'}
      title={name + ' ink'} aria-pressed={ink.toLowerCase() === value}
      onClick={() => {setPenColor(value); addRecentColor(value);}}>
      <span style={{backgroundColor:value}}>{ink.toLowerCase() === value && <Check size={16} strokeWidth={3}/>}</span>
    </button>)}
  </div>;
}

export const HeaderBar: React.FC = () => {
  const {
    document: doc,
    isDirty,
    setDocumentTitle,
    newDocument,
    loadDocumentFromObject,
    setExportModalOpen,
    setSavedDocsModalOpen,
    setVersionHistoryModalOpen,
    openLibrary,
    setKeyboardShortcutsOpen,
    setPresenterMode,
    setPdfImportModalOpen,
    engine,
    childFriendlyMode,
    setChildFriendlyMode,
    showToast,
    responsiveState,
    artOpen,
    openArtStudio,
    closeArtStudio,
  } = useWhiteboardStore();
  const { user, links } = useAccount();
  const inAccount = boardState(doc, user, links) === 'account';
  const [uiSize, setUiSizeState] = useState<UiSize>(loadUiSize);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(doc.title);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isDirty) setSaveStatus('unsaved');
    else setSaveStatus('saved');
  }, [isDirty]);

  useEffect(() => {
    const handleClickOutside = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsMoreMenuOpen(false); };
    document.addEventListener('pointerdown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('pointerdown', handleClickOutside); document.removeEventListener('keydown', handleKey); };
  }, []);

  const handleSaveTitle = () => {
    if (titleInput.trim()) {
      setDocumentTitle(titleInput.trim());
    } else {
      setTitleInput(doc.title);
    }
    setIsEditingTitle(false);
  };

  const handleSave = async () => {
    setSaveStatus('saving');
    try {
      const { saved, problem } = await saveBoard();
      setSaveStatus(useWhiteboardStore.getState().isDirty ? 'unsaved' : 'saved');
      if (problem) showToast(`Saved on this device only. ${problem}`);
      else if (saved === 'copy') showToast(COPY_MESSAGE, { label: 'My boards', run: () => setSavedDocsModalOpen(true) });
      else if (saved === 'account') showToast('Saved in your account. You can open it on any device.');
    } catch {
      setSaveStatus('unsaved');
      showToast('The board could not be saved. Check the free space on this device.');
    }
  };

  const present = () => {
    setIsMoreMenuOpen(false);
    closeArtStudio();
    setPresenterMode(true);
    // iPhones and some TV browsers have no full screen for web pages; presenting still works inside the window.
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  /** Starting afresh never leaves the open lesson behind: it goes to My boards first. */
  const startNewBoard = async () => {
    setIsMoreMenuOpen(false);
    const hasWork = isDirty && doc.pages.some((page) => page.objects.length > 0);
    if (hasWork) {
      try {
        await saveBoardWhereItLives();
      } catch {
        showToast('Your open board could not be saved, so no new board was started.');
        return;
      }
    }
    newDocument();
    if (hasWork) showToast(`"${doc.title}" is saved in My boards`);
  };

  const openBoardFile = async () => {
    setIsMoreMenuOpen(false);
    try {
      loadDocumentFromObject(await FileService.importFromJHW());
    } catch (error) {
      // Closing the file picker is not a problem worth reporting.
      if (error instanceof Error && !/cancel|no file/i.test(error.message)) showToast('That file could not be opened. Choose a .jhw board file.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !engine) return;
    
    setIsMoreMenuOpen(false);

    const centerPoint: Point = engine.getTransformer().screenToWorld({
      x: engine.getCanvas().width / 2,
      y: engine.getCanvas().height / 2,
    });

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type.startsWith('image/')) {
        try {
          const rect = engine.getCanvas().getBoundingClientRect();
          const imgObj = await FileImportService.importImageBlob(
            file,
            centerPoint,
            visibleWorldBox(engine.getTransformer().getTransform().zoom, rect.width, rect.height)
          );
          engine.addObject(imgObj);
        } catch (err) {
          console.error("Failed to import image", err);
        }
      } else if (file.type === 'application/pdf') {
        try {
          const images = await FileImportService.importPdfAsImages(file, centerPoint, 2.0);
          if (images.length > 0) {
            setPdfImportModalOpen(true, images);
          }
        } catch (err) {
          console.error("Failed to import PDF", err);
        }
      }
    }
    e.target.value = '';
  };

  const renderSaveStatus = () => {
    if (saveStatus === 'saving') {
      return (
        <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-800/50 rounded-md text-xs text-slate-400">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span className="hidden sm:inline">Saving...</span>
        </div>
      );
    }
    // Signed in, a board counts as saved once it is in the account, not just on this device.
    if (saveStatus === 'unsaved' || (user && !inAccount)) {
      return (
        <button type="button" aria-label={user ? 'Save to my account' : 'Save whiteboard locally'} className="flex items-center gap-1.5 px-2 py-1 bg-amber-500/10 rounded-md text-xs text-amber-400 cursor-pointer hover:bg-amber-500/20" onClick={handleSave}>
          <CloudUpload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{user ? 'Save to my account' : 'Save to My boards'}</span>
          <span className="sm:hidden">Save</span>
        </button>
      );
    }
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-emerald-500/10 rounded-md text-xs text-emerald-400">
        <Cloud className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{user ? 'Saved in my account' : 'Saved'}</span>
      </div>
    );
  };

  const item = (Icon: LucideIcon, label: string, run: () => void, note?: string) => (
    <button type="button" role="menuitem" onClick={() => { setIsMoreMenuOpen(false); run(); }}><Icon />{label}{note && <small>{note}</small>}</button>
  );
  const setUiSize = (size: UiSize) => { ResponsiveLayoutManager.getInstance().setUiSize(size); setUiSizeState(size); };

  const moreMenu = (
    <div className="wb-menu" role="menu" aria-label="Board options">
      <section>
        <h3>Board</h3>
        {item(FilePlus, 'New board', () => void startNewBoard())}
        {item(FolderOpen, 'My boards', () => setSavedDocsModalOpen(true))}
        {item(LibraryBig, 'Lesson templates', () => openLibrary())}
        {item(History, 'Earlier versions', () => setVersionHistoryModalOpen(true))}
        {item(LayoutDashboard, 'Classroom screen', () => window.dispatchEvent(new Event('jhw-open-classroom')))}
      </section>
      <section>
        <h3>Add and share</h3>
        <label className="wb-menu-item"><ImageIcon />Add pictures or a PDF
          <input type="file" accept="image/*,application/pdf" multiple onChange={handleImportFile} className="hidden" />
        </label>
        {item(ExternalLink, 'Admissions presentation', () => window.open('/?experience=admissions', '_blank', 'noopener,noreferrer'))}
        {item(ClipboardCheck, 'Polls and quizzes', () => window.dispatchEvent(new Event('jhw-open-assessments')))}
        {item(Download, 'Save as PDF, picture or file', () => setExportModalOpen(true))}
        {item(FileUp, 'Open a board file (.jhw)', () => void openBoardFile())}
      </section>
      <section>
        <h3>This screen</h3>
        {item(Smile, 'Kids mode', () => setChildFriendlyMode(!childFriendlyMode), childFriendlyMode ? 'On' : 'Off')}
        {item(Settings2, 'Pen, touch and palm', () => window.dispatchEvent(new Event('jhw-open-input-settings')))}
        {item(HelpCircle, 'Help and shortcuts', () => setKeyboardShortcutsOpen(true))}
        {responsiveState.mode !== LayoutMode.MOBILE && <>
          <h3 id="wb-size-label">Button size</h3>
          <div className="wb-size-choice" role="group" aria-labelledby="wb-size-label">
            {UI_SIZES.map(({ id, label }) => <button key={id} type="button" aria-label={label} aria-pressed={uiSize === id} onClick={() => setUiSize(id)}>{id === 'auto' ? 'Auto' : id === 'xlarge' ? 'Largest' : label}</button>)}
          </div>
        </>}
      </section>
    </div>
  );

  return (
    <header className={`wb-header wb-ui${isMoreMenuOpen ? ' is-menu-open' : ''}`}>
      <button className="wb-brand" aria-label="Open classroom screen" title="Back to your classroom screens" onClick={() => window.dispatchEvent(new Event('jhw-open-classroom'))}>
        <img className="wb-school-logo" src="/jaihind-school-logo.webp" alt=""/>
        <span className="wb-brand-name">Jaihind<small>WHITEBOARD</small></span>
      </button>
      <div className="wb-document">
        {isEditingTitle ? <div className="wb-title-edit">
          <input aria-label="Whiteboard title" value={titleInput} autoFocus maxLength={100} onChange={e => setTitleInput(e.target.value)} onBlur={handleSaveTitle} onKeyDown={e => { if (e.key === 'Enter') handleSaveTitle(); if (e.key === 'Escape') setIsEditingTitle(false); }} />
          <button aria-label="Confirm whiteboard title" onClick={handleSaveTitle}><Check size={16} /></button>
        </div> : <button className="wb-document-name" title="Rename document" onClick={() => { setTitleInput(doc.title); setIsEditingTitle(true); }}><span>{doc.title}</span><Edit2 size={12} /></button>}
        <div className="wb-save-status">{renderSaveStatus()}</div>
      </div>
      {!childFriendlyMode && !artOpen && <QuickInk/>}
      <div className="wb-header-actions">
        <button className="wb-header-button wb-art-link" aria-label="Art Studio" title="Art Studio: draw and colour" aria-pressed={artOpen} onClick={artOpen ? closeArtStudio : openArtStudio}><Palette size={17} /><span>Art Studio</span></button>
        <button className="wb-header-button wb-classroom-link" onClick={() => window.dispatchEvent(new Event('jhw-open-classroom'))}><LayoutDashboard size={16} /><span>Classroom</span></button>
        <button className="wb-header-button wb-templates" aria-label="Lesson templates" title="Lesson templates" onClick={() => openLibrary('templates')}><LibraryBig size={17}/><span>Templates</span></button>
        <button className="wb-header-button wb-boards-link" onClick={() => setSavedDocsModalOpen(true)}><FolderOpen size={16} /><span>My boards</span></button>
        <button className="wb-header-button wb-export-link" onClick={() => setExportModalOpen(true)}><Download size={16} /><span>Share</span></button>
        <button className="wb-present-button" aria-label="Present" onClick={present}><Play size={15} /><span>Present</span></button>
        <div className="relative" ref={moreMenuRef}>
          <button className="wb-more-button" aria-label="Open more actions" title="Board options" aria-expanded={isMoreMenuOpen} onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}><Menu size={22} /></button>
          {isMoreMenuOpen && moreMenu}
        </div>
      </div>
    </header>
  );
};
