// The PDF reader's background worker. A worker does not share the page's stand-ins, so it needs its own.
import '../../olderBrowsers';
export * from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
