import { useEffect, useMemo, useState } from 'react';
import SlideOverDrawer from './SlideOverDrawer';
import {
  DEFAULT_JOB_SEARCH_PROFILE,
  DEFAULT_VERIFIED_CV_SUMMARY
} from '../../domain/jobIntelligence';
import {
  evaluateJobWithLocalAi,
  generateDraftsWithLocalAi,
  getLocalAiStatus
} from '../../services/localAiBridge';
import { buildCrossGateActionQueue, computeTodayDashboardMetrics } from '../../domain/todayCoach';
import { computePatternHealthMap, computeSqlHealthMap } from '../../domain/learningAndDsa';

export default function AiCoachDrawer({ open, onClose, view, state, onNavigate }) {
  const [bridgeStatus, setBridgeStatus] = useState(null);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [selectedAppId, setSelectedAppId] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState(null);

  const searchProfile = useMemo(
    () => ({ ...DEFAULT_JOB_SEARCH_PROFILE, ...(state?.userPreferences?.jobSearchProfile || {}) }),
    [state?.userPreferences?.jobSearchProfile]
  );
  const cvProfile = useMemo(
    () => ({ ...DEFAULT_VERIFIED_CV_SUMMARY, ...(state?.userPreferences?.cvProfile || {}) }),
    [state?.userPreferences?.cvProfile]
  );

  const jobs = useMemo(() => (state?.jobs || []).slice(0, 25), [state?.jobs]);
  const apps = useMemo(
    () => (state?.applications || []).filter((a) => !a.archived).slice(0, 25),
    [state?.applications]
  );
  const projects = useMemo(() => (state?.projects || []).slice(0, 25), [state?.projects]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setOutput(null);
    getLocalAiStatus().then((res) => {
      if (active) setBridgeStatus(res);
    });
    return () => {
      active = false;
    };
  }, [open, view]);

  const effectiveJob = jobs.find((j) => j.id === selectedJobId) || jobs[0] || null;
  const effectiveApp = apps.find((a) => a.id === selectedAppId) || apps[0] || null;
  const effectiveProject = projects.find((p) => p.id === selectedProjectId) || projects[0] || null;

  const runTodayPlan = () => {
    const metrics = computeTodayDashboardMetrics(state);
    const queue = buildCrossGateActionQueue(state, { todayIso: metrics.todayIso });
    setOutput({
      mode: bridgeStatus?.ollamaOnline ? 'ollama' : 'fallback',
      title: `Daily Priority Plan (${metrics.todayIso})`,
      bullets: [
        `Pipeline: ${metrics.submittedThisWeek.length} submitted this week · ${metrics.awaitingFollowUp.length} follow-up(s) due · ${metrics.dueAssessments.length} OA due.`,
        `Prep: ${metrics.revisionQueue.dueOrOverdue.length} DSA/SQL revision(s) due · ${metrics.dsaIndependentThisWeekCount} independent solves this week.`,
        ...(queue.slice(0, 3).map((q) => `Next action: ${q.label} — ${q.detail}`))
      ],
      draftText: ''
    });
  };

  const runJobEvaluation = async (kind = 'match') => {
    if (!effectiveJob) return;
    setBusy(true);
    try {
      if (kind === 'match') {
        const res = await evaluateJobWithLocalAi(effectiveJob, {
          profile: searchProfile,
          cvProfile,
          projects: state?.projects || []
        });
        setOutput({
          mode: res.mode,
          title: `CV Match · ${effectiveJob.title} @ ${effectiveJob.company} (${res.evaluation?.matchScore ?? 0}/100)`,
          bullets: res.aiInsights?.whyMatches || res.evaluation?.reasons || [],
          draftText:
            res.evaluation?.missingSkills?.length > 0
              ? `Missing skills to address: ${res.evaluation.missingSkills.join(', ')}`
              : 'All core extracted JD skills align with your verified profile.'
        });
      } else {
        const res = await generateDraftsWithLocalAi(effectiveJob, {
          cvProfile,
          projects: state?.projects || []
        });
        setOutput({
          mode: res.mode,
          title: `Tailored Drafts · ${effectiveJob.title} @ ${effectiveJob.company}`,
          bullets: res.drafts?.cvFocusBullets || [],
          draftText: res.drafts?.coverLetterDraft || ''
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const runApplicationFollowUp = () => {
    if (!effectiveApp) return;
    setOutput({
      mode: 'fallback',
      title: `Grounded Follow-up · ${effectiveApp.company} (${effectiveApp.role})`,
      bullets: [
        `Current stage: ${effectiveApp.status} · Applied: ${effectiveApp.dateApplied || 'Not yet recorded'}`,
        `Verify recipient name & role manually before sending (never auto-send outreach).`
      ],
      draftText: `Hi [Recruiter / Hiring Manager],\n\nI applied for the ${effectiveApp.role} position at ${effectiveApp.company}${effectiveApp.dateApplied ? ` on ${effectiveApp.dateApplied}` : ''}. With my final-year B.Tech background and hands-on work in ${(cvProfile.verifiedSkills || ['Python', 'SQL']).slice(0, 4).join(', ')}, I would welcome an update on the next steps for the role.\n\nThank you for your time,\n${cvProfile.fullName || 'Candidate'}`
    });
  };

  const runPrepDiagnostic = () => {
    const dsa = computePatternHealthMap(state?.dsaProblems || [], state?.dsaAttempts || []);
    const sql = computeSqlHealthMap(state?.dsaProblems || [], state?.dsaAttempts || []);
    const weakDsa = dsa.patterns.filter((p) => p.health === 'Weak').map((p) => p.pattern);
    const weakSql = sql.patterns.filter((p) => p.health === 'Weak').map((p) => p.pattern);
    setOutput({
      mode: 'fallback',
      title: 'DSA & SQL Practice Recommendation',
      bullets: [
        `DSA: ${dsa.totals.uniqueIndependentSolved} independent solves · Weak patterns: ${weakDsa.length > 0 ? weakDsa.join(', ') : 'None flagged yet'}`,
        `SQL: ${sql.totals.uniqueIndependentSolved} independent solves · Weak topics: ${weakSql.length > 0 ? weakSql.join(', ') : 'None flagged yet'}`,
        'Focus next on overdue spaced-repetition reviews and weak patterns (<50% independent solve rate).'
      ],
      draftText: ''
    });
  };

  const runProjectBulletCoach = () => {
    if (!effectiveProject) return;
    const stack = Array.isArray(effectiveProject.techStack) && effectiveProject.techStack.length > 0
      ? effectiveProject.techStack.join(', ')
      : effectiveProject.primaryLanguage || 'documented stack';
    setOutput({
      mode: 'fallback',
      title: `Grounded Resume Bullets · ${effectiveProject.name}`,
      bullets: [
        `Status: ${effectiveProject.status} · Confidentiality risk: ${effectiveProject.hasConfidentialDataWarning && !effectiveProject.privacyReviewed ? 'Needs privacy review before sharing' : 'Clear / Reviewed'}`,
        `Built ${effectiveProject.name} using ${stack}${effectiveProject.description ? ` — ${effectiveProject.description}` : ''}.`
      ],
      draftText: effectiveProject.repoUrl ? `Repository: ${effectiveProject.repoUrl}` : ''
    });
  };

  const isOllama = Boolean(bridgeStatus?.ollamaOnline);

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title="Local AI Coach"
      subtitle={`Context: ${view.toUpperCase()} · Ctrl+J to toggle · Zero paid external APIs`}
      width="420px"
      testId="global-ai-drawer"
    >
      <div className="mvp-stack">
        <div className="mvp-elig-box">
          <strong>Runtime Source:</strong>{' '}
          <span className={`mvp-badge ${isOllama ? 'mvp-badge-likely_eligible' : 'mvp-badge-neutral'}`}>
            {isOllama
              ? `Local Ollama (${bridgeStatus?.model || 'qwen3.5:4b'})`
              : 'Deterministic Offline Fallback'}
          </span>
          <div className="mvp-muted-note" style={{ marginTop: '6px' }}>
            {isOllama
              ? 'Local bridge at 127.0.0.1:3001 is active and connected to Ollama.'
              : 'Ollama / local bridge is offline. Deterministic scoring & grounded CV templates remain active without fabricating LLM claims.'}
          </div>
        </div>

        {/* ROUTE-CONTEXTUAL ACTIONS */}
        <div className="card" style={{ padding: '14px' }}>
          <strong style={{ display: 'block', marginBottom: '8px' }}>Contextual Tools ({view})</strong>

          {(view === 'today' || view === 'connections' || view === 'settings' || view === 'opportunities') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={runTodayPlan} disabled={busy}>
                Build Today&apos;s Priority Plan
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { onClose(); onNavigate?.('settings'); }}>
                Configure CV &amp; Account Sync Hub →
              </button>
            </div>
          )}

          {view === 'jobs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {jobs.length > 0 ? (
                <>
                  <select value={effectiveJob?.id || ''} onChange={(e) => setSelectedJobId(e.target.value)}>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>{j.company} — {j.title}</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => runJobEvaluation('match')} disabled={busy}>
                    {busy ? 'Evaluating...' : 'Explain CV Match & Missing Skills'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => runJobEvaluation('draft')} disabled={busy}>
                    Draft Cover Letter &amp; CV Bullets
                  </button>
                </>
              ) : (
                <div className="mvp-muted-note">Capture or scan jobs first to evaluate against your CV.</div>
              )}
            </div>
          )}

          {view === 'applications' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {apps.length > 0 ? (
                <>
                  <select value={effectiveApp?.id || ''} onChange={(e) => setSelectedAppId(e.target.value)}>
                    {apps.map((a) => (
                      <option key={a.id} value={a.id}>{a.company} — {a.role} ({a.status})</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-primary btn-sm" onClick={runApplicationFollowUp}>
                    Draft Follow-Up Message
                  </button>
                </>
              ) : (
                <div className="mvp-muted-note">Save or add an application first to generate a follow-up draft.</div>
              )}
            </div>
          )}

          {(view === 'dsa' || view === 'learning') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={runPrepDiagnostic}>
                Diagnose Weak Patterns &amp; Recommend Next Study
              </button>
            </div>
          )}

          {view === 'projects' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {projects.length > 0 ? (
                <>
                  <select value={effectiveProject?.id || ''} onChange={(e) => setSelectedProjectId(e.target.value)}>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-primary btn-sm" onClick={runProjectBulletCoach}>
                    Draft Grounded Resume Bullets
                  </button>
                </>
              ) : (
                <div className="mvp-muted-note">Load or add projects first to draft grounded bullets.</div>
              )}
            </div>
          )}
        </div>

        {output && (
          <div className="card" style={{ padding: '14px' }} data-testid="ai-drawer-output">
            <div className="card-header-row" style={{ marginBottom: '6px' }}>
              <strong>{output.title}</strong>
              <span className="mvp-badge mvp-badge-neutral">
                {output.mode === 'ollama' ? 'Local Ollama' : 'Deterministic Fallback'}
              </span>
            </div>
            {output.bullets?.length > 0 && (
              <ul className="mvp-task-list" style={{ marginTop: '6px' }}>
                {output.bullets.map((b, i) => (
                  <li key={i} style={{ fontSize: '12.5px' }}>{b}</li>
                ))}
              </ul>
            )}
            {output.draftText && (
              <pre className="mvp-jd-preview" style={{ marginTop: '8px' }}>{output.draftText}</pre>
            )}
          </div>
        )}
      </div>
    </SlideOverDrawer>
  );
}
