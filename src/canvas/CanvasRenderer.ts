import type { CompassObject, ToolSettings } from '../types';
import { measurements, tau } from '../teaching-tools/compass/CompassInteraction';
import { graphPaper } from '../canvas/graphPaper';
import { drawSoftened } from '../art/soften';
import { drawSymmetryGuides, eachSymmetryView, symmetryMoves } from '../art/symmetry';
import { layerOf } from '../art/layers';
import { pickUp, smudgeStep } from '../art/smudge';
import type { ReplayView } from '../art/replay';
import { AnimatedPicture } from './AnimatedPicture';
import { CoordinateTransformer } from './CoordinateTransformer';
import { StrokeRenderer } from './StrokeRenderer';
import { ShapeRenderer } from './ShapeRenderer';
import { TextRenderer } from './TextRenderer';
import { GeometryRenderer } from '../drawing/shapes/GeometryRenderer';
import { CompassRenderer } from '../teaching-tools/compass/CompassRenderer';
import { SelectionRenderer } from './SelectionRenderer';
import { TeachingToolRegistry } from '../teaching-tools/TeachingToolRegistry';
import {
  WhiteboardObject,
  CanvasBackgroundType,
  Point,
  ShapeType,
  StrokeStyle,
  BoundingBox,
  HandleType,
  ImageObject,
  TeachingToolObject,
  FreehandStroke,
  YouTubeVideoObject,
  VideoObject,
  AudioObject,
  ImageAudioObject,
  PdfObject,
  WebAppObject,
} from '../types';
import { AudioCardRenderer, AudioCardState } from '../media/audio/AudioCardRenderer';
import { MediaManager } from '../media/MediaManager';
import { PdfRenderer } from '../media/pdf/PdfRenderer';
import { getObjectBoundingBox, boxesIntersect, rotatePoint } from '../utils';
import type { FloodFillResponse } from '../engine/workers/FloodFillWorker';
import { isDarkColour } from '../utils/color.utils';

export interface CanvasRendererOptions {
  canvas: HTMLCanvasElement;
  overlayCanvas?: HTMLCanvasElement;
  transformer: CoordinateTransformer;
  onFloodFillResult?: (result: {
    blob: Blob;
    x: number;
    y: number;
    width: number;
    height: number;
    originalWidth: number;
    originalHeight: number;
    art: boolean;
    /** Where the teacher tapped, on the page. */
    point: Point;
  }) => void | Promise<void>;
}

export interface FillOptions {
  /** Art Studio: paper lines and the tracing picture do not stop the colour, and small openings are closed. */
  art?: boolean;
  /** Called instead of painting when the colour would run off the screen. */
  onOpen?: () => void;
}

export interface ActiveShapeParams {
  shapeType: ShapeType;
  start: Point;
  current: Point;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  shiftKey: boolean;
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;

  private transformer: CoordinateTransformer;
  private dpr: number = 1;
  private width: number = 0;
  private height: number = 0;

  // Scene state
  private objects: WhiteboardObject[] = [];
  private background: string = '#ffffff';
  private backgroundType: CanvasBackgroundType = 'plain';

  // Active in-progress freehand stroke state
  private activeStrokes: Map<
    number,
    { tool: string; points: Point[]; color: string; width: number; opacity: number; penId?: string; penSettings?: any }
  > = new Map();

  // Active in-progress shape state
  private activeShapeParams: ActiveShapeParams | null = null;

  // Active selection state
  private selectionBox: BoundingBox | null = null;
  private activeHandle: HandleType | null = null;
  private marqueeBox: BoundingBox | null = null;

  // Eraser preview state
  private eraserPreview: { x: number; y: number; radius: number } | null = null;

  // Render loop control
  private isDirty = true;
  private isOverlayDirty = true;
  private isDisposed = false;
  
  private imageCache = new Map<string, HTMLImageElement>();
  // URLs created to display IndexedDB-backed images are renderer-owned. They
  // must never be written into document objects: blob URLs expire on reload.
  private imageObjectUrls = new Map<string, string>();
  private pendingImageLoads = new Set<string>();
  private animatedPictures = new Map<string, AnimatedPicture>();
  // <video> elements backing video objects, owned by the engine.
  private videoElements = new Map<string, HTMLVideoElement>();
  // <audio>/<video> elements backing audio and image+audio objects.
  private mediaElements = new Map<string, HTMLMediaElement>();
  // Set during a draw pass when a playing video needs another frame.
  private videoNeedsFrame = false;

  private animationFrameId: number | null = null;
  private onFloodFillResult?: CanvasRendererOptions['onFloodFillResult'];
  private floodFillWorkers = new Set<Worker>();
  
  // Teaching tools
  private transientStrokes: FreehandStroke[] = [];
  private spotlightPosition: Point | null = null;
  private spotlightRadius: number = 150;
  private magnifierPosition: Point | null = null;
  private magnifierRadius: number = 150;
  private magnifierZoom: number = 2.0;
  private snapIndicators: Point[] = [];

  constructor(options: CanvasRendererOptions) {
    this.canvas = options.canvas;
    const ctx = this.canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) {
      throw new Error('Unable to obtain 2D canvas rendering context.');
    }
    this.ctx = ctx;

    if (options.overlayCanvas) {
      this.overlayCanvas = options.overlayCanvas;
      this.overlayCtx = this.overlayCanvas.getContext('2d', { alpha: true, desynchronized: true });
    }

    this.transformer = options.transformer;
    this.onFloodFillResult = options.onFloodFillResult;
    this.dpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 1) : 1;

    // A PDF page finishes rasterising off the main flow, so the renderer needs
    // telling to draw again when it lands.
    PdfRenderer.onPageReady = () => this.requestRender();

    this.startRenderLoop();
  }

  /**
   * Resizes the canvas buffer and adjusts for high-DPI displays.
   */
  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;

    this.width = width;
    this.height = height;
    this.dpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 1) : 1;

    // Set buffer size
    this.canvas.width = Math.floor(width * this.dpr);
    this.canvas.height = Math.floor(height * this.dpr);

    // Set CSS display size
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    if (this.overlayCanvas) {
      this.overlayCanvas.width = Math.floor(width * this.dpr);
      this.overlayCanvas.height = Math.floor(height * this.dpr);
      this.overlayCanvas.style.width = `${width}px`;
      this.overlayCanvas.style.height = `${height}px`;
    }

    this.requestRender();
  }

  public setObjects(objects: WhiteboardObject[]): void {
    const retainedIds = new Set(objects.map((object) => object.id));
    for (const [objectId, url] of this.imageObjectUrls) {
      if (!retainedIds.has(objectId)) {
        URL.revokeObjectURL(url);
        this.imageObjectUrls.delete(objectId);
        this.imageCache.delete(objectId);
        this.pendingImageLoads.delete(objectId);
        this.animatedPictures.get(objectId)?.stop();
        this.animatedPictures.delete(objectId);
      }
    }
    this.objects = objects;
    this.requestRender();
  }

  public setBackground(color: string, type: CanvasBackgroundType = 'plain'): void {
    this.background = color;
    this.backgroundType = type;
    this.requestRender();
  }

  public setTransientStrokes(strokes: FreehandStroke[]): void {
    this.transientStrokes = strokes;
    if (strokes.length > 0) {
      this.requestRender();
    }
  }

  public setSpotlight(position: Point | null, radius: number): void {
    this.spotlightPosition = position;
    this.spotlightRadius = radius;
    this.requestOverlayRender();
  }

  public setMagnifier(position: Point | null, radius: number, zoom: number = 2.0): void {
    this.magnifierPosition = position;
    this.magnifierRadius = radius;
    this.magnifierZoom = zoom;
    this.requestOverlayRender();
  }

  public setSnapIndicators(indicators: Point[]): void {
    this.snapIndicators = indicators;
    this.isOverlayDirty = true;
    this.requestRender();
  }

  public setActiveStroke(pointerId: number, params: {
    tool: string;
    points: Point[];
    color: string;
    width: number;
    opacity: number;
    penId?: string;
    penSettings?: any;
  } | null): void {
    if (!params || params.points.length === 0) {
      this.activeStrokes.delete(pointerId);
    } else {
      this.activeStrokes.set(pointerId, params);
    }
    this.requestOverlayRender();
  }
  
  public clearActiveStrokes(): void {
    this.activeStrokes.clear();
    this.requestOverlayRender();
  }

  public setActiveShapePreview(params: ActiveShapeParams | null): void {
    this.activeShapeParams = params;
    this.requestOverlayRender();
  }

  private compassReadout: CompassObject | null = null;
  private sweepPreview?: { id: string; angle: number; started: number };

  public setCompassReadout(obj: CompassObject | null) {
    this.compassReadout = obj;
    this.requestOverlayRender();
  }

  public animateConstruction(id: string, angle: number) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    this.sweepPreview = { id, angle, started: performance.now() };
    this.requestRender();
  }

  public setSelectionBox(box: BoundingBox | null, activeHandle?: HandleType | null): void {
    this.selectionBox = box;
    this.activeHandle = activeHandle ?? null;
    this.requestOverlayRender();
  }

  public setMarqueeBox(box: BoundingBox | null): void {
    this.marqueeBox = box;
    this.requestOverlayRender();
  }

  public setEraserPreview(preview: { x: number; y: number; radius: number } | null): void {
    this.eraserPreview = preview;
    this.requestOverlayRender();
  }

  public clearOverlay(): void {
    this.selectionBox = null;
    this.activeHandle = null;
    this.marqueeBox = null;
    this.activeShapeParams = null;
    this.activeStrokes.clear();
    this.eraserPreview = null;
    this.isOverlayDirty = true;
  }

  public dispatchFloodFill(worldPoint: Point, color: string, opacity: number, { art = false, onOpen }: FillOptions = {}): void {
    if (!this.onFloodFillResult || this.canvas.width <= 0 || this.canvas.height <= 0) return;

    // Flood-fill the currently visible scene. The painted area becomes a normal
    // durable image object, so save/export/undo work exactly like imported artwork.
    this.renderMainScene(art);
    let source: ImageData | null = null;
    try {
      source = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    } catch (error) {
      console.warn('The canvas could not be read for filling:', error);
    }
    if (art) this.renderMainScene();
    if (!source) return;

    const screenPoint = this.transformer.worldToScreen(worldPoint);
    const startX = Math.floor(screenPoint.x * this.dpr);
    const startY = Math.floor(screenPoint.y * this.dpr);
    if (startX < 0 || startY < 0 || startX >= source.width || startY >= source.height) return;

    const swatch = document.createElement('canvas');
    swatch.width = 1;
    swatch.height = 1;
    const swatchContext = swatch.getContext('2d');
    if (!swatchContext) return;
    swatchContext.globalAlpha = Math.min(1, Math.max(0, opacity));
    swatchContext.fillStyle = color;
    swatchContext.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = swatchContext.getImageData(0, 0, 1, 1).data;

    // Where this frame sits on the page, noted now: the teacher may pan before the answer comes back.
    const { dpr } = this;
    const zoom = this.transformer.getZoom();
    const origin = this.transformer.screenToWorld({ x: 0, y: 0 });

    const worker = new Worker(new URL('../engine/workers/FloodFillWorker.ts', import.meta.url), {
      type: 'module',
    });
    // Several can run at once, so tapping quickly from shape to shape loses none of them.
    this.floodFillWorkers.add(worker);
    const finish = () => { worker.terminate(); this.floodFillWorkers.delete(worker); };

    worker.onmessage = (event: MessageEvent<FloodFillResponse>) => {
      const { paint, bounds, open, error } = event.data;
      if (error) console.warn('Flood fill failed:', error);
      if (!paint || !bounds) { finish(); return; }
      if (open && onOpen) { finish(); onOpen(); return; }

      const mask = document.createElement('canvas');
      mask.width = paint.width;
      mask.height = paint.height;
      mask.getContext('2d')?.putImageData(paint, 0, 0);
      mask.toBlob((blob) => {
        // Turning the page cancels a fill, so colour never lands on another page.
        const wanted = this.floodFillWorkers.has(worker);
        finish();
        if (!blob || !wanted || this.isDisposed) return;
        void this.onFloodFillResult?.({
          blob,
          x: origin.x + bounds.minX / dpr / zoom,
          y: origin.y + bounds.minY / dpr / zoom,
          width: paint.width / dpr / zoom,
          height: paint.height / dpr / zoom,
          originalWidth: paint.width,
          originalHeight: paint.height,
          art,
          point: worldPoint,
        });
      }, 'image/png');
    };

    worker.onerror = (event) => {
      console.warn('Flood fill worker stopped:', event.message);
      finish();
    };
    worker.postMessage({
      imageData: source,
      startX,
      startY,
      fillColor: { r, g, b, a },
      gap: art ? Math.round(14 * dpr) : 0,
      under: art ? Math.round(2 * dpr) : 0,
    });
  }

  /** Drops fills still being worked out, such as when the page is turned. */
  public cancelFills(): void {
    for (const worker of this.floodFillWorkers) worker.terminate();
    this.floodFillWorkers.clear();
  }

  // --- Art Studio ---

  private art: ToolSettings['art'];
  private replay: ReplayView | null = null;
  private smudge: { sheet: HTMLCanvasElement; ctx: CanvasRenderingContext2D; ids: Set<string>; held?: Float32Array; size: number; last: Point; scale: number; origin: Point;
    touched: { minX: number; minY: number; maxX: number; maxY: number } | null; baking: boolean } | null = null;

  /** Mirror guides, and which steps of a drawing are showing. */
  public setArtView(art: ToolSettings['art']): void {
    this.art = art;
    this.requestRender();
  }

  /** Shows the page part-way through being drawn. Only the screen changes, never the page. */
  public setReplay(view: ReplayView | null): void {
    this.replay = view;
    this.requestRender();
  }

  private isShowing(obj: WhiteboardObject): boolean {
    return obj.visible && !this.replay?.hidden.has(obj.id) && !(this.art?.step && (obj.artStep ?? 0) > this.art.step);
  }

  /** Lifts the colouring in view onto a sheet of its own, ready to be pushed about. */
  public beginSmudge(at: Point): 'ready' | 'empty' | 'busy' {
    if (this.smudge) return 'busy';
    const view = this.transformer.getVisibleWorldBounds(this.width, this.height);
    const colouring = this.objects.filter((obj) => layerOf(obj) === 'colour' && this.isShowing(obj) && !obj.locked && boxesIntersect(view, getObjectBoundingBox(obj, 10)));
    if (!colouring.length) return 'empty';
    const sheet = document.createElement('canvas');
    sheet.width = this.canvas.width;
    sheet.height = this.canvas.height;
    const ctx = sheet.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 'empty';
    this.transformer.applyToContext(ctx, this.dpr);
    for (const obj of colouring) this.drawPaint(ctx, obj);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.smudge = { sheet, ctx, ids: new Set(colouring.map((obj) => obj.id)), size: 0, last: at, touched: null, baking: false,
      scale: this.dpr * this.transformer.getZoom(), origin: this.transformer.screenToWorld({ x: 0, y: 0 }) };
    return 'ready';
  }

  public smudgeTo(to: Point, radius: number): void {
    const { smudge } = this;
    if (!smudge || smudge.baking) return;
    const { ctx, origin, scale } = smudge;
    const size = Math.max(6, Math.min(260, Math.round(radius * 2 * scale)));
    const place = (p: Point) => ({ x: Math.round((p.x - origin.x) * scale - size / 2), y: Math.round((p.y - origin.y) * scale - size / 2) });
    try {
      if (!smudge.held || smudge.size !== size) {
        const from = place(smudge.last);
        smudge.held = pickUp(ctx.getImageData(from.x, from.y, size, size).data);
        smudge.size = size;
      }
      const far = Math.hypot(to.x - smudge.last.x, to.y - smudge.last.y), steps = Math.min(60, Math.ceil(far * scale / Math.max(1, size * 0.12)));
      for (let i = 1; i <= steps; i++) {
        const at = place({ x: smudge.last.x + (to.x - smudge.last.x) * i / steps, y: smudge.last.y + (to.y - smudge.last.y) * i / steps });
        const patch = ctx.getImageData(at.x, at.y, size, size);
        smudgeStep(patch.data, smudge.held, size);
        ctx.putImageData(patch, at.x, at.y);
        const box = smudge.touched ?? { minX: at.x, minY: at.y, maxX: at.x, maxY: at.y };
        smudge.touched = { minX: Math.min(box.minX, at.x), minY: Math.min(box.minY, at.y), maxX: Math.max(box.maxX, at.x + size), maxY: Math.max(box.maxY, at.y + size) };
      }
      smudge.last = to;
    } catch (error) {
      console.warn('The colouring could not be read for smudging:', error);
      this.dropSmudge();
    }
    this.requestRender();
  }

  /** The colouring under the smudge as one picture: drawn afresh, so parts off the screen are whole too. */
  public async bakeSmudge(): Promise<{ blob: Blob; x: number; y: number; width: number; height: number; originalWidth: number; originalHeight: number; ids: string[]; artStep?: number } | null> {
    const { smudge } = this;
    if (!smudge?.touched || smudge.baking) return null;
    smudge.baking = true;
    const { origin, scale, sheet } = smudge;
    const left = Math.max(0, smudge.touched.minX), top = Math.max(0, smudge.touched.minY);
    const right = Math.min(sheet.width, smudge.touched.maxX), bottom = Math.min(sheet.height, smudge.touched.maxY);
    if (right <= left || bottom <= top) return null;
    const area = { minX: origin.x + left / scale, minY: origin.y + top / scale, maxX: origin.x + right / scale, maxY: origin.y + bottom / scale, width: (right - left) / scale, height: (bottom - top) / scale };
    const used = this.objects.filter((obj) => smudge.ids.has(obj.id) && boxesIntersect(area, getObjectBoundingBox(obj, 10)));
    if (!used.length) return null;
    const boxes = [area, ...used.map((obj) => getObjectBoundingBox(obj, 10))];
    // On the same pixel grid as the sheet, so nothing shifts or softens when the picture takes over.
    const x0 = Math.floor((Math.min(...boxes.map((b) => b.minX)) - origin.x) * scale), y0 = Math.floor((Math.min(...boxes.map((b) => b.minY)) - origin.y) * scale);
    const x1 = Math.ceil((Math.max(...boxes.map((b) => b.maxX)) - origin.x) * scale), y1 = Math.ceil((Math.max(...boxes.map((b) => b.maxY)) - origin.y) * scale);
    const shrink = Math.min(1, Math.sqrt(12_000_000 / ((x1 - x0) * (y1 - y0))));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round((x1 - x0) * shrink));
    out.height = Math.max(1, Math.round((y1 - y0) * shrink));
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(scale * shrink, 0, 0, scale * shrink, (-origin.x * scale - x0) * shrink, (-origin.y * scale - y0) * shrink);
    for (const obj of used) this.drawPaint(ctx, obj);
    ctx.setTransform(shrink, 0, 0, shrink, -x0 * shrink, -y0 * shrink);
    ctx.clearRect(left, top, right - left, bottom - top);
    ctx.drawImage(sheet, left, top, right - left, bottom - top, left, top, right - left, bottom - top);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    const steps = used.map((obj) => obj.artStep ?? 0);
    return blob && { blob, x: origin.x + x0 / scale, y: origin.y + y0 / scale, width: (x1 - x0) / scale, height: (y1 - y0) / scale,
      originalWidth: out.width, originalHeight: out.height, ids: used.map((obj) => obj.id), artStep: Math.max(...steps) || undefined };
  }

  /** The smudge in hand or being stored, to tell whether it is still the same one later. */
  public currentSmudge(): object | null {
    return this.smudge;
  }

  public dropSmudge(): void {
    if (!this.smudge) return;
    this.smudge = null;
    this.requestRender();
  }

  /** Has a picture ready before it is added, so there is no blink while it opens. */
  public primeImage(id: string, blob: Blob): Promise<void> {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob), img = new Image();
      img.onload = () => { this.imageObjectUrls.set(id, url); this.imageCache.set(id, img); resolve(); };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(); };
      img.src = url;
    });
  }

  /** Lines, shapes and pictures: everything Art Studio can lighten, smudge or replay. */
  private drawPaint(ctx: CanvasRenderingContext2D, obj: WhiteboardObject, onDark = false): void {
    const done = this.replay?.partial.get(obj.id);
    if (done !== undefined) {
      if (obj.type === 'stroke') obj = { ...obj, points: obj.points.slice(0, Math.max(1, Math.ceil(obj.points.length * done))) };
      else if (obj.type === 'shape' || obj.type === 'image') obj = { ...obj, opacity: (obj.opacity ?? 1) * done };
    }
    const draw = (to: CanvasRenderingContext2D, plain: boolean) => {
      if (obj.type === 'stroke') StrokeRenderer.renderStroke(to, obj, plain);
      else if (obj.type === 'shape') ShapeRenderer.renderShape(to, obj);
      else if (obj.type === 'image') this.renderImage(to, obj);
    };
    if (obj.soft?.length) drawSoftened(ctx, obj, !onDark && obj.type === 'stroke' && obj.penSettings?.compositeMode === 'multiply', (to) => draw(to, true));
    else draw(ctx, onDark);
  }

  private probe: CanvasRenderingContext2D | null = null;

  /** Whether a poured colour has paint at a point, rather than being clear there. */
  public paintedAt(obj: ImageObject, worldPoint: Point): boolean {
    const image = this.imageCache.get(obj.id);
    if (!image?.complete || !image.naturalWidth) return false;
    const centre = { x: obj.x + obj.width / 2, y: obj.y + obj.height / 2 };
    const local = obj.rotation ? rotatePoint(worldPoint, centre, -obj.rotation) : worldPoint;
    let u = (local.x - obj.x) / obj.width, v = (local.y - obj.y) / obj.height;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    if (obj.flipX) u = 1 - u;
    if (obj.flipY) v = 1 - v;
    if (!this.probe) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      this.probe = canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!this.probe) return false;
    this.probe.clearRect(0, 0, 1, 1);
    this.probe.drawImage(image, -Math.floor(u * image.naturalWidth), -Math.floor(v * image.naturalHeight));
    return this.probe.getImageData(0, 0, 1, 1).data[3] > 20;
  }

  /** Samples the rendered scene, including raster images and page backgrounds. */
  public sampleColorAt(worldPoint: Point): string | null {
    this.renderMainScene();
    const screen = this.transformer.worldToScreen(worldPoint);
    const x = Math.floor(screen.x * this.dpr);
    const y = Math.floor(screen.y * this.dpr);
    if (x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height) return null;
    try {
      const [r, g, b, a] = this.ctx.getImageData(x, y, 1, 1).data;
      if (a === 0) return null;
      return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
    } catch {
      return null;
    }
  }

  public requestRender(): void {
    this.isDirty = true;
    this.isOverlayDirty = true;
  }

  public requestOverlayRender(): void {
    this.isOverlayDirty = true;
  }

  private startRenderLoop = (): void => {
    const loop = () => {
      if (this.isDisposed) return;

      if (this.isDirty) {
        this.isDirty = false;
        this.renderMainScene();
      }

      if (this.isOverlayDirty) {
        this.isOverlayDirty = false;
        this.renderOverlay();
      }

      this.animationFrameId = requestAnimationFrame(loop);
    };

    this.animationFrameId = requestAnimationFrame(loop);
  };

  /**
   * Renders the main static scene (Background + Committed objects).
   */
  public renderMainScene(forFilling = false): void {
    if (this.width <= 0 || this.height <= 0) return;

    const ctx = this.ctx;
    ctx.save();

    // Reset transform to screen pixels
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 1. Draw canvas background
    ctx.fillStyle = this.background;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // 2. Apply World-to-Screen Transformation Matrix
    this.transformer.applyToContext(ctx, this.dpr);

    // 3. Draw background pattern if enabled (grid, dots, lines)
    if (!forFilling) this.renderBackgroundPattern(ctx);

    // 4. Viewport culling calculation
    const visibleBounds = this.transformer.getVisibleWorldBounds(this.width, this.height);
    const zoom = this.transformer.getZoom();
    const onDark = isDarkColour(this.background);
    let smudgeDrawn = false;

    for (let i = 0; i < this.objects.length; i++) {
      const obj = this.objects[i];
      if (!this.isShowing(obj)) continue;
      // Paint runs under tracing pictures and the printed numbers of an activity.
      if (forFilling && (obj.artLayer === 'reference' || (obj.type === 'text' && obj.locked && obj.artLayer))) continue;
      if (this.smudge?.ids.has(obj.id)) {
        if (!smudgeDrawn) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(this.smudge.sheet, 0, 0);
          ctx.restore();
          smudgeDrawn = true;
        }
        continue;
      }

      // Culling check
      const objBox = getObjectBoundingBox(obj, 10);
      if (!boxesIntersect(visibleBounds, objBox)) {
        continue;
      }

      if (obj.type === 'stroke' || obj.type === 'shape' || obj.type === 'image') {
        this.drawPaint(ctx, obj, onDark);
      } else if (obj.type === 'text') {
        TextRenderer.renderText(ctx, obj as any);
      } else if ((obj.type === 'arc' || obj.type === 'circle') && this.sweepPreview?.id === obj.id) {
        // Only animate the screen. History, exports and saves get the exact completed shape.
        const progress = Math.min(1, (performance.now() - this.sweepPreview.started) / 650);
        const start = obj.type === 'circle' ? this.sweepPreview.angle : obj.startAngle;
        const extent = obj.type === 'circle' ? tau : obj.endAngle - obj.startAngle;
        GeometryRenderer.renderArc(ctx, { ...obj, type: 'arc', startAngle: start, endAngle: start + extent * progress });
        if (progress < 1) this.requestRender();
        else this.sweepPreview = undefined;
      } else if (obj.type === 'circle') {
        GeometryRenderer.renderCircle(ctx, obj as any);
      } else if (obj.type === 'arc') {
        GeometryRenderer.renderArc(ctx, obj as any);
      } else if (obj.type === 'compass') {
        CompassRenderer.render(ctx, obj as any, zoom);
      } else if (obj.type === 'coloringRegion') {
        const region = obj as any; // Cast to access points/fillColor safely if types aren't fully resolved
        if (region.points && region.points.length > 0) {
          ctx.save();
          ctx.globalAlpha = region.opacity ?? 1;
          ctx.fillStyle = region.fillColor;
          ctx.beginPath();
          ctx.moveTo(region.points[0].x, region.points[0].y);
          for (let p = 1; p < region.points.length; p++) {
            ctx.lineTo(region.points[p].x, region.points[p].y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (obj.type === 'teaching-tool') {
        const teachingObj = obj as TeachingToolObject;
        const toolDef = TeachingToolRegistry.getTool(teachingObj.toolId);
        if (toolDef && toolDef.renderer) {
          ctx.save();
          const cx = teachingObj.x + teachingObj.width / 2;
          const cy = teachingObj.y + teachingObj.height / 2;
          ctx.translate(cx, cy);
          ctx.rotate(teachingObj.rotation || 0);
          ctx.translate(-cx, -cy);
          toolDef.renderer(ctx, teachingObj, zoom);
          ctx.restore();
        }
      } else if (obj.type === 'youtubeVideo') {
        this.renderYouTubeThumbnail(ctx, obj as YouTubeVideoObject);
      } else if (obj.type === 'webApp') {
        this.renderWebAppPlaceholder(ctx, obj as WebAppObject);
      } else if (obj.type === 'video') {
        this.renderVideoObject(ctx, obj as VideoObject);
      } else if (obj.type === 'audio') {
        this.renderAudioObject(ctx, obj as AudioObject);
      } else if (obj.type === 'image-audio') {
        this.renderImageAudioObject(ctx, obj as ImageAudioObject);
      } else if (obj.type === 'pdf') {
        this.renderPdfObject(ctx, obj as PdfObject);
      }
    }

    // 6. Render Transient Strokes (Laser)
    const now = Date.now();
    let keepAnimating = false;
    for (let i = this.transientStrokes.length - 1; i >= 0; i--) {
      const stroke = this.transientStrokes[i];
      const age = now - stroke.createdAt;
      const MAX_AGE = (stroke as any).maxAge || 1500; // use custom maxAge or default to 1.5 seconds
      
      if (age > MAX_AGE) {
        this.transientStrokes.splice(i, 1);
        continue;
      }
      keepAnimating = true;
      // Keep annotations legible until the last part of their lifetime.
      const fade = stroke.penId === 'magic'
        ? Math.min(1, (MAX_AGE - age) / Math.min(800, MAX_AGE / 3))
        : 1 - age / MAX_AGE;
      ctx.save();
      StrokeRenderer.renderStroke(ctx, { ...stroke, opacity: stroke.opacity * fade }, onDark);
      ctx.restore();
    }

    if (keepAnimating || this.videoNeedsFrame) {
      this.requestRender();
    }
    this.videoNeedsFrame = false;

    ctx.restore();
  }

  private renderImage(ctx: CanvasRenderingContext2D, obj: ImageObject): void {
    let img = this.imageCache.get(obj.id);
    if (!img) {
      // An asset ID is durable, whereas `src` may be a blob URL written by an
      // older session. Prefer the asset so existing documents recover too.
      if (obj.assetId) {
        this.loadAssetImage(obj);
      } else {
        const source = obj.dataUrl || obj.src;
        if (source) this.loadImageSource(obj.id, source);
      }
      return; // Skip rendering on this frame until loaded
    }

    if (!img.complete || img.naturalWidth === 0) return;

    ctx.save();
    ctx.globalAlpha = obj.opacity ?? 1;
    ctx.translate(obj.x, obj.y);
    if (obj.rotation) {
      ctx.translate(obj.width / 2, obj.height / 2);
      ctx.rotate(obj.rotation);
      ctx.translate(-obj.width / 2, -obj.height / 2);
    }
    
    if (obj.flipX || obj.flipY) {
      ctx.translate(obj.flipX ? obj.width : 0, obj.flipY ? obj.height : 0);
      ctx.scale(obj.flipX ? -1 : 1, obj.flipY ? -1 : 1);
    }
    const picture = this.animatedPictures.get(obj.id)?.frame ?? img;
    if (obj.crop) {
      ctx.drawImage(
        picture,
        obj.crop.x * img.naturalWidth,
        obj.crop.y * img.naturalHeight,
        obj.crop.width * img.naturalWidth,
        obj.crop.height * img.naturalHeight,
        0,
        0,
        obj.width,
        obj.height,
      );
    } else {
      ctx.drawImage(picture, 0, 0, obj.width, obj.height);
    }
    ctx.restore();
  }

  /** Loads a document-independent source such as a legacy data URL. */
  private loadImageSource(id: string, source: string): void {
    const img = new Image();
    img.onload = () => this.requestRender();
    img.onerror = () => this.requestRender();
    this.imageCache.set(id, img);
    img.src = source;
  }

  /** Resolves an IndexedDB asset without mutating the persistent image object. */
  private loadAssetImage(obj: ImageObject): void {
    if (!obj.assetId || this.pendingImageLoads.has(obj.id)) return;
    this.pendingImageLoads.add(obj.id);

    void import('../assets/AssetManager')
      .then(({ AssetManager }) => AssetManager.getImageUrl(obj.assetId!))
      .then((url) => {
        if (!url) return;

        // The image may have been deleted or the renderer disposed while the
        // IndexedDB request was pending. Do not retain an orphaned blob URL.
        if (this.isDisposed || !this.objects.some((object) => object.id === obj.id)) {
          URL.revokeObjectURL(url);
          return;
        }

        const img = new Image();
        img.onload = () => this.requestRender();
        img.onerror = () => this.requestRender();
        this.imageObjectUrls.set(obj.id, url);
        this.imageCache.set(obj.id, img);
        img.src = url;
        void this.playAnimatedPicture(obj.id, obj.assetId!, url);
      })
      .catch(() => {
        // A missing or corrupted asset simply remains unavailable on canvas.
      })
      .finally(() => this.pendingImageLoads.delete(obj.id));
  }

  /** Moves a picture that has more than one frame, for as long as it is on the page. */
  private async playAnimatedPicture(objectId: string, assetId: string, url: string): Promise<void> {
    const { AssetManager } = await import('../assets/AssetManager');
    const blob = await AssetManager.getImage(assetId).catch(() => null);
    const picture = blob && await AnimatedPicture.open(blob, () => this.requestRender()).catch(() => null);
    if (!picture) return;
    // The page may have changed while the picture was opening.
    if (this.isDisposed || this.imageObjectUrls.get(objectId) !== url) { picture.stop(); return; }
    this.animatedPictures.set(objectId, picture);
    picture.play();
  }

  /**
   * YouTube videos are drawn straight onto the canvas as their poster image, so
   * they behave like any other object (drag, select, export) instead of needing a
   * DOM iframe layered over the board.
   */
  private renderYouTubeThumbnail(ctx: CanvasRenderingContext2D, obj: YouTubeVideoObject): void {
    if (obj.isInteractive) {
      // The Media DOM Layer will render the iframe over this space. 
      // We don't render the thumbnail under it during Play Mode so it doesn't flash or look weird.
      return;
    }

    ctx.save();
    ctx.translate(obj.x, obj.y);
    if (obj.rotation) {
      ctx.translate(obj.width / 2, obj.height / 2);
      ctx.rotate(obj.rotation);
      ctx.translate(-obj.width / 2, -obj.height / 2);
    }

    const img = this.getYouTubeThumbnail(obj);
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, obj.width, obj.height);
    } else {
      // Shown while the poster loads, and as the permanent fallback when it can't be fetched.
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, obj.width, obj.height);
    }

    this.renderPlayBadge(ctx, obj.width, obj.height);
    ctx.restore();
  }

  private renderWebAppPlaceholder(ctx: CanvasRenderingContext2D, obj: WebAppObject): void {
    if (obj.isInteractive) {
      // The Media DOM Layer renders the live iframe over this space. 
      // We skip drawing the placeholder in Interact Mode.
      return;
    }

    ctx.save();
    ctx.translate(obj.x, obj.y);
    if (obj.rotation) {
      ctx.translate(obj.width / 2, obj.height / 2);
      ctx.rotate(obj.rotation);
      ctx.translate(-obj.width / 2, -obj.height / 2);
    }

    // Draw placeholder background
    ctx.fillStyle = '#0f172a'; // slate-900
    ctx.fillRect(0, 0, obj.width, obj.height);
    
    // Draw border
    ctx.strokeStyle = '#334155'; // slate-700
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, obj.width, obj.height);

    // Draw title and URL
    ctx.fillStyle = '#f8fafc'; // slate-50
    ctx.font = 'bold 24px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(obj.title || 'Embedded Website', obj.width / 2, obj.height / 2 - 15);
    
    ctx.fillStyle = '#94a3b8'; // slate-400
    ctx.font = '16px Inter, sans-serif';
    ctx.fillText(obj.url, obj.width / 2, obj.height / 2 + 20);

    ctx.restore();
  }

  /**
   * Registers the <video> element backing a video object. The element is created
   * and owned by the engine; the renderer only paints its current frame.
   */
  public setVideoElement(objectId: string, element: HTMLVideoElement | null): void {
    if (element) {
      this.videoElements.set(objectId, element);
      if ('requestVideoFrameCallback' in element) {
        const callback = () => {
          if (this.videoElements.get(objectId) !== element) return;
          this.requestRender();
          (element as any).requestVideoFrameCallback(callback);
        };
        (element as any).requestVideoFrameCallback(callback);
      }
    } else {
      this.videoElements.delete(objectId);
    }
    this.requestRender();
  }

  public getVideoElement(objectId: string): HTMLVideoElement | undefined {
    return this.videoElements.get(objectId);
  }

  /**
   * Draws the live frame while a video plays, otherwise the poster still with a
   * play badge -- the same treatment as a YouTube object, so both read alike.
   */
  private renderVideoObject(ctx: CanvasRenderingContext2D, obj: VideoObject): void {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    if (obj.rotation) {
      ctx.translate(obj.width / 2, obj.height / 2);
      ctx.rotate(obj.rotation);
      ctx.translate(-obj.width / 2, -obj.height / 2);
    }

    const videoEl = this.videoElements.get(obj.id);
    const isPlaying = !!videoEl && !videoEl.paused && !videoEl.ended && videoEl.readyState >= 2;

    if (isPlaying && videoEl) {
      const prevSmoothing = ctx.imageSmoothingEnabled;
      const prevQuality = ctx.imageSmoothingQuality;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'low';

      ctx.drawImage(videoEl, 0, 0, obj.width, obj.height);
      
      ctx.imageSmoothingEnabled = prevSmoothing;
      ctx.imageSmoothingQuality = prevQuality;
      
      // Fallback: If no native callback, we must force the loop alive at 60fps
      if (!('requestVideoFrameCallback' in videoEl)) {
        this.videoNeedsFrame = true;
      }
    } else {
      const poster = this.getVideoPoster(obj);
      if (poster && poster.complete && poster.naturalWidth > 0) {
        ctx.drawImage(poster, 0, 0, obj.width, obj.height);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, obj.width, obj.height);
      }
      // A paused-but-started video keeps its frame; only badge it when stopped.
      if (!videoEl || videoEl.currentTime === 0) {
        this.renderPlayBadge(ctx, obj.width, obj.height);
      } else if (videoEl.readyState >= 2) {
        ctx.drawImage(videoEl, 0, 0, obj.width, obj.height);
        this.renderPlayBadge(ctx, obj.width, obj.height);
      }
    }

    if (videoEl && videoEl.currentTime > 0 && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
      const barH = Math.max(4, Math.min(8, obj.height * 0.015));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(0, obj.height - barH, obj.width, barH);
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, obj.height - barH, obj.width * Math.min(1, videoEl.currentTime / videoEl.duration), barH);
    }

    ctx.restore();
  }

  /**
   * Playback state for a media object, read from the live element if the engine
   * has one. Audio has no visual frame of its own, so the card is drawn from
   * these numbers rather than from the element.
   */
  private mediaState(objectId: string, duration: number): AudioCardState {
    const el = this.mediaElements.get(objectId);
    if (!el) return { playing: false, progress: 0, currentTime: 0 };
    const total = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
    const playing = !el.paused && !el.ended;
    if (playing) this.videoNeedsFrame = true; // keep the loop alive while the bar moves
    return {
      playing,
      progress: total > 0 ? Math.min(1, el.currentTime / total) : 0,
      currentTime: el.currentTime,
    };
  }

  /** Registers the <audio>/<video> element backing a media object. */
  public setMediaElement(objectId: string, element: HTMLMediaElement | null): void {
    if (element) this.mediaElements.set(objectId, element);
    else this.mediaElements.delete(objectId);
    this.requestRender();
  }

  public getMediaElement(objectId: string): HTMLMediaElement | undefined {
    return this.mediaElements.get(objectId);
  }

  private renderAudioObject(ctx: CanvasRenderingContext2D, obj: AudioObject): void {
    AudioCardRenderer.renderAudioCard(ctx, obj, this.mediaState(obj.id, obj.durationSeconds));
  }

  /**
   * Draws the current PDF page. The rasterised page arrives asynchronously, so
   * the poster captured at import stands in until it is ready -- the object is
   * never blank, and a page turn shows something immediately.
   */
  private renderPdfObject(ctx: CanvasRenderingContext2D, obj: PdfObject): void {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    if (obj.rotation) {
      ctx.translate(obj.width / 2, obj.height / 2);
      ctx.rotate(obj.rotation);
      ctx.translate(-obj.width / 2, -obj.height / 2);
    }

    // Paper, so a page with transparency still reads as a document.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, obj.width, obj.height);

    const page = PdfRenderer.getPage(obj, obj.currentPage);
    const quarterTurns = ((obj.pageRotation / 90) | 0) % 4;

    ctx.save();
    if (quarterTurns) {
      ctx.translate(obj.width / 2, obj.height / 2);
      ctx.rotate((quarterTurns * Math.PI) / 2);
      // Swap the frame for odd turns so the page still fills its box.
      const w = quarterTurns % 2 === 0 ? obj.width : obj.height;
      const h = quarterTurns % 2 === 0 ? obj.height : obj.width;
      ctx.translate(-w / 2, -h / 2);
      if (page) ctx.drawImage(page, 0, 0, w, h);
      else this.drawPdfPoster(ctx, obj, w, h);
    } else if (page) {
      ctx.drawImage(page, 0, 0, obj.width, obj.height);
    } else {
      this.drawPdfPoster(ctx, obj, obj.width, obj.height);
    }
    ctx.restore();

    // Page badge, so the teacher can see where they are without selecting it.
    if (obj.pageCount > 1) {
      const label = `${obj.currentPage} / ${obj.pageCount}`;
      ctx.font = '600 13px Inter, sans-serif';
      const textW = ctx.measureText(label).width;
      const bw = textW + 16;
      const bh = 22;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(obj.width - bw - 8, obj.height - bh - 8, bw, bh, 8);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, obj.width - bw / 2 - 8, obj.height - bh / 2 - 8);
    }

    ctx.strokeStyle = 'rgba(100, 116, 139, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, obj.width, obj.height);
    ctx.restore();
  }

  private drawPdfPoster(ctx: CanvasRenderingContext2D, obj: PdfObject, w: number, h: number): void {
    if (!obj.posterDataUrl) return;
    const key = `pdfposter_${obj.id}`;
    let img = this.imageCache.get(key);
    if (!img) {
      img = new Image();
      img.onload = () => this.requestRender();
      img.onerror = () => this.requestRender();
      img.src = obj.posterDataUrl;
      this.imageCache.set(key, img);
      return;
    }
    if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, 0, 0, w, h);
  }

  private renderImageAudioObject(ctx: CanvasRenderingContext2D, obj: ImageAudioObject): void {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    if (obj.rotation) {
      ctx.translate(obj.width / 2, obj.height / 2);
      ctx.rotate(obj.rotation);
      ctx.translate(-obj.width / 2, -obj.height / 2);
    }

    const pictureHeight = Math.max(0, obj.height - obj.playerHeight);
    const img = this.getImageAudioPicture(obj);

    if (img && img.complete && img.naturalWidth > 0) {
      // Non-destructive crop: the source rectangle changes, the file never does.
      const crop = obj.crop;
      if (crop) {
        ctx.drawImage(
          img,
          crop.x * img.naturalWidth,
          crop.y * img.naturalHeight,
          crop.width * img.naturalWidth,
          crop.height * img.naturalHeight,
          0,
          0,
          obj.width,
          pictureHeight
        );
      } else {
        ctx.drawImage(img, 0, 0, obj.width, pictureHeight);
      }
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, obj.width, pictureHeight);
    }

    AudioCardRenderer.renderSoundBadge(ctx, obj, this.mediaState(obj.id, obj.durationSeconds));
    ctx.restore();
  }

  /**
   * Picture for an image+audio object. Inline data URLs load directly; asset-
   * backed ones resolve through the media manager and trigger a redraw.
   */
  private getImageAudioPicture(obj: ImageAudioObject): HTMLImageElement | null {
    const key = `imgaudio_${obj.id}`;
    const cached = this.imageCache.get(key);
    if (cached) return cached;

    const img = new Image();
    img.onload = () => this.requestRender();
    img.onerror = () => this.requestRender();
    this.imageCache.set(key, img);

    if (obj.imageDataUrl) {
      img.src = obj.imageDataUrl;
    } else if (obj.imageAssetId) {
      void MediaManager.getObjectUrl(obj.imageAssetId).then((url) => {
        if (url) img.src = url;
      });
    }
    return null;
  }

  private getVideoPoster(obj: VideoObject): HTMLImageElement | null {
    const key = `poster_${obj.id}`;
    const cached = this.imageCache.get(key);
    if (cached) return cached;
    if (!obj.posterDataUrl) return null;

    const img = new Image();
    img.onload = () => this.requestRender();
    img.onerror = () => this.requestRender();
    img.src = obj.posterDataUrl;
    this.imageCache.set(key, img);
    return null;
  }

  private getYouTubeThumbnail(obj: YouTubeVideoObject): HTMLImageElement | null {
    const key = `yt_${obj.id}`;
    const cached = this.imageCache.get(key);
    if (cached) return cached;

    const img = new Image();
    // Required: the board is exported via toDataURL, and a non-CORS image would
    // taint the canvas and make every export fail.
    img.crossOrigin = 'anonymous';
    img.onload = () => this.requestRender();
    img.onerror = () => this.requestRender(); // fall through to the placeholder
    img.src = obj.thumbnail || `https://img.youtube.com/vi/${obj.videoId}/hqdefault.jpg`;
    this.imageCache.set(key, img);
    return null;
  }

  private renderPlayBadge(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const badgeW = Math.max(28, Math.min(width * 0.22, 72));
    const badgeH = badgeW * 0.7;
    const x = (width - badgeW) / 2;
    const y = (height - badgeH) / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 0, 0, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, badgeW, badgeH, badgeH * 0.28);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    const cx = x + badgeW / 2;
    const cy = y + badgeH / 2;
    const t = badgeH * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx - t * 0.8, cy - t);
    ctx.lineTo(cx - t * 0.8, cy + t);
    ctx.lineTo(cx + t, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /**
   * Renders the interactive overlay (active drawing preview, shape preview, selection box, marquee, and eraser cursor).
   */
  private renderOverlay(): void {
    if (!this.overlayCanvas || !this.overlayCtx) {
      if (this.isOverlayDirty && !this.overlayCanvas) {
        this.isDirty = true;
      }
      return;
    }

    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);

    ctx.save();
    
    // Draw spotlight first so it covers everything underneath but ui stays on top
    if (this.spotlightPosition) {
      const screenPos = this.transformer.worldToScreen(this.spotlightPosition);
      
      // Draw dimming background
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
      
      // Punch out the circle
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(screenPos.x * this.dpr, screenPos.y * this.dpr, this.spotlightRadius * this.transformer.getZoom() * this.dpr, 0, Math.PI * 2);
      ctx.fill();
      
      // Add a soft glow ring inside
      ctx.globalCompositeOperation = 'source-over';
      const gradient = ctx.createRadialGradient(
        screenPos.x * this.dpr, screenPos.y * this.dpr, Math.max(0, this.spotlightRadius * this.transformer.getZoom() - 10) * this.dpr,
        screenPos.x * this.dpr, screenPos.y * this.dpr, this.spotlightRadius * this.transformer.getZoom() * this.dpr
      );
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0.3)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(screenPos.x * this.dpr, screenPos.y * this.dpr, this.spotlightRadius * this.transformer.getZoom() * this.dpr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw magnifier
    if (this.magnifierPosition && this.canvas) {
      const screenPos = this.transformer.worldToScreen(this.magnifierPosition);
      const magRadius = this.magnifierRadius * this.transformer.getZoom() * this.dpr;
      const mX = screenPos.x * this.dpr;
      const mY = screenPos.y * this.dpr;

      ctx.save();
      // Drop shadow for the lens
      ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
      ctx.shadowBlur = 15 * this.dpr;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 10 * this.dpr;
      ctx.beginPath();
      ctx.arc(mX, mY, magRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent'; // reset

      // Clip to lens circle
      ctx.beginPath();
      ctx.arc(mX, mY, magRadius, 0, Math.PI * 2);
      ctx.clip();

      // Clear the background so we aren't blending with anything underneath the overlay
      ctx.clearRect(mX - magRadius, mY - magRadius, magRadius * 2, magRadius * 2);

      // Draw magnified portion of the main canvas
      const sx = mX - (magRadius / this.magnifierZoom);
      const sy = mY - (magRadius / this.magnifierZoom);
      const sw = (magRadius * 2) / this.magnifierZoom;
      const sh = (magRadius * 2) / this.magnifierZoom;

      ctx.drawImage(
        this.canvas,
        sx, sy, sw, sh,
        mX - magRadius, mY - magRadius, magRadius * 2, magRadius * 2
      );

      // Inner shadow/glow to give glass effect
      const gradient = ctx.createRadialGradient(mX - magRadius * 0.3, mY - magRadius * 0.3, 0, mX, mY, magRadius);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
      gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
      gradient.addColorStop(0.8, 'rgba(0, 0, 0, 0.0)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(mX, mY, magRadius, 0, Math.PI * 2);
      ctx.fill();

      // Border
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * this.dpr;
      ctx.stroke();

      ctx.restore();
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.transformer.applyToContext(ctx, this.dpr);

    const symmetry = this.art?.symmetry;
    if (symmetry) drawSymmetryGuides(ctx, symmetry, this.transformer.getVisibleWorldBounds(this.width, this.height), this.transformer.getZoom());
    const moves = symmetry ? symmetryMoves(symmetry) : [];

    // 1. Render active in-progress strokes in world coordinates
    for (const stroke of this.activeStrokes.values()) {
      if (stroke.points.length > 0) {
        StrokeRenderer.renderActiveStroke(
          ctx,
          stroke.tool,
          stroke.points,
          stroke.color,
          stroke.width,
          stroke.opacity,
          stroke.penId,
          stroke.penSettings
        );
        for (const move of moves) {
          StrokeRenderer.renderActiveStroke(ctx, stroke.tool, stroke.points.map(move), stroke.color, stroke.width, stroke.opacity, stroke.penId, stroke.penSettings);
        }
      }
    }

    // 2. Render active shape in progress
    if (this.activeShapeParams) {
      const shape = this.activeShapeParams;
      ShapeRenderer.renderActiveShapePreview(ctx, shape);
      if (symmetry) eachSymmetryView(ctx, symmetry, () => ShapeRenderer.renderActiveShapePreview(ctx, shape));
    }

    // 3. Render selection bounding box & handles
    const zoom = this.transformer.getZoom();
    if (this.selectionBox) {
      SelectionRenderer.renderSelectionBox(ctx, this.selectionBox, zoom, this.activeHandle);
    }

    if (this.compassReadout) {
      const c = this.compassReadout;
      const p = this.transformer.worldToScreen({ x: c.centerX, y: c.centerY });
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.font = 'bold 13px sans-serif';
      const label = measurements(c);
      const w = ctx.measureText(label).width + 24;
      const x = Math.max(4, Math.min(this.width - w - 4, p.x - w / 2));
      const y = p.y < 85 ? p.y + 34 : p.y - 76;
      ctx.fillStyle = '#282455';
      ctx.fillRect(x, y, w, 34);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + 12, y + 17);
      ctx.restore();
    }

    // 4. Render marquee box
    if (this.marqueeBox) {
      SelectionRenderer.renderMarqueeBox(ctx, this.marqueeBox, zoom);
    }

    // 5. Render eraser preview in screen coordinates
    if (this.eraserPreview) {
      ctx.restore();
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      StrokeRenderer.renderEraserPreview(
        ctx,
        this.eraserPreview.x,
        this.eraserPreview.y,
        this.eraserPreview.radius
      );
    }

    // 6. Render Ruler Snap Indicators in world coordinates
    for (const indicator of this.snapIndicators) {
      ctx.fillStyle = '#3b82f6'; // subtle blue indicator
      ctx.beginPath();
      ctx.arc(indicator.x, indicator.y, 5 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 / zoom;
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Renders classroom background grids, dot matrices, or ruled lines.
   */
  private renderBackgroundPattern(ctx: CanvasRenderingContext2D): void {
    if (this.backgroundType === 'plain') return;

    const bounds = this.transformer.getVisibleWorldBounds(this.width, this.height);
    const zoom = this.transformer.getZoom();

    // Adapt grid spacing to zoom level to maintain clean visuals
    let spacing = 40;
    if (zoom < 0.5) spacing = 80;
    if (zoom > 2.5) spacing = 20;

    const startX = Math.floor(bounds.minX / spacing) * spacing;
    const endX = Math.ceil(bounds.maxX / spacing) * spacing;
    const startY = Math.floor(bounds.minY / spacing) * spacing;
    const endY = Math.ceil(bounds.maxY / spacing) * spacing;

    ctx.save();

    if (this.backgroundType === 'graph') {
      graphPaper(ctx, bounds, zoom);
    } else if (this.backgroundType === 'handwriting') {
      const guide = 24;
      const band = guide * 4;
      const firstBand = Math.floor(bounds.minY / band) * band;

      ctx.lineWidth = 1 / zoom;
      for (let base = firstBand; base <= bounds.maxY; base += band) {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.28)';
        ctx.beginPath();
        ctx.moveTo(bounds.minX, base);
        ctx.lineTo(bounds.maxX, base);
        ctx.moveTo(bounds.minX, base + guide * 2);
        ctx.lineTo(bounds.maxX, base + guide * 2);
        ctx.stroke();

        ctx.setLineDash([5 / zoom, 5 / zoom]);
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.20)';
        ctx.beginPath();
        ctx.moveTo(bounds.minX, base + guide);
        ctx.lineTo(bounds.maxX, base + guide);
        ctx.moveTo(bounds.minX, base + guide * 3);
        ctx.lineTo(bounds.maxX, base + guide * 3);
        ctx.stroke();
      }

      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.moveTo(64, bounds.minY);
      ctx.lineTo(64, bounds.maxY);
      ctx.stroke();
    } else if (this.backgroundType === 'grid') {
      ctx.strokeStyle = this.background === '#1e293b' || this.background === '#1e382b' 
        ? 'rgba(255, 255, 255, 0.08)' 
        : 'rgba(0, 0, 0, 0.06)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();

      for (let x = startX; x <= endX; x += spacing) {
        ctx.moveTo(x, bounds.minY);
        ctx.lineTo(x, bounds.maxY);
      }
      for (let y = startY; y <= endY; y += spacing) {
        ctx.moveTo(bounds.minX, y);
        ctx.lineTo(bounds.maxX, y);
      }
      ctx.stroke();
    } else if (this.backgroundType === 'dots') {
      ctx.fillStyle = this.background === '#1e293b' || this.background === '#1e382b' 
        ? 'rgba(255, 255, 255, 0.15)' 
        : 'rgba(0, 0, 0, 0.15)';
      const dotRadius = Math.max(1, 1.5 / zoom);

      for (let x = startX; x <= endX; x += spacing) {
        for (let y = startY; y <= endY; y += spacing) {
          ctx.beginPath();
          ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.backgroundType === 'lines') {
      ctx.strokeStyle = this.background === '#1e293b' || this.background === '#1e382b' 
        ? 'rgba(255, 255, 255, 0.09)' 
        : 'rgba(0, 0, 0, 0.07)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();

      for (let y = startY; y <= endY; y += spacing) {
        ctx.moveTo(bounds.minX, y);
        ctx.lineTo(bounds.maxX, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Exports the entire canvas viewport or bounding box to an image blob.
   */
  public async exportToBlob(type: string = 'image/png', quality: number = 0.95): Promise<Blob | null> {
    return new Promise((resolve) => {
      // Force a full clean render first
      this.renderMainScene();
      this.canvas.toBlob((blob) => resolve(blob), type, quality);
    });
  }

  public exportToDataURL(type: string = 'image/png', quality: number = 0.95): string {
    this.renderMainScene();
    return this.canvas.toDataURL(type, quality);
  }

  public dispose(): void {
    this.isDisposed = true;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    for (const url of this.imageObjectUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.imageObjectUrls.clear();
    for (const picture of this.animatedPictures.values()) picture.stop();
    this.animatedPictures.clear();
    this.pendingImageLoads.clear();
    this.cancelFills();
  }
}
