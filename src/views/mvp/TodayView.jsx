import { useState } from 'react';
import {
  daysUntilTarget,
  getStartOfCurrentWeekIso,
  shouldShowExportReminder
} from '../../utils/storage';
import {
  AWAITING_FOLLOWUP_STATUSES,
  evaluateQualityApplication,
  isFeedRefreshStale,
  isSubmittedApplication
} from '../../utils/quality';

export default function TodayView({
  state,
  mutateState,
  onNavigate,
  showWelcomeBack,
  onDismissWelcomeBack,
  onExportJson
}) {
  const [editingTargets, setEditingTargets] = useState(false);
  const [editingCheckpointId, setEditingCheckpointId] = useState(null);
  const [cpDraft, setCpDraft] = useState({ targetApps: '', targetOutreach: '', targetDsa: '' });

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const weekStartIso = getStartOfCurrentWeekIso(now);
  const daysLeft = daysUntilTarget('2027-02-01', now);

  const jobs = state.jobs || [];
  const fullTimeJobs = jobs.filter((j) => (j.employmentType || 'full_time') === 'full_time');
  const ftEligible = fullTimeJobs.filter((j) => j.eligibilityResult === 'likely_eligible');
  const ftUnclear = fullTimeJobs.filter((j) => j.eligibilityResult === 'unclear');
  const awaitingReview = jobs.filter(
    (j) => j.eligibilityResult === 'unclear' || j.verificationLevel === 'unverified'
  );

  const applications = (state.applications || []).filter((a) => !a.archived);
  const submittedThisWeek = applications.filter(
    (a) => isSubmittedApplication(a) && (a.dateApplied || '') >= weekStartIso
  );
  const qualityThisWeek = submittedThisWeek.filter(
    (a) => evaluateQualityApplication(a).isQuality
  );
  const awaitingFollowUp = applications.filter((a) => {
    if (!AWAITING_FOLLOWUP_STATUSES.has(a.status)) return false;
    if (!a.followUpDate) return true;
    return a.followUpDate <= todayIso;
  });
  const offers = applications.filter((a) => a.status === 'Offer');

  const outreachThisWeek = (state.outreach || []).filter(
    (c) => (c.dateContacted || '') >= weekStartIso && c.stage !== 'Identified'
  );

  const dsaLogs = state.preparation?.dsaLogs || [];
  const dsaIndependentThisWeek = dsaLogs.filter(
    (d) => d.independent && (d.date || '') >= weekStartIso
  );

  const targets = state.weeklyTargets || {
    applicationsPerWeek: 40,
    outreachPerWeek: 25,
    dsaPerWeek: 15
  };

  const studyTasks = state.preparation?.studyTasks || [];
  const openStudyTasks = studyTasks.filter((t) => !t.done).slice(0, 4);

  // Build next 3 meaningful application/outreach actions
  const nextActions = [];
  for (const app of awaitingFollowUp.slice(0, 2)) {
    nextActions.push({
      id: `act-app-${app.id}`,
      label: `Follow up: ${app.company} (${app.role})`,
      detail: `Status: ${app.status}${app.followUpDate ? ` · Due ${app.followUpDate}` : ''}`,
      targetTab: 'applications'
    });
  }
  for (const job of ftEligible.filter((j) => !applications.some((a) => a.jobId === j.id)).slice(0, 2)) {
    if (nextActions.length >= 3) break;
    nextActions.push({
      id: `act-job-${job.id}`,
      label: `Verify & apply: ${job.company} — ${job.title}`,
      detail: `Eligibility: ${job.eligibilityResult} (${job.verificationLevel})`,
      targetTab: 'jobs'
    });
  }
  const outreachFollowUps = (state.outreach || []).filter(
    (o) => o.followUpDate && o.followUpDate <= todayIso && o.stage !== 'Closed' && o.stage !== 'Referred'
  );
  for (const contact of outreachFollowUps) {
    if (nextActions.length >= 3) break;
    nextActions.push({
      id: `act-out-${contact.id}`,
      label: `Message ${contact.name} (${contact.company || 'Target'})`,
      detail: `Outreach stage: ${contact.stage} · Follow-up ${contact.followUpDate}`,
      targetTab: 'outreach'
    });
  }

  const showExportBanner = shouldShowExportReminder(state.meta, now);
  const feedStale = isFeedRefreshStale(state.meta?.lastJobRefreshAt, now);
  const smallPoolWarning = ftEligible.length + ftUnclear.length < 50;

  const totalSubmittedAllTime = applications.filter(isSubmittedApplication).length;
  const totalOutreachAllTime = (state.outreach || []).filter((o) => o.stage !== 'Identified').length;
  const totalDsaIndependentAllTime = dsaLogs.filter((d) => d.independent).length;

  const getCheckpointStatus = (cp) => {
    const hasAppsTarget = Number.isFinite(Number(cp.targetApps)) && Number(cp.targetApps) > 0;
    const hasOutreachTarget = Number.isFinite(Number(cp.targetOutreach)) && Number(cp.targetOutreach) > 0;
    const hasDsaTarget = Number.isFinite(Number(cp.targetDsa)) && Number(cp.targetDsa) > 0;
    if (!hasAppsTarget && !hasOutreachTarget && !hasDsaTarget) {
      return null;
    }
    const ratios = [];
    if (hasAppsTarget) ratios.push(totalSubmittedAllTime / Number(cp.targetApps));
    if (hasOutreachTarget) ratios.push(totalOutreachAllTime / Number(cp.targetOutreach));
    if (hasDsaTarget) ratios.push(totalDsaIndependentAllTime / Number(cp.targetDsa));
    const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    if (avg >= 1.05) return 'ahead';
    if (avg >= 0.8) return 'on_track';
    return 'behind';
  };

  const handleSaveTargets = (e) => {
    e.preventDefault();
    const form = e.target;
    mutateState((draft) => {
      draft.weeklyTargets = {
        applicationsPerWeek: Math.max(1, Number(form.applicationsPerWeek.value) || 40),
        outreachPerWeek: Math.max(1, Number(form.outreachPerWeek.value) || 25),
        dsaPerWeek: Math.max(1, Number(form.dsaPerWeek.value) || 15)
      };
    });
    setEditingTargets(false);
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
            {state.meta?.lastExportAt
              ? `Last JSON export was ${state.meta.lastExportAt.slice(0, 10)} (> 7 days ago).`
              : 'You have not exported a JSON backup yet.'}{' '}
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
            <p className="mvp-subtitle">
              Today: <strong>{todayIso}</strong> · Target: ₹{state.settings?.minCompensationLpa || 8}+ LPA off-campus ·{' '}
              Last export:{' '}
              <strong>{state.meta?.lastExportAt ? state.meta.lastExportAt.slice(0, 10) : 'Never'}</strong> ·{' '}
              Last job feed refresh:{' '}
              <strong>
                {state.meta?.lastJobRefreshAt
                  ? state.meta.lastJobRefreshAt.slice(0, 10)
                  : 'Never (use GitHub Actions or Reload Dataset in Jobs)'}
              </strong>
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
            Job feed notice: Automated ATS feed refresh is older than 24h. Open Jobs → Refresh (Actions) or Reload Dataset.
          </div>
        )}
      </div>

      {/* CORE KPI GRID */}
      <div className="mvp-grid-6">
        <div className="metric">
          <div className="metric-label">Submitted This Week</div>
          <div className="metric-val">{submittedThisWeek.length}</div>
          <div className="metric-sub">
            Quality: {qualityThisWeek.length} (Saved jobs excluded)
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">Awaiting Follow-up</div>
          <div className="metric-val">{awaitingFollowUp.length}</div>
          <div className="metric-sub">Active apps needing check-in</div>
        </div>
        <div className="metric">
          <div className="metric-label">Awaiting Eligibility Review</div>
          <div className="metric-val">{awaitingReview.length}</div>
          <div className="metric-sub">Unclear or unverified jobs</div>
        </div>
        <div className="metric">
          <div className="metric-label">FT Likely Eligible</div>
          <div className="metric-val" style={{ color: 'var(--green)' }}>{ftEligible.length}</div>
          <div className="metric-sub">Full-time roles only</div>
        </div>
        <div className="metric">
          <div className="metric-label">FT Unclear</div>
          <div className="metric-val" style={{ color: 'var(--amber)' }}>{ftUnclear.length}</div>
          <div className="metric-sub">Needs JD/recruiter check</div>
        </div>
        <div className="metric">
          <div className="metric-label">DSA Independent (Wk)</div>
          <div className="metric-val" style={{ color: 'var(--electric)' }}>{dsaIndependentThisWeek.length}</div>
          <div className="metric-sub">No-hint independent solves</div>
        </div>
      </div>

      {smallPoolWarning && (
        <div className="mvp-banner mvp-banner-info">
          <div>
            <strong>Job supply check ({ftEligible.length + ftUnclear.length} full-time eligible/unclear jobs):</strong>{' '}
            Fewer than 50 verified/unclear full-time roles are in your tracker. Shift weekly effort toward KIIT alumni outreach, employee referrals, recruiter conversations, and direct career-page checks rather than padding with internships or unverified listings.
          </div>
          <button className="btn btn-ghost btn-xs" onClick={() => onNavigate('outreach')}>
            Go to Outreach
          </button>
        </div>
      )}

      {/* WEEKLY TARGETS + NEXT 3 ACTIONS */}
      <div className="mvp-grid-2">
        <div className="card">
          <div className="card-header-row">
            <div>
              <h3>Weekly Targets & Actual Progress</h3>
              <p className="mvp-muted-note">Stretch targets — never spam applications or contacts to inflate counts.</p>
            </div>
            <button className="btn btn-ghost btn-xs" onClick={() => setEditingTargets(!editingTargets)}>
              {editingTargets ? 'Cancel' : 'Edit targets'}
            </button>
          </div>

          {editingTargets ? (
            <form onSubmit={handleSaveTargets} className="mvp-form-stack">
              <label className="mvp-field">
                <span>Applications / week (Applied+ only)</span>
                <input name="applicationsPerWeek" type="number" min="1" defaultValue={targets.applicationsPerWeek} />
              </label>
              <label className="mvp-field">
                <span>Personalised outreach messages / week</span>
                <input name="outreachPerWeek" type="number" min="1" defaultValue={targets.outreachPerWeek} />
              </label>
              <label className="mvp-field">
                <span>Independent DSA solves / week</span>
                <input name="dsaPerWeek" type="number" min="1" defaultValue={targets.dsaPerWeek} />
              </label>
              <button type="submit" className="btn btn-primary btn-sm">Save Targets</button>
            </form>
          ) : (
            <div className="mvp-progress-list">
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Applications submitted (Applied or later; excludes Saved)</span>
                  <strong>{submittedThisWeek.length} / {targets.applicationsPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((submittedThisWeek.length / targets.applicationsPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Personalised outreach messages (Connection Requested+ / messaged)</span>
                  <strong>{outreachThisWeek.length} / {targets.outreachPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((outreachThisWeek.length / targets.outreachPerWeek) * 100))}%` }} /></div>
              </div>
              <div className="mvp-progress-item">
                <div className="mvp-progress-head">
                  <span>Independently solved DSA problems (no AI / no hints)</span>
                  <strong>{dsaIndependentThisWeek.length} / {targets.dsaPerWeek}</strong>
                </div>
                <div className="mvp-bar"><div className="mvp-bar-fill" style={{ width: `${Math.min(100, Math.round((dsaIndependentThisWeek.length / targets.dsaPerWeek) * 100))}%` }} /></div>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h3>Next 3 Application / Outreach Actions</h3>
          {nextActions.length === 0 ? (
            <div className="mvp-empty">
              No queued actions yet. Capture a job in{' '}
              <button className="mvp-link-btn" onClick={() => onNavigate('jobs')}>Jobs</button> or add a contact in{' '}
              <button className="mvp-link-btn" onClick={() => onNavigate('outreach')}>Outreach</button>.
            </div>
          ) : (
            <ul className="mvp-action-list">
              {nextActions.map((act) => (
                <li key={act.id} className="mvp-action-row">
                  <div>
                    <div className="mvp-action-title">{act.label}</div>
                    <div className="mvp-muted-note">{act.detail}</div>
                  </div>
                  <button className="btn btn-ghost btn-xs" onClick={() => onNavigate(act.targetTab)}>
                    Open
                  </button>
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
                    <div>Apps: {totalSubmittedAllTime} / {cp.targetApps ?? '—'}</div>
                    <div>Outreach: {totalOutreachAllTime} / {cp.targetOutreach ?? '—'}</div>
                    <div>DSA: {totalDsaIndependentAllTime} / {cp.targetDsa ?? '—'}</div>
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
