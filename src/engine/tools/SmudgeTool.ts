import { ITool } from './ITool';
import { Point } from '../../types';
import { useWhiteboardStore } from '../../store';
import type { WhiteboardEngine } from '../WhiteboardEngine';

/** Blends colour under the finger. One pointer at a time: two would pull the same wet paint in different directions. */
export class SmudgeTool implements ITool {
  public readonly name: string = 'smudge';
  private pointer: number | null = null;
  private started = false;

  private ring(engine: WhiteboardEngine, { x, y }: Point): void {
    engine.getRenderer().setEraserPreview({ x, y, radius: engine.getToolSettings().brushWidth / 2 * engine.getTransformer().getZoom() });
  }

  public onPointerDown(worldPoint: Point, screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.pointer !== null) return;
    this.pointer = e.pointerId;
    this.begin(worldPoint, engine);
    this.ring(engine, screenPoint);
  }

  /** The last smudge may still be drying when a quick child starts the next, so this is tried again as the finger moves. */
  private begin(worldPoint: Point, engine: WhiteboardEngine): void {
    const state = engine.getRenderer().beginSmudge(worldPoint);
    this.started = state === 'ready';
    if (state === 'empty') {
      this.pointer = null;
      useWhiteboardStore.getState().showToast('Colour something first. Then smudge it to blend.');
    }
  }

  public onPointerMove(worldPoint: Point, screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.pointer !== e.pointerId) return;
    if (!this.started) this.begin(worldPoint, engine);
    if (!this.started) return;
    engine.getRenderer().smudgeTo(worldPoint, engine.getToolSettings().brushWidth / 2);
    this.ring(engine, screenPoint);
  }

  public onPointerHover(_worldPoint: Point, screenPoint: Point, _e: PointerEvent, engine: WhiteboardEngine): void {
    this.ring(engine, screenPoint);
  }

  public onPointerUp(_worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.pointer !== e.pointerId) return;
    this.pointer = null;
    engine.getRenderer().setEraserPreview(null);
    if (this.started) void engine.commitSmudge();
    this.started = false;
  }

  public onPointerCancel(_worldPoint: Point, _screenPoint: Point, e: PointerEvent, engine: WhiteboardEngine): void {
    if (this.pointer === e.pointerId) this.onDeactivate(engine);
  }

  public onDeactivate(engine: WhiteboardEngine): void {
    // Choosing another tool must not throw away a smudge that is just being stored.
    if (this.started) engine.getRenderer().dropSmudge();
    this.pointer = null;
    this.started = false;
    engine.getRenderer().setEraserPreview(null);
  }
}
