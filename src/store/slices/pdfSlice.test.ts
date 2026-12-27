import { expect, it, vi } from 'vitest';
import { create } from 'zustand';
import type { ImageObject, WhiteboardObject } from '../../types';
import type { WhiteboardStoreState } from '../types';

vi.mock('../../services', () => ({ StorageService: { saveAutosave: vi.fn(async () => {}), collectUnusedMedia: vi.fn(async () => {}) } }));

const { createPdfSlice } = await import('./pdfSlice');
const { createPageSlice } = await import('./pageSlice');
const { createDocumentSlice } = await import('./documentSlice');
const { createPageObject } = await import('../../models');

const pdfPage = (id: string) => ({ id, type: 'image', x: 900, y: 500, width: 595, height: 842 }) as ImageObject;

it('shows an imported slide, and keeps it in view when its page is copied, deleted or brought back', () => {
  const did: string[] = [];
  const engine = {
    setObjects: (objects: WhiteboardObject[]) => did.push(`draw ${objects.length}`),
    setBackground: () => {}, resetZoom: () => did.push('reset'), showPage: () => did.push('show'),
    getCommandManager: () => ({ clear: () => {} }),
  };
  const store = create<WhiteboardStoreState>()((...args) => ({
    ...createPdfSlice(...args), ...createPageSlice(...args),
    engine, showToast: () => {}, activePageIndex: 0, document: { id: 'board', pages: [createPageObject(0, '#ffffff', 'plain')] },
  }) as unknown as WhiteboardStoreState);

  store.getState().setPdfImportModalOpen(true, [pdfPage('a'), pdfPage('b')]);
  store.getState().importPdfAsSlides();
  expect(store.getState().document.pages.map((page) => page.objects[0].id)).toEqual(['a', 'b']);
  expect(did).toEqual(['draw 1', 'show']);

  const page = store.getState().document.pages[1];
  for (const change of [
    () => store.getState().duplicatePage(page.id),
    () => store.getState().deletePage(page.id),
    () => store.getState().restorePage(page, 1),
  ]) {
    did.length = 0;
    change();
    expect(did).toEqual(['draw 1', 'show']);
  }
});

it('fits the first page of a lesson template to the screen', () => {
  const did: string[] = [];
  const engine = {
    setObjects: (objects: WhiteboardObject[]) => did.push(`draw ${objects.length}`),
    setBackground: () => {}, resetZoom: () => did.push('reset'), showPage: () => did.push('show'),
    getCommandManager: () => ({ clear: () => {} }),
  };
  const store = create<WhiteboardStoreState>()((...args) => ({ ...createDocumentSlice(...args), engine, isDirty: false }) as unknown as WhiteboardStoreState);
  const page = { ...createPageObject(0, '#ffffff', 'plain'), objects: [pdfPage('a')] };
  store.getState().startDocumentFromTemplate({ ...store.getState().document, pages: [page] });
  expect(did).toEqual(['draw 1', 'show']);
});
