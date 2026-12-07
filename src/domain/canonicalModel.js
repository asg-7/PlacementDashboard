import { DEFAULT_JOB_SEARCH_PROFILE } from './jobIntelligence.js';

export const SCHEMA_VERSION = '2027.4';
export const SUPPORTED_SCHEMA_VERSIONS = ['2027.1', '2027.2', '2027.3', '2027.4'];

export const JOB_SOURCE_OWNED_FIELDS = [
  'company',
  'title',
  'officialApplicationUrl',
  'canonicalJobUrl',
  'sourceUrl',
  'sourceType',
  'sourceIdentifier',
  'leadKind',
  'sourceAuthor',
  'sourceAccount',
  'sourcePostId',
  'sourcePostedAt',
  'employerIdentityStatus',
  'leadReviewStatus',
  'experienceBand',
  'experienceEvidence',
  'location',
  'workMode',
  'employmentType',
  'jobDescription',
  'jobDescriptionCompressed',
  'jdTruncated',
  'requiredExperience',
  'graduationEligibilityWording',
  'skills',
  'preferredSkills',
  'salaryStatus',
  'disclosedSalaryRange',
  'salaryComponents',
  'applicationDeadline',
  'postingDate',
  'lastSeen',
  'lastChecked',
  'lastConfirmedActive',
  'closedAt',
  'activeStatus',
  'roleFitResult',
  'roleFamily',
  'seniority',
  'prepTopics'
];

export const JOB_USER_OWNED_FIELDS = [
  'applicationStatus',
  'saved',
  'notes',
  'userTags',
  'verificationLevel',
  'benchmarkNote',
  'humanConfirmations',
  'userOverrides'
];

export const APPLICATION_STATUS_RANK = {
  Discovered: 0,
  'To review': 1,
  Saved: 2,
  Verified: 3,
  'Ready to apply': 4,
  'Referral Requested': 5,
  Applied: 6,
  Assessment: 7,
  'OA Scheduled': 7,
  'OA Completed': 8,
  'Technical interview': 9,
  'Technical Interview': 9,
  'Managerial Interview': 10,
  'HR / final round': 11,
  HR: 11,
  Offer: 12,
  Accepted: 13,
  Rejected: 12,
  Withdrawn: 12,
  Closed: 12,
  'No response': 12,
  Expired: 12
};

export const DSA_MASTERY_RANK = {
  not_started: 0,
  learning: 1,
  practising: 2,
  needs_revision: 3,
  solved_assisted: 4,
  solved_independent: 5,
  interview_ready: 6
};

export const VIDEO_STATUS_RANK = {
  not_started: 0,
  in_progress: 1,
  skipped: 2,
  completed: 3
};

export const RESOURCE_PROGRESS_RANK = {
  not_started: 0,
  in_progress: 1,
  skipped: 2,
  needs_revision: 3,
  done: 4
};

export function getStrongerResourceProgress(currentStatus, incomingStatus) {
  const curRank = RESOURCE_PROGRESS_RANK[currentStatus] ?? 0;
  const incRank = RESOURCE_PROGRESS_RANK[incomingStatus] ?? 0;
  return curRank >= incRank ? currentStatus : incomingStatus;
}

export function inferJobProvider(input = {}) {
  if (input.provider && String(input.provider).trim()) {
    return String(input.provider).trim().toLowerCase();
  }
  const ats = String(input.atsProvider || '').trim().toLowerCase();
  if (ats && ats !== 'unknown' && ats !== 'manual') return ats;
  const url = String(input.sourceUrl || input.officialApplicationUrl || input.canonicalJobUrl || '').toLowerCase();
  if (url.includes('linkedin.com')) return 'linkedin';
  if (url.includes('naukri.com')) return 'naukri';
  if (url.includes('wellfound.com') || url.includes('angel.co')) return 'wellfound';
  if (url.includes('instahyre.com')) return 'instahyre';
  if (url.includes('startuparena.gg')) return 'startuparena';
  if (url.includes('hirist.tech') || url.includes('hirist.com')) return 'hirist';
  if (url.includes('glassdoor.')) return 'glassdoor';
  if (url.includes('internshala.com')) return 'internshala';
  if (url.includes('unstop.com')) return 'unstop';
  if (url.includes('indeed.')) return 'indeed';
  if (url.includes('reddit.com')) return 'reddit';
  if (url.includes('x.com/') || url.includes('twitter.com/')) return 'x_twitter';
  if (url.includes('greenhouse.io')) return 'greenhouse';
  if (url.includes('lever.co')) return 'lever';
  if (url.includes('ashbyhq.com')) return 'ashby';
  if (url.includes('smartrecruiters.com')) return 'smartrecruiters';
  const srcId = String(input.sourceIdentifier || input.source || '').toLowerCase();
  if (srcId.includes('linkedin')) return 'linkedin';
  if (srcId.includes('naukri')) return 'naukri';
  if (srcId.includes('wellfound')) return 'wellfound';
  if (srcId.includes('instahyre')) return 'instahyre';
  if (srcId.includes('startuparena')) return 'startuparena';
  if (srcId.includes('hirist')) return 'hirist';
  if (srcId.includes('dailyfreshjobs')) return 'dailyfreshjobs';
  if (srcId.includes('x_twitter') || srcId.includes('x / twitter') || srcId.includes('twitter')) return 'x_twitter';
  if (srcId.includes('glassdoor')) return 'glassdoor';
  if (srcId.includes('internshala')) return 'internshala';
  if (srcId.includes('unstop')) return 'unstop';
  if (srcId.includes('reddit')) return 'reddit';
  if (srcId.includes('referral')) return 'referral';
  if (input.sourceType === 'ats_public') return 'company_careers';
  return 'user_added';
}

export function slugify(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

export function hashString(input) {
  const str = String(input || '');
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function normalizeUrlKey(url) {
  if (!url) return '';
  try {
    const parsed = new URL(String(url).trim());
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return String(url).trim().toLowerCase().replace(/\/+$/, '');
  }
}

export function createStableId(prefix, seed) {
  if (seed) {
    return `${prefix}-${slugify(seed).slice(0, 24)}-${hashString(seed)}`;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function deriveCanonicalJobId(job = {}) {
  if (job.canonical_job_id && String(job.canonical_job_id).trim()) {
    return String(job.canonical_job_id).trim();
  }
  if (job.id && String(job.id).trim() && !String(job.id).startsWith('tmp-')) {
    return String(job.id).trim();
  }
  if (job.atsProvider && job.requisitionId) {
    return `job-req-${slugify(job.atsProvider)}-${slugify(job.requisitionId)}`;
  }
  if (job.sourceIdentifier && String(job.sourceIdentifier).includes(':')) {
    return `job-src-${slugify(job.sourceIdentifier)}-${hashString(job.sourceIdentifier)}`;
  }
  const urlKey = normalizeUrlKey(job.canonicalJobUrl || job.officialApplicationUrl);
  if (urlKey) {
    return `job-url-${hashString(urlKey)}`;
  }
  const sig = `${String(job.company || '').trim().toLowerCase()}::${String(job.title || '').trim().toLowerCase()}::${String(job.location || '').trim().toLowerCase()}`;
  return `job-sig-${hashString(sig)}`;
}

export function getStrongerApplicationStatus(currentStatus, incomingStatus) {
  const curRank = APPLICATION_STATUS_RANK[currentStatus] ?? -1;
  const incRank = APPLICATION_STATUS_RANK[incomingStatus] ?? -1;
  if (curRank > incRank) return currentStatus;
  if (incRank > curRank) return incomingStatus;
  return currentStatus || incomingStatus || 'Saved';
}

export function getStrongerDsaMastery(currentState, incomingState) {
  const curRank = DSA_MASTERY_RANK[currentState] ?? 0;
  const incRank = DSA_MASTERY_RANK[incomingState] ?? 0;
  return curRank >= incRank ? currentState : incomingState;
}

export function getStrongerVideoStatus(currentStatus, incomingStatus) {
  const curRank = VIDEO_STATUS_RANK[currentStatus] ?? 0;
  const incRank = VIDEO_STATUS_RANK[incomingStatus] ?? 0;
  return curRank >= incRank ? currentStatus : incomingStatus;
}

export function createJobSource(input = {}) {
  const canonicalJobId = input.canonical_job_id || '';
  const sourceType = input.sourceType || 'manual_only';
  const sourceUrl = input.sourceUrl || '';
  const externalJobId = input.externalJobId || '';
  const requisitionId = input.requisitionId || '';
  const provider = inferJobProvider(input);
  const sourceClass =
    input.sourceClass ||
    (sourceType === 'ats_public' || ['greenhouse', 'lever', 'ashby', 'smartrecruiters'].includes(provider)
      ? 'employer_ats'
      : [
            'linkedin',
            'naukri',
            'wellfound',
            'instahyre',
            'startuparena',
            'hirist',
            'glassdoor',
            'internshala',
            'unstop',
            'indeed',
            'reddit',
            'x_twitter',
            'dailyfreshjobs'
          ].includes(provider)
        ? 'third_party'
        : 'user_provided');
  const seed = `${canonicalJobId}|${provider}|${sourceType}|${externalJobId || requisitionId || sourceUrl}`;
  return {
    id: input.id || createStableId('jsrc', seed),
    canonical_job_id: canonicalJobId,
    provider,
    subreddit: input.subreddit || null,
    sourceClass,
    sourceType,
    atsProvider: input.atsProvider || (sourceClass === 'employer_ats' ? provider : 'unknown'),
    boardSlug: input.boardSlug || null,
    externalJobId,
    requisitionId,
    sourceListingId: input.sourceListingId || externalJobId || requisitionId || '',
    sourceUrl,
    sourceAuthor: input.sourceAuthor || '',
    sourceAccount: input.sourceAccount || '',
    sourcePostId: input.sourcePostId || externalJobId || '',
    discoveredAt: input.discoveredAt || new Date().toISOString(),
    sourcePostedAt: input.sourcePostedAt || null,
    lastCheckedAt: input.lastCheckedAt || new Date().toISOString(),
    lastConfirmedActiveAt: input.lastConfirmedActiveAt || null,
    sourceStatus: input.sourceStatus || 'active',
    evidence: input.evidence || '',
    rawPayloadHash: input.rawPayloadHash || null
  };
}

export function createJob(input = {}) {
  const nowIso = input.nowIso || new Date().toISOString();
  const canonicalId = deriveCanonicalJobId(input);
  const existingSources = Array.isArray(input.sources) ? input.sources : [];
  const defaultSource =
    existingSources.length > 0
      ? existingSources.map((s) => createJobSource({ ...s, canonical_job_id: canonicalId }))
      : [
          createJobSource({
            canonical_job_id: canonicalId,
            provider: inferJobProvider(input),
            subreddit: input.subreddit || null,
            sourceType: input.sourceType || 'manual_only',
            atsProvider: input.atsProvider || 'unknown',
            boardSlug: input.boardSlug || null,
            externalJobId: input.externalJobId || input.sourceIdentifier || '',
            requisitionId: input.requisitionId || '',
            sourceUrl: input.sourceUrl || input.officialApplicationUrl || input.canonicalJobUrl || '',
            sourceAuthor: input.sourceAuthor || '',
            sourceAccount: input.sourceAccount || '',
            sourcePostId: input.sourcePostId || input.externalJobId || '',
            discoveredAt: input.discoveredDate || input.firstSeen || nowIso,
            sourcePostedAt: input.postingDate || input.sourcePostedAt || null,
            lastCheckedAt: input.lastChecked || nowIso,
            lastConfirmedActiveAt: input.lastConfirmedActive || null,
            sourceStatus: input.sourceType === 'ats_public' ? 'verified' : 'unverified'
          })
        ];

  const hasExplicitApplyUrl = input.officialApplicationUrl !== undefined;
  const resolvedApplyUrl = hasExplicitApplyUrl
    ? String(input.officialApplicationUrl || '')
    : input.canonicalJobUrl || '';
  const resolvedSourceUrl = input.sourceUrl || input.canonicalJobUrl || resolvedApplyUrl || '';

  return {
    id: input.id || canonicalId,
    canonical_job_id: canonicalId,
    company: String(input.company || '').trim(),
    title: String(input.title || '').trim(),
    officialApplicationUrl: resolvedApplyUrl,
    canonicalJobUrl: input.canonicalJobUrl || resolvedApplyUrl || resolvedSourceUrl,
    sourceUrl: resolvedSourceUrl,
    sourceType: input.sourceType || 'manual_only',
    sourceIdentifier: input.sourceIdentifier || 'Manual Capture',
    externalJobId: input.externalJobId || '',
    leadKind: input.leadKind || null,
    sourceAuthor: input.sourceAuthor || '',
    sourceAccount: input.sourceAccount || '',
    sourcePostId: input.sourcePostId || input.externalJobId || '',
    sourcePostedAt: input.sourcePostedAt || null,
    employerIdentityStatus: input.employerIdentityStatus || null,
    leadReviewStatus: input.leadReviewStatus || null,
    experienceBand: input.experienceBand || null,
    experienceEvidence: input.experienceEvidence || '',
    sources: defaultSource,
    location: input.location ?? 'unknown',
    workMode: input.workMode || 'unknown',
    employmentType: input.employmentType || 'full_time',
    jobDescription: input.jobDescription || '',
    jobDescriptionCompressed: input.jobDescriptionCompressed || '',
    jdTruncated: Boolean(input.jdTruncated),
    requiredExperience: input.requiredExperience || '',
    graduationEligibilityWording: input.graduationEligibilityWording || '',
    skills: Array.isArray(input.skills) ? [...input.skills] : [],
    preferredSkills: Array.isArray(input.preferredSkills) ? [...input.preferredSkills] : [],
    salaryStatus: input.salaryStatus || 'undisclosed',
    disclosedSalaryRange: input.disclosedSalaryRange || '',
    salaryComponents: input.salaryComponents || {
      fixed: null,
      variable: null,
      joiningBonus: null,
      equity: null,
      totalCtc: null,
      currency: 'INR',
      confidence: input.salaryStatus || 'undisclosed'
    },
    applicationDeadline: input.applicationDeadline || '',
    postingDate: input.postingDate || '',
    postingDateReliability: input.postingDateReliability || (input.postingDate ? 'publish_date' : 'missing'),
    discoveredDate: input.discoveredDate || input.firstSeen || nowIso,
    firstSeen: input.firstSeen || nowIso,
    lastSeen: input.lastSeen || nowIso,
    lastChecked: input.lastChecked || nowIso,
    lastConfirmedActive: input.lastConfirmedActive || null,
    closedAt: input.closedAt || null,
    activeStatus: input.activeStatus || 'New',
    verificationLevel: input.verificationLevel || 'unverified',
    eligibilityResult: input.eligibilityResult || 'unclear',
    eligibilityExplanation: input.eligibilityExplanation || '',
    matchedJdText: input.matchedJdText || '',
    eligibilityRuleApplied: input.eligibilityRuleApplied || null,
    conflictingText: input.conflictingText || '',
    missingUserInfo: Array.isArray(input.missingUserInfo) ? [...input.missingUserInfo] : [],
    humanConfirmations: Array.isArray(input.humanConfirmations) ? [...input.humanConfirmations] : [],
    joiningAfterGraduation: input.joiningAfterGraduation || 'unknown',
    roleFitResult: input.roleFitResult || 'Other',
    roleFamily: input.roleFamily || input.roleFitResult || 'Unknown',
    seniority: input.seniority || 'unknown',
    prepTopics: Array.isArray(input.prepTopics) ? [...input.prepTopics] : [],
    sourceSnapshot: input.sourceSnapshot || {
      company: String(input.company || '').trim(),
      title: String(input.title || '').trim(),
      location: input.location ?? 'unknown',
      officialApplicationUrl: input.officialApplicationUrl || input.canonicalJobUrl || '',
      capturedAt: nowIso
    },
    userOverrides: input.userOverrides || {},
    applicationStatus: input.applicationStatus || 'Discovered',
    saved: Boolean(input.saved || input.applicationStatus === 'Saved'),
    userTags: Array.isArray(input.userTags) ? [...input.userTags] : [],
    benchmarkNote: input.benchmarkNote || null,
    notes: input.notes || '',
    duplicateReviewStatus: input.duplicateReviewStatus || null,
    possibleDuplicateOf: input.possibleDuplicateOf || null,
    possibleDuplicateSimilarity: input.possibleDuplicateSimilarity ?? null
  };
}

export function createCompany(input = {}, idx = 0) {
  const companyName = input.company_name || input.name || '';
  return {
    id: input.id || createStableId('co', companyName || `company-${idx}`),
    name: companyName,
    company_name: companyName,
    cities: Array.isArray(input.cities) ? [...input.cities] : Array.isArray(input.primary_locations) ? [...input.primary_locations] : [],
    official_careers_url: input.official_careers_url ?? input.careers_url ?? null,
    careers_url: input.careers_url ?? input.official_careers_url ?? null,
    ats_type: input.ats_type || input.ats_provider || 'unknown',
    ats_provider: input.ats_provider || input.ats_type || 'unknown',
    board_identifier: input.board_identifier ?? input.ats_board_slug ?? input.ats_identifier ?? null,
    ats_identifier: input.ats_identifier ?? input.ats_board_slug ?? null,
    ats_board_slug: input.ats_board_slug ?? input.ats_identifier ?? null,
    ats_board_url: input.ats_board_url ?? null,
    role_lanes: Array.isArray(input.role_lanes) ? [...input.role_lanes] : [],
    priority_tier: input.priority_tier ?? 2,
    graduate_programme_status: input.graduate_programme_status || 'unknown',
    evidence_url: input.evidence_url ?? null,
    source_url: input.source_url ?? input.evidence_url ?? null,
    source_checked_at: input.source_checked_at ?? input.last_verified ?? null,
    last_verified: input.last_verified ?? null,
    last_tested_at: input.last_tested_at ?? input.last_verified ?? null,
    source_status: input.source_status || input.test_status || 'unverified',
    test_status: input.test_status || input.source_status || 'unverified',
    notes: input.notes || ''
  };
}

export function createApplication(input = {}) {
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const status = input.status || 'Saved';
  const id =
    input.id ||
    input.canonicalApplicationId ||
    createStableId('app', `${input.jobId || ''}|${input.company || ''}|${input.role || ''}|${input.dateSaved || todayIso}`);
  const statusHistory =
    Array.isArray(input.statusHistory) && input.statusHistory.length > 0
      ? input.statusHistory.map((h) => ({ ...h }))
      : [{ status, changedAt: input.dateSaved || todayIso, note: 'Initial record' }];

  return {
    id,
    canonicalApplicationId: input.canonicalApplicationId || id,
    jobId: input.jobId || input.canonical_job_id || '',
    company: String(input.company || '').trim(),
    role: String(input.role || '').trim(),
    jobUrl: input.jobUrl || '',
    jobDescriptionCompressed: input.jobDescriptionCompressed || '',
    location: input.location || '',
    employmentType: input.employmentType || 'full_time',
    salaryStatus: input.salaryStatus || 'unknown',
    salaryRange: input.salaryRange || '',
    eligibilityResult: input.eligibilityResult || 'unclear',
    verificationLevel: input.verificationLevel || 'unverified',
    status,
    statusHistory,
    dateSaved: input.dateSaved || todayIso,
    dateApplied: input.dateApplied || '',
    confirmationStatus: input.confirmationStatus || (input.dateApplied ? 'user_confirmed' : 'unconfirmed'),
    deadline: input.deadline || '',
    resumeVersion: input.resumeVersion || '',
    coverLetterVersion: input.coverLetterVersion || '',
    referralContact: input.referralContact || '',
    followUpDate: input.followUpDate || '',
    nextAction: input.nextAction || '',
    source: input.source || 'Manual Capture',
    companyResearchNote: input.companyResearchNote || '',
    notes: input.notes || '',
    tailoredCoverLetter: Boolean(input.tailoredCoverLetter),
    customisedResume: Boolean(input.customisedResume),
    referralRequested: Boolean(input.referralRequested),
    assessmentIds: Array.isArray(input.assessmentIds) ? [...input.assessmentIds] : [],
    interviewIds: Array.isArray(input.interviewIds) ? [...input.interviewIds] : [],
    offerId: input.offerId || null,
    offerDetails: input.offerDetails || null,
    internshipPpoStatus: input.internshipPpoStatus || 'Unverified',
    outcome: input.outcome || '',
    outcomeDate: input.outcomeDate || '',
    reapplicationOf: input.reapplicationOf || null,
    attemptNumber: Number(input.attemptNumber) || 1,
    archived: Boolean(input.archived)
  };
}

export function createAssessment(input = {}) {
  const nowIso = new Date().toISOString();
  return {
    id: input.id || createStableId('asmt', `${input.applicationId || ''}|${input.type || ''}|${input.dueDate || nowIso}`),
    applicationId: input.applicationId || '',
    canonicalJobId: input.canonicalJobId || '',
    company: String(input.company || '').trim(),
    role: String(input.role || '').trim(),
    type: input.type || 'Online Assessment',
    dueDate: input.dueDate || '',
    status: input.status || 'Scheduled',
    platform: input.platform || '',
    link: input.link || '',
    result: input.result || '',
    topics: Array.isArray(input.topics) ? [...input.topics] : [],
    notes: input.notes || '',
    nextAction: input.nextAction || '',
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso
  };
}

export function createInterview(input = {}) {
  const nowIso = new Date().toISOString();
  return {
    id: input.id || createStableId('intv', `${input.applicationId || ''}|${input.round || ''}|${input.scheduledAt || nowIso}`),
    applicationId: input.applicationId || '',
    canonicalJobId: input.canonicalJobId || '',
    company: String(input.company || '').trim(),
    role: String(input.role || '').trim(),
    round: input.round || 'Technical Round 1',
    scheduledAt: input.scheduledAt || '',
    topics: Array.isArray(input.topics) ? [...input.topics] : [],
    questions: Array.isArray(input.questions) ? [...input.questions] : [],
    selfAssessment: input.selfAssessment || '',
    feedback: input.feedback || '',
    outcome: input.outcome || 'Pending',
    followUpDate: input.followUpDate || '',
    nextAction: input.nextAction || '',
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso
  };
}

export function createOffer(input = {}) {
  return {
    id: input.id || createStableId('offer', `${input.applicationId || ''}|${input.company || ''}|${input.role || ''}`),
    applicationId: input.applicationId || '',
    canonicalJobId: input.canonicalJobId || '',
    company: String(input.company || '').trim(),
    role: String(input.role || '').trim(),
    ctc: input.ctc || '',
    fixedPay: input.fixedPay || '',
    variablePay: input.variablePay || '',
    joiningBonus: input.joiningBonus || '',
    equity: input.equity || '',
    benefits: input.benefits || '',
    location: input.location || '',
    workMode: input.workMode || 'unknown',
    bondAgreement: input.bondAgreement || '',
    probation: input.probation || '',
    learningPotential: input.learningPotential || '',
    writtenOfferStatus: input.writtenOfferStatus || 'Pending',
    joiningDate: input.joiningDate || '',
    responseDeadline: input.responseDeadline || '',
    notes: input.notes || ''
  };
}

export function createLearningItem(input = {}) {
  return {
    id: input.id || createStableId('learn', `${input.category || 'general'}|${input.topic || ''}`),
    topic: String(input.topic || '').trim(),
    category: input.category || 'Python',
    level: input.level || 'Beginner',
    status: input.status || 'Not started',
    plannedMinutes: Number(input.plannedMinutes) || 0,
    actualMinutes: Number(input.actualMinutes) || 0,
    resourceUrl: input.resourceUrl || '',
    evidenceRef: input.evidenceRef || '',
    resourceIds: Array.isArray(input.resourceIds) ? [...input.resourceIds] : [],
    notes: input.notes || '',
    nextAction: input.nextAction || '',
    updatedAt: input.updatedAt || new Date().toISOString()
  };
}

export function createPlaylist(input = {}) {
  return {
    id: input.id || createStableId('pl', input.url || input.title || 'playlist'),
    url: input.url || '',
    title: String(input.title || '').trim(),
    channel: input.channel || '',
    videoCount: Number(input.videoCount) || 0,
    lastSyncedAt: input.lastSyncedAt || null,
    syncStatus: input.syncStatus || 'manual_only',
    sourceError: input.sourceError || null
  };
}

export function createPlaylistVideo(input = {}) {
  const completed = Boolean(input.completed || input.status === 'completed');
  return {
    id: input.id || createStableId('plv', `${input.playlistId || ''}|${input.videoId || input.url || input.title || ''}`),
    playlistId: input.playlistId || '',
    videoId: input.videoId || '',
    title: String(input.title || '').trim(),
    position: Number(input.position) || 0,
    duration: input.duration || '',
    thumbnailUrl: input.thumbnailUrl || '',
    url: input.url || '',
    status: completed ? 'completed' : input.status || 'not_started',
    completed,
    watchedDate: input.watchedDate || null,
    notes: input.notes || '',
    unavailable: Boolean(input.unavailable)
  };
}

export function createDSAProblem(input = {}) {
  const domain = input.domain === 'sql' ? 'sql' : 'dsa';
  const canonicalProblemId =
    input.canonicalProblemId ||
    input.id ||
    createStableId(domain, `${input.platform || 'custom'}|${input.platformId || input.title || ''}`);
  return {
    id: input.id || canonicalProblemId,
    canonicalProblemId,
    domain,
    platform: input.platform || (domain === 'sql' ? 'LeetCode SQL' : 'LeetCode'),
    platformId: input.platformId || '',
    platformIds: input.platformIds && typeof input.platformIds === 'object' ? { ...input.platformIds } : {},
    platformUrls: input.platformUrls && typeof input.platformUrls === 'object' ? { ...input.platformUrls } : {},
    title: String(input.title || '').trim(),
    aliases: Array.isArray(input.aliases) ? [...input.aliases] : [],
    url: input.url || '',
    difficulty: input.difficulty || 'Easy',
    topic: input.topic || '',
    primaryPattern: input.primaryPattern || (domain === 'sql' ? 'Query foundations' : 'Arrays & Hashing'),
    secondaryPatterns: Array.isArray(input.secondaryPatterns) ? [...input.secondaryPatterns] : [],
    technique: input.technique || '',
    dialect: input.dialect || '',
    language: input.language || (domain === 'sql' ? 'SQL' : 'Python'),
    masteryState: input.masteryState || 'not_started',
    platformAccepted: Boolean(input.platformAccepted),
    attemptCount: Number(input.attemptCount) || 0,
    firstAttemptAt: input.firstAttemptAt || null,
    lastAttemptAt: input.lastAttemptAt || null,
    solvedAt: input.solvedAt || null,
    independentSolved: Boolean(input.independentSolved),
    complexityTime: input.complexityTime || '',
    complexitySpace: input.complexitySpace || '',
    latestRuntimeMs: input.latestRuntimeMs ?? null,
    latestMemoryBytes: input.latestMemoryBytes ?? null,
    runtimePercentile: input.runtimePercentile ?? null,
    memoryPercentile: input.memoryPercentile ?? null,
    lastSyncedAt: input.lastSyncedAt || null,
    dataSource: input.dataSource || 'manual',
    queryText: input.queryText || '',
    mistakeNotes: input.mistakeNotes || '',
    nextRevisionDate: input.nextRevisionDate || null,
    revisionStage: Number(input.revisionStage) || 0
  };
}

export function createDSAAttempt(input = {}) {
  const solveType = input.solveType || (input.independent ? 'independent' : 'hint_used');
  const nowIso = input.attemptedAt || new Date().toISOString();
  const domain = input.domain === 'sql' ? 'sql' : 'dsa';
  return {
    id: input.id || createStableId('dsaa', `${input.problemId || input.canonicalProblemId || ''}|${nowIso}`),
    problemId: input.problemId || input.canonicalProblemId || '',
    canonicalProblemId: input.canonicalProblemId || input.problemId || '',
    domain,
    provider: input.provider || input.platform || 'manual',
    externalSubmissionId: input.externalSubmissionId || null,
    date: input.date || nowIso.slice(0, 10),
    attemptedAt: nowIso,
    language: input.language || (domain === 'sql' ? 'SQL' : 'Python'),
    dialect: input.dialect || '',
    solveType,
    independent: solveType === 'independent',
    verdict: input.verdict || '',
    accepted: input.accepted ?? null,
    runtimeMs: input.runtimeMs ?? null,
    memoryBytes: input.memoryBytes ?? null,
    runtimePercentile: input.runtimePercentile ?? null,
    memoryPercentile: input.memoryPercentile ?? null,
    queryText: input.queryText || '',
    durationMinutes: Number(input.durationMinutes) || 0,
    complexityTime: input.complexityTime || '',
    complexitySpace: input.complexitySpace || '',
    notes: input.notes || ''
  };
}

export function createPlatformConnection(input = {}) {
  const provider = String(input.provider || 'unknown').trim().toLowerCase();
  return {
    id: input.id || `conn-${provider}`,
    provider,
    connectionMode: input.connectionMode || 'manual',
    status: input.status || 'not_connected',
    externalAccountId: input.externalAccountId || '',
    handle: input.handle || '',
    displayName: input.displayName || '',
    scopes: Array.isArray(input.scopes) ? [...input.scopes] : [],
    connectedAt: input.connectedAt || null,
    lastAttemptAt: input.lastAttemptAt || null,
    lastSuccessAt: input.lastSuccessAt || null,
    lastSubmissionCursor: input.lastSubmissionCursor || null,
    dataCoverage: Array.isArray(input.dataCoverage) ? [...input.dataCoverage] : [],
    lastError: input.lastError || '',
    termsReviewedAt: input.termsReviewedAt || '2026-12-05',
    ratingHistory: Array.isArray(input.ratingHistory) ? [...input.ratingHistory] : [],
    profileStats: input.profileStats && typeof input.profileStats === 'object' ? { ...input.profileStats } : null
  };
}

export function createPlatformSubmission(input = {}) {
  const provider = String(input.provider || 'unknown').trim().toLowerCase();
  const extSubId = String(input.externalSubmissionId || '').trim();
  const id = input.id || `${provider}:${extSubId || createStableId('sub', `${provider}|${input.title || ''}|${input.submittedAt || ''}`)}`;
  return {
    id,
    provider,
    externalSubmissionId: extSubId,
    externalAccountId: input.externalAccountId || '',
    canonicalProblemId: input.canonicalProblemId || '',
    externalProblemId: input.externalProblemId || '',
    problemSlug: input.problemSlug || '',
    title: String(input.title || '').trim(),
    submittedAt: input.submittedAt || new Date().toISOString(),
    language: input.language || '',
    verdict: input.verdict || '',
    accepted: Boolean(input.accepted),
    runtimeMs: input.runtimeMs ?? null,
    memoryBytes: input.memoryBytes ?? null,
    runtimePercentile: input.runtimePercentile ?? null,
    memoryPercentile: input.memoryPercentile ?? null,
    sourceUrl: input.sourceUrl || '',
    rawSourceRef: input.rawSourceRef || '',
    importedAt: input.importedAt || new Date().toISOString(),
    lastSeenAt: input.lastSeenAt || new Date().toISOString()
  };
}

export function createLearningResource(input = {}) {
  return {
    id: input.id || createStableId('res', `${input.subject || 'general'}|${input.title || ''}`),
    subject: input.subject || 'DSA',
    roadmapTopicIds: Array.isArray(input.roadmapTopicIds) ? [...input.roadmapTopicIds] : [],
    kind: input.kind || 'youtube_playlist',
    title: String(input.title || '').trim(),
    creator: input.creator || '',
    url: input.url || '',
    playlistId: input.playlistId || '',
    channelUrl: input.channelUrl || '',
    fallbackSearchUrl: input.fallbackSearchUrl || '',
    language: input.language || 'English',
    level: input.level || 'Beginner',
    priority: Number(input.priority) || 2,
    orderInSubject: Number(input.orderInSubject) || 1,
    provenance: input.provenance || 'candidate',
    evidence: Array.isArray(input.evidence) ? input.evidence.map((e) => ({ ...e })) : [],
    verification: {
      status: input.verification?.status || 'link_pending',
      checkedAt: input.verification?.checkedAt || null,
      method: input.verification?.method || null,
      note: input.verification?.note || ''
    },
    addedBy: input.addedBy || 'user',
    updatedAt: input.updatedAt || new Date().toISOString()
  };
}

export function createResourceProgress(input = {}) {
  const resourceId = input.resourceId || '';
  const videoId = input.videoId || '';
  const id = input.id || (videoId ? `${resourceId}::${videoId}` : `${resourceId}::root`);
  return {
    id,
    resourceId,
    videoId: videoId || undefined,
    status: input.status || 'not_started',
    doneAt: input.doneAt || null,
    notes: input.notes || '',
    section: input.section || '',
    updatedAt: input.updatedAt || new Date().toISOString()
  };
}

export function createProject(input = {}) {
  const demoUrl = input.demoUrl || input.liveUrl || '';
  return {
    id: input.id || createStableId('proj', input.githubFullName || input.repoUrl || input.slug || input.name || 'project'),
    source: input.source || (input.githubFullName ? 'github' : 'manual'),
    githubFullName: input.githubFullName || '',
    name: String(input.name || '').trim(),
    slug: input.slug || slugify(input.name),
    repoUrl: input.repoUrl || '',
    demoUrl,
    liveUrl: demoUrl,
    description: input.description || '',
    primaryLanguage: input.primaryLanguage || '',
    techStack: Array.isArray(input.techStack) ? [...input.techStack] : [],
    priorityGroup: input.priorityGroup || 'second',
    status: input.status || 'Audit',
    tier: input.tier ?? null,
    decision: input.decision || 'unreviewed',
    decisionReason: input.decisionReason || '',
    targetRoleAlignment: Array.isArray(input.targetRoleAlignment) ? [...input.targetRoleAlignment] : [],
    targetRoleFit: Array.isArray(input.targetRoleFit)
      ? [...input.targetRoleFit]
      : Array.isArray(input.targetRoleAlignment)
        ? [...input.targetRoleAlignment]
        : [],
    estimatedHoursToFinish: input.estimatedHoursToFinish ?? null,
    learningSubjects: Array.isArray(input.learningSubjects) ? [...input.learningSubjects] : [],
    privacyReviewed: Boolean(input.privacyReviewed),
    hasConfidentialDataWarning: Boolean(input.hasConfidentialDataWarning),
    hasAuditedFiles: Boolean(input.hasAuditedFiles),
    checklist: input.checklist || {},
    resumeReady: Boolean(input.resumeReady || input.status === 'Portfolio ready'),
    notes: input.notes || '',
    nextAction: input.nextAction || '',
    visibility: input.visibility || 'unknown',
    createdAt: input.createdAt || null,
    lastPushAt: input.lastPushAt || null,
    sizeKb: input.sizeKb ?? null,
    commitCount: input.commitCount ?? null,
    lastAuditedAt: input.lastAuditedAt || null,
    lastSyncedAt: input.lastSyncedAt || null,
    updatedAt: input.updatedAt || new Date().toISOString()
  };
}

export function createProjectMilestone(input = {}) {
  return {
    id: input.id || createStableId('pmil', `${input.projectId || ''}|${input.title || ''}`),
    projectId: input.projectId || '',
    title: String(input.title || '').trim(),
    status: input.status || 'pending',
    dueDate: input.dueDate || '',
    completedAt: input.completedAt || null,
    evidenceUrl: input.evidenceUrl || '',
    notes: input.notes || ''
  };
}

export function createCredential(input = {}) {
  return {
    id: input.id || createStableId('cred', `${input.provider || ''}|${input.name || ''}`),
    provider: String(input.provider || '').trim(),
    name: String(input.name || '').trim(),
    roleAlignment: input.roleAlignment || '',
    costModel: input.costModel || 'unknown',
    examCostNote: input.examCostNote || '',
    eligibilityStatus: input.eligibilityStatus || 'unverified',
    enrollmentStatus: input.enrollmentStatus || 'not_started',
    credentialUrl: input.credentialUrl || '',
    verifiedDate: input.verifiedDate || null,
    verificationStatus: input.verificationStatus || 'unverified',
    lastCheckedAt: input.lastCheckedAt || null,
    isHighSignal: Boolean(input.isHighSignal),
    notes: input.notes || ''
  };
}

export function createRefreshRun(input = {}) {
  const nowIso = new Date().toISOString();
  return {
    id: input.id || createStableId('refr', `${input.trigger || 'manual'}|${input.startedAt || nowIso}`),
    startedAt: input.startedAt || nowIso,
    completedAt: input.completedAt || nowIso,
    trigger: input.trigger || 'manual',
    overallStatus: input.overallStatus || 'success',
    counts: {
      new: Number(input.counts?.new) || 0,
      updated: Number(input.counts?.updated) || 0,
      confirmedActive: Number(input.counts?.confirmedActive) || 0,
      closedOrExpired: Number(input.counts?.closedOrExpired) || 0,
      duplicatesLinked: Number(input.counts?.duplicatesLinked) || 0,
      ineligibleFiltered: Number(input.counts?.ineligibleFiltered) || 0,
      manualReview: Number(input.counts?.manualReview) || 0,
      failedSources: Number(input.counts?.failedSources) || 0
    },
    sourceResults: Array.isArray(input.sourceResults) ? [...input.sourceResults] : []
  };
}

export function createUserPreferences(input = {}) {
  return {
    weeklyTargets: {
      applicationsPerWeek: Number(input.weeklyTargets?.applicationsPerWeek) || 15,
      outreachPerWeek: Number(input.weeklyTargets?.outreachPerWeek) || 5,
      dsaPerWeek: Number(input.weeklyTargets?.dsaPerWeek) || 10,
      portfolioMilestonesPerWeek: Number(input.weeklyTargets?.portfolioMilestonesPerWeek) || 1
    },
    dailyTimeAllocationHours: input.dailyTimeAllocationHours || {
      jobDiscoveryAndApps: 1.5,
      dsaAndCoding: 1.5,
      sqlCoreCsAndRolePrep: 1.0,
      projectImprovement: 1.0,
      interviewPrepAndRevision: 0.5
    },
    revisionIntervalsDays: Array.isArray(input.revisionIntervalsDays)
      ? [...input.revisionIntervalsDays]
      : [1, 3, 7, 14],
    weakPatternThresholdPct: Number(input.weakPatternThresholdPct) || 50,
    sqlWeakThresholdPct: Number(input.sqlWeakThresholdPct) || 50,
    targetRoles: Array.isArray(input.targetRoles) ? [...input.targetRoles] : [],
    preferredVideoLanguage: input.preferredVideoLanguage || 'both',
    jobSearchProfile: {
      ...DEFAULT_JOB_SEARCH_PROFILE,
      ...(input.jobSearchProfile || {})
    },
    dsaProfiles: {
      leetcode: input.dsaProfiles?.leetcode || '',
      hackerrank: input.dsaProfiles?.hackerrank || '',
      codeforces: input.dsaProfiles?.codeforces || ''
    },
    freshnessWindowHours: Number(input.freshnessWindowHours) || 48,
    lastBackupAt: input.lastBackupAt ?? null,
    backupReminderHours: Number(input.backupReminderHours) || 48,
    backupReminderMutationThreshold: Number(input.backupReminderMutationThreshold) || 10,
    includeRedditInScan: input.includeRedditInScan !== undefined ? Boolean(input.includeRedditInScan) : true,
    enabledRedditCommunities: Array.isArray(input.enabledRedditCommunities)
      ? input.enabledRedditCommunities.map((c) => ({ ...c }))
      : null,
    socialSearches: Array.isArray(input.socialSearches)
      ? input.socialSearches.map((s) => ({ ...s }))
      : null,
    applicationsViewMode: input.applicationsViewMode || null,
    applicationsColumns: Array.isArray(input.applicationsColumns)
      ? [...input.applicationsColumns]
      : null
  };
}

/**
 * Non-destructive source-refresh merge for a single canonical Job record.
 * Never overwrites user-owned fields or downgrades applicationStatus.
 */
export function mergeJobSourceUpdate(existingJob, incomingJob) {
  const canonicalId = deriveCanonicalJobId(existingJob || incomingJob);
  const existingSources = Array.isArray(existingJob?.sources) ? existingJob.sources : [];
  const incomingSources = Array.isArray(incomingJob?.sources) ? incomingJob.sources : [];

  const sourceMap = new Map();
  for (const src of [...existingSources, ...incomingSources]) {
    const normalizedSrc = createJobSource({ ...src, canonical_job_id: canonicalId });
    const dedupKey = `${normalizedSrc.sourceType}|${normalizedSrc.externalJobId || normalizedSrc.requisitionId || normalizedSrc.sourceUrl}`;
    const prev = sourceMap.get(dedupKey);
    sourceMap.set(dedupKey, prev ? { ...prev, ...normalizedSrc, id: prev.id } : normalizedSrc);
  }

  const merged = {
    ...existingJob,
    canonical_job_id: canonicalId,
    id: existingJob?.id || canonicalId,
    sources: Array.from(sourceMap.values())
  };

  for (const field of JOB_SOURCE_OWNED_FIELDS) {
    if (incomingJob && incomingJob[field] !== undefined && incomingJob[field] !== '') {
      merged[field] = incomingJob[field];
    }
  }

  // Always preserve user-owned fields & stronger application status
  merged.applicationStatus = getStrongerApplicationStatus(
    existingJob?.applicationStatus,
    incomingJob?.applicationStatus
  );
  merged.saved = Boolean(existingJob?.saved || merged.applicationStatus === 'Saved');
  merged.notes = existingJob?.notes || incomingJob?.notes || '';
  merged.userTags = Array.isArray(existingJob?.userTags) ? [...existingJob.userTags] : [];
  merged.verificationLevel =
    existingJob?.verificationLevel === 'manually_confirmed' || existingJob?.verificationLevel === 'link_checked'
      ? existingJob.verificationLevel
      : incomingJob?.verificationLevel || existingJob?.verificationLevel || 'unverified';
  merged.benchmarkNote = existingJob?.benchmarkNote ?? incomingJob?.benchmarkNote ?? null;
  merged.humanConfirmations = Array.isArray(existingJob?.humanConfirmations)
    ? [...existingJob.humanConfirmations]
    : [];
  merged.userOverrides = existingJob?.userOverrides ? { ...existingJob.userOverrides } : {};
  merged.sourceSnapshot = {
    company: merged.company,
    title: merged.title,
    location: merged.location,
    officialApplicationUrl: merged.officialApplicationUrl,
    capturedAt: incomingJob?.lastChecked || new Date().toISOString()
  };

  return merged;
}

/**
 * Non-destructive playlist metadata refresh: preserves user-owned video completion/notes.
 */
export function mergePlaylistMetadata(existingPlaylist, existingVideos = [], incomingPlaylist, incomingVideos = []) {
  const nextPlaylist = {
    ...createPlaylist(existingPlaylist || incomingPlaylist),
    ...incomingPlaylist,
    id: existingPlaylist?.id || incomingPlaylist?.id
  };

  const existingByVideoKey = new Map();
  for (const v of existingVideos) {
    const key = v.videoId || v.url || v.id;
    existingByVideoKey.set(key, v);
  }

  const seenKeys = new Set();
  const mergedVideos = [];

  for (const inc of incomingVideos) {
    const key = inc.videoId || inc.url || inc.id;
    seenKeys.add(key);
    const prev = existingByVideoKey.get(key);
    if (prev) {
      const strongStatus = getStrongerVideoStatus(prev.status, inc.status || 'not_started');
      const completed = Boolean(prev.completed || strongStatus === 'completed');
      mergedVideos.push({
        ...prev,
        title: inc.title || prev.title,
        position: inc.position ?? prev.position,
        duration: inc.duration || prev.duration,
        thumbnailUrl: inc.thumbnailUrl || prev.thumbnailUrl,
        url: inc.url || prev.url,
        status: completed ? 'completed' : strongStatus,
        completed,
        watchedDate: prev.watchedDate,
        notes: prev.notes,
        unavailable: false
      });
    } else {
      mergedVideos.push(createPlaylistVideo({ ...inc, playlistId: nextPlaylist.id }));
    }
  }

  for (const prev of existingVideos) {
    const key = prev.videoId || prev.url || prev.id;
    if (!seenKeys.has(key)) {
      mergedVideos.push({ ...prev, unavailable: true });
    }
  }

  return { playlist: nextPlaylist, videos: mergedVideos };
}
