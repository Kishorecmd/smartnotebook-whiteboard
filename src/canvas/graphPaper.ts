// The origin stays fixed in document space when panning, exporting or zooming.
export function graphPaper(ctx: CanvasRenderingContext2D,
  bounds: { minX: number; minY: number; maxX: number; maxY: number }, zoom: number) {
  const { minX, minY, maxX, maxY } = bounds;
  const origin = 200;
  const unit = 40;
  const stride = Math.max(1, Math.ceil(34 / (unit * zoom)));
  ctx.save();
  function lines(step: number, colour: string, weight: number) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = weight / zoom;
    ctx.beginPath();
    for (let x = Math.ceil(minX / step) * step; x <= maxX; x += step) {
      ctx.moveTo(x, minY); ctx.lineTo(x, maxY);
    }
    for (let y = Math.ceil(minY / step) * step; y <= maxY; y += step) {
      ctx.moveTo(minX, y); ctx.lineTo(maxX, y);
    }
    ctx.stroke();
  }
  if (zoom >= 0.55) lines(unit / 5, '#deecfa', 0.7);
  lines(unit, '#9ac0e8', 1);
  ctx.strokeStyle = '#274475';
  ctx.fillStyle = '#193765';
  ctx.lineWidth = 1.8 / zoom;
  ctx.beginPath();
  ctx.moveTo(minX, origin); ctx.lineTo(maxX, origin);
  ctx.moveTo(origin, minY); ctx.lineTo(origin, maxY);
  ctx.stroke();
  ctx.font = '600 ' + 12 / zoom + 'px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (let i = Math.ceil((minX - origin) / unit / stride) * stride; i <= (maxX - origin) / unit; i += stride) {
    ctx.fillText(String(i), origin + i * unit - (i ? 0 : 10 / zoom), origin + 13 / zoom);
  }
  ctx.textAlign = 'right';
  for (let i = Math.ceil((minY - origin) / unit / stride) * stride; i <= (maxY - origin) / unit; i += stride) {
    if (i) ctx.fillText(String(-i), origin - 7 / zoom, origin + i * unit);
  }
  ctx.fillText('x', maxX - 8 / zoom, origin - 13 / zoom);
  ctx.fillText('y', origin + 18 / zoom, minY + 14 / zoom);
  ctx.restore();
}
