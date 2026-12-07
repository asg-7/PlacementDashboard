import { classifyLocationPriority } from './jobParser.js';
import { deriveCanonicalJobId } from './canonicalModel.js';
import { isSubmittedApplication } from '../utils/quality.js';

export const SCORE_WEIGHTS = {
  eligibility: 30,
  roleAlignment: 20,
  location: 15,
  freshness: 15,
  skillOverlap: 10,
  compensation: 5,
  sourceQuality: 5
};

const PRIORITY_ROLE_FAMILIES = new Set([
  'Data/AI',
  'Backend',
  'Data Engineering',
  'Data Analytics',
  'Applied Machine Learning',
  'Backend Development'
]);

const ADJACENT_ROLE_FAMILIES = new Set([
  'Python',
  'Java',
  'Frontend',
  'DevOps/Cloud',
  'QA/Support',
  'General SDE',
  'Software Engineering',
  'Solutions Engineering',
  'QA and Industrial Technology'
]);

const APPLIED_JOB_STATUSES = new Set([
  'Applied',
  'Assessment',
  'OA Scheduled',
  'OA Completed',
  'Technical Interview',
  'Technical interview',
  'Managerial Interview',
  'HR',
  'HR / final round',
  'Offer',
  'Accepted',
  'Rejected',
  'Withdrawn'
]);

export function getJobApplicationState(job, applications = []) {
  const cid = job.canonical_job_id || job.id;
  const linked = applications.find(
    (a) =>
      !a.archived &&
      (a.jobId === cid ||
        (job.officialApplicationUrl &&
          a.jobUrl &&
          a.jobUrl.trim().toLowerCase() === job.officialApplicationUrl.trim().toLowerCase()) ||
        (a.company &&
          job.company &&
          a.company.trim().toLowerCase() === job.company.trim().toLowerCase() &&
          a.role &&
          job.title &&
          a.role.trim().toLowerCase() === job.title.trim().toLowerCase()))
  );

  if (linked) {
    if (isSubmittedApplication(linked) || linked.status === 'Rejected' || linked.status === 'Withdrawn') {
      return { applied: true, status: linked.status, applicationId: linked.id };
    }
    return { applied: false, status: linked.status || 'Saved', applicationId: linked.id };
  }

  if (APPLIED_JOB_STATUSES.has(job.applicationStatus)) {
    return { applied: true, status: job.applicationStatus, applicationId: null };
  }

  return {
    applied: false,
    status: job.saved || job.applicationStatus === 'Saved' ? 'Saved' : 'Not applied',
    applicationId: null
  };
}

function scoreEligibility(label) {
  switch (label) {
    case 'eligible':
      return { points: 30, reason: 'Confirmed 2027 graduate profile meets criteria (Eligible)' };
    case 'likely_eligible':
      return { points: 22, reason: 'Entry-level / 2027 batch signal matched (Likely eligible)' };
    case 'internship_ppo_verified':
      return { points: 18, reason: 'Internship with documented PPO pathway' };
    case 'internship_ppo_unclear':
      return { points: 10, reason: 'Internship without verified PPO pathway' };
    case 'unclear':
      return { points: 8, reason: 'Ambiguous eligibility wording — needs confirmation' };
    default:
      return { points: 0, reason: `Excluded eligibility status (${label || 'unknown'})` };
  }
}

function scoreRoleAlignment(roleFamily) {
  if (PRIORITY_ROLE_FAMILIES.has(roleFamily)) {
    return { points: 20, reason: `High-priority role family (${roleFamily})` };
  }
  if (ADJACENT_ROLE_FAMILIES.has(roleFamily)) {
    return { points: 12, reason: `Adjacent IT/engineering role family (${roleFamily})` };
  }
  return { points: 0, reason: 'Role family unknown or outside target tracks' };
}

function scoreLocation(rawLocation) {
  const info = classifyLocationPriority(rawLocation);
  switch (info.priorityRank) {
    case 1:
      return { points: 15, reason: 'Preferred city: Bengaluru (#1)' };
    case 2:
      return { points: 13, reason: 'Secondary city: Hyderabad (#2)' };
    case 3:
      return { points: 10, reason: 'Pune (#3)' };
    case 4:
      return { points: 9, reason: 'Chennai (#4)' };
    case 5:
      return { points: 8, reason: 'Mumbai (#5)' };
    case 6:
      return { points: 7, reason: 'NCR (#6)' };
    case 8:
      return { points: 10, reason: 'Remote — India' };
    case 7:
      return { points: 4, reason: `Other Indian location (${info.normalizedLocation})` };
    default:
      return { points: 0, reason: 'Location missing or outside India (no match bonus)' };
  }
}

function scoreFreshness(job, now) {
  const refIso = job.last_confirmed_active_date || job.lastConfirmedActive || job.postingDate || job.posted_date || job.discovered_date || job.discoveredDate || job.firstSeen;
  if (!refIso) {
    return { points: 0, reason: 'Freshness timestamp unknown', ageHours: null };
  }
  const dt = new Date(refIso);
  if (Number.isNaN(dt.getTime())) {
    return { points: 0, reason: 'Invalid freshness timestamp', ageHours: null };
  }
  const ageHours = Math.max(0, (now.getTime() - dt.getTime()) / (1000 * 60 * 60));
  if (ageHours <= 24) {
    return { points: 15, reason: 'Confirmed active/posted within 24 hours', ageHours };
  }
  if (ageHours <= 48) {
    return { points: 13, reason: 'Within 48-hour freshness window', ageHours };
  }
  if (ageHours <= 72) {
    return { points: 10, reason: 'Posted/confirmed 2–3 days ago', ageHours };
  }
  if (ageHours <= 7 * 24) {
    return { points: 7, reason: 'Posted/confirmed 4–7 days ago', ageHours };
  }
  if (ageHours <= 14 * 24) {
    return { points: 4, reason: 'Posted/confirmed 8–14 days ago', ageHours };
  }
  return { points: 0, reason: 'Older than 14 days', ageHours };
}

function scoreSkillOverlap(job, settings = {}) {
  const verifiedSkills = Array.isArray(settings.verifiedSkills)
    ? settings.verifiedSkills.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
    : [];
  const jobSkills = Array.isArray(job.skills) ? job.skills : [];

  if (verifiedSkills.length === 0) {
    return {
      points: 0,
      matchedSkills: [],
      reason: 'Candidate verified skills not confirmed in Settings (0 bonus — no unverified inference)'
    };
  }
  if (jobSkills.length === 0) {
    return {
      points: 0,
      matchedSkills: [],
      reason: 'No required skills extracted from JD'
    };
  }

  const matched = jobSkills.filter((js) =>
    verifiedSkills.some((vs) => js.toLowerCase().includes(vs) || vs.includes(js.toLowerCase()))
  );
  if (matched.length === 0) {
    return { points: 0, matchedSkills: [], reason: '0 overlapping skills with verified profile' };
  }

  const points = Math.min(10, matched.length >= 4 ? 10 : matched.length * 3);
  return {
    points,
    matchedSkills: matched,
    reason: `Matched verified profile skills: ${matched.join(', ')}`
  };
}

function scoreCompensation(job, settings = {}) {
  const minTarget = Number(settings.minCompensationLpa) || 7;
  const status = job.salaryStatus || 'undisclosed';
  const rangeText = String(job.disclosedSalaryRange || '');

  if (status === 'undisclosed' || status === 'unknown' || status === 'conflicting' || !rangeText) {
    return { points: 0, reason: `Salary ${status} (no inferred compensation bonus)` };
  }

  const nums = [...rangeText.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  if (nums.length > 0 && /lpa/i.test(rangeText)) {
    const maxVal = Math.max(...nums);
    if (maxVal >= minTarget) {
      return { points: 5, reason: `Disclosed (${rangeText}) meets ₹${minTarget}+ LPA target` };
    }
    return { points: 2, reason: `Disclosed (${rangeText}) below ₹${minTarget} LPA target` };
  }

  return { points: 3, reason: `Disclosed compensation (${rangeText})` };
}

const SOCIAL_PROVIDERS = new Set(['reddit', 'x_twitter', 'dailyfreshjobs']);

export function isSocialLeadJob(job = {}) {
  const sources = Array.isArray(job.sources) ? job.sources : [];
  const hasVerifiedAtsSource = sources.some(
    (s) => s.sourceClass === 'employer_ats' || s.sourceType === 'ats_public' || s.sourceType === 'api_fed'
  );
  if (hasVerifiedAtsSource || job.sourceType === 'api_fed' || job.sourceType === 'ats_public') {
    return false;
  }
  if (job.leadKind) return true;
  if (SOCIAL_PROVIDERS.has(String(job.provider || '').toLowerCase())) return true;
  return sources.some((s) => SOCIAL_PROVIDERS.has(String(s.provider || '').toLowerCase()));
}

function scoreSourceQuality(job) {
  const socialLead = isSocialLeadJob(job);
  if (!socialLead && (job.sourceType === 'api_fed' || job.verificationLevel === 'auto_verified')) {
    return { points: 5, reason: 'Verified public ATS/company feed' };
  }
  if (job.verificationLevel === 'manually_confirmed' || job.verificationLevel === 'link_checked') {
    return { points: 3, reason: `Verified job URL (${job.verificationLevel})` };
  }
  if (socialLead) {
    return { points: 0, reason: 'Unverified social lead (fetch != employer verification)' };
  }
  return { points: 0, reason: 'Unverified manual entry' };
}

export function scoreJobForShortlist(job, context = {}) {
  const { settings = {}, applications = [], now = new Date(), roleFamily } = context;
  const appState = getJobApplicationState(job, applications);

  const elig = scoreEligibility(job.eligibilityResult);
  const effectiveFamily = roleFamily || job.roleFamily || job.roleFitResult || 'Unknown';
  const role = scoreRoleAlignment(effectiveFamily);
  const loc = scoreLocation(job.location);
  const fresh = scoreFreshness(job, now);
  const skills = scoreSkillOverlap(job, settings);
  const comp = scoreCompensation(job, settings);
  const src = scoreSourceQuality(job);

  const totalScore = Math.min(
    100,
    elig.points + role.points + loc.points + fresh.points + skills.points + comp.points + src.points
  );

  const breakdown = [
    { dimension: 'Eligibility', points: elig.points, maxPoints: SCORE_WEIGHTS.eligibility, reason: elig.reason },
    { dimension: 'Role Alignment', points: role.points, maxPoints: SCORE_WEIGHTS.roleAlignment, reason: role.reason },
    { dimension: 'Location Match', points: loc.points, maxPoints: SCORE_WEIGHTS.location, reason: loc.reason },
    { dimension: 'Freshness (48h+)', points: fresh.points, maxPoints: SCORE_WEIGHTS.freshness, reason: fresh.reason },
    { dimension: 'Verified Skill Overlap', points: skills.points, maxPoints: SCORE_WEIGHTS.skillOverlap, reason: skills.reason },
    { dimension: 'Compensation Signal', points: comp.points, maxPoints: SCORE_WEIGHTS.compensation, reason: comp.reason },
    { dimension: 'Source Quality', points: src.points, maxPoints: SCORE_WEIGHTS.sourceQuality, reason: src.reason }
  ];

  const deductions = breakdown
    .filter((b) => b.points < b.maxPoints)
    .map((b) => `${b.dimension}: -${b.maxPoints - b.points} (${b.reason})`);

  const isExcludedEligibility =
    job.eligibilityResult === 'senior' ||
    job.eligibilityResult === 'not_eligible' ||
    job.eligibilityResult === 'likely_ineligible';

  const isClosedOrExpired = job.activeStatus === 'Closed' || job.activeStatus === 'Expired';
  const isDuplicateCollapsed = job.duplicateReviewStatus === 'merged_duplicate';
  const rawPostedDate = job.postingDate || job.posted_date || job.sourcePostedAt || '';
  const postedMs = rawPostedDate ? new Date(rawPostedDate).getTime() : NaN;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const isStalePosting =
    Number.isFinite(postedMs) &&
    Number.isFinite(nowMs) &&
    Math.floor((nowMs - postedMs) / 86400000) > 60;
  const socialLead = isSocialLeadJob(job);
  const isUnverifiedSocialLead =
    socialLead &&
    (job.leadKind === 'discussion' ||
      job.leadKind === 'referral' ||
      job.employerIdentityStatus === 'unconfirmed' ||
      job.leadReviewStatus === 'needs_review' ||
      (job.verificationLevel !== 'manually_confirmed' && job.verificationLevel !== 'link_checked'));

  const eligibleForTop10 =
    !appState.applied &&
    !isExcludedEligibility &&
    !isClosedOrExpired &&
    !isDuplicateCollapsed &&
    !isStalePosting &&
    !isUnverifiedSocialLead;

  return {
    canonicalJobId: deriveCanonicalJobId(job),
    totalScore,
    breakdown,
    deductions,
    matchedSkills: skills.matchedSkills,
    appState,
    eligibleForTop10,
    isStalePosting,
    freshnessTimestamp:
      job.last_confirmed_active_date ||
      job.lastConfirmedActive ||
      job.discovered_date ||
      job.discoveredDate ||
      job.firstSeen ||
      null,
    freshnessSortMs: fresh.ageHours === null ? Number.MAX_SAFE_INTEGER : fresh.ageHours,
    roleAlignmentPoints: role.points,
    eligibilityPoints: elig.points
  };
}

/**
 * Produces the deterministic Top 10 Jobs Today shortlist from real canonical jobs.
 * Never pads with fake jobs; explains exclusion counts when fewer than 10 qualify.
 */
export function buildTop10JobsToday(jobs = [], context = {}) {
  const { settings = {}, applications = [], now = new Date(), inferRoleFamilyFn } = context;

  const exclusionCounts = {
    applied: 0,
    seniorOrIneligible: 0,
    closedOrExpired: 0,
    duplicateCollapsed: 0,
    stalePosting: 0,
    socialLeadUnverified: 0
  };

  const candidates = [];
  for (const job of jobs) {
    const roleInfo = typeof inferRoleFamilyFn === 'function' ? inferRoleFamilyFn(job) : null;
    const scored = scoreJobForShortlist(job, {
      settings,
      applications,
      now,
      roleFamily: roleInfo?.family || job.roleFamily || job.roleFitResult
    });

    if (!scored.eligibleForTop10) {
      if (scored.appState.applied) exclusionCounts.applied += 1;
      else if (job.activeStatus === 'Closed' || job.activeStatus === 'Expired') exclusionCounts.closedOrExpired += 1;
      else if (job.duplicateReviewStatus === 'merged_duplicate') exclusionCounts.duplicateCollapsed += 1;
      else if (
        job.eligibilityResult === 'senior' ||
        job.eligibilityResult === 'not_eligible' ||
        job.eligibilityResult === 'likely_ineligible'
      ) {
        exclusionCounts.seniorOrIneligible += 1;
      } else if (scored.isStalePosting) {
        exclusionCounts.stalePosting += 1;
      } else {
        exclusionCounts.socialLeadUnverified += 1;
      }
      continue;
    }

    candidates.push({
      job,
      roleInfo,
      ...scored
    });
  }

  candidates.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (a.freshnessSortMs !== b.freshnessSortMs) return a.freshnessSortMs - b.freshnessSortMs;
    if (b.roleAlignmentPoints !== a.roleAlignmentPoints) return b.roleAlignmentPoints - a.roleAlignmentPoints;
    if (b.eligibilityPoints !== a.eligibilityPoints) return b.eligibilityPoints - a.eligibilityPoints;
    return String(a.canonicalJobId).localeCompare(String(b.canonicalJobId));
  });

  const top10 = candidates.slice(0, 10).map((item, idx) => ({
    rank: idx + 1,
    ...item
  }));

  let shortfallExplanation = '';
  if (top10.length < 10) {
    const socialNote =
      exclusionCounts.socialLeadUnverified > 0
        ? `, ${exclusionCounts.socialLeadUnverified} unverified social lead(s)`
        : '';
    const staleNote =
      exclusionCounts.stalePosting > 0
        ? `, ${exclusionCounts.stalePosting} stale (>60d)`
        : '';
    shortfallExplanation = `Showing ${top10.length} qualifying job(s) out of ${jobs.length} tracked (excluded ${exclusionCounts.seniorOrIneligible} senior/ineligible, ${exclusionCounts.applied} already applied, ${exclusionCounts.closedOrExpired} closed/expired${staleNote}${socialNote}).`;
  }

  return {
    items: top10,
    totalQualifying: candidates.length,
    totalEvaluated: jobs.length,
    exclusionCounts,
    shortfallExplanation
  };
}

/**
 * Returns social leads that need review or belong in a separate Social Leads queue
 * rather than verified Top 10 application recommendations.
 */
export function buildSocialLeadsQueue(jobs = []) {
  return (jobs || []).filter((job) => {
    if (!isSocialLeadJob(job)) return false;
    if (job.activeStatus === 'Closed' || job.activeStatus === 'Expired') return false;
    if (job.leadKind === 'discussion') return false;
    return true;
  });
}
