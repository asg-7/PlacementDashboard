import {
  createJob,
  createRefreshRun,
  deriveCanonicalJobId,
  getStrongerApplicationStatus
} from './canonicalModel.js';
import { classifyJobEligibility } from './jobClassifier.js';
import { classifyLocationPriority } from './jobParser.js';
import { findDuplicateMatch, pickPreferredApplyUrl } from './jobDeduplication.js';
import { prepareJobDescriptionForStorage, readJobDescription } from '../utils/jdCompression.js';

export const ACTIVE_LIFECYCLE_STATUSES = [
  'New',
  'Active',
  'Updated',
  'Closing soon',
  'Closed',
  'Expired',
  'Unverified',
  'Source error'
];

const CLOSING_SOON_MS = 72 * 60 * 60 * 1000;

export function computeFreshnessStatus(job, now = new Date(), { isNew = false, hasChanges = false, sourceFailed = false, isClosed = false } = {}) {
  if (isClosed) return 'Closed';

  if (job.applicationDeadline) {
    const deadline = new Date(`${String(job.applicationDeadline).slice(0, 10)}T23:59:59Z`);
    if (!Number.isNaN(deadline.getTime())) {
      const diff = deadline.getTime() - now.getTime();
      if (diff < 0) return 'Expired';
      if (diff <= CLOSING_SOON_MS) return 'Closing soon';
    }
  }

  if (sourceFailed) return 'Source error';
  if (job.sourceType === 'manual_only' && job.verificationLevel === 'unverified') return 'Unverified';
  if (isNew) return 'New';
  if (hasChanges) return 'Updated';
  return 'Active';
}

function normalizeIncomingFeedJob(rawJob, settings, nowIso) {
  const rawJd = rawJob.jobDescription || readJobDescription(rawJob);
  const storedJd = prepareJobDescriptionForStorage(rawJd, false);
  const elig = classifyJobEligibility(
    {
      title: rawJob.title,
      description: rawJd,
      location: rawJob.location,
      employmentType: rawJob.employmentType
    },
    settings
  );
  const locInfo = classifyLocationPriority(rawJob.location);

  const copy = { ...rawJob };
  delete copy.jobDescription;

  return createJob({
    ...copy,
    location: locInfo.normalizedLocation,
    locationPriorityRank: locInfo.priorityRank,
    jobDescriptionCompressed: storedJd.compressed,
    jdTruncated: storedJd.truncated,
    postingDate: rawJob.postingDate || rawJob.posted_date || '',
    posted_date: rawJob.posted_date || rawJob.postingDate || '',
    discoveredDate: rawJob.discoveredDate || rawJob.discovered_date || rawJob.firstSeen || nowIso,
    discovered_date: rawJob.discovered_date || rawJob.discoveredDate || rawJob.firstSeen || nowIso,
    lastChecked: rawJob.lastChecked || rawJob.last_checked_date || nowIso,
    last_checked_date: rawJob.last_checked_date || rawJob.lastChecked || nowIso,
    lastConfirmedActive: rawJob.lastConfirmedActive || rawJob.last_confirmed_active_date || nowIso,
    last_confirmed_active_date: rawJob.last_confirmed_active_date || rawJob.lastConfirmedActive || nowIso,
    eligibilityResult: elig.label,
    eligibilityDisplayLabel: elig.displayLabel,
    eligibilityExplanation: elig.explanation,
    eligibilityReasonCodes: elig.reasonCodes,
    eligibilityEvidence: elig.evidence,
    matchedJdText: elig.matchedText,
    eligibilityRuleApplied: elig.reasonCodes[0] || null,
    conflictingText: elig.conflictingText,
    missingUserInfo: elig.missingUserInfo,
    humanConfirmations: elig.humanConfirmations,
    joiningAfterGraduation: elig.joiningAfterGraduation,
    nowIso
  });
}

function mergeSources(existingSources = [], incomingSources = [], canonicalId) {
  const byKey = new Map();
  for (const s of [...existingSources, ...incomingSources]) {
    const key = `${s.provider || s.atsProvider || ''}|${s.sourceType}|${s.externalJobId || s.requisitionId || s.sourceUrl}`;
    const prev = byKey.get(key);
    byKey.set(
      key,
      prev
        ? { ...prev, ...s, id: prev.id, canonical_job_id: canonicalId, discoveredAt: prev.discoveredAt || s.discoveredAt }
        : { ...s, canonical_job_id: canonicalId }
    );
  }
  return Array.from(byKey.values());
}

/**
 * Non-destructive, idempotent client merge keyed by canonical_job_id + 5-tier dedup.
 * - Never overwrites user-owned fields (applicationStatus, saved, notes, userTags, verificationLevel, benchmarkNote)
 * - Never resets Applied/Saved/Rejected to New
 * - Retains Closed/Expired jobs in history
 * - Handles partial source failure safely (failed sources mark Source error, not Closed)
 */
export function mergeFeedSnapshotIntoState(state, feedData = {}, sourceHealthData = null, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const nowIso = options.nowIso || now.toISOString();
  const trigger = options.trigger || 'manual';
  const settings = state.settings || {};

  const rawFeedJobs = Array.isArray(feedData?.jobs) ? feedData.jobs : [];
  const healthSources = Array.isArray(sourceHealthData?.sources)
    ? sourceHealthData.sources
    : Array.isArray(feedData?.sourceHealth)
      ? feedData.sourceHealth
      : [];

  const healthyCompanies = new Set(
    healthSources
      .filter((s) => s.status === 'healthy' || s.status === 'low_yield' || s.ok === true)
      .map((s) => String(s.sourceName || '').toLowerCase())
  );
  const failedCompanies = new Set(
    healthSources
      .filter((s) => s.status === 'error' || s.status === 'runner_blocked' || s.ok === false)
      .map((s) => String(s.sourceName || '').toLowerCase())
  );

  // Normalize existing jobs first without mutating caller's state
  const workingJobs = (state.jobs || []).map((j) => {
    const cid = deriveCanonicalJobId(j);
    return {
      ...j,
      id: j.id || cid,
      canonical_job_id: cid,
      discovered_date: j.discovered_date || j.discoveredDate || j.firstSeen || nowIso
    };
  });

  const seenCanonicalIds = new Set();
  const counts = {
    new: 0,
    updated: 0,
    confirmedActive: 0,
    closedOrExpired: 0,
    duplicatesLinked: 0,
    ineligibleFiltered: 0,
    manualReview: 0,
    failedSources: failedCompanies.size
  };

  for (const rawInc of rawFeedJobs) {
    const inc = normalizeIncomingFeedJob(rawInc, settings, nowIso);
    if (inc.eligibilityResult === 'senior' || inc.eligibilityResult === 'not_eligible') {
      counts.ineligibleFiltered += 1;
    }

    const matchInfo = findDuplicateMatch(inc, workingJobs);

    if (!matchInfo) {
      const cid = deriveCanonicalJobId(inc);
      seenCanonicalIds.add(cid);
      const activeStatus = computeFreshnessStatus(inc, now, { isNew: true });
      workingJobs.push({
        ...inc,
        id: inc.id || cid,
        canonical_job_id: cid,
        posted_date: inc.postingDate || '',
        discovered_date: inc.discoveredDate || nowIso,
        last_checked_date: nowIso,
        last_confirmed_active_date: nowIso,
        activeStatus,
        applicationStatus: 'Discovered'
      });
      counts.new += 1;
      continue;
    }

    if (matchInfo.uncertain) {
      const cid = deriveCanonicalJobId(inc);
      seenCanonicalIds.add(cid);
      workingJobs.push({
        ...inc,
        id: inc.id || cid,
        canonical_job_id: cid,
        posted_date: inc.postingDate || '',
        discovered_date: inc.discoveredDate || nowIso,
        last_checked_date: nowIso,
        last_confirmed_active_date: nowIso,
        activeStatus: 'New',
        possibleDuplicateOf: matchInfo.match.canonical_job_id || matchInfo.match.id,
        possibleDuplicateSimilarity: Number(matchInfo.similarity.toFixed(2)),
        duplicateReviewStatus: 'possible_duplicate'
      });
      counts.new += 1;
      counts.manualReview += 1;
      continue;
    }

    const existing = matchInfo.match;
    const cid = existing.canonical_job_id || existing.id;
    const alreadySeenInThisRun = seenCanonicalIds.has(cid);
    seenCanonicalIds.add(cid);

    if (alreadySeenInThisRun) {
      counts.duplicatesLinked += 1;
    }

    const existingJd = readJobDescription(existing);
    const incomingJd = readJobDescription(inc);
    const hasChanges =
      (Boolean(incomingJd) && incomingJd !== existingJd) ||
      (Boolean(inc.title) && inc.title !== existing.title) ||
      (Boolean(inc.location) && inc.location !== existing.location);

    const activeStatus = computeFreshnessStatus(inc, now, { isNew: false, hasChanges });
    const isSavedOrApplied =
      (state.applications || []).some((a) => a.jobId === cid) ||
      (existing.applicationStatus && existing.applicationStatus !== 'Discovered');

    const nextStoredJd = prepareJobDescriptionForStorage(incomingJd || existingJd, isSavedOrApplied);

    const mergedSources = mergeSources(existing.sources || [], inc.sources || [], cid);
    const preferredApplyUrl = pickPreferredApplyUrl(existing, inc, mergedSources);
    const idx = workingJobs.indexOf(existing);
    workingJobs[idx] = {
      ...existing,
      // External / source-owned fields updated
      company: inc.company || existing.company,
      title: inc.title || existing.title,
      officialApplicationUrl: preferredApplyUrl,
      canonicalJobUrl: inc.canonicalJobUrl || existing.canonicalJobUrl,
      sourceUrl: existing.sourceUrl || inc.sourceUrl || '',
      leadKind: existing.leadKind || inc.leadKind || null,
      sourceAuthor: existing.sourceAuthor || inc.sourceAuthor || '',
      sourceAccount: existing.sourceAccount || inc.sourceAccount || '',
      sourcePostId: existing.sourcePostId || inc.sourcePostId || '',
      sourcePostedAt: existing.sourcePostedAt || inc.sourcePostedAt || null,
      employerIdentityStatus:
        existing.employerIdentityStatus === 'confirmed'
          ? 'confirmed'
          : inc.employerIdentityStatus || existing.employerIdentityStatus || null,
      leadReviewStatus: existing.leadReviewStatus || inc.leadReviewStatus || null,
      location: inc.location || existing.location,
      locationPriorityRank: inc.locationPriorityRank ?? existing.locationPriorityRank,
      workMode: inc.workMode !== 'unknown' ? inc.workMode : existing.workMode,
      employmentType: inc.employmentType || existing.employmentType,
      jobDescriptionCompressed: nextStoredJd.compressed,
      jdTruncated: nextStoredJd.truncated,
      postingDate: inc.postingDate || existing.postingDate || '',
      postingDateReliability: inc.postingDateReliability || existing.postingDateReliability || (inc.postingDate || existing.postingDate ? 'publish_date' : 'missing'),
      posted_date: inc.postingDate || existing.posted_date || existing.postingDate || '',
      requiredExperience: inc.requiredExperience || existing.requiredExperience || '',
      experienceBand: inc.experienceBand || existing.experienceBand || null,
      experienceEvidence: inc.experienceEvidence || existing.experienceEvidence || '',
      roleFitResult: inc.roleFitResult && inc.roleFitResult !== 'Other' ? inc.roleFitResult : existing.roleFitResult || 'Other',
      roleFamily: inc.roleFamily && inc.roleFamily !== 'Unknown' ? inc.roleFamily : existing.roleFamily || 'Unknown',
      seniority: inc.seniority && inc.seniority !== 'unknown' ? inc.seniority : existing.seniority || 'unknown',
      discovered_date: existing.discovered_date || existing.discoveredDate || existing.firstSeen || nowIso,
      discoveredDate: existing.discoveredDate || existing.discovered_date || existing.firstSeen || nowIso,
      lastChecked: nowIso,
      last_checked_date: nowIso,
      lastSeen: nowIso,
      lastConfirmedActive: nowIso,
      last_confirmed_active_date: nowIso,
      closedAt: null,
      activeStatus,
      sources: mergedSources,
      eligibilityResult: inc.eligibilityResult,
      eligibilityDisplayLabel: inc.eligibilityDisplayLabel,
      eligibilityExplanation: inc.eligibilityExplanation,
      eligibilityReasonCodes: inc.eligibilityReasonCodes,
      eligibilityEvidence: inc.eligibilityEvidence,
      matchedJdText: inc.matchedJdText,
      eligibilityRuleApplied: inc.eligibilityRuleApplied,
      conflictingText: inc.conflictingText,
      missingUserInfo: inc.missingUserInfo,
      humanConfirmations: inc.humanConfirmations,
      joiningAfterGraduation: inc.joiningAfterGraduation,
      sourceSnapshot: inc.sourceSnapshot,
      // Strictly preserve user-owned fields
      applicationStatus: getStrongerApplicationStatus(existing.applicationStatus, 'Discovered'),
      saved: Boolean(existing.saved || existing.applicationStatus === 'Saved'),
      notes: existing.notes || '',
      userTags: Array.isArray(existing.userTags) ? [...existing.userTags] : [],
      verificationLevel: existing.verificationLevel || inc.verificationLevel || 'unverified',
      benchmarkNote: existing.benchmarkNote ?? null,
      userOverrides: existing.userOverrides || {}
    };

    if (!alreadySeenInThisRun) {
      if (hasChanges) counts.updated += 1;
      else counts.confirmedActive += 1;
    }
  }

  // Handle closure & partial source failure for previously discovered API jobs
  for (let i = 0; i < workingJobs.length; i++) {
    const job = workingJobs[i];
    const cid = job.canonical_job_id || job.id;
    if (seenCanonicalIds.has(cid)) continue;

    // Only close/mark source error on automated feed jobs; manual jobs remain untouched unless expired
    if (job.sourceType === 'manual_only' || job.sourceType === 'url_capture') {
      const expStatus = computeFreshnessStatus(job, now);
      if (expStatus === 'Expired' && job.activeStatus !== 'Expired') {
        workingJobs[i] = { ...job, activeStatus: 'Expired', lastChecked: nowIso, last_checked_date: nowIso };
        counts.closedOrExpired += 1;
      }
      continue;
    }

    const coLower = String(job.company || '').toLowerCase();
    if (failedCompanies.has(coLower)) {
      workingJobs[i] = {
        ...job,
        activeStatus: 'Source error',
        lastChecked: nowIso,
        last_checked_date: nowIso
      };
    } else if (healthyCompanies.has(coLower) && rawFeedJobs.length > 0) {
      workingJobs[i] = {
        ...job,
        activeStatus: 'Closed',
        closedAt: job.closedAt || nowIso,
        lastChecked: nowIso,
        last_checked_date: nowIso
      };
      counts.closedOrExpired += 1;
    }
  }

  const allSourcesFailed =
    healthSources.length > 0 && healthyCompanies.size === 0 && failedCompanies.size === healthSources.length;
  const overallStatus = allSourcesFailed
    ? 'failed'
    : failedCompanies.size > 0
      ? 'partial_failure'
      : 'success';

  const lastSuccessfulRefresh =
    !allSourcesFailed && (feedData?.lastSuccessfulRefresh || rawFeedJobs.length > 0 || healthyCompanies.size > 0)
      ? feedData?.lastSuccessfulRefresh || nowIso
      : state.meta?.lastJobRefreshAt || null;

  const refreshRun = createRefreshRun({
    startedAt: nowIso,
    completedAt: nowIso,
    trigger,
    overallStatus,
    counts,
    sourceResults: healthSources
  });

  return {
    nextState: {
      ...state,
      meta: {
        ...state.meta,
        lastJobRefreshAt: lastSuccessfulRefresh,
        lastLoadedFeedAt: nowIso
      },
      jobs: workingJobs,
      refreshRuns: [refreshRun, ...(state.refreshRuns || [])].slice(0, 30)
    },
    refreshRun
  };
}
