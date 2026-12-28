import { ITool } from './ITool';
import { Point, WhiteboardObject } from '../../types';
import { HitTest } from '../HitTest';
import { DeleteObjectsCommand } from '../commands/DeleteObjectsCommand';
import { AreaEraseCommand } from '../commands/AreaEraseCommand';
import type { WhiteboardEngine } from '../WhiteboardEngine';
import { canErase, isPaintFill, isScattered, isSmudged } from '../../art/layers';
import { soften } from '../../art/soften';

/** How much one pass of the soft eraser takes away. */
const SOFT = 0.3;


export class EraserTool implements ITool {
  public readonly name: string = 'eraser';
  private activePointers: Set<number> = new Set();

  // Stroke mode state (erases whole objects: strokes or shapes)
  private erasedObjectsInDrag: Map<string, WhiteboardObject> = new Map();

  // Area mode state
  private initialObjectsBeforeDrag: WhiteboardObject[] | null = null;

  public onPointerDown(
    worldPoint: Point,
    screenPoint: Point,
    _e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    this.activePointers.add(_e.pointerId);
    const settings = engine.getToolSettings();
    const radius = settings.eraserWidth / 2;
    this.showRing(screenPoint, engine);

    if (settings.eraserMode === 'stroke') {
      if (this.activePointers.size === 1) this.erasedObjectsInDrag.clear();
      this.processStrokeErase(worldPoint, radius, engine);
    } else {
      // A second child joining in must not lose the undo of what the first has rubbed out.
      if (this.activePointers.size === 1 || !this.initialObjectsBeforeDrag) this.initialObjectsBeforeDrag = [...engine.getObjects()];
      if (settings.art?.soft) { this.processSoftErase(worldPoint, radius, engine, _e.pointerId); return; }
      this.processAreaErase(worldPoint, radius, engine);
      this.liftFill(worldPoint, engine);
    }
  }

  public onPointerMove(
    worldPoint: Point,
    screenPoint: Point,
    _e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    const settings = engine.getToolSettings();
    const radius = settings.eraserWidth / 2;

    this.showRing(screenPoint, engine);

    if (!this.activePointers.has(_e.pointerId)) return;

    if (settings.eraserMode === 'stroke') {
      this.processStrokeErase(worldPoint, radius, engine);
    } else if (settings.art?.soft) {
      const last = this.lastSoft.get(_e.pointerId);
      if (!last || Math.hypot(worldPoint.x - last.x, worldPoint.y - last.y) >= radius * 0.4) this.processSoftErase(worldPoint, radius, engine, _e.pointerId);
    } else {
      this.processAreaErase(worldPoint, radius, engine);
    }
  }

  public onPointerHover(
    _worldPoint: Point,
    screenPoint: Point,
    _e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    this.showRing(screenPoint, engine);
  }

  public onPointerUp(
    _worldPoint: Point,
    _screenPoint: Point,
    _e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    if (!this.activePointers.has(_e.pointerId)) return;
    this.activePointers.delete(_e.pointerId);
    
    // Only commit if all fingers have lifted
    if (this.activePointers.size > 0) return;

    const settings = engine.getToolSettings();

    if (settings.eraserMode === 'stroke') {
      if (this.erasedObjectsInDrag.size > 0) {
        const deletedArray = Array.from(this.erasedObjectsInDrag.values());
        const command = new DeleteObjectsCommand(
          deletedArray,
          () => engine.getObjects(),
          (objs) => engine.setObjects(objs)
        );
        engine.getCommandManager().execute(command);
      }
      this.erasedObjectsInDrag.clear();
    } else {
      if (this.initialObjectsBeforeDrag) {
        const currentObjects = engine.getObjects();
        if (currentObjects.length !== this.initialObjectsBeforeDrag.length ||
            currentObjects.some((o, i) => o !== this.initialObjectsBeforeDrag![i])) {
          const command = new AreaEraseCommand(
            this.initialObjectsBeforeDrag,
            currentObjects,
            (objs) => engine.setObjects(objs)
          );
          engine.getCommandManager().execute(command);
        }
      }
      this.initialObjectsBeforeDrag = null;
    }
  }

  public onPointerCancel(
    _worldPoint: Point,
    _screenPoint: Point,
    _e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    this.activePointers.delete(_e.pointerId);
    if (this.activePointers.size > 0) return;
    
    this.erasedObjectsInDrag.clear();
    this.initialObjectsBeforeDrag = null;
    engine.getRenderer().setEraserPreview(null);
  }

  public onDeactivate(engine: WhiteboardEngine): void {
    this.activePointers.clear();
    this.erasedObjectsInDrag.clear();
    this.initialObjectsBeforeDrag = null;
    engine.getRenderer().setEraserPreview(null);
  }

  private lastSoft = new Map<number, Point>();

  private showRing({ x, y }: Point, engine: WhiteboardEngine): void {
    const { eraserWidth, art } = engine.getToolSettings();
    engine.getRenderer().setEraserPreview({ x, y, radius: eraserWidth / 2 * (art ? engine.getTransformer().getZoom() : 1) });
  }

  /** Lightens everything under the eraser a little, and a little more each time it passes. */
  private processSoftErase(worldPoint: Point, radius: number, engine: WhiteboardEngine, pointerId: number): void {
    this.lastSoft.set(pointerId, worldPoint);
    const { art } = engine.getToolSettings();
    let changed = false;
    const next = engine.getObjects().map((object) => {
      const rubs = object.type === 'stroke' || object.type === 'shape' || isPaintFill(object) || isSmudged(object);
      if (!rubs || !canErase(object, art) || !HitTest.hitTestObject(worldPoint, object, radius)) return object;
      changed = true;
      return soften(object, worldPoint, radius, SOFT);
    });
    if (changed) engine.setObjects(next, false);
  }

  private processStrokeErase(worldPoint: Point, radius: number, engine: WhiteboardEngine): void {
    const currentObjects = engine.getObjects();
    const { art } = engine.getToolSettings();
    const hits = HitTest.findIntersectingObjects(worldPoint, currentObjects, radius).filter((hit) => canErase(hit, art));

    if (hits.length > 0) {
      let changed = false;
      const hitIds = new Set<string>();

      for (const h of hits) {
        if (!this.erasedObjectsInDrag.has(h.id)) {
          this.erasedObjectsInDrag.set(h.id, h);
          hitIds.add(h.id);
          changed = true;
        }
      }

      if (changed) {
        // Temporarily hide or remove from current live rendering
        const remaining = currentObjects.filter((o) => !hitIds.has(o.id));
        engine.setObjects(remaining, false); // false = don't push history yet
      }
    }
  }

  /**
   * Poured colour comes off in one tap, as it went on. Rubbing out a line leaves the colour beside it alone, so it
   * only comes off when the tap landed on nothing else.
   */
  private liftFill(worldPoint: Point, engine: WhiteboardEngine): void {
    const { art } = engine.getToolSettings();
    const objects = engine.getObjects();
    if (!art || objects.length !== this.initialObjectsBeforeDrag?.length || objects.some((o, i) => o !== this.initialObjectsBeforeDrag![i])) return;
    const fills = objects.filter((o) => isPaintFill(o) && canErase(o, art) && HitTest.hitTestObject(worldPoint, o, 0));
    const top = fills[fills.length - 1];
    if (top) engine.setObjects(objects.filter((o) => o !== top), false);
  }

  private processAreaErase(worldPoint: Point, radius: number, engine: WhiteboardEngine): void {
    const currentObjects = engine.getObjects();
    let hasChanges = false;
    const nextObjects: WhiteboardObject[] = [];
    const { art } = engine.getToolSettings();

    for (const obj of currentObjects) {
      if (!canErase(obj, art)) {
        nextObjects.push(obj);
      } else if (art && (isScattered(obj) || isSmudged(obj))) {
        const touched = HitTest.hitTestObject(worldPoint, obj, radius);
        hasChanges ||= touched;
        nextObjects.push(touched ? soften(obj, worldPoint, radius, 1) : obj);
      } else if (obj.type === 'stroke') {
        if (HitTest.hitTestStroke(worldPoint, obj, radius)) {
          hasChanges = true;
          const subStrokes = HitTest.areaEraseStroke(obj, worldPoint, radius);
          nextObjects.push(...subStrokes);
        } else {
          nextObjects.push(obj);
        }
      } else if (obj.type === 'shape') {
        if (HitTest.hitTestShape(worldPoint, obj, radius)) {
          hasChanges = true;
          // For area erase on shapes, remove the shape
        } else {
          nextObjects.push(obj);
        }
      } else {
        nextObjects.push(obj);
      }
    }

    if (hasChanges) {
      engine.setObjects(nextObjects, false);
    }
  }
}
