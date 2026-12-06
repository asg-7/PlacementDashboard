import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, StateBanner } from '../../components/shared/StatePatterns';
import { createProject } from '../../domain/canonicalModel';
import {
  ASG7_GITHUB_REPOS_SNAPSHOT,
  DEFAULT_POST_MVP_IDEAS,
  PORTFOLIO_CHECKLIST_ITEMS,
  PROJECT_DECISIONS,
  PROJECT_PRIORITY_GROUPS,
  PROJECT_STATUSES,
  evaluatePortfolioReadiness,
  evaluatePostMvpGate,
  evaluateProjectDecisionScore,
  fetchGithubReposForUser,
  markCredentialVerificationInDraft,
  mergeGithubReposInDraft,
  mergeSeedCredentialsInDraft,
  mergeSeedProjectsInDraft,
  toggleProjectChecklistItemInDraft,
  toggleProjectMilestoneInDraft,
  transitionProjectStatusInDraft,
  upsertProjectMilestoneInDraft
} from '../../domain/projectsAndCredentials';
import { upsertPlatformConnectionInDraft } from '../../domain/platformConnectors';
import { LEARNING_SUBJECTS } from '../../domain/learningAndDsa';

const ENROLLMENT_OPTIONS = [
  'not_started',
  'enrolled',
  'in_progress',
  'completed',
  'verified'
];

export default function ProjectsShellView({ state, mutateState, addToast, onNavigate }) {
  const [subTab, setSubTab] = useState('projects'); // projects | preview | post_mvp | credentials
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [decisionFilter, setDecisionFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [deployedFilter, setDeployedFilter] = useState('all');
  const [resumeFilter, setResumeFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [syncingGithub, setSyncingGithub] = useState(false);
  const [githubSyncResults, setGithubSyncResults] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [expandedProjectId, setExpandedProjectId] = useState(null);
  const [editingCred, setEditingCred] = useState(null);

  const projects = useMemo(() => state?.projects || [], [state?.projects]);
  const milestones = useMemo(() => state?.projectMilestones || [], [state?.projectMilestones]);
  const credentials = useMemo(() => state?.credentials || [], [state?.credentials]);
  const postMvpIdeas = useMemo(
    () =>
      Array.isArray(state?.postMvpIdeas) && state.postMvpIdeas.length > 0
        ? state.postMvpIdeas
        : DEFAULT_POST_MVP_IDEAS,
    [state?.postMvpIdeas]
  );

  const availableLanguages = useMemo(() => {
    const langs = new Set();
    for (const p of projects) {
      if (p.primaryLanguage) langs.add(p.primaryLanguage);
    }
    return [...langs].sort();
  }, [projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (priorityFilter !== 'all' && p.priorityGroup !== priorityFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (decisionFilter !== 'all' && (p.decision || 'unreviewed') !== decisionFilter) return false;
      if (languageFilter !== 'all' && p.primaryLanguage !== languageFilter) return false;
      if (deployedFilter === 'deployed' && !(p.liveUrl || p.demoUrl)) return false;
      if (deployedFilter === 'not_deployed' && (p.liveUrl || p.demoUrl)) return false;
      if (resumeFilter === 'resume_ready' && !p.resumeReady) return false;
      if (riskFilter === 'risk' && !(p.hasConfidentialDataWarning || Number(p.sizeKb) > 20000)) return false;
      return true;
    });
  }, [projects, priorityFilter, statusFilter, decisionFilter, languageFilter, deployedFilter, resumeFilter, riskFilter]);

  const resumeReadyCount = projects.filter((p) => p.resumeReady).length;
  const ghConn = (state?.platformConnections || []).find((c) => c.provider === 'github_projects');

  const portfolioReadyCount = projects.filter((p) => p.status === 'Portfolio ready').length;
  const unreviewedConfidentialCount = projects.filter(
    (p) => p.hasConfidentialDataWarning && !p.privacyReviewed
  ).length;
  const highSignalCredsCount = credentials.filter((c) => c.isHighSignal).length;

  const handleLoadSeedProjects = () => {
    let added = 0;
    mutateState?.((draft) => {
      added = mergeSeedProjectsInDraft(draft);
    });
    addToast?.(`Loaded ${added} PRD inventory projects (unknowns marked honestly; existing items untouched) ✓`, 'success');
  };

  const handleSyncGithubAsg7 = async () => {
    setSyncingGithub(true);
    try {
      const res = await fetchGithubReposForUser('asg-7', {
        etag: ghConn?.lastSubmissionCursor || null
      });
      if (!res.ok) {
        mutateState?.((draft) => {
          upsertPlatformConnectionInDraft(draft, {
            id: 'conn-github_projects',
            provider: 'github_projects',
            connectionMode: 'public_handle',
            status: res.rateLimited ? 'stale' : 'error',
            handle: 'asg-7',
            lastAttemptAt: new Date().toISOString(),
            lastError: res.error
          });
        });
        addToast?.(res.error, 'warning');
        return;
      }
      if (res.notModified) {
        addToast?.('GitHub asg-7 repositories unchanged (ETag 304) ✓', 'info');
        return;
      }
      let report = { added: 0, updated: 0, results: [] };
      mutateState?.((draft) => {
        report = mergeGithubReposInDraft(draft, res.repos, { nowIso: res.syncedAt });
        upsertPlatformConnectionInDraft(draft, {
          id: 'conn-github_projects',
          provider: 'github_projects',
          connectionMode: 'public_handle',
          status: 'connected',
          handle: 'asg-7',
          lastAttemptAt: res.syncedAt,
          lastSuccessAt: res.syncedAt,
          lastSubmissionCursor: res.etag || null,
          lastError: ''
        });
      });
      setGithubSyncResults(report.results);
      addToast?.(`Synced asg-7 GitHub repos: +${report.added} added, ${report.updated} updated ✓`, 'success');
    } finally {
      setSyncingGithub(false);
    }
  };

  const handleLoadAsg7Snapshot = () => {
    let report = { added: 0, updated: 0, results: [] };
    mutateState?.((draft) => {
      report = mergeGithubReposInDraft(draft, ASG7_GITHUB_REPOS_SNAPSHOT);
    });
    setGithubSyncResults(report.results);
    addToast?.(`Loaded ${ASG7_GITHUB_REPOS_SNAPSHOT.length} asg-7 repositories (+${report.added} new, ${report.updated} updated; user decisions preserved) ✓`, 'success');
  };

  const handleLoadSeedCredentials = () => {
    let added = 0;
    mutateState?.((draft) => {
      added = mergeSeedCredentialsInDraft(draft);
    });
    addToast?.(`Loaded ${added} PRD candidate credentials (recheck eligibility & fees at enrollment) ✓`, 'success');
  };

  const handleSaveProject = (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.name.value.trim();
    if (!name) {
      addToast?.('Project name is required', 'warning');
      return;
    }

    const techStack = f.techStack.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const targetRoleAlignment = f.targetRoleAlignment.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const requestedStatus = f.status.value;
    const existingChecklist = editingProject?.checklist || {};
    const hasConf = f.hasConfidentialDataWarning.checked;
    const privRev = Boolean(editingProject?.privacyReviewed);

    if (requestedStatus === 'Portfolio ready') {
      const check = evaluatePortfolioReadiness({
        checklist: existingChecklist,
        hasConfidentialDataWarning: hasConf,
        privacyReviewed: privRev
      });
      if (!check.ready) {
        addToast?.(`Cannot mark Portfolio ready yet: ${check.blockers.join(' ')}`, 'warning');
        return;
      }
    }

    const record = createProject({
      id: editingProject?.id,
      name,
      repoUrl: f.repoUrl.value.trim(),
      demoUrl: f.demoUrl.value.trim(),
      description: f.description.value.trim(),
      techStack,
      targetRoleAlignment,
      priorityGroup: f.priorityGroup.value,
      status: requestedStatus,
      visibility: f.visibility.value,
      hasConfidentialDataWarning: hasConf,
      privacyReviewed: privRev,
      checklist: existingChecklist,
      nextAction: f.nextAction.value.trim(),
      notes: f.notes.value.trim(),
      lastAuditedAt: new Date().toISOString()
    });

    mutateState?.((draft) => {
      if (!Array.isArray(draft.projects)) draft.projects = [];
      const idx = draft.projects.findIndex((p) => p.id === record.id);
      if (idx >= 0) draft.projects[idx] = record;
      else draft.projects.unshift(record);
    });

    setEditingProject(null);
    addToast?.(`Saved project "${name}" ✓`, 'success');
  };

  const handleSaveCredential = (e) => {
    e.preventDefault();
    const f = e.target;
    const provider = f.provider.value.trim();
    const name = f.name.value.trim();
    if (!provider || !name) {
      addToast?.('Provider and Credential Name are required', 'warning');
      return;
    }

    mutateState?.((draft) => {
      if (!Array.isArray(draft.credentials)) draft.credentials = [];
      const payload = {
        id: editingCred?.id || `cred-${Date.now()}`,
        provider,
        name,
        roleAlignment: f.roleAlignment.value.trim(),
        costModel: f.costModel.value,
        examCostNote: f.examCostNote.value.trim(),
        eligibilityStatus: f.eligibilityStatus.value,
        enrollmentStatus: f.enrollmentStatus.value,
        credentialUrl: f.credentialUrl.value.trim(),
        verificationStatus: f.verificationStatus.value,
        verifiedDate: f.verificationStatus.value === 'verified' ? f.verifiedDate.value || new Date().toISOString().slice(0, 10) : null,
        isHighSignal: f.isHighSignal.checked,
        notes: f.notes.value.trim(),
        lastCheckedAt: new Date().toISOString()
      };
      const idx = draft.credentials.findIndex((c) => c.id === payload.id);
      if (idx >= 0) draft.credentials[idx] = payload;
      else draft.credentials.unshift(payload);
    });

    setEditingCred(null);
    addToast?.(`Saved credential "${name}" ✓`, 'success');
  };

  return (
    <div className="mvp-page" data-testid="view-projects-shell">
      <PageHeader
        gate="Gate 3 · Projects, Portfolio & Credentials"
        title="Projects, Portfolio Readiness & Credentials"
        subtitle="Audit real repositories without inventing completion, pass the 12-item Portfolio-Ready & Privacy gate, isolate post-MVP ideas, and verify credentials honestly."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {subTab === 'projects' && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={syncingGithub}
                  onClick={handleSyncGithubAsg7}
                  data-testid="sync-github-asg7-btn"
                >
                  {syncingGithub ? 'Syncing asg-7...' : 'Sync GitHub (asg-7)'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleLoadAsg7Snapshot}
                  data-testid="load-asg7-snapshot-btn"
                >
                  Load 19 asg-7 Repos
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditingProject({ priorityGroup: 'first', status: 'Audit', visibility: 'unknown' })}
                  data-testid="add-project-btn"
                >
                  + Add Project
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleLoadSeedProjects}
                  data-testid="load-seed-projects-btn"
                >
                  Load PRD Priority Inventory
                </button>
              </>
            )}
            {subTab === 'credentials' && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setEditingCred({ costModel: 'conditional', enrollmentStatus: 'not_started', verificationStatus: 'unverified' })}
                  data-testid="add-credential-btn"
                >
                  + Add Credential
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleLoadSeedCredentials}
                  data-testid="load-seed-credentials-btn"
                >
                  Load PRD Candidate Credentials
                </button>
              </>
            )}
            {onNavigate && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('today')}>
                Today
              </button>
            )}
          </div>
        }
      />

      {/* SUMMARY STATS */}
      <div className="mvp-stat-grid">
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Tracked Projects</div>
          <div className="mvp-stat-value" data-testid="projects-total-count">{projects.length}</div>
        </div>
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Portfolio Ready (12/12)</div>
          <div className="mvp-stat-value" data-testid="projects-ready-count">{portfolioReadyCount}</div>
        </div>
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Unreviewed Confidential Flags</div>
          <div className="mvp-stat-value" style={{ color: unreviewedConfidentialCount > 0 ? 'var(--amber)' : undefined }}>
            {unreviewedConfidentialCount}
          </div>
        </div>
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Prioritized Credentials</div>
          <div className="mvp-stat-value">{highSignalCredsCount} / 2 focus</div>
        </div>
      </div>

      {/* SUBTABS */}
      <div className="ui-tabs" role="tablist" aria-label="Projects and portfolio sections">
        <button
          type="button"
          className={`ui-tab ${subTab === 'projects' ? 'active' : ''}`}
          onClick={() => setSubTab('projects')}
          data-testid="projects-tab-inventory"
        >
          Inventory ({projects.length})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'preview' ? 'active' : ''}`}
          onClick={() => setSubTab('preview')}
          data-testid="projects-tab-preview"
        >
          Portfolio Preview ({Math.min(5, resumeReadyCount)}/5)
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'post_mvp' ? 'active' : ''}`}
          onClick={() => setSubTab('post_mvp')}
          data-testid="projects-tab-postmvp"
        >
          Post-MVP Shortlist ({postMvpIdeas.length})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'credentials' ? 'active' : ''}`}
          onClick={() => setSubTab('credentials')}
          data-testid="projects-tab-credentials"
        >
          Credentials ({credentials.length})
        </button>
      </div>

      {/* TAB 1: PROJECTS INVENTORY, CHECKLIST & MILESTONES */}
      {subTab === 'projects' && (
        <div className="mvp-stack">
          {unreviewedConfidentialCount > 0 && (
            <StateBanner
              tone="warn"
              title="Privacy & Confidentiality Guardrail"
              message={`${unreviewedConfidentialCount} project(s) carry confidential employer/TSDPL or local secret risks. Never publish factory data, operator sheets, or .env files. Complete Security & Privacy Review before showcasing.`}
              testId="confidential-projects-warning"
            />
          )}

          {editingProject && (
            <form className="card" onSubmit={handleSaveProject} data-testid="project-form">
              <h3>{editingProject.id ? 'Edit Project Audit' : 'Add Project'}</h3>
              <div className="mvp-form-grid">
                <label className="mvp-field">
                  <span>Project Name *</span>
                  <input name="name" defaultValue={editingProject.name || ''} required />
                </label>
                <label className="mvp-field">
                  <span>Priority Group</span>
                  <select name="priorityGroup" defaultValue={editingProject.priorityGroup || 'first'}>
                    {PROJECT_PRIORITY_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>{g.label}</option>
                    ))}
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Status</span>
                  <select name="status" defaultValue={editingProject.status || 'Audit'}>
                    {PROJECT_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Repo Visibility</span>
                  <select name="visibility" defaultValue={editingProject.visibility || 'unknown'}>
                    <option value="unknown">unknown (unverified)</option>
                    <option value="public">public</option>
                    <option value="private">private (never expose privately)</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Repository URL</span>
                  <input name="repoUrl" defaultValue={editingProject.repoUrl || ''} placeholder="https://github.com/..." />
                </label>
                <label className="mvp-field">
                  <span>Demo / Live URL</span>
                  <input name="demoUrl" defaultValue={editingProject.demoUrl || ''} placeholder="https://..." />
                </label>
                <label className="mvp-field">
                  <span>Tech Stack (comma-separated)</span>
                  <input name="techStack" defaultValue={(editingProject.techStack || []).join(', ')} />
                </label>
                <label className="mvp-field">
                  <span>Target Role Alignment (comma-separated)</span>
                  <input name="targetRoleAlignment" defaultValue={(editingProject.targetRoleAlignment || []).join(', ')} />
                </label>
                <label className="mvp-field">
                  <span>Next Action</span>
                  <input name="nextAction" defaultValue={editingProject.nextAction || ''} placeholder="Verify tests & clean README..." />
                </label>
              </div>
              <label className="mvp-check-row" style={{ marginTop: '8px' }}>
                <input
                  name="hasConfidentialDataWarning"
                  type="checkbox"
                  defaultChecked={Boolean(editingProject.hasConfidentialDataWarning)}
                />
                <span>Flag confidential data / TSDPL / secret sanitization risk</span>
              </label>
              <label className="mvp-field" style={{ marginTop: '8px' }}>
                <span>Verified Scope &amp; Description (never invent features or metrics)</span>
                <textarea name="description" rows={2} defaultValue={editingProject.description || ''} />
              </label>
              <label className="mvp-field" style={{ marginTop: '8px' }}>
                <span>Audit Notes / Honest Limitations</span>
                <textarea name="notes" rows={2} defaultValue={editingProject.notes || ''} />
              </label>
              <div className="mvp-action-row" style={{ marginTop: '10px' }}>
                <button type="submit" className="btn btn-primary btn-sm">Save Project</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingProject(null)}>Cancel</button>
              </div>
            </form>
          )}

          {resumeReadyCount > 5 && (
            <StateBanner
              tone="warn"
              title="Resume-Ready Project Cap Warning"
              message={`You currently have ${resumeReadyCount} projects marked Resume-Ready. Keep your resume focused on ~4–5 strongest Tier 1 projects.`}
              testId="resume-cap-warning"
            />
          )}

          {ghConn?.lastSuccessAt && (
            <div className="mvp-muted-note">
              Last GitHub sync (<code>asg-7</code>): <strong>{ghConn.lastSuccessAt.slice(0, 16).replace('T', ' ')}</strong>
              {ghConn.lastError ? ` · Error: ${ghConn.lastError}` : ''}
            </div>
          )}

          {githubSyncResults && githubSyncResults.length > 0 && (
            <div className="card" data-testid="github-sync-results">
              <div className="card-header-row">
                <strong>GitHub Sync Results ({githubSyncResults.length} repo(s))</strong>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setGithubSyncResults(null)}>
                  Dismiss
                </button>
              </div>
              <div className="mvp-muted-note" style={{ marginTop: '4px', fontSize: '11px' }}>
                {githubSyncResults.map((r) => `${r.name} (${r.action})`).join(' · ')}
              </div>
            </div>
          )}

          <div className="card">
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <div className="mvp-pill-row">
                <button
                  type="button"
                  className={`btn btn-xs ${resumeFilter === 'all' && riskFilter === 'all' && statusFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    setResumeFilter('all');
                    setRiskFilter('all');
                    setStatusFilter('all');
                  }}
                >
                  All ({projects.length})
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${resumeFilter === 'resume_ready' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    setResumeFilter(resumeFilter === 'resume_ready' ? 'all' : 'resume_ready');
                    setRiskFilter('all');
                  }}
                >
                  Resume-Ready ({resumeReadyCount})
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${statusFilter === 'Portfolio ready' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setStatusFilter(statusFilter === 'Portfolio ready' ? 'all' : 'Portfolio ready')}
                >
                  Portfolio Ready ({portfolioReadyCount})
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${riskFilter === 'risk' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    setRiskFilter(riskFilter === 'risk' ? 'all' : 'risk');
                    setResumeFilter('all');
                  }}
                >
                  Privacy / Size Flagged
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setMoreFiltersOpen((p) => !p)}
                aria-expanded={moreFiltersOpen}
              >
                More Filters {moreFiltersOpen ? '▴' : '▾'}
              </button>
            </div>

            {moreFiltersOpen && (
              <div className="mvp-filters-row" style={{ marginTop: 0, marginBottom: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                  <option value="all">All Priorities ({projects.length})</option>
                  {PROJECT_PRIORITY_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>{g.label}</option>
                  ))}
                </select>
                <select value={decisionFilter} onChange={(e) => setDecisionFilter(e.target.value)} aria-label="Filter by decision">
                  <option value="all">All Decisions</option>
                  {PROJECT_DECISIONS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select value={languageFilter} onChange={(e) => setLanguageFilter(e.target.value)} aria-label="Filter by language">
                  <option value="all">All Languages</option>
                  {availableLanguages.map((lang) => (
                    <option key={lang} value={lang}>{lang}</option>
                  ))}
                </select>
                <select value={deployedFilter} onChange={(e) => setDeployedFilter(e.target.value)} aria-label="Filter by deployment">
                  <option value="all">Deployed &amp; Local</option>
                  <option value="deployed">Deployed (Live URL)</option>
                  <option value="not_deployed">Not Deployed</option>
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All Statuses</option>
                  {PROJECT_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            )}

            {filteredProjects.length === 0 ? (
              <div style={{ marginTop: '12px' }}>
                <EmptyState
                  title="No projects audited yet"
                  description="Click 'Load PRD Priority Inventory' to audit your PRD shortlist honestly without guessing completion or secrets safety."
                  actionLabel="Load PRD Priority Inventory"
                  onAction={handleLoadSeedProjects}
                />
              </div>
            ) : (
              <div className="mvp-stack" style={{ marginTop: '12px' }}>
                {filteredProjects.map((proj) => {
                  const readiness = evaluatePortfolioReadiness(proj);
                  const decisionEval = evaluateProjectDecisionScore(proj);
                  const projMilestones = milestones.filter((m) => m.projectId === proj.id);
                  const isExpanded = expandedProjectId === proj.id;

                  return (
                    <div key={proj.id} className="mvp-checkpoint-card" data-testid={`project-card-${proj.id}`}>
                      <div className="mvp-job-top">
                        <div>
                          <div className="mvp-job-title-row">
                            <strong>{proj.name}</strong>
                            {proj.tier && (
                              <span className={`mvp-badge mvp-badge-${proj.tier === 1 ? 'likely_eligible' : proj.tier === 2 ? 'warn' : 'neutral'}`}>
                                Tier {proj.tier}
                              </span>
                            )}
                            <span className="mvp-badge mvp-badge-neutral">{proj.priorityGroup} priority</span>
                            <span className={`mvp-badge mvp-badge-${proj.status === 'Portfolio ready' ? 'likely_eligible' : 'neutral'}`}>
                              {proj.status}
                            </span>
                            <span className="mvp-badge mvp-badge-neutral" data-testid={`project-score-${proj.id}`}>
                              Score: {decisionEval.label}
                            </span>
                            <span className="mvp-badge mvp-badge-neutral">
                              Checklist: {readiness.completedCount}/{readiness.totalCount}
                            </span>
                            <span className="mvp-badge mvp-badge-neutral">
                              Visibility: {proj.visibility || 'unknown'}
                            </span>
                            {proj.hasConfidentialDataWarning && !proj.privacyReviewed && (
                              <span className="mvp-badge mvp-badge-not_eligible" data-testid={`confidential-badge-${proj.id}`}>
                                Confidential Review Required
                              </span>
                            )}
                          </div>
                          {proj.description && (
                            <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                              {proj.description}
                            </div>
                          )}
                          <div className="mvp-muted-note">
                            {proj.primaryLanguage ? `Lang: ${proj.primaryLanguage} · ` : ''}
                            {proj.lastPushAt ? `Last push: ${proj.lastPushAt} · ` : ''}
                            {proj.sizeKb !== null && proj.sizeKb !== undefined ? `Size: ${proj.sizeKb >= 1024 ? `${Math.round(proj.sizeKb / 1024)} MB` : `${proj.sizeKb} KB`} · ` : ''}
                            {proj.techStack?.length > 0 ? `Stack: ${proj.techStack.join(', ')} · ` : ''}
                            {proj.targetRoleAlignment?.length > 0 ? `Roles: ${proj.targetRoleAlignment.join(', ')} · ` : ''}
                            {proj.repoUrl ? (
                              <a href={proj.repoUrl} target="_blank" rel="noreferrer">GitHub ↗</a>
                            ) : (
                              'Repo: unknown / unverified'
                            )}
                            {(proj.liveUrl || proj.demoUrl) && (
                              <>
                                {' · '}
                                <a href={proj.liveUrl || proj.demoUrl} target="_blank" rel="noreferrer">Live Demo ↗</a>
                              </>
                            )}
                          </div>
                          <div className="mvp-muted-note" style={{ fontSize: '11px', marginTop: '2px' }}>
                            <strong>Why this recommendation:</strong>{' '}
                            {proj.decisionReason || decisionEval.reasons.join(' · ')}
                          </div>
                          {proj.nextAction && (
                            <div className="mvp-muted-note">
                              Next action: <strong>{proj.nextAction}</strong>
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', gap: '4px', alignItems: 'center', fontSize: '12px' }}>
                              <span>Decision:</span>
                              <select
                                aria-label={`Decision for ${proj.name}`}
                                value={proj.decision || 'unreviewed'}
                                onChange={(e) => {
                                  const nextDec = e.target.value;
                                  mutateState?.((draft) => {
                                    const target = (draft.projects || []).find((x) => x.id === proj.id);
                                    if (target) {
                                      target.decision = nextDec;
                                      target.updatedAt = new Date().toISOString();
                                    }
                                  });
                                }}
                                data-testid={`project-decision-${proj.id}`}
                              >
                                {PROJECT_DECISIONS.map((d) => (
                                  <option key={d} value={d}>{d}</option>
                                ))}
                              </select>
                            </label>
                            <label style={{ display: 'flex', gap: '4px', alignItems: 'center', fontSize: '12px' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(proj.resumeReady)}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  mutateState?.((draft) => {
                                    const target = (draft.projects || []).find((x) => x.id === proj.id);
                                    if (target) target.resumeReady = checked;
                                  });
                                }}
                              />
                              <span>Resume-Ready</span>
                            </label>
                            <select
                              aria-label={`Link learning subject to ${proj.name}`}
                              value=""
                              onChange={(e) => {
                                const subj = e.target.value;
                                if (!subj) return;
                                mutateState?.((draft) => {
                                  const target = (draft.projects || []).find((x) => x.id === proj.id);
                                  if (target) {
                                    const cur = new Set(target.learningSubjects || []);
                                    cur.add(subj);
                                    target.learningSubjects = [...cur];
                                  }
                                });
                              }}
                            >
                              <option value="">+ Link Learning Topic</option>
                              {LEARNING_SUBJECTS.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                            {(proj.learningSubjects || []).map((ls) => (
                              <span key={ls} className="mvp-badge mvp-badge-neutral" style={{ fontSize: '10px' }}>
                                {ls}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="mvp-job-actions">
                          <select
                            aria-label={`Status for ${proj.name}`}
                            value={proj.status}
                            onChange={(e) => {
                              const nextSt = e.target.value;
                              let outcome = { ok: true };
                              mutateState?.((draft) => {
                                outcome = transitionProjectStatusInDraft(draft, proj.id, nextSt);
                              });
                              if (!outcome.ok) {
                                addToast?.(`Blocked "${nextSt}": ${outcome.error}`, 'warning');
                              } else {
                                addToast?.(`${proj.name} status -> ${nextSt}`, 'success');
                              }
                            }}
                          >
                            {PROJECT_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => setExpandedProjectId(isExpanded ? null : proj.id)}
                            data-testid={`project-checklist-btn-${proj.id}`}
                          >
                            {isExpanded ? 'Hide Checklist' : `Checklist & Milestones (${projMilestones.length})`}
                          </button>
                          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditingProject(proj)}>
                            Edit
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mvp-elig-box" style={{ marginTop: '10px' }} data-testid={`project-drawer-${proj.id}`}>
                          <div>
                            <strong>12-Item Portfolio-Ready Gate ({readiness.completedCount}/{readiness.totalCount})</strong>
                            {!readiness.ready && (
                              <div className="mvp-muted-note">
                                Blocked from Portfolio ready until all 12 items and privacy review are confirmed.
                              </div>
                            )}
                            <div className="mvp-form-grid" style={{ marginTop: '8px' }}>
                              {PORTFOLIO_CHECKLIST_ITEMS.map((item) => (
                                <label key={item.key} className="mvp-check-row">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(proj.checklist?.[item.key])}
                                    onChange={() =>
                                      mutateState?.((draft) => {
                                        toggleProjectChecklistItemInDraft(draft, proj.id, item.key);
                                      })
                                    }
                                    data-testid={`check-${proj.id}-${item.key}`}
                                  />
                                  <span>{item.label}</span>
                                </label>
                              ))}
                            </div>
                          </div>

                          <div style={{ marginTop: '12px', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
                            <strong>Milestones &amp; Evidence ({projMilestones.length})</strong>
                            <form
                              className="mvp-inline-form"
                              style={{ marginTop: '8px' }}
                              onSubmit={(e) => {
                                e.preventDefault();
                                const f = e.target;
                                const title = f.mTitle.value.trim();
                                if (!title) return;
                                mutateState?.((draft) => {
                                  upsertProjectMilestoneInDraft(draft, {
                                    projectId: proj.id,
                                    title,
                                    dueDate: f.mDue.value,
                                    evidenceUrl: f.mUrl.value.trim()
                                  });
                                });
                                f.reset();
                                addToast?.(`Added milestone "${title}" ✓`, 'success');
                              }}
                            >
                              <input name="mTitle" placeholder="Milestone (e.g. Sanitize TSDPL data + add tests)" />
                              <input name="mDue" type="date" title="Due date" />
                              <input name="mUrl" placeholder="Evidence URL (PR / commit / doc)" />
                              <button type="submit" className="btn btn-primary btn-xs">+ Add Milestone</button>
                            </form>

                            {projMilestones.length > 0 && (
                              <ul className="mvp-task-list" style={{ marginTop: '8px' }}>
                                {projMilestones.map((ms) => (
                                  <li key={ms.id} style={{ fontSize: '12px' }}>
                                    <label className="mvp-check-row">
                                      <input
                                        type="checkbox"
                                        checked={ms.status === 'completed'}
                                        onChange={() =>
                                          mutateState?.((draft) => {
                                            toggleProjectMilestoneInDraft(draft, ms.id);
                                          })
                                        }
                                      />
                                      <span>
                                        <strong>{ms.title}</strong> ({ms.status})
                                        {ms.dueDate ? ` · Due ${ms.dueDate}` : ''}
                                        {ms.completedAt ? ` · Completed ${ms.completedAt.slice(0, 10)}` : ''}
                                      </span>
                                    </label>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PORTFOLIO PREVIEW / RESUME SHOWCASE */}
      {subTab === 'preview' && (() => {
        const showcase = projects.filter((p) => p.resumeReady).slice(0, 5);
        return (
          <div className="mvp-stack" data-testid="portfolio-preview-panel">
            <div className="card">
              <div className="card-header-row">
                <div>
                  <h3 style={{ margin: 0 }}>Portfolio Preview &amp; Resume Showcase ({Math.min(5, resumeReadyCount)}/5)</h3>
                  <p className="mvp-muted-note">
                    Recruiter-facing view of your strongest selected projects. Unaudited repositories (&ldquo;Not enough data&rdquo;) are never labeled resume-ready.
                  </p>
                </div>
                <span className={`mvp-badge mvp-badge-${resumeReadyCount > 5 ? 'warn' : resumeReadyCount > 0 ? 'likely_eligible' : 'neutral'}`}>
                  {resumeReadyCount}/5 marked Resume-Ready
                </span>
              </div>
              {resumeReadyCount > 5 && (
                <StateBanner
                  tone="warn"
                  title="Resume Cap Advisory"
                  message={`You have ${resumeReadyCount} projects marked Resume-Ready. Narrow down to your top <= 5 strongest verified projects for placement resumes.`}
                />
              )}
            </div>

            {showcase.length === 0 ? (
              <EmptyState
                title="0/5 Resume-Ready projects selected yet"
                description="Audit a repository in Inventory, verify its 12-item checklist and privacy check, then toggle Resume-Ready to preview it here."
                actionLabel="Open Project Inventory"
                onAction={() => setSubTab('projects')}
              />
            ) : (
              showcase.map((proj) => {
                const readiness = evaluatePortfolioReadiness(proj);
                const decisionEval = evaluateProjectDecisionScore(proj);
                const completedMs = milestones.filter((m) => m.projectId === proj.id && m.status === 'completed');
                const stackList = Array.isArray(proj.techStack) && proj.techStack.length > 0
                  ? proj.techStack
                  : proj.primaryLanguage
                    ? [proj.primaryLanguage]
                    : [];
                return (
                  <div key={`prev-${proj.id}`} className="card" data-testid={`portfolio-showcase-card-${proj.id}`}>
                    <div className="mvp-job-top">
                      <div>
                        <div className="mvp-job-title-row">
                          <strong>{proj.name}</strong>
                          <span className={`mvp-badge mvp-badge-${readiness.ready ? 'likely_eligible' : 'warn'}`}>
                            {readiness.completedCount}/{readiness.totalCount} Gate Checklist
                          </span>
                          <span className="mvp-badge mvp-badge-neutral">{proj.status}</span>
                          {decisionEval.label === 'Not enough data' && (
                            <span className="mvp-badge mvp-badge-warn">Not enough data — audit required</span>
                          )}
                          {proj.hasConfidentialDataWarning && !proj.privacyReviewed && (
                            <span className="mvp-badge mvp-badge-not_eligible">Confidential Data Unreviewed</span>
                          )}
                        </div>
                        {proj.description && (
                          <p className="mvp-muted-note" style={{ marginTop: '6px' }}>{proj.description}</p>
                        )}
                        <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                          Verified Stack: <strong>{stackList.length > 0 ? stackList.join(', ') : 'Unverified'}</strong>
                        </div>
                      </div>
                      <div className="mvp-job-actions">
                        {proj.repoUrl && (
                          <a className="btn btn-ghost btn-xs" href={proj.repoUrl} target="_blank" rel="noreferrer">
                            GitHub Repo ↗
                          </a>
                        )}
                        {(proj.liveUrl || proj.demoUrl) && (
                          <a className="btn btn-primary btn-xs" href={proj.liveUrl || proj.demoUrl} target="_blank" rel="noreferrer">
                            Live Demo ↗
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="mvp-elig-box" style={{ marginTop: '10px' }}>
                      <strong>Evidence-Grounded Resume Bullet Draft:</strong>
                      <ul className="mvp-task-list" style={{ marginTop: '4px' }}>
                        <li style={{ fontSize: '12.5px' }}>
                          Built <strong>{proj.name}</strong>
                          {stackList.length > 0 ? ` using ${stackList.join(', ')}` : ''}
                          {proj.description ? ` — ${proj.description}` : ' (add a verified project summary in Inventory to sharpen this bullet).'}
                        </li>
                        {completedMs.slice(0, 2).map((ms) => (
                          <li key={ms.id} style={{ fontSize: '12.5px' }}>
                            Delivered milestone: <strong>{ms.title}</strong>
                            {ms.evidenceUrl ? ` (${ms.evidenceUrl})` : ''}.
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        );
      })()}

      {/* TAB 3: POST-MVP SHORTLIST & LABLEDGER/SHEETGUARD GATING */}
      {subTab === 'post_mvp' && (
        <div className="mvp-stack" data-testid="post-mvp-shortlist-panel">
          <StateBanner
            tone="warn"
            title="Post-MVP Shortlist (Do Not Build During 7-Day Placement Push)"
            message="LabLedger and SheetGuard remain blocked unvalidated placeholders until >= 5 user interviews, competitor review, >= 1 pilot tester, and a 1-page problem brief exist."
          />

          {postMvpIdeas.map((idea) => {
            const gate = evaluatePostMvpGate(idea);
            return (
              <div key={idea.id} className="card" data-testid={`postmvp-card-${idea.id}`}>
                <div className="mvp-job-top">
                  <div>
                    <div className="mvp-job-title-row">
                      <strong>{idea.name}</strong>
                      <span className={`mvp-badge mvp-badge-${idea.status === 'blocked_mvp' ? 'not_eligible' : 'warn'}`}>
                        {idea.status}
                      </span>
                    </div>
                    <div className="mvp-muted-note">
                      <strong>Target users:</strong> {idea.targetUsers}
                    </div>
                    <div className="mvp-muted-note">
                      <strong>Problem hypothesis:</strong> {idea.problemStatement}
                    </div>
                    <div className="mvp-muted-note">
                      <strong>Gating criteria:</strong> {idea.gatingCriteria}
                    </div>
                    <div className="mvp-muted-note">
                      Validation gate:{' '}
                      {gate.canUnblock
                        ? 'Criteria satisfied (ready to propose post-MVP scope)'
                        : `Blocked (${gate.missing.join(', ')})`}
                    </div>
                  </div>
                  <div className="mvp-job-actions">
                    <select
                      aria-label={`Gate status for ${idea.name}`}
                      value={idea.status}
                      onChange={(e) => {
                        const next = e.target.value;
                        if (next === 'ready_for_prototype' && !gate.canUnblock) {
                          addToast?.(
                            `Cannot unblock ${idea.name}: missing ${gate.missing.join(', ')}`,
                            'warning'
                          );
                          return;
                        }
                        mutateState?.((draft) => {
                          if (!Array.isArray(draft.postMvpIdeas) || draft.postMvpIdeas.length === 0) {
                            draft.postMvpIdeas = DEFAULT_POST_MVP_IDEAS.map((x) => ({ ...x }));
                          }
                          const t = draft.postMvpIdeas.find((x) => x.id === idea.id);
                          if (t) t.status = next;
                        });
                      }}
                    >
                      <option value="blocked_mvp">blocked_mvp</option>
                      <option value="post_mvp_backlog">post_mvp_backlog</option>
                      <option value="validating">validating</option>
                      <option value="ready_for_prototype">ready_for_prototype</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: CREDENTIALS & HONEST ACCESS VERIFICATION */}
      {subTab === 'credentials' && (
        <div className="mvp-stack" data-testid="credentials-panel">
          <StateBanner
            tone="info"
            title="Prioritize 1–2 High-Signal Credentials Paired With Working Projects"
            message="Do not collect generic badges. Free learning does not guarantee a free certificate or proctored exam. Always recheck current subscription/institution eligibility and fees at enrollment."
          />

          {editingCred && (
            <form className="card" onSubmit={handleSaveCredential} data-testid="credential-form">
              <h3>{editingCred.id ? 'Edit Credential' : 'Add Credential'}</h3>
              <div className="mvp-form-grid">
                <label className="mvp-field">
                  <span>Provider *</span>
                  <input name="provider" defaultValue={editingCred.provider || ''} required placeholder="Coursera / Microsoft / IBM / AWS / Google Cloud" />
                </label>
                <label className="mvp-field">
                  <span>Credential Name *</span>
                  <input name="name" defaultValue={editingCred.name || ''} required />
                </label>
                <label className="mvp-field">
                  <span>Role Alignment</span>
                  <input name="roleAlignment" defaultValue={editingCred.roleAlignment || ''} placeholder="Data Engineering / Cloud" />
                </label>
                <label className="mvp-field">
                  <span>Access / Cost Model</span>
                  <select name="costModel" defaultValue={editingCred.costModel || 'conditional'}>
                    <option value="conditional">conditional (verify eligibility)</option>
                    <option value="free">free (recheck terms)</option>
                    <option value="subscription">subscription</option>
                    <option value="paid_exam">paid exam</option>
                    <option value="unknown">unknown</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Eligibility Check</span>
                  <select name="eligibilityStatus" defaultValue={editingCred.eligibilityStatus || 'recheck_at_enrollment'}>
                    <option value="recheck_at_enrollment">recheck_at_enrollment</option>
                    <option value="eligible_confirmed">eligible_confirmed</option>
                    <option value="subscription_required">subscription_required</option>
                    <option value="unverified">unverified</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Enrollment Status</span>
                  <select name="enrollmentStatus" defaultValue={editingCred.enrollmentStatus || 'not_started'}>
                    {ENROLLMENT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Verification Status</span>
                  <select name="verificationStatus" defaultValue={editingCred.verificationStatus || 'unverified'}>
                    <option value="unverified">unverified</option>
                    <option value="verified">verified</option>
                    <option value="expired">expired</option>
                    <option value="not_eligible">not_eligible</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Verified Date</span>
                  <input name="verifiedDate" type="date" defaultValue={editingCred.verifiedDate || ''} />
                </label>
                <label className="mvp-field">
                  <span>Credential URL</span>
                  <input name="credentialUrl" defaultValue={editingCred.credentialUrl || ''} />
                </label>
              </div>
              <label className="mvp-check-row" style={{ marginTop: '8px' }}>
                <input name="isHighSignal" type="checkbox" defaultChecked={Boolean(editingCred.isHighSignal)} />
                <span>Prioritize as 1–2 high-signal target credential</span>
              </label>
              <label className="mvp-field" style={{ marginTop: '8px' }}>
                <span>Fee / Subscription Caveats</span>
                <input name="examCostNote" defaultValue={editingCred.examCostNote || ''} placeholder="Never hardcode volatile prices; verify current fees..." />
              </label>
              <label className="mvp-field" style={{ marginTop: '8px' }}>
                <span>Notes</span>
                <textarea name="notes" rows={2} defaultValue={editingCred.notes || ''} />
              </label>
              <div className="mvp-action-row" style={{ marginTop: '10px' }}>
                <button type="submit" className="btn btn-primary btn-sm">Save Credential</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingCred(null)}>Cancel</button>
              </div>
            </form>
          )}

          {credentials.length === 0 ? (
            <EmptyState
              title="No credentials tracked yet"
              description="Load PRD candidate credentials to evaluate Coursera, IBM SkillsBuild, Google Cloud, Microsoft Applied Skills, and AWS honestly without assuming free access."
              actionLabel="Load PRD Candidate Credentials"
              onAction={handleLoadSeedCredentials}
            />
          ) : (
            <div className="mvp-stack">
              {credentials.map((cred) => (
                <div key={cred.id} className="card" data-testid={`credential-card-${cred.id}`}>
                  <div className="mvp-job-top">
                    <div>
                      <div className="mvp-job-title-row">
                        <strong>{cred.provider}</strong> — <span>{cred.name}</span>
                        {cred.isHighSignal && (
                          <span className="mvp-badge mvp-badge-ahead">High-Signal Priority</span>
                        )}
                        <span className={`mvp-badge mvp-badge-${cred.verificationStatus === 'verified' ? 'likely_eligible' : 'warn'}`}>
                          {cred.verificationStatus}
                        </span>
                        <span className="mvp-badge mvp-badge-neutral">{cred.costModel}</span>
                      </div>
                      <div className="mvp-muted-note">
                        Role alignment: <strong>{cred.roleAlignment || '—'}</strong> · Enrollment:{' '}
                        <strong>{cred.enrollmentStatus}</strong> · Verified: {cred.verifiedDate || 'Not yet verified'}
                      </div>
                      {cred.examCostNote && (
                        <div className="mvp-muted-note">{cred.examCostNote}</div>
                      )}
                    </div>
                    <div className="mvp-job-actions">
                      {cred.credentialUrl && (
                        <a className="btn btn-ghost btn-xs" href={cred.credentialUrl} target="_blank" rel="noreferrer">
                          Open Source ↗
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => {
                          mutateState?.((draft) => {
                            markCredentialVerificationInDraft(draft, cred.id, { verificationStatus: 'verified' });
                          });
                          addToast?.(`Verified access/details for ${cred.name} ✓`, 'success');
                        }}
                      >
                        Mark Checked &amp; Verified
                      </button>
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditingCred(cred)}>
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
