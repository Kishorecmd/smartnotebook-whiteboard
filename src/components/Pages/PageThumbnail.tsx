import React, { useEffect, useState } from 'react';
import type { Page } from '../../types';
import { ExportService } from '../../services';
import { pageExtent } from '../../services/pageExtent';

const WIDTH = 320;

/**
 * Pictures already drawn, kept by the page's list of objects. The list is replaced on every change, so an unchanged
 * page is never drawn twice and forgotten pages are freed on their own.
 */
const drawn = new WeakMap<object, { background: string; url: string }>();
let queue: Promise<unknown> = Promise.resolve();

/** A small picture of a page, so a page is found by what is on it rather than by its number. */
export const PageThumbnail: React.FC<{ page: Page }> = ({ page }) => {
  const background = `${page.background}|${page.backgroundType}`;
  const cached = drawn.get(page.objects);
  const [url, setUrl] = useState(cached?.background === background ? cached.url : '');

  useEffect(() => {
    const known = drawn.get(page.objects);
    if (known?.background === background) { setUrl(known.url); return; }
    let current = true;
    // One page at a time, after a pause, so an open panel never slows writing.
    const timer = setTimeout(() => {
      queue = queue.then(async () => {
        if (!current) return;
        const extent = pageExtent(page);
        const picture = await ExportService.exportPageToImage(page, { format: 'jpeg', quality: 0.75, scale: WIDTH / extent.width, download: false, extent });
        drawn.set(page.objects, { background, url: picture });
        if (current) setUrl(picture);
      }).catch(() => undefined);
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [page, background]);

  return url
    ? <img className="wb-page-thumb" src={url} alt="" draggable={false} />
    : <span className="wb-page-thumb" style={{ backgroundColor: page.background }} />;
};
