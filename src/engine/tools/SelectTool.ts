import { ITool } from './ITool';
import { Point, WhiteboardObject, TextObject, BoundingBox, HandleType } from '../../types';
import {
  getCombinedBoundingBox,
  calculateBoundingBox,
  rotatePoint,
} from '../../utils';
import { HitTest } from '../HitTest';
import { TransformObjectsCommand } from '../commands/TransformObjectsCommand';
import type { WhiteboardEngine } from '../WhiteboardEngine';
import { CompassInteraction, withRadius, hitsRound } from '../../teaching-tools/compass/CompassInteraction';
import { CompassObject } from '../../types';
import { GroupManager } from '../../objects/GroupManager';

type DragMode = 'idle' | 'moving' | 'resizing' | 'rotating' | 'marquee' | 'compass-drag';

export class SelectTool implements ITool {
  public readonly name: string = 'select';

  private dragMode: DragMode = 'idle';
  private startPoint: Point | null = null;
  private activeHandle: HandleType | null = null;

  // Snapshots for undo/redo and live math
  private initialBoundingBox: BoundingBox | null = null;
  private initialObjectSnapshots: WhiteboardObject[] = [];
  private initialAngle: number = 0;

  // Double click detection
  private lastClickTime: number = 0;
  private lastClickObjId: string | null = null;

  public onPointerDown(
    worldPoint: Point,
    _screenPoint: Point,
    e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    this.startPoint = worldPoint;
    const selectedObjects = engine.getSelectedObjects();
    const zoom = engine.getTransformer().getZoom();

    // 1. Check if clicking on an active selection's bounding box or handles
    if (selectedObjects.length > 0) {
      const box = getCombinedBoundingBox(selectedObjects, 4 / zoom, engine.getObjects());
      
      let handle: HandleType | null = null;
      
      // Special check for Compass custom handles
      if (selectedObjects.length === 1 && selectedObjects[0].type === 'compass') {
         handle = CompassInteraction.hitTestCompass(worldPoint, selectedObjects[0] as CompassObject, zoom);
      }
      
      // Fallback to bounding box handles
      if (!handle && box) {
         handle = HitTest.hitTestHandle(worldPoint, box, zoom, e.pointerType === 'touch' ? 26 : 12);
      }

      const one = selectedObjects.length === 1 ? selectedObjects[0] : null;
      if (handle === 'body' && one && (one.type === 'compass' || one.type === 'circle' || one.type === 'arc') &&
        !hitsRound(worldPoint, one, (e.pointerType === 'touch' ? 22 : 8) / zoom)) handle = null;
      if (handle) {
        const anyLocked = selectedObjects.some(obj => obj.locked);
        if (anyLocked) {
          this.dragMode = 'idle';
          return;
        }

        this.activeHandle = handle;
        this.initialBoundingBox = box;
        
        // Snapshot all descendants so children move/scale with the group
        const allAffected = GroupManager.getAllAffectedObjects(
          selectedObjects.map((o) => o.id),
          engine.getObjects()
        );
        this.initialObjectSnapshots = JSON.parse(JSON.stringify(allAffected));

        if (handle === 'rotate' && box) {
          this.dragMode = 'rotating';
          const cx = box.minX + box.width / 2;
          const cy = box.minY + box.height / 2;
          this.initialAngle = Math.atan2(worldPoint.y - cy, worldPoint.x - cx);
        } else if (handle === 'body') {
          this.dragMode = 'moving';
        } else if (handle === 'compass-needle' || handle === 'compass-pencil' || handle === 'compass-body') {
          this.dragMode = 'compass-drag';
        } else {
          this.dragMode = 'resizing';
        }
        return;
      }
    }

    // 2. Not clicking existing selection handle; hit test objects directly
    const hitObj = HitTest.findObjectAtPoint(
      worldPoint,
      engine.getObjects(),
      (e.pointerType === 'touch' ? 22 : 8) / zoom,
    );

    if (hitObj) {
      const now = Date.now();
      if (
        (hitObj.type === 'text' || hitObj.type === 'youtubeVideo' || hitObj.type === 'webApp') &&
        this.lastClickObjId === hitObj.id &&
        now - this.lastClickTime < 350
      ) {
        if (hitObj.type === 'text') {
          const textObj = hitObj as TextObject;
          engine.startTextEditing({
            id: textObj.id,
            worldPoint: { x: textObj.x, y: textObj.y },
            initialText: textObj.text,
            fontSize: textObj.fontSize,
            fontFamily: textObj.fontFamily,
            fontWeight: textObj.fontWeight,
            fontStyle: textObj.fontStyle,
            underline: textObj.underline,
            textAlign: textObj.textAlign,
            color: textObj.color,
            width: textObj.width,
            height: textObj.height,
            rotation: textObj.rotation,
          });
        } else if (hitObj.type === 'youtubeVideo' || hitObj.type === 'webApp') {
          engine.getObjectManager().updateObject(hitObj.id, { isInteractive: true });
        }
        
        this.lastClickTime = 0;
        this.lastClickObjId = null;
        this.dragMode = 'idle';
        return;
      }

      this.lastClickTime = now;
      this.lastClickObjId = hitObj.id;

      const isShift = e.shiftKey || e.ctrlKey || e.metaKey || engine.isAdditiveSelection();
      let newSelection = new Set(engine.getSelectedIds());
      
      if (isShift) {
        if (newSelection.has(hitObj.id)) {
          newSelection.delete(hitObj.id);
        } else {
          newSelection.add(hitObj.id);
        }
      } else {
        if (!engine.isSelected(hitObj.id)) {
          newSelection = new Set([hitObj.id]);
        }
      }

      // Expand to effective selection (select parent groups)
      newSelection = engine.getObjectManager().getEffectiveSelection(newSelection);
      // Ensure we don't select locked objects
      newSelection = engine.getObjectManager().filterLocked(newSelection);
      
      engine.setSelectedIds(Array.from(newSelection));

      // Prepare for potential move immediately
      const activeSelection = engine.getSelectedObjects();
      const anyLocked = activeSelection.some(obj => obj.locked);
      if (anyLocked) {
        this.dragMode = 'idle';
        this.activeHandle = null;
        this.initialObjectSnapshots = [];
      } else {
        const custom = activeSelection.length === 1 && hitObj.type === 'compass'
          ? CompassInteraction.hitTestCompass(worldPoint, hitObj, zoom) : null;
        this.dragMode = custom ? 'compass-drag' : 'moving';
        this.activeHandle = custom ?? 'body';
        this.initialBoundingBox = getCombinedBoundingBox(activeSelection, 4 / zoom, engine.getObjects());
        // Snapshot all descendants so children move/scale with the group
        const allAffected = GroupManager.getAllAffectedObjects(
          activeSelection.map((o) => o.id),
          engine.getObjects()
        );
        this.initialObjectSnapshots = JSON.parse(JSON.stringify(allAffected));
      }
    } else {
      // 3. Clicked empty canvas -> Start Marquee selection or deselect
      if (!e.shiftKey && !e.ctrlKey && !engine.isAdditiveSelection()) {
        engine.clearSelection();
      }
      this.dragMode = 'marquee';
      this.activeHandle = null;
      this.initialObjectSnapshots = [];
    }
  }

  public onPointerMove(
    worldPoint: Point,
    _screenPoint: Point,
    e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    const zoom = engine.getTransformer().getZoom();

    if (this.dragMode === 'idle') {
      // Hover cursor management
      this.updateCursor(worldPoint, engine);
      return;
    }

    if (!this.startPoint) return;

    if (this.dragMode === 'marquee') {
      const minX = Math.min(this.startPoint.x, worldPoint.x);
      const minY = Math.min(this.startPoint.y, worldPoint.y);
      const maxX = Math.max(this.startPoint.x, worldPoint.x);
      const maxY = Math.max(this.startPoint.y, worldPoint.y);
      const marqueeBox: BoundingBox = {
        minX,
        minY,
        maxX,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
      };

      engine.getRenderer().setMarqueeBox(marqueeBox);

      // Dynamically select objects within marquee
      const hits = HitTest.findObjectsInBox(marqueeBox, engine.getObjects());
      let hitIds = new Set(hits.map((h) => h.id));
      hitIds = engine.getObjectManager().getEffectiveSelection(hitIds);
      hitIds = engine.getObjectManager().filterLocked(hitIds);
      engine.setSelectedIds(Array.from(hitIds));
      return;
    }

    if (this.dragMode === 'compass-drag' && this.startPoint) {
       const dx = worldPoint.x - this.startPoint.x;
       const dy = worldPoint.y - this.startPoint.y;
       
       const compassSnapshot = this.initialObjectSnapshots[0] as CompassObject;
       let newCompass = { ...compassSnapshot };
       
       if (this.activeHandle === 'compass-needle') {
          if (compassSnapshot.pivotLocked) return;
          newCompass.centerX = compassSnapshot.centerX + dx;
          newCompass.centerY = compassSnapshot.centerY + dy;
          newCompass.x = compassSnapshot.x + dx;
          newCompass.y = compassSnapshot.y + dy;
       } else if (this.activeHandle === 'compass-pencil') {
         const x = Math.cos(compassSnapshot.angle) * compassSnapshot.radius + dx;
         const y = Math.sin(compassSnapshot.angle) * compassSnapshot.radius + dy;
         newCompass = withRadius(newCompass, Math.max(2, Math.hypot(x, y)));
         newCompass.angle = Math.atan2(y, x);
       } else if (this.activeHandle === 'compass-body') {
         const { centerX, centerY } = compassSnapshot;
         const start = Math.atan2(this.startPoint.y - centerY, this.startPoint.x - centerX);
         newCompass.angle += Math.atan2(worldPoint.y - centerY, worldPoint.x - centerX) - start;
       }

       engine.updateObjectsSilently([newCompass]);
       
       engine.getRenderer().setCompassReadout?.(newCompass);
       // Clear selection box so it doesn't look weird while manipulating handles, or update it
       engine.getRenderer().setSelectionBox(null, null); 
       return;
    }

    if (this.dragMode === 'moving') {
      const dx = worldPoint.x - this.startPoint.x;
      const dy = worldPoint.y - this.startPoint.y;

      const updatedObjects = this.initialObjectSnapshots.map((obj) => {
        if (obj.type === 'compass' && obj.pivotLocked) return obj;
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
          const stroke = { ...obj };
          stroke.x = obj.x + dx;
          stroke.y = obj.y + dy;
          stroke.points = stroke.points.map((p) => ({
            ...p,
            x: p.x + dx,
            y: p.y + dy,
          }));
          return stroke;
        }
        return obj;
      });

      engine.updateObjectsSilently(updatedObjects);
      const newBox = getCombinedBoundingBox(updatedObjects, 4 / zoom);
      engine.getRenderer().setSelectionBox(newBox, this.activeHandle);
      return;
    }

    if (this.dragMode === 'rotating' && this.initialBoundingBox) {
      const box = this.initialBoundingBox;
      const cx = box.minX + box.width / 2;
      const cy = box.minY + box.height / 2;
      const currentAngle = Math.atan2(worldPoint.y - cy, worldPoint.x - cx);
      let dAngle = currentAngle - this.initialAngle;

      if (e.shiftKey) {
        // Snap to 15-degree increments (PI / 12)
        const step = Math.PI / 12;
        dAngle = Math.round(dAngle / step) * step;
      }

      const updatedObjects = this.initialObjectSnapshots.map((obj) => {
        if (obj.type === 'stroke') {
          // Ink is rendered from world-space points; changing rotation alone
          // has no visible effect. All strokes share the selection's pivot.
          const points = obj.points.map(point => rotatePoint(point, { x: cx, y: cy }, dAngle));
          const bounds = calculateBoundingBox(points);
          return {
            ...obj,
            points,
            x: bounds.minX,
            y: bounds.minY,
            height: Math.max(1, bounds.height),
            updatedAt: Date.now(),
          };
        }
        if (obj.type === 'compass') return { ...obj, angle: obj.angle + dAngle };
        if (obj.type === 'arc') return { ...obj, startAngle: obj.startAngle + dAngle, endAngle: obj.endAngle + dAngle };
        if (obj.type === 'group') return obj;
        const newObj = { ...obj } as any;
        newObj.rotation = (obj.rotation || 0) + dAngle;
        return newObj;
      });

      engine.updateObjectsSilently(updatedObjects);
      const newBox = getCombinedBoundingBox(updatedObjects, 4 / zoom);
      engine.getRenderer().setSelectionBox(newBox, this.activeHandle);
      return;
    }

    if (this.dragMode === 'resizing' && this.initialBoundingBox && this.activeHandle) {
      const handle = this.activeHandle;
      const initialBox = this.initialBoundingBox;

      const dx = worldPoint.x - this.startPoint.x;
      const dy = worldPoint.y - this.startPoint.y;

      let newMinX = initialBox.minX;
      let newMinY = initialBox.minY;
      let newMaxX = initialBox.maxX;
      let newMaxY = initialBox.maxY;

      if (handle.includes('w')) newMinX += dx;
      if (handle.includes('e')) newMaxX += dx;
      if (handle.includes('n')) newMinY += dy;
      if (handle.includes('s')) newMaxY += dy;

      const newWidth = Math.max(10, newMaxX - newMinX);
      const newHeight = Math.max(10, newMaxY - newMinY);

      const scaleX = initialBox.width > 0 ? newWidth / initialBox.width : 1;
      const scaleY = initialBox.height > 0 ? newHeight / initialBox.height : 1;

      const originX = handle.includes('w') ? initialBox.maxX : initialBox.minX;
      const originY = handle.includes('n') ? initialBox.maxY : initialBox.minY;

      const updatedObjects = this.initialObjectSnapshots.map((obj) => {
        if (obj.type === 'compass' || obj.type === 'circle' || obj.type === 'arc') {
          // Keep single constructions concentric, including when using a side handle.
          if (this.initialObjectSnapshots.length === 1) {
            const horizontal = handle.includes('e') ? dx : handle.includes('w') ? -dx : 0;
            const vertical = handle.includes('s') ? dy : handle.includes('n') ? -dy : 0;
            const change = Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical;
            return withRadius(obj, Math.max(2, obj.radius + change));
          }
          if (obj.type === 'compass' && obj.pivotLocked) return obj;
          return withRadius(obj, obj.radius * Math.min(scaleX, scaleY),
            originX + (obj.centerX - originX) * scaleX, originY + (obj.centerY - originY) * scaleY);
        }
        if (obj.type === 'shape' || obj.type === 'text' || obj.type === 'image' || obj.type === 'youtubeVideo' || obj.type === 'webApp' || obj.type === 'video' || obj.type === 'audio' || obj.type === 'image-audio' || obj.type === 'pdf') {
          const newObj = { ...obj } as any;
          const relX = obj.x - originX;
          const relY = obj.y - originY;
          newObj.x = originX + relX * scaleX;
          newObj.y = originY + relY * scaleY;
          newObj.width = Math.max(5, obj.width * scaleX);
          newObj.height = Math.max(5, obj.height * scaleY);
          
          if (obj.type === 'text' && newObj.fontSize) {
            newObj.fontSize = Math.max(8, obj.fontSize * Math.min(scaleX, scaleY));
          }

          if (newObj.points) {
            newObj.points = newObj.points.map((p: any) => ({
              ...p,
              x: originX + (p.x - originX) * scaleX,
              y: originY + (p.y - originY) * scaleY,
            }));
          }
          return newObj;
        } else if (obj.type === 'stroke') {
          const stroke = { ...obj };
          stroke.points = stroke.points.map((p) => ({
            ...p,
            x: originX + (p.x - originX) * scaleX,
            y: originY + (p.y - originY) * scaleY,
          }));
          const bounds = calculateBoundingBox(stroke.points);
          stroke.x = bounds.minX;
          stroke.y = bounds.minY;
          // FreehandStroke.width is the pen thickness, not its bounding-box width.
          // Scaling it to bounds.width turns handwriting into huge overlapping blobs.
          stroke.width = Math.max(0.5, obj.width * Math.sqrt(scaleX * scaleY));
          stroke.height = Math.max(1, bounds.height);
          stroke.updatedAt = Date.now();
          return stroke;
        }
        return obj;
      });

      engine.updateObjectsSilently(updatedObjects);
      const newBox = getCombinedBoundingBox(updatedObjects, 4 / zoom);
      engine.getRenderer().setSelectionBox(newBox, this.activeHandle);
      return;
    }
  }

  public onPointerUp(
    _worldPoint: Point,
    _screenPoint: Point,
    _e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    if (this.dragMode === 'marquee') {
      engine.getRenderer().setMarqueeBox(null);
    } else if (this.dragMode === 'moving' || this.dragMode === 'resizing' || this.dragMode === 'rotating' || this.dragMode === 'compass-drag') {
      // Commit the transform command for undo/redo
      if (this.initialObjectSnapshots.length > 0) {
        const snapshotIds = new Set(this.initialObjectSnapshots.map(o => o.id));
        const currentStates = engine.getObjects().filter(o => snapshotIds.has(o.id));

        if (currentStates.length > 0) {
          const cmd = new TransformObjectsCommand(
            this.initialObjectSnapshots,
            currentStates,
            () => engine.getObjects(),
            (objects) => engine.setObjects(objects),
            this.dragMode === 'moving' || this.dragMode === 'compass-drag' ? 'Move' : this.dragMode === 'rotating' ? 'Rotate' : 'Resize'
          );
          // The drag preview only updates the canvas. Publishing the absolute
          // final snapshots also updates the document and marks it for saving.
          engine.getCommandManager().execute(cmd);
        }
      }
    }

    this.dragMode = 'idle';
    this.startPoint = null;
    this.activeHandle = null;
    this.initialBoundingBox = null;
    this.initialObjectSnapshots = [];

    engine.getRenderer().setCompassReadout?.(null);
    // Re-render selection box cleanly
    const zoom = engine.getTransformer().getZoom();
    const box = getCombinedBoundingBox(engine.getSelectedObjects(), 4 / zoom, engine.getObjects());
    engine.getRenderer().setSelectionBox(box, null);
  }

  public onPointerCancel(
    _worldPoint: Point,
    _screenPoint: Point,
    _e: PointerEvent,
    engine: WhiteboardEngine
  ): void {
    if (this.dragMode === 'compass-drag') engine.updateObjectsSilently(this.initialObjectSnapshots);
    engine.getRenderer().setCompassReadout?.(null);
    this.dragMode = 'idle';
    this.startPoint = null;
    this.activeHandle = null;
    engine.getRenderer().setMarqueeBox(null);
    const zoom = engine.getTransformer().getZoom();
    const box = getCombinedBoundingBox(engine.getSelectedObjects(), 4 / zoom, engine.getObjects());
    engine.getRenderer().setSelectionBox(box, null);
  }

  public onDeactivate(engine: WhiteboardEngine): void {
    if (this.dragMode === 'compass-drag') engine.updateObjectsSilently(this.initialObjectSnapshots);
    engine.getRenderer().setCompassReadout?.(null);
    this.dragMode = 'idle';
    this.startPoint = null;
    this.activeHandle = null;
    engine.getRenderer().setMarqueeBox(null);
    engine.getRenderer().setSelectionBox(null, null);
  }

  private updateCursor(worldPoint: Point, engine: WhiteboardEngine): void {
    const selectedObjects = engine.getSelectedObjects();
    const zoom = engine.getTransformer().getZoom();
    const canvas = engine.getCanvas();
    if (!canvas) return;

    if (selectedObjects.length > 0) {
      const box = getCombinedBoundingBox(selectedObjects, 4 / zoom, engine.getObjects());
      if (box) {
        const handle = HitTest.hitTestHandle(worldPoint, box, zoom);
        if (handle) {
          switch (handle) {
            case 'nw':
            case 'se':
              canvas.style.cursor = 'nwse-resize';
              return;
            case 'ne':
            case 'sw':
              canvas.style.cursor = 'nesw-resize';
              return;
            case 'n':
            case 's':
              canvas.style.cursor = 'ns-resize';
              return;
            case 'e':
            case 'w':
              canvas.style.cursor = 'ew-resize';
              return;
            case 'rotate':
              canvas.style.cursor = 'crosshair';
              return;
            case 'compass-pencil':
            case 'compass-body':
              canvas.style.cursor = 'crosshair';
              return;
            case 'compass-needle':
              canvas.style.cursor = 'move';
              return;
            case 'body':
              canvas.style.cursor = 'move';
              return;
          }
        }
      }
    }

    const hitObj = HitTest.findObjectAtPoint(worldPoint, engine.getObjects(), 8 / zoom);
    if (hitObj) {
      canvas.style.cursor = 'pointer';
    } else {
      canvas.style.cursor = 'default';
    }
  }
}
