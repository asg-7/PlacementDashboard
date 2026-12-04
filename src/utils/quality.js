/**
 * Quality-Application and Verification Helpers (§17, §4.6, §3)
 */

export const APPLICATION_STATUSES = [
  'To review',
  'Discovered',
  'Saved',
  'Ready to apply',
  'Verified',
  'Referral Requested',
  'Applied',
  'Assessment',
  'OA Scheduled',
  'OA Completed',
  'Technical interview',
  'Technical Interview',
  'Managerial Interview',
  'HR / final round',
  'HR',
  'Offer',
  'Accepted',
  'Rejected',
  'Withdrawn',
  'Closed',
  'No response',
  'Expired'
];

export const PPO_EVIDENCE_OPTIONS = [
  'Documented',
  'Credible but incomplete',
  'Unverified',
  'No PPO pathway'
];

export const SUBMITTED_STATUSES = new Set([
  'Applied',
  'Assessment',
  'OA Scheduled',
  'OA Completed',
  'Technical interview',
  'Technical Interview',
  'Managerial Interview',
  'HR / final round',
  'HR',
  'Offer',
  'Accepted'
]);

export const ACTIVE_PROCESS_STATUSES = new Set([
  'Applied',
  'Assessment',
  'OA Scheduled',
  'OA Completed',
  'Technical interview',
  'Technical Interview',
  'Managerial Interview',
  'HR / final round',
  'HR'
]);

export const AWAITING_FOLLOWUP_STATUSES = new Set([
  'Referral Requested',
  'Applied',
  'Assessment',
  'OA Scheduled',
  'OA Completed',
  'Technical interview',
  'Technical Interview',
  'Managerial Interview',
  'HR / final round',
  'HR'
]);

export const OUTCOME_TERMINAL_STATUSES = new Set([
  'Accepted',
  'Rejected',
  'Withdrawn',
  'Closed',
  'No response',
  'Expired'
]);

/**
 * Checks whether an application counts as a submitted application (never Saved/Discovered/Expired).
 * Note: Rejected/Withdrawn/Closed/No response records only count as submitted if dateApplied is recorded.
 */
export function isSubmittedApplication(app) {
  if (!app) return false;
  if (SUBMITTED_STATUSES.has(app.status)) return true;
  if (
    (app.status === 'Rejected' ||
      app.status === 'Withdrawn' ||
      app.status === 'Closed' ||
      app.status === 'No response') &&
    Boolean(app.dateApplied)
  ) {
    return true;
  }
  return false;
}

/**
 * Evaluates whether an application meets all five §17 quality-application criteria.
 * @param {object} app
 * @returns {{ isQuality: boolean, missing: string[] }}
 */
export function evaluateQualityApplication(app) {
  const missing = [];
  if (!app) {
    return { isQuality: false, missing: ['Application record missing'] };
  }

  // 1. Status is Applied or later stage (or Rejected after applying)
  if (!isSubmittedApplication(app)) {
    missing.push('Status must be Applied or a later stage');
  }

  // 2. Verification level is link_checked or manually_confirmed
  if (app.verificationLevel !== 'link_checked' && app.verificationLevel !== 'manually_confirmed') {
    missing.push('Verification level must be link_checked or manually_confirmed');
  }

  // 3. Resume version recorded
  if (!app.resumeVersion || !String(app.resumeVersion).trim()) {
    missing.push('Resume version must be recorded');
  }

  // 4. At least one of: referral requested, tailored cover letter, customised resume
  const hasTailoring = Boolean(
    app.referralRequested ||
      app.tailoredCoverLetter ||
      app.customisedResume ||
      (app.referralContact && String(app.referralContact).trim())
  );
  if (!hasTailoring) {
    missing.push('Requires referral requested, tailored cover letter, or customised resume');
  }

  // 5. Company research note of at least one meaningful line
  const researchNote = String(app.companyResearchNote || '').trim();
  if (researchNote.length < 5) {
    missing.push('Company research note (at least one meaningful line) required');
  }

  return {
    isQuality: missing.length === 0,
    missing
  };
}

/**
 * Computes staleness flags for jobs and feeds (§4.6, §10).
 */
export function isJobVerificationStale(lastCheckedIso, now = new Date()) {
  if (!lastCheckedIso) return false;
  const checked = new Date(lastCheckedIso);
  if (Number.isNaN(checked.getTime())) return false;
  return now.getTime() - checked.getTime() > 7 * 24 * 60 * 60 * 1000;
}

export function isFeedRefreshStale(lastRefreshIso, now = new Date()) {
  if (!lastRefreshIso) return true;
  const refreshed = new Date(lastRefreshIso);
  if (Number.isNaN(refreshed.getTime())) return true;
  return now.getTime() - refreshed.getTime() > 24 * 60 * 60 * 1000;
}

export function isHackathonStale(lastVerifiedIso, now = new Date()) {
  if (!lastVerifiedIso) return true;
  const verified = new Date(lastVerifiedIso);
  if (Number.isNaN(verified.getTime())) return true;
  return now.getTime() - verified.getTime() > 14 * 24 * 60 * 60 * 1000;
}
