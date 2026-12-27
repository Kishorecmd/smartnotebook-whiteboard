import { ITool } from './ITool';
import { Point, ToolSettings } from '../../types';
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
  private focusPointer: number | null = null;

  private isFocus(mode: ToolSettings['magicPenMode']): boolean {
    return mode === 'spotlight' || mode === 'magnifier';
  }

  private moveFocus(point: Point, engine: WhiteboardEngine): void {
    const settings = engine.getToolSettings();
    if (settings.magicPenMode === 'magnifier') {
      engine.setSpotlight(null);
      engine.setMagnifier(point, engine.getMagnifierRadius() || FOCUS_RADIUS, settings.magicPenMagnification);
    } else {
      engine.setMagnifier(null);
      engine.setSpotlight(point, engine.getSpotlightRadius() || FOCUS_RADIUS);
    }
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
    if (this.isFocus(engine.getToolSettings().magicPenMode)) {
      this.focusPointer = e.pointerId;
      this.moveFocus(worldPoint, engine);
      return;
    }
    const points = [worldPoint];
    this.activeStrokes.set(e.pointerId, points);
    engine.getRenderer().setActiveStroke(e.pointerId, { tool: 'pen', ...this.look(points, engine) });
  }

  public onPointerMove(worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.focusPointer === e.pointerId) {
      this.moveFocus(worldPoint, engine);
      return;
    }
    const points = this.activeStrokes.get(e.pointerId);
    if (!points) return;
    points.push(worldPoint);
    engine.getRenderer().setActiveStroke(e.pointerId, { tool: 'pen', ...this.look(points, engine) });
  }

  public onPointerUp(worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.focusPointer === e.pointerId) {
      this.focusPointer = null;
      return;
    }
    const points = this.activeStrokes.get(e.pointerId);
    if (!points) return;
    this.activeStrokes.delete(e.pointerId);
    points.push(worldPoint);
    engine.getRenderer().setActiveStroke(e.pointerId, null);

    const { penId, penSettings, ...look } = this.look(points, engine);
    const stroke = { ...createStrokeObject({ tool: 'magic_pen', ...look }), penId, penSettings };
    const duration = engine.getToolSettings().magicPenDuration;
    if (duration > 0) engine.addTransientStroke({ ...stroke, maxAge: duration, createdAt: Date.now() });
    else engine.addObject(stroke);
  }

  public onPointerCancel(_worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.focusPointer === e.pointerId) this.focusPointer = null;
    this.activeStrokes.delete(e.pointerId);
    engine.getRenderer().setActiveStroke(e.pointerId, null);
  }

  public onDeactivate(engine: WhiteboardEngine): void {
    this.focusPointer = null;
    this.activeStrokes.clear();
    engine.getRenderer().clearActiveStrokes();
    engine.setSpotlight(null);
    engine.setMagnifier(null);
  }
}
