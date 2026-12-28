import { automaticNib } from '../../drawing/pens/Calligraphy';
import { ITool } from './ITool';
import { FreehandStroke, Point } from '../../types';
import { createStrokeObject, createShapeObject } from '../../models';
import { PenRegistry, PenPreset, patternForSize, readPointerPressure } from '../../drawing/pens';
import { HOLD_MS, HOLD_SLOP, neatOutline, recogniseShape, type RecognisedShape } from '../shapeRecognition';
import { MagicPenTool } from './MagicPenTool';
import type { SnappedPoint } from '../RulerSnapper';
import type { WhiteboardEngine } from '../WhiteboardEngine';

/**
 * One stroke in flight. Keyed by pointerId so two fingers can draw at once with
 * different pens -- the pen, colour, width and opacity are captured per pointer
 * at pointer-down and never read from global state again mid-stroke.
 */
interface ActiveStroke {
  startedAt: number;
  sampleTime: number;
  zoom: number;
  preset: PenPreset;
  points: Point[];
  color: string;
  size: number;
  opacity: number;
  /** Hold still at the end of a stroke and it becomes a neat shape. */
  hold?: ReturnType<typeof setTimeout>;
  heldAt?: Point;
  shape?: RecognisedShape;
  /** The recognised shape as a path for this pen to draw. */
  neat?: Point[];
  snapped?: boolean;
}

const MIN_SHAPE_SIZE = 60;
/** Gap between the points of a neat shape, in screen pixels. */
const NEAT_STEP = 6;

/**
 * The pen family tool. Replaces the single hard-coded pen: behaviour comes from
 * whichever PenPreset is active, and everything the original tool did -- ruler
 * snapping, protractor straightening, one undo entry per stroke -- is preserved.
 */
export class PenFamilyTool implements ITool {
  public readonly name: string = 'pen';
  private activeStrokes: Map<number, ActiveStroke> = new Map();
  /** The Magic Pen is chosen like any other pen but fades, or lights up part of the page. */
  private magic = new MagicPenTool();
  private magicPointers = new Set<number>();

  /** Resolves the pen and the user's size/colour/opacity overrides for it. */
  private resolve(engine: WhiteboardEngine): { preset: PenPreset; color: string; size: number; opacity: number } {
    const settings = engine.getToolSettings();
    const base = PenRegistry.getOrDefault(settings.activePenId);

    // A preset may pin its own colour (highlighter, glow); otherwise the user's
    // current colour wins, so switching pens never silently changes colour.
    const color = settings.penColorOverride || base.color || settings.color;
    const size = settings.penSizeOverride ?? base.size;
    const opacity = settings.penOpacityOverride ?? base.opacity;

    // A copy: the registered preset is shared, so it must stay as it is.
    const preset: PenPreset = { ...base, ...patternForSize(base, size) };
    if (preset.id === 'calligraphy') Object.assign(preset, automaticNib(size));
    // Pick the grain once, then carry it through previews, shape snaps and undo.
    if (preset.renderMode === 'crayon' || preset.group === 'art') preset.textureSeed = Math.floor(Math.random() * 0x7fffffff);
    if (preset.id === 'crayon') {
      preset.textureDensity = settings.penTextureDensityOverride ?? preset.textureDensity;
      preset.roughness = settings.penRoughnessOverride ?? preset.roughness;
    }

    return { preset, color, size, opacity };
  }

  private pointWithPressure(point: Point, e: PointerEvent): Point {
    return { ...point, pressure: readPointerPressure(e) };
  }

  private appendPoint(active: ActiveStroke, point: Point, e: PointerEvent, lifting = false): void {
    const last = active.points[active.points.length - 1];
    const dx = point.x - last.x;
    const dy = point.y - last.y;
    const distance = Math.hypot(dx, dy);
    const variable = active.preset.renderMode === 'tapered' || active.preset.renderMode === 'nib';
    // Pointer-up often repeats the last coordinate with zero pressure. Repeating
    // it would widen a light stroke and lose the final calligraphy nib angle.
    if (variable && distance < 0.001) return;
    const next = this.pointWithPressure(point, e);
    if (variable && e.pointerType === 'pen' && lifting && !e.pressure) {
      next.pressure = last.pressure;
    } else if (active.preset.autoNib) {
      const previous = last.pressure ?? 0.5;
      const elapsed = e.timeStamp - active.sampleTime;
      active.sampleTime = e.timeStamp;
      const travel = distance * active.zoom;
      // A finger or mouse has no useful pressure. Faster sweeps lay down
      // slightly less ink. Save the result in the point so replay is stable.
      if (e.pointerType !== 'pen') {
        const speed = elapsed > 0 ? travel / elapsed : 0.65;
        const target = active.snapped ? 0.5 : 0.73 - Math.min(speed, 1.6) * 0.32;
        next.pressure = previous + (target - previous) * (1 - Math.exp(-travel / 9));
      } else if (e.pressure > 0) {
        next.pressure = previous + (next.pressure! - previous) * (1 - Math.exp(-travel / 1.5));
      } else next.pressure = previous;
    } else if (active.preset.id === 'fountain' && e.pointerType !== 'pen' && !active.snapped) {
      // Simulate nib pressure only for devices without a pressure signal.
      // Smooth by distance so sparse and dense pointer events behave alike.
      const target = 0.42 + 0.33 * dy / distance;
      const previous = last.pressure ?? 0.5;
      next.pressure = previous + (target - previous) * (1 - Math.exp(-distance / 4));
    }
    active.points.push(next);
  }

  private pushPreview(engine: WhiteboardEngine, pointerId: number, active: ActiveStroke): void {
    engine.getRenderer().setActiveStroke(pointerId, {
      tool: active.preset.legacyTool,
      points: active.neat ?? active.points,
      color: active.color,
      width: active.size,
      opacity: active.opacity,
      penId: active.preset.id,
      penSettings: this.look(active),
    });
  }

  /** How the stroke is drawn, stored with it so it keeps its look for good. */
  private look({ preset, neat }: ActiveStroke): NonNullable<FreehandStroke['penSettings']> {
    return {
      smoothing: neat ? 'off' : preset.smoothing,
      pressureSensitivity: preset.pressureSensitivity,
      spacing: preset.spacing,
      dashLength: preset.dashLength,
      texture: preset.texture,
      nibAngle: preset.nibAngle,
      autoNib: preset.autoNib,
      glowIntensity: preset.glowIntensity,
      minWidthRatio: preset.minWidthRatio,
      maxWidthRatio: preset.maxWidthRatio,
      compositeMode: preset.compositeMode,
      lineCap: preset.lineCap,
      renderMode: preset.renderMode,
      textureDensity: preset.textureDensity,
      roughness: preset.roughness,
      textureSeed: preset.textureSeed,
      stamp: preset.stamp,
    };
  }

  /** Fine Pen and Ballpoint lines look the same as a drawn shape; the other pens would lose their look. */
  private isPlain({ preset }: ActiveStroke): boolean {
    return preset.id === 'fine' || preset.id === 'ballpoint';
  }

  private commitShape(engine: WhiteboardEngine, active: ActiveStroke, { shapeType, start, end }: RecognisedShape): void {
    if (!this.isPlain(active)) {
      active.neat ??= neatOutline({ shapeType, start, end }, NEAT_STEP / engine.getTransformer().getZoom());
      engine.addObject({
        ...createStrokeObject({
          tool: active.preset.legacyTool,
          points: active.neat,
          color: active.color,
          width: active.size,
          opacity: active.opacity,
        }),
        penId: active.preset.id,
        penSettings: this.look(active),
      });
      return;
    }
    engine.addObject({
      ...createShapeObject({
        shapeType,
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        width: Math.abs(end.x - start.x),
        height: Math.abs(end.y - start.y),
        strokeColor: active.color,
        fillColor: 'transparent',
        strokeWidth: active.size,
        points: shapeType === 'line' ? [start, end] : undefined,
      }),
      opacity: active.opacity,
    });
  }

  private neatens(engine: WhiteboardEngine, active: ActiveStroke): boolean {
    return engine.getToolSettings().holdForShape !== false && active.preset.supportsSnapping && !active.snapped;
  }

  /** Restarts the hold timer whenever the pen really moves; when it stays put, shows the neat shape. */
  private watchForHold(engine: WhiteboardEngine, pointerId: number, active: ActiveStroke, point: Point): void {
    const slop = HOLD_SLOP / engine.getTransformer().getZoom();
    if (active.heldAt && Math.hypot(point.x - active.heldAt.x, point.y - active.heldAt.y) <= slop) return;
    clearTimeout(active.hold);
    active.heldAt = { x: point.x, y: point.y };
    if (active.shape) {
      active.shape = undefined;
      active.neat = undefined;
    }
    if (!this.neatens(engine, active)) return;
    active.hold = setTimeout(() => {
      if (this.activeStrokes.get(pointerId) !== active) return;
      const shape = recogniseShape(active.points, MIN_SHAPE_SIZE / engine.getTransformer().getZoom());
      if (!shape) return;
      active.shape = shape;
      active.neat = neatOutline(shape, NEAT_STEP / engine.getTransformer().getZoom());
      this.pushPreview(engine, pointerId, active);
    }, HOLD_MS);
  }

  public onPointerDown(
    worldPoint: Point,
    _screenPoint: Point,
    e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    if (engine.getToolSettings().activePenId === 'magic') {
      this.magicPointers.add(e.pointerId);
      this.magic.onPointerDown(worldPoint, _screenPoint, e, engine);
      return;
    }
    if (engine.getRulerSnapper().handlePointerDown(worldPoint, e.pointerId)) {
      return;
    }

    const { preset, size, opacity, color: chosen } = this.resolve(engine);
    const zones = engine.getToolSettings().art?.zones;
    const color = zones ? zones.colours[Math.min(zones.colours.length - 1, Math.max(0, Math.floor(worldPoint.x / zones.width * zones.colours.length)))] : chosen;
    const snapped: SnappedPoint = preset.supportsSnapping
      ? engine.getRulerSnapper().snapPoint(worldPoint, e.pointerId, e.shiftKey)
      : { ...worldPoint };

    const active: ActiveStroke = {
      startedAt: Date.now(),
      sampleTime: e.timeStamp,
      zoom: engine.getTransformer().getZoom(),
      preset,
      points: [this.pointWithPressure(snapped, e)],
      color,
      size,
      opacity,
    };
    this.activeStrokes.set(e.pointerId, active);
    this.pushPreview(engine, e.pointerId, active);
  }

  public onPointerMove(
    worldPoint: Point,
    _screenPoint: Point,
    e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    if (this.magicPointers.has(e.pointerId)) {
      this.magic.onPointerMove(worldPoint, _screenPoint, e, engine);
      return;
    }
    if (engine.getRulerSnapper().handlePointerMove(worldPoint, e.pointerId)) {
      return;
    }

    const active = this.activeStrokes.get(e.pointerId);
    if (!active) return;

    const snapped: SnappedPoint = active.preset.supportsSnapping
      ? engine.getRulerSnapper().snapPoint(worldPoint, e.pointerId, e.shiftKey)
      : { ...worldPoint };

    active.snapped ||= snapped.isSnapped;
    this.appendPoint(active, snapped, e);
    this.watchForHold(engine, e.pointerId, active, snapped);
    if (!active.shape) this.pushPreview(engine, e.pointerId, active);
  }

  public onPointerUp(
    worldPoint: Point,
    _screenPoint: Point,
    e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    if (this.magicPointers.delete(e.pointerId)) {
      this.magic.onPointerUp(worldPoint, _screenPoint, e, engine);
      return;
    }
    if (engine.getRulerSnapper().handlePointerUp(e.pointerId)) {
      return;
    }

    const active = this.activeStrokes.get(e.pointerId);
    if (!active) {
      engine.getRenderer().setActiveStroke(e.pointerId, null);
      return;
    }

    this.activeStrokes.delete(e.pointerId);
    clearTimeout(active.hold);
    engine.getRulerSnapper().clearSnap(e.pointerId);

    if (active.shape) {
      engine.getRenderer().setActiveStroke(e.pointerId, null);
      this.commitShape(engine, active, active.shape);
      return;
    }

    const snapped: SnappedPoint = active.preset.supportsSnapping
      ? engine.getRulerSnapper().snapPoint(worldPoint, e.pointerId, e.shiftKey)
      : { ...worldPoint };
    this.appendPoint(active, snapped, e, true);

    engine.getRenderer().setActiveStroke(e.pointerId, null);

    // Protractor snapping straightens the gesture into a true line, exactly as
    // the original pen did. Geometry comes from the protractor, appearance from
    // the pen.
    if (snapped.isProtractor && snapped.isSnapped) {
      const start = active.points[0];
      const end = active.points[active.points.length - 1];

      this.commitShape(engine, active, { shapeType: 'line', start, end });
      return;
    }

    const stroke = createStrokeObject({
      tool: active.preset.legacyTool,
      points: active.points,
      color: active.color,
      width: active.size,
      opacity: active.opacity,
    });

    const withPen = { ...stroke, penId: active.preset.id, penSettings: this.look(active) };

    // One completed stroke, one history entry.
    engine.commitHandwritingStroke(withPen, e.pointerType, active.startedAt);
  }

  public onPointerCancel(
    _worldPoint: Point,
    _screenPoint: Point,
    e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    if (this.magicPointers.delete(e.pointerId)) {
      this.magic.onPointerCancel(_worldPoint, _screenPoint, e, engine);
      return;
    }
    clearTimeout(this.activeStrokes.get(e.pointerId)?.hold);
    this.activeStrokes.delete(e.pointerId);
    engine.getRulerSnapper().clearSnap(e.pointerId);
    engine.getRenderer().setActiveStroke(e.pointerId, null);
  }

  public onDeactivate(engine: WhiteboardEngine): void {
    this.activeStrokes.forEach((active) => clearTimeout(active.hold));
    this.magicPointers.clear();
    this.magic.onDeactivate(engine);
    this.activeStrokes.clear();
    engine.getRulerSnapper().clearAll();
    engine.getRenderer().clearActiveStrokes();
  }
}
