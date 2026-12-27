import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateDocument } from '../models';
import { MediaManager } from '../media/MediaManager';
import { LibraryService } from '../services/LibraryService';
import { eduPlayTemplate } from './eduplay';

describe('EduPlay lesson', () => {
  const stored = new Map<string, Blob>();
  beforeEach(() => {
    stored.clear();
    vi.spyOn(MediaManager, 'putAsset').mockImplementation(async (blob, kind, meta = {}) => {
      stored.set(meta.id!, blob);
      return { id: meta.id!, kind, mimeType: blob.type, byteSize: blob.size, createdAt: 0 };
    });
  });

  it('opens as a valid lesson with every picture it uses, and small enough for a phone', async () => {
    const pages = await eduPlayTemplate.load!();
    expect(pages).toHaveLength(eduPlayTemplate.pageCount!);
    expect(pages[0].title).toBe('Daily learning');
    const lesson = LibraryService.createDocumentFromTemplate({ ...eduPlayTemplate, pages });
    expect(() => validateDocument(lesson)).not.toThrow();
    const pictures = lesson.pages.flatMap(page => page.objects).filter(object => object.type === 'image');
    expect(pictures.length).toBeGreaterThan(0);
    for (const picture of pictures) expect(stored.has(picture.assetId!)).toBe(true);
    expect([...stored.values()].reduce((sum, blob) => sum + blob.size, 0)).toBeLessThan(600_000);
  });
});
