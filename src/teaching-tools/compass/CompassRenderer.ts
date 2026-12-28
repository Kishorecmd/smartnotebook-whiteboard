import { handles } from './CompassInteraction';
import { CompassObject } from '../../types';

export class CompassRenderer {
  public static render(ctx: CanvasRenderingContext2D, obj: CompassObject, zoom: number = 1) {
    ctx.save();

    // 1. Draw temporary radius guide
    ctx.beginPath();
    ctx.moveTo(obj.centerX, obj.centerY);
    ctx.lineTo(obj.centerX + Math.cos(obj.angle) * obj.radius, obj.centerY + Math.sin(obj.angle) * obj.radius);
    ctx.strokeStyle = 'rgba(100, 150, 255, 0.5)';
    ctx.lineWidth = 2 / zoom;
    ctx.setLineDash([5 / zoom, 5 / zoom]);
    ctx.stroke();
    ctx.setLineDash([]);

    const { hinge: { x: hx, y: hy }, pencil: { x: pencilX, y: pencilY } } = handles(obj);
    const tip = Math.min(12 / zoom, obj.radius * 0.23);
    const joint = Math.min(20 / zoom, obj.radius * 0.31);

    // Shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
    ctx.shadowBlur = 8 / zoom;
    ctx.shadowOffsetX = 4 / zoom;
    ctx.shadowOffsetY = 4 / zoom;

    // Draw Needle Leg
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(obj.centerX, obj.centerY);
    ctx.strokeStyle = '#cbd5e1'; // light metallic/grey
    ctx.lineWidth = Math.min(10 / zoom, obj.radius / 4);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Draw Pencil Leg
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(pencilX, pencilY);
    ctx.strokeStyle = '#94a3b8'; // slightly darker grey
    ctx.lineWidth = 10 / zoom;
    ctx.stroke();

    ctx.shadowColor = 'transparent';

    // Draw Hinge Body
    ctx.beginPath();
    ctx.arc(hx, hy, joint, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a'; // dark navy body
    ctx.fill();
    
    // Draw Hinge Inner Pin
    ctx.beginPath();
    ctx.arc(hx, hy, joint / 3, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();

    // Draw Needle Tip
    ctx.beginPath();
    ctx.arc(obj.centerX, obj.centerY, tip, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.lineWidth = 2 / zoom;
    ctx.strokeStyle = 'white';
    ctx.stroke();

    // Draw Pencil Tip
    ctx.beginPath();
    ctx.arc(pencilX, pencilY, tip, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b'; 
    ctx.fill();
    ctx.stroke();

    if (obj.pivotLocked) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(obj.centerX - tip / 3, obj.centerY - tip / 3, tip * 2 / 3, tip * 2 / 3);
    }
    ctx.restore();
  }
}
