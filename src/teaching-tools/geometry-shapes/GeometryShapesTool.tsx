import React from 'react';
import { Shapes } from 'lucide-react';
import { TeachingToolRegistry } from '../TeachingToolRegistry';
import { DraggableOverlay } from '../components/DraggableOverlay';
import { LabLink } from '../../maths-lab/register';
import { useWhiteboardStore } from '../../store';
import { createStrokeObject } from '../../models';

// Connected paths keep each wireframe selectable and movable as a single object.
function polygon(n: number, start = -Math.PI / 2) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const angle = start + 2 * Math.PI * (i % n) / n;
    return [50 + 49 * Math.cos(angle), 50 + 49 * Math.sin(angle)];
  });
}
function oval(y: number, ry: number) {
  return polygon(72, Math.PI).map(([x, v]) => [x, y + (v - 50) * ry / 49]);
}
const flat = {
  Triangle: [[50,7],[100,93],[0,93],[50,7]],
  Square: [[0,0],[100,0],[100,100],[0,100],[0,0]],
  Rectangle: [[0,18],[100,18],[100,82],[0,82],[0,18]],
  Circle: polygon(96), Oval: oval(50, 32), Pentagon: polygon(5),
  Hexagon: polygon(6), Octagon: polygon(8, Math.PI / 8),
  Rhombus: [[50,0],[88,50],[50,100],[12,50],[50,0]],
};
const solids = {
  Cube: [[2,28],[72,28],[72,98],[2,98],[2,28],[28,2],[98,2],[72,28],[72,98],[98,72],[98,2],[98,72],[28,72],[28,2],[28,72],[2,98]],
  Cuboid: [[0,42],[76,42],[76,86],[0,86],[0,42],[24,14],[100,14],[76,42],[76,86],[100,58],[100,14],[100,58],[24,58],[24,14],[24,58],[0,86]],
  Pyramid: [[50,2],[0,78],[60,98],[100,68],[50,2],[60,98],[0,78],[39,53],[50,2],[39,53],[100,68]],
  Cone: [[50,1],...oval(82,16),[50,1],[99,82]],
  Cylinder: [...oval(17,15),...oval(83,15),...oval(83,15).slice(1,37),[99,17]],
  Sphere: [...oval(50,49),...oval(50,14)],
};

export const GeometryShapesTool: React.FC = () => {
  const { engine } = useWhiteboardStore();

  const addShape = (path: number[][]) => {
    if (!engine) return;
    
    const transformer = engine.getTransformer();
    const rect = engine.getCanvas().getBoundingClientRect();
    const center = transformer.screenToWorld({ x: rect.width / 2, y: Math.max(120, (rect.height - 180) / 2) });
    
    const scale = Math.min(200, rect.width * 0.62, rect.height * 0.42) / (100 * transformer.getZoom());
    const points = path.map(([x, y]) => ({
      x: center.x + (x - 50) * scale,
      y: center.y + (y - 50) * scale
    }));
    
    const stroke = createStrokeObject({
      tool: 'pen',
      points,
      color: engine.getToolSettings().color,
      width: engine.getToolSettings().penWidth,
      opacity: 1,
      zIndex: engine.getObjects().length + 1
    });
    stroke.smooth = false;
    
    engine.addObject(stroke);
    useWhiteboardStore.getState().setTool('select');
    engine.setSelectedIds([stroke.id]);
    useWhiteboardStore.getState().toggleOverlayTool('geometry-shapes');
  };

  return (
    <DraggableOverlay toolId="geometry-shapes" title="Geometry Shapes">
      <div style={{width: 'min(330px, 78vw)'}}>
        <div className="mb-2 grid gap-2"><LabLink tool="solids">Turn 3D shapes</LabLink><LabLink tool="shapes">Corners and fold lines</LabLink></div>
        {[flat, solids].map((group, index) => <section key={index}>
          <h3 className="mb-2 mt-1 text-sm font-bold text-slate-700">{index ? '3D wireframes' : '2D shapes'}</h3>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(group).map(([name, path]) => <button key={name}
              onClick={() => addShape(path)}
              className="flex flex-col items-center gap-1 rounded-xl border border-indigo-100 bg-indigo-50 p-2 text-xs font-semibold text-slate-800 hover:bg-indigo-100">
              <svg aria-hidden="true" width="36" height="36" viewBox="-5 -5 110 110">
                <polyline points={path.join(' ')} stroke={index ? '#08786b' : '#5543bc'} strokeWidth="5"
                  fill="none" strokeLinejoin="round" />
              </svg>{name}
            </button>)}
          </div>
        </section>)}
      </div>
    </DraggableOverlay>
  );
};

export const registerGeometryShapesTool = () => {
  TeachingToolRegistry.register({
    id: 'geometry-shapes',
    name: 'Geometry Shapes',
    icon: Shapes,
    category: 'MATHEMATICS',
    type: 'overlay-ui',
    description: 'Add 2D shapes and 3D wireframes.',
    component: GeometryShapesTool,
  });
};
