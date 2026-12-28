import { isPlayableMedia } from '../media/MediaObject';
import { CoordinateTransformer, CanvasRenderer, TextRenderer } from '../canvas';
import { CommandManager } from './CommandManager';
import { HandwritingGrouping } from './HandwritingGrouping';
import { InputManager } from '../input/InputManager';
import type { PointerManager } from '../input/PointerManager';
import type { InputRouter } from '../input/InputRouter';
import type { InputSettings } from '../input/InputSettings';
import { RulerSnapper } from './RulerSnapper';
import { StorageService } from '../services/StorageService';
import { MediaManager } from '../media/MediaManager';
import { AssetManager } from '../assets/AssetManager';
import { ObjectManager } from '../objects/ObjectManager';
import { GroupManager } from '../objects/GroupManager';
import { TransformObjectsCommand } from './commands/TransformObjectsCommand';
import { ITool } from './tools/ITool';
import { PenFamilyTool } from './tools/PenFamilyTool';
import { MarkerTool } from './tools/MarkerTool';
import { EraserTool } from './tools/EraserTool';
import { ShapeTool } from './tools/ShapeTool';
import { SelectTool } from './tools/SelectTool';
import { PanTool } from './tools/PanTool';
import { TextTool } from './tools/TextTool';
import { LaserTool } from './tools/LaserTool';
import { SpotlightTool } from './tools/SpotlightTool';
import { MagicPenTool } from './tools/MagicPenTool';
import { PencilTool } from './tools/PencilTool';
import { BrushTool } from './tools/BrushTool';
import { CrayonTool } from './tools/CrayonTool';
import { HighlighterTool } from './tools/HighlighterTool';
import { MagicEraserTool } from './tools/MagicEraserTool';
import { EyedropperTool } from './tools/EyedropperTool';
import { FillTool } from './tools/FillTool';
import { SmudgeTool } from './tools/SmudgeTool';
import { PalmEraserTool } from './tools/PalmEraserTool';
import { ClearPageCommand } from './commands/ClearPageCommand';
import { DeleteObjectsCommand } from './commands/DeleteObjectsCommand';
import { AddObjectCommand } from './commands/AddObjectCommand';
import { ReorderObjectsCommand, ReorderAction } from './commands/ReorderObjectsCommand';
import { ChangeStyleCommand, StylePatch } from './commands/ChangeStyleCommand';
import { UpdateTextContentCommand } from './commands/UpdateTextContentCommand';
import { ConvertStrokesToTextCommand } from './commands/ConvertStrokesToTextCommand';
import { AreaEraseCommand } from './commands/AreaEraseCommand';
import { ChangeObjectStateCommand } from './commands/ChangeObjectStateCommand';
import { HitTest } from './HitTest';
import { insertInLayer, isPaintFill } from '../art/layers';
import { symmetryCopies } from '../art/symmetry';
import { createTextObject } from '../models';
import {
  BoundingBox,
  WhiteboardObject,
  TextObject,
  FreehandStroke,
  ShapeObject,
  ImageObject,
  ToolType,
  ToolSettings,
  CanvasBackgroundType,
  EngineCallbacks,
  ViewportTransform,
  HistoryState,
  ICommand,
  TextEditRequest,
  Point,
} from '../types';
import { clamp, getCombinedBoundingBox, calculateBoundingBox, generateId } from '../utils';

export interface WhiteboardEngineOptions {
  canvas: HTMLCanvasElement;
  overlayCanvas?: HTMLCanvasElement;
  initialObjects?: WhiteboardObject[];
  initialSettings?: Partial<ToolSettings>;
  callbacks?: EngineCallbacks;
}

export class WhiteboardEngine {
  private canvasElement: HTMLCanvasElement;
  private transformer: CoordinateTransformer;
  private renderer: CanvasRenderer;
  private inputManager: InputManager;
  private commandManager: CommandManager;
  private rulerSnapper: RulerSnapper;
  private objectManager: ObjectManager;
  // Object URLs for local video blobs, revoked on dispose.
  private videoObjectUrls: Map<string, string> = new Map();
  private startingMedia: Set<string> = new Set();

  // Tools registry
  private tools: Map<ToolType, ITool> = new Map();
  private palmEraserTool = new PalmEraserTool();
  private activeToolType: ToolType = 'pen';

  // Tool settings
  private settings: ToolSettings = {
    autoGrouping: 'words',
    tool: 'pen',
    activePenId: 'fine',
    color: '#1e293b',
    penWidth: 4,
    pencilWidth: 3,
    brushWidth: 12,
    crayonWidth: 16,
    highlighterWidth: 24,
    markerWidth: 24,
    eraserWidth: 28,
    markerOpacity: 0.4,
    opacity: 1.0,
    smoothingLevel: 'medium',
    eraserMode: 'stroke',
    shapeType: 'rectangle',
    shapeFillColor: 'transparent',
    shapeStrokeStyle: 'solid',
    shapeStrokeWidth: 3,
    textFontSize: 28,
    textFontFamily: 'Inter, sans-serif',
    textFontWeight: 'normal',
    textFontStyle: 'normal',
    textUnderline: false,
    textAlign: 'left',
    textColor: '#1e293b',
    magicPenMode: 'auto',
    magicPenDuration: 3000,
    magicPenMagnification: 2.0,
  };

  // Document objects in current page
  private objects: WhiteboardObject[] = [];
  private handwritingGrouping = new HandwritingGrouping();
  private background: string = '#ffffff';
  private backgroundType: CanvasBackgroundType = 'plain';

  // Selection state
  private selectedIds: Set<string> = new Set();

  // Teaching Tools State
  private transientStrokes: FreehandStroke[] = [];
  /** The history step each piece of fading ink was written after, so Undo takes back the newest thing first. */
  private inkWrittenAfter = new WeakMap<FreehandStroke, ICommand | undefined>();
  private inkFaded?: ReturnType<typeof setTimeout>;
  private spotlightPosition: Point | null = null;
  private spotlightRadius: number = 150;
  private magnifierPosition: Point | null = null;
  private magnifierRadius: number = 150;
  
  // Keyboard State
  private additiveSelection = false;
  private spacePressed: boolean = false;

  // Callbacks to UI
  private callbacks: EngineCallbacks = {};

  constructor(options: WhiteboardEngineOptions) {
    this.canvasElement = options.canvas;
    this.callbacks = options.callbacks || {};

    if (options.initialSettings) {
      this.settings = { ...this.settings, ...options.initialSettings };
      this.activeToolType = this.settings.tool;
    }

    if (options.initialObjects) {
      this.objects = [...options.initialObjects];
    }

    // 1. Initialize Transformation Matrix
    this.transformer = new CoordinateTransformer();

    // 2. Initialize Canvas Renderer
    this.renderer = new CanvasRenderer({
      canvas: options.canvas,
      overlayCanvas: options.overlayCanvas,
      transformer: this.transformer,
      onFloodFillResult: async (result) => {
        const { pageTurns } = this;
        const assetId = await AssetManager.addImage(result.blob, 'image/png', { includeInLibrary: false });
        const now = Date.now();
        const imageObject = {
          id: generateId('fill'),
          type: 'image' as const,
          x: result.x,
          y: result.y,
          width: result.width,
          height: result.height,
          rotation: 0,
          zIndex: 0,
          visible: true,
          locked: false,
          assetId,
          mimeType: 'image/png',
          originalWidth: result.originalWidth,
          originalHeight: result.originalHeight,
          createdAt: now,
          updatedAt: now,
          ...(result.art ? { artLayer: 'colour' as const, artStep: this.settings.art?.step, metadata: { artFill: true } } : {}),
        };
        // The page may have been turned while the colour was being stored.
        if (pageTurns !== this.pageTurns) return;
        if (result.art && this.recolour(imageObject, result.point)) return;
        this.commandManager.execute(new AddObjectCommand(
          imageObject,
          () => this.getObjects(),
          (objects) => this.setObjects(objects),
          'Flood Fill',
        ));
      },
    });
    this.renderer.setObjects(this.objects);
    HitTest.paintedAt = (fill, point) => this.renderer.paintedAt(fill, point);

    // 3. Register Tools
    this.registerTools();

    // 4. Initialize Command / History Stack
    this.commandManager = new CommandManager(50, (state: HistoryState) => this.reportHistory(state));

    // 5. Initialize Ruler Snapper
    this.rulerSnapper = new RulerSnapper(this);

    // 6. Initialize unified pen/touch/palm/mouse input engine.
    const inputElement = options.overlayCanvas || options.canvas;
    this.inputManager = new InputManager(inputElement, this, () => {
        this.render();
        this.notifyViewportChange();
    });

    // 7. Initialize Object Manager
    this.objectManager = new ObjectManager(this);
  }

  private registerTools(): void {
    // The pen slot is now the whole pen family; behaviour comes from the active
    // PenPreset rather than from this registration.
    this.tools.set('pen', new PenFamilyTool());
    this.tools.set('marker', new MarkerTool());
    this.tools.set('eraser', new EraserTool());
    this.tools.set('shape', new ShapeTool());
    this.tools.set('select', new SelectTool());
    this.tools.set('pan', new PanTool());
    this.tools.set('text', new TextTool());
    this.tools.set('laser', new LaserTool());
    this.tools.set('spotlight', new SpotlightTool());
    this.tools.set('magic_pen', new MagicPenTool('magnifier'));
    this.tools.set('pencil', new PencilTool());
    this.tools.set('brush', new BrushTool());
    this.tools.set('crayon', new CrayonTool());
    this.tools.set('highlighter', new HighlighterTool());
    this.tools.set('magic_eraser', new MagicEraserTool());
    this.tools.set('eyedropper', new EyedropperTool());
    this.tools.set('fill', new FillTool());
    this.tools.set('smudge', new SmudgeTool());
  }

  // --- Getters & Accessors ---

  public getTransformer(): CoordinateTransformer {
    return this.transformer;
  }

  public getRenderer(): CanvasRenderer {
    return this.renderer;
  }

  public getRulerSnapper(): RulerSnapper {
    return this.rulerSnapper;
  }

  public getCanvas(): HTMLCanvasElement {
    return this.canvasElement;
  }

  public getPointerManager(): PointerManager {
    return this.inputManager.getPointerManager();
  }

  public getInputRouter(): InputRouter {
    return this.inputManager.getRouter();
  }

  public getInputSettings(): InputSettings {
    return this.inputManager.getSettings();
  }

  public getCommandManager(): CommandManager {
    return this.commandManager;
  }

  public getObjectManager(): ObjectManager {
    return this.objectManager;
  }

  /** While set, a tap adds to the selection instead of replacing it. Touch has
   *  no Shift key, so this is the only way to build a multi-object selection. */
  public setAdditiveSelection(active: boolean): void {
    this.additiveSelection = active;
  }

  public isAdditiveSelection(): boolean {
    return this.additiveSelection;
  }

  public isSpacePressed(): boolean {
    return this.spacePressed;
  }

  public setSpacePressed(pressed: boolean): void {
    this.spacePressed = pressed;
  }

  public getActiveTool(): ITool | undefined {
    return this.tools.get(this.activeToolType);
  }

  public getTool(toolType: ToolType): ITool | undefined {
    return this.tools.get(toolType);
  }

  public getPalmEraserTool(): ITool {
    return this.palmEraserTool;
  }

  public getActiveToolType(): ToolType {
    return this.activeToolType;
  }

  public setActiveTool(toolType: ToolType): void {
    if (this.activeToolType === toolType) return;
    this.handwritingGrouping.reset();

    const oldTool = this.getActiveTool();
    if (oldTool && oldTool.onDeactivate) {
      oldTool.onDeactivate(this);
    }

    this.activeToolType = toolType;
    this.settings.tool = toolType;

    // Clear marquee/previews when switching tools
    this.renderer.clearOverlay();

    // Deselect if switching to a drawing tool
    if (toolType !== 'select') {
      this.clearSelection();
    }

    if (this.callbacks.onToolChange) {
      this.callbacks.onToolChange(toolType);
    }
  }

  public setTool(toolType: ToolType): void {
    this.setActiveTool(toolType);
  }

  public getToolSettings(): ToolSettings {
    return { ...this.settings };
  }

  public updateToolSettings(newSettings: Partial<ToolSettings>): void {
    this.handwritingGrouping.reset();
    const { activePenId, magicPenMode, magicPenMagnification } = this.settings;
    this.settings = { ...this.settings, ...newSettings };
    if ('art' in newSettings) this.renderer.setArtView(this.settings.art);
    // Leaving the Magic Pen's spotlight or magnifier brings the whole page back.
    if (this.settings.activePenId !== activePenId || this.settings.magicPenMode !== magicPenMode) {
      if (this.spotlightPosition) this.setSpotlight(null);
      if (this.magnifierPosition) this.setMagnifier(null);
    }
    if (this.magnifierPosition && magicPenMagnification !== this.settings.magicPenMagnification) {
      this.setMagnifier(this.magnifierPosition, this.magnifierRadius, this.settings.magicPenMagnification);
    }
    if (newSettings.tool) {
      this.setActiveTool(newSettings.tool);
    }
  }

  public getObjects(): WhiteboardObject[] {
    return [...this.objects];
  }

  // --- Selection Methods ---

  public getSelectedIds(): string[] {
    return Array.from(this.selectedIds);
  }

  public getSelectedObjects(): WhiteboardObject[] {
    return this.objects.filter((obj) => this.selectedIds.has(obj.id));
  }

  public isSelected(id: string): boolean {
    return this.selectedIds.has(id);
  }

  public setSelectedIds(ids: string[]): void {
    this.selectedIds = new Set(ids);
    this.updateSelectionVisuals();
    if (this.callbacks.onSelectionChange) {
      this.callbacks.onSelectionChange(this.getSelectedIds());
    }
  }

  public toggleSelection(id: string): void {
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
    } else {
      this.selectedIds.add(id);
    }
    this.updateSelectionVisuals();
    if (this.callbacks.onSelectionChange) {
      this.callbacks.onSelectionChange(this.getSelectedIds());
    }
  }

  public clearSelection(): void {
    if (this.selectedIds.size === 0) return;
    this.selectedIds.clear();
    this.updateSelectionVisuals();
    if (this.callbacks.onSelectionChange) {
      this.callbacks.onSelectionChange(this.getSelectedIds());
    }
  }

  public selectAll(): void {
    const selectableObjects = this.objects.filter(o => !o.locked);
    if (selectableObjects.length === 0) return;

    this.selectedIds = this.objectManager.getEffectiveSelection(new Set(selectableObjects.map(o => o.id)));
    this.updateSelectionVisuals();
    if (this.callbacks.onSelectionChange) {
      this.callbacks.onSelectionChange(this.getSelectedIds());
    }
  }

  public nudgeSelected(dx: number, dy: number): void {
    const selectedIds = this.getSelectedIds();
    if (selectedIds.length === 0) return;

    // Get all affected objects including children of selected groups
    const allAffected = GroupManager.getAllAffectedObjects(selectedIds, this.objects);
    
    if (allAffected.length === 0) return;

    const snapshot = JSON.parse(JSON.stringify(allAffected)) as typeof allAffected;
    
    const updatedObjects = snapshot.map(obj => {
      if (obj.type === 'shape' || obj.type === 'text' || obj.type === 'image' || obj.type === 'youtubeVideo' || obj.type === 'webApp' || obj.type === 'video' || obj.type === 'audio' || obj.type === 'image-audio' || obj.type === 'pdf' || obj.type === 'teaching-tool' || obj.type === 'compass' || obj.type === 'circle' || obj.type === 'arc') {
        const newObj = { ...obj } as any;
        newObj.x = obj.x + dx;
        newObj.y = obj.y + dy;
        if (newObj.centerX !== undefined && newObj.centerY !== undefined) {
          newObj.centerX += dx;
          newObj.centerY += dy;
        }
        if (newObj.points) {
          newObj.points = newObj.points.map((p: any) => ({ ...p, x: p.x + dx, y: p.y + dy }));
        }
        return newObj;
      } else if (obj.type === 'stroke') {
        const stroke = { ...obj } as any;
        stroke.x = obj.x + dx;
        stroke.y = obj.y + dy;
        stroke.points = stroke.points.map((p: any) => ({
          ...p,
          x: p.x + dx,
          y: p.y + dy,
        }));
        return stroke;
      }
      return obj;
    });

    const cmd = new TransformObjectsCommand(
      allAffected,
      updatedObjects,
      () => this.getObjects(),
      (objs: any[]) => this.setObjects(objs),
      'Nudge'
    );
    this.getCommandManager().execute(cmd);
    
    // update visuals
    const newBox = getCombinedBoundingBox(updatedObjects, 4 / this.getTransformer().getZoom());
    this.renderer.setSelectionBox(newBox, null);
  }

  public updateSelectionVisuals(): void {
    const selected = this.getSelectedObjects();
    const zoom = this.transformer.getZoom();
    const box = getCombinedBoundingBox(selected, 4 / zoom, this.objects);
    this.renderer.setSelectionBox(box);
  }

  // --- Object Lifecycle & Mutation ---

  /** Marks a new drawing with the Art Studio layer in use. Outside Art Studio nothing changes. */
  public onArtLayer<T extends WhiteboardObject>(object: T): T {
    const { art } = this.settings;
    return art && !object.artLayer ? { ...object, artLayer: art.layer, ...(art.step ? { artStep: art.step } : {}) } : object;
  }

  /** Adds a line or shape with its mirror or radial copies, in one undoable step. */
  private addWithCopies(object: FreehandStroke | ShapeObject): boolean {
    const symmetry = this.settings.art?.symmetry;
    if (!symmetry) return false;
    this.replaceObjects([object, ...symmetryCopies(object, symmetry)].reduce(insertInLayer, this.getObjects()), 'Draw in symmetry');
    return true;
  }

  /** One undoable change from the page as it is to the page as given. */
  public replaceObjects(after: WhiteboardObject[], name: string): void {
    this.commandManager.execute(new AreaEraseCommand(this.getObjects(), after, (objects) => this.setObjects(objects), name));
  }

  /** Keeps smudged colour as one picture in place of the colouring it was made from. */
  public async commitSmudge(): Promise<void> {
    const { pageTurns } = this, smudge = this.renderer.currentSmudge();
    const baked = await this.renderer.bakeSmudge();
    if (!baked) { this.renderer.dropSmudge(); return; }
    const assetId = await AssetManager.addImage(baked.blob, 'image/png', { includeInLibrary: false });
    const now = Date.now();
    const picture: ImageObject = {
      id: generateId('smudge'), type: 'image', x: baked.x, y: baked.y, width: baked.width, height: baked.height, rotation: 0, zIndex: 0,
      visible: true, locked: false, assetId, mimeType: 'image/png', originalWidth: baked.originalWidth, originalHeight: baked.originalHeight,
      createdAt: now, updatedAt: now, artLayer: 'colour', artStep: baked.artStep, metadata: { artSmudge: true },
    };
    await this.renderer.primeImage(picture.id, baked.blob);
    if (this.renderer.currentSmudge() !== smudge) return;
    const before = this.getObjects(), used = new Set(baked.ids);
    const last = before.reduce((at, object, i) => used.has(object.id) ? i : at, -1);
    // Undone or turned away from while the picture was being stored: leave the page as it is now.
    if (pageTurns === this.pageTurns && before.filter((object) => used.has(object.id)).length === used.size) {
      this.replaceObjects(before.flatMap((object, i) => i === last ? [{ ...picture, zIndex: object.zIndex }] : used.has(object.id) ? [] : [object]), 'Smudge');
    }
    this.renderer.dropSmudge();
  }

  /** Pouring a new colour into the same shape replaces the old paint instead of piling up under it. */
  private recolour(fill: WhiteboardObject, point: Point): boolean {
    const near = 4 / this.transformer.getZoom();
    const old = this.objects.find((object) => isPaintFill(object) && object.visible && !object.rotation
      && (['x', 'y', 'width', 'height'] as const).every((key) => Math.abs(object[key] - fill[key]) <= near)
      && HitTest.hitTestObject(point, object, 0));
    if (!old) return false;
    const before = this.getObjects();
    const after = before.map((object) => object === old ? { ...fill, zIndex: old.zIndex } : object);
    this.commandManager.execute(new AreaEraseCommand(before, after, (objects) => this.setObjects(objects)));
    return true;
  }

  /** One undoable change to the state of several objects, such as hiding a layer or locking a picture. */
  public changeObjects(ids: string[], state: Partial<WhiteboardObject>, name: string): void {
    if (!ids.length) return;
    this.commandManager.execute(new ChangeObjectStateCommand(ids, state, name,
      () => this.getObjects(), (objects) => this.setObjects(objects)));
  }

  /** Changes an object and moves it to where its layer belongs, in one undoable step. */
  public placeOnLayer(object: WhiteboardObject, name: string): void {
    const before = this.getObjects();
    const after = insertInLayer(before.filter((other) => other.id !== object.id), object);
    this.commandManager.execute(new AreaEraseCommand(before, after, (objects) => this.setObjects(objects), name));
  }

  public commitHandwritingStroke(drawn: FreehandStroke, source: string, startedAt: number): void {
    const stroke = this.onArtLayer(drawn);
    if (this.addWithCopies(stroke)) return;
    const mode = this.settings.autoGrouping ?? 'words';
    const command = this.handwritingGrouping.command(stroke, source, startedAt, mode,
      () => this.getObjects(), (objects) => this.setObjects(objects));
    this.commandManager.execute(command);
    this.handwritingGrouping.remember(stroke, source, mode);
  }

  public addObject(obj: WhiteboardObject): void {
    this.handwritingGrouping.reset();
    // Pictures and other media keep their own place under the drawing.
    const drawn = obj.type === 'stroke' || obj.type === 'shape' ? this.onArtLayer(obj) : obj;
    if ((drawn.type === 'stroke' || drawn.type === 'shape') && this.addWithCopies(drawn)) return;
    const command = new AddObjectCommand(
      drawn,
      () => this.getObjects(),
      (objs) => this.setObjects(objs)
    );
    this.commandManager.execute(command);
  }

  public deleteObject(id: string): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj) return;

    const command = new DeleteObjectsCommand(
      [obj],
      () => this.getObjects(),
      (objs) => this.setObjects(objs)
    );
    this.commandManager.execute(command);
  }

  public setObjects(objects: WhiteboardObject[], notify: boolean = true): void {
    this.handwritingGrouping.reset();
    const nextIds = new Set(objects.map((object) => object.id));
    for (const previous of this.objects) {
      if (nextIds.has(previous.id)) continue;
      if (previous.type === 'video') {
        this.disposeVideoObject(previous.id);
      } else if (previous.type === 'audio' || previous.type === 'image-audio') {
        const assetId = previous.type === 'audio' ? previous.mediaId : previous.audioMediaId;
        this.disposeAudioObject(previous.id);
        MediaManager.releaseObjectUrl(assetId);
      }
    }
    this.objects = [...objects];
    
    // Prune selected IDs that no longer exist
    const validIds = new Set(objects.map((o) => o.id));
    let selectionChanged = false;
    for (const id of this.selectedIds) {
      if (!validIds.has(id)) {
        this.selectedIds.delete(id);
        selectionChanged = true;
      }
    }

    this.updateSelectionVisuals();

    if (selectionChanged && this.callbacks.onSelectionChange) {
      this.callbacks.onSelectionChange(this.getSelectedIds());
    }

    if (notify && this.callbacks.onDocumentChange) {
      this.callbacks.onDocumentChange(objects);
    }
    
    this.renderer.setObjects(this.objects);
    this.renderer.setTransientStrokes(this.transientStrokes);
    this.renderer.setSpotlight(this.spotlightPosition, this.spotlightRadius);
    this.renderer.setMagnifier(this.magnifierPosition, this.magnifierRadius, this.settings.magicPenMagnification);
  }

  public updateObjectsSilently(objects: WhiteboardObject[]): void {
    const updatedMap = new Map(objects.map((o) => [o.id, o]));
    this.objects = this.objects.map((o) => updatedMap.get(o.id) || o);
    this.renderer.setObjects(this.objects);
    // Used during active dragging/resizing so we don't trigger heavy history saves or react state updates
  }

  // --- Teaching Tools Methods ---
  public addTransientStroke(stroke: FreehandStroke): void {
    this.transientStrokes.push(stroke);
    this.renderer.setTransientStrokes(this.transientStrokes);
    if (stroke.penId === 'magic') {
      this.inkWrittenAfter.set(stroke, this.commandManager.last());
      this.reportHistory();
    }
  }

  /** Magic Pen ink that has not faded yet, oldest first. The laser is a pointer, not something to undo. */
  private fadingInk(): FreehandStroke[] {
    return this.transientStrokes.filter((stroke) => stroke.penId === 'magic' && this.inkTimeLeft(stroke) > 0);
  }

  private inkTimeLeft(stroke: FreehandStroke): number {
    return stroke.createdAt + (stroke.maxAge ?? 0) - Date.now();
  }

  /** Fading ink can be undone too, so Undo stays available until the last of it has gone. */
  private reportHistory(state: HistoryState = this.commandManager.getState()): void {
    clearTimeout(this.inkFaded);
    const left = Math.max(0, ...this.fadingInk().map((stroke) => this.inkTimeLeft(stroke)));
    if (left > 0) this.inkFaded = setTimeout(() => this.reportHistory(), left);
    this.callbacks.onHistoryChange?.({ ...state, canUndo: state.canUndo || left > 0 });
  }

  /** Fading ink belongs to the page it was written on, and Clear takes it away with the rest. */
  public clearFadingInk(): void {
    if (this.transientStrokes.length === 0) return;
    this.setTransientStrokes([]);
    this.reportHistory();
  }

  public getTransientStrokes(): FreehandStroke[] {
    return this.transientStrokes;
  }

  public setTransientStrokes(strokes: FreehandStroke[]): void {
    this.transientStrokes = strokes;
    this.render();
  }

  public setSpotlight(position: Point | null, radius?: number): void {
    this.spotlightPosition = position;
    if (radius !== undefined) {
      this.spotlightRadius = radius;
    }
    this.render();
  }

  public getSpotlightRadius(): number {
    return this.spotlightRadius;
  }

  public setMagnifier(position: Point | null, radius?: number, zoom?: number): void {
    this.magnifierPosition = position;
    if (radius !== undefined) {
      this.magnifierRadius = radius;
    }
    const finalZoom = zoom ?? 2.0;
    this.renderer.setMagnifier(this.magnifierPosition, this.magnifierRadius, finalZoom);
    this.render();
  }

  public getMagicFocus() {
    if (this.magnifierPosition) return { mode: 'magnifier' as const, center: this.magnifierPosition, radius: this.magnifierRadius };
    if (this.spotlightPosition) return { mode: 'spotlight' as const, center: this.spotlightPosition, radius: this.spotlightRadius };
    return null;
  }

  /** Closes the Magic Pen's spotlight or magnifier. The separate Spotlight tool stays until another tool is chosen. */
  public closeMagicFocus(): void {
    if (this.activeToolType === 'spotlight') return;
    if (this.spotlightPosition) this.setSpotlight(null);
    if (this.magnifierPosition) this.setMagnifier(null);
  }

  public getMagnifierRadius(): number {
    return this.magnifierRadius;
  }

  public setBackground(color: string, type: CanvasBackgroundType = 'plain'): void {
    this.background = color;
    this.backgroundType = type;
    this.renderer.setBackground(color, type);
  }

  public getBackground(): string {
    return this.background;
  }

  public getBackgroundType(): CanvasBackgroundType {
    return this.backgroundType;
  }

  public resize(width: number, height: number): void {
    this.renderer.resize(width, height);
    // A designed page keeps filling the board when it changes size, unless the teacher has moved or zoomed it.
    const view = this.transformer.getTransform();
    const { fitted } = this;
    if (this.pageFrame && fitted && view.zoom === fitted.zoom && view.panX === fitted.panX && view.panY === fitted.panY) this.zoomToFit();
  }

  // --- Selected Object Actions ---

  public deleteSelected(): void {
    const selected = this.getSelectedObjects();
    if (selected.length === 0) return;

    const cmd = new DeleteObjectsCommand(
      selected,
      () => this.getObjects(),
      (objs) => this.setObjects(objs)
    );
    this.commandManager.execute(cmd);
    this.clearSelection();
  }

  public duplicateSelected(): void {
    const selected = this.getSelectedObjects();
    if (selected.length === 0) return;

    const offset = 24;
    const clonedObjects: WhiteboardObject[] = [];
    const newSelectedIds: string[] = [];

    for (const orig of selected) {
      const now = Date.now();
      const newId = generateId(orig.type);
      newSelectedIds.push(newId);

      if (orig.type === 'shape') {
        clonedObjects.push({
          ...orig,
          id: newId,
          x: orig.x + offset,
          y: orig.y + offset,
          points: orig.points
            ? orig.points.map((p) => ({ ...p, x: p.x + offset, y: p.y + offset }))
            : undefined,
          createdAt: now,
          updatedAt: now,
        });
      } else if (orig.type === 'stroke') {
        clonedObjects.push({
          ...orig,
          id: newId,
          x: orig.x + offset,
          y: orig.y + offset,
          points: orig.points.map((p) => ({ ...p, x: p.x + offset, y: p.y + offset })),
          createdAt: now,
          updatedAt: now,
        });
      } else {
        // Everything else (text, image, youtubeVideo, webApp, teaching-tool, coloringRegion)
        // duplicates by offsetting position; previously these silently produced no
        // clone, which also cleared the selection via setSelectedIds([]) below.
        clonedObjects.push({
          ...orig,
          id: newId,
          x: orig.x + offset,
          y: orig.y + offset,
          ...(('points' in orig && Array.isArray((orig as any).points))
            ? { points: (orig as any).points.map((p: any) => ({ ...p, x: p.x + offset, y: p.y + offset })) }
            : {}),
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    if (clonedObjects.length === 0) return;

    // Add each object via command or combined list
    for (const clone of clonedObjects) {
      const cmd = new AddObjectCommand(
        clone,
        () => this.getObjects(),
        (objs) => this.setObjects(objs),
        'Duplicate'
      );
      this.commandManager.execute(cmd);
    }

    this.setSelectedIds(newSelectedIds);
  }

  public reorderSelected(action: ReorderAction): void {
    const ids = this.getSelectedIds();
    if (ids.length === 0) return;

    const cmd = new ReorderObjectsCommand(
      ids,
      action,
      () => this.getObjects(),
      (objs) => this.setObjects(objs)
    );
    this.commandManager.execute(cmd);
  }

  public applySelectedStyle(patch: StylePatch): void {
    const selected = this.getSelectedObjects();
    if (selected.length === 0) return;

    const cmd = new ChangeStyleCommand(
      selected,
      patch,
      () => this.getObjects(),
      (objs) => this.setObjects(objs)
    );
    this.commandManager.execute(cmd);
  }

  // --- In-place Text Editing Methods ---

  public startTextEditing(req: TextEditRequest): void {
    if (this.callbacks.onStartTextEditing) {
      this.callbacks.onStartTextEditing(req);
    }
  }

  public commitTextEdit(params: {
    id?: string;
    text: string;
    worldPoint: Point;
    fontSize: number;
    fontFamily: string;
    fontWeight?: 'normal' | 'bold';
    fontStyle?: 'normal' | 'italic';
    underline?: boolean;
    textAlign?: 'left' | 'center' | 'right';
    color: string;
    backgroundColor?: string;
    rotation?: number;
  }): void {
    const trimmed = params.text.trim();
    if (!trimmed) {
      // If editing an existing object and cleared the text, delete it
      if (params.id) {
        this.deleteObject(params.id);
      }
      return;
    }

    const bounds = TextRenderer.measureTextBounds(
      params.text,
      params.fontSize,
      params.fontFamily,
      params.fontWeight ?? 'normal',
      params.fontStyle ?? 'normal'
    );

    if (params.id) {
      // Update existing text object
      const existing = this.objects.find((o) => o.id === params.id && o.type === 'text') as TextObject | undefined;
      if (existing) {
        const cmd = new UpdateTextContentCommand(
          existing,
          {
            text: params.text,
            width: bounds.width,
            height: bounds.height,
            fontSize: params.fontSize,
            fontFamily: params.fontFamily,
            fontWeight: params.fontWeight,
            fontStyle: params.fontStyle,
            underline: params.underline,
            textAlign: params.textAlign,
            color: params.color,
            backgroundColor: params.backgroundColor,
          },
          () => this.getObjects(),
          (objs) => this.setObjects(objs)
        );
        this.commandManager.execute(cmd);
        this.setSelectedIds([params.id]);
      }
    } else {
      // Create new text object
      const textObj = createTextObject({
        text: params.text,
        x: params.worldPoint.x,
        y: params.worldPoint.y,
        width: bounds.width,
        height: bounds.height,
        fontSize: params.fontSize,
        fontFamily: params.fontFamily,
        fontWeight: params.fontWeight,
        fontStyle: params.fontStyle,
        underline: params.underline,
        textAlign: params.textAlign,
        color: params.color,
        backgroundColor: params.backgroundColor,
        rotation: params.rotation ?? 0,
      });

      const cmd = new AddObjectCommand(
        textObj,
        () => this.getObjects(),
        (objs) => this.setObjects(objs),
        'Add Text'
      );
      this.commandManager.execute(cmd);
      this.setSelectedIds([textObj.id]);
    }
  }

  /**
   * Converts given stroke objects into a TextObject using ConvertStrokesToTextCommand.
   */
  public convertStrokesToText(params: {
    strokeIds: string[];
    text: string;
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: 'normal' | 'bold';
    fontStyle?: 'normal' | 'italic';
    underline?: boolean;
    textAlign?: 'left' | 'center' | 'right';
    color?: string;
    replace?: boolean;
    worldPoint?: Point;
  }): TextObject | null {
    const allStrokes = this.objects.filter(
      (obj): obj is FreehandStroke => obj.type === 'stroke' && params.strokeIds.includes(obj.id)
    );

    if (allStrokes.length === 0 && !params.worldPoint) {
      return null;
    }

    const replace = params.replace !== false;
    const allPoints = allStrokes.flatMap((s) => s.points);
    const bounds = allPoints.length > 0 ? calculateBoundingBox(allPoints, 0) : null;

    const posX = params.worldPoint ? params.worldPoint.x : (bounds ? bounds.minX : 100);
    const posY = params.worldPoint ? params.worldPoint.y : (bounds ? bounds.minY : 100);

    const fontSize = params.fontSize || this.settings.textFontSize || 28;
    const fontFamily = params.fontFamily || this.settings.textFontFamily || 'Inter, sans-serif';
    const fontWeight = params.fontWeight || 'normal';
    const fontStyle = params.fontStyle || 'normal';
    const underline = params.underline || false;
    const textAlign = params.textAlign || 'left';
    const color = params.color || (allStrokes[0]?.color ?? this.settings.textColor);

    const textBounds = TextRenderer.measureTextBounds(
      params.text,
      fontSize,
      fontFamily,
      fontWeight,
      fontStyle
    );

    const textObj = createTextObject({
      text: params.text,
      x: posX,
      y: posY,
      width: Math.max(textBounds.width, bounds?.width ?? 100),
      height: Math.max(textBounds.height, bounds?.height ?? 40),
      fontSize,
      fontFamily,
      fontWeight,
      fontStyle,
      underline,
      textAlign,
      color,
    });

    const cmd = new ConvertStrokesToTextCommand(
      allStrokes,
      textObj,
      replace,
      () => this.getObjects(),
      (objs) => this.setObjects(objs),
      (id) => {
        if (id) {
          this.setSelectedIds([id]);
        } else {
          this.clearSelection();
        }
      }
    );

    this.commandManager.execute(cmd);
    return textObj;
  }

  // --- Viewport & Zoom Controls ---

  public panBy(dx: number, dy: number): void {
    this.transformer.panBy(dx, dy);
    this.renderer.requestRender();
    this.updateSelectionVisuals();
    this.notifyViewportChange();
  }

  public zoomAt(screenX: number, screenY: number, newZoom: number): void {
    this.transformer.zoomAt(screenX, screenY, newZoom);
    this.renderer.requestRender();
    this.updateSelectionVisuals();
    this.notifyViewportChange();
  }

  public zoomIn(): void {
    const currentZoom = this.transformer.getZoom();
    const targetZoom = Math.min(CoordinateTransformer.MAX_ZOOM, currentZoom * 1.25);
    const rect = this.canvasElement.getBoundingClientRect();
    this.zoomAt(rect.width / 2, rect.height / 2, targetZoom);
  }

  public zoomOut(): void {
    const currentZoom = this.transformer.getZoom();
    const targetZoom = Math.max(CoordinateTransformer.MIN_ZOOM, currentZoom * 0.8);
    const rect = this.canvasElement.getBoundingClientRect();
    this.zoomAt(rect.width / 2, rect.height / 2, targetZoom);
  }

  public render(): void {
    this.renderer.setTransientStrokes(this.transientStrokes);
    this.renderer.setSpotlight(this.spotlightPosition, this.spotlightRadius);
    this.renderer.setSnapIndicators(this.rulerSnapper.getIndicators());
    this.renderer.requestRender();
  }

  public resetZoom(): void {
    this.transformer.reset();
    this.renderer.requestRender();
    this.updateSelectionVisuals();
    this.notifyViewportChange();
  }

  /** The size a lesson page was designed at; an ordinary board has none. */
  private pageFrame: BoundingBox | null = null;
  /** Counts pages shown, so work begun on one page never lands on another. */
  private pageTurns = 0;
  /** The view the last fit gave, to tell whether the teacher has changed it since. */
  private fitted: ViewportTransform | null = null;

  /**
   * The view a page opens in. A page designed at a set size, such as a lesson, fills
   * the screen. Any other board is full size, or fitted when some of it is off this
   * screen, so a board made on a TV is not an empty page on a phone.
   */
  public showPage(page?: { width?: number; height?: number }): void {
    this.pageTurns++;
    this.renderer.cancelFills();
    this.renderer.dropSmudge();
    this.pageFrame = page?.width && page.height
      ? { minX: 0, minY: 0, maxX: page.width, maxY: page.height, width: page.width, height: page.height } : null;
    this.resetZoom();
    if (this.pageFrame) { this.zoomToFit(); return; }
    const bounds = getCombinedBoundingBox(this.objects, 0);
    const { width, height } = this.canvasElement.getBoundingClientRect();
    if (!bounds || width === 0 || height === 0) return;
    if (bounds.minX < 0 || bounds.minY < 0 || bounds.maxX > width || bounds.maxY > height) this.zoomToFit();
  }

  public zoomToFit(): void {
    if (this.pageFrame) { this.fitFrame(this.pageFrame); return; }
    if (this.objects.length === 0) {
      this.resetZoom();
      return;
    }

    const totalBounds = getCombinedBoundingBox(this.objects, 50);
    if (!totalBounds) return;

    const rect = this.canvasElement.getBoundingClientRect();
    this.transformer.zoomToFit(totalBounds, rect.width, this.heightAboveToolbar(rect), 40);
    this.renderer.requestRender();
    this.updateSelectionVisuals();
    this.notifyViewportChange();
  }

  /** Fits the whole designed page, and anything written outside it, with next to no margin: the page has its own. */
  private fitFrame(frame: BoundingBox): void {
    const board = this.canvasElement.getBoundingClientRect();
    if (board.width > 0 && board.height > 0) {
      const extra = getCombinedBoundingBox(this.objects, 0);
      const minX = Math.min(frame.minX, extra?.minX ?? 0), minY = Math.min(frame.minY, extra?.minY ?? 0);
      const maxX = Math.max(frame.maxX, extra?.maxX ?? 0), maxY = Math.max(frame.maxY, extra?.maxY ?? 0);
      const box = { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
      this.transformer.zoomToFit(box, board.width, this.heightAboveToolbar(board, 0), 8, CoordinateTransformer.MAX_ZOOM);
    }
    this.fitted = this.transformer.getTransform();
    this.renderer.requestRender();
    this.updateSelectionVisuals();
    this.notifyViewportChange();
  }

  /** The board runs on behind the bottom toolbar; a fitted page should end above it. */
  private heightAboveToolbar(board: DOMRect, overlap = 24): number {
    const toolbar = document.querySelector('.wb-dock, .wb-present-bar')?.getBoundingClientRect();
    if (!toolbar || toolbar.height === 0) return board.height;
    // The fit leaves its own margin, so let that margin overlap the toolbar a little,
    // and never give up more than a quarter of a small screen.
    return clamp(toolbar.top - board.top + overlap, board.height * 0.75, board.height);
  }

  public getViewportTransform(): ViewportTransform {
    return this.transformer.getTransform();
  }

  private notifyViewportChange(): void {
    if (this.callbacks.onViewportChange) {
      this.callbacks.onViewportChange(this.transformer.getTransform());
    }
  }

  // --- Tap to play ---

  /** Fired on window whenever board media starts, pauses or ends, so Play/Pause buttons stay right. */
  public static readonly MEDIA_STATE_EVENT = 'jhw-media-state';

  private onMediaStateChange = (): void => {
    this.renderer.requestRender();
    window.dispatchEvent(new Event(WhiteboardEngine.MEDIA_STATE_EVENT));
  };

  /**
   * What a tap on playable media does. Videos and audio cards pause and resume;
   * a picture with sound stops, so the next tap says the word from the start.
   * Only one thing plays at a time.
   */
  public toggleMediaObject(objectId: string): void {
    const obj = this.objects.find((o) => o.id === objectId);
    if (!obj || !isPlayableMedia(obj) || this.startingMedia.has(objectId)) return;
    const isVideo = obj.type === 'video';

    if (isVideo ? this.isVideoPlaying(objectId) : this.isAudioPlaying(objectId)) {
      if (isVideo) this.pauseVideoObject(objectId);
      else this.pauseAudioObject(objectId);
      if (obj.type === 'image-audio') this.seekAudioObject(objectId, 0);
      return;
    }

    for (const other of this.objects) {
      if (other.id === objectId || !isPlayableMedia(other)) continue;
      if (this.isVideoPlaying(other.id)) this.pauseVideoObject(other.id);
      if (this.isAudioPlaying(other.id)) {
        this.pauseAudioObject(other.id);
        if (other.type === 'image-audio') this.seekAudioObject(other.id, 0);
      }
    }
    // The first play loads the file; a second tap meanwhile must not start it twice.
    this.startingMedia.add(objectId);
    void (isVideo ? this.playVideoObject(objectId) : this.playAudioObject(objectId))
      .finally(() => this.startingMedia.delete(objectId));
  }

  // --- Local Video Playback ---

  /**
   * Video objects reference a blob in IndexedDB rather than embedding it. This
   * creates the backing <video> element on demand, hands it to the renderer to
   * paint, and keeps the object URL for disposal.
   */
  public async playVideoObject(objectId: string): Promise<void> {
    const obj = this.objects.find((o) => o.id === objectId);
    if (!obj || obj.type !== 'video') return;

    let element = this.renderer.getVideoElement(objectId);

    if (!element) {
      const blob = await StorageService.loadMedia(obj.mediaId);
      if (!blob) {
        console.warn(`Video media ${obj.mediaId} is missing from storage.`);
        return;
      }
      const url = URL.createObjectURL(blob);
      this.videoObjectUrls.set(objectId, url);

      element = document.createElement('video');
      element.src = url;
      element.muted = obj.muted;
      element.loop = obj.loop;
      element.playsInline = true;
      element.style.position = 'absolute';
      element.style.opacity = '0.0001';
      element.style.pointerEvents = 'none';
      element.style.width = '1px';
      element.style.height = '1px';
      element.style.zIndex = '-9999';
      document.body.appendChild(element);
      
      // Frames are drawn onto the canvas instead, so
      // the video can't float above the board the way the old iframe did.
      for (const type of ['ended', 'play', 'playing', 'pause']) element.addEventListener(type, this.onMediaStateChange);
      element.addEventListener('seeked', () => this.renderer.requestRender());
      element.addEventListener('loadeddata', () => this.renderer.requestRender());
      this.renderer.setVideoElement(objectId, element);

      await new Promise<void>((resolve) => {
        element!.onloadeddata = () => resolve();
        element!.onerror = () => resolve();
        setTimeout(resolve, 3000);
      });
    }

    // An earlier play may have been forced silent; this one starts from a tap and can have sound.
    element.muted = obj.muted;
    try {
      await element.play();
    } catch (err) {
      console.warn('Video playback was blocked:', err);
    }

    // Autoplay policy can refuse sound-on playback *without rejecting* -- play()
    // resolves and the element quietly stays paused. Detect that and retry muted
    // so the teacher gets picture rather than nothing.
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (element.paused) {
      element.muted = true;
      try {
        await element.play();
      } catch (err) {
        console.warn('Muted video playback also failed:', err);
      }
    }

    this.renderer.requestRender();
  }

  /** True when playback had to be muted to start, so the UI can say so. */
  public isVideoForcedMuted(objectId: string): boolean {
    const obj = this.objects.find((o) => o.id === objectId);
    const element = this.renderer.getVideoElement(objectId);
    if (!obj || obj.type !== 'video' || !element) return false;
    return element.muted && !obj.muted;
  }

  public pauseVideoObject(objectId: string): void {
    const element = this.renderer.getVideoElement(objectId);
    if (element) element.pause();
    this.renderer.requestRender();
  }

  public isVideoPlaying(objectId: string): boolean {
    const element = this.renderer.getVideoElement(objectId);
    return !!element && !element.paused && !element.ended;
  }

  /** Releases the element and object URL for a video that's gone or unloaded. */
  public disposeVideoObject(objectId: string): void {
    const element = this.renderer.getVideoElement(objectId);
    if (element) {
      element.pause();
      element.removeAttribute('src');
      element.load();
      if (element.parentElement) {
        element.parentElement.removeChild(element);
      }
    }
    this.renderer.setVideoElement(objectId, null);
    const url = this.videoObjectUrls.get(objectId);
    if (url) {
      URL.revokeObjectURL(url);
      this.videoObjectUrls.delete(objectId);
    }
  }

  private disposeAllVideos(): void {
    for (const id of Array.from(this.videoObjectUrls.keys())) {
      this.disposeVideoObject(id);
    }
  }

  // --- Audio playback (audio and image+audio objects) ---

  /**
   * Starts playback for an audio or image+audio object, creating the backing
   * <audio> element on demand. Nothing is added to the DOM tree: the element is
   * detached and the card is painted on the canvas, so playback cannot float
   * above the board.
   */
  public async playAudioObject(objectId: string): Promise<void> {
    const obj = this.objects.find((o) => o.id === objectId);
    if (!obj || (obj.type !== 'audio' && obj.type !== 'image-audio')) return;

    const assetId = obj.type === 'audio' ? obj.mediaId : obj.audioMediaId;
    let element = this.renderer.getMediaElement(objectId) as HTMLAudioElement | undefined;

    if (!element) {
      const url = await MediaManager.getObjectUrl(assetId);
      if (!url) {
        console.warn(`Audio asset ${assetId} is missing from storage.`);
        return;
      }
      element = document.createElement('audio');
      element.src = url;
      element.preload = 'auto';
      for (const type of ['ended', 'play', 'playing', 'pause']) element.addEventListener(type, this.onMediaStateChange);
      element.addEventListener('seeked', () => this.renderer.requestRender());
      element.addEventListener('loadeddata', () => this.renderer.requestRender());
      this.renderer.setMediaElement(objectId, element);
      await new Promise<void>((resolve) => {
        element!.oncanplay = () => resolve();
        element!.onerror = () => resolve();
        setTimeout(resolve, 3000);
      });
    }

    element.loop = obj.loop;
    element.muted = obj.muted;
    element.volume = Math.min(1, Math.max(0, obj.volume));
    element.playbackRate = obj.playbackRate || 1;

    try {
      await element.play();
    } catch (err) {
      console.warn('Audio playback was blocked:', err);
    }

    // Autoplay policy can refuse sound-on playback without rejecting the promise,
    // so confirm it actually started and retry muted rather than doing nothing.
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (element.paused) {
      element.muted = true;
      try {
        await element.play();
      } catch (err) {
        console.warn('Muted audio playback also failed:', err);
      }
    }
    this.renderer.requestRender();
  }

  public pauseAudioObject(objectId: string): void {
    const element = this.renderer.getMediaElement(objectId);
    if (element) element.pause();
    this.renderer.requestRender();
  }

  public isAudioPlaying(objectId: string): boolean {
    const element = this.renderer.getMediaElement(objectId);
    return !!element && !element.paused && !element.ended;
  }

  public toggleAudioObject(objectId: string): void {
    if (this.isAudioPlaying(objectId)) this.pauseAudioObject(objectId);
    else void this.playAudioObject(objectId);
  }

  /** Moves the playhead, as a 0..1 fraction of the track. */
  public seekAudioObject(objectId: string, progress: number): void {
    const element = this.renderer.getMediaElement(objectId);
    if (!element || !Number.isFinite(element.duration)) return;
    element.currentTime = Math.min(1, Math.max(0, progress)) * element.duration;
    this.renderer.requestRender();
  }

  public disposeAudioObject(objectId: string): void {
    const element = this.renderer.getMediaElement(objectId);
    if (element) {
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
    this.renderer.setMediaElement(objectId, null);
  }

  // --- PDF page navigation ---

  /**
   * Turns to a page. The change goes through a command so it undoes like any
   * other edit, and the renderer fetches the page lazily.
   */
  public setPdfPage(objectId: string, pageNumber: number): void {
    const obj = this.objects.find((o) => o.id === objectId);
    if (!obj || obj.type !== 'pdf') return;

    const target = Math.min(Math.max(1, Math.round(pageNumber)), obj.pageCount);
    if (target === obj.currentPage) return;

    const before = JSON.parse(JSON.stringify(obj));
    const after = { ...obj, currentPage: target, updatedAt: Date.now() };

    this.commandManager.execute(
      new TransformObjectsCommand(
        [before],
        [after],
        () => this.getObjects(),
        (objects) => this.setObjects(objects),
        'Change PDF Page'
      )
    );
  }

  public nextPdfPage(objectId: string): void {
    const obj = this.objects.find((o) => o.id === objectId);
    if (obj && obj.type === 'pdf') this.setPdfPage(objectId, obj.currentPage + 1);
  }

  public previousPdfPage(objectId: string): void {
    const obj = this.objects.find((o) => o.id === objectId);
    if (obj && obj.type === 'pdf') this.setPdfPage(objectId, obj.currentPage - 1);
  }

  /** Rotates the page in quarter turns, keeping the object's own rotation intact. */
  public rotatePdfPage(objectId: string): void {
    const obj = this.objects.find((o) => o.id === objectId);
    if (!obj || obj.type !== 'pdf') return;

    const before = JSON.parse(JSON.stringify(obj));
    const after = {
      ...obj,
      pageRotation: (((obj.pageRotation + 90) % 360) as 0 | 90 | 180 | 270),
      updatedAt: Date.now(),
    };

    this.commandManager.execute(
      new TransformObjectsCommand(
        [before],
        [after],
        () => this.getObjects(),
        (objects) => this.setObjects(objects),
        'Rotate PDF Page'
      )
    );
  }

  // --- History Actions ---

  public undo(): void {
    // A smudge still being stored is the last thing done, though it is not in the history yet.
    if (this.renderer.currentSmudge()) { this.renderer.dropSmudge(); return; }
    const ink = this.fadingInk().pop();
    if (ink && this.inkWrittenAfter.get(ink) === this.commandManager.last()) {
      this.setTransientStrokes(this.transientStrokes.filter((stroke) => stroke !== ink));
      this.reportHistory();
      return;
    }
    this.commandManager.undo();
  }

  public redo(): void {
    this.commandManager.redo();
  }

  public clearPage(): void {
    this.clearFadingInk();
    if (this.objects.length === 0) return;

    const command = new ClearPageCommand(
      [...this.objects],
      (objs) => this.setObjects(objs)
    );
    this.commandManager.execute(command);
    this.clearSelection();
  }

  public setCallbacks(callbacks: EngineCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public dispose(): void {
    clearTimeout(this.inkFaded);
    this.disposeAllVideos();
    this.inputManager.destroy();
    this.renderer.dispose();
  }
}
