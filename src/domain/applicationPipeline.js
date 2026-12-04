import {
  createApplication,
  createAssessment,
  createInterview,
  createOffer,
  normalizeUrlKey
} from './canonicalModel.js';
import {
  OUTCOME_TERMINAL_STATUSES,
  PPO_EVIDENCE_OPTIONS,
  SUBMITTED_STATUSES
} from '../utils/quality.js';

export const APPLICATION_PIPELINE_STAGES = [
  { id: 'To review', label: 'To review' },
  { id: 'Saved', label: 'Saved' },
  { id: 'Ready to apply', label: 'Ready to apply' },
  { id: 'Applied', label: 'Applied' },
  { id: 'Assessment', label: 'Assessment' },
  { id: 'Technical interview', label: 'Technical interview' },
  { id: 'HR / final round', label: 'HR / final round' },
  { id: 'Offer', label: 'Offer' },
  { id: 'Accepted', label: 'Accepted' },
  { id: 'Rejected', label: 'Rejected' },
  { id: 'Withdrawn', label: 'Withdrawn' },
  { id: 'Closed', label: 'Closed' },
  { id: 'No response', label: 'No response' }
];

export { PPO_EVIDENCE_OPTIONS };

export function normalizeTextKey(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function jobMatchesApplication(job, app) {
  if (!job || !app) return false;
  const jobCanonicalId = job.canonical_job_id || job.id;
  if (jobCanonicalId && app.jobId && app.jobId === jobCanonicalId) return true;
  const jobUrlKey = normalizeUrlKey(job.officialApplicationUrl || job.canonicalJobUrl || job.jobUrl);
  const appUrlKey = normalizeUrlKey(app.jobUrl);
  if (jobUrlKey && appUrlKey && jobUrlKey === appUrlKey) return true;
  const companyMatch = normalizeTextKey(job.company) && normalizeTextKey(job.company) === normalizeTextKey(app.company);
  const roleMatch = normalizeTextKey(job.title || job.role) && normalizeTextKey(job.title || job.role) === normalizeTextKey(app.role);
  return Boolean(companyMatch && roleMatch);
}

export function findMatchingApplications(applications = [], target = {}) {
  return (applications || []).filter((app) => {
    if (!app) return false;
    if (target.id && app.id === target.id) return false;
    if (target.jobId && app.jobId && target.jobId === app.jobId) return true;
    const tUrl = normalizeUrlKey(target.officialApplicationUrl || target.canonicalJobUrl || target.jobUrl);
    const aUrl = normalizeUrlKey(app.jobUrl);
    if (tUrl && aUrl && tUrl === aUrl) return true;
    const tComp = normalizeTextKey(target.company);
    const tRole = normalizeTextKey(target.title || target.role);
    return Boolean(
      tComp &&
      tRole &&
      tComp === normalizeTextKey(app.company) &&
      tRole === normalizeTextKey(app.role)
    );
  });
}

export function findActiveApplicationForJob(applications = [], target = {}) {
  const matches = findMatchingApplications(applications, target);
  if (matches.length === 0) return null;
  const active = matches.find((a) => !a.archived && !OUTCOME_TERMINAL_STATUSES.has(a.status));
  return active || null;
}

export function findLatestApplicationForJob(applications = [], target = {}) {
  const matches = findMatchingApplications(applications, target);
  if (matches.length === 0) return null;
  return matches.find((a) => !a.archived && !OUTCOME_TERMINAL_STATUSES.has(a.status)) || matches[matches.length - 1];
}

function appendStatusHistory(app, status, nowIso, note = '', extra = {}) {
  const list = Array.isArray(app.statusHistory) ? [...app.statusHistory] : [];
  list.push({
    status,
    changedAt: nowIso,
    note,
    ...extra
  });
  app.statusHistory = list;
}

function syncLinkedJobStatus(draft, app, status) {
  if (!Array.isArray(draft.jobs)) return;
  for (const job of draft.jobs) {
    if (jobMatchesApplication(job, app)) {
      job.applicationStatus = status;
      if (status === 'Saved' || SUBMITTED_STATUSES.has(status)) {
        job.saved = true;
      }
    }
  }
}

/**
 * Atomically marks an application (or creates one from a Job) as Applied after explicit user confirmation.
 * Never call automatically on URL open — only after user explicitly answers "Yes" to submission confirmation.
 */
export function confirmExternalSubmissionInDraft(
  draft,
  {
    job = null,
    applicationId = null,
    resumeVersion = '',
    notes = '',
    referralContact = '',
    source = '',
    nowIso = new Date().toISOString()
  } = {}
) {
  if (!draft) return null;
  if (!Array.isArray(draft.applications)) draft.applications = [];
  if (!Array.isArray(draft.jobs)) draft.jobs = [];

  const todayIso = nowIso.slice(0, 10);
  let targetApp = applicationId ? draft.applications.find((a) => a.id === applicationId) : null;

  if (!targetApp && job) {
    targetApp = findActiveApplicationForJob(draft.applications, {
      jobId: job.canonical_job_id || job.id,
      officialApplicationUrl: job.officialApplicationUrl || job.canonicalJobUrl,
      company: job.company,
      title: job.title
    });
  }

  if (targetApp) {
    targetApp.status = 'Applied';
    targetApp.dateApplied = targetApp.dateApplied || todayIso;
    targetApp.confirmationStatus = 'user_confirmed';
    targetApp.confirmedAt = nowIso;
    if (resumeVersion) {
      targetApp.resumeVersion = resumeVersion;
      targetApp.customisedResume = true;
    }
    if (referralContact) {
      targetApp.referralContact = referralContact;
    }
    if (notes) {
      targetApp.notes = targetApp.notes ? `${targetApp.notes}\n${notes}` : notes;
    }
    appendStatusHistory(
      targetApp,
      'Applied',
      nowIso,
      'User confirmed external application submission',
      { confirmationStatus: 'user_confirmed' }
    );
    syncLinkedJobStatus(draft, targetApp, 'Applied');
    return targetApp;
  }

  if (!job) return null;
  const canonicalId = job.canonical_job_id || job.id || '';
  const created = createApplication({
    jobId: canonicalId,
    company: job.company,
    role: job.title,
    jobUrl: job.officialApplicationUrl || job.canonicalJobUrl || '',
    jobDescriptionCompressed: job.jobDescriptionCompressed || '',
    location: job.location || '',
    employmentType: job.employmentType || 'full_time',
    salaryStatus: job.salaryStatus || 'undisclosed',
    salaryRange: job.disclosedSalaryRange || '',
    eligibilityResult: job.eligibilityResult || 'unclear',
    verificationLevel: job.verificationLevel || 'unverified',
    status: 'Applied',
    dateSaved: todayIso,
    dateApplied: todayIso,
    confirmationStatus: 'user_confirmed',
    resumeVersion,
    customisedResume: Boolean(resumeVersion),
    referralContact,
    source: source || job.sourceIdentifier || job.sourceType || 'Official / ATS',
    notes,
    internshipPpoStatus:
      job.employmentType === 'internship'
        ? job.eligibilityResult === 'internship_ppo_verified'
          ? 'Documented'
          : 'Unverified'
        : 'Unverified',
    statusHistory: [
      {
        status: 'Applied',
        changedAt: nowIso,
        note: 'User confirmed external application submission',
        confirmationStatus: 'user_confirmed'
      }
    ]
  });
  created.confirmedAt = nowIso;
  draft.applications.push(created);
  syncLinkedJobStatus(draft, created, 'Applied');
  return created;
}

export function confirmExternalSubmission(state, params = {}) {
  const cloned = {
    ...state,
    jobs: (state?.jobs || []).map((j) => ({ ...j })),
    applications: (state?.applications || []).map((a) => ({
      ...a,
      statusHistory: Array.isArray(a.statusHistory) ? a.statusHistory.map((h) => ({ ...h })) : []
    }))
  };
  const application = confirmExternalSubmissionInDraft(cloned, params);
  return { nextState: cloned, application };
}

/**
 * Transitions an existing application across PRD §6.1 stages while preserving full statusHistory
 * and keeping terminal outcomes (Rejected, Withdrawn, Closed, No response) preserved.
 */
export function transitionApplicationStatusInDraft(
  draft,
  applicationId,
  nextStatus,
  { note = '', nowIso = new Date().toISOString(), dateApplied = '', outcome = '' } = {}
) {
  if (!draft || !Array.isArray(draft.applications)) return null;
  const app = draft.applications.find((a) => a.id === applicationId);
  if (!app) return null;

  const todayIso = nowIso.slice(0, 10);
  if (app.status !== nextStatus) {
    app.status = nextStatus;
    appendStatusHistory(app, nextStatus, nowIso, note || `Stage updated to ${nextStatus}`);
  } else if (note) {
    appendStatusHistory(app, nextStatus, nowIso, note);
  }

  if (SUBMITTED_STATUSES.has(nextStatus) && !app.dateApplied) {
    app.dateApplied = dateApplied || todayIso;
    app.confirmationStatus = 'user_confirmed';
  }
  if (OUTCOME_TERMINAL_STATUSES.has(nextStatus)) {
    app.outcome = outcome || nextStatus;
    app.outcomeDate = app.outcomeDate || todayIso;
  }

  syncLinkedJobStatus(draft, app, nextStatus);
  return app;
}

/**
 * Explicitly records a new attempt/reapplication for the same canonical requisition
 * while preserving the prior attempt untouched in history.
 */
export function createReapplicationInDraft(
  draft,
  priorApplicationId,
  {
    resumeVersion = '',
    notes = '',
    status = 'Ready to apply',
    nowIso = new Date().toISOString()
  } = {}
) {
  if (!draft || !Array.isArray(draft.applications)) return null;
  const prior = draft.applications.find((a) => a.id === priorApplicationId);
  if (!prior) return null;

  const todayIso = nowIso.slice(0, 10);
  const existingAttempts = draft.applications.filter(
    (a) =>
      a.id === prior.id ||
      a.reapplicationOf === prior.id ||
      (prior.jobId && a.jobId === prior.jobId)
  );
  const nextAttempt = existingAttempts.reduce((max, item) => Math.max(max, Number(item.attemptNumber) || 1), 1) + 1;

  const reapp = createApplication({
    id: `app_re_${prior.id}_${nextAttempt}_${Date.now().toString(36)}`,
    jobId: prior.jobId,
    company: prior.company,
    role: prior.role,
    jobUrl: prior.jobUrl,
    jobDescriptionCompressed: prior.jobDescriptionCompressed,
    location: prior.location,
    employmentType: prior.employmentType,
    salaryStatus: prior.salaryStatus,
    salaryRange: prior.salaryRange,
    eligibilityResult: prior.eligibilityResult,
    verificationLevel: prior.verificationLevel,
    status,
    dateSaved: todayIso,
    dateApplied: '',
    confirmationStatus: 'unconfirmed',
    resumeVersion: resumeVersion || prior.resumeVersion || '',
    source: prior.source,
    notes: notes || `Reapplication attempt #${nextAttempt} linked to ${prior.id}`,
    internshipPpoStatus: prior.internshipPpoStatus || 'Unverified',
    statusHistory: [
      {
        status,
        changedAt: nowIso,
        note: `Explicit reapplication attempt #${nextAttempt} (prior attempt: ${prior.id})`
      }
    ]
  });
  reapp.reapplicationOf = prior.id;
  reapp.attemptNumber = nextAttempt;

  draft.applications.push(reapp);
  syncLinkedJobStatus(draft, reapp, status);
  return reapp;
}

export function upsertAssessmentInDraft(draft, payload = {}) {
  if (!draft) return null;
  if (!Array.isArray(draft.assessments)) draft.assessments = [];
  if (!Array.isArray(draft.applications)) draft.applications = [];

  const nowIso = payload.nowIso || new Date().toISOString();
  const app = draft.applications.find((a) => a.id === payload.applicationId);
  const existingIdx = payload.id ? draft.assessments.findIndex((a) => a.id === payload.id) : -1;

  const normalizedTopics = Array.isArray(payload.topics)
    ? payload.topics.filter(Boolean)
    : String(payload.topics || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  if (existingIdx >= 0) {
    const updated = {
      ...draft.assessments[existingIdx],
      ...payload,
      topics: normalizedTopics,
      updatedAt: nowIso
    };
    draft.assessments[existingIdx] = updated;
    return updated;
  }

  const record = createAssessment({
    ...payload,
    canonicalJobId: payload.canonicalJobId || app?.jobId || '',
    company: payload.company || app?.company || '',
    role: payload.role || app?.role || '',
    topics: normalizedTopics,
    createdAt: nowIso,
    updatedAt: nowIso
  });
  draft.assessments.push(record);
  if (app) {
    if (!Array.isArray(app.assessmentIds)) app.assessmentIds = [];
    if (!app.assessmentIds.includes(record.id)) app.assessmentIds.push(record.id);
    if (record.nextAction && !app.nextAction) app.nextAction = record.nextAction;
  }
  return record;
}

export function upsertInterviewInDraft(draft, payload = {}) {
  if (!draft) return null;
  if (!Array.isArray(draft.interviews)) draft.interviews = [];
  if (!Array.isArray(draft.applications)) draft.applications = [];

  const nowIso = payload.nowIso || new Date().toISOString();
  const app = draft.applications.find((a) => a.id === payload.applicationId);
  const existingIdx = payload.id ? draft.interviews.findIndex((i) => i.id === payload.id) : -1;

  const normalizedTopics = Array.isArray(payload.topics)
    ? payload.topics.filter(Boolean)
    : String(payload.topics || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  if (existingIdx >= 0) {
    const updated = {
      ...draft.interviews[existingIdx],
      ...payload,
      topics: normalizedTopics,
      updatedAt: nowIso
    };
    draft.interviews[existingIdx] = updated;
    return updated;
  }

  const record = createInterview({
    ...payload,
    canonicalJobId: payload.canonicalJobId || app?.jobId || '',
    company: payload.company || app?.company || '',
    role: payload.role || app?.role || '',
    topics: normalizedTopics,
    createdAt: nowIso,
    updatedAt: nowIso
  });
  draft.interviews.push(record);
  if (app) {
    if (!Array.isArray(app.interviewIds)) app.interviewIds = [];
    if (!app.interviewIds.includes(record.id)) app.interviewIds.push(record.id);
    if (record.followUpDate && !app.followUpDate) app.followUpDate = record.followUpDate;
    if (record.nextAction && !app.nextAction) app.nextAction = record.nextAction;
  }
  return record;
}

export function upsertOfferInDraft(draft, payload = {}) {
  if (!draft) return null;
  if (!Array.isArray(draft.offers)) draft.offers = [];
  if (!Array.isArray(draft.applications)) draft.applications = [];

  const app = draft.applications.find((a) => a.id === payload.applicationId);
  const existingIdx = draft.offers.findIndex(
    (o) => (payload.id && o.id === payload.id) || (payload.applicationId && o.applicationId === payload.applicationId)
  );

  const normalizedOffer = createOffer({
    ...(existingIdx >= 0 ? draft.offers[existingIdx] : {}),
    ...payload,
    canonicalJobId: payload.canonicalJobId || app?.jobId || '',
    company: payload.company || app?.company || '',
    role: payload.role || app?.role || ''
  });

  if (existingIdx >= 0) {
    draft.offers[existingIdx] = normalizedOffer;
  } else {
    draft.offers.push(normalizedOffer);
  }

  if (app) {
    app.offerId = normalizedOffer.id;
    app.offerDetails = {
      ctc: normalizedOffer.ctc,
      fixedPay: normalizedOffer.fixedPay,
      variablePay: normalizedOffer.variablePay,
      joiningBonus: normalizedOffer.joiningBonus,
      equity: normalizedOffer.equity,
      benefits: normalizedOffer.benefits,
      location: normalizedOffer.location,
      workMode: normalizedOffer.workMode,
      bondAgreement: normalizedOffer.bondAgreement,
      probation: normalizedOffer.probation,
      learningPotential: normalizedOffer.learningPotential,
      writtenOfferStatus: normalizedOffer.writtenOfferStatus,
      joiningDate: normalizedOffer.joiningDate,
      responseDeadline: normalizedOffer.responseDeadline,
      notes: normalizedOffer.notes
    };
  }
  return normalizedOffer;
}
