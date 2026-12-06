import { useMemo, useState } from 'react';
import { LoadingState, StateBanner } from '../../components/shared/StatePatterns';
import SlideOverDrawer from '../../components/shared/SlideOverDrawer';
import RolePrepPanel from '../../components/shared/RolePrepPanel';
import Top10JobsPanel from '../../components/shared/Top10JobsPanel';
import ApplyConfirmationDialog from '../../components/shared/ApplyConfirmationDialog';
import { confirmExternalSubmissionInDraft } from '../../domain/applicationPipeline';
import { createJob, createJobSource } from '../../domain/canonicalModel';
import { findDuplicateMatch, pickPreferredApplyUrl } from '../../domain/jobDeduplication';
import {
  DEFAULT_JOB_SEARCH_PROFILE,
  DEFAULT_VERIFIED_CV_SUMMARY,
  MATCH_CATEGORIES,
  evaluateJobAgainstProfile
} from '../../domain/jobIntelligence';
import { mergeFeedSnapshotIntoState } from '../../domain/jobRefresh';
import { discoverAllPermittedSources } from '../../integrations/sources/discoverAllSources';
import { parseJobAlertEmailText } from '../../integrations/sources/emailAlerts';
import {
  evaluateJobWithLocalAi,
  generateDraftsWithLocalAi,
  runLocalBridgeScan
} from '../../services/localAiBridge';
import { PRD_ELIGIBILITY_LABELS, classifyJobEligibility } from '../../domain/jobClassifier';
import {
  SALARY_CONFIDENCE_LABELS,
  classifyLocationPriority,
  parseJobInput
} from '../../domain/jobParser';
import { fetchJobFromUrl } from '../../services/urlIntake';
import { inferRoleLane } from '../../utils/eligibility';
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
  eligible: 0,
  likely_eligible: 1,
  internship_ppo_verified: 2,
  unclear: 3,
  internship_ppo_unclear: 4,
  likely_ineligible: 5,
  not_eligible: 6,
  senior: 7
};

const ACTIONS_FETCH_URL =
  'https://github.com/asg-7/PlacementDashboard/actions/workflows/fetch-jobs.yml';

const PROVIDER_LABELS = {
  greenhouse: 'Greenhouse (Employer ATS)',
  lever: 'Lever (Employer ATS)',
  ashby: 'Ashby (Employer ATS)',
  smartrecruiters: 'SmartRecruiters (Employer ATS)',
  company_careers: 'Company Careers Page',
  linkedin: 'LinkedIn',
  naukri: 'Naukri',
  glassdoor: 'Glassdoor',
  internshala: 'Internshala',
  unstop: 'Unstop',
  indeed: 'Indeed',
  reddit: 'Reddit post',
  referral: 'Referral',
  user_added: 'User-added',
  other: 'Other'
};

function formatFoundOnLabel(src = {}) {
  const base = PROVIDER_LABELS[src.provider] || src.provider || 'User-added';
  if (src.provider === 'reddit' && src.subreddit) {
    return `Reddit (${src.subreddit})`;
  }
  return base;
}

export default function JobsView({
  state,
  mutateState,
  addToast,
  onNavigate,
  sourceHealth = { sources: [] },
  failedFetches = { failures: [] },
  refreshingFeed = false,
  onReloadFeed,
  onRunLiveRefresh,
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
  const [showClosedHistory, setShowClosedHistory] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [intakePath, setIntakePath] = useState('manual'); // 'url' | 'paste' | 'manual'
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [urlFallbackMsg, setUrlFallbackMsg] = useState('');
  const [parseConfidence, setParseConfidence] = useState('');
  const [expandedJdIds, setExpandedJdIds] = useState({});
  const [benchmarkJobId, setBenchmarkJobId] = useState(null);
  const [scanningJobs, setScanningJobs] = useState(false);
  const [scanReport, setScanReport] = useState(null);
  const [showAlertImporter, setShowAlertImporter] = useState(false);
  const [alertImportText, setAlertImportText] = useState('');
  const [alertProvider, setAlertProvider] = useState('auto');
  const [matchCategoryFilter, setMatchCategoryFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [aiEvalByJobId, setAiEvalByJobId] = useState({});
  const [aiDraftsByJobId, setAiDraftsByJobId] = useState({});
  const [aiBusyJobId, setAiBusyJobId] = useState(null);
  const [inspectedJobId, setInspectedJobId] = useState(null);
  const [drawerTab, setDrawerTab] = useState('fit'); // 'fit' | 'ai' | 'prep'
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [showFeedTools, setShowFeedTools] = useState(false);

  const searchProfile = useMemo(
    () => ({ ...DEFAULT_JOB_SEARCH_PROFILE, ...(state.userPreferences?.jobSearchProfile || {}) }),
    [state.userPreferences?.jobSearchProfile]
  );
  const cvProfile = useMemo(
    () => ({ ...DEFAULT_VERIFIED_CV_SUMMARY, ...(state.userPreferences?.cvProfile || {}) }),
    [state.userPreferences?.cvProfile]
  );

  const emptyDraft = {
    url: '',
    sourceUrl: '',
    provider: 'user_added',
    subreddit: '',
    company: '',
    title: '',
    description: '',
    location: '',
    workMode: 'unknown',
    employmentType: 'full_time',
    requiredExperience: '',
    graduationEligibilityWording: '',
    skillsText: '',
    preferredSkillsText: '',
    salaryStatus: 'undisclosed',
    salaryRange: '',
    deadline: '',
    source: 'Manual Capture',
    sourceType: 'manual_only',
    joiningAfterGraduation: 'unknown',
    notes: ''
  };
  const [draftJob, setDraftJob] = useState(emptyDraft);
  const [pendingApplyTarget, setPendingApplyTarget] = useState(null);

  const liveEligibility = useMemo(
    () =>
      classifyJobEligibility(
        {
          title: draftJob.title,
          description: draftJob.description,
          location: draftJob.location,
          employmentType: draftJob.employmentType
        },
        state.settings
      ),
    [draftJob.title, draftJob.description, draftJob.location, draftJob.employmentType, state.settings]
  );

  const applyParsedToDraft = (parsed, sourceLabel = 'Parsed JD') => {
    setDraftJob((prev) => ({
      ...prev,
      url: parsed.officialApplicationUrl || prev.url,
      company: parsed.company || prev.company,
      title: parsed.title || prev.title,
      description: parsed.rawDescription || prev.description,
      location: parsed.location && parsed.location !== 'unknown' ? parsed.location : prev.location,
      workMode: parsed.workMode !== 'unknown' ? parsed.workMode : prev.workMode,
      employmentType: parsed.employmentType || prev.employmentType,
      requiredExperience: parsed.requiredExperience || prev.requiredExperience,
      graduationEligibilityWording: parsed.graduationEligibilityWording || prev.graduationEligibilityWording,
      skillsText: (parsed.skills || []).join(', '),
      preferredSkillsText: (parsed.preferredSkills || []).join(', '),
      salaryStatus: parsed.salaryStatus || prev.salaryStatus,
      salaryRange: parsed.disclosedSalaryRange || prev.salaryRange,
      source: prev.source === 'Manual Capture' ? sourceLabel : prev.source
    }));
    setParseConfidence(parsed.parserConfidence || 'medium');
  };

  const handleFetchUrl = async () => {
    if (!draftJob.url.trim()) {
      addToast('Enter a public job URL first', 'warning');
      return;
    }
    setUrlFallbackMsg('');
    setFetchingUrl(true);
    const res = await fetchJobFromUrl(draftJob.url);
    setFetchingUrl(false);

    if (!res.ok) {
      setUrlFallbackMsg(res.message || 'Could not fetch URL automatically. Paste the job description below.');
      setDraftJob((prev) => ({ ...prev, url: res.url || prev.url }));
      setIntakePath('paste');
      return;
    }

    applyParsedToDraft(res.parsed, 'URL Capture');
    setDraftJob((prev) => ({ ...prev, sourceType: 'url_capture', source: 'URL Capture' }));
    addToast(`URL parsed (${res.parsed.parserConfidence} confidence) — review fields before saving`, 'success');
  };

  const handleParsePastedJd = () => {
    if (!draftJob.description.trim()) {
      addToast('Paste a job description first', 'warning');
      return;
    }
    const parsed = parseJobInput({
      url: draftJob.url,
      rawText: draftJob.description,
      company: draftJob.company,
      title: draftJob.title
    });
    applyParsedToDraft(parsed, 'Pasted JD');
    addToast(`JD parsed (${parsed.parserConfidence} confidence) — review fields before saving`, 'success');
  };

  const handleCreateJob = (e) => {
    e.preventDefault();
    if (!draftJob.company.trim() || !draftJob.title.trim()) {
      addToast('Company and Job title are required', 'warning');
      return;
    }

    const nowIso = new Date().toISOString();
    const evalResult = classifyJobEligibility(
      {
        title: draftJob.title,
        description: draftJob.description,
        location: draftJob.location,
        employmentType: draftJob.employmentType
      },
      state.settings
    );
    const storedJd = prepareJobDescriptionForStorage(draftJob.description, false);
    const roleLane = inferRoleLane(draftJob.title, draftJob.description);
    const locationInfo = classifyLocationPriority(draftJob.location);
    const skills = draftJob.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const preferredSkills = draftJob.preferredSkillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const listingUrl = (draftJob.sourceUrl || draftJob.url || '').trim();
    const applyUrl = (draftJob.url || draftJob.sourceUrl || '').trim();
    const provider = draftJob.provider || 'user_added';
    const sourceLabel =
      draftJob.source.trim() ||
      (provider === 'reddit' && draftJob.subreddit
        ? `Reddit (${draftJob.subreddit})`
        : PROVIDER_LABELS[provider] || 'Manual Capture');

    const newJob = createJob({
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      company: draftJob.company.trim(),
      title: draftJob.title.trim(),
      officialApplicationUrl: applyUrl,
      canonicalJobUrl: listingUrl || applyUrl,
      sourceUrl: listingUrl || applyUrl,
      provider,
      subreddit: provider === 'reddit' ? draftJob.subreddit.trim() || 'r/developersIndia' : null,
      sourceType: draftJob.sourceType,
      sourceIdentifier: sourceLabel,
      location: locationInfo.normalizedLocation,
      locationPriorityRank: locationInfo.priorityRank,
      workMode: draftJob.workMode,
      employmentType: draftJob.employmentType,
      jobDescriptionCompressed: storedJd.compressed,
      jdTruncated: storedJd.truncated,
      requiredExperience: draftJob.requiredExperience.trim(),
      graduationEligibilityWording: draftJob.graduationEligibilityWording.trim() || evalResult.matchedText,
      skills,
      preferredSkills,
      salaryStatus: draftJob.salaryStatus,
      disclosedSalaryRange:
        draftJob.salaryStatus !== 'undisclosed' && draftJob.salaryStatus !== 'unknown'
          ? draftJob.salaryRange.trim()
          : '',
      applicationDeadline: draftJob.deadline,
      postingDate: '',
      firstSeen: nowIso,
      lastSeen: nowIso,
      lastChecked: nowIso,
      verificationLevel: 'unverified',
      eligibilityResult: evalResult.label,
      eligibilityDisplayLabel: evalResult.displayLabel,
      eligibilityExplanation: evalResult.explanation,
      eligibilityReasonCodes: evalResult.reasonCodes,
      eligibilityEvidence: evalResult.evidence,
      matchedJdText: evalResult.matchedText,
      eligibilityRuleApplied: evalResult.reasonCodes[0] || null,
      conflictingText: evalResult.conflictingText,
      missingUserInfo: evalResult.missingUserInfo,
      humanConfirmations: evalResult.humanConfirmations,
      joiningAfterGraduation:
        draftJob.joiningAfterGraduation !== 'unknown'
          ? draftJob.joiningAfterGraduation
          : evalResult.joiningAfterGraduation,
      roleFitResult: roleLane,
      applicationStatus: 'Discovered',
      notes: draftJob.notes.trim(),
      nowIso
    });

    let mergedIntoExisting = false;
    mutateState((draft) => {
      const matchInfo = findDuplicateMatch(newJob, draft.jobs || []);
      if (matchInfo && !matchInfo.uncertain) {
        const existing = matchInfo.match;
        const cid = existing.canonical_job_id || existing.id;
        const existingSources = Array.isArray(existing.sources) ? existing.sources : [];
        const incomingSources = Array.isArray(newJob.sources) ? newJob.sources : [];
        const mergedSources = [...existingSources];
        for (const incSrc of incomingSources) {
          const dup = mergedSources.some(
            (s) => s.provider === incSrc.provider && s.sourceUrl === incSrc.sourceUrl
          );
          if (!dup) {
            mergedSources.push(createJobSource({ ...incSrc, canonical_job_id: cid }));
          }
        }
        existing.sources = mergedSources;
        existing.officialApplicationUrl = pickPreferredApplyUrl(existing, newJob, mergedSources);
        existing.lastChecked = nowIso;
        mergedIntoExisting = true;
      } else {
        draft.jobs.unshift(newJob);
      }
    });

    setDraftJob(emptyDraft);
    setUrlFallbackMsg('');
    setParseConfidence('');
    setShowAddForm(false);
    addToast(
      mergedIntoExisting
        ? `Linked ${PROVIDER_LABELS[provider] || provider} source onto existing canonical job ✓`
        : `Job captured (${evalResult.displayLabel})${storedJd.truncated ? ' — unsaved JD truncated to 15 KB' : ''}`,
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

    const canonicalId = job.canonical_job_id || job.id;
    const nowDate = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const fullJd = readJobDescription(job);
    const storedJd = prepareJobDescriptionForStorage(fullJd, true);

    mutateState((draft) => {
      const targetJob = draft.jobs.find((j) => j.id === job.id || j.canonical_job_id === canonicalId);
      if (targetJob) {
        targetJob.applicationStatus = 'Saved';
        targetJob.saved = true;
        targetJob.jobDescriptionCompressed = storedJd.compressed;
        targetJob.jdTruncated = storedJd.truncated;
      }
      draft.applications.unshift({
        id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        jobId: canonicalId,
        company: job.company,
        role: job.title,
        jobUrl: job.officialApplicationUrl || job.canonicalJobUrl || '',
        jobDescriptionCompressed: storedJd.compressed,
        location: job.location || '',
        employmentType: job.employmentType || 'full_time',
        salaryStatus: job.salaryStatus || 'unknown',
        salaryRange: job.disclosedSalaryRange || '',
        eligibilityResult: job.eligibilityResult || 'unclear',
        verificationLevel: job.verificationLevel || 'unverified',
        status: 'Saved',
        confirmationStatus: 'unconfirmed',
        statusHistory: [{ status: 'Saved', changedAt: nowIso, note: 'Saved from Jobs tracker' }],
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
        internshipPpoStatus:
          job.employmentType === 'internship'
            ? job.eligibilityResult === 'internship_ppo_verified'
              ? 'Documented'
              : 'Unverified'
            : 'Unverified',
        assessmentIds: [],
        interviewIds: [],
        offerId: null,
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

  const jobMatchMap = useMemo(() => {
    const map = new Map();
    for (const j of state.jobs || []) {
      const jd = readJobDescription(j);
      map.set(
        j.id,
        evaluateJobAgainstProfile(
          { ...j, jobDescription: jd },
          { profile: searchProfile, cvProfile, projects: state.projects || [], settings: state.settings }
        )
      );
    }
    return map;
  }, [state.jobs, searchProfile, cvProfile, state.projects, state.settings]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (state.jobs || []).filter((j) => {
      if ((j.employmentType || 'full_time') !== employmentFilter) return false;
      if (laneFilter !== 'all' && j.roleFitResult !== laneFilter) return false;
      if (eligibilityFilter !== 'all' && j.eligibilityResult !== eligibilityFilter) return false;
      if (verificationFilter !== 'all' && j.verificationLevel !== verificationFilter) return false;
      if (salaryFilter !== 'all' && j.salaryStatus !== salaryFilter) return false;
      const m = jobMatchMap.get(j.id);
      if (matchCategoryFilter !== 'all' && m?.matchCategory !== matchCategoryFilter) return false;
      if (cityFilter !== 'all') {
        const cities = m?.normalizedLocation?.cities || [];
        if (cityFilter === 'remote') {
          if (!m?.normalizedLocation?.isRemote) return false;
        } else if (!cities.some((c) => c.toLowerCase() === cityFilter.toLowerCase())) {
          return false;
        }
      }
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

      const aElig = ELIGIBILITY_RANK[a.eligibilityResult] ?? 3;
      const bElig = ELIGIBILITY_RANK[b.eligibilityResult] ?? 3;
      if (aElig !== bElig) return aElig - bElig;

      const aLoc = a.locationPriorityRank ?? classifyLocationPriority(a.location).priorityRank;
      const bLoc = b.locationPriorityRank ?? classifyLocationPriority(b.location).priorityRank;
      if (aLoc !== bLoc) return aLoc - bLoc;

      const aVer = VERIFICATION_RANK[a.verificationLevel] ?? 3;
      const bVer = VERIFICATION_RANK[b.verificationLevel] ?? 3;
      return aVer - bVer;
    });
  }, [state.jobs, employmentFilter, laneFilter, eligibilityFilter, verificationFilter, salaryFilter, matchCategoryFilter, cityFilter, jobMatchMap, search]);

  const handleScanForJobs = async () => {
    setScanningJobs(true);
    try {
      let scan = await runLocalBridgeScan({ includeAts: true, includeYc: true, includeReddit: false });
      if (!scan.ok && scan.bridgeOffline) {
        scan = await discoverAllPermittedSources({
          companies: state.companies || [],
          includeAts: true,
          includeYc: true,
          includeReddit: false,
          settings: state.settings
        });
      }
      const discoveredJobs = Array.isArray(scan.jobs) ? scan.jobs : [];
      let reportRef = null;
      mutateState((draft) => {
        const merged = mergeFeedSnapshotIntoState(
          draft,
          { jobs: discoveredJobs, lastSuccessfulRefresh: scan.scannedAt },
          null,
          { trigger: 'ai_scanner' }
        );
        Object.assign(draft, merged.nextState);
        reportRef = merged.refreshRun;
      });
      setScanReport({
        scannedAt: scan.scannedAt || new Date().toISOString(),
        retrievedTotal: scan.retrievedTotal ?? discoveredJobs.length,
        duplicatesLinked: scan.duplicatesLinked ?? reportRef?.counts?.duplicatesLinked ?? 0,
        newCount: reportRef?.counts?.new ?? 0,
        sourceReports: scan.sourceReports || []
      });
      addToast(
        `Scan complete: ${discoveredJobs.length} canonical jobs evaluated (+${reportRef?.counts?.new || 0} new) ✓`,
        'success'
      );
    } finally {
      setScanningJobs(false);
    }
  };

  const handleImportJobAlerts = (e) => {
    e.preventDefault();
    const res = parseJobAlertEmailText(alertImportText, {
      provider: alertProvider,
      settings: state.settings
    });
    if (!res.ok) {
      addToast(res.error || 'Could not parse alert text.', 'warning');
      return;
    }
    let added = 0;
    let linked = 0;
    mutateState((draft) => {
      for (const job of res.jobs) {
        const match = findDuplicateMatch(job, draft.jobs || []);
        if (match && !match.uncertain) {
          const existing = match.match;
          existing.sources = [...(existing.sources || []), ...(job.sources || [])];
          linked += 1;
        } else {
          draft.jobs.unshift(job);
          added += 1;
        }
      }
    });
    setAlertImportText('');
    setShowAlertImporter(false);
    addToast(`Imported ${added} job(s) from alerts (${linked} duplicate sources linked) ✓`, 'success');
  };

  const closedJobs = filteredJobs.filter(
    (j) => j.activeStatus === 'Closed' || j.activeStatus === 'Expired'
  );
  const openFilteredJobs = filteredJobs.filter(
    (j) => j.activeStatus !== 'Closed' && j.activeStatus !== 'Expired'
  );
  const primaryJobs = openFilteredJobs.filter(
    (j) =>
      j.eligibilityResult !== 'likely_ineligible' &&
      j.eligibilityResult !== 'not_eligible' &&
      j.eligibilityResult !== 'senior'
  );
  const ineligibleJobs = openFilteredJobs.filter(
    (j) =>
      j.eligibilityResult === 'likely_ineligible' ||
      j.eligibilityResult === 'not_eligible' ||
      j.eligibilityResult === 'senior'
  );
  const latestRefreshRun = (state.refreshRuns || [])[0] || null;

  const feedStale = isFeedRefreshStale(state.meta?.lastJobRefreshAt);

  const inspectedJob = useMemo(
    () => (state.jobs || []).find((j) => j.id === inspectedJobId) || null,
    [state.jobs, inspectedJobId]
  );

  const renderJobCard = (job) => {
    const jdText = readJobDescription(job);
    const stale = isJobVerificationStale(job.lastChecked);
    const expanded = Boolean(expandedJdIds[job.id]);
    const matchEval = jobMatchMap.get(job.id);
    const aiDrafts = aiDraftsByJobId[job.id];
    const payText =
      job.salaryStatus !== 'undisclosed' && job.salaryStatus !== 'unknown' && job.disclosedSalaryRange
        ? `${job.disclosedSalaryRange} (${job.salaryStatus})`
        : job.salaryStatus || 'undisclosed';

    return (
      <div key={job.id} className="card mvp-job-card" data-testid={`job-card-${job.id}`}>
        <div className="mvp-job-top">
          <div style={{ minWidth: 0, flex: 1 }}>
            {/* Line 1: Title, Company & High-Signal Badges */}
            <div className="mvp-job-title-row">
              <strong>{job.title}</strong>
              <span className="mvp-company-pill">{job.company}</span>
              {matchEval && (
                <span className="mvp-badge mvp-badge-ahead">
                  {matchEval.matchScore}/100 · {matchEval.matchCategory}
                </span>
              )}
              <span className={`mvp-badge mvp-badge-${job.eligibilityResult}`}>
                {job.eligibilityResult}
              </span>
              <span className={`mvp-badge mvp-badge-ver-${job.verificationLevel}`}>
                {job.verificationLevel}
              </span>
              {job.activeStatus && job.activeStatus !== 'Active' && (
                <span className={`mvp-badge mvp-badge-${job.activeStatus === 'Closed' || job.activeStatus === 'Expired' || job.activeStatus === 'Source error' ? 'not_eligible' : job.activeStatus === 'Closing soon' ? 'warn' : 'neutral'}`}>
                  {job.activeStatus}
                </span>
              )}
              {stale && <span className="mvp-badge mvp-badge-warn">stale (&gt;7d)</span>}
            </div>

            {/* Line 2: Key Decision Metadata */}
            <div className="mvp-muted-note" style={{ marginTop: '6px', fontSize: '12.5px' }}>
              <strong>{job.location || 'Location unknown'}</strong> ({job.workMode || 'unknown'}) ·{' '}
              Pay: <strong>{payText}</strong> ·{' '}
              Lane: <strong>{job.roleFitResult || 'Other'}</strong> ·{' '}
              Checked: {(job.last_checked_date || job.lastChecked || 'Unknown').slice(0, 10)}
              {job.matchedJdText && (
                <>
                  {' '}· Match: <mark className="mvp-jd-match">{job.matchedJdText}</mark>
                </>
              )}
            </div>

            {/* Line 3: Compact Provenance & Match Summary */}
            <div className="mvp-muted-note" style={{ marginTop: '6px', fontSize: '12px' }} data-testid={`job-sources-${job.id}`}>
              <strong>Found on:</strong>{' '}
              {(Array.isArray(job.sources) && job.sources.length > 0
                ? job.sources
                : [{ id: 'fallback', provider: job.sourceType === 'ats_public' ? 'company_careers' : 'user_added', sourceUrl: job.officialApplicationUrl, sourceClass: job.sourceType === 'ats_public' ? 'employer_ats' : 'user_provided', sourceStatus: job.verificationLevel === 'unverified' ? 'unverified' : 'verified' }]
              ).map((src, sIdx) => (
                <span key={src.id || sIdx} style={{ marginRight: '8px' }}>
                  <span className="mvp-badge mvp-badge-neutral">{formatFoundOnLabel(src)}</span>
                  {src.sourceUrl && (
                    <>
                      {' '}
                      <a href={src.sourceUrl} target="_blank" rel="noreferrer" style={{ fontSize: '11.5px' }}>
                        Source ↗
                      </a>
                    </>
                  )}
                </span>
              ))}
            </div>

            {matchEval && (
              <div className="mvp-muted-note" style={{ marginTop: '4px', fontSize: '11.5px' }} data-testid={`job-match-summary-${job.id}`}>
                Match Score: <strong>{matchEval.matchScore}/100</strong> ({matchEval.recommendation})
                {matchEval.matchedSkills.length > 0 ? ` · Matched: ${matchEval.matchedSkills.slice(0, 5).join(', ')}` : ''}
                {matchEval.missingSkills.length > 0 ? ` · Missing: ${matchEval.missingSkills.slice(0, 4).join(', ')}` : ''}
              </div>
            )}

            {job.duplicateReviewStatus === 'possible_duplicate' && (
              <div className="mvp-banner mvp-banner-warn" style={{ marginTop: '8px', padding: '6px 10px' }}>
                <span style={{ fontSize: '12px' }}>
                  Possible duplicate of {job.possibleDuplicateOf} ({Math.round((job.possibleDuplicateSimilarity || 0) * 100)}%). Review before applying.
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() =>
                    mutateState((draft) => {
                      const target = draft.jobs.find((x) => x.id === job.id);
                      if (target) target.duplicateReviewStatus = 'confirmed_distinct';
                    })
                  }
                >
                  Confirm Distinct
                </button>
              </div>
            )}
          </div>

          {/* Focused Primary Card Actions */}
          <div className="mvp-job-actions">
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                setInspectedJobId(job.id);
                setDrawerTab('fit');
              }}
              data-testid={`job-inspect-${job.id}`}
            >
              Inspect &amp; AI
            </button>
            {job.officialApplicationUrl && (
              <a
                className="btn btn-ghost btn-xs"
                href={job.officialApplicationUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setPendingApplyTarget({ job })}
                data-testid={`job-open-url-${job.id}`}
              >
                Open URL
              </a>
            )}
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => handlePromoteToApplication(job)}
            >
              Save to Applications
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={aiBusyJobId === job.id}
              onClick={async () => {
                setAiBusyJobId(job.id);
                const res = await generateDraftsWithLocalAi(
                  { ...job, jobDescription: jdText },
                  { cvProfile, projects: state.projects || [] }
                );
                setAiDraftsByJobId((prev) => ({ ...prev, [job.id]: res }));
                setAiBusyJobId(null);
              }}
              data-testid={`job-ai-draft-${job.id}`}
            >
              {aiBusyJobId === job.id ? 'Drafting...' : 'Draft CV / Cover Letter'}
            </button>
            {jdText && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() =>
                  setExpandedJdIds((prev) => ({ ...prev, [job.id]: !prev[job.id] }))
                }
              >
                {expanded ? 'Hide JD' : 'View JD'}
              </button>
            )}
          </div>
        </div>

        {aiDrafts && (
          <div className="mvp-elig-box" style={{ marginTop: '10px' }} data-testid={`job-ai-draft-panel-${job.id}`}>
            <div className="card-header-row">
              <strong>
                Application Drafts ({aiDrafts.mode === 'ollama' ? 'Local Ollama' : 'Deterministic Draft'}) — Review Before Sending
              </strong>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setAiDraftsByJobId((p) => { const n = { ...p }; delete n[job.id]; return n; })}
              >
                Close
              </button>
            </div>
            <ul className="mvp-task-list" style={{ marginTop: '6px' }}>
              {(aiDrafts.drafts?.cvFocusBullets || []).map((b, i) => (
                <li key={i} style={{ fontSize: '12px' }}>{b}</li>
              ))}
            </ul>
            <pre className="mvp-jd-preview" style={{ marginTop: '6px' }}>
              {aiDrafts.drafts?.coverLetterDraft || ''}
            </pre>
          </div>
        )}

        {expanded && jdText && (
          <pre className="mvp-jd-preview" style={{ marginTop: '10px' }}>{jdText}</pre>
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
              Default: full-time roles · Last refresh:{' '}
              <strong>{state.meta?.lastJobRefreshAt ? state.meta.lastJobRefreshAt.slice(0, 16).replace('T', ' ') : 'Never'}</strong>
              {feedStale && ' (>24h old)'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleScanForJobs}
              disabled={scanningJobs || refreshingFeed}
              data-testid="scan-jobs-btn"
            >
              {scanningJobs ? 'Scanning Sources...' : 'Scan for Jobs'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowAddForm(!showAddForm)}
            >
              {showAddForm ? 'Close Capture Form' : '+ Add Job'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setShowAlertImporter(!showAlertImporter)}
              data-testid="toggle-alert-importer-btn"
            >
              {showAlertImporter ? 'Close Alert Import' : 'Import Alert Emails'}
            </button>
            {onReloadFeed && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={onReloadFeed} disabled={refreshingFeed}>
                Reload Feed Artifact
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setShowFeedTools((p) => !p)}
              aria-expanded={showFeedTools}
            >
              Feed &amp; Sync {showFeedTools ? '▴' : '▾'}
            </button>
          </div>
        </div>

        {showFeedTools && (
          <div className="mvp-pill-row" style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
            <a
              className="btn btn-ghost btn-xs"
              href={ACTIONS_FETCH_URL}
              target="_blank"
              rel="noreferrer"
              title="Opens GitHub Actions workflow page (no token stored in frontend)"
            >
              Refresh (Actions)
            </a>
            {onRunLiveRefresh && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={onRunLiveRefresh} disabled={refreshingFeed}>
                {refreshingFeed ? 'Refreshing...' : 'Refresh Now (Live ATS)'}
              </button>
            )}
            {onReevaluateJobs && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={onReevaluateJobs}>
                Re-evaluate Eligibility
              </button>
            )}
          </div>
        )}

        {/* Quick-Capture Presets */}
        <div className="mvp-pill-row" style={{ marginTop: '10px' }} aria-label="Quick capture by job board">
          <span className="mvp-muted-note" style={{ fontSize: '12px' }}>Quick capture:</span>
          {[
            { id: 'linkedin', label: '+ LinkedIn' },
            { id: 'naukri', label: '+ Naukri' },
            { id: 'glassdoor', label: '+ Glassdoor' },
            { id: 'internshala', label: '+ Internshala' },
            { id: 'unstop', label: '+ Unstop' },
            { id: 'reddit', label: '+ Reddit' }
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                setDraftJob({
                  ...emptyDraft,
                  provider: preset.id,
                  source: PROVIDER_LABELS[preset.id] || preset.id,
                  sourceType: 'manual_only'
                });
                setShowAddForm(true);
              }}
              data-testid={`quick-capture-${preset.id}`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="ui-tabs" style={{ marginTop: '12px' }} role="tablist" aria-label="Jobs sections">
          <button
            type="button"
            className={`ui-tab ${subTab === 'jobs' ? 'active' : ''}`}
            onClick={() => setSubTab('jobs')}
          >
            Jobs ({(state.jobs || []).length})
          </button>
          <button
            type="button"
            className={`ui-tab ${subTab === 'top10' ? 'active' : ''}`}
            onClick={() => setSubTab('top10')}
          >
            Top 10 Today
          </button>
          <button
            type="button"
            className={`ui-tab ${subTab === 'health' ? 'active' : ''}`}
            onClick={() => setSubTab('health')}
          >
            Source Health ({(sourceHealth.sources || []).length})
          </button>
          <button
            type="button"
            className={`ui-tab ${subTab === 'linkedin' ? 'active' : ''}`}
            onClick={() => setSubTab('linkedin')}
          >
            LinkedIn Shortcuts
          </button>
          <button
            type="button"
            className={`ui-tab ${subTab === 'companies' ? 'active' : ''}`}
            onClick={() => setSubTab('companies')}
          >
            Company Seed ({(state.companies || []).length})
          </button>
        </div>
      </div>

      {scanReport && (
        <div className="card" data-testid="scan-report-drawer">
          <div className="card-header-row">
            <strong>
              Scan Complete ({scanReport.scannedAt.slice(0, 16).replace('T', ' ')}) — {scanReport.retrievedTotal} retrieved · +{scanReport.newCount} new · {scanReport.duplicatesLinked} duplicates merged
            </strong>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setScanReport(null)}>
              Dismiss
            </button>
          </div>
          {scanReport.sourceReports?.length > 0 && (
            <div className="mvp-muted-note" style={{ marginTop: '6px', fontSize: '11px' }}>
              {scanReport.sourceReports
                .slice(0, 10)
                .map((sr) => `${sr.sourceName}: ${sr.operationalStatus} (${sr.filteredCount ?? sr.retrievedCount ?? 0})`)
                .join(' · ')}
            </div>
          )}
        </div>
      )}

      {showAlertImporter && (
        <form className="card" onSubmit={handleImportJobAlerts} data-testid="alert-import-panel">
          <h3>Import Job-Alert Emails (LinkedIn, Naukri, Instahyre, Wellfound, Hirist)</h3>
          <p className="mvp-muted-note">
            Paste one or more alert blocks separated by a blank line. We extract title, company, city, salary, and link with exact source provenance without scraping login-gated accounts.
          </p>
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
            <select value={alertProvider} onChange={(e) => setAlertProvider(e.target.value)}>
              <option value="auto">Auto-detect portal</option>
              <option value="linkedin">LinkedIn Alert</option>
              <option value="naukri">Naukri Alert</option>
              <option value="instahyre">Instahyre Alert</option>
              <option value="wellfound">Wellfound Alert</option>
              <option value="hirist">Hirist.tech Alert</option>
            </select>
            <button type="submit" className="btn btn-primary btn-xs" data-testid="alert-import-submit-btn">
              Parse &amp; Import Alerts
            </button>
          </div>
          <textarea
            rows={4}
            style={{ width: '100%', marginTop: '8px' }}
            value={alertImportText}
            onChange={(e) => setAlertImportText(e.target.value)}
            placeholder={'Junior Data Scientist at Example AI - Bengaluru · 8-12 LPA\nhttps://www.naukri.com/job-listings-123\n\nData Analyst at Sample Corp - Hyderabad\nhttps://www.instahyre.com/job-456'}
            data-testid="alert-import-textarea"
          />
        </form>
      )}

      {showAddForm && (
        <form onSubmit={handleCreateJob} className="card mvp-capture-form" data-testid="manual-job-form">
          <div className="card-header-row" style={{ marginBottom: '8px' }}>
            <div>
              <h3 style={{ margin: 0 }}>Job Intake &amp; Deterministic Parser</h3>
              <p className="mvp-muted-note">
                Capture via public URL, pasted JD text, or manual entry. Raw text and original URL are preserved alongside editable fields.
              </p>
            </div>
            <div className="mvp-pill-row">
              <button
                type="button"
                className={`btn btn-xs ${intakePath === 'url' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setIntakePath('url')}
                data-testid="intake-tab-url"
              >
                1. Paste URL
              </button>
              <button
                type="button"
                className={`btn btn-xs ${intakePath === 'paste' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setIntakePath('paste')}
                data-testid="intake-tab-paste"
              >
                2. Paste JD
              </button>
              <button
                type="button"
                className={`btn btn-xs ${intakePath === 'manual' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setIntakePath('manual')}
                data-testid="intake-tab-manual"
              >
                3. Manual / Review
              </button>
            </div>
          </div>

          {urlFallbackMsg && (
            <div style={{ marginBottom: '10px' }}>
              <StateBanner
                tone="warn"
                title="URL Fetch Fallback"
                message={urlFallbackMsg}
                onDismiss={() => setUrlFallbackMsg('')}
                testId="url-fallback-banner"
              />
            </div>
          )}

          {fetchingUrl && (
            <div style={{ marginBottom: '10px' }}>
              <LoadingState label="Fetching public job URL..." detail="Checking public endpoint with timeout and safety guards." />
            </div>
          )}

          {parseConfidence && (
            <div className="mvp-muted-note" style={{ marginBottom: '8px' }}>
              Parser confidence: <strong>{parseConfidence}</strong> — review and edit any extracted field below before saving.
            </div>
          )}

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
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  name="url"
                  type="url"
                  style={{ flex: 1 }}
                  value={draftJob.url}
                  onChange={(e) => setDraftJob({ ...draftJob, url: e.target.value })}
                  placeholder="https://..."
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={handleFetchUrl}
                  disabled={fetchingUrl}
                  data-testid="fetch-job-url-btn"
                >
                  Fetch URL
                </button>
              </div>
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
              <span>Location (missing = unknown)</span>
              <input
                name="location"
                value={draftJob.location}
                onChange={(e) => setDraftJob({ ...draftJob, location: e.target.value })}
                placeholder="e.g. Bengaluru or unknown"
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
              <span>Salary Confidence</span>
              <select
                name="salaryStatus"
                value={draftJob.salaryStatus}
                onChange={(e) => setDraftJob({ ...draftJob, salaryStatus: e.target.value })}
              >
                {SALARY_CONFIDENCE_LABELS.map((lbl) => (
                  <option key={lbl} value={lbl}>{lbl}</option>
                ))}
                <option value="disclosed">disclosed</option>
                <option value="unknown">unknown</option>
              </select>
            </label>
            {draftJob.salaryStatus !== 'undisclosed' && draftJob.salaryStatus !== 'unknown' && (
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
              <span>Found On (Source Provider)</span>
              <select
                name="provider"
                value={draftJob.provider}
                onChange={(e) => {
                  const p = e.target.value;
                  setDraftJob({
                    ...draftJob,
                    provider: p,
                    source: PROVIDER_LABELS[p] || 'Manual Capture'
                  });
                }}
                data-testid="job-provider-select"
              >
                <option value="linkedin">LinkedIn (Manual capture)</option>
                <option value="naukri">Naukri (Manual capture)</option>
                <option value="glassdoor">Glassdoor (Manual capture)</option>
                <option value="internshala">Internshala (Manual capture)</option>
                <option value="unstop">Unstop (Manual capture)</option>
                <option value="reddit">Reddit post (Manual capture)</option>
                <option value="company_careers">Company Careers Page</option>
                <option value="referral">Referral / Recruiter</option>
                <option value="user_added">User-added</option>
                <option value="other">Other</option>
              </select>
            </label>
            {draftJob.provider === 'reddit' && (
              <label className="mvp-field">
                <span>Subreddit</span>
                <input
                  name="subreddit"
                  value={draftJob.subreddit}
                  onChange={(e) => setDraftJob({ ...draftJob, subreddit: e.target.value })}
                  placeholder="e.g. r/developersIndia"
                  data-testid="job-subreddit-input"
                />
              </label>
            )}
            <label className="mvp-field">
              <span>Source Listing URL (if different from Apply URL)</span>
              <input
                name="sourceUrl"
                type="url"
                value={draftJob.sourceUrl}
                onChange={(e) => setDraftJob({ ...draftJob, sourceUrl: e.target.value })}
                placeholder="https://www.linkedin.com/jobs/view/..."
                data-testid="job-source-url-input"
              />
            </label>
            <label className="mvp-field">
              <span>Source Label</span>
              <input
                name="source"
                value={draftJob.source}
                onChange={(e) => setDraftJob({ ...draftJob, source: e.target.value })}
                placeholder="LinkedIn post / Official careers"
              />
            </label>
            <label className="mvp-field">
              <span>Extracted Skills (comma-separated)</span>
              <input
                name="skillsText"
                value={draftJob.skillsText}
                onChange={(e) => setDraftJob({ ...draftJob, skillsText: e.target.value })}
                placeholder="e.g. Python, SQL"
              />
            </label>
            <label className="mvp-field">
              <span>Experience / Batch Wording</span>
              <input
                name="requiredExperience"
                value={draftJob.requiredExperience}
                onChange={(e) => setDraftJob({ ...draftJob, requiredExperience: e.target.value })}
                placeholder="e.g. 0-1 years / 2027 batch"
              />
            </label>
          </div>

          <label className="mvp-field" style={{ marginTop: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span>Full Job Description (Raw Text Preserved)</span>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={handleParsePastedJd}
                data-testid="parse-jd-btn"
              >
                Auto-Parse JD Fields
              </button>
            </div>
            <textarea
              name="description"
              rows={5}
              value={draftJob.description}
              onChange={(e) => setDraftJob({ ...draftJob, description: e.target.value })}
              placeholder="Paste the full JD text to auto-parse fields and classify eligibility..."
            />
          </label>

          <div className="mvp-elig-box" style={{ marginTop: '8px' }} data-testid="live-eligibility-preview">
            <strong>Live Eligibility Preview:</strong>{' '}
            <span className={`mvp-badge mvp-badge-${liveEligibility.label}`}>{liveEligibility.label}</span>{' '}
            <span>({liveEligibility.displayLabel})</span> — {liveEligibility.explanation}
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

      {subTab === 'top10' && (
        <Top10JobsPanel
          state={state}
          mutateState={mutateState}
          addToast={addToast}
          onNavigate={onNavigate}
          onPromoteToApplication={handlePromoteToApplication}
        />
      )}

      {subTab === 'jobs' && (
        <>
          <Top10JobsPanel
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onNavigate={onNavigate}
            onPromoteToApplication={handlePromoteToApplication}
            compact
          />

          <div className="card">
            <div className="mvp-pill-row" role="tablist" aria-label="Employment type filter">
              {EMPLOYMENT_TYPES.map((t) => {
                const count = (state.jobs || []).filter((j) => (j.employmentType || 'full_time') === t.id).length;
                return (
                  <button
                    key={t.id}
                    type="button"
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
              <select value={matchCategoryFilter} onChange={(e) => setMatchCategoryFilter(e.target.value)} aria-label="Filter by AI Match Category">
                <option value="all">All Match Tiers</option>
                {MATCH_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} aria-label="Filter by City">
                <option value="all">All Cities</option>
                {['Bengaluru', 'Hyderabad', 'Pune', 'Mumbai', 'Gurugram', 'Noida', 'Chennai', 'Kolkata'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                <option value="remote">Remote</option>
              </select>
              <select value={laneFilter} onChange={(e) => setLaneFilter(e.target.value)}>
                <option value="all">All Role Lanes</option>
                {ROLE_LANES.map((lane) => (
                  <option key={lane} value={lane}>{lane}</option>
                ))}
                <option value="Other">Other</option>
              </select>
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
              <div className="mvp-filters-row" style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                <select value={eligibilityFilter} onChange={(e) => setEligibilityFilter(e.target.value)}>
                  <option value="all">All Eligibility</option>
                  <option value="eligible">{PRD_ELIGIBILITY_LABELS.eligible}</option>
                  <option value="likely_eligible">{PRD_ELIGIBILITY_LABELS.likely_eligible}</option>
                  <option value="internship_ppo_verified">{PRD_ELIGIBILITY_LABELS.internship_ppo_verified}</option>
                  <option value="internship_ppo_unclear">{PRD_ELIGIBILITY_LABELS.internship_ppo_unclear}</option>
                  <option value="unclear">{PRD_ELIGIBILITY_LABELS.unclear}</option>
                  <option value="not_eligible">{PRD_ELIGIBILITY_LABELS.not_eligible}</option>
                  <option value="senior">{PRD_ELIGIBILITY_LABELS.senior}</option>
                </select>
                <select value={verificationFilter} onChange={(e) => setVerificationFilter(e.target.value)}>
                  <option value="all">All Verification</option>
                  <option value="manually_confirmed">Manually Confirmed</option>
                  <option value="link_checked">Link Checked</option>
                  <option value="auto_verified">Auto Verified</option>
                  <option value="unverified">Unverified</option>
                </select>
                <select value={salaryFilter} onChange={(e) => setSalaryFilter(e.target.value)}>
                  <option value="all">All Salary Confidence</option>
                  {SALARY_CONFIDENCE_LABELS.map((lbl) => (
                    <option key={lbl} value={lbl}>{lbl}</option>
                  ))}
                  <option value="disclosed">disclosed</option>
                  <option value="unknown">unknown</option>
                </select>
              </div>
            )}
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
                    {showIneligible ? 'Hide' : 'Show'} Senior / Not Eligible Jobs ({ineligibleJobs.length})
                  </button>
                  <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
                    Senior and ineligible roles are excluded from the recommended entry-level feed and kept here for audit/history.
                  </p>
                  {showIneligible && (
                    <div className="mvp-stack" style={{ marginTop: '12px' }}>
                      {ineligibleJobs.map(renderJobCard)}
                    </div>
                  )}
                </div>
              )}

              {closedJobs.length > 0 && (
                <div className="card" style={{ marginTop: '12px' }} data-testid="closed-jobs-drawer">
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowClosedHistory(!showClosedHistory)}
                    aria-expanded={showClosedHistory}
                  >
                    {showClosedHistory ? 'Hide' : 'Show'} Closed / Expired History ({closedJobs.length})
                  </button>
                  <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
                    Closed and expired postings are retained in history and never silently deleted.
                  </p>
                  {showClosedHistory && (
                    <div className="mvp-stack" style={{ marginTop: '12px' }}>
                      {closedJobs.map(renderJobCard)}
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
            Last feed run: <strong>{sourceHealth.updatedAt || 'Never'}</strong> · Target schedule: <strong>7:00 AM IST daily</strong> (GitHub Actions `30 1 * * *` → `public/data/jobs_feed.json`). Reload Feed Artifact merges the latest saved read-only JSON without storing any token in the browser.
          </p>
          {latestRefreshRun && (
            <div className="mvp-elig-box" style={{ marginTop: '10px' }} data-testid="refresh-report-card">
              <strong>Latest Merge Report ({latestRefreshRun.trigger} · {latestRefreshRun.overallStatus}):</strong>{' '}
              New: <strong>{latestRefreshRun.counts.new}</strong> · Updated:{' '}
              <strong>{latestRefreshRun.counts.updated}</strong> · Confirmed active:{' '}
              <strong>{latestRefreshRun.counts.confirmedActive}</strong> · Closed/Expired:{' '}
              <strong>{latestRefreshRun.counts.closedOrExpired}</strong> · Duplicates linked:{' '}
              <strong>{latestRefreshRun.counts.duplicatesLinked}</strong> · Senior/Ineligible:{' '}
              <strong>{latestRefreshRun.counts.ineligibleFiltered}</strong> · Failed sources:{' '}
              <strong>{latestRefreshRun.counts.failedSources}</strong>
            </div>
          )}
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
                  <th>Locations</th>
                  <th>ATS</th>
                  <th>Status</th>
                  <th>Last Tested</th>
                  <th>Official Careers URL</th>
                </tr>
              </thead>
              <tbody>
                {(state.companies || []).map((co) => (
                  <tr key={co.id}>
                    <td><strong>{co.company_name || co.name}</strong></td>
                    <td>{(co.primary_locations || co.cities || co.role_lanes || []).join(', ')}</td>
                    <td>{co.ats_provider || co.ats_type}</td>
                    <td>
                      <span className={`mvp-badge mvp-badge-${(co.source_status || co.test_status) === 'verified_active' ? 'likely_eligible' : (co.source_status || co.test_status) === 'failed' ? 'not_eligible' : 'unclear'}`}>
                        {co.source_status || co.test_status || 'unverified'}
                      </span>
                    </td>
                    <td>{co.last_tested_date || co.last_verified || 'Never'}</td>
                    <td>
                      <input
                        placeholder="Paste verified official careers URL..."
                        value={co.official_careers_url || ''}
                        onChange={(e) =>
                          mutateState((draft) => {
                            const target = draft.companies.find((x) => x.id === co.id);
                            if (target) {
                              const nextUrl = e.target.value.trim() || null;
                              target.official_careers_url = nextUrl;
                              target.careers_url = nextUrl;
                              const d = nextUrl ? new Date().toISOString().slice(0, 10) : null;
                              target.last_verified = d;
                              target.last_tested_date = d;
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

      <SlideOverDrawer
        open={Boolean(inspectedJob)}
        onClose={() => setInspectedJobId(null)}
        title={inspectedJob ? `${inspectedJob.title} — ${inspectedJob.company}` : 'Job Intelligence'}
        subtitle={inspectedJob ? `${inspectedJob.location || 'Location unknown'} · ${inspectedJob.employmentType || 'full_time'}` : ''}
        width="560px"
        testId="job-detail-drawer"
      >
        {inspectedJob && (() => {
          const jdText = readJobDescription(inspectedJob);
          const matchEval = jobMatchMap.get(inspectedJob.id);
          const aiEval = aiEvalByJobId[inspectedJob.id];
          const aiDrafts = aiDraftsByJobId[inspectedJob.id];
          const recruiterCtcMsg =
            'Thank you for sharing this opportunity. Could you please confirm the expected CTC range and whether the position is open to 2027 graduates?';
          const unclearEligMsg = `Hi [Name], I am a final-year B.Tech Electronics and Computer Science student graduating in 2027. I noticed the ${inspectedJob.title} opening at ${inspectedJob.company}. The job description mentions ${inspectedJob.matchedJdText || '[exact eligibility wording]'}. Could you please confirm whether 2027 graduates are eligible to apply and whether joining can be after graduation? Thank you.`;

          return (
            <div className="mvp-stack">
              <div className="ui-tabs" role="tablist">
                <button type="button" className={`ui-tab ${drawerTab === 'fit' ? 'active' : ''}`} onClick={() => setDrawerTab('fit')}>
                  Fit &amp; Provenance
                </button>
                <button type="button" className={`ui-tab ${drawerTab === 'ai' ? 'active' : ''}`} onClick={() => setDrawerTab('ai')}>
                  Local AI &amp; Drafts
                </button>
                <button type="button" className={`ui-tab ${drawerTab === 'prep' ? 'active' : ''}`} onClick={() => setDrawerTab('prep')}>
                  Prep, Salary &amp; JD
                </button>
              </div>

              {drawerTab === 'fit' && (
                <div className="mvp-stack">
                  <div className="mvp-elig-box">
                    <div>
                      <strong>Eligibility ({PRD_ELIGIBILITY_LABELS[inspectedJob.eligibilityResult] || inspectedJob.eligibilityResult}):</strong>{' '}
                      {inspectedJob.eligibilityExplanation}
                    </div>
                    {inspectedJob.matchedJdText && (
                      <div style={{ marginTop: '4px' }}>
                        <strong>Matched JD:</strong> <mark className="mvp-jd-match">{inspectedJob.matchedJdText}</mark>
                      </div>
                    )}
                    {inspectedJob.conflictingText && (
                      <div className="mvp-muted-note"><strong>Conflict:</strong> {inspectedJob.conflictingText}</div>
                    )}
                    {Array.isArray(inspectedJob.humanConfirmations) && inspectedJob.humanConfirmations.length > 0 && (
                      <div className="mvp-muted-note"><strong>Needs confirmation:</strong> {inspectedJob.humanConfirmations.join(' · ')}</div>
                    )}
                  </div>

                  {matchEval && (
                    <div className="card" style={{ padding: '12px' }}>
                      <strong>Match Score: {matchEval.matchScore}/100 ({matchEval.matchCategory})</strong>
                      <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                        Role {matchEval.breakdown.roleRelevance}/25 · Skills {matchEval.breakdown.skillsMatch}/25 ·
                        Elig {matchEval.breakdown.fresherEligibility}/20 · Loc {matchEval.breakdown.locationFit}/10 ·
                        Sal {matchEval.breakdown.salaryFit}/10 · Proj {matchEval.breakdown.projectRelevance}/10
                      </div>
                    </div>
                  )}

                  <div className="mvp-elig-box">
                    <strong>Sources &amp; Official Apply URL</strong>
                    {inspectedJob.officialApplicationUrl && (
                      <div style={{ marginTop: '4px', fontSize: '12px', wordBreak: 'break-all' }}>
                        <strong>Apply at:</strong>{' '}
                        <a href={inspectedJob.officialApplicationUrl} target="_blank" rel="noreferrer">
                          {inspectedJob.officialApplicationUrl}
                        </a>
                      </div>
                    )}
                    <div className="mvp-pill-row" style={{ marginTop: '8px' }}>
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleUpdateVerification(inspectedJob.id, 'link_checked')}>
                        Mark Link Checked
                      </button>
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleUpdateVerification(inspectedJob.id, 'manually_confirmed')}>
                        Confirm Apply Page
                      </button>
                      <button type="button" className="btn btn-primary btn-xs" onClick={() => handlePromoteToApplication(inspectedJob)}>
                        Save to Applications
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {drawerTab === 'ai' && (
                <div className="mvp-stack">
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      disabled={aiBusyJobId === inspectedJob.id}
                      onClick={async () => {
                        setAiBusyJobId(inspectedJob.id);
                        const res = await evaluateJobWithLocalAi(
                          { ...inspectedJob, jobDescription: jdText },
                          { profile: searchProfile, cvProfile, projects: state.projects || [] }
                        );
                        setAiEvalByJobId((prev) => ({ ...prev, [inspectedJob.id]: res }));
                        setAiBusyJobId(null);
                      }}
                      data-testid={`job-ai-eval-${inspectedJob.id}`}
                    >
                      {aiBusyJobId === inspectedJob.id ? 'Evaluating...' : 'Run Local AI Evaluation'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      disabled={aiBusyJobId === inspectedJob.id}
                      onClick={async () => {
                        setAiBusyJobId(inspectedJob.id);
                        const res = await generateDraftsWithLocalAi(
                          { ...inspectedJob, jobDescription: jdText },
                          { cvProfile, projects: state.projects || [] }
                        );
                        setAiDraftsByJobId((prev) => ({ ...prev, [inspectedJob.id]: res }));
                        setAiBusyJobId(null);
                      }}
                    >
                      Generate CV / Cover Letter
                    </button>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText(recruiterCtcMsg, 'Recruiter CTC question')}>
                      Copy CTC Question
                    </button>
                    {inspectedJob.eligibilityResult === 'unclear' && (
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText(unclearEligMsg, 'Eligibility message')}>
                        Copy Eligibility Question
                      </button>
                    )}
                  </div>

                  {aiEval && (
                    <div className="mvp-elig-box" data-testid={`job-ai-eval-panel-${inspectedJob.id}`}>
                      <strong>{aiEval.mode === 'ollama' ? 'Local Ollama (qwen3.5:4b)' : 'Deterministic JS Fallback'}</strong>
                      {aiEval.warning && <div className="mvp-muted-note" style={{ color: 'var(--amber)' }}>{aiEval.warning}</div>}
                      <ul className="mvp-task-list" style={{ marginTop: '6px' }}>
                        {(aiEval.aiInsights?.whyMatches || aiEval.evaluation?.reasons || []).map((r, i) => (
                          <li key={i} style={{ fontSize: '12px' }}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {aiDrafts && (
                    <div className="mvp-elig-box">
                      <strong>Drafts ({aiDrafts.mode === 'ollama' ? 'Local Ollama' : 'Deterministic Fallback'})</strong>
                      <pre className="mvp-jd-preview" style={{ marginTop: '6px' }}>{aiDrafts.drafts?.coverLetterDraft || ''}</pre>
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'prep' && (
                <div className="mvp-stack">
                  <RolePrepPanel job={inspectedJob} curriculumLinks={state.curriculumLinks || []} onNavigate={onNavigate} />
                  <div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setBenchmarkJobId(benchmarkJobId === inspectedJob.id ? null : inspectedJob.id)}
                    >
                      {inspectedJob.benchmarkNote ? 'Edit Benchmark Note' : '+ Add External Benchmark Note'}
                    </button>
                    {inspectedJob.benchmarkNote && (
                      <div className="mvp-benchmark-box" style={{ marginTop: '6px' }}>
                        <strong>External Benchmark (NOT actual salary):</strong> {inspectedJob.benchmarkNote.amountRange} · {inspectedJob.benchmarkNote.source}
                      </div>
                    )}
                    {benchmarkJobId === inspectedJob.id && (
                      <form onSubmit={(e) => handleSaveBenchmark(e, inspectedJob.id)} className="mvp-inline-form" style={{ marginTop: '8px' }}>
                        <input name="amountRange" placeholder="Range (e.g. ₹9-11 LPA)" defaultValue={inspectedJob.benchmarkNote?.amountRange || ''} required />
                        <input name="role" placeholder="Role" defaultValue={inspectedJob.benchmarkNote?.role || inspectedJob.title} />
                        <input name="company" placeholder="Company" defaultValue={inspectedJob.benchmarkNote?.company || inspectedJob.company} />
                        <input name="source" placeholder="Source" defaultValue={inspectedJob.benchmarkNote?.source || ''} required />
                        <input name="sourceUrl" placeholder="Source URL" defaultValue={inspectedJob.benchmarkNote?.sourceUrl || ''} />
                        <input name="dateChecked" type="date" defaultValue={inspectedJob.benchmarkNote?.dateChecked || new Date().toISOString().slice(0, 10)} />
                        <input name="notes" placeholder="Notes" defaultValue={inspectedJob.benchmarkNote?.notes || ''} />
                        <button type="submit" className="btn btn-primary btn-xs">Save</button>
                      </form>
                    )}
                  </div>
                  {jdText ? (
                    <pre className="mvp-jd-preview">{jdText}</pre>
                  ) : (
                    <div className="mvp-muted-note">No raw JD text captured yet.</div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </SlideOverDrawer>

      <ApplyConfirmationDialog
        target={pendingApplyTarget}
        onCancel={() => setPendingApplyTarget(null)}
        onConfirm={(payload) => {
          mutateState((draft) => {
            confirmExternalSubmissionInDraft(draft, {
              job: payload.job,
              resumeVersion: payload.resumeVersion,
              referralContact: payload.referralContact,
              notes: payload.notes
            });
          });
          setPendingApplyTarget(null);
          addToast(
            `Marked "${payload.job?.title}" at ${payload.job?.company} as Applied ✓`,
            'success'
          );
        }}
      />
    </div>
  );
}
