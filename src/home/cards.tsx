import { Users, Clock3, BookOpen, CalendarClock, LogIn, RefreshCw, ArrowRight, Play } from 'lucide-react';
import { Avatar } from '../dashboard/Avatar';
import type { Student } from '../dashboard/model';
import { TeacherBadge } from './TeacherBadge';
import { displayTime, NO_DATA_TEXT, type AttendanceStatus, type ClassDataState, type LessonStatus } from './homeModel';

type AttendanceProps = {
  status: AttendanceStatus;
  students: Student[];
  canTake: boolean;
  onTake: () => void;
  onList: (which: 'present' | 'absent') => void;
  onSignIn: () => void;
  onRetry: () => void;
};

/** Names under one heading. Nothing is shown for an empty group. */
function NameList({ title, students, tone }: { title: string; students: Student[]; tone: string }) {
  if (!students.length) return null;
  return <><h3 className={`sc-status-${tone}`}>{title} · {students.length}</h3>
    <ul>{students.map(s => <li key={s.id}><Avatar name={s.name} photo={s.photo} /><span>{s.name}{s.status === 'late' && <small>Late</small>}{s.status === 'leave' && <small>On leave</small>}{s.status === 'half_day' && <small>Half day</small>}</span></li>)}</ul></>;
}

export function AttendanceCard({ status, students, canTake, onTake, onList, onSignIn, onRetry }: AttendanceProps) {
  return <section className="sc-card sc-attendance" aria-label="Today's attendance">
    <h2><Users size={18} aria-hidden="true" />Attendance</h2>
    {status.kind === 'signed-out' && <>
      <p className="sc-card-copy">Sign in to see today’s register.</p>
      <button className="sc-button" onClick={onSignIn}><LogIn size={18} />Teacher sign in</button>
    </>}
    {status.kind === 'no-class' && <>
      <p className="sc-card-copy">Choose your class to see today’s register.</p>
      <button className="sc-button" onClick={onSignIn}><LogIn size={18} />Choose class</button>
    </>}
    {status.kind === 'loading' && <div className="sc-skeleton" role="status" aria-label="Loading attendance" />}
    {status.kind === 'unavailable' && <>
      <p className="sc-card-copy">Attendance is unavailable right now.</p>
      <button className="sc-button" onClick={onRetry}><RefreshCw size={18} />Try again</button>
    </>}
    {status.kind === 'unmarked' && <>
      <p className="sc-figure"><b>{status.total}</b><span>students · not marked yet</span></p>
      {canTake && <button className="sc-button sc-button-primary" onClick={onTake}>Take attendance</button>}
    </>}
    {status.kind === 'marked' && <>
      <p className="sc-figure"><b>{status.total}</b><span>students in class</span></p>
      <div className="sc-tiles">
        <button className="sc-tile sc-tile-present" onClick={() => onList('present')} aria-label={`${status.present} present, show list`}><b>{status.present}</b>Present</button>
        <button className="sc-tile sc-tile-absent" onClick={() => onList('absent')} aria-label={`${status.absent} absent, show list`}><b>{status.absent}</b>Absent</button>
        <span className="sc-tile sc-tile-late"><b>{status.late}</b>Late</span>
      </div>
      {(status.other > 0 || status.unmarked > 0) && <p className="sc-meta">{[status.other && `${status.other} on leave or half day`, status.unmarked && `${status.unmarked} not marked`].filter(Boolean).join(' · ')}</p>}
      <div className="sc-names" role="region" aria-label="Student names" tabIndex={0}>
        <NameList title="Absent" tone="absent" students={students.filter(s => s.status === 'absent')} />
        <NameList title="Leave or half day" tone="other" students={students.filter(s => s.status === 'leave' || s.status === 'half_day')} />
        <NameList title="Present" tone="present" students={students.filter(s => s.status === 'present' || s.status === 'late')} />
      </div>
      {canTake && <button className="sc-link" onClick={onTake}>Edit attendance <ArrowRight size={16} /></button>}
    </>}
  </section>;
}

type LessonProps = { status: LessonStatus; partial: boolean; dataState: ClassDataState; studentMode: boolean; onStart: () => void };

export function LessonCard({ status, partial, dataState, studentMode, onStart }: LessonProps) {
  const title = status.kind === 'now' ? status.current.subject
    : status.kind === 'holiday' ? status.name
    : status.kind === 'between' ? 'Short break'
    : status.kind === 'done' ? 'Lessons are done for today'
    : status.kind === 'empty' ? 'No lessons scheduled'
    : 'Ready to teach';
  const label = status.kind === 'now' ? 'Now' : status.kind === 'holiday' ? 'Today' : 'Current lesson';
  return <section className="sc-card sc-lesson" aria-label="Current lesson">
    <h2><BookOpen size={18} aria-hidden="true" />{label}</h2>
    <p className="sc-lesson-title">{title}</p>
    {status.kind === 'now' && <>
      <p className="sc-lesson-time">{displayTime(status.current.start)} – {displayTime(status.current.end)}<span className="sc-meta"><Clock3 size={15} aria-hidden="true" />{status.remaining} min left</span></p>
      <div className="sc-progress" role="progressbar" aria-label="Lesson time used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(status.progress * 100)}><span style={{ width: `${status.progress * 100}%` }} /></div>
    </>}
    {status.kind === 'now' && status.current.kind === 'lesson' && <TeacherBadge role={`${status.current.subject} teacher`} name={status.current.teacher} photo={status.current.teacherPhoto} />}
    {status.kind === 'between' && <p className="sc-meta">Next lesson starts in {status.startsIn} min</p>}
    {status.kind === 'holiday' && <p className="sc-meta">Enjoy the break. Classroom tools are still here.</p>}
    {status.kind === 'unknown' && dataState !== 'ready' && <p className="sc-meta">{NO_DATA_TEXT[dataState]}</p>}
    {partial && !studentMode && ['now', 'between', 'done'].includes(status.kind) && <p className="sc-note">Your own lessons only. The full class timetable is not in the ERP yet.</p>}
    {!studentMode && <button className="sc-button sc-button-primary sc-start" onClick={onStart}><Play size={20} />Start lesson</button>}
  </section>;
}

export function NextCard({ status }: { status: LessonStatus }) {
  const next = status.kind === 'now' ? status.next : status.kind === 'between' ? status.next : undefined;
  return <section className="sc-card sc-next" data-subject={next?.subject} aria-label="Next period">
    <h2><CalendarClock size={18} aria-hidden="true" />Next period</h2>
    {next ? <>
      <p className="sc-next-title">{next.subject}</p>
      <p className="sc-next-time">{displayTime(next.start)}</p>
      {next.kind === 'lesson' && <TeacherBadge role="Teacher" name={next.teacher} photo={next.teacherPhoto} />}
    </> : <p className="sc-card-copy">{status.kind === 'unknown' ? 'No timetable loaded' : 'Nothing else today'}</p>}
  </section>;
}
