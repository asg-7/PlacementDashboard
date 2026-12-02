import { useEffect, useState } from 'react';
import { getStartOfCurrentWeekIso } from '../../utils/storage';

const MEANINGFUL_ACTION_TYPES = [
  'Added a job, checked eligibility & saved it',
  'Opened application, tailored resume & submitted/logged it',
  'Sent personalised outreach message to a real named person',
  'Completed genuine follow-up with recruiter or contact',
  'Confirmed job eligibility with the employer'
];

export default function PreparationView({ state, mutateState, addToast }) {
  // Study timer (in seconds)
  const [timerMinutesInput, setTimerMinutesInput] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  // Quick logs
  const [dsaTitle, setDsaTitle] = useState('');
  const [dsaPlatform, setDsaPlatform] = useState('LeetCode');
  const [dsaTopic, setDsaTopic] = useState('Arrays & Hashing');
  const [dsaIndependent, setDsaIndependent] = useState(true);
  const [dsaType, setDsaType] = useState('solve'); // 'solve' | 'revision'
  const [taskInput, setTaskInput] = useState('');
  const [actionType, setActionType] = useState(MEANINGFUL_ACTION_TYPES[0]);
  const [actionDetail, setActionDetail] = useState('');

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const weekStartIso = getStartOfCurrentWeekIso();
  const prep = state.preparation || {};
  const dsaLogs = prep.dsaLogs || [];
  const studyTasks = prep.studyTasks || [];
  const studySessions = prep.studySessions || [];
  const minDayActions = prep.minimumDayActions || [];
  const restDays = prep.restDays || [];

  const independentThisWeek = dsaLogs.filter(
    (d) => d.independent && d.type !== 'revision' && (d.date || '') >= weekStartIso
  ).length;
  const todayDsaCount = dsaLogs.filter((d) => d.date === todayIso).length;
  const todayMinActions = minDayActions.filter((a) => a.date === todayIso);
  const todayMinutes = studySessions
    .filter((s) => s.date === todayIso)
    .reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const isRestDayToday = restDays.includes(todayIso);

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleLogDsa = (e) => {
    e.preventDefault();
    if (!dsaTitle.trim()) {
      addToast('Enter a problem or revision topic title', 'warning');
      return;
    }
    mutateState((draft) => {
      draft.preparation.dsaLogs.unshift({
        id: `dsa-${Date.now()}`,
        title: dsaTitle.trim(),
        platform: dsaPlatform,
        topic: dsaTopic.trim(),
        date: todayIso,
        independent: dsaIndependent,
        type: dsaType
      });
    });
    setDsaTitle('');
    addToast('DSA progress logged ✓', 'success');
  };

  const handleLogTimerSession = () => {
    const elapsedSec = Math.max(60, timerMinutesInput * 60 - secondsLeft);
    const loggedMinutes = Math.max(1, Math.round(elapsedSec / 60));
    mutateState((draft) => {
      draft.preparation.studySessions.unshift({
        id: `sess-${Date.now()}`,
        date: todayIso,
        minutes: loggedMinutes
      });
    });
    setRunning(false);
    setSecondsLeft(timerMinutesInput * 60);
    addToast(`Logged ${loggedMinutes} study minutes ✓`, 'success');
  };

  const handleAddStudyTask = (e) => {
    e.preventDefault();
    if (!taskInput.trim()) return;
    mutateState((draft) => {
      draft.preparation.studyTasks.unshift({
        id: `task-${Date.now()}`,
        title: taskInput.trim(),
        done: false,
        date: todayIso
      });
    });
    setTaskInput('');
  };

  const handleLogMinAction = (e) => {
    e.preventDefault();
    if (!actionDetail.trim()) {
      addToast('Describe the specific company/person/action so counts stay meaningful', 'warning');
      return;
    }
    mutateState((draft) => {
      draft.preparation.minimumDayActions.unshift({
        id: `mda-${Date.now()}`,
        date: todayIso,
        actionType,
        detail: actionDetail.trim()
      });
    });
    setActionDetail('');
    addToast('Meaningful action logged ✓', 'success');
  };

  return (
    <div className="mvp-page">
      {/* MINIMUM-DAY MODE (§13) */}
      <div className="card">
        <div className="card-header-row">
          <div>
            <h2>Preparation (Gate 1: Basic DSA Tracker, Timer &amp; Minimum-Day Mode)</h2>
            <p className="mvp-muted-note">
              Full adaptive curriculum planner arrives in Gate 3 after `docs/gameplan.md` is approved.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              className={`btn btn-xs ${prep.minimumDayMode ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() =>
                mutateState((draft) => {
                  draft.preparation.minimumDayMode = !draft.preparation.minimumDayMode;
                })
              }
            >
              Minimum-Day Mode: {prep.minimumDayMode ? 'ON (60m)' : 'OFF'}
            </button>
            <button
              className={`btn btn-xs ${isRestDayToday ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() =>
                mutateState((draft) => {
                  const list = draft.preparation.restDays || [];
                  if (list.includes(todayIso)) {
                    draft.preparation.restDays = list.filter((d) => d !== todayIso);
                  } else {
                    draft.preparation.restDays = [...list, todayIso];
                  }
                })
              }
            >
              {isRestDayToday ? 'Rest Day Logged ✓ (Streak Safe)' : 'Log Rest Day Today'}
            </button>
          </div>
        </div>

        <div className="mvp-elig-box" style={{ marginTop: '10px' }}>
          <strong>Minimum Day (60 minutes total):</strong>{' '}
          <span>DSA / Revision today: <strong>{todayDsaCount}/1</strong></span> ·{' '}
          <span>Meaningful app/outreach actions today: <strong>{todayMinActions.length}/2</strong></span> ·{' '}
          <span>Study time logged today: <strong>{todayMinutes} min</strong></span>
          {isRestDayToday && <span> · Rest day active (no penalty, missed days never accumulate tasks).</span>}
        </div>
      </div>

      <div className="mvp-grid-2">
        {/* STUDY TIMER */}
        <div className="card">
          <h3>Study Timer</h3>
          <div className="mvp-timer-display" data-testid="study-timer-display">
            {formatTimer(secondsLeft)}
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px' }}>
            <label style={{ fontSize: '12px' }}>
              Minutes:
              <input
                type="number"
                min="5"
                max="180"
                value={timerMinutesInput}
                onChange={(e) => {
                  const m = Math.max(1, Number(e.target.value) || 25);
                  setTimerMinutesInput(m);
                  if (!running) setSecondsLeft(m * 60);
                }}
                style={{ width: '64px', marginLeft: '6px' }}
              />
            </label>
            <button className="btn btn-primary btn-xs" onClick={() => setRunning(!running)}>
              {running ? 'Pause' : 'Start'}
            </button>
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(timerMinutesInput * 60);
              }}
            >
              Reset
            </button>
            <button className="btn btn-ghost btn-xs" onClick={handleLogTimerSession}>
              Log Session
            </button>
          </div>

          <h4 style={{ marginTop: '16px' }}>Meaningful Action Log (Minimum Day)</h4>
          <form onSubmit={handleLogMinAction} className="mvp-form-stack" style={{ marginTop: '8px' }}>
            <select value={actionType} onChange={(e) => setActionType(e.target.value)}>
              {MEANINGFUL_ACTION_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                style={{ flex: 1 }}
                placeholder="Specific detail (e.g. Messaged Ananya at Razorpay)"
                value={actionDetail}
                onChange={(e) => setActionDetail(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-xs">Log</button>
            </div>
          </form>
        </div>

        {/* BASIC DSA PROGRESS TRACKER */}
        <div className="card">
          <h3>Basic DSA Progress ({independentThisWeek} independent solves this week)</h3>
          <form onSubmit={handleLogDsa} className="mvp-form-stack" style={{ marginTop: '8px' }}>
            <input
              placeholder="Problem title or revision topic *"
              value={dsaTitle}
              onChange={(e) => setDsaTitle(e.target.value)}
              data-testid="dsa-title-input"
            />
            <div className="mvp-form-grid">
              <select value={dsaPlatform} onChange={(e) => setDsaPlatform(e.target.value)}>
                <option value="LeetCode">LeetCode</option>
                <option value="Striver A2Z">Striver A2Z</option>
                <option value="NeetCode">NeetCode</option>
                <option value="HackerRank">HackerRank</option>
                <option value="Revision">Revision</option>
              </select>
              <input value={dsaTopic} onChange={(e) => setDsaTopic(e.target.value)} placeholder="Topic" />
              <select value={dsaType} onChange={(e) => setDsaType(e.target.value)}>
                <option value="solve">Problem Solve</option>
                <option value="revision">Meaningful Revision</option>
              </select>
            </div>
            <label className="mvp-check-row">
              <input
                type="checkbox"
                checked={dsaIndependent}
                onChange={(e) => setDsaIndependent(e.target.checked)}
              />
              <span>Solved independently (no AI / no hints)</span>
            </label>
            <button type="submit" className="btn btn-primary btn-sm">Log DSA Entry</button>
          </form>

          {dsaLogs.length > 0 && (
            <ul className="mvp-task-list" style={{ marginTop: '12px' }}>
              {dsaLogs.slice(0, 8).map((log) => (
                <li key={log.id} style={{ fontSize: '12px' }}>
                  <strong>{log.title}</strong> ({log.platform} · {log.topic}) — {log.date} ·{' '}
                  {log.independent ? 'Independent ✓' : 'Assisted / Review'}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* TASK COMPLETION LOGGING + APPROVED CURRICULUM LINKS */}
      <div className="mvp-grid-2">
        <div className="card">
          <h3>Study Tasks</h3>
          <form onSubmit={handleAddStudyTask} style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <input
              style={{ flex: 1 }}
              placeholder="Add study task..."
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-xs">Add</button>
          </form>
          {studyTasks.length === 0 ? (
            <div className="mvp-muted-note" style={{ marginTop: '10px' }}>No study tasks logged yet.</div>
          ) : (
            <ul className="mvp-task-list" style={{ marginTop: '10px' }}>
              {studyTasks.map((t) => (
                <li key={t.id}>
                  <label className="mvp-check-row">
                    <input
                      type="checkbox"
                      checked={Boolean(t.done)}
                      onChange={() =>
                        mutateState((draft) => {
                          const target = draft.preparation.studyTasks.find((x) => x.id === t.id);
                          if (target) target.done = !target.done;
                        })
                      }
                    />
                    <span style={{ textDecoration: t.done ? 'line-through' : 'none' }}>{t.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h3>Curriculum Seed Links (`data/seed-links.json`)</h3>
          <p className="mvp-muted-note">
            `docs/gameplan.md` is pending user approval for Gate 3. Only links extracted from the existing app are shown; unverified items remain `link_pending`.
          </p>
          <ul className="mvp-task-list" style={{ marginTop: '10px' }}>
            {(state.curriculumLinks || []).map((res) => (
              <li key={res.name} style={{ fontSize: '12px' }}>
                <strong>{res.name}</strong> ({res.category}):{' '}
                {res.url ? (
                  <a href={res.url} target="_blank" rel="noreferrer">{res.url}</a>
                ) : (
                  <span className="mvp-badge mvp-badge-neutral">link_pending</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
