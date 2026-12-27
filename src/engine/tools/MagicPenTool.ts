import { recogniseShape } from '../shapeRecognition';
import { ITool } from './ITool';
import { Point } from '../../types';
import { createStrokeObject } from '../../models';
import { PenRegistry } from '../../drawing/pens';
import type { WhiteboardEngine } from '../WhiteboardEngine';

const FOCUS_RADIUS = 150;
/** Highlighting is see-through and wide, so the words under it stay readable. */
const HIGHLIGHT = { opacity: 0.4, widen: 2.5 };

/**
 * The Magic Pen. Ink and highlight draw lines that fade away by themselves, or
 * stay when the duration is 0. Spotlight and magnifier light up or enlarge the
 * part of the page under the pointer, and stay until another mode or tool is chosen.
 */
export class MagicPenTool implements ITool {
  public readonly name: string = 'magic_pen';
  private activeStrokes: Map<number, Point[]> = new Map();
  private drag: {
    id: number; start: Point; mode: 'spotlight' | 'magnifier'; center: Point;
    radius: number; resize: boolean; dismiss: boolean;
  } | null = null;

  private show(mode: 'spotlight' | 'magnifier', center: Point, radius: number, engine: WhiteboardEngine) {
    if (mode === 'magnifier') {
      engine.setSpotlight(null);
      engine.setMagnifier(center, radius, engine.getToolSettings().magicPenMagnification);
    } else {
      engine.setMagnifier(null);
      engine.setSpotlight(center, radius);
    }
  }

  private beginFocus(point: Point, id: number, engine: WhiteboardEngine) {
    const mode = engine.getToolSettings().magicPenMode;
    const focus = engine.getMagicFocus();
    if (focus) {
      const distance = Math.hypot(point.x - focus.center.x, point.y - focus.center.y);
      const edge = Math.min(focus.radius / 3, 16 / engine.getTransformer().getZoom());
      if (distance <= focus.radius + edge) {
        this.drag = { ...focus, start: point, id, resize: distance >= focus.radius - edge, dismiss: true };
        return true;
      }
      engine.setSpotlight(null);
      engine.setMagnifier(null);
    }
    if (mode !== 'magnifier' && mode !== 'spotlight') return false;
    const radius = (mode === 'magnifier' ? engine.getMagnifierRadius() : engine.getSpotlightRadius()) || FOCUS_RADIUS;
    this.drag = { mode, radius, center: point, start: point, id, resize: false, dismiss: false };
    this.show(mode, point, radius, engine);
    return true;
  }

  private moveFocus(point: Point, engine: WhiteboardEngine) {
    const drag = this.drag!;
    const dx = point.x - drag.start.x, dy = point.y - drag.start.y;
    const zoom = engine.getTransformer().getZoom();
    if (drag.dismiss && Math.hypot(dx, dy) * zoom < 5) return;
    drag.dismiss = false;
    if (drag.resize) {
      const radius = Math.hypot(point.x - drag.center.x, point.y - drag.center.y);
      this.show(drag.mode, drag.center, Math.max(32 / zoom, radius), engine);
    } else {
      this.show(drag.mode, { x: drag.center.x + dx, y: drag.center.y + dy }, drag.radius, engine);
    }
  }

  private gesture(points: Point[], engine: WhiteboardEngine) {
    if (engine.getToolSettings().magicPenMode !== 'auto' || points.length < 5) return false;
    // Ignore small handwriting loops, even on zoomed boards.
    const shape = recogniseShape(points, 112 / engine.getTransformer().getZoom());
    if (!shape) return false;
    const { start, end, shapeType } = shape;
    if (shapeType !== 'circle' && shapeType !== 'ellipse' && shapeType !== 'rectangle') return false;
    const center = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const radius = Math.max(end.x - start.x, end.y - start.y) / 2;
    this.show(shapeType === 'rectangle' ? 'magnifier' : 'spotlight', center, radius, engine);
    return true;
  }

  private look(points: Point[], engine: WhiteboardEngine) {
    const settings = engine.getToolSettings();
    const preset = PenRegistry.getOrDefault('magic');
    const highlight = settings.magicPenMode === 'highlight';
    return {
      points,
      color: settings.penColorOverride || settings.color,
      width: (settings.penSizeOverride ?? preset.size) * (highlight ? HIGHLIGHT.widen : 1),
      opacity: highlight ? HIGHLIGHT.opacity : 1,
      penId: 'magic',
      penSettings: { magicEffect: highlight ? 'highlight' as const : 'glow' as const },
    };
  }

  public onPointerDown(worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.drag || this.beginFocus(worldPoint, e.pointerId, engine)) return;
    const points = [worldPoint];
    this.activeStrokes.set(e.pointerId, points);
    engine.getRenderer().setActiveStroke(e.pointerId, { tool: 'pen', ...this.look(points, engine) });
  }

  public onPointerMove(worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.drag?.id === e.pointerId) {
      this.moveFocus(worldPoint, engine);
      return;
    }
    const points = this.activeStrokes.get(e.pointerId);
    if (!points) return;
    points.push(worldPoint);
    engine.getRenderer().setActiveStroke(e.pointerId, { tool: 'pen', ...this.look(points, engine) });
  }

  public onPointerUp(worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.drag?.id === e.pointerId) {
      this.moveFocus(worldPoint, engine);
      if (this.drag.dismiss) {
        engine.setSpotlight(null);
        engine.setMagnifier(null);
      }
      this.drag = null;
      return;
    }
    const points = this.activeStrokes.get(e.pointerId);
    if (!points) return;
    this.activeStrokes.delete(e.pointerId);
    points.push(worldPoint);
    engine.getRenderer().setActiveStroke(e.pointerId, null);

    if (this.gesture(points, engine)) return;
    const { penId, penSettings, ...look } = this.look(points, engine);
    const stroke = { ...createStrokeObject({ tool: 'magic_pen', ...look }), penId, penSettings };
    const duration = engine.getToolSettings().magicPenDuration;
    if (duration > 0) engine.addTransientStroke({ ...stroke, maxAge: duration, createdAt: Date.now() });
    else engine.addObject(stroke);
  }

  public onPointerCancel(_worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.drag?.id === e.pointerId) this.drag = null;
    this.activeStrokes.delete(e.pointerId);
    engine.getRenderer().setActiveStroke(e.pointerId, null);
  }

  public onDeactivate(engine: WhiteboardEngine): void {
    this.drag = null;
    this.activeStrokes.clear();
    engine.getRenderer().clearActiveStrokes();
    engine.setSpotlight(null);
    engine.setMagnifier(null);
  }
}
