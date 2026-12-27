import { describe, expect, it, vi } from 'vitest';
import { compareParts, intervals, protractorFrame } from './maths';
import { RulerSnapper } from '../engine/RulerSnapper';
import type { WhiteboardEngine } from '../engine/WhiteboardEngine';
import type { TeachingToolObject } from '../types';
import { createDefaultDocument, validateDocument } from '../models/DocumentModel';
import { graphPaper } from '../canvas/graphPaper';

describe('Maths tools', () => {
  it('retains graph paper and labels positive Y upwards', () => {
    const doc = createDefaultDocument('Plot');
    doc.pages[0].backgroundType = 'graph';
    expect(validateDocument(doc).pages[0].backgroundType).toBe('graph');
    const ctx = { save:vi.fn(), restore:vi.fn(), beginPath:vi.fn(), moveTo:vi.fn(),
      lineTo:vi.fn(), stroke:vi.fn(), fillText:vi.fn() };
    graphPaper(ctx as unknown as CanvasRenderingContext2D, { minX:0, minY:0, maxX:400, maxY:400 }, 1);
    expect(ctx.moveTo).toHaveBeenCalledWith(8,0);
    expect(ctx.fillText).toHaveBeenCalledWith('1',193,160);
    expect(ctx.fillText).toHaveBeenCalledWith('-1',193,240);
    expect(ctx.stroke).toHaveBeenCalledTimes(3);
  });
  it('accepts negative and decimal endpoints without unbounded or uneven ranges', () => {
    expect(intervals(-10,10,1)).toBe(20);
    expect(intervals(-0.3,0.4,0.1)).toBe(7);
    for (const step of [0, -1, 3, 0.001, Infinity, NaN]) expect(intervals(0,10,step)).toBe(0);
    expect(intervals(5,-5,1)).toBe(0);
  });
  it('compares without rounding', () => {
    expect(compareParts(1,3,8,24)).toBe('=');
    expect(compareParts(0,3,1,24)).toBe('<');
    expect(compareParts(7,9,3,4)).toBe('>');
  });
  function setup(toolId: string) {
    let tool: TeachingToolObject = { zIndex:1, locked:false, createdAt:0, updatedAt:0, id:'test', type:'teaching-tool', toolId, visible:true, x:300, y:200, width:200,
      height:115, rotation:Math.PI/2, toolData:{angleSnap:5} };
    const engine = { getObjects:()=>[tool], setObjects:(objs:TeachingToolObject[])=>{tool=objs[0];},
      getRenderer:()=>({setSnapIndicators:vi.fn()}) } as unknown as WhiteboardEngine;
    return { snap:new RulerSnapper(engine), current:()=>tool };
  }
  it('uses the visible crosshair and radius after rotation and resizing', () => {
    const {snap,current} = setup('protractor');
    const {center,radius} = protractorFrame(current());
    expect(center.x).toBeCloseTo(357.5);
    expect(center.y).toBeCloseTo(257.5);
    expect(radius).toBe(100);
    expect(snap.handlePointerDown({x:457.5,y:257.5},1)).toBe(true);
    expect(current().toolData.selectedAngle).toBeCloseTo(-Math.PI/2);
    snap.handlePointerMove({x:427.5,y:327.5},1);
    expect(current().toolData.selectedAngle).toBeCloseTo(-Math.PI/4);
    snap.handlePointerUp(1);
    const point = snap.snapPoint({x:407.5,y:311.5},1,false);
    expect(point.x).toBeCloseTo(409.5);
    expect(point.y).toBeCloseTo(309.5);
  });
  it('limits ruler snapping to the visible rotated edge', () => {
    const {snap} = setup('ruler');
    expect(snap.snapPoint({x:460,y:250},1,false).x).toBeCloseTo(457.5);
    expect(snap.snapPoint({x:460,y:500},1,false).isSnapped).toBeFalsy();
  });
});
