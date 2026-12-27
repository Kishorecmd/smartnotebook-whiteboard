import { intervals } from '../maths';
import { MoveHorizontal } from 'lucide-react';
import { TeachingToolRegistry } from '../TeachingToolRegistry';
import { TeachingToolObject, Point, BoundingBox } from '../../types';

const LINE_WIDTH = 800;
const LINE_HEIGHT = 100; // Hitbox height

export const registerNumberLineTool = () => {
  TeachingToolRegistry.register({
    id: 'number-line',
    name: 'Number Line',
    icon: MoveHorizontal,
    category: 'MATHEMATICS',
    type: 'canvas-object',
    description: 'Set a range and count in whole or decimal steps.',
    
    onActivate: (_engine: any) => {
    },

    objectFactory: (center: Point): TeachingToolObject => {
      return {
        id: `number-line_${Date.now()}`,
        type: 'teaching-tool',
        toolId: 'number-line',
        x: center.x - LINE_WIDTH / 2,
        y: center.y - LINE_HEIGHT / 2,
        width: LINE_WIDTH,
        height: LINE_HEIGHT,
        rotation: 0,
        zIndex: 100,
        visible: true,
        locked: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        toolData: {
          min: -10,
          max: 10,
        },
      };
    },

    getBoundingBox: (obj: TeachingToolObject): BoundingBox => {
      return {
        minX: obj.x,
        minY: obj.y,
        maxX: obj.x + obj.width,
        maxY: obj.y + obj.height,
        width: obj.width,
        height: obj.height,
      };
    },

    hitTest: (obj: TeachingToolObject, point: Point, _zoom: number): boolean | string => {
      const inX = point.x >= obj.x && point.x <= obj.x + obj.width;
      const inY = point.y >= obj.y && point.y <= obj.y + obj.height;
      return inX && inY;
    },

    renderer: (ctx: CanvasRenderingContext2D, obj: TeachingToolObject, _zoom: number) => {
      const { x, y, width, height, toolData } = obj;
      const centerY = y + height / 2;
      
      const step = toolData?.step ?? 1;
      const ticks = intervals(toolData?.min, toolData?.max, step);
      const min = ticks ? toolData.min : -10;
      const count = ticks || 20;
      const labels = Array.from({length: count + 1}, (_, i) =>
        String(Number((min + i * (ticks ? step : 1)).toFixed(6))));

      // Draw main line
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      // Left arrow
      ctx.moveTo(x + 20, centerY - 10);
      ctx.lineTo(x, centerY);
      ctx.lineTo(x + 20, centerY + 10);
      
      // Main segment
      ctx.moveTo(x, centerY);
      ctx.lineTo(x + width, centerY);
      
      // Right arrow
      ctx.moveTo(x + width - 20, centerY - 10);
      ctx.lineTo(x + width, centerY);
      ctx.lineTo(x + width - 20, centerY + 10);
      
      ctx.stroke();

      // Draw ticks
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      ctx.font = 'bold 15px sans-serif';
      const labelWidth = Math.max(...labels.map(label => ctx.measureText(label).width)) + 10;
      const paddingX = Math.min(width / 3, Math.max(30, labelWidth / 2));
      const stepPixels = (width - 2 * paddingX) / count;
      const labelStep = Math.max(1, Math.ceil(labelWidth / stepPixels));
      for (let i = 0; i <= count; i++) {
        const tickX = x + paddingX + i * stepPixels;
        ctx.beginPath();
        ctx.moveTo(tickX, centerY - 10);
        ctx.lineTo(tickX, centerY + 10);
        ctx.lineWidth = labels[i] === '0' ? 4 : 2;
        ctx.stroke();

        if (i === count || i === 0 || (i % labelStep === 0 && count - i >= labelStep)) {
          ctx.fillText(labels[i], tickX, centerY + 12, Math.min(width / 3, labelWidth));
        }
      }
    }
  });
};
