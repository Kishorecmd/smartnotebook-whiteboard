import { z } from 'zod';

export const widgetKinds = ['text', 'timer', 'clock', 'sound', 'random', 'groups', 'symbols', 'traffic', 'dice', 'score', 'spinner'] as const;
export type WidgetKind = typeof widgetKinds[number];
export const backgrounds = ['meadow', 'sunrise', 'lavender', 'paper', 'midnight'] as const;
const value = z.union([z.string().max(30000), z.number().finite(), z.boolean(), z.null()]);
export const widgetSchema = z.object({
  id: z.string(), kind: z.enum(widgetKinds), x: z.number().min(0).max(1), y: z.number().min(0).max(1),
  width: z.number().min(220).max(900), height: z.number().min(180).max(800),
  data: z.record(z.string(), value),
});
export const screenSchema = z.object({ id: z.string(), title: z.string().max(100), background: z.enum(backgrounds), widgets: z.array(widgetSchema).max(60) });
export const workspaceSchema = z.object({ version: z.literal(1), activeId: z.string(), screens: z.array(screenSchema).min(1).max(50) });
export type ClassroomWidget = z.infer<typeof widgetSchema>;
export type ClassroomScreen = z.infer<typeof screenSchema>;
export type ClassroomWorkspace = z.infer<typeof workspaceSchema>;
export const STORAGE_KEY = 'jhw_classroom_workspace_v1';
const id = () => crypto.randomUUID();
export const labels: Record<WidgetKind, string> = { text: 'Text', timer: 'Timer', clock: 'Clock', sound: 'Sound level', random: 'Random name', groups: 'Group maker', symbols: 'Work symbols', traffic: 'Traffic light', dice: 'Dice', score: 'Scoreboard', spinner: 'Spinner' };
export function makeWidget(kind: WidgetKind, index = 0): ClassroomWidget {
  const data: ClassroomWidget['data'] = {};
  if (kind === 'text') Object.assign(data, { heading: 'Today’s focus', text: 'Write your instructions here.\n\nWhat will we learn today?' });
  if (kind === 'timer') Object.assign(data, { duration: 600, remaining: 600, endAt: null });
  if (kind === 'sound') Object.assign(data, { limit: 60, sensitivity: 1, alert: false });
  if (kind === 'symbols') data.mode = 'quiet';
  if (kind === 'traffic') data.light = 'green';
  if (kind === 'dice') Object.assign(data, { count: 1, result: '1' });
  if (kind === 'random' || kind === 'groups') Object.assign(data, { names: '', result: '', groupCount: 3 });
  if (kind === 'score') Object.assign(data, { nameA: 'Team Sun', nameB: 'Team Moon', scoreA: 0, scoreB: 0 });
  if (kind === 'spinner') Object.assign(data, { options: '1\n2\n3\n4\n5\n6', result: '', turn: 0 });
  return { id: id(), kind, x: 0.06 + (index % 3) * 0.29, y: 0.13 + (Math.floor(index / 3) % 5) * 0.08, width: kind === 'text' ? 390 : kind === 'sound' ? 340 : 300, height: kind === 'text' ? 380 : kind === 'sound' ? 480 : kind === 'clock' ? 390 : kind === 'timer' ? 350 : kind === 'spinner' ? 420 : 300, data };
}
export type ScreenTemplate = 'welcome' | 'focus' | 'blank' | keyof typeof activityScreens;
/** Ready-made activities: a note with the steps, and the two widgets the class needs for them. */
const activityScreens = {
  circle: { title: 'Morning circle', background: 'lavender', heading: 'Good morning, class!', text: 'Greet your partner.\n\nLook at the clock. What time is it?\n\nTell your partner one thing you want to learn today.', widgets: [['clock', {}], ['symbols', { mode: 'pairs' }]] },
  sounds: { title: 'Phonics • Spin a sound', background: 'sunrise', heading: 'Spin and say', text: 'Spin the wheel.\nSay the sound.\nName a word that starts with it.\n\nTake turns until the timer rings.', widgets: [['spinner', { options: 's\na\nt\ni\np\nn' }], ['timer', { duration: 180, remaining: 180 }]] },
  ten: { title: 'Maths • Make ten', background: 'meadow', heading: 'What makes ten?', text: 'Roll one die.\nSay the number.\nHow many more make ten?\n\nEarn a point for each correct answer.', widgets: [['dice', {}], ['score', { nameA: 'Topaz Tiger', nameB: 'Sapphire Shark' }]] },
  teams: { title: 'Team challenge', background: 'lavender', heading: 'Act it out', text: 'Spin the wheel.\nAct out the action without speaking.\n\nThe other team earns a point if they guess the action.', widgets: [['spinner', { options: 'jump\nswim\nread\nclap\ndance\nsleep' }], ['score', { nameA: 'Emerald Eagle', nameB: 'Diamond Dragon' }]] },
  exit: { title: 'Exit ticket', background: 'paper', heading: 'Before we go', text: 'Draw one thing you learnt.\n\nWrite one question you still have.\n\nShare your picture when the timer rings.', widgets: [['timer', { duration: 180, remaining: 180 }], ['symbols', { mode: 'quiet' }]] },
} satisfies Record<string, { title: string; background: ClassroomScreen['background']; heading: string; text: string; widgets: [WidgetKind, ClassroomWidget['data']][] }>;
function makeActivity(template: keyof typeof activityScreens): ClassroomScreen {
  const { title, background, heading, text, widgets } = activityScreens[template];
  const parts = [['text', { heading, text }], ...widgets] as [WidgetKind, ClassroomWidget['data']][];
  return { id: id(), title, background, widgets: parts.map(([kind, data], i) => {
    const widget = makeWidget(kind);
    return { ...widget, x: [0.012, 0.371, 0.687][i], y: 0.045, width: i ? 342 : 395, height: kind === 'spinner' ? 480 : 416, data: { ...widget.data, ...data } };
  }) };
}
export function makeScreen(template: ScreenTemplate = 'blank'): ClassroomScreen {
  if (template !== 'welcome' && template !== 'focus' && template !== 'blank') return makeActivity(template);
  const screen: ClassroomScreen = { id: id(), title: { welcome: 'Morning welcome', focus: 'Quiet focus', blank: 'Untitled screen' }[template], background: 'meadow', widgets: [] };
  if (template === 'blank') return screen;
  const note = makeWidget('text'); note.x = 0.03; note.y = 0.14;
  note.data = template === 'welcome' ? { heading: 'Good morning, class!', text: 'A fresh start. A curious mind.\n\n01   Settle in and get comfortable.\n02   Get your notebook ready.\n03   Let’s discover something new.' }
    : { heading: 'A little time to focus.', text: 'Read the question carefully.\nThink it through on your own.\nWrite down your ideas.\n\nYou’ve got this.' };
  const timer = makeWidget('timer'); timer.x = 0.39; timer.y = 0.14;
  const third = makeWidget('symbols'); third.x = 0.69; third.y = 0.14;
  if (template === 'focus') screen.background = 'lavender';
  screen.widgets = [note, timer, third];
  return screen;
}
/** Ready-made screens are laid out for a stage this wide; a narrower one, such as a tablet's, gets narrower widgets so they do not overlap. */
const TEMPLATE_STAGE = 1120;
export function fitScreen(screen: ClassroomScreen, stageWidth: number): ClassroomScreen {
  if (!stageWidth || stageWidth >= TEMPLATE_STAGE) return screen;
  return { ...screen, widgets: screen.widgets.map(w => ({ ...w, width: Math.max(220, Math.floor(w.width * stageWidth / TEMPLATE_STAGE)) })) };
}
export function initialWorkspace(): ClassroomWorkspace {
  const screen = makeScreen('welcome');
  return { version: 1, activeId: screen.id, screens: [screen] };
}
export function parseWorkspace(raw: string): ClassroomWorkspace {
  const workspace = workspaceSchema.parse(JSON.parse(raw));
  const screenIds = workspace.screens.map(s => s.id);
  if (new Set(screenIds).size !== screenIds.length) throw new Error('Duplicate screens');
  for (const screen of workspace.screens) if (new Set(screen.widgets.map(w => w.id)).size !== screen.widgets.length) throw new Error('Duplicate widgets');
  if (!screenIds.includes(workspace.activeId)) workspace.activeId = screenIds[0];
  return workspace;
}
export function remainingSeconds(data: ClassroomWidget['data'], now: number): number {
  return typeof data.endAt === 'number' ? Math.max(0, Math.ceil((data.endAt - now) / 1000)) : Math.max(0, Number(data.remaining) || 0);
}
export function readNames(raw: string): string[] { return raw.split(/\r?\n/).map(n => n.trim()).filter(Boolean).slice(0, 500); }
export function makeGroups(names: string[], count: number, random = Math.random): string[][] {
  const shuffled = [...names];
  for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  const groups: string[][] = Array.from({ length: Math.max(1, Math.min(Math.floor(count) || 1, names.length || 1)) }, () => []);
  shuffled.forEach((name, i) => groups[i % groups.length].push(name));
  return groups;
}



/** Keep restored screens valid even when another widget filled the freed slot. */
export function restoreWidget(workspace: ClassroomWorkspace, screenId: string, widget: ClassroomWidget): ClassroomWorkspace {
  const screen = workspace.screens.find(s => s.id === screenId);
  if (!screen || screen.widgets.length >= 60 || screen.widgets.some(w => w.id === widget.id)) return workspace;
  return { ...workspace, screens: workspace.screens.map(s => s.id === screenId ? { ...s, widgets: [...s.widgets, widget] } : s) };
}

/**
 * Spinner maths. The wheel turns clockwise by `turn` degrees and the pointer
 * sits at the top, so the slice under it is found from the remaining angle.
 */
export function segmentAt(turn: number, count: number): number {
  const slice = 360 / count;
  const under = ((360 - (turn % 360)) % 360 + 360) % 360;
  return Math.min(count - 1, Math.floor(under / slice));
}

/**
 * How far a 3D die turns to show `face` on top of `turns` full tumbles. The cube
 * puts 1 at the front, 2 right, 3 top, 4 bottom, 5 left and 6 at the back, so
 * opposite faces add up to 7 as on a real die.
 */
export function diceRotation(face: number, turns = 0): { x: number; y: number } {
  const rest: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  const [x, y] = rest[Math.max(1, Math.min(6, Math.round(face) || 1))];
  return { x: x + turns * 360, y: y + turns * 360 };
}

/** The next turn: at least five full spins further, stopping mid-way through slice `index`. */
export function spinTo(index: number, count: number, turn: number, spins = 5): number {
  const slice = 360 / count;
  const target = (360 - (index + 0.5) * slice) % 360;
  const base = turn - (turn % 360) + spins * 360;
  return base + target;
}
