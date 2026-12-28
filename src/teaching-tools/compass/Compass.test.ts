import { describe, expect, it, vi } from 'vitest';
import { SelectTool } from '../../engine/tools/SelectTool';
import { HitTest } from '../../engine/HitTest';
import type { WhiteboardEngine } from '../../engine/WhiteboardEngine';
import type { CompassObject, Point, ICommand } from '../../types';
import { CompassInteraction, construction, handles, withRadius } from './CompassInteraction';
import { createCompassObject } from './CompassTool';
import { createDefaultDocument, validateDocument } from '../../models/DocumentModel';

const base = createCompassObject({x:400,y:300});
const {needle,pencil,hinge} = handles(base);
function drag(a: Point, b: Point, zoom = 1, initial = base) {
  let list = [initial];
  let command!: ICommand;
  const tool = new SelectTool();
  const set = (next: CompassObject[]) => { list = next; };
  const engine = {
    getSelectedObjects:()=>list, getObjects:()=>list, getTransformer:()=>({getZoom:()=>zoom}),
    getRenderer:()=>({setSelectionBox:vi.fn()}), updateObjectsSilently:set, setObjects:set,
    getCommandManager:()=>({execute:(c: ICommand)=>{command=c; c.execute();}}),
  } as unknown as WhiteboardEngine;
  const e = {pointerType:'touch',pointerId:1} as PointerEvent;
  tool.onPointerDown(a,a,e,engine);
  tool.onPointerMove(b,b,e,engine);
  tool.onPointerUp(b,b,e,engine);
  const after = list[0];
  if (command) {
    command.undo();
    expect(list[0]).toEqual(initial);
    command.redo();
    expect(list[0]).toEqual(after);
  }
  return after;
}

describe('Compass constructions',()=>{
  it('moves the needle and honours a locked centre',()=>{
    expect(drag(needle,{x:440,y:350})).toMatchObject({centerX:440,centerY:350});
    expect(drag(needle,{x:440,y:350},1,{...base,pivotLocked:true}).centerX).toBe(400);
  });
  it('updates the diameter at double zoom and keeps corners concentric',()=>{
    expect(drag(pencil,{x:620,y:300},2)).toMatchObject({radius:220,width:440,x:180});
    expect(drag({x:554,y:454},{x:600,y:500})).toMatchObject({centerX:400,radius:196});
  });
  it('turns by the change in pointer angle without a jump',()=>{
    expect(Math.abs(drag(hinge,{x:hinge.x+1,y:hinge.y}).angle)).toBeLessThan(0.01);
    expect(drag(hinge,{x:400-(hinge.y-300),y:375}).angle).toBeCloseTo(Math.PI/2);
  });
  it('separates small touch targets and recovers a deselected tool',()=>{
    const small = withRadius(base,20);
    expect(CompassInteraction.hitTestCompass(needle,small,0.5)).toBe('compass-needle');
    expect(CompassInteraction.hitTestCompass(handles(small).pencil,small,0.5)).toBe('compass-pencil');
    expect(HitTest.hitTestObject(hinge,base)).toBe(true);
  });
  it('selects only the drawn part of an arc across zero',()=>{
    const arc = construction({...base,angle:Math.PI*1.75},90,'#000',4,'arc');
    expect(HitTest.hitTestObject(pencil,arc)).toBe(true);
    expect(HitTest.hitTestObject({x:250,y:300},arc)).toBe(false);
    expect(HitTest.hitTestObject(needle,arc)).toBe(false);
  });
  it('saves exact geometry and preferences for the next lesson',()=>{
    const doc = createDefaultDocument('Geometry');
    const circle = construction(base,360,'#000',4,'circle');
    const arc = construction(base,270,'#000',4,'arc');
    expect(circle.type).toBe('circle');
    expect(HitTest.hitTestObject(pencil,circle)).toBe(true);
    expect(arc).toMatchObject({type:'arc',endAngle:1.5*Math.PI});
    doc.pages[0].objects.push({...base,sweep:270,pixelsPerCm:50,pivotLocked:true},circle,arc);
    expect(validateDocument(doc).pages[0].objects[0]).toMatchObject({sweep:270,pixelsPerCm:50,pivotLocked:true});
  });
});
