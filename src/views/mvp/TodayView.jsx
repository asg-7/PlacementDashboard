import { useEffect, useMemo, useState } from 'react';
import { EmptyState, StateBanner } from '../../components/shared/StatePatterns';
import { buildTop10JobsToday } from '../../domain/jobScoring';
import { inferRoleFamilyWithConfidence } from '../../domain/rolePrep';
import {
  DAILY_TIME_BLOCKS,
  buildCrossGateActionQueue,
  completeActionItemInDraft,
  computeTodayDashboardMetrics,
  logDailyTimeSessionInDraft
} from '../../domain/todayCoach';
import { evaluateQualityApplication, isFeedRefreshStale, isSubmittedApplication } from '../../utils/quality';
import { daysUntilTarget, shouldShowExportReminder } from '../../utils/storage';

const MEANINGFUL_ACTION_TYPES = [
  'Added a job, checked eligibility & saved it',
  'Opened application, tailored resume & submitted/logged it',
  'Sent personalised outreach message to a real named person',
  'Completed genuine follow-up with recruiter or contact',
  'Confirmed job eligibility with the employer'
];

export default function TodayView({
  state,
  mutateState,
  addToast,
  onNavigate,
  showWelcomeBack,
  onDismissWelcomeBack,
  onExportJson,
  sourceHealth = null,
  failedFetches = null,
  initialPanel = ''
}) {
  const [editingTargets, setEditingTargets] = useState(false);
  const [editingAllocation, setEditingAllocation] = useState(false);
  const [editingCheckpointId, setEditingCheckpointId] = useState(null);
  const [cpDraft, setCpDraft] = useState({ targetApps: '', targetOutreach: '', targetDsa: '' });
  const [logMinutesInput, setLogMinutesInput] = useState({});
  const [checkpointsOpen, setCheckpointsOpen] = useState(false);

  // Study Log / Focus Timer (merged cleanly from PreparationView using existing state.preparation)
  const [studyPanelOpen, setStudyPanelOpen] = useState(initialPanel === 'study');
  const [taskInput, setTaskInput] = useState('');
  const [timerMinutesInput, setTimerMinutesInput] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [actionType, setActionType] = useState(MEANINGFUL_ACTION_TYPES[0]);
  const [actionDetail, setActionDetail] = useState('');

  useEffect(() => {
    if (initialPanel === 'study') {
      setStudyPanelOpen(true);
    }
  }, [initialPanel]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const now = useMemo(() => new Date(), []);
  const metrics = useMemo(
    () => computeTodayDashboardMetrics(state, { now, sourceHealth, failedFetches }),
    [state, now, sourceHealth, failedFetches]
  );
  const actionQueue = useMemo(
    () => buildCrossGateActionQueue(state, { todayIso: metrics.todayIso }),
    [state, metrics.todayIso]
  );
  const topShortlist = useMemo(
    () =>
      buildTop10JobsToday(state.jobs || [], {
        settings: state.settings || {},
        applications: state.applications || [],
        inferRoleFamilyFn: inferRoleFamilyWithConfidence
      }),
    [state.jobs, state.settings, state.applications]
  );

  const todayIso = metrics.todayIso;
  const daysLeft = daysUntilTarget('2027-02-01', now);
  const applications = (state.applications || []).filter((a) => !a.archived);
  const offers = applications.filter((a) => a.status === 'Offer' || a.status === 'Accepted');
  const targets = metrics.weeklyTargets;

  const prep = state.preparation || {};
  const studyTasks = prep.studyTasks || [];
  const openStudyTasks = studyTasks.filter((t) => !t.done).slice(0, 6);
  const studySessions = prep.studySessions || [];
  const dsaLogs = prep.dsaLogs || [];
  const minDayActions = prep.minimumDayActions || [];
  const restDays = prep.restDays || [];
  const todayDsaCount =
    dsaLogs.filter((d) => d.date === todayIso).length +
    (state.dsaAttempts || []).filter((a) => (a.date || '').slice(0, 10) === todayIso).length;
  const todayMinActions = minDayActions.filter((a) => a.date === todayIso);
  const todayStudyMinutes = studySessions
    .filter((s) => s.date === todayIso)
    .reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const isRestDayToday = restDays.includes(todayIso);

  const showExportBanner = shouldShowExportReminder(state.meta, now, state.userPreferences);
  const mutationsSinceExport = Number(state.meta?.mutationsSinceLastExport) || 0;
  const feedStale = isFeedRefreshStale(state.meta?.lastJobRefreshAt, now);
  const smallPoolWarning = metrics.ftEligible.length + metrics.ftUnclear.length < 50;

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const getCheckpointStatus = (cp) => {
    const hasAppsTarget = Number.isFinite(Number(cp.targetApps)) && Number(cp.targetApps) > 0;
    const hasOutreachTarget = Number.isFinite(Number(cp.targetOutreach)) && Number(cp.targetOutreach) > 0;
    const hasDsaTarget = Number.isFinite(Number(cp.targetDsa)) && Number(cp.targetDsa) > 0;
    if (!hasAppsTarget && !hasOutreachTarget && !hasDsaTarget) {
      return null;
    }
    const ratios = [];
    if (hasAppsTarget) ratios.push(metrics.totalsAllTime.submitted / Number(cp.targetApps));
    if (hasOutreachTarget) ratios.push(metrics.totalsAllTime.outreach / Number(cp.targetOutreach));
    if (hasDsaTarget) ratios.push(metrics.totalsAllTime.dsaIndependent / Number(cp.targetDsa));
    const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    if (avg >= 1.05) return 'ahead';
    if (avg >= 0.8) return 'on_track';
    return 'behind';
  };

  const handleSaveTargets = (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nextTargets = {
      applicationsPerWeek: Math.max(1, Number(fd.get('applicationsPerWeek')) || 15),
      outreachPerWeek: Math.max(1, Number(fd.get('outreachPerWeek')) || 5),
      dsaPerWeek: Math.max(1, Number(fd.get('dsaPerWeek')) || 10),
      portfolioMilestonesPerWeek: Math.max(1, Number(fd.get('portfolioMilestonesPerWeek')) || 1)
    };
    mutateState((draft) => {
      draft.weeklyTargets = nextTargets;
      if (!draft.userPreferences) draft.userPreferences = {};
      draft.userPreferences.weeklyTargets = {
        ...(draft.userPreferences.weeklyTargets || {}),
        ...nextTargets
      };
    });
    setEditingTargets(false);
    addToast?.('Weekly targets updated ✓', 'success');
  };

  const handleSaveAllocation = (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nextAlloc = {};
    for (const b of DAILY_TIME_BLOCKS) {
      const val = Number(fd.get(b.key));
      nextAlloc[b.key] = Number.isFinite(val) && val >= 0 ? val : b.defaultHours;
    }
    mutateState((draft) => {
      if (!draft.userPreferences) draft.userPreferences = {};
      draft.userPreferences.dailyTimeAllocationHours = nextAlloc;
    });
    setEditingAllocation(false);
    addToast?.('Daily time allocation updated ✓', 'success');
  };

  const handleSaveCheckpoint = (cpId) => {
    mutateState((draft) => {
      const target = draft.checkpoints.find((c) => c.id === cpId);
      if (target) {
        target.targetApps = cpDraft.targetApps === '' ? null : Number(cpDraft.targetApps);
        target.targetOutreach = cpDraft.targetOutreach === '' ? null : Number(cpDraft.targetOutreach);
        target.targetDsa = cpDraft.targetDsa === '' ? null : Number(cpDraft.targetDsa);
      }
    });
    setEditingCheckpointId(null);
  };

  const handleAddStudyTask = (e) => {
    e.preventDefault();
    if (!taskInput.trim()) return;
    mutateState((draft) => {
      if (!draft.preparation) draft.preparation = {};
      if (!Array.isArray(draft.preparation.studyTasks)) draft.preparation.studyTasks = [];
      draft.preparation.studyTasks.unshift({
        id: `task-${Date.now()}`,
        title: taskInput.trim(),
        done: false,
        date: todayIso
      });
    });
    setTaskInput('');
  };

  const handleLogTimerSession = () => {
    const elapsedSec = Math.max(60, timerMinutesInput * 60 - secondsLeft);
    const loggedMinutes = Math.max(1, Math.round(elapsedSec / 60));
    mutateState((draft) => {
      if (!draft.preparation) draft.preparation = {};
      if (!Array.isArray(draft.preparation.studySessions)) draft.preparation.studySessions = [];
      draft.preparation.studySessions.unshift({
        id: `sess-${Date.now()}`,
        date: todayIso,
        minutes: loggedMinutes
      });
    });
    setTimerRunning(false);
    setSecondsLeft(timerMinutesInput * 60);
    addToast?.(`Logged ${loggedMinutes} study minutes ✓`, 'success');
  };

  const handleLogMinAction = (e) => {
    e.preventDefault();
    if (!actionDetail.trim()) {
      addToast?.('Describe the specific company/person/action so counts stay meaningful', 'warning');
      return;
    }
    mutateState((draft) => {
      if (!draft.preparation) draft.preparation = {};
      if (!Array.isArray(draft.preparation.minimumDayActions)) draft.preparation.minimumDayActions = [];
      draft.preparation.minimumDayActions.unshift({
        id: `mda-${Date.now()}`,
        date: todayIso,
        actionType,
        detail: actionDetail.trim()
      });
    });
    setActionDetail('');
    addToast?.('Meaningful action logged ✓', 'success');
  };

  const totalQualityAppCount = applications.filter(
    (a) => isSubmittedApplication(a) && evaluateQualityApplication(a).isQuality
  ).length;

  const topMatches = topShortlist.items.slice(0, 4);

  return (
    <div className="mvp-page">
      {/* 1. COMMAND HEADER */}
      <div className="card mvp-hero-card">
        <div className="mvp-hero-row">
          <div>
            <div className="mvp-eyebrow">PLACEMENT OS 2027 · COMMAND CENTRE</div>
            <h1 className="mvp-title">
              {daysLeft >= 0
                ? `${daysLeft} days until Feb 1, 2027`
                : `${Math.abs(daysLeft)} days past Feb 1, 2027 (Jul–Sep 2027 window)`}
            </h1>
            <p className="mvp-subtitle" data-testid="today-refresh-status">
              Today: <strong>{todayIso}</strong> · Target: ₹{state.settings?.minCompensationLpa || 8}+ LPA ·{' '}
              Last export: <strong>{state.meta?.lastExportAt ? state.meta.lastExportAt.slice(0, 10) : 'Never'}</strong> ·{' '}
              Feed: <strong>{metrics.refreshStatus.lastJobRefreshAt ? metrics.refreshStatus.lastJobRefreshAt.slice(0, 10) : 'Never'}</strong>
              {metrics.refreshStatus.totalSources > 0 && (
                <> ({metrics.refreshStatus.healthySourceCount} healthy, {metrics.refreshStatus.failedSourceCount} failed)</>
              )}
            </p>
          </div>

          <div className="mvp-hero-actions">
            <button
              type="button"
              className={`btn btn-xs ${prep.minimumDayMode ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() =>
                mutateState((draft) => {
                  if (!draft.preparation) draft.preparation = {};
                  draft.preparation.minimumDayMode = !draft.preparation.minimumDayMode;
                })
              }
              data-testid="today-min-day-toggle"
            >
              Minimum Day (60m): {prep.minimumDayMode ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${isRestDayToday ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() =>
                mutateState((draft) => {
                  if (!draft.preparation) draft.preparation = {};
                  const list = draft.preparation.restDays || [];
                  if (list.includes(todayIso)) {
                    draft.preparation.restDays = list.filter((d) => d !== todayIso);
                  } else {
                    draft.preparation.restDays = [...list, todayIso];
                  }
                })
              }
            >
              {isRestDayToday ? 'Rest Day ✓' : 'Rest Day'}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${studyPanelOpen ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setStudyPanelOpen((prev) => !prev)}
              data-testid="toggle-study-timer-btn"
            >
              Focus Timer ({todayStudyMinutes + metrics.totalLoggedMinutesToday}m)
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('jobs')}>
              + Capture Job
            </button>
          </div>
        </div>

        {/* Non-blocking status pills (instead of 5 full-width stacked banners) */}
        {(metrics.revisionQueue.dueOrOverdue.length > 0 || metrics.openMilestones.length > 0 || smallPoolWarning) && (
          <div className="mvp-pill-row" style={{ marginTop: '12px' }}>
            {metrics.revisionQueue.dueOrOverdue.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onNavigate('dsa')}
                data-testid="today-revisions-banner"
              >
                DSA Revisions Due: {metrics.revisionQueue.dueOrOverdue.length} ({metrics.revisionQueue.overdue.length} overdue) →
              </button>
            )}
            {metrics.openMilestones.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onNavigate('projects')}
                data-testid="today-milestones-banner"
              >
                Open Milestones: {metrics.openMilestones.length} →
              </button>
            )}
            {smallPoolWarning && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onNavigate('applications', { tab: 'outreach' })}
              >
                Job pool {metrics.ftEligible.length + metrics.ftUnclear.length} &lt; 50 · Push Referrals →
              </button>
            )}
          </div>
        )}
      </div>

      {/* SINGLE PRIORITIZED ATTENTION STRIP */}
      {offers.length > 0 ? (
        <div className="mvp-banner mvp-banner-success" role="status">
          <div>
            <strong>Offer received ({offers.length}):</strong> Review terms or compare active processes in Applications.
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate('applications')}>
            Open Offer Workflow
          </button>
        </div>
      ) : showExportBanner ? (
        <div className="mvp-banner mvp-banner-warn" role="status" data-testid="export-reminder-banner">
          <div>
            <strong>Backup reminder:</strong>{' '}
            {!state.meta?.lastExportAt
              ? 'No JSON backup exported yet.'
              : mutationsSinceExport >= (state.userPreferences?.backupReminderMutationThreshold || 10)
                ? `${mutationsSinceExport} new change(s) recorded since ${state.meta.lastExportAt.slice(0, 10)}.`
                : `Last export was ${state.meta.lastExportAt.slice(0, 10)} (>48h ago).`}{' '}
            LocalStorage is browser-only.
          </div>
          <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
            <button type="button" className="btn btn-primary btn-xs" onClick={onExportJson}>
              Export JSON now
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() =>
                mutateState((draft) => {
                  draft.meta.exportBannerDismissedAt = new Date().toISOString();
                  draft.meta.exportSnoozedAtMutationCount = draft.meta.mutationsSinceLastExport || 0;
                })
              }
            >
              Snooze 24h
            </button>
          </div>
        </div>
      ) : showWelcomeBack ? (
        <div className="mvp-banner mvp-banner-info" role="status" data-testid="welcome-back-banner">
          <div>
            <strong>Welcome back!</strong> Over 48 hours since your last visit. Toggle Minimum Day (60m) for a low-friction restart — missed days never accumulate penalties.
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onDismissWelcomeBack}>
            Dismiss
          </button>
        </div>
      ) : feedStale ? (
        <StateBanner
          tone="info"
          title="Feed refresh >24h old"
          message="Automated ATS feed is older than 24h. Refresh live boards or reload dataset in Jobs."
          actionLabel="Open Jobs"
          onAction={() => onNavigate('jobs')}
        />
      ) : null}

      {/* NO-DATA HONEST EMPTY ONBOARDING */}
      {!metrics.hasAnyData && (
        <EmptyState
          testId="today-empty-onboarding"
          title="Workspace has zero records yet"
          description="No sample jobs, fake applications, or fabricated metrics are injected. Capture or scan jobs, restore a JSON backup, or start your DSA/Learning roadmap."
          actionLabel="Capture or Scan Jobs"
          onAction={() => onNavigate('jobs')}
        />
      )}

      {/* 2. 4 HIGH-SIGNAL SUMMARY CARDS */}
      <div className="mvp-stat-grid">
        <div className="metric">
          <div className="metric-label">This Week&apos;s Output</div>
          <div className="metric-val" data-testid="kpi-submitted-week">{metrics.submittedThisWeek.length}</div>
          <div className="metric-sub">
            Quality: {metrics.qualityThisWeek.length} wk / {totalQualityAppCount} all · {metrics.outreachThisWeek.length} outreach
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">Pipeline Needing Action</div>
          <div className="metric-val" data-testid="kpi-hiring-due">
            {metrics.dueAssessments.length + metrics.upcomingInterviews.length}
          </div>
          <div className="metric-sub">
            {metrics.dueAssessments.length} OA · {metrics.upcomingInterviews.length} interviews ·{' '}
            <span data-testid="kpi-followup-due">{metrics.awaitingFollowUp.length}</span> follow-ups due
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">Eligible Jobs Ready</div>
          <div className="metric-val" style={{ color: 'var(--green)' }}>{metrics.ftEligible.length}</div>
          <div className="metric-sub">{metrics.awaitingReview.length} awaiting review</div>
        </div>
        <div className="metric">
          <div className="metric-label">Prep &amp; Logged Today</div>
          <div className="metric-val" style={{ color: 'var(--electric)' }}>{metrics.dsaIndependentThisWeekCount}</div>
          <div className="metric-sub">
            DSA indep (wk) · {metrics.revisionQueue.dueOrOverdue.length} rev due · {metrics.totalLoggedMinutesToday + todayStudyMinutes}m today
          </div>
        </div>
      </div>

      {/* 3. PRIMARY 2-COLUMN EXECUTION WORKSPACE */}
      <div className="mvp-grid-2">
        {/* LEFT: ACTION QUEUE + STUDY TASKS + INTEGRATED STUDY TIMER */}
        <div className="card" data-testid="today-action-queue">
          <div className="card-header-row">
            <h3>What To Do Today ({actionQueue.length})</h3>
            {prep.minimumDayMode && (
              <span className="mvp-badge mvp-badge-likely_eligible">
                60m Min Day: {todayDsaCount}/1 DSA · {todayMinActions.length}/2 actions
              </span>
            )}
          </div>

          {actionQueue.length === 0 ? (
            <div className="mvp-empty">
              No urgent queued actions. Scan jobs in{' '}
              <button type="button" className="mvp-link-btn" onClick={() => onNavigate('jobs')}>Jobs</button> or log an outreach contact in{' '}
              <button type="button" className="mvp-link-btn" onClick={() => onNavigate('applications', { tab: 'outreach' })}>Outreach</button>.
            </div>
          ) : (
            <ul className="mvp-action-list" style={{ marginTop: '8px' }}>
              {actionQueue.slice(0, 6).map((act) => (
                <li key={act.id} className="mvp-action-row" data-testid={`today-action-${act.id}`}>
                  <div>
                    <div className="mvp-action-title">{act.label}</div>
                    <div className="mvp-muted-note">{act.detail}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    {act.canCompleteInline && (
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={() => {
                          let updated = false;
                          mutateState((draft) => {
                            updated = completeActionItemInDraft(draft, act, { now: new Date() });
                          });
                          if (updated) {
                            addToast?.(`Updated source record for "${act.label}" ✓`, 'success');
                          }
                        }}
                        data-testid={`complete-action-${act.id}`}
                      >
                        {act.completeLabel || 'Complete'}
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate(act.targetTab)}>
                      Open
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* STUDY TASKS WITH INLINE ADD */}
          <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
            <div className="card-header-row" style={{ marginBottom: '8px' }}>
              <h4 style={{ margin: 0 }}>Today&apos;s Study Tasks</h4>
              <span className="mvp-muted-note" style={{ fontSize: '12px' }}>{openStudyTasks.length} open</span>
            </div>
            <form onSubmit={handleAddStudyTask} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
              <input
                value={taskInput}
                onChange={(e) => setTaskInput(e.target.value)}
                placeholder="Add a concrete study task (e.g. Solve 2 Binary Search Qs)..."
                style={{ flex: 1 }}
                data-testid="today-add-study-task-input"
              />
              <button type="submit" className="btn btn-ghost btn-xs">
                + Add Task
              </button>
            </form>
            {openStudyTasks.length === 0 ? (
              <div className="mvp-muted-note">No open study tasks yet.</div>
            ) : (
              <ul className="mvp-task-list">
                {openStudyTasks.map((t) => (
                  <li key={t.id}>
                    <label className="mvp-check-row">
                      <input
                        type="checkbox"
                        checked={Boolean(t.done)}
                        onChange={() =>
                          mutateState((draft) => {
                            const found = (draft.preparation?.studyTasks || []).find((x) => x.id === t.id);
                            if (found) found.done = !found.done;
                          })
                        }
                      />
                      <span>{t.title}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* INTEGRATED FOCUS TIMER & MEANINGFUL ACTION LOG */}
          {(studyPanelOpen || prep.minimumDayMode) && (
            <div
              className="mvp-elig-box"
              style={{ marginTop: '14px' }}
              data-testid="today-study-timer-panel"
            >
              <div className="card-header-row">
                <strong>Focus Timer &amp; Minimum-Day Log</strong>
                <span className="mvp-timer-display" style={{ fontSize: '20px' }} data-testid="study-timer-display">
                  {formatTimer(secondsLeft)}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px' }}>
                <input
                  type="number"
                  min="5"
                  max="180"
                  aria-label="Study timer minutes"
                  value={timerMinutesInput}
                  onChange={(e) => {
                    const m = Math.max(1, Number(e.target.value) || 25);
                    setTimerMinutesInput(m);
                    if (!timerRunning) setSecondsLeft(m * 60);
                  }}
                  style={{ width: '64px' }}
                />
                <button type="button" className="btn btn-primary btn-xs" onClick={() => setTimerRunning(!timerRunning)}>
                  {timerRunning ? 'Pause' : 'Start'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(timerMinutesInput * 60);
                  }}
                >
                  Reset
                </button>
                <button type="button" className="btn btn-ghost btn-xs" onClick={handleLogTimerSession}>
                  Log Session ({todayStudyMinutes}m today)
                </button>
              </div>

              <form onSubmit={handleLogMinAction} className="mvp-form-stack" style={{ marginTop: '10px' }}>
                <div className="mvp-muted-note" style={{ fontSize: '11.5px' }}>
                  Meaningful actions today: <strong>{todayMinActions.length}/2</strong> · DSA/Revision today:{' '}
                  <strong>{todayDsaCount}/1</strong>
                  {isRestDayToday && ' · Rest day active (streak safe)'}
                </div>
                <select value={actionType} onChange={(e) => setActionType(e.target.value)} aria-label="Meaningful action type">
                  {MEANINGFUL_ACTION_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    style={{ flex: 1 }}
                    placeholder="Specific detail (e.g. Applied to Razorpay backend)"
                    value={actionDetail}
                    onChange={(e) => setActionDetail(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-xs">Log Action</button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* RIGHT: TOP 3-5 JOB MATCHES PREVIEW + DEADLINES */}
        <div className="mvp-stack">
          <div className="card" data-testid="today-top-matches">
            <div className="card-header-row">
              <div>
                <h3>Top Matches Today ({topMatches.length}{topShortlist.items.length > 0 ? ` of ${topShortlist.items.length}` : ''})</h3>
                <p className="mvp-muted-note">
                  Highest-scoring unapplied entry-level roles.
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate('jobs')}>
                See all Top 10 in Jobs →
              </button>
            </div>

            {topMatches.length === 0 ? (
              <div className="mvp-muted-note" style={{ marginTop: '8px' }}>
                No unapplied qualifying entry-level matches yet. Scan sources or capture jobs in{' '}
                <button type="button" className="mvp-link-btn" onClick={() => onNavigate('jobs')}>Jobs</button>.
              </div>
            ) : (
              <div className="mvp-stack" style={{ marginTop: '10px', gap: '8px' }}>
                {topMatches.map((item) => {
                  const { job, rank, totalScore, appState } = item;
                  const payText =
                    job.salaryStatus !== 'undisclosed' && job.salaryStatus !== 'unknown' && job.disclosedSalaryRange
                      ? job.disclosedSalaryRange
                      : 'Undisclosed pay';
                  return (
                    <div key={job.canonical_job_id || job.id} className="mvp-checkpoint-card" style={{ padding: '10px 12px' }}>
                      <div className="mvp-job-top">
                        <div style={{ minWidth: 0 }}>
                          <div className="mvp-job-title-row">
                            <span className="mvp-badge mvp-badge-ahead">#{rank}</span>
                            <span className="mvp-badge mvp-badge-likely_eligible">{totalScore}/100</span>
                            <strong>{job.title}</strong>
                            <span className="mvp-company-pill">{job.company}</span>
                          </div>
                          <div className="mvp-muted-note" style={{ marginTop: '4px', fontSize: '12px' }}>
                            {job.location || 'Location unknown'} · {payText} ·{' '}
                            <span className="mvp-badge mvp-badge-neutral">{appState.status}</span>
                          </div>
                        </div>
                        <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate('jobs')}>
                          Open
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card" data-testid="today-hiring-events">
            <div className="card-header-row">
              <h3>Assessments, Interviews &amp; Learning</h3>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate('applications')}>
                Open Applications
              </button>
            </div>
            {metrics.dueAssessments.length === 0 &&
            metrics.upcomingInterviews.length === 0 &&
            metrics.learningNextItems.length === 0 ? (
              <div className="mvp-muted-note" style={{ marginTop: '8px' }}>
                No upcoming assessments, pending interviews, or queued learning next actions.
              </div>
            ) : (
              <ul className="mvp-task-list" style={{ marginTop: '8px' }}>
                {metrics.dueAssessments.slice(0, 3).map((a) => (
                  <li key={`oa-${a.id}`} style={{ fontSize: '12.5px' }}>
                    <strong>OA ({a.platform || a.type}):</strong> {a.company} — {a.role} (Due {a.dueDate || '—'})
                  </li>
                ))}
                {metrics.upcomingInterviews.slice(0, 3).map((i) => (
                  <li key={`iv-${i.id}`} style={{ fontSize: '12.5px' }}>
                    <strong>Interview ({i.round}):</strong> {i.company} — {i.role} ({i.scheduledAt || '—'})
                  </li>
                ))}
                {metrics.learningNextItems.slice(0, 3).map((l) => (
                  <li key={`ln-${l.id}`} style={{ fontSize: '12.5px' }}>
                    <strong>Learning ({l.category}):</strong> {l.topic} — {l.nextAction || l.status}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* 4. WEEKLY TARGETS + DAILY TIME ALLOCATION */}
      <div className="mvp-grid-2">
        <div className="card">
          <div className="card-header-row">
            <div>
              <h3>Weekly Targets &amp; Actual Progress</h3>
              <p className="mvp-muted-note">
                Defaults: 15–20 apps, 5–10 outreach, 10–15 DSA, 1–2 portfolio items.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setEditingTargets(!editingTargets)}
              data-testid="edit-weekly-targets-btn"
            >
              {editingTargets ? 'Cancel' : 'Edit targets'}
            </button>
          </div>

          {editingTargets ? (
            <form onSubmit={handleSaveTargets} className="mvp-form-stack" data-testid="weekly-targets-form">
              <label className="mvp-field">
                <span>Quality applications / week (Applied+ only)</span>
                <input name="applicationsPerWeek" type="number" min="1" defaultValue={targets.applicationsPerWeek} />
              </label>
              <label className="mvp-field">
                <span>Personalised outreach messages / week</span>
                <input name="outreachPerWeek" type="number" min="1" defaultValue={targets.outreachPerWeek} />
              </label>
              <label className="mvp-field">
                <span>Independent DSA solves &amp; revisions / week</span>
                <input name="dsaPerWeek" type="number" min="1" defaultValue={targets.dsaPerWeek} />
              </label>
              <label className="mvp-field">
                <span>Portfolio milestones / checklist items / week</span>
                <input
                  name="portfolioMilestonesPerWeek"
                  type="number"
                  min="1"
                  defaultValue={targets.portfolioMilestonesPerWeek}
                />
              </label>
              <button type="submit" className="btn btn-primary btn-sm">Save Targets</button>
            </form>
          ) : (
            <div className="mvp-progress-list" data-testid="weekly-targets-progress">
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Applications submitted (excludes Saved)</span>
                  <strong>{metrics.submittedThisWeek.length} / {targets.applicationsPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.submittedThisWeek.length / targets.applicationsPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Personalised outreach messages</span>
                  <strong>{metrics.outreachThisWeek.length} / {targets.outreachPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.outreachThisWeek.length / targets.outreachPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Independently solved DSA problems</span>
                  <strong>{metrics.dsaIndependentThisWeekCount} / {targets.dsaPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.dsaIndependentThisWeekCount / targets.dsaPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Completed project milestones</span>
                  <strong>{metrics.completedMilestonesThisWeek.length} / {targets.portfolioMilestonesPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.completedMilestonesThisWeek.length / targets.portfolioMilestonesPerWeek) * 100))}%` }} /></div>
              </div>
            </div>
          )}
        </div>

        <div className="card" data-testid="today-time-plan">
          <div className="card-header-row">
            <div>
              <h3>Daily Time Allocation ({metrics.dailyAllocation.totalHours}h planned · {metrics.totalLoggedMinutesToday}m logged today)</h3>
              <p className="mvp-muted-note">
                Recorded strictly via explicit logging — never inferred from idle tab time.
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditingAllocation(!editingAllocation)}>
              {editingAllocation ? 'Cancel' : 'Edit Hours'}
            </button>
          </div>

          {editingAllocation ? (
            <form onSubmit={handleSaveAllocation} className="mvp-form-stack" style={{ marginTop: '10px' }} data-testid="daily-allocation-form">
              {DAILY_TIME_BLOCKS.map((b) => (
                <label key={b.key} className="mvp-field">
                  <span>{b.label} (hours)</span>
                  <input
                    name={b.key}
                    type="number"
                    step="0.25"
                    min="0"
                    defaultValue={metrics.dailyAllocation.allocation[b.key]}
                  />
                </label>
              ))}
              <button type="submit" className="btn btn-primary btn-sm">Save Daily Plan</button>
            </form>
          ) : (
            <ul className="mvp-task-list" style={{ marginTop: '10px' }}>
              {DAILY_TIME_BLOCKS.map((b) => {
                const plannedH = metrics.dailyAllocation.allocation[b.key];
                const loggedMins = metrics.loggedMinutesByBlock[b.key] || 0;
                return (
                  <li key={b.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '13px' }}>
                      <strong>{b.label}</strong>: {plannedH}h planned · <strong>{loggedMins}m</strong> logged
                    </span>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <input
                        type="number"
                        min="5"
                        max="300"
                        placeholder="mins"
                        aria-label={`Log minutes for ${b.label}`}
                        value={logMinutesInput[b.key] ?? '30'}
                        onChange={(e) =>
                          setLogMinutesInput((prev) => ({ ...prev, [b.key]: e.target.value }))
                        }
                        style={{ width: '64px' }}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => {
                          const mins = Number(logMinutesInput[b.key] ?? 30);
                          if (!Number.isFinite(mins) || mins <= 0) return;
                          mutateState((draft) => {
                            logDailyTimeSessionInDraft(draft, {
                              blockKey: b.key,
                              minutes: mins,
                              now: new Date()
                            });
                          });
                          addToast?.(`Logged ${mins}m for ${b.label} ✓`, 'success');
                        }}
                        data-testid={`log-time-${b.key}`}
                      >
                        + Log
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* 5. MILESTONE CHECKPOINTS (COLLAPSED BY DEFAULT) */}
      <div className="card" data-testid="today-checkpoints-card">
        <div className="card-header-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>Milestone Checkpoints</h3>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {(state.checkpoints || []).map((cp) => {
                const status = getCheckpointStatus(cp);
                return (
                  <span key={`sum-${cp.id}`} className={`mvp-badge mvp-badge-${status || 'neutral'}`}>
                    {cp.date}: {status || 'no target'}
                  </span>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setCheckpointsOpen((prev) => !prev)}
            aria-expanded={checkpointsOpen}
            data-testid="checkpoints-toggle-btn"
          >
            {checkpointsOpen ? 'Collapse Checkpoints' : 'Expand Checkpoints'}
          </button>
        </div>

        {checkpointsOpen && (
          <div className="mvp-checkpoints-grid" style={{ marginTop: '12px' }}>
            {(state.checkpoints || []).map((cp) => {
              const status = getCheckpointStatus(cp);
              const isEditing = editingCheckpointId === cp.id;
              return (
                <div key={cp.id} className="mvp-checkpoint-card">
                  <div className="mvp-cp-head">
                    <strong>{cp.date}</strong>
                    {status ? (
                      <span className={`mvp-badge mvp-badge-${status}`}>{status}</span>
                    ) : (
                      <span className="mvp-badge mvp-badge-neutral">no target set</span>
                    )}
                  </div>
                  <div className="mvp-muted-note">{cp.label}</div>
                  {isEditing ? (
                    <div className="mvp-form-stack" style={{ marginTop: '8px' }}>
                      <input
                        type="number"
                        placeholder="Target total apps"
                        value={cpDraft.targetApps}
                        onChange={(e) => setCpDraft({ ...cpDraft, targetApps: e.target.value })}
                      />
                      <input
                        type="number"
                        placeholder="Target outreach"
                        value={cpDraft.targetOutreach}
                        onChange={(e) => setCpDraft({ ...cpDraft, targetOutreach: e.target.value })}
                      />
                      <input
                        type="number"
                        placeholder="Target DSA solves"
                        value={cpDraft.targetDsa}
                        onChange={(e) => setCpDraft({ ...cpDraft, targetDsa: e.target.value })}
                      />
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" className="btn btn-primary btn-xs" onClick={() => handleSaveCheckpoint(cp.id)}>Save</button>
                        <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditingCheckpointId(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ marginTop: '8px', fontSize: '12px' }}>
                      <div>Apps: {metrics.totalsAllTime.submitted} / {cp.targetApps ?? '—'}</div>
                      <div>Outreach: {metrics.totalsAllTime.outreach} / {cp.targetOutreach ?? '—'}</div>
                      <div>DSA: {metrics.totalsAllTime.dsaIndependent} / {cp.targetDsa ?? '—'}</div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        style={{ marginTop: '6px' }}
                        onClick={() => {
                          setEditingCheckpointId(cp.id);
                          setCpDraft({
                            targetApps: cp.targetApps ?? '',
                            targetOutreach: cp.targetOutreach ?? '',
                            targetDsa: cp.targetDsa ?? ''
                          });
                        }}
                      >
                        Edit targets
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
