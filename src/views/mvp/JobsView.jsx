import { useEffect, useMemo, useState } from 'react';
import { LoadingState, StateBanner } from '../../components/shared/StatePatterns';
import SlideOverDrawer from '../../components/shared/SlideOverDrawer';
import RolePrepPanel from '../../components/shared/RolePrepPanel';
import Top10JobsPanel from '../../components/shared/Top10JobsPanel';
import ApplyConfirmationDialog from '../../components/shared/ApplyConfirmationDialog';
import { confirmExternalSubmissionInDraft } from '../../domain/applicationPipeline';
import { createJob, createJobSource } from '../../domain/canonicalModel';
import { reconcileCompanyRegistry } from '../../domain/companyRegistry';
import { findDuplicateMatch, pickPreferredApplyUrl } from '../../domain/jobDeduplication';
import {
  DEFAULT_JOB_SEARCH_PROFILE,
  DEFAULT_VERIFIED_CV_SUMMARY,
  MATCH_CATEGORIES,
  evaluateJobAgainstProfile,
  parseAndNormalizeSalary
} from '../../domain/jobIntelligence';
import { mergeFeedSnapshotIntoState } from '../../domain/jobRefresh';
import { buildSocialLeadsQueue, getJobApplicationState, isSocialLeadJob } from '../../domain/jobScoring';
import {
  DEFAULT_X_SAVED_SEARCHES,
  buildXSearchUrl,
  discoverAllPermittedSources
} from '../../integrations/sources/discoverAllSources';
import { parseJobAlertEmailText } from '../../integrations/sources/emailAlerts';
import { DEFAULT_REDDIT_COMMUNITIES } from '../../integrations/sources/reddit';
import { parseRouteParamsFromHash } from '../../shell/routes';
import {
  evaluateJobWithLocalAi,
  generateDraftsWithLocalAi,
  isDeployedHttpsOrigin,
  isLocalBrowserOrigin,
  runDeployedScan,
  runLocalBridgeScan
} from '../../services/localAiBridge';
import {
  EXPERIENCE_BAND_LABELS,
  PRD_ELIGIBILITY_LABELS,
  classifyExperienceBand,
  classifyJobEligibility
} from '../../domain/jobClassifier';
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
  yc: 'Hacker News — Who is Hiring',
  company_careers: 'Company Careers Page',
  linkedin: 'LinkedIn',
  naukri: 'Naukri',
  wellfound: 'Wellfound',
  instahyre: 'Instahyre',
  startuparena: 'StartupArena.gg',
  hirist: 'Hirist.tech',
  glassdoor: 'Glassdoor',
  internshala: 'Internshala',
  unstop: 'Unstop',
  indeed: 'Indeed',
  reddit: 'Reddit post',
  x_twitter: 'X / Twitter',
  dailyfreshjobs: 'DailyFreshJobs (Instagram)',
  referral: 'Referral',
  user_added: 'User-added',
  other: 'Other'
};

const SOCIAL_PROVIDERS = new Set(['reddit', 'x_twitter', 'dailyfreshjobs']);
const DEFAULT_MAX_POSTING_AGE_DAYS = 60;

function isSeniorOrIneligibleLocal(job) {
  return (
    job?.eligibilityResult === 'likely_ineligible' ||
    job?.eligibilityResult === 'not_eligible' ||
    job?.eligibilityResult === 'senior'
  );
}

function isPostingStaleLocal(job, maxAgeDays = DEFAULT_MAX_POSTING_AGE_DAYS) {
  const raw = job?.postingDate || job?.posted_date || job?.sourcePostedAt || '';
  if (!raw) return false;
  const postedMs = new Date(raw).getTime();
  if (!Number.isFinite(postedMs)) return false;
  const ageDays = Math.floor((Date.now() - postedMs) / 86400000);
  return ageDays > maxAgeDays;
}

function isConfirmedFresherEligibleLocal(job) {
  return ['eligible', 'likely_eligible', 'internship_ppo_verified'].includes(job?.eligibilityResult);
}

function summarizeFreshnessAndEligibility(jobs = [], maxAgeDays = DEFAULT_MAX_POSTING_AGE_DAYS) {
  let fresherEligibleCount = 0;
  let needsReviewCount = 0;
  let staleExcludedCount = 0;
  let seniorExcludedCount = 0;
  for (const job of jobs) {
    const isSenior = isSeniorOrIneligibleLocal(job);
    const isStale = isPostingStaleLocal(job, maxAgeDays);
    if (isSenior) seniorExcludedCount += 1;
    if (isStale) staleExcludedCount += 1;
    if (!isSenior && !isStale) {
      if (isConfirmedFresherEligibleLocal(job)) fresherEligibleCount += 1;
      else needsReviewCount += 1;
    }
  }
  return { fresherEligibleCount, needsReviewCount, staleExcludedCount, seniorExcludedCount };
}

function formatFilterReasons(sr = {}) {
  const parts = [];
  const reasons = sr.filterReasons || {};
  if (reasons.nonRelevantLocationOrRole > 0) parts.push(`${reasons.nonRelevantLocationOrRole} non-target loc/role`);
  if (reasons.excludedNonMatch > 0) parts.push(`${reasons.excludedNonMatch} non-matching`);
  if (reasons.discussionsExcluded > 0) parts.push(`${reasons.discussionsExcluded} discussions`);
  if (reasons.staleOver60d > 0) parts.push(`${reasons.staleOver60d} stale >60d`);
  if (reasons.seniorOrIneligible > 0) parts.push(`${reasons.seniorOrIneligible} senior/inelig`);
  if (sr.error) parts.push(sr.error);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

function getSourceModeLabel(sr = {}) {
  if (sr.modeLabel) return sr.modeLabel;
  if (sr.mode === 'saved_search' || sr.operationalStatus === 'saved_search_manual') return 'Saved Search';
  if (
    sr.mode === 'manual_only' ||
    sr.operationalStatus === 'manual_or_alert_only' ||
    sr.operationalStatus === 'manual_or_url_capture'
  ) {
    return 'Manual Only';
  }
  return 'Live API';
}

const LEAD_KIND_LABELS = {
  job_post: 'Job post',
  referral: 'Referral lead',
  hiring_signal: 'Hiring signal',
  discussion: 'Discussion',
  unknown: 'Needs review'
};

function isSafeExternalUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(String(url).trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatFoundOnLabel(src = {}) {
  const base = PROVIDER_LABELS[src.provider] || src.provider || 'User-added';
  if (src.provider === 'reddit' && src.subreddit) {
    return `Reddit (${src.subreddit})`;
  }
  return base;
}

function jobMatchesSourceFilter(job, sourceFilter) {
  if (sourceFilter === 'all') return true;
  const sources = Array.isArray(job.sources) && job.sources.length > 0 ? job.sources : [];
  const providers = new Set(
    [
      job.provider,
      ...sources.map((s) => s.provider),
      ...sources.map((s) => s.atsProvider)
    ]
      .filter(Boolean)
      .map((p) => String(p).toLowerCase())
  );

  if (sourceFilter === 'ats') {
    return (
      job.sourceType === 'api_fed' ||
      job.sourceType === 'ats_public' ||
      sources.some((s) => s.sourceClass === 'employer_ats' || s.sourceType === 'ats_public' || s.sourceType === 'api_fed') ||
      ['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'company_careers'].some((p) => providers.has(p))
    );
  }
  if (sourceFilter === 'manual') {
    return providers.has('user_added') || providers.has('other') || providers.has('referral') || providers.size === 0;
  }
  return providers.has(sourceFilter);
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
  const [subTab, setSubTab] = useState('jobs'); // 'jobs' | 'top10' | 'health' | 'social' | 'companies'
  const [employmentFilter, setEmploymentFilter] = useState('full_time');
  const [search, setSearch] = useState('');
  const [laneFilter, setLaneFilter] = useState('all');
  const [eligibilityFilter, setEligibilityFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [salaryFilter, setSalaryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [workModeFilter, setWorkModeFilter] = useState('all');
  const [experienceFilter, setExperienceFilter] = useState('all');
  const [postingAgeFilter, setPostingAgeFilter] = useState('all');
  const [activeStatusFilter, setActiveStatusFilter] = useState('all');
  const [applicationStateFilter, setApplicationStateFilter] = useState('all');
  const [minimumSalaryLpa, setMinimumSalaryLpa] = useState('');
  const [includeUndisclosedSalary, setIncludeUndisclosedSalary] = useState(true);
  const [showIneligible, setShowIneligible] = useState(false);
  const [showStaleJobs, setShowStaleJobs] = useState(false);
  const [showClosedHistory, setShowClosedHistory] = useState(false);
  const [showSocialLeadsDrawer, setShowSocialLeadsDrawer] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [intakePath, setIntakePath] = useState('manual'); // 'url' | 'paste' | 'manual'
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [urlFallbackMsg, setUrlFallbackMsg] = useState('');
  const [parseConfidence, setParseConfidence] = useState('');
  const [expandedJdIds, setExpandedJdIds] = useState({});
  const [benchmarkJobId, setBenchmarkJobId] = useState(null);
  const [scanningJobs, setScanningJobs] = useState(false);
  const [scanReport, setScanReport] = useState(null);
  const [scanBreakdownExpanded, setScanBreakdownExpanded] = useState(true);
  const [scanResultTab, setScanResultTab] = useState('actionable'); // 'actionable' | 'eligible' | 'review' | 'excluded' | 'all'
  const [expandedScanJdIds, setExpandedScanJdIds] = useState({});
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

  // Portals that reject automated ATS probes remain discoverable as official manual-search links.
  const blockedCareerPortals = (state.companies || [])
    .filter((company) => company.ats_type === 'blocked_or_unverified')
    .filter((company) => company.official_careers_url || company.careers_url)
    .sort((a, b) => String(a.company_name || a.name).localeCompare(String(b.company_name || b.name)));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = parseRouteParamsFromHash(window.location.hash);
    if (params.jobId) {
      const target = (state.jobs || []).find((j) => j.id === params.jobId || j.canonical_job_id === params.jobId);
      if (target) {
        setInspectedJobId(target.id);
        setDrawerTab('fit');
      }
    }
  }, [state.jobs]);

  const redditCommunities = useMemo(() => {
    const saved = state.userPreferences?.enabledRedditCommunities;
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_REDDIT_COMMUNITIES;
  }, [state.userPreferences?.enabledRedditCommunities]);

  const socialSearches = useMemo(() => {
    const saved = state.userPreferences?.socialSearches;
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_X_SAVED_SEARCHES;
  }, [state.userPreferences?.socialSearches]);

  const includeRedditInScan = state.userPreferences?.includeRedditInScan !== false;

  const emptyDraft = {
    url: '',
    sourceUrl: '',
    provider: 'user_added',
    subreddit: '',
    sourceAuthor: '',
    sourceAccount: '',
    sourcePostedAt: '',
    leadKind: '',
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
    const provider = draftJob.provider || 'user_added';
    const isSocial = SOCIAL_PROVIDERS.has(provider);
    if (!isSocial && (!draftJob.company.trim() || !draftJob.title.trim())) {
      addToast('Company and Job title are required', 'warning');
      return;
    }
    if (isSocial && !draftJob.title.trim() && !draftJob.description.trim() && !draftJob.sourceUrl.trim()) {
      addToast('Provide a post URL, title, or caption for this social lead', 'warning');
      return;
    }

    const companyName = draftJob.company.trim() || 'Company not identified — verify lead';
    const employerIdentityStatus = draftJob.company.trim() ? 'confirmed' : 'unconfirmed';
    const jobTitle = draftJob.title.trim() || 'Social Hiring Lead (Needs Review)';

    const nowIso = new Date().toISOString();
    const evalResult = classifyJobEligibility(
      {
        title: jobTitle,
        description: draftJob.description,
        location: draftJob.location,
        employmentType: draftJob.employmentType
      },
      state.settings
    );
    const expBandInfo = classifyExperienceBand({
      requiredExperience: draftJob.requiredExperience,
      graduationEligibilityWording: draftJob.graduationEligibilityWording,
      title: jobTitle,
      description: draftJob.description
    });
    const storedJd = prepareJobDescriptionForStorage(draftJob.description, false);
    const roleLane = inferRoleLane(jobTitle, draftJob.description);
    const locationInfo = classifyLocationPriority(draftJob.location);
    const skills = draftJob.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const preferredSkills = draftJob.preferredSkillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const applyUrl = (draftJob.url || '').trim();
    const listingUrl = (draftJob.sourceUrl || (!isSocial ? applyUrl : '')).trim();
    const sourceLabel =
      draftJob.source.trim() ||
      (provider === 'reddit' && draftJob.subreddit
        ? `Reddit (${draftJob.subreddit})`
        : PROVIDER_LABELS[provider] || 'Manual Capture');

    const leadKind = isSocial
      ? draftJob.leadKind || (employerIdentityStatus === 'unconfirmed' ? 'unknown' : 'job_post')
      : null;

    const newJob = createJob({
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      company: companyName,
      title: jobTitle,
      officialApplicationUrl: applyUrl,
      canonicalJobUrl: listingUrl || applyUrl,
      sourceUrl: listingUrl || applyUrl,
      provider,
      subreddit: provider === 'reddit' ? draftJob.subreddit.trim() || 'r/developersIndia' : null,
      sourceType: draftJob.sourceType,
      sourceIdentifier: sourceLabel,
      sourceAuthor: draftJob.sourceAuthor.trim(),
      sourceAccount:
        draftJob.sourceAccount.trim() ||
        (provider === 'dailyfreshjobs' ? 'DailyFreshJobs' : provider === 'reddit' ? draftJob.subreddit.trim() : ''),
      sourcePostedAt: draftJob.sourcePostedAt ? `${draftJob.sourcePostedAt}T00:00:00Z` : null,
      leadKind,
      employerIdentityStatus: isSocial ? employerIdentityStatus : null,
      leadReviewStatus: isSocial ? 'needs_review' : null,
      experienceBand: expBandInfo.band,
      experienceEvidence: expBandInfo.evidence,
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
      postingDate: draftJob.sourcePostedAt || '',
      firstSeen: nowIso,
      lastSeen: nowIso,
      lastChecked: nowIso,
      activeStatus: isSocial ? 'Unverified' : 'New',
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
        if (job.leadReviewStatus === 'needs_review' || job.leadReviewStatus === 'unverified_lead') {
          job.leadReviewStatus = 'reviewed';
        }
        if (job.activeStatus === 'Unverified' && (level === 'manually_confirmed' || level === 'link_checked')) {
          job.activeStatus = 'Active';
        }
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

  const jobMetaMap = useMemo(() => {
    const map = new Map();
    for (const j of state.jobs || []) {
      const jd = readJobDescription(j);
      const exp = classifyExperienceBand({
        requiredExperience: j.requiredExperience,
        graduationEligibilityWording: j.graduationEligibilityWording,
        title: j.title,
        description: jd
      });
      const sal = parseAndNormalizeSalary('', j.disclosedSalaryRange);
      const appState = getJobApplicationState(j, state.applications || []);
      map.set(j.id, { jd, exp, sal, appState });
    }
    return map;
  }, [state.jobs, state.applications]);

  const clearAllFilters = () => {
    setSearch('');
    setLaneFilter('all');
    setEligibilityFilter('all');
    setVerificationFilter('all');
    setSalaryFilter('all');
    setSourceFilter('all');
    setWorkModeFilter('all');
    setExperienceFilter('all');
    setPostingAgeFilter('all');
    setActiveStatusFilter('all');
    setApplicationStateFilter('all');
    setMinimumSalaryLpa('');
    setIncludeUndisclosedSalary(true);
    setMatchCategoryFilter('all');
    setCityFilter('all');
  };

  const hasActiveExtraFilters =
    Boolean(search.trim()) ||
    laneFilter !== 'all' ||
    eligibilityFilter !== 'all' ||
    verificationFilter !== 'all' ||
    salaryFilter !== 'all' ||
    sourceFilter !== 'all' ||
    workModeFilter !== 'all' ||
    experienceFilter !== 'all' ||
    postingAgeFilter !== 'all' ||
    activeStatusFilter !== 'all' ||
    applicationStateFilter !== 'all' ||
    minimumSalaryLpa !== '' ||
    !includeUndisclosedSalary ||
    matchCategoryFilter !== 'all' ||
    cityFilter !== 'all';

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const nowMs = Date.now();
    const minLpaVal = minimumSalaryLpa !== '' && Number.isFinite(Number(minimumSalaryLpa)) ? Number(minimumSalaryLpa) : null;

    const list = (state.jobs || []).filter((j) => {
      if ((j.employmentType || 'full_time') !== employmentFilter) return false;
      if (laneFilter !== 'all' && j.roleFitResult !== laneFilter) return false;
      if (eligibilityFilter !== 'all' && j.eligibilityResult !== eligibilityFilter) return false;
      if (verificationFilter !== 'all' && j.verificationLevel !== verificationFilter) return false;
      if (salaryFilter !== 'all' && j.salaryStatus !== salaryFilter) return false;
      if (!jobMatchesSourceFilter(j, sourceFilter)) return false;
      if (workModeFilter !== 'all' && (j.workMode || 'unknown') !== workModeFilter) return false;

      const meta = jobMetaMap.get(j.id);
      if (experienceFilter !== 'all' && (meta?.exp?.band || 'unknown') !== experienceFilter) return false;

      if (postingAgeFilter !== 'all') {
        const maxDays = Number(postingAgeFilter);
        const ts = j.postingDate || j.posted_date || j.sourcePostedAt || j.discoveredDate || j.discovered_date || j.firstSeen;
        if (!ts) return false;
        const dt = new Date(ts);
        if (Number.isNaN(dt.getTime())) return false;
        const ageDays = (nowMs - dt.getTime()) / (1000 * 60 * 60 * 24);
        if (ageDays > maxDays) return false;
      }

      if (activeStatusFilter === 'all_active') {
        if (j.activeStatus === 'Closed' || j.activeStatus === 'Expired') return false;
      } else if (activeStatusFilter === 'closed_expired') {
        if (j.activeStatus !== 'Closed' && j.activeStatus !== 'Expired') return false;
      } else if (activeStatusFilter !== 'all') {
        if (j.activeStatus !== activeStatusFilter) return false;
      }

      if (applicationStateFilter !== 'all') {
        const appSt = meta?.appState?.status || 'Not applied';
        if (applicationStateFilter === 'not_applied' && (meta?.appState?.applied || appSt !== 'Not applied')) return false;
        if (applicationStateFilter === 'saved' && appSt !== 'Saved') return false;
        if (applicationStateFilter === 'applied' && (!meta?.appState?.applied || appSt === 'Rejected' || appSt === 'Withdrawn')) return false;
        if (applicationStateFilter === 'rejected_withdrawn' && appSt !== 'Rejected' && appSt !== 'Withdrawn') return false;
      }

      if (minLpaVal !== null) {
        const sal = meta?.sal;
        const isDisclosedNumeric =
          j.salaryStatus !== 'undisclosed' &&
          j.salaryStatus !== 'unknown' &&
          j.salaryStatus !== 'conflicting' &&
          sal?.disclosureStatus === 'disclosed' &&
          sal?.salaryMaxLpa !== null;
        if (!isDisclosedNumeric) {
          if (!includeUndisclosedSalary) return false;
        } else if (sal.salaryMaxLpa < minLpaVal) {
          return false;
        }
      } else if (!includeUndisclosedSalary) {
        const sal = meta?.sal;
        const isDisclosedNumeric =
          j.salaryStatus !== 'undisclosed' &&
          j.salaryStatus !== 'unknown' &&
          sal?.disclosureStatus === 'disclosed' &&
          sal?.salaryMaxLpa !== null;
        if (!isDisclosedNumeric) return false;
      }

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
        const srcText = (j.sources || [])
          .map((s) => `${s.provider || ''} ${s.subreddit || ''} ${s.sourceAuthor || ''} ${s.sourceAccount || ''}`)
          .join(' ');
        const hay = [
          j.company,
          j.title,
          j.location,
          j.notes || '',
          ...(Array.isArray(j.skills) ? j.skills : []),
          ...(Array.isArray(j.preferredSkills) ? j.preferredSkills : []),
          j.requiredExperience || '',
          j.sourceIdentifier || '',
          j.sourceAuthor || '',
          j.sourceAccount || '',
          srcText,
          meta?.jd || ''
        ]
          .join(' ')
          .toLowerCase();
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
  }, [
    state.jobs,
    employmentFilter,
    laneFilter,
    eligibilityFilter,
    verificationFilter,
    salaryFilter,
    sourceFilter,
    workModeFilter,
    experienceFilter,
    postingAgeFilter,
    activeStatusFilter,
    applicationStateFilter,
    minimumSalaryLpa,
    includeUndisclosedSalary,
    matchCategoryFilter,
    cityFilter,
    jobMatchMap,
    jobMetaMap,
    search
  ]);

  const handleScanForJobs = async () => {
    setScanningJobs(true);
    const nowIso = new Date().toISOString();
    try {
      const enabledSubs = redditCommunities.filter((c) => c.enabled !== false);
      const scanCompanies = reconcileCompanyRegistry(state.companies || []);
      const scanPayload = {
        includeAts: true,
        includeYc: true,
        includeReddit: includeRedditInScan,
        subreddits: enabledSubs
      };
      const isDeployed = isDeployedHttpsOrigin() || !isLocalBrowserOrigin();
      let scan = null;
      let scanWarning = '';

      if (isDeployed) {
        scan = await runDeployedScan(scanPayload);
        if (!scan?.ok) {
          setScanReport({
            scannedAt: nowIso,
            executionMode: 'vercel_api',
            scanError: scan?.error || 'Deployed /api/scan-jobs failed. Existing jobs preserved.',
            jobs: [],
            retrievedTotal: 0,
            duplicatesLinked: 0,
            newCount: 0,
            fresherEligibleCount: 0,
            needsReviewCount: 0,
            staleExcludedCount: 0,
            seniorExcludedCount: 0,
            sourceReports: [],
            redditSummary: null
          });
          setScanBreakdownExpanded(true);
          addToast(scan?.error || 'Deployed scan failed — existing jobs preserved.', 'error');
          return;
        }
      } else {
        scan = await runLocalBridgeScan(scanPayload);
        if (!scan?.ok) {
          if (scan?.httpError || scan?.malformedJson) {
            scanWarning = `${scan.error} Falling back to browser-safe scan (Reddit may require CORS proxy or manual search).`;
          }
          scan = await discoverAllPermittedSources({
            companies: scanCompanies,
            existingJobs: state.jobs || [],
            includeAts: true,
            includeYc: true,
            includeReddit: includeRedditInScan,
            subreddits: enabledSubs,
            settings: state.settings
          });
        }
      }

      const discoveredJobs = Array.isArray(scan?.jobs) ? scan.jobs : [];
      const normalizedSourceReports = (scan?.sourceReports || []).map((sr) => ({
        ...sr,
        modeLabel: getSourceModeLabel(sr)
      }));
      const liveReports = normalizedSourceReports.filter((sr) => getSourceModeLabel(sr) === 'Live API');
      const healthyLiveCount = liveReports.filter((sr) => sr.operationalStatus === 'healthy').length;
      const allLiveFailed = liveReports.length > 0 && healthyLiveCount === 0 && discoveredJobs.length === 0;

      if (allLiveFailed) {
        setScanReport({
          scannedAt: scan?.scannedAt || nowIso,
          executionMode: scan?.executionMode || (isDeployed ? 'vercel_api' : 'browser_fallback'),
          scanError: 'All automated sources failed during this scan. Existing job feed was preserved without overwriting.',
          scanWarning,
          jobs: [],
          retrievedTotal: scan?.retrievedTotal ?? 0,
          duplicatesLinked: 0,
          newCount: 0,
          fresherEligibleCount: 0,
          needsReviewCount: 0,
          staleExcludedCount: 0,
          seniorExcludedCount: 0,
          sourceReports: normalizedSourceReports,
          redditSummary: scan?.redditSummary || null
        });
        setScanBreakdownExpanded(true);
        addToast('All automated sources failed — previous feed preserved.', 'error');
        return;
      }

      let reportRef = null;
      mutateState((draft) => {
        draft.companies = scanCompanies;
        const merged = mergeFeedSnapshotIntoState(
          draft,
          { jobs: discoveredJobs, lastSuccessfulRefresh: scan?.scannedAt || nowIso },
          null,
          { trigger: 'ai_scanner' }
        );
        Object.assign(draft, merged.nextState);
        reportRef = merged.refreshRun;
      });

      const freshnessSummary =
        scan?.freshnessSummary || summarizeFreshnessAndEligibility(discoveredJobs, DEFAULT_MAX_POSTING_AGE_DAYS);
      const actionableCount =
        (freshnessSummary.fresherEligibleCount ?? 0) + (freshnessSummary.needsReviewCount ?? 0);

      setScanReport({
        scannedAt: scan?.scannedAt || nowIso,
        executionMode: scan?.executionMode || (isDeployed ? 'vercel_api' : scanWarning ? 'browser_fallback' : 'bridge_or_browser'),
        scanError: '',
        scanWarning,
        jobs: discoveredJobs,
        retrievedTotal: scan?.retrievedTotal ?? discoveredJobs.length,
        duplicatesLinked: scan?.duplicatesLinked ?? reportRef?.counts?.duplicatesLinked ?? 0,
        newCount: reportRef?.counts?.new ?? 0,
        fresherEligibleCount: freshnessSummary.fresherEligibleCount ?? 0,
        needsReviewCount: freshnessSummary.needsReviewCount ?? 0,
        staleExcludedCount: freshnessSummary.staleExcludedCount ?? 0,
        seniorExcludedCount: freshnessSummary.seniorExcludedCount ?? 0,
        sourceReports: normalizedSourceReports,
        redditSummary: scan?.redditSummary || null
      });
      setScanResultTab(actionableCount > 0 ? 'actionable' : 'excluded');
      setExpandedScanJdIds({});
      setScanBreakdownExpanded(true);
      addToast(
        `Scan complete: ${freshnessSummary.fresherEligibleCount ?? 0} fresher-eligible, ${freshnessSummary.needsReviewCount ?? 0} needs review (${discoveredJobs.length} total, +${reportRef?.counts?.new || 0} new) ✓`,
        'success'
      );
    } catch (err) {
      setScanReport({
        scannedAt: nowIso,
        executionMode: 'error',
        scanError: err?.message || 'Unexpected scan error. Previous feed preserved.',
        jobs: [],
        retrievedTotal: 0,
        duplicatesLinked: 0,
        newCount: 0,
        fresherEligibleCount: 0,
        needsReviewCount: 0,
        staleExcludedCount: 0,
        seniorExcludedCount: 0,
        sourceReports: [],
        redditSummary: null
      });
      setScanBreakdownExpanded(true);
      addToast(err?.message || 'Scan failed — existing feed preserved.', 'error');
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
  const isUserOwnedJob = (j) => {
    const appState = jobMetaMap.get(j.id)?.appState;
    return Boolean(
      appState?.applied ||
        j.saved ||
        (j.applicationStatus && j.applicationStatus !== 'Discovered')
    );
  };
  const ineligibleJobs = openFilteredJobs.filter((j) => isSeniorOrIneligibleLocal(j) && !isUserOwnedJob(j));
  const staleJobs = openFilteredJobs.filter(
    (j) => !isSeniorOrIneligibleLocal(j) && isPostingStaleLocal(j, DEFAULT_MAX_POSTING_AGE_DAYS) && !isUserOwnedJob(j)
  );
  const primaryJobs = openFilteredJobs.filter(
    (j) => isUserOwnedJob(j) || (!isSeniorOrIneligibleLocal(j) && !isPostingStaleLocal(j, DEFAULT_MAX_POSTING_AGE_DAYS))
  );
  const confirmedFresherJobsCount = primaryJobs.filter(isConfirmedFresherEligibleLocal).length;
  const unclearReviewJobsCount = primaryJobs.length - confirmedFresherJobsCount;
  const latestRefreshRun = (state.refreshRuns || [])[0] || null;

  const feedStale = isFeedRefreshStale(state.meta?.lastJobRefreshAt);

  const inspectedJob = useMemo(
    () => (state.jobs || []).find((j) => j.id === inspectedJobId) || null,
    [state.jobs, inspectedJobId]
  );

  const socialLeadsQueue = useMemo(() => buildSocialLeadsQueue(state.jobs || []), [state.jobs]);

  const renderJobCard = (job) => {
    const meta = jobMetaMap.get(job.id);
    const jdText = meta?.jd ?? readJobDescription(job);
    const expInfo = meta?.exp || { band: 'unknown', label: 'Unknown', evidence: '' };
    const appState = meta?.appState || { applied: false, status: 'Not applied' };
    const stale = isJobVerificationStale(job.lastChecked);
    const expanded = Boolean(expandedJdIds[job.id]);
    const matchEval = jobMatchMap.get(job.id);
    const aiDrafts = aiDraftsByJobId[job.id];
    const socialLead = isSocialLeadJob(job);
    const postedDateStr = (job.postingDate || job.posted_date || (job.sourcePostedAt ? String(job.sourcePostedAt).slice(0, 10) : '') || '').slice(0, 10);
    const discoveredDateStr = (job.discoveredDate || job.discovered_date || job.firstSeen || '').slice(0, 10);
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
                {socialLead && job.verificationLevel === 'unverified' ? 'Social lead — unverified' : job.verificationLevel}
              </span>
              {job.leadKind && (
                <span className="mvp-badge mvp-badge-warn">
                  {LEAD_KIND_LABELS[job.leadKind] || job.leadKind}
                </span>
              )}
              {appState.status && appState.status !== 'Not applied' && (
                <span className="mvp-badge mvp-badge-neutral">{appState.status}</span>
              )}
              {job.activeStatus && job.activeStatus !== 'Active' && (
                <span className={`mvp-badge mvp-badge-${job.activeStatus === 'Closed' || job.activeStatus === 'Expired' || job.activeStatus === 'Source error' ? 'not_eligible' : job.activeStatus === 'Closing soon' ? 'warn' : 'neutral'}`}>
                  {job.activeStatus}
                </span>
              )}
              {stale && <span className="mvp-badge mvp-badge-warn">stale (&gt;7d)</span>}
              {!postedDateStr && <span className="mvp-badge mvp-badge-neutral">Posting date missing</span>}
              {postedDateStr && job.postingDateReliability === 'updated_at_fallback' && (
                <span className="mvp-badge mvp-badge-neutral" title="Derived from ATS updated_at edit timestamp (publish date omitted)">
                  Date from edit timestamp
                </span>
              )}
            </div>

            {/* Line 2: Key Decision Metadata */}
            <div className="mvp-muted-note" style={{ marginTop: '6px', fontSize: '12.5px' }}>
              <strong>{job.location || 'Location unknown'}</strong> ({job.workMode || 'unknown'}) ·{' '}
              Pay: <strong>{payText}</strong> ·{' '}
              Lane: <strong>{job.roleFitResult || 'Other'}</strong> ·{' '}
              Exp: <strong>{expInfo.label}</strong>
              {expInfo.evidence ? ` (${expInfo.evidence})` : ''} ·{' '}
              {postedDateStr ? `Posted: ${postedDateStr} · ` : ''}
              {discoveredDateStr ? `Discovered: ${discoveredDateStr} · ` : ''}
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
                : [{ id: 'fallback', provider: job.sourceType === 'ats_public' ? 'company_careers' : 'user_added', sourceUrl: job.sourceUrl || job.officialApplicationUrl, sourceClass: job.sourceType === 'ats_public' ? 'employer_ats' : 'user_provided', sourceStatus: job.verificationLevel === 'unverified' ? 'unverified' : 'verified' }]
              ).map((src, sIdx) => (
                <span key={src.id || sIdx} style={{ marginRight: '8px' }}>
                  <span className="mvp-badge mvp-badge-neutral">{formatFoundOnLabel(src)}</span>
                  {(src.sourceAuthor || job.sourceAuthor) && (
                    <span style={{ marginLeft: '4px' }}>({src.sourceAuthor || job.sourceAuthor})</span>
                  )}
                  {isSafeExternalUrl(src.sourceUrl) && (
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
            {socialLead && isSafeExternalUrl(job.sourceUrl) && (
              <a
                className="btn btn-ghost btn-xs"
                href={job.sourceUrl}
                target="_blank"
                rel="noreferrer"
                data-testid={`job-open-post-${job.id}`}
              >
                Open original post ↗
              </a>
            )}
            {isSafeExternalUrl(job.officialApplicationUrl) && (
              <a
                className="btn btn-ghost btn-xs"
                href={job.officialApplicationUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setPendingApplyTarget({ job })}
                data-testid={`job-open-url-${job.id}`}
              >
                {socialLead ? 'Open employer application' : 'Open URL'}
              </a>
            )}
            {socialLead && job.verificationLevel === 'unverified' && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => handleUpdateVerification(job.id, 'manually_confirmed')}
                data-testid={`verify-lead-${job.id}`}
              >
                Verify lead
              </button>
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
            { id: 'wellfound', label: '+ Wellfound' },
            { id: 'instahyre', label: '+ Instahyre' },
            { id: 'startuparena', label: '+ StartupArena' },
            { id: 'hirist', label: '+ Hirist' },
            { id: 'glassdoor', label: '+ Glassdoor' },
            { id: 'internshala', label: '+ Internshala' },
            { id: 'unstop', label: '+ Unstop' },
            { id: 'reddit', label: '+ Reddit' },
            { id: 'x_twitter', label: '+ X / Twitter' },
            { id: 'dailyfreshjobs', label: '+ DailyFreshJobs' }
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
                  sourceAccount: preset.id === 'dailyfreshjobs' ? 'DailyFreshJobs' : '',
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
            className={`ui-tab ${subTab === 'social' || subTab === 'linkedin' ? 'active' : ''}`}
            onClick={() => setSubTab('social')}
            data-testid="tab-social-hiring"
          >
            Social Hiring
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

      {scanReport && (() => {
        const scannedJobsList = Array.isArray(scanReport.jobs) ? scanReport.jobs : [];
        const eligibleScanJobs = scannedJobsList.filter(
          (j) => isConfirmedFresherEligibleLocal(j) && !isPostingStaleLocal(j, DEFAULT_MAX_POSTING_AGE_DAYS)
        );
        const reviewScanJobs = scannedJobsList.filter(
          (j) =>
            !isSeniorOrIneligibleLocal(j) &&
            !isConfirmedFresherEligibleLocal(j) &&
            !isPostingStaleLocal(j, DEFAULT_MAX_POSTING_AGE_DAYS)
        );
        const excludedScanJobs = scannedJobsList.filter(
          (j) => isSeniorOrIneligibleLocal(j) || isPostingStaleLocal(j, DEFAULT_MAX_POSTING_AGE_DAYS)
        );
        const actionableScanJobs = [...eligibleScanJobs, ...reviewScanJobs];
        const displayedScanJobs =
          scanResultTab === 'eligible'
            ? eligibleScanJobs
            : scanResultTab === 'review'
              ? reviewScanJobs
              : scanResultTab === 'excluded'
                ? excludedScanJobs
                : scanResultTab === 'all'
                  ? scannedJobsList
                  : actionableScanJobs;

        return (
        <div className="card" data-testid="scan-report-drawer">
          <div className="card-header-row" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <strong>
                Scan Report ({scanReport.scannedAt.slice(0, 16).replace('T', ' ')}) — {scannedJobsList.length} listings discovered
              </strong>
              <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '2px' }}>
                Confirmed fresher-eligible: <strong>{scanReport.fresherEligibleCount ?? eligibleScanJobs.length}</strong> · Unclear / needs review:{' '}
                <strong>{scanReport.needsReviewCount ?? reviewScanJobs.length}</strong> · Senior/ineligible excluded:{' '}
                <strong>{scanReport.seniorExcludedCount ?? 0}</strong> · Stale (&gt;{DEFAULT_MAX_POSTING_AGE_DAYS}d) excluded:{' '}
                <strong>{scanReport.staleExcludedCount ?? 0}</strong> · Raw retrieved:{' '}
                <strong>{scanReport.retrievedTotal}</strong> · +New: <strong>{scanReport.newCount}</strong> · Duplicates merged:{' '}
                <strong>{scanReport.duplicatesLinked}</strong>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setScanBreakdownExpanded((p) => !p)}
                aria-expanded={scanBreakdownExpanded}
                data-testid="toggle-scan-breakdown-btn"
              >
                {scanBreakdownExpanded ? 'Hide source diagnostics' : `Show source diagnostics (${(scanReport.sourceReports || []).length})`}
              </button>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setScanReport(null)}>
                Dismiss
              </button>
            </div>
          </div>

          {scanReport.scanError && (
            <div className="mvp-banner mvp-banner-warn" style={{ marginTop: '10px' }} data-testid="scan-error-banner">
              <div>
                <strong>Scan failed cleanly:</strong> {scanReport.scanError}
              </div>
            </div>
          )}

          {scanReport.scanWarning && (
            <div className="mvp-muted-note" style={{ marginTop: '6px', fontSize: '12px', color: '#fbbf24' }}>
              {scanReport.scanWarning}
            </div>
          )}

          {/* SCANNED LISTINGS (PRIMARY CONTENT: TITLES, LINKS & DESCRIPTIONS) */}
          <div style={{ marginTop: '12px' }} data-testid="scan-results-section">
            <div className="mvp-pill-row" style={{ marginBottom: '10px' }}>
              <button
                type="button"
                className={`btn btn-xs ${scanResultTab === 'actionable' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setScanResultTab('actionable')}
              >
                Actionable ({actionableScanJobs.length})
              </button>
              <button
                type="button"
                className={`btn btn-xs ${scanResultTab === 'eligible' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setScanResultTab('eligible')}
              >
                Eligible ({eligibleScanJobs.length})
              </button>
              <button
                type="button"
                className={`btn btn-xs ${scanResultTab === 'review' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setScanResultTab('review')}
              >
                Needs Review ({reviewScanJobs.length})
              </button>
              <button
                type="button"
                className={`btn btn-xs ${scanResultTab === 'excluded' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setScanResultTab('excluded')}
              >
                Excluded ({excludedScanJobs.length})
              </button>
              <button
                type="button"
                className={`btn btn-xs ${scanResultTab === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setScanResultTab('all')}
              >
                All Results ({scannedJobsList.length})
              </button>
            </div>

            {displayedScanJobs.length === 0 ? (
              <div className="mvp-muted-note" style={{ fontSize: '12.5px', padding: '8px 0' }}>
                {scannedJobsList.length === 0
                  ? 'No automated listings were returned in this scan.'
                  : 'No listings in this category — switch tabs above to inspect Review, Excluded, or All Results.'}
              </div>
            ) : (
              <div className="mvp-stack" data-testid="scan-results-list">
                {displayedScanJobs.slice(0, 50).map((job) => {
                  const jdText = readJobDescription(job);
                  const isExpanded = Boolean(expandedScanJdIds[job.id]);
                  const appState = getJobApplicationState(job, state.applications || []);
                  const applyUrl = isSafeExternalUrl(job.officialApplicationUrl) ? job.officialApplicationUrl : '';
                  const postUrlCandidate = job.sourceUrl || job.canonicalJobUrl || '';
                  const postUrl = isSafeExternalUrl(postUrlCandidate) ? postUrlCandidate : '';
                  const showSeparatePostLink = Boolean(postUrl && postUrl !== applyUrl);
                  const payDisplay =
                    job.salaryStatus && job.salaryStatus !== 'undisclosed' && job.salaryStatus !== 'unknown' && job.disclosedSalaryRange
                      ? job.disclosedSalaryRange
                      : 'Salary undisclosed';
                  const sourceLabel =
                    job.provider === 'yc'
                      ? 'Hacker News — Who is Hiring'
                      : (job.sources?.[0] ? formatFoundOnLabel(job.sources[0]) : PROVIDER_LABELS[job.provider] || job.sourceIdentifier || 'Discovered source');
                  const postedDate = (job.postingDate || job.posted_date || (job.sourcePostedAt ? String(job.sourcePostedAt).slice(0, 10) : '') || '').slice(0, 10);

                  return (
                    <div key={job.id} className="mvp-elig-box" data-testid={`scan-result-card-${job.id}`}>
                      <div className="mvp-job-title-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <strong>{job.title}</strong>{' '}
                          <span className="mvp-company-pill">{job.company}</span>
                        </div>
                        <div className="mvp-pill-row">
                          <span className={`mvp-badge mvp-badge-${job.eligibilityResult}`}>
                            {job.eligibilityResult}
                          </span>
                          <span className={`mvp-badge mvp-badge-ver-${job.verificationLevel}`}>
                            {job.verificationLevel === 'unverified' ? 'Unverified lead' : job.verificationLevel}
                          </span>
                          {appState.applied && (
                            <span className="mvp-badge mvp-badge-likely_eligible">Already {appState.status}</span>
                          )}
                        </div>
                      </div>

                      <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '4px' }}>
                        <strong>{sourceLabel}</strong> · {job.location || 'Location undisclosed'} ·{' '}
                        {job.employmentType === 'internship' ? 'Internship' : 'Full-time'} · {payDisplay} · Posted:{' '}
                        {postedDate || 'Date unknown'}
                      </div>

                      <div style={{ fontSize: '12.5px', marginTop: '6px', lineHeight: 1.45, color: 'var(--text-secondary, #cbd5e1)' }}>
                        {jdText ? (
                          isExpanded || jdText.length <= 240 ? (
                            <span style={{ whiteSpace: 'pre-wrap' }}>{jdText}</span>
                          ) : (
                            <span>{jdText.slice(0, 240)}…</span>
                          )
                        ) : (
                          <span className="mvp-muted-note">Description not provided by source.</span>
                        )}
                      </div>

                      <div className="mvp-pill-row" style={{ marginTop: '8px', alignItems: 'center' }}>
                        {applyUrl && (
                          <a className="btn btn-primary btn-xs" href={applyUrl} target="_blank" rel="noreferrer">
                            {job.applicationLinkConfidence === 'extracted_external_url'
                              ? 'External link (from post) ↗'
                              : 'Open application ↗'}
                          </a>
                        )}
                        {showSeparatePostLink && (
                          <a className="btn btn-ghost btn-xs" href={postUrl} target="_blank" rel="noreferrer">
                            View original post ↗
                          </a>
                        )}
                        {!applyUrl && postUrl && !showSeparatePostLink && (
                          <a className="btn btn-ghost btn-xs" href={postUrl} target="_blank" rel="noreferrer">
                            View original listing ↗
                          </a>
                        )}
                        {!applyUrl && !postUrl && (
                          <span className="mvp-muted-note" style={{ fontSize: '11.5px' }}>Link not available</span>
                        )}
                        {jdText && jdText.length > 240 && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() =>
                              setExpandedScanJdIds((prev) => ({ ...prev, [job.id]: !prev[job.id] }))
                            }
                            data-testid={`scan-expand-jd-${job.id}`}
                          >
                            {isExpanded ? 'Collapse description' : 'Expand full description'}
                          </button>
                        )}
                        {!appState.applied && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => handlePromoteToApplication(job)}
                          >
                            + Save / Apply
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {displayedScanJobs.length > 50 && (
                  <div className="mvp-muted-note" style={{ fontSize: '12px' }}>
                    Showing first 50 of {displayedScanJobs.length} results here; all records are available in the Jobs tab below.
                  </div>
                )}
              </div>
            )}
          </div>

          {scanBreakdownExpanded && (
            <div style={{ marginTop: '14px' }} data-testid="scan-breakdown-panel">
              {scanReport.redditSummary && (
                <div className="mvp-elig-box" style={{ marginBottom: '10px', fontSize: '12px' }} data-testid="scan-reddit-summary">
                  <strong>Reddit Community Breakdown ({scanReport.redditSummary.communitiesChecked} communities):</strong>{' '}
                  {scanReport.redditSummary.retrievedPosts} social post(s) retrieved ·{' '}
                  {scanReport.redditSummary.jobLeads} job lead(s) ·{' '}
                  {scanReport.redditSummary.referralLeads} referral lead(s) ·{' '}
                  {scanReport.redditSummary.needsReview} need review ·{' '}
                  {scanReport.redditSummary.blockedCount + scanReport.redditSummary.errorCount} blocked/failed
                </div>
              )}

              {scanReport.sourceReports?.length > 0 && (
                <div className="mvp-table-wrap">
                  <table className="mvp-table" aria-label="Scan source breakdown">
                    <thead>
                      <tr>
                        <th>Source</th>
                        <th>Mode</th>
                        <th>Status</th>
                        <th>Requested</th>
                        <th>Raw retrieved</th>
                        <th>Parsed / retained</th>
                        <th>Excluded</th>
                        <th>New this scan</th>
                        <th>Duplicates</th>
                        <th>Excluded / error reasons</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scanReport.sourceReports.map((sr, idx) => {
                        const modeLabel = sr.modeLabel || getSourceModeLabel(sr);
                        const modeClass =
                          modeLabel === 'Live API'
                            ? 'mvp-badge-likely_eligible'
                            : modeLabel === 'Saved Search'
                              ? 'mvp-badge-warn'
                              : 'mvp-badge-neutral';
                        const statusClass =
                          sr.operationalStatus === 'healthy'
                            ? 'mvp-badge-likely_eligible'
                            : sr.operationalStatus === 'error' ||
                                sr.operationalStatus === 'rate_limited_or_blocked' ||
                                sr.operationalStatus === 'runner_blocked'
                              ? 'mvp-badge-likely_ineligible'
                              : 'mvp-badge-neutral';
                        return (
                          <tr key={`${sr.sourceId || sr.sourceName}-${idx}`}>
                            <td><strong>{sr.sourceName}</strong></td>
                            <td>
                              <span className={`mvp-badge ${modeClass}`}>{modeLabel}</span>
                            </td>
                            <td>
                              <span className={`mvp-badge ${statusClass}`}>{sr.operationalStatus}</span>
                            </td>
                            <td style={{ fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                              {sr.requestedAt ? sr.requestedAt.slice(11, 19) + 'Z' : '—'}
                            </td>
                            <td>{sr.rawCount ?? sr.retrievedCount ?? 0}</td>
                            <td>{sr.parsedRetainedCount ?? sr.filteredCount ?? 0}</td>
                            <td>{sr.excludedCount ?? 0}</td>
                            <td>{sr.newCount ?? 0}</td>
                            <td>{sr.duplicateCount ?? 0}</td>
                            <td style={{ fontSize: '11.5px', maxWidth: '340px' }}>{formatFilterReasons(sr)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
        );
      })()}

      {showAlertImporter && (
        <form className="card" onSubmit={handleImportJobAlerts} data-testid="alert-import-panel">
          <h3>Import Job-Alert Emails (LinkedIn, Naukri, Instahyre, Wellfound, Hirist, StartupArena)</h3>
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
              <option value="startuparena">StartupArena.gg Listing / Alert</option>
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
              <span>
                Company {SOCIAL_PROVIDERS.has(draftJob.provider) ? '(blank = Unconfirmed Lead)' : '*'}
              </span>
              <input
                name="company"
                value={draftJob.company}
                onChange={(e) => setDraftJob({ ...draftJob, company: e.target.value })}
                placeholder={SOCIAL_PROVIDERS.has(draftJob.provider) ? 'Leave blank if company unconfirmed' : 'e.g. Razorpay'}
                required={!SOCIAL_PROVIDERS.has(draftJob.provider)}
              />
            </label>
            <label className="mvp-field">
              <span>Job Title *</span>
              <input
                name="title"
                value={draftJob.title}
                onChange={(e) => setDraftJob({ ...draftJob, title: e.target.value })}
                placeholder="e.g. Data Analyst"
                required={!SOCIAL_PROVIDERS.has(draftJob.provider)}
              />
            </label>
            <label className="mvp-field">
              <span>Official Employer Application URL</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  name="url"
                  type="url"
                  style={{ flex: 1 }}
                  value={draftJob.url}
                  onChange={(e) => setDraftJob({ ...draftJob, url: e.target.value })}
                  placeholder="https://careers.company.com/... (optional for social lead)"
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
                    source: PROVIDER_LABELS[p] || 'Manual Capture',
                    sourceAccount: p === 'dailyfreshjobs' && !draftJob.sourceAccount ? 'DailyFreshJobs' : draftJob.sourceAccount
                  });
                }}
                data-testid="job-provider-select"
              >
                <option value="linkedin">LinkedIn (Manual capture)</option>
                <option value="naukri">Naukri (Manual capture)</option>
                <option value="wellfound">Wellfound (Manual / alert)</option>
                <option value="instahyre">Instahyre (Manual / alert)</option>
                <option value="startuparena">StartupArena.gg (Manual capture)</option>
                <option value="hirist">Hirist.tech (Manual / alert)</option>
                <option value="glassdoor">Glassdoor (Manual capture)</option>
                <option value="internshala">Internshala (Manual capture)</option>
                <option value="unstop">Unstop (Manual capture)</option>
                <option value="reddit">Reddit post (Manual capture)</option>
                <option value="x_twitter">X / Twitter post (Manual capture)</option>
                <option value="dailyfreshjobs">DailyFreshJobs / Instagram (Manual capture)</option>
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
              <span>Original Source Post / Listing URL (distinct from Apply URL)</span>
              <input
                name="sourceUrl"
                type="url"
                value={draftJob.sourceUrl}
                onChange={(e) => setDraftJob({ ...draftJob, sourceUrl: e.target.value })}
                placeholder="https://x.com/... or https://www.instagram.com/reel/..."
                data-testid="job-source-url-input"
              />
            </label>
            <label className="mvp-field">
              <span>Source Author / Account</span>
              <input
                name="sourceAuthor"
                value={draftJob.sourceAuthor}
                onChange={(e) => setDraftJob({ ...draftJob, sourceAuthor: e.target.value })}
                placeholder="e.g. @founder, u/poster, or DailyFreshJobs"
                data-testid="job-source-author-input"
              />
            </label>
            <label className="mvp-field">
              <span>Original Post Date (if known)</span>
              <input
                name="sourcePostedAt"
                type="date"
                value={draftJob.sourcePostedAt}
                onChange={(e) => setDraftJob({ ...draftJob, sourcePostedAt: e.target.value })}
              />
            </label>
            {SOCIAL_PROVIDERS.has(draftJob.provider) && (
              <label className="mvp-field">
                <span>Social Lead Type</span>
                <select
                  name="leadKind"
                  value={draftJob.leadKind || 'job_post'}
                  onChange={(e) => setDraftJob({ ...draftJob, leadKind: e.target.value })}
                >
                  <option value="job_post">Job Post</option>
                  <option value="referral">Referral Offer</option>
                  <option value="hiring_signal">Hiring Signal</option>
                  <option value="unknown">Needs Review</option>
                </select>
              </label>
            )}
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
                placeholder="Search company, title, skills, JD, subreddit, author..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="jobs-search-input"
              />
              <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} aria-label="Filter by Source">
                <option value="all">All Sources</option>
                <option value="ats">ATS / Company Careers</option>
                <option value="linkedin">LinkedIn</option>
                <option value="naukri">Naukri</option>
                <option value="wellfound">Wellfound</option>
                <option value="instahyre">Instahyre</option>
                <option value="startuparena">StartupArena.gg</option>
                <option value="hirist">Hirist.tech</option>
                <option value="reddit">Reddit</option>
                <option value="x_twitter">X / Twitter</option>
                <option value="dailyfreshjobs">DailyFreshJobs (Instagram)</option>
                <option value="manual">Manual / Other</option>
              </select>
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
                data-testid="toggle-more-filters-btn"
              >
                More Filters {moreFiltersOpen ? '▴' : '▾'}
              </button>
              {hasActiveExtraFilters && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={clearAllFilters}
                  data-testid="clear-filters-btn"
                >
                  Clear filters
                </button>
              )}
            </div>

            {moreFiltersOpen && (
              <div className="mvp-filters-row" style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }} data-testid="more-filters-row">
                <select value={workModeFilter} onChange={(e) => setWorkModeFilter(e.target.value)} aria-label="Filter by Work Mode">
                  <option value="all">All Work Modes</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="on-site">On-site</option>
                  <option value="unknown">Unknown</option>
                </select>
                <select value={experienceFilter} onChange={(e) => setExperienceFilter(e.target.value)} aria-label="Filter by Experience">
                  <option value="all">All Experience</option>
                  <option value="fresher">{EXPERIENCE_BAND_LABELS.fresher}</option>
                  <option value="0_1">{EXPERIENCE_BAND_LABELS['0_1']}</option>
                  <option value="0_2">{EXPERIENCE_BAND_LABELS['0_2']}</option>
                  <option value="1_2">{EXPERIENCE_BAND_LABELS['1_2']}</option>
                  <option value="3_plus">{EXPERIENCE_BAND_LABELS['3_plus']}</option>
                  <option value="unknown">{EXPERIENCE_BAND_LABELS.unknown}</option>
                </select>
                <select value={postingAgeFilter} onChange={(e) => setPostingAgeFilter(e.target.value)} aria-label="Filter by Posting Age">
                  <option value="all">Any Posting Age</option>
                  <option value="1">Last 24 hours</option>
                  <option value="3">Last 3 days</option>
                  <option value="7">Last 7 days</option>
                  <option value="14">Last 14 days</option>
                  <option value="30">Last 30 days</option>
                </select>
                <select value={activeStatusFilter} onChange={(e) => setActiveStatusFilter(e.target.value)} aria-label="Filter by Active State">
                  <option value="all">All Active States</option>
                  <option value="all_active">All Active / Open Only</option>
                  <option value="New">New</option>
                  <option value="Updated">Updated</option>
                  <option value="Closing soon">Closing soon</option>
                  <option value="Unverified">Unverified</option>
                  <option value="closed_expired">Closed / Expired history</option>
                </select>
                <select value={applicationStateFilter} onChange={(e) => setApplicationStateFilter(e.target.value)} aria-label="Filter by Application State">
                  <option value="all">All Application States</option>
                  <option value="not_applied">Not applied</option>
                  <option value="saved">Saved</option>
                  <option value="applied">Applied / Active process</option>
                  <option value="rejected_withdrawn">Rejected / Withdrawn</option>
                </select>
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
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
                  <span>Min LPA:</span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="e.g. 7"
                    style={{ width: '74px' }}
                    value={minimumSalaryLpa}
                    onChange={(e) => setMinimumSalaryLpa(e.target.value)}
                    aria-label="Minimum Salary LPA"
                  />
                </label>
                <label className="mvp-check-row" style={{ fontSize: '12px' }}>
                  <input
                    type="checkbox"
                    checked={includeUndisclosedSalary}
                    onChange={(e) => setIncludeUndisclosedSalary(e.target.checked)}
                    aria-label="Include undisclosed salary"
                  />
                  <span>Include undisclosed salary</span>
                </label>
              </div>
            )}

            <div className="mvp-muted-note" style={{ marginTop: '8px', fontSize: '12px' }} data-testid="jobs-result-count">
              Showing <strong>{primaryJobs.length}</strong> open ({confirmedFresherJobsCount} fresher-eligible ·{' '}
              {unclearReviewJobsCount} unclear/needs review) ·{' '}
              <strong>{ineligibleJobs.length}</strong> senior/ineligible excluded ·{' '}
              <strong>{staleJobs.length}</strong> stale (&gt;{DEFAULT_MAX_POSTING_AGE_DAYS}d) excluded ·{' '}
              <strong>{closedJobs.length}</strong> closed/expired
            </div>
          </div>

          {socialLeadsQueue.length > 0 && (
            <div className="card" style={{ marginBottom: '12px' }} data-testid="social-leads-queue">
              <div className="card-header-row">
                <div>
                  <strong>Social &amp; Referral Leads Queue ({socialLeadsQueue.length})</strong>
                  <span className="mvp-muted-note" style={{ marginLeft: '8px', fontSize: '12px' }}>
                    Unverified social posts &amp; referral offers stay separate from Top 10 until reviewed and verified.
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setShowSocialLeadsDrawer((p) => !p)}
                  aria-expanded={showSocialLeadsDrawer}
                >
                  {showSocialLeadsDrawer ? 'Hide Social Leads' : `Review Social Leads (${socialLeadsQueue.length})`}
                </button>
              </div>
              {showSocialLeadsDrawer && (
                <div className="mvp-stack" style={{ marginTop: '10px' }}>
                  {socialLeadsQueue.map((lead) => (
                    <div key={`sl-${lead.id}`} className="mvp-checkpoint-card" style={{ padding: '10px 12px' }}>
                      <div className="mvp-job-top">
                        <div>
                          <strong>{lead.title}</strong> · <span className="mvp-company-pill">{lead.company}</span>{' '}
                          <span className="mvp-badge mvp-badge-warn">
                            {LEAD_KIND_LABELS[lead.leadKind] || 'Social lead'}
                          </span>{' '}
                          <span className="mvp-badge mvp-badge-ver-unverified">
                            {lead.verificationLevel === 'unverified' ? 'Social lead — unverified' : lead.verificationLevel}
                          </span>
                          <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '4px' }}>
                            {lead.sourceAccount || lead.provider} {lead.sourceAuthor ? `· ${lead.sourceAuthor}` : ''}
                          </div>
                        </div>
                        <div className="mvp-job-actions">
                          {isSafeExternalUrl(lead.sourceUrl) && (
                            <a className="btn btn-ghost btn-xs" href={lead.sourceUrl} target="_blank" rel="noreferrer">
                              Open post ↗
                            </a>
                          )}
                          {lead.verificationLevel === 'unverified' && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => handleUpdateVerification(lead.id, 'manually_confirmed')}
                            >
                              Verify lead
                            </button>
                          )}
                          {onNavigate && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() =>
                                onNavigate('outreach', {
                                  jobId: lead.canonical_job_id || lead.id,
                                  company: lead.company,
                                  role: lead.title,
                                  jobUrl: lead.officialApplicationUrl || lead.sourceUrl || ''
                                })
                              }
                            >
                              Link to Outreach
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {blockedCareerPortals.length > 0 && (
            <section className="card" style={{ marginBottom: '12px' }} data-testid="blocked-career-portals-jobs">
          <div className="card-header-row">
            <div>
              <h3 style={{ margin: 0 }}>More Company Career Portals ({blockedCareerPortals.length})</h3>
              <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
                Manual discovery links for employers whose portals block automated feeds. Open the employer site, find a specific vacancy,
                then use Capture a role to add its details here. These are company links, not pre-verified job listings.
              </p>
            </div>
          </div>
          <div className="mvp-stack" style={{ marginTop: '8px' }}>
            {blockedCareerPortals.map((company) => {
              const companyName = company.company_name || company.name;
              const careersUrl = company.official_careers_url || company.careers_url;
              return (
                <div className="mvp-shortcut-row" key={companyName} data-testid="blocked-career-portal-row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{companyName}</strong>
                    <div className="mvp-muted-note" style={{ fontSize: '12px' }}>
                      {(company.primary_locations || []).join(', ') || 'Locations vary'} · Manual search
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <a className="btn btn-primary btn-xs" href={careersUrl} target="_blank" rel="noopener noreferrer">
                      Open careers ↗
                    </a>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        setDraftJob({
                          ...emptyDraft,
                          company: companyName,
                          provider: 'company_careers',
                          source: 'Company Careers Page',
                          sourceType: 'manual_only',
                          notes: 'Discovered via the company career portal. Add the specific vacancy URL and job description before saving.'
                        });
                        setIntakePath('manual');
                        setShowAddForm(true);
                        setSubTab('jobs');
                      }}
                    >
                      Capture a role
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
            </section>
          )}
          {primaryJobs.length === 0 && ineligibleJobs.length === 0 && staleJobs.length === 0 ? (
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

              {staleJobs.length > 0 && (
                <div className="card" style={{ marginTop: '12px' }} data-testid="stale-jobs-drawer">
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowStaleJobs(!showStaleJobs)}
                    aria-expanded={showStaleJobs}
                  >
                    {showStaleJobs ? 'Hide' : 'Show'} Stale Postings Excluded &gt;{DEFAULT_MAX_POSTING_AGE_DAYS}d ({staleJobs.length})
                  </button>
                  <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
                    Listings posted more than {DEFAULT_MAX_POSTING_AGE_DAYS} days ago are excluded from primary entry-level recommendations.
                  </p>
                  {showStaleJobs && (
                    <div className="mvp-stack" style={{ marginTop: '12px' }}>
                      {staleJobs.map(renderJobCard)}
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

          <h4 style={{ marginTop: '16px' }}>Workday &amp; Blocked Portals — Manual Discovery</h4>
          <p className="mvp-muted-note">
            These career sites returned HTTP 429 / HTML protection to automated probes. The dashboard will not repeatedly probe them,
            but you can still open the official portal, search current vacancies manually and capture a specific role into Jobs.
            A portal link is not itself a verified vacancy.
          </p>
          <div className="mvp-stack" style={{ marginTop: '8px' }} data-testid="blocked-career-portals-health">
            {blockedCareerPortals.map((company) => {
              const companyName = company.company_name || company.name;
              const careersUrl = company.official_careers_url || company.careers_url;
              return (
                <div className="mvp-shortcut-row" key={companyName}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{companyName}</strong>
                    <div className="mvp-muted-note" style={{ fontSize: '12px' }}>
                      {(company.primary_locations || []).join(', ') || 'Locations vary'} · Manual search · Not an imported vacancy
                    </div>
                  </div>
                  <a className="btn btn-primary btn-xs" href={careersUrl} target="_blank" rel="noopener noreferrer">
                    Open careers ↗
                  </a>
                </div>
              );
            })}
          </div>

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

      {(subTab === 'social' || subTab === 'linkedin') && (
        <div className="mvp-stack" data-testid="social-hiring-panel">
          {/* 1. X / Twitter Saved Searches */}
          <div className="card">
            <h3>X / Twitter Hiring Saved Searches (Manual Latest Search — Zero Auto-DM)</h3>
            <p className="mvp-muted-note">
              Open each query sorted by Latest on X, review the post, verify the author and company, then capture promising posts or contact respectfully and manually.
            </p>
            <div className="mvp-stack" style={{ marginTop: '10px' }}>
              {socialSearches.map((sc) => {
                const searchUrl = buildXSearchUrl(sc.query);
                return (
                  <div key={sc.id} className="mvp-shortcut-row" data-testid={`x-search-${sc.id}`}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <strong>{sc.label}</strong>
                        <span className="mvp-badge mvp-badge-neutral">Saved search shortcut</span>
                        <span className="mvp-muted-note" style={{ fontSize: '11.5px' }}>
                          {sc.lastOpenedAt ? `Last opened: ${sc.lastOpenedAt.slice(0, 16).replace('T', ' ')}` : 'Not opened yet'}
                        </span>
                      </div>
                      <input
                        style={{ width: '100%', marginTop: '6px' }}
                        aria-label={`X search query for ${sc.label}`}
                        value={sc.query}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          mutateState((draft) => {
                            if (!draft.userPreferences) draft.userPreferences = {};
                            const base = Array.isArray(draft.userPreferences.socialSearches) && draft.userPreferences.socialSearches.length > 0
                              ? draft.userPreferences.socialSearches
                              : DEFAULT_X_SAVED_SEARCHES.map((x) => ({ ...x }));
                            draft.userPreferences.socialSearches = base.map((item) =>
                              item.id === sc.id ? { ...item, query: nextVal } : item
                            );
                          });
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <a
                        className="btn btn-primary btn-xs"
                        href={searchUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() =>
                          mutateState((draft) => {
                            if (!draft.userPreferences) draft.userPreferences = {};
                            const base = Array.isArray(draft.userPreferences.socialSearches) && draft.userPreferences.socialSearches.length > 0
                              ? draft.userPreferences.socialSearches
                              : DEFAULT_X_SAVED_SEARCHES.map((x) => ({ ...x }));
                            draft.userPreferences.socialSearches = base.map((item) =>
                              item.id === sc.id ? { ...item, lastOpenedAt: new Date().toISOString() } : item
                            );
                          })
                        }
                      >
                        Open Latest ↗
                      </a>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => copyText(sc.query, 'X query')}
                      >
                        Copy query
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => {
                          setDraftJob({
                            ...emptyDraft,
                            provider: 'x_twitter',
                            source: PROVIDER_LABELS.x_twitter,
                            sourceType: 'manual_only',
                            leadKind: 'job_post'
                          });
                          setShowAddForm(true);
                        }}
                      >
                        Capture a post
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Reddit Communities */}
          <div className="card">
            <div className="card-header-row">
              <div>
                <h3>Reddit Hiring Communities</h3>
                <p className="mvp-muted-note">
                  Public read-only JSON is checked only for enabled communities during &ldquo;Scan for Jobs&rdquo;. HTTP 403/429 blocks fall back honestly to search shortcuts &amp; manual capture.
                </p>
              </div>
              <label className="mvp-check-row" style={{ fontSize: '12px' }}>
                <input
                  type="checkbox"
                  checked={includeRedditInScan}
                  onChange={(e) =>
                    mutateState((draft) => {
                      if (!draft.userPreferences) draft.userPreferences = {};
                      draft.userPreferences.includeRedditInScan = e.target.checked;
                    })
                  }
                />
                <span>Include Reddit in Scan for Jobs</span>
              </label>
            </div>
            <div className="mvp-stack" style={{ marginTop: '10px' }}>
              {redditCommunities.map((rc) => {
                const subClean = rc.subreddit.replace(/^r\//i, '');
                const latestReport = (scanReport?.sourceReports || []).find(
                  (sr) => sr.sourceId === `reddit:${subClean}`
                );
                const redditSearchUrl = `https://www.reddit.com/r/${encodeURIComponent(subClean)}/search/?q=hiring+OR+fresher+OR+referral&restrict_sr=1&sort=new`;
                const statusText = latestReport
                  ? `Public JSON checked: ${latestReport.operationalStatus} (${latestReport.filteredCount ?? 0} leads)`
                  : rc.enabled
                    ? 'Search shortcut (scan to check public JSON)'
                    : 'Search shortcut only (disabled in scan)';
                return (
                  <div key={subClean} className="mvp-shortcut-row" data-testid={`reddit-community-${subClean}`}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <strong>r/{subClean}</strong>
                        <span className={`mvp-badge ${latestReport?.operationalStatus === 'healthy' ? 'mvp-badge-likely_eligible' : latestReport?.operationalStatus === 'rate_limited_or_blocked' ? 'mvp-badge-warn' : 'mvp-badge-neutral'}`}>
                          {rc.enabled ? 'Enabled' : 'Disabled'} · {statusText}
                        </span>
                        {latestReport?.lastCheckedAt && (
                          <span className="mvp-muted-note" style={{ fontSize: '11.5px' }}>
                            Checked: {latestReport.lastCheckedAt.slice(0, 16).replace('T', ' ')}
                          </span>
                        )}
                      </div>
                      <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '3px' }}>
                        {rc.note}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() =>
                          mutateState((draft) => {
                            if (!draft.userPreferences) draft.userPreferences = {};
                            const base = Array.isArray(draft.userPreferences.enabledRedditCommunities) && draft.userPreferences.enabledRedditCommunities.length > 0
                              ? draft.userPreferences.enabledRedditCommunities
                              : DEFAULT_REDDIT_COMMUNITIES.map((c) => ({ ...c }));
                            draft.userPreferences.enabledRedditCommunities = base.map((c) =>
                              c.subreddit === subClean ? { ...c, enabled: !c.enabled } : c
                            );
                          })
                        }
                      >
                        {rc.enabled ? 'Disable' : 'Enable'}
                      </button>
                      <a className="btn btn-primary btn-xs" href={redditSearchUrl} target="_blank" rel="noreferrer">
                        Open Latest ↗
                      </a>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => copyText(redditSearchUrl, `r/${subClean} URL`)}
                      >
                        Copy URL
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => {
                          setDraftJob({
                            ...emptyDraft,
                            provider: 'reddit',
                            subreddit: `r/${subClean}`,
                            source: `Reddit (r/${subClean})`,
                            sourceType: 'manual_only',
                            leadKind: 'job_post'
                          });
                          setShowAddForm(true);
                        }}
                      >
                        Capture post
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Instagram / DailyFreshJobs & Other Social Leads */}
          <div className="card">
            <h3>Instagram &amp; Other Social Leads (Manual Capture Only)</h3>
            <p className="mvp-muted-note">
              Instagram pages such as DailyFreshJobs are NOT automatically monitored or scraped. Paste the post/reel URL and caption manually into the capture form to track it as an unverified lead.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={() => {
                  setDraftJob({
                    ...emptyDraft,
                    provider: 'dailyfreshjobs',
                    source: PROVIDER_LABELS.dailyfreshjobs,
                    sourceAccount: 'DailyFreshJobs',
                    sourceType: 'manual_only',
                    leadKind: 'job_post'
                  });
                  setShowAddForm(true);
                }}
                data-testid="capture-dailyfreshjobs-btn"
              >
                + Capture DailyFreshJobs Post
              </button>
            </div>
          </div>

          {/* 4. LinkedIn Search Shortcuts (Preserved) */}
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
                    <strong>Discovery, Sources &amp; Related Contacts</strong>
                    {(() => {
                      const meta = jobMetaMap.get(inspectedJob.id);
                      const cid = inspectedJob.canonical_job_id || inspectedJob.id;
                      const linkedContacts = (state.outreach || []).filter(
                        (c) =>
                          c.jobId === cid ||
                          c.canonicalJobId === cid ||
                          (inspectedJob.company &&
                            c.company &&
                            c.company.trim().toLowerCase() === inspectedJob.company.trim().toLowerCase())
                      );
                      const postedStr = inspectedJob.postingDate || inspectedJob.posted_date || (inspectedJob.sourcePostedAt ? String(inspectedJob.sourcePostedAt).slice(0, 10) : '');
                      const discoveredStr = (inspectedJob.discoveredDate || inspectedJob.discovered_date || inspectedJob.firstSeen || '').slice(0, 16).replace('T', ' ');
                      return (
                        <div style={{ marginTop: '6px', fontSize: '12px', display: 'grid', gap: '4px' }}>
                          <div>
                            <strong>Original Post / Source URL:</strong>{' '}
                            {isSafeExternalUrl(inspectedJob.sourceUrl) ? (
                              <a href={inspectedJob.sourceUrl} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>
                                {inspectedJob.sourceUrl}
                              </a>
                            ) : (
                              'Not recorded'
                            )}
                          </div>
                          <div>
                            <strong>Employer Application URL:</strong>{' '}
                            {isSafeExternalUrl(inspectedJob.officialApplicationUrl) ? (
                              <a href={inspectedJob.officialApplicationUrl} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>
                                {inspectedJob.officialApplicationUrl}
                              </a>
                            ) : (
                              'None (unverified social lead)'
                            )}
                          </div>
                          <div>
                            <strong>Source Author / Account:</strong> {inspectedJob.sourceAuthor || '—'} ·{' '}
                            <strong>Subreddit / Account:</strong> {inspectedJob.sourceAccount || inspectedJob.sources?.[0]?.subreddit || '—'}
                          </div>
                          <div>
                            <strong>Post Date:</strong> {postedStr || 'Unknown'} · <strong>Discovered:</strong> {discoveredStr || 'Unknown'} ·{' '}
                            <strong>Verification:</strong> {inspectedJob.verificationLevel || 'unverified'}
                          </div>
                          <div>
                            <strong>Experience Band:</strong> {meta?.exp?.label || 'Unknown'}
                            {meta?.exp?.evidence ? ` (Evidence: "${meta.exp.evidence}")` : ''}
                          </div>
                          <div>
                            <strong>Related Outreach Contacts ({linkedContacts.length}):</strong>{' '}
                            {linkedContacts.length > 0
                              ? linkedContacts.map((c) => `${c.name} (${c.stage})`).join(', ')
                              : 'None linked yet'}
                          </div>
                        </div>
                      );
                    })()}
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
                      {onNavigate && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() =>
                            onNavigate('outreach', {
                              jobId: inspectedJob.canonical_job_id || inspectedJob.id,
                              company: inspectedJob.company,
                              role: inspectedJob.title,
                              jobUrl: inspectedJob.officialApplicationUrl || inspectedJob.sourceUrl || ''
                            })
                          }
                          data-testid="add-related-contact-btn"
                        >
                          Add related contact
                        </button>
                      )}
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
