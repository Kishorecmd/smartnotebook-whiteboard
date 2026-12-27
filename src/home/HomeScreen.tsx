import { useEffect, useState } from 'react';
import { dateKey, minuteOfDay, type Mapping, type Snapshot, type Weather } from '../dashboard/model';
import type { ClassroomData } from '../dashboard/data';
import { DashboardModal } from '../dashboard/dialogs';
import { Avatar } from '../dashboard/Avatar';
import { AttendanceCard, LessonCard, NextCard } from './cards';
import { TimetableStrip } from './TimetableStrip';
import { attendanceStatus, classDataState, greetingFor, lessonStatus, NO_DATA_TEXT, parseObjectives, timetableItems, type Objective } from './homeModel';
import { BirthdayCard, ObjectivesCard } from './extras';
import { WordOfTheDay } from './WordCard';
import { TeacherBadge } from './TeacherBadge';
import { WeatherBanner } from './Weather';
import './home.css';
import { Studio, StudioTools } from './Studio';
import type { StudioState } from './studioModel';

const SCENARIOS: [string, string][] = [['normal', 'Attendance marked'], ['unmarked', 'Not marked'], ['all', 'All present'], ['break', 'Break'], ['lunch', 'Lunch'], ['empty', 'No classes'], ['holiday', 'Holiday'], ['offline', 'ERP unavailable'], ['weather', 'Weather unavailable']];

type Props = {
  now: number;
  mapping: Mapping | null;
  snapshot: Snapshot | null;
  weather: Weather | null;
  studentMode: boolean;
  studio: StudioState;
  data: ClassroomData;
  preview: boolean;
  onPreview: (enabled: boolean, grade?: string, scenario?: string) => void;
  onStartLesson: () => void;
  onConnection: () => void;
  onTakeAttendance: () => void;
};

/** The welcome dashboard: who is here, what is happening now, and one tap to start teaching. */
export function HomeScreen({ now, mapping, snapshot, weather, studentMode, studio, data, preview, onPreview, onStartLesson, onConnection, onTakeAttendance }: Props) {
  const [list, setList] = useState<'present' | 'absent' | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  // Objectives are kept for this session only, like the old single goal.
  const [objectives, setObjectives] = useState<Objective[] | null>(null);
  const [draft, setDraft] = useState('');
  const [scenario, setScenario] = useState('normal');
  useEffect(() => { if (studentMode) { setList(null); setEditingGoal(false); } }, [studentMode]);

  const timezone = mapping?.timezone || 'Asia/Kolkata';
  const signedIn = !!data.session;
  const lesson = lessonStatus(snapshot, now, timezone);
  const dataState = classDataState({ snapshot, error: data.error, signedIn, hasClass: !!mapping, preview });
  const attendance = attendanceStatus(snapshot, dataState);
  const goals = objectives ?? parseObjectives(snapshot?.learning ?? '');
  const birthdays = snapshot?.students.filter(s => s.birthday) ?? [];
  const openEditor = () => { setDraft(goals.map(o => o.text).join('\n')); setEditingGoal(true); };
  const date = new Intl.DateTimeFormat('en-IN', { timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const publicNotice = snapshot?.notices.find(n => n.public);
  const students = snapshot?.attendance.students.filter(s => list === 'present' ? s.status === 'present' || s.status === 'late' : s.status === 'absent') ?? [];

  return <div className={`sc-home theme-${studio.theme} ${studentMode ? 'sc-student-mode' : ''}`} aria-label="Classroom home">
    {preview && <div className="sc-preview" role="status">
      <b>Preview · sample data only</b>
      {!studentMode && <>
        <select aria-label="Preview classroom" value={mapping?.grade} onChange={e => onPreview(true, e.target.value, scenario)}>{['KG', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4'].map(g => <option key={g}>{g}</option>)}</select>
        <select aria-label="Preview scenario" value={scenario} onChange={e => { setScenario(e.target.value); onPreview(true, mapping?.grade, e.target.value); }}>{SCENARIOS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button onClick={() => onPreview(false)}>Exit preview</button>
      </>}
    </div>}

    <section className="sc-welcome">
      <Studio studio={studio} studentMode={studentMode} />
      <div className="hello">
        <h1>{greetingFor(minuteOfDay(now, timezone))}{mapping ? `, ${mapping.grade}` : ''}!</h1>
        <p>{date}{mapping ? ` · Section ${mapping.section}` : ''}</p>
        {!studentMode && <a className="sc-admissions-link" href="/?experience=admissions" target="_blank" rel="noopener noreferrer">Admissions presentation ↗</a>}
      </div>
      {snapshot && <TeacherBadge role="Class teacher" name={snapshot.teacher} photo={snapshot.teacherPhoto} />}
      <WeatherBanner weather={weather} now={now} sample={preview} />
      {!mapping && !preview && !studentMode && <button className="sc-link" onClick={() => onPreview(true)}>Preview the layout with sample data</button>}
    </section>

    <div className="sc-cards">
      {!studentMode && studio.has(0) && <AttendanceCard status={attendance} students={snapshot?.attendance.students ?? []} canTake={!!mapping && !preview && !!snapshot} onTake={onTakeAttendance} onList={setList} onSignIn={onConnection} onRetry={data.refresh} />}
      <LessonCard status={lesson} partial={!!snapshot && !snapshot.timetable.complete} dataState={dataState} studentMode={studentMode} onStart={onStartLesson} />
      {studio.has(1) && <NextCard status={lesson} />}
    </div>

    {studio.has(2) && <TimetableStrip items={timetableItems(snapshot, now, timezone)} holiday={snapshot?.timetable.holiday} emptyText={dataState === 'ready' ? 'No lessons scheduled today.' : NO_DATA_TEXT[dataState]} />}

    <div className="sc-extras">
      <StudioTools studio={studio} studentMode={studentMode} />
      {studio.has(3) && <ObjectivesCard objectives={goals} studentMode={studentMode} onEdit={openEditor}
        onToggle={i => setObjectives(goals.map((o, j) => (j === i ? { ...o, done: !o.done } : o)))} />}
      {studio.has(4) && <WordOfTheDay date={dateKey(now, timezone)} studentMode={studentMode} />}
      {studio.has(5) && !studentMode && birthdays.length > 0 && <BirthdayCard students={birthdays} />}
    </div>

    {studentMode && publicNotice && <p className="sc-announcement" role="status">{publicNotice.text}</p>}

    {!studentMode && list && <DashboardModal title={list === 'present' ? 'Present students' : 'Absent students'} close={() => setList(null)}>
      <div className="live-student-list">{students.map(s => <div key={s.id}><Avatar name={s.name} photo={s.photo} className="" /><b>{s.name}</b><small>{s.status}</small></div>)}</div>
      {list === 'absent' && students.length === 0 && <p>Everyone is here today.</p>}
    </DashboardModal>}
    {!studentMode && editingGoal && <DashboardModal title="Today's learning objectives" close={() => setEditingGoal(false)}>
      <label>One objective per line, up to five<textarea maxLength={900} value={draft} onChange={e => setDraft(e.target.value)} placeholder={'Recognise the letter sound\nFind pictures that start with it\nWrite the letter'} /></label>
      <p className="live-muted">Shown in Student Mode. Tick them off as the lesson goes. Kept for this session only.</p>
      <button className="live-button live-primary" onClick={() => { setObjectives(parseObjectives(draft, goals)); setEditingGoal(false); }}>Save objectives</button>
    </DashboardModal>}
  </div>;
}
