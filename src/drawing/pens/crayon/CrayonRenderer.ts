import { Point } from '../../../types';
import { PenPreset } from '../PenPreset';
import { buildVertices, fillRibbon, smoothPoints, stableJitter } from '../PenEngine';
import { getCrayonTexture, getWaxPattern, seedFromPoints } from './CrayonTexture';

export class CrayonRenderer {
  public static render(
    ctx: CanvasRenderingContext2D,
    preset: PenPreset,
    points: Point[],
    color: string,
    size: number,
    opacity: number
  ): void {
    if (points.length === 0) return;

    // Retrieve crayon parameters (or fallback to presets if not strictly provided)
    const density = preset.textureDensity ?? 0.65;
    const roughness = preset.roughness ?? 0.5;
    // New strokes use one pressure-aware fill, including taps. This keeps the
    // opacity control linear and avoids dark seams on slow, overlapping marks.
    if (preset.textureSeed != null) {
      const seed = preset.textureSeed;
      const pattern = getWaxPattern(ctx, color, density, roughness, seed);
      const vertices = buildVertices(points, preset, size);
      for (const v of vertices) {
        const grain = Math.floor(v.x * 3 + v.y * 7);
        v.width *= 1 + stableJitter(seed + grain) * roughness * 0.13;
      }
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.globalCompositeOperation = preset.compositeMode || 'source-over';
      ctx.fillStyle = pattern ?? color;
      fillRibbon(ctx, vertices);
      ctx.restore();
      return;
    }

    // Replay older, unseeded boards with their original texture and coverage.
    const seed = seedFromPoints(points);

    // Fetch the cached procedural canvas pattern
    const pattern = getCrayonTexture({ color, size, density, roughness, seed }, ctx);

    ctx.save();
    // We apply opacity directly, but the pattern itself contains opacity gaps for paper texture.
    // When segments overlap, pigment naturally accumulates in those gaps.
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = preset.compositeMode || 'source-over';
    ctx.lineCap = preset.lineCap || 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = pattern || color;
    ctx.fillStyle = pattern || color;

    const smoothed = smoothPoints(points, preset);

    if (smoothed.length === 1) {
      // Draw a textured dot
      const pressure = smoothed[0].pressure ?? 0.5;
      const radius = Math.max(0.5, (size * (0.6 + pressure * 0.4)) / 2);

      ctx.beginPath();
      // Rough edges on the dot
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        const offset = stableJitter(seed + i) * radius * roughness * 0.4;
        const x = smoothed[0].x + Math.cos(theta) * (radius + offset);
        const y = smoothed[0].y + Math.sin(theta) * (radius + offset);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.fill();
      ctx.restore();
      return;
    }

    // Use buildVertices to get pressure-responsive widths for each point
    const vertices = buildVertices(points, preset, size);
    
    const edgeOffset = size * roughness * 0.2;
    
    // Each pass is one filled shape, so the wax is even along the line however
    // slowly it was drawn. Two base passes give the usual coverage.
    fillRibbon(ctx, vertices);
    fillRibbon(ctx, vertices);

    // Lighter pass nudged off-axis, to break the perfectly smooth edge.
    if (roughness > 0) {
      ctx.globalAlpha = opacity * 0.6;
      fillRibbon(ctx, vertices.map((v, i) => ({
        x: v.x + stableJitter(seed + i + 1) * edgeOffset,
        y: v.y + stableJitter(seed + i + 12) * edgeOffset,
        width: v.width * (0.8 + roughness * 0.3),
      })));
    }

    ctx.restore();
  }
}
