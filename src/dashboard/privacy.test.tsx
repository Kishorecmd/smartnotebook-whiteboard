import { describe, expect, it, vi } from 'vitest';
vi.mock('../store', () => ({ useWhiteboardStore: { getState: () => ({}) } }));
import { renderToStaticMarkup } from 'react-dom/server';
import { ConnectionDialog } from './dialogs';
import { HomeScreen } from '../home/HomeScreen';
import { previewData } from './preview';
import type { ClassroomData } from './data';

// A school morning in India. With the real clock, the sample lessons are over by about 10 pm and the tests fail.
vi.useFakeTimers({ now: new Date('2026-07-15T10:00:00+05:30'), toFake: ['Date'] });

const noop = () => {};
const teacher = { role: 'teacher' as const, name: 'Sample teacher', classes: [] };
// A complete ClassroomData with inert actions; tests override only what they exercise.
const fakeData = (overrides: Partial<ClassroomData> = {}): ClassroomData => ({
  mapping: null, snapshot: null, weather: null, session: null, ready: true, checked: true, erpBase: '', error: '', loading: false,
  refresh: noop, setSession: noop, saveMapping: noop, logout: async () => {}, ...overrides,
});
const allWidgets = { theme: 0, show: [], has: () => true, chooseTheme: noop, toggle: noop };
const home = (props: Partial<Parameters<typeof HomeScreen>[0]>) => renderToStaticMarkup(<HomeScreen now={Date.now()} mapping={null} snapshot={null} weather={null} studentMode={false} studio={allWidgets} data={fakeData()} preview={false} onPreview={noop} onStartLesson={noop} onConnection={noop} onTakeAttendance={noop} {...props} />);

describe('Student Mode', () => {
  it('removes students, attendance and teacher-only notices but keeps the learning goal and public notices', () => {
    const sample = previewData('Grade 3', 'normal', Date.now());
    const html = home({ ...sample, studentMode: true, preview: true, data: fakeData({ session: teacher }) });
    expect(html).not.toContain('Sample Student');
    expect(html).not.toContain('Teacher reminder');
    expect(html).not.toContain('Today&#x27;s attendance');
    expect(html).not.toContain('Start lesson');
    expect(html).not.toContain('Edit goal');
    // Every widget is on, so nothing a teacher picks can put these in front of the class.
    expect(html).not.toContain('Birthday');
    expect(html).not.toContain('Templates');
    expect(html).not.toContain('Award star');
    // The dictionary page leads on to the rest of the LMS.
    expect(html).not.toContain('lms.jaihind.school/dictionary');
    expect(html).toContain('Class stars');
    expect(html).toContain('Today’s learning');
    expect(html).toContain('bring your favourite story');
  });
  it('shows the register entry points in teacher mode', () => {
    const sample = previewData('Grade 3', 'normal', Date.now());
    const html = home({ ...sample, preview: true });
    expect(html).toContain('Today&#x27;s attendance');
    expect(html).toContain('students in class');
    for (const tile of ['Present', 'Absent', 'Late']) expect(html).toContain(`</b>${tile}<`);
    expect(html).toContain('Word of the day');
    expect(html).toContain('Start lesson');
  });
});

describe('home cards', () => {
  const now = Date.now();
  it('lists who is absent, away and present, with the teachers', () => {
    const sample = previewData('Grade 3', 'normal', now);
    const [one, two, ...rest] = sample.snapshot.attendance.students;
    const students = [{ ...one, status: 'late' as const }, { ...two, status: 'half_day' as const }, ...rest];
    const photo = `/api/classroom/photo/${'a'.repeat(32)}`;
    const html = home({ ...sample, snapshot: { ...sample.snapshot, teacherPhoto: photo, attendance: { ...sample.snapshot.attendance, students } } });
    expect(html.indexOf('Absent · 2')).toBeGreaterThan(0);
    expect(html.indexOf('Absent · 2')).toBeLessThan(html.indexOf('Leave or half day · 1'));
    expect(html.indexOf('Leave or half day · 1')).toBeLessThan(html.indexOf('Present · 9'));
    expect(html).toContain('Sample Student 1<small>Late</small>');
    expect(html).toContain('Class teacher');
    expect(html).toContain(photo);
    expect(html).toContain('Mathematics teacher');
    expect(html).toContain('Ravi (sample)');
  });
  it('names nobody before the register is marked', () => {
    expect(home({ ...previewData('Grade 3', 'unmarked', now) })).not.toContain('Sample Student 5');
  });
  it('never shows an old reading as today’s weather', () => {
    const { weather } = previewData('Grade 3', 'normal', now);
    expect(home({ weather })).toContain('Partly cloudy 29°C');
    const old = home({ weather: { ...weather, updatedAt: now - 26 * 3600000 } });
    expect(old).toContain('Forecast unavailable');
    expect(old).not.toContain('29°C');
  });
});

describe('offline dashboard', () => {
  it('keeps teaching reachable when the ERP and weather fail', () => {
    const { mapping } = previewData('Grade 3', 'normal', Date.now());
    const html = home({ mapping, data: fakeData({ error: 'ERP_UNAVAILABLE', session: teacher }) });
    expect(html).toContain('Attendance is unavailable right now');
    expect(html).toContain('Start lesson');
    expect(html).not.toContain('0%');
  });
  it('asks a signed-out board to sign in without inventing class data', () => {
    const html = home({});
    expect(html).toContain('Teacher sign in');
    expect(html).toContain('Sign in to see today’s lessons');
    expect(html).not.toMatch(/\d+ present/);
  });
});

it('offers class teacher login without an administrator role selector', () => {
  const html = renderToStaticMarkup(<ConnectionDialog data={fakeData()} close={noop} />);
  expect(html).toContain('Class teacher sign in'); expect(html).toContain('current-password'); expect(html).not.toContain('Administrator'); expect(html).not.toContain('Sign in as');
});
it('offers only assigned class teacher sections and selects the single assignment', () => {
  const html = renderToStaticMarkup(<ConnectionDialog data={fakeData({ session: { role: 'teacher', name: 'Sample Teacher', classes: [{ classId: '3', sectionId: '7', grade: 'Grade 3', section: 'A' }] } })} close={noop} />);
  expect(html).toContain('Open my classroom'); expect(html).toContain('value="3/7" selected'); expect(html).not.toContain('current-password');
});
