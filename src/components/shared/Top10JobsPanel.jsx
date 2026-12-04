import { useMemo, useState } from 'react';
import { buildTop10JobsToday } from '../../domain/jobScoring';
import { inferRoleFamilyWithConfidence } from '../../domain/rolePrep';
import { confirmExternalSubmissionInDraft } from '../../domain/applicationPipeline';
import { EmptyState, StateBanner } from './StatePatterns';
import RolePrepPanel from './RolePrepPanel';
import ApplyConfirmationDialog from './ApplyConfirmationDialog';

export default function Top10JobsPanel({
  state,
  mutateState,
  addToast,
  onNavigate,
  onPromoteToApplication,
  compact = false
}) {
  const [expandedScoreIds, setExpandedScoreIds] = useState({});
  const [expandedPrepIds, setExpandedPrepIds] = useState({});
  const [pendingApplyTarget, setPendingApplyTarget] = useState(null);

  const shortlist = useMemo(
    () =>
      buildTop10JobsToday(state.jobs || [], {
        settings: state.settings || {},
        applications: state.applications || [],
        inferRoleFamilyFn: inferRoleFamilyWithConfidence
      }),
    [state.jobs, state.settings, state.applications]
  );

  return (
    <div className="card" data-testid="top10-jobs-panel">
      <div className="card-header-row" style={{ marginBottom: '10px' }}>
        <div>
          <div className="mvp-eyebrow">GATE 1 · DAILY SHORTLIST</div>
          <h2 style={{ margin: 0, fontSize: '18px' }}>
            Top 10 Jobs Today ({shortlist.items.length}/10)
          </h2>
          <p className="mvp-muted-note">
            Deterministic, explainable shortlist of active entry-level roles. Senior, ineligible, closed, duplicate, and already-applied jobs are excluded.
          </p>
        </div>
        {onNavigate && (
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate('jobs')}>
            View All Jobs ({(state.jobs || []).length})
          </button>
        )}
      </div>

      {shortlist.items.length > 0 && shortlist.shortfallExplanation && (
        <div style={{ marginBottom: '10px' }}>
          <StateBanner
            tone="info"
            title="Fewer than 10 qualifying jobs"
            message={shortlist.shortfallExplanation}
            testId="top10-shortfall-banner"
          />
        </div>
      )}

      {shortlist.items.length === 0 ? (
        <EmptyState
          testId="top10-empty-state"
          title="No qualifying jobs for Top 10 yet"
          description={
            shortlist.shortfallExplanation ||
            'Capture or reload verified entry-level jobs in Jobs. Never padded with placeholder listings.'
          }
          actionLabel="Go to Jobs Intake"
          onAction={() => onNavigate && onNavigate('jobs')}
        />
      ) : (
        <div className="mvp-stack">
          {shortlist.items.map((item) => {
            const { job, rank, totalScore, breakdown, deductions, appState, roleInfo, freshnessTimestamp } = item;
            const cid = job.canonical_job_id || job.id;
            const showWhy = Boolean(expandedScoreIds[cid]);
            const showPrep = !compact || Boolean(expandedPrepIds[cid]);

            return (
              <div key={cid} className="mvp-checkpoint-card" data-testid={`top10-item-${rank}`}>
                <div className="mvp-job-top">
                  <div>
                    <div className="mvp-job-title-row">
                      <span className="mvp-badge mvp-badge-ahead">#{rank}</span>
                      <span className="mvp-badge mvp-badge-likely_eligible" data-testid={`top10-score-${rank}`}>
                        Score {totalScore}/100
                      </span>
                      <strong>{job.title}</strong>
                      <span className="mvp-company-pill">{job.company}</span>
                      <span className={`mvp-badge mvp-badge-${job.eligibilityResult}`}>
                        {job.eligibilityResult}
                      </span>
                      <span className="mvp-badge mvp-badge-neutral">{appState.status}</span>
                    </div>
                    <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                      Location: <strong>{job.location || 'unknown'}</strong> ({job.workMode || 'unknown'}) ·{' '}
                      Role family: <strong>{roleInfo?.family || 'Unknown'}</strong> ({roleInfo?.confidence || 'unknown'}) ·{' '}
                      Salary:{' '}
                      <strong>
                        {job.salaryStatus !== 'undisclosed' && job.salaryStatus !== 'unknown' && job.disclosedSalaryRange
                          ? `${job.disclosedSalaryRange} (${job.salaryStatus})`
                          : job.salaryStatus || 'undisclosed'}
                      </strong>{' '}
                      · Freshness: {freshnessTimestamp ? freshnessTimestamp.slice(0, 10) : 'Unknown'}
                    </div>
                  </div>

                  <div className="mvp-job-actions">
                    {job.officialApplicationUrl && (
                      <a
                        className="btn btn-ghost btn-xs"
                        href={job.officialApplicationUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => {
                          if (mutateState) setPendingApplyTarget({ job });
                        }}
                        data-testid={`top10-apply-link-${rank}`}
                      >
                        Apply Link ↗
                      </a>
                    )}
                    {onPromoteToApplication && appState.status === 'Not applied' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={() => onPromoteToApplication(job)}
                      >
                        Save to Applications
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      aria-expanded={showWhy}
                      onClick={() =>
                        setExpandedScoreIds((prev) => ({ ...prev, [cid]: !prev[cid] }))
                      }
                      data-testid={`why-ranked-btn-${rank}`}
                    >
                      {showWhy ? 'Hide Score Breakdown' : 'Why this ranked'}
                    </button>
                    {compact && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        aria-expanded={showPrep}
                        onClick={() =>
                          setExpandedPrepIds((prev) => ({ ...prev, [cid]: !prev[cid] }))
                        }
                      >
                        {showPrep ? 'Hide Prep' : 'Prep Tips'}
                      </button>
                    )}
                  </div>
                </div>

                {showWhy && (
                  <div className="mvp-elig-box" style={{ marginTop: '8px' }} data-testid={`why-ranked-panel-${rank}`}>
                    <strong>Score Breakdown ({totalScore}/100):</strong>
                    <ul className="mvp-task-list" style={{ marginTop: '6px' }}>
                      {breakdown.map((b) => (
                        <li key={b.dimension} style={{ fontSize: '12px' }}>
                          <strong>{b.dimension}:</strong> {b.points}/{b.maxPoints} — {b.reason}
                        </li>
                      ))}
                    </ul>
                    {deductions.length > 0 && (
                      <div className="mvp-muted-note" style={{ marginTop: '6px' }}>
                        <strong>What reduced score:</strong> {deductions.join(' · ')}
                      </div>
                    )}
                  </div>
                )}

                {showPrep && (
                  <RolePrepPanel
                    job={job}
                    curriculumLinks={state.curriculumLinks || []}
                    onNavigate={onNavigate}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <ApplyConfirmationDialog
        target={pendingApplyTarget}
        onCancel={() => setPendingApplyTarget(null)}
        onConfirm={(payload) => {
          if (mutateState) {
            mutateState((draft) => {
              confirmExternalSubmissionInDraft(draft, {
                job: payload.job,
                resumeVersion: payload.resumeVersion,
                referralContact: payload.referralContact,
                notes: payload.notes
              });
            });
          }
          setPendingApplyTarget(null);
          addToast?.(
            `Confirmed submission for ${payload.job?.title || 'job'} at ${payload.job?.company || 'company'} ✓`,
            'success'
          );
        }}
      />
    </div>
  );
}
