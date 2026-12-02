import { useMemo, useState } from 'react';
import { evaluateGate2Eligibility, inferRoleLane } from '../../utils/eligibility';
import { isFeedRefreshStale, isJobVerificationStale } from '../../utils/quality';
import {
  ROLE_LANES,
  prepareJobDescriptionForStorage,
  readJobDescription
} from '../../utils/storage';

const EMPLOYMENT_TYPES = [
  { id: 'full_time', label: 'Full-time' },
  { id: 'internship', label: 'Internship' },
  { id: 'apprenticeship', label: 'Apprenticeship' },
  { id: 'contract', label: 'Contract' },
  { id: 'other', label: 'Other' }
];

const VERIFICATION_RANK = {
  manually_confirmed: 0,
  auto_verified: 1,
  link_checked: 2,
  unverified: 3
};

const ELIGIBILITY_RANK = {
  likely_eligible: 0,
  unclear: 1,
  likely_ineligible: 2,
  not_eligible: 3
};

const ACTIONS_FETCH_URL =
  'https://github.com/asg-7/PlacementDashboard/actions/workflows/fetch-jobs.yml';

export default function JobsView({
  state,
  mutateState,
  addToast,
  onNavigate,
  sourceHealth = { sources: [] },
  failedFetches = { failures: [] },
  onReloadFeed,
  onReevaluateJobs
}) {
  const [subTab, setSubTab] = useState('jobs'); // 'jobs' | 'health' | 'companies' | 'linkedin'
  const [employmentFilter, setEmploymentFilter] = useState('full_time');
  const [search, setSearch] = useState('');
  const [laneFilter, setLaneFilter] = useState('all');
  const [eligibilityFilter, setEligibilityFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [salaryFilter, setSalaryFilter] = useState('all');
  const [showIneligible, setShowIneligible] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedJdIds, setExpandedJdIds] = useState({});
  const [benchmarkJobId, setBenchmarkJobId] = useState(null);

  const [draftJob, setDraftJob] = useState({
    url: '',
    company: '',
    title: '',
    description: '',
    location: '',
    workMode: 'unknown',
    employmentType: 'full_time',
    salaryStatus: 'unknown',
    salaryRange: '',
    deadline: '',
    source: 'Manual Capture',
    sourceType: 'manual_only',
    joiningAfterGraduation: 'unknown',
    notes: ''
  });

  const liveEligibility = useMemo(
    () => evaluateGate2Eligibility(draftJob.description, state.settings),
    [draftJob.description, state.settings]
  );

  const handleCreateJob = (e) => {
    e.preventDefault();
    if (!draftJob.company.trim() || !draftJob.title.trim()) {
      addToast('Company and Job title are required', 'warning');
      return;
    }

    const nowIso = new Date().toISOString();
    const evalResult = evaluateGate2Eligibility(draftJob.description, state.settings);
    const storedJd = prepareJobDescriptionForStorage(draftJob.description, false);
    const roleLane = inferRoleLane(draftJob.title, draftJob.description);

    const newJob = {
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      company: draftJob.company.trim(),
      title: draftJob.title.trim(),
      officialApplicationUrl: draftJob.url.trim(),
      sourceType: draftJob.sourceType,
      sourceIdentifier: draftJob.source.trim() || 'Manual Capture',
      location: draftJob.location.trim(),
      workMode: draftJob.workMode,
      employmentType: draftJob.employmentType,
      jobDescriptionCompressed: storedJd.compressed,
      jdTruncated: storedJd.truncated,
      requiredExperience: '',
      graduationEligibilityWording: evalResult.matchedText,
      skills: [],
      salaryStatus: draftJob.salaryStatus,
      disclosedSalaryRange: draftJob.salaryStatus === 'disclosed' ? draftJob.salaryRange.trim() : '',
      benchmarkNote: null,
      applicationDeadline: draftJob.deadline,
      postingDate: '',
      firstSeen: nowIso,
      lastSeen: nowIso,
      lastChecked: nowIso,
      verificationLevel: 'unverified',
      eligibilityResult: evalResult.result,
      eligibilityExplanation: evalResult.explanation,
      matchedJdText: evalResult.matchedText,
      eligibilityRuleApplied: evalResult.ruleApplied,
      conflictingText: evalResult.conflictingText,
      missingUserInfo: evalResult.missingUserInfo,
      humanConfirmations: evalResult.humanConfirmations,
      joiningAfterGraduation:
        draftJob.joiningAfterGraduation !== 'unknown'
          ? draftJob.joiningAfterGraduation
          : evalResult.joiningAfterGraduation,
      roleFitResult: roleLane,
      applicationStatus: 'Discovered',
      notes: draftJob.notes.trim()
    };

    mutateState((draft) => {
      draft.jobs.unshift(newJob);
    });

    setDraftJob({
      url: '',
      company: '',
      title: '',
      description: '',
      location: '',
      workMode: 'unknown',
      employmentType: 'full_time',
      salaryStatus: 'unknown',
      salaryRange: '',
      deadline: '',
      source: 'Manual Capture',
      sourceType: 'manual_only',
      joiningAfterGraduation: 'unknown',
      notes: ''
    });
    setShowAddForm(false);
    addToast(
      `Job captured (${evalResult.result})${storedJd.truncated ? ' — unsaved JD truncated to 15 KB' : ''}`,
      'success'
    );
  };

  const handleUpdateVerification = (jobId, level) => {
    const nowIso = new Date().toISOString();
    mutateState((draft) => {
      const job = draft.jobs.find((j) => j.id === jobId);
      if (job) {
        job.verificationLevel = level;
        job.lastChecked = nowIso;
      }
      const linkedApp = draft.applications.find((a) => a.jobId === jobId);
      if (linkedApp) {
        linkedApp.verificationLevel = level;
      }
    });
    addToast(`Verification updated: ${level}`, 'success');
  };

  const handlePromoteToApplication = (job) => {
    const existing = (state.applications || []).find(
      (a) =>
        a.jobId === job.id ||
        (job.officialApplicationUrl &&
          a.jobUrl &&
          a.jobUrl.trim().toLowerCase() === job.officialApplicationUrl.trim().toLowerCase()) ||
        (a.company.toLowerCase() === job.company.toLowerCase() &&
          a.role.toLowerCase() === job.title.toLowerCase())
    );
    if (existing) {
      addToast('Application already exists for this job — opening Applications', 'warning');
      onNavigate('applications');
      return;
    }

    const nowDate = new Date().toISOString().slice(0, 10);
    const fullJd = readJobDescription(job);
    const storedJd = prepareJobDescriptionForStorage(fullJd, true);

    mutateState((draft) => {
      const targetJob = draft.jobs.find((j) => j.id === job.id);
      if (targetJob) {
        targetJob.applicationStatus = 'Saved';
        targetJob.jobDescriptionCompressed = storedJd.compressed;
        targetJob.jdTruncated = storedJd.truncated;
      }
      draft.applications.unshift({
        id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        jobId: job.id,
        company: job.company,
        role: job.title,
        jobUrl: job.officialApplicationUrl || '',
        jobDescriptionCompressed: storedJd.compressed,
        location: job.location || '',
        employmentType: job.employmentType || 'full_time',
        salaryStatus: job.salaryStatus || 'unknown',
        salaryRange: job.disclosedSalaryRange || '',
        eligibilityResult: job.eligibilityResult || 'unclear',
        verificationLevel: job.verificationLevel || 'unverified',
        status: 'Saved',
        dateSaved: nowDate,
        dateApplied: '',
        deadline: job.applicationDeadline || '',
        resumeVersion: '',
        referralContact: '',
        followUpDate: '',
        nextAction: 'Verify page & tailor resume',
        notes: job.notes || '',
        companyResearchNote: '',
        source: job.sourceIdentifier || 'Jobs Tracker',
        tailoredCoverLetter: false,
        customisedResume: false,
        referralRequested: false,
        archived: false
      });
    });

    addToast(`Saved "${job.title}" at ${job.company} to Applications ✓`, 'success');
  };

  const handleSaveBenchmark = (e, jobId) => {
    e.preventDefault();
    const form = e.target;
    mutateState((draft) => {
      const job = draft.jobs.find((j) => j.id === jobId);
      if (job) {
        job.benchmarkNote = {
          amountRange: form.amountRange.value.trim(),
          role: form.role.value.trim(),
          company: form.company.value.trim(),
          source: form.source.value.trim(),
          sourceUrl: form.sourceUrl.value.trim(),
          dateChecked: form.dateChecked.value || new Date().toISOString().slice(0, 10),
          notes: form.notes.value.trim()
        };
      }
    });
    setBenchmarkJobId(null);
    addToast('External salary benchmark note saved (kept separate from actual salary)', 'success');
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast(`${label} copied ✓`, 'success');
    } catch {
      addToast('Clipboard unavailable — copy manually from card', 'warning');
    }
  };

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (state.jobs || []).filter((j) => {
      if ((j.employmentType || 'full_time') !== employmentFilter) return false;
      if (laneFilter !== 'all' && j.roleFitResult !== laneFilter) return false;
      if (eligibilityFilter !== 'all' && j.eligibilityResult !== eligibilityFilter) return false;
      if (verificationFilter !== 'all' && j.verificationLevel !== verificationFilter) return false;
      if (salaryFilter !== 'all' && j.salaryStatus !== salaryFilter) return false;
      if (q) {
        const hay = `${j.company} ${j.title} ${j.location} ${j.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const aConfirmed = a.verificationLevel === 'manually_confirmed' ? 0 : 1;
      const bConfirmed = b.verificationLevel === 'manually_confirmed' ? 0 : 1;
      if (aConfirmed !== bConfirmed) return aConfirmed - bConfirmed;

      const aElig = ELIGIBILITY_RANK[a.eligibilityResult] ?? 1;
      const bElig = ELIGIBILITY_RANK[b.eligibilityResult] ?? 1;
      if (aElig !== bElig) return aElig - bElig;

      const aVer = VERIFICATION_RANK[a.verificationLevel] ?? 3;
      const bVer = VERIFICATION_RANK[b.verificationLevel] ?? 3;
      return aVer - bVer;
    });
  }, [state.jobs, employmentFilter, laneFilter, eligibilityFilter, verificationFilter, salaryFilter, search]);

  const primaryJobs = filteredJobs.filter(
    (j) => j.eligibilityResult !== 'likely_ineligible' && j.eligibilityResult !== 'not_eligible'
  );
  const ineligibleJobs = filteredJobs.filter(
    (j) => j.eligibilityResult === 'likely_ineligible' || j.eligibilityResult === 'not_eligible'
  );

  const feedStale = isFeedRefreshStale(state.meta?.lastJobRefreshAt);

  const renderJobCard = (job) => {
    const jdText = readJobDescription(job);
    const stale = isJobVerificationStale(job.lastChecked);
    const expanded = Boolean(expandedJdIds[job.id]);
    const recruiterCtcMsg =
      'Thank you for sharing this opportunity. Could you please confirm the expected CTC range and whether the position is open to 2027 graduates?';
    const unclearEligMsg = `Hi [Name], I am a final-year B.Tech Electronics and Computer Science student graduating in 2027. I noticed the ${job.title} opening at ${job.company}. The job description mentions ${job.matchedJdText || '[exact eligibility wording]'}. Could you please confirm whether 2027 graduates are eligible to apply and whether joining can be after graduation? Thank you.`;

    return (
      <div key={job.id} className="card mvp-job-card" data-testid={`job-card-${job.id}`}>
        <div className="mvp-job-top">
          <div>
            <div className="mvp-job-title-row">
              <strong>{job.title}</strong>
              <span className="mvp-company-pill">{job.company}</span>
              <span className={`mvp-badge mvp-badge-${job.eligibilityResult}`}>
                {job.eligibilityResult}
              </span>
              <span className={`mvp-badge mvp-badge-ver-${job.verificationLevel}`}>
                {job.verificationLevel}
              </span>
              {stale && <span className="mvp-badge mvp-badge-warn">stale (&gt;7d)</span>}
            </div>
            <div className="mvp-muted-note">
              Source: <strong>{job.sourceType}</strong> ({job.sourceIdentifier}) · Lane:{' '}
              <strong>{job.roleFitResult || 'Other'}</strong> · Type: <strong>{job.employmentType}</strong> ·{' '}
              Location: {job.location || 'Not specified'} ({job.workMode || 'unknown'}) ·{' '}
              Salary: <strong>{job.salaryStatus}</strong>
              {job.salaryStatus === 'disclosed' && job.disclosedSalaryRange ? ` (${job.disclosedSalaryRange})` : ''} ·{' '}
              Join after grad: <strong>{job.joiningAfterGraduation || 'unknown'}</strong>
            </div>
          </div>
          <div className="mvp-job-actions">
            {job.officialApplicationUrl && (
              <a
                className="btn btn-ghost btn-xs"
                href={job.officialApplicationUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open URL
              </a>
            )}
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => handleUpdateVerification(job.id, 'link_checked')}
            >
              Mark Link Checked
            </button>
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => handleUpdateVerification(job.id, 'manually_confirmed')}
            >
              Confirm Apply Page
            </button>
            <button
              className="btn btn-primary btn-xs"
              onClick={() => handlePromoteToApplication(job)}
            >
              Save to Applications
            </button>
          </div>
        </div>

        {/* §6.3 Required Full Eligibility Explanation */}
        <div className="mvp-elig-box">
          <div>
            <strong>Eligibility ({job.eligibilityResult}):</strong> {job.eligibilityExplanation}
            {job.eligibilityRuleApplied ? ` [Rule: ${job.eligibilityRuleApplied}]` : ''}
          </div>
          <div>
            <strong>Matched JD text:</strong>{' '}
            {job.matchedJdText ? (
              <mark className="mvp-jd-match">{job.matchedJdText}</mark>
            ) : (
              <span className="mvp-muted-note">No explicit batch/experience phrase matched.</span>
            )}
          </div>
          {job.conflictingText && (
            <div className="mvp-muted-note">
              <strong>Conflicting text:</strong> {job.conflictingText}
            </div>
          )}
          {Array.isArray(job.missingUserInfo) && job.missingUserInfo.length > 0 && (
            <div className="mvp-muted-note">
              <strong>Missing user info:</strong> {job.missingUserInfo.join(', ')}
            </div>
          )}
          {Array.isArray(job.humanConfirmations) && job.humanConfirmations.length > 0 && (
            <div className="mvp-muted-note">
              <strong>Needs human confirmation:</strong> {job.humanConfirmations.join(' · ')}
            </div>
          )}
        </div>

        <div className="mvp-job-meta-row" style={{ marginTop: '8px' }}>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => copyText(recruiterCtcMsg, 'Recruiter CTC question')}
          >
            Copy CTC &amp; 2027 Question
          </button>
          {job.eligibilityResult === 'unclear' && (
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => copyText(unclearEligMsg, 'Eligibility clarification message')}
            >
              Copy Unclear Eligibility Message
            </button>
          )}
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => setBenchmarkJobId(benchmarkJobId === job.id ? null : job.id)}
          >
            {job.benchmarkNote ? 'Edit Benchmark Note' : '+ Benchmark Note'}
          </button>
          {jdText && (
            <button
              className="btn btn-ghost btn-xs"
              onClick={() =>
                setExpandedJdIds((prev) => ({ ...prev, [job.id]: !prev[job.id] }))
              }
            >
              {expanded ? 'Hide JD' : 'View JD'}
            </button>
          )}
        </div>

        {job.benchmarkNote && (
          <div className="mvp-benchmark-box">
            <strong>External Benchmark (NOT actual job salary):</strong>{' '}
            {job.benchmarkNote.amountRange} · Source: {job.benchmarkNote.source}{' '}
            ({job.benchmarkNote.dateChecked})
            {job.benchmarkNote.notes ? ` — ${job.benchmarkNote.notes}` : ''}
          </div>
        )}

        {benchmarkJobId === job.id && (
          <form onSubmit={(e) => handleSaveBenchmark(e, job.id)} className="mvp-inline-form">
            <input name="amountRange" placeholder="Benchmark range (e.g. ₹9-11 LPA)" defaultValue={job.benchmarkNote?.amountRange || ''} required />
            <input name="role" placeholder="Benchmark role" defaultValue={job.benchmarkNote?.role || job.title} />
            <input name="company" placeholder="Company" defaultValue={job.benchmarkNote?.company || job.company} />
            <input name="source" placeholder="Source (e.g. AmbitionBox / Glassdoor)" defaultValue={job.benchmarkNote?.source || ''} required />
            <input name="sourceUrl" placeholder="Source URL" defaultValue={job.benchmarkNote?.sourceUrl || ''} />
            <input name="dateChecked" type="date" defaultValue={job.benchmarkNote?.dateChecked || new Date().toISOString().slice(0, 10)} />
            <input name="notes" placeholder="Notes" defaultValue={job.benchmarkNote?.notes || ''} />
            <button type="submit" className="btn btn-primary btn-xs">Save Benchmark</button>
          </form>
        )}

        {expanded && jdText && (
          <pre className="mvp-jd-preview">{jdText}</pre>
        )}
      </div>
    );
  };

  return (
    <div className="mvp-page">
      <div className="card">
        <div className="card-header-row">
          <div>
            <h2>Jobs Discovery &amp; Manual Capture</h2>
            <p className="mvp-muted-note">
              Default view shows full-time roles only. Last feed refresh:{' '}
              <strong>{state.meta?.lastJobRefreshAt ? state.meta.lastJobRefreshAt.slice(0, 16).replace('T', ' ') : 'Never'}</strong>
              {feedStale && ' (Warning: >24h old — trigger GitHub Actions or verify manually)'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              className="btn btn-ghost btn-xs"
              href={ACTIONS_FETCH_URL}
              target="_blank"
              rel="noreferrer"
              title="Opens GitHub Actions workflow page (no token stored in frontend)"
            >
              Refresh (Actions)
            </a>
            {onReloadFeed && (
              <button className="btn btn-ghost btn-xs" onClick={onReloadFeed}>
                Reload Dataset
              </button>
            )}
            {onReevaluateJobs && (
              <button className="btn btn-ghost btn-xs" onClick={onReevaluateJobs}>
                Re-evaluate Eligibility
              </button>
            )}
            <button className="btn btn-primary btn-sm" onClick={() => setShowAddForm(!showAddForm)}>
              {showAddForm ? 'Close Capture Form' : '+ Add Job'}
            </button>
          </div>
        </div>

        <div className="mvp-pill-row" style={{ marginTop: '10px' }}>
          <button
            className={`btn btn-xs ${subTab === 'jobs' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSubTab('jobs')}
          >
            Jobs ({(state.jobs || []).length})
          </button>
          <button
            className={`btn btn-xs ${subTab === 'health' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSubTab('health')}
          >
            Source Health ({(sourceHealth.sources || []).length})
          </button>
          <button
            className={`btn btn-xs ${subTab === 'linkedin' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSubTab('linkedin')}
          >
            LinkedIn Shortcuts
          </button>
          <button
            className={`btn btn-xs ${subTab === 'companies' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSubTab('companies')}
          >
            Company Seed ({(state.companies || []).length})
          </button>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={handleCreateJob} className="card mvp-capture-form" data-testid="manual-job-form">
          <h3>Manual Job Capture</h3>
          <p className="mvp-muted-note">
            Pasted text is recorded as Unverified (manual_only) — never claimed as independently fetched.
          </p>
          <div className="mvp-form-grid">
            <label className="mvp-field">
              <span>Company *</span>
              <input
                name="company"
                value={draftJob.company}
                onChange={(e) => setDraftJob({ ...draftJob, company: e.target.value })}
                placeholder="e.g. Razorpay"
                required
              />
            </label>
            <label className="mvp-field">
              <span>Job Title *</span>
              <input
                name="title"
                value={draftJob.title}
                onChange={(e) => setDraftJob({ ...draftJob, title: e.target.value })}
                placeholder="e.g. Data Analyst"
                required
              />
            </label>
            <label className="mvp-field">
              <span>Official Application URL</span>
              <input
                name="url"
                type="url"
                value={draftJob.url}
                onChange={(e) => setDraftJob({ ...draftJob, url: e.target.value })}
                placeholder="https://..."
              />
            </label>
            <label className="mvp-field">
              <span>Employment Type</span>
              <select
                name="employmentType"
                value={draftJob.employmentType}
                onChange={(e) => setDraftJob({ ...draftJob, employmentType: e.target.value })}
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Location</span>
              <input
                name="location"
                value={draftJob.location}
                onChange={(e) => setDraftJob({ ...draftJob, location: e.target.value })}
                placeholder="e.g. Bengaluru"
              />
            </label>
            <label className="mvp-field">
              <span>Work Mode</span>
              <select
                name="workMode"
                value={draftJob.workMode}
                onChange={(e) => setDraftJob({ ...draftJob, workMode: e.target.value })}
              >
                <option value="unknown">Unknown</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="on-site">On-site</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Salary Status</span>
              <select
                name="salaryStatus"
                value={draftJob.salaryStatus}
                onChange={(e) => setDraftJob({ ...draftJob, salaryStatus: e.target.value })}
              >
                <option value="unknown">Unknown</option>
                <option value="disclosed">Disclosed</option>
                <option value="ask_recruiter">Ask Recruiter</option>
              </select>
            </label>
            {draftJob.salaryStatus === 'disclosed' && (
              <label className="mvp-field">
                <span>Disclosed Salary Range</span>
                <input
                  name="salaryRange"
                  value={draftJob.salaryRange}
                  onChange={(e) => setDraftJob({ ...draftJob, salaryRange: e.target.value })}
                  placeholder="e.g. ₹8–10 LPA"
                />
              </label>
            )}
            <label className="mvp-field">
              <span>Deadline (if disclosed)</span>
              <input
                name="deadline"
                type="date"
                value={draftJob.deadline}
                onChange={(e) => setDraftJob({ ...draftJob, deadline: e.target.value })}
              />
            </label>
            <label className="mvp-field">
              <span>Source</span>
              <input
                name="source"
                value={draftJob.source}
                onChange={(e) => setDraftJob({ ...draftJob, source: e.target.value })}
                placeholder="LinkedIn post / Official careers"
              />
            </label>
          </div>

          <label className="mvp-field" style={{ marginTop: '10px' }}>
            <span>Full Job Description</span>
            <textarea
              name="description"
              rows={5}
              value={draftJob.description}
              onChange={(e) => setDraftJob({ ...draftJob, description: e.target.value })}
              placeholder="Paste the full JD text to run full eligibility evaluation..."
            />
          </label>

          <div className="mvp-elig-box" style={{ marginTop: '8px' }}>
            <strong>Live Eligibility Preview:</strong>{' '}
            <span className={`mvp-badge mvp-badge-${liveEligibility.result}`}>{liveEligibility.result}</span>{' '}
            — {liveEligibility.explanation}
            {liveEligibility.matchedText && (
              <span>
                {' '}· Matched: <mark className="mvp-jd-match">{liveEligibility.matchedText}</mark>
              </span>
            )}
          </div>

          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Notes</span>
            <input
              name="notes"
              value={draftJob.notes}
              onChange={(e) => setDraftJob({ ...draftJob, notes: e.target.value })}
              placeholder="Optional notes or recruiter post URL"
            />
          </label>

          <div style={{ marginTop: '12px', display: 'flex', gap: '8px' }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Job</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAddForm(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {subTab === 'jobs' && (
        <>
          <div className="card">
            <div className="mvp-pill-row" role="tablist" aria-label="Employment type filter">
              {EMPLOYMENT_TYPES.map((t) => {
                const count = (state.jobs || []).filter((j) => (j.employmentType || 'full_time') === t.id).length;
                return (
                  <button
                    key={t.id}
                    className={`btn btn-xs ${employmentFilter === t.id ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setEmploymentFilter(t.id)}
                  >
                    {t.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="mvp-filters-row">
              <input
                type="search"
                placeholder="Search company, title, location..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={laneFilter} onChange={(e) => setLaneFilter(e.target.value)}>
                <option value="all">All Role Lanes</option>
                {ROLE_LANES.map((lane) => (
                  <option key={lane} value={lane}>{lane}</option>
                ))}
                <option value="Other">Other</option>
              </select>
              <select value={eligibilityFilter} onChange={(e) => setEligibilityFilter(e.target.value)}>
                <option value="all">All Eligibility</option>
                <option value="likely_eligible">Likely Eligible</option>
                <option value="unclear">Unclear</option>
                <option value="likely_ineligible">Likely Ineligible</option>
                <option value="not_eligible">Not Eligible</option>
              </select>
              <select value={verificationFilter} onChange={(e) => setVerificationFilter(e.target.value)}>
                <option value="all">All Verification</option>
                <option value="manually_confirmed">Manually Confirmed</option>
                <option value="link_checked">Link Checked</option>
                <option value="auto_verified">Auto Verified</option>
                <option value="unverified">Unverified</option>
              </select>
              <select value={salaryFilter} onChange={(e) => setSalaryFilter(e.target.value)}>
                <option value="all">All Salary Status</option>
                <option value="disclosed">Disclosed</option>
                <option value="unknown">Unknown</option>
                <option value="ask_recruiter">Ask Recruiter</option>
              </select>
            </div>
          </div>

          {primaryJobs.length === 0 && ineligibleJobs.length === 0 ? (
            <div className="card mvp-empty">
              No {EMPLOYMENT_TYPES.find((t) => t.id === employmentFilter)?.label.toLowerCase()} jobs match your filters. Click <strong>+ Add Job</strong> to capture a real opportunity manually.
            </div>
          ) : (
            <>
              <div className="mvp-stack">{primaryJobs.map(renderJobCard)}</div>

              {ineligibleJobs.length > 0 && (
                <div className="card" style={{ marginTop: '12px' }}>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowIneligible(!showIneligible)}
                    aria-expanded={showIneligible}
                  >
                    {showIneligible ? 'Hide' : 'Show'} Likely Ineligible / Not Eligible Jobs ({ineligibleJobs.length})
                  </button>
                  <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
                    Collapsed by default so you can inspect excluded listings and exact matched JD reasons anytime.
                  </p>
                  {showIneligible && (
                    <div className="mvp-stack" style={{ marginTop: '12px' }}>
                      {ineligibleJobs.map(renderJobCard)}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {subTab === 'health' && (
        <div className="card" data-testid="source-health-panel">
          <h3>Automated ATS Source Health</h3>
          <p className="mvp-muted-note">
            Last feed run: <strong>{sourceHealth.updatedAt || 'Never'}</strong>. Reload Dataset reads the latest saved feed locally; Refresh (Actions) opens GitHub Actions without storing any token in the browser.
          </p>
          <div className="mvp-table-wrap" style={{ marginTop: '10px' }}>
            <table className="mvp-table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>ATS</th>
                  <th>Status</th>
                  <th>Returned</th>
                  <th>After Filters</th>
                  <th>Last Success</th>
                  <th>Errors</th>
                </tr>
              </thead>
              <tbody>
                {(sourceHealth.sources || []).map((s) => (
                  <tr key={s.sourceName}>
                    <td><strong>{s.sourceName}</strong></td>
                    <td>{s.atsType}</td>
                    <td>
                      <span className={`mvp-badge mvp-badge-${s.status === 'healthy' ? 'likely_eligible' : s.status === 'low_yield' ? 'warn' : 'likely_ineligible'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td>{s.jobsReturned}</td>
                    <td>{s.jobsAfterFilters}</td>
                    <td>{s.lastSuccessfulFetch ? s.lastSuccessfulFetch.slice(0, 16).replace('T', ' ') : 'Never'}</td>
                    <td>{s.errorCount} {s.lastError ? `(${s.lastError})` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 style={{ marginTop: '16px' }}>Workday &amp; Blocked Portals (Deep-Link Only)</h4>
          <p className="mvp-muted-note">
            {(state.companies || [])
              .filter((c) => c.ats_type === 'blocked_or_unverified')
              .map((c) => c.name)
              .join(', ') || 'None'}{' '}
            — returned HTTP 429 / HTML protection on automated probes, so they remain deep-link-only and are not repeatedly probed.
          </p>

          <h4 style={{ marginTop: '16px' }}>Dead-Letter Log ({(failedFetches.failures || []).length})</h4>
          {(failedFetches.failures || []).length === 0 ? (
            <div className="mvp-muted-note">No failed fetches recorded.</div>
          ) : (
            <ul className="mvp-task-list">
              {(failedFetches.failures || []).slice(0, 10).map((f, idx) => (
                <li key={idx} style={{ fontSize: '12px' }}>
                  <strong>{f.sourceName}</strong> ({f.atsType}) — {f.error} at {f.timestamp} (retained {f.retainedPreviousCount} prior jobs)
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {subTab === 'linkedin' && (
        <div className="card">
          <h3>LinkedIn Search Shortcuts (Manual Workflow — Zero Scraping)</h3>
          <p className="mvp-muted-note">
            Test each candidate URL in your browser and mark it tested/verified or edit the query. Save relevant posts manually into Jobs or Outreach.
          </p>
          <div className="mvp-stack" style={{ marginTop: '12px' }}>
            {(state.linkedinShortcuts || []).map((sc) => (
              <div key={sc.id} className="mvp-shortcut-row">
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{sc.label}</strong>
                    <span className={`mvp-badge mvp-badge-${sc.status === 'tested' ? 'likely_eligible' : 'unclear'}`}>
                      {sc.status}
                    </span>
                    {sc.lastTested && <span className="mvp-muted-note">Tested: {sc.lastTested}</span>}
                  </div>
                  <input
                    style={{ width: '100%', marginTop: '6px' }}
                    value={sc.url}
                    onChange={(e) =>
                      mutateState((draft) => {
                        const target = draft.linkedinShortcuts.find((x) => x.id === sc.id);
                        if (target) target.url = e.target.value;
                      })
                    }
                  />
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <a className="btn btn-primary btn-xs" href={sc.url} target="_blank" rel="noreferrer">
                    Open
                  </a>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() =>
                      mutateState((draft) => {
                        const target = draft.linkedinShortcuts.find((x) => x.id === sc.id);
                        if (target) {
                          target.status = target.status === 'tested' ? 'unverified' : 'tested';
                          target.lastTested = new Date().toISOString().slice(0, 10);
                        }
                      })
                    }
                  >
                    {sc.status === 'tested' ? 'Mark Unverified' : 'Mark Tested'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'companies' && (
        <div className="card">
          <h3>Target Company Seed List</h3>
          <p className="mvp-muted-note">
            Tier 1 entries have verified public ATS feeds (Greenhouse, Lever, SmartRecruiters). Blocked Workday portals and custom portals are deep-link-only.
          </p>
          <div className="mvp-table-wrap">
            <table className="mvp-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Lanes</th>
                  <th>Tier</th>
                  <th>ATS</th>
                  <th>Official Careers URL</th>
                </tr>
              </thead>
              <tbody>
                {(state.companies || []).map((co) => (
                  <tr key={co.id}>
                    <td><strong>{co.name}</strong></td>
                    <td>{(co.role_lanes || []).join(', ')}</td>
                    <td>Tier {co.priority_tier}</td>
                    <td>{co.ats_type}</td>
                    <td>
                      <input
                        placeholder="Paste verified official careers URL..."
                        value={co.official_careers_url || ''}
                        onChange={(e) =>
                          mutateState((draft) => {
                            const target = draft.companies.find((x) => x.id === co.id);
                            if (target) {
                              target.official_careers_url = e.target.value.trim() || null;
                              target.last_verified = e.target.value.trim()
                                ? new Date().toISOString().slice(0, 10)
                                : null;
                            }
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
