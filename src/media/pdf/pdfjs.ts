// The "legacy" copy of the PDF reader is the one that also works in browsers that are not brand new.
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from './pdfWorker?worker&url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export * from 'pdfjs-dist/legacy/build/pdf.mjs';
