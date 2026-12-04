import { useMemo, useState } from 'react';
import { EmptyState } from '../../components/shared/StatePatterns';
import Top10JobsPanel from '../../components/shared/Top10JobsPanel';
import {
  DAILY_TIME_BLOCKS,
  buildCrossGateActionQueue,
  completeActionItemInDraft,
  computeTodayDashboardMetrics,
  logDailyTimeSessionInDraft
} from '../../domain/todayCoach';
import { evaluateQualityApplication, isFeedRefreshStale, isSubmittedApplication } from '../../utils/quality';
import { daysUntilTarget, shouldShowExportReminder } from '../../utils/storage';

export default function TodayView({
  state,
  mutateState,
  addToast,
  onNavigate,
  showWelcomeBack,
  onDismissWelcomeBack,
  onExportJson,
  sourceHealth = null,
  failedFetches = null
}) {
  const [editingTargets, setEditingTargets] = useState(false);
  const [editingAllocation, setEditingAllocation] = useState(false);
  const [editingCheckpointId, setEditingCheckpointId] = useState(null);
  const [cpDraft, setCpDraft] = useState({ targetApps: '', targetOutreach: '', targetDsa: '' });
  const [logMinutesInput, setLogMinutesInput] = useState({});

  const now = useMemo(() => new Date(), []);
  const metrics = useMemo(
    () => computeTodayDashboardMetrics(state, { now, sourceHealth, failedFetches }),
    [state, now, sourceHealth, failedFetches]
  );
  const actionQueue = useMemo(
    () => buildCrossGateActionQueue(state, { todayIso: metrics.todayIso }),
    [state, metrics.todayIso]
  );

  const todayIso = metrics.todayIso;
  const daysLeft = daysUntilTarget('2027-02-01', now);
  const applications = (state.applications || []).filter((a) => !a.archived);
  const offers = applications.filter((a) => a.status === 'Offer' || a.status === 'Accepted');
  const targets = metrics.weeklyTargets;
  const studyTasks = state.preparation?.studyTasks || [];
  const openStudyTasks = studyTasks.filter((t) => !t.done).slice(0, 4);

  const showExportBanner = shouldShowExportReminder(state.meta, now, state.userPreferences);
  const mutationsSinceExport = Number(state.meta?.mutationsSinceLastExport) || 0;
  const feedStale = isFeedRefreshStale(state.meta?.lastJobRefreshAt, now);
  const smallPoolWarning = metrics.ftEligible.length + metrics.ftUnclear.length < 50;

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

  const totalQualityAppCount = applications.filter(
    (a) => isSubmittedApplication(a) && evaluateQualityApplication(a).isQuality
  ).length;

  return (
    <div className="mvp-page">
      {showWelcomeBack && (
        <div className="mvp-banner mvp-banner-info" role="status" data-testid="welcome-back-banner">
          <div>
            <strong>Welcome back!</strong> It has been more than 48 hours since your last visit. Start with a 60-minute minimum day if you want a low-friction restart — missed days do not accumulate penalties.
          </div>
          <button className="btn btn-ghost btn-xs" onClick={onDismissWelcomeBack}>
            Dismiss
          </button>
        </div>
      )}

      {showExportBanner && (
        <div className="mvp-banner mvp-banner-warn" role="status" data-testid="export-reminder-banner">
          <div>
            <strong>Backup reminder:</strong>{' '}
            {!state.meta?.lastExportAt
              ? 'You have not exported a JSON backup yet.'
              : mutationsSinceExport >= (state.userPreferences?.backupReminderMutationThreshold || 10)
                ? `${mutationsSinceExport} new change(s) recorded since your last JSON backup (${state.meta.lastExportAt.slice(0, 10)}).`
                : `Last JSON export was ${state.meta.lastExportAt.slice(0, 10)} (> 48 hours ago).`}{' '}
            LocalStorage is browser-only and does not sync across devices.
          </div>
          <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
            <button className="btn btn-primary btn-xs" onClick={onExportJson}>
              Export JSON now
            </button>
            <button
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
      )}

      {offers.length > 0 && (
        <div className="mvp-banner mvp-banner-success" role="status">
          <div>
            <strong>Offer received ({offers.length}):</strong> Review offer terms, compare against active processes, or optionally pause new applications in Applications.
          </div>
          <button className="btn btn-ghost btn-xs" onClick={() => onNavigate('applications')}>
            Open Offer Workflow
          </button>
        </div>
      )}

      {metrics.revisionQueue.dueOrOverdue.length > 0 && (
        <div className="mvp-banner mvp-banner-info" role="status" data-testid="today-revisions-banner">
          <div>
            <strong>DSA Revisions Due ({metrics.revisionQueue.dueOrOverdue.length}):</strong>{' '}
            {metrics.revisionQueue.overdue.length} overdue, {metrics.revisionQueue.dueToday.length} due today. Keep spaced repetition intervals current.
          </div>
          <button className="btn btn-ghost btn-xs" onClick={() => onNavigate('dsa')}>
            Review Due Revisions
          </button>
        </div>
      )}

      {metrics.openMilestones.length > 0 && (
        <div className="mvp-banner mvp-banner-info" role="status" data-testid="today-milestones-banner">
          <div>
            <strong>Open Project Milestones ({metrics.openMilestones.length}):</strong>{' '}
            {metrics.openMilestones.slice(0, 2).map((m) => m.title).join(', ')}
          </div>
          <button className="btn btn-ghost btn-xs" onClick={() => onNavigate('projects')}>
            Open Projects
          </button>
        </div>
      )}

      {/* TOP HERO / COUNTDOWN */}
      <div className="card mvp-hero-card">
        <div className="mvp-hero-row">
          <div>
            <div className="mvp-eyebrow">PLACEMENT OS 2027 · TODAY</div>
            <h1 className="mvp-title">
              {daysLeft >= 0
                ? `${daysLeft} days until Feb 1, 2027`
                : `${Math.abs(daysLeft)} days past Feb 1, 2027 (Pivot to Jul–Sep 2027 window)`}
            </h1>
            <p className="mvp-subtitle" data-testid="today-refresh-status">
              Today: <strong>{todayIso}</strong> · Target: ₹{state.settings?.minCompensationLpa || 8}+ LPA off-campus ·{' '}
              Last export:{' '}
              <strong>{state.meta?.lastExportAt ? state.meta.lastExportAt.slice(0, 10) : 'Never'}</strong> ·{' '}
              Last feed refresh:{' '}
              <strong>
                {metrics.refreshStatus.lastJobRefreshAt
                  ? metrics.refreshStatus.lastJobRefreshAt.slice(0, 10)
                  : 'Never'}
              </strong>
              {metrics.refreshStatus.totalSources > 0 && (
                <>
                  {' '}({metrics.refreshStatus.healthySourceCount} healthy, {metrics.refreshStatus.failedSourceCount} failed)
                </>
              )}
            </p>
          </div>
          <div className="mvp-hero-actions">
            <button className="btn btn-primary btn-sm" onClick={() => onNavigate('jobs')}>
              + Capture Job
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('outreach')}>
              + Log Outreach
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('preparation')}>
              Minimum Day (60m)
            </button>
          </div>
        </div>
        {feedStale && (
          <div className="mvp-muted-note">
            Job feed notice: Automated ATS feed refresh is older than 24h. Open Jobs → Refresh or Reload Dataset.
          </div>
        )}
      </div>

      {/* NO-DATA HONEST EMPTY ONBOARDING */}
      {!metrics.hasAnyData && (
        <EmptyState
          testId="today-empty-onboarding"
          title="Workspace has zero records yet"
          description="No sample jobs, fake applications, or fabricated metrics are injected. Capture/import jobs, restore a JSON backup, or load your starter Learning roadmap to begin."
          actionLabel="Capture or Reload Jobs"
          onAction={() => onNavigate('jobs')}
        />
      )}

      {/* CORE KPI GRID (ALL REAL RECORD COUNTS) */}
      <div className="mvp-grid-6">
        <div className="metric">
          <div className="metric-label">Submitted This Week</div>
          <div className="metric-val" data-testid="kpi-submitted-week">{metrics.submittedThisWeek.length}</div>
          <div className="metric-sub">
            Quality (Wk / All): {metrics.qualityThisWeek.length} / {totalQualityAppCount}
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">Awaiting Follow-up</div>
          <div className="metric-val" data-testid="kpi-followup-due">{metrics.awaitingFollowUp.length}</div>
          <div className="metric-sub">Active apps needing check-in</div>
        </div>
        <div className="metric">
          <div className="metric-label">Assessments &amp; Interviews</div>
          <div className="metric-val" data-testid="kpi-hiring-due">
            {metrics.dueAssessments.length + metrics.upcomingInterviews.length}
          </div>
          <div className="metric-sub">
            {metrics.dueAssessments.length} OA due · {metrics.upcomingInterviews.length} interviews
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">FT Likely Eligible</div>
          <div className="metric-val" style={{ color: 'var(--green)' }}>{metrics.ftEligible.length}</div>
          <div className="metric-sub">{metrics.awaitingReview.length} awaiting review</div>
        </div>
        <div className="metric">
          <div className="metric-label">DSA Revisions Due</div>
          <div className="metric-val" style={{ color: 'var(--amber)' }}>
            {metrics.revisionQueue.dueOrOverdue.length}
          </div>
          <div className="metric-sub">{metrics.revisionQueue.overdue.length} overdue</div>
        </div>
        <div className="metric">
          <div className="metric-label">DSA Independent (Wk)</div>
          <div className="metric-val" style={{ color: 'var(--electric)' }}>{metrics.dsaIndependentThisWeekCount}</div>
          <div className="metric-sub">Logged today: {metrics.totalLoggedMinutesToday}m</div>
        </div>
      </div>

      {smallPoolWarning && (
        <div className="mvp-banner mvp-banner-info">
          <div>
            <strong>Job supply check ({metrics.ftEligible.length + metrics.ftUnclear.length} full-time eligible/unclear jobs):</strong>{' '}
            Fewer than 50 verified/unclear full-time roles are in your tracker. Shift weekly effort toward KIIT alumni outreach, employee referrals, recruiter conversations, and direct career-page checks rather than padding with internships or unverified listings.
          </div>
          <button className="btn btn-ghost btn-xs" onClick={() => onNavigate('outreach')}>
            Go to Outreach
          </button>
        </div>
      )}

      {/* TOP 10 JOBS TODAY */}
      <Top10JobsPanel state={state} mutateState={mutateState} addToast={addToast} onNavigate={onNavigate} compact />

      {/* WEEKLY TARGETS + CROSS-GATE ACTION QUEUE */}
      <div className="mvp-grid-2">
        <div className="card">
          <div className="card-header-row">
            <div>
              <h3>Weekly Targets &amp; Actual Progress</h3>
              <p className="mvp-muted-note">
                PRD §10.2 defaults (15–20 apps, 5–10 outreach, 10–15 DSA, 1–2 portfolio items). Never spam to inflate counts.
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
                  <span>Applications submitted (Applied or later; excludes Saved)</span>
                  <strong>{metrics.submittedThisWeek.length} / {targets.applicationsPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.submittedThisWeek.length / targets.applicationsPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Personalised outreach messages (Connection Requested+ / messaged)</span>
                  <strong>{metrics.outreachThisWeek.length} / {targets.outreachPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.outreachThisWeek.length / targets.outreachPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Independently solved DSA problems (no AI / no hints)</span>
                  <strong>{metrics.dsaIndependentThisWeekCount} / {targets.dsaPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.dsaIndependentThisWeekCount / targets.dsaPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Completed project milestones / portfolio items</span>
                  <strong>{metrics.completedMilestonesThisWeek.length} / {targets.portfolioMilestonesPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((metrics.completedMilestonesThisWeek.length / targets.portfolioMilestonesPerWeek) * 100))}%` }} /></div>
              </div>
            </div>
          )}
        </div>

        <div className="card" data-testid="today-action-queue">
          <h3>Cross-Gate Action Queue ({actionQueue.length})</h3>
          {actionQueue.length === 0 ? (
            <div className="mvp-empty">
              No queued actions yet. Capture a job in{' '}
              <button className="mvp-link-btn" onClick={() => onNavigate('jobs')}>Jobs</button> or add a contact in{' '}
              <button className="mvp-link-btn" onClick={() => onNavigate('outreach')}>Outreach</button>.
            </div>
          ) : (
            <ul className="mvp-action-list">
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
                    <button className="btn btn-ghost btn-xs" onClick={() => onNavigate(act.targetTab)}>
                      Open
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h4 style={{ marginTop: '16px', marginBottom: '8px' }}>Today&apos;s Study Tasks</h4>
          {openStudyTasks.length === 0 ? (
            <div className="mvp-muted-note">
              No open study tasks. Log tasks or start a 60-minute minimum day in{' '}
              <button className="mvp-link-btn" onClick={() => onNavigate('preparation')}>Preparation</button>.
            </div>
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
                          const found = draft.preparation.studyTasks.find((x) => x.id === t.id);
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
      </div>

      {/* DAILY 5.5H TIME ALLOCATION + DUE ASSESSMENTS & INTERVIEWS */}
      <div className="mvp-grid-2">
        <div className="card" data-testid="today-time-plan">
          <div className="card-header-row">
            <div>
              <h3>Daily Time Allocation ({metrics.dailyAllocation.totalHours}h planned · {metrics.totalLoggedMinutesToday}m logged today)</h3>
              <p className="mvp-muted-note">
                Time is recorded strictly via explicit logging — never inferred from idle tab time.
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

        <div className="card" data-testid="today-hiring-events">
          <div className="card-header-row">
            <h3>Assessments, Interviews &amp; Learning Next Actions</h3>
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
                <li key={`oa-${a.id}`} style={{ fontSize: '12px' }}>
                  <strong>OA ({a.platform || a.type}):</strong> {a.company} — {a.role} (Due {a.dueDate || '—'})
                </li>
              ))}
              {metrics.upcomingInterviews.slice(0, 3).map((i) => (
                <li key={`iv-${i.id}`} style={{ fontSize: '12px' }}>
                  <strong>Interview ({i.round}):</strong> {i.company} — {i.role} ({i.scheduledAt || '—'})
                </li>
              ))}
              {metrics.learningNextItems.slice(0, 3).map((l) => (
                <li key={`ln-${l.id}`} style={{ fontSize: '12px' }}>
                  <strong>Learning ({l.category}):</strong> {l.topic} — {l.nextAction || l.status}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* CHECKPOINTS */}
      <div className="card">
        <div className="card-header-row">
          <div>
            <h3>Milestone Checkpoints</h3>
            <p className="mvp-muted-note">Status (ahead, on_track, behind) appears only when you set a measurable target.</p>
          </div>
        </div>
        <div className="mvp-checkpoints-grid">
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
                      <button className="btn btn-primary btn-xs" onClick={() => handleSaveCheckpoint(cp.id)}>Save</button>
                      <button className="btn btn-ghost btn-xs" onClick={() => setEditingCheckpointId(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: '8px', fontSize: '12px' }}>
                    <div>Apps: {metrics.totalsAllTime.submitted} / {cp.targetApps ?? '—'}</div>
                    <div>Outreach: {metrics.totalsAllTime.outreach} / {cp.targetOutreach ?? '—'}</div>
                    <div>DSA: {metrics.totalsAllTime.dsaIndependent} / {cp.targetDsa ?? '—'}</div>
                    <button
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
      </div>
    </div>
  );
}
