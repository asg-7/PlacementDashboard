import { APPLICATION_STATUSES } from '../utils/quality.js';

export const ELIGIBILITY_LABELS = new Set([
  'eligible',
  'likely_eligible',
  'unclear',
  'not_eligible',
  'likely_ineligible',
  'senior',
  'internship_ppo_verified',
  'internship_ppo_unclear'
]);

export const JOB_ACTIVE_STATUSES = new Set([
  'New',
  'Active',
  'Updated',
  'Closing soon',
  'Closed',
  'Expired',
  'Unverified',
  'Source error'
]);

export const APPLICATION_PIPELINE_STATUSES = new Set([
  ...APPLICATION_STATUSES,
  'To review',
  'Ready to apply',
  'Assessment',
  'Technical interview',
  'HR / final round',
  'Accepted',
  'Closed',
  'No response'
]);

export const PPO_EVIDENCE_LABELS = new Set([
  'Documented',
  'Credible but incomplete',
  'Unverified',
  'No PPO pathway'
]);

export const DSA_SOLVE_TYPES = new Set(['independent', 'hint_used', 'viewed_solution', 'imported_unconfirmed']);

export const DSA_MASTERY_STATES = new Set([
  'not_started',
  'learning',
  'practising',
  'needs_revision',
  'solved_assisted',
  'solved_independent',
  'interview_ready'
]);

export const LEARNING_LEVELS = new Set(['Beginner', 'Intermediate', 'Interview Prep', 'Advanced']);
export const LEARNING_STATUSES = new Set(['Not started', 'In progress', 'Completed', 'Needs revision']);
export const VIDEO_STATUSES = new Set(['not_started', 'in_progress', 'completed', 'skipped']);
export const PROJECT_STATES = new Set(['Audit', 'Scope', 'Development', 'Testing', 'Beta', 'Deployed', 'Portfolio ready']);
export const COMPANY_TEST_STATUSES = new Set([
  'verified_active',
  'verified_working',
  'verified_no_public_board',
  'unverified',
  'pending',
  'failed',
  'manual_only'
]);

export function isValidHttpUrl(value) {
  if (value === null || value === undefined || value === '') return true;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidDateString(value) {
  if (value === null || value === undefined || value === '') return true;
  const str = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(str)) return false;
  const d = new Date(str);
  return !Number.isNaN(d.getTime());
}

export function validateEntity(entityType, record, refs = {}) {
  const errors = [];
  if (!record || typeof record !== 'object') {
    return { valid: false, errors: [`${entityType}: record must be an object`] };
  }

  switch (entityType) {
    case 'Job': {
      if (!record.canonical_job_id && !record.id) errors.push('Job: missing canonical_job_id/id');
      if (!String(record.company || '').trim()) errors.push('Job: company is required');
      if (!String(record.title || '').trim()) errors.push('Job: title is required');
      if (!isValidHttpUrl(record.officialApplicationUrl)) errors.push('Job: invalid officialApplicationUrl');
      if (!isValidDateString(record.postingDate)) errors.push('Job: invalid postingDate');
      if (record.eligibilityResult && !ELIGIBILITY_LABELS.has(record.eligibilityResult)) {
        errors.push(`Job: invalid eligibilityResult "${record.eligibilityResult}"`);
      }
      if (record.activeStatus && !JOB_ACTIVE_STATUSES.has(record.activeStatus)) {
        errors.push(`Job: invalid activeStatus "${record.activeStatus}"`);
      }
      break;
    }
    case 'JobSource': {
      if (!record.id) errors.push('JobSource: id is required');
      if (!record.canonical_job_id) errors.push('JobSource: canonical_job_id is required');
      if (!isValidHttpUrl(record.sourceUrl)) errors.push('JobSource: invalid sourceUrl');
      break;
    }
    case 'Company': {
      if (!String(record.company_name || record.name || '').trim()) {
        errors.push('Company: company_name/name is required');
      }
      if (!isValidHttpUrl(record.careers_url || record.official_careers_url)) {
        errors.push('Company: invalid careers_url');
      }
      if (!isValidHttpUrl(record.ats_board_url)) errors.push('Company: invalid ats_board_url');
      if (record.test_status && !COMPANY_TEST_STATUSES.has(record.test_status)) {
        errors.push(`Company: invalid test_status "${record.test_status}"`);
      }
      break;
    }
    case 'Application': {
      if (!record.id) errors.push('Application: id is required');
      if (!String(record.company || '').trim()) errors.push('Application: company is required');
      if (!String(record.role || '').trim()) errors.push('Application: role is required');
      if (record.status && !APPLICATION_PIPELINE_STATUSES.has(record.status)) {
        errors.push(`Application: invalid status "${record.status}"`);
      }
      if (!isValidHttpUrl(record.jobUrl)) errors.push('Application: invalid jobUrl');
      if (!isValidDateString(record.dateSaved)) errors.push('Application: invalid dateSaved');
      if (!isValidDateString(record.dateApplied)) errors.push('Application: invalid dateApplied');
      if (!isValidDateString(record.followUpDate)) errors.push('Application: invalid followUpDate');
      if (record.internshipPpoStatus && !PPO_EVIDENCE_LABELS.has(record.internshipPpoStatus)) {
        errors.push(`Application: invalid internshipPpoStatus "${record.internshipPpoStatus}"`);
      }
      if (refs.jobIds && record.jobId && !refs.jobIds.has(record.jobId)) {
        errors.push(`Application: missing referenced Job "${record.jobId}"`);
      }
      break;
    }
    case 'Assessment': {
      if (!record.id) errors.push('Assessment: id is required');
      if (!record.applicationId) errors.push('Assessment: applicationId is required');
      if (refs.applicationIds && record.applicationId && !refs.applicationIds.has(record.applicationId)) {
        errors.push(`Assessment: missing referenced Application "${record.applicationId}"`);
      }
      if (!isValidDateString(record.dueDate)) errors.push('Assessment: invalid dueDate');
      if (!isValidHttpUrl(record.link)) errors.push('Assessment: invalid link');
      break;
    }
    case 'Interview': {
      if (!record.id) errors.push('Interview: id is required');
      if (!record.applicationId) errors.push('Interview: applicationId is required');
      if (refs.applicationIds && record.applicationId && !refs.applicationIds.has(record.applicationId)) {
        errors.push(`Interview: missing referenced Application "${record.applicationId}"`);
      }
      if (!isValidDateString(record.scheduledAt)) errors.push('Interview: invalid scheduledAt');
      if (!isValidDateString(record.followUpDate)) errors.push('Interview: invalid followUpDate');
      break;
    }
    case 'Offer': {
      if (!record.id) errors.push('Offer: id is required');
      if (!record.applicationId) errors.push('Offer: applicationId is required');
      if (refs.applicationIds && record.applicationId && !refs.applicationIds.has(record.applicationId)) {
        errors.push(`Offer: missing referenced Application "${record.applicationId}"`);
      }
      if (!isValidDateString(record.joiningDate)) errors.push('Offer: invalid joiningDate');
      if (!isValidDateString(record.responseDeadline)) errors.push('Offer: invalid responseDeadline');
      break;
    }
    case 'LearningItem': {
      if (!record.id) errors.push('LearningItem: id is required');
      if (!String(record.topic || '').trim()) errors.push('LearningItem: topic is required');
      if (record.level && !LEARNING_LEVELS.has(record.level)) {
        errors.push(`LearningItem: invalid level "${record.level}"`);
      }
      if (record.status && !LEARNING_STATUSES.has(record.status)) {
        errors.push(`LearningItem: invalid status "${record.status}"`);
      }
      if (!isValidHttpUrl(record.resourceUrl)) errors.push('LearningItem: invalid resourceUrl');
      break;
    }
    case 'Playlist': {
      if (!record.id) errors.push('Playlist: id is required');
      if (!String(record.title || '').trim() && !String(record.url || '').trim()) {
        errors.push('Playlist: title or url is required');
      }
      if (!isValidHttpUrl(record.url)) errors.push('Playlist: invalid url');
      break;
    }
    case 'PlaylistVideo': {
      if (!record.id) errors.push('PlaylistVideo: id is required');
      if (!record.playlistId) errors.push('PlaylistVideo: playlistId is required');
      if (refs.playlistIds && record.playlistId && !refs.playlistIds.has(record.playlistId)) {
        errors.push(`PlaylistVideo: missing referenced Playlist "${record.playlistId}"`);
      }
      if (record.status && !VIDEO_STATUSES.has(record.status)) {
        errors.push(`PlaylistVideo: invalid status "${record.status}"`);
      }
      if (!isValidHttpUrl(record.url)) errors.push('PlaylistVideo: invalid url');
      if (!isValidDateString(record.watchedDate)) errors.push('PlaylistVideo: invalid watchedDate');
      break;
    }
    case 'DSAProblem': {
      if (!record.canonicalProblemId && !record.id) errors.push('DSAProblem: id/canonicalProblemId is required');
      if (!String(record.title || '').trim()) errors.push('DSAProblem: title is required');
      if (record.masteryState && !DSA_MASTERY_STATES.has(record.masteryState)) {
        errors.push(`DSAProblem: invalid masteryState "${record.masteryState}"`);
      }
      if (!isValidHttpUrl(record.url)) errors.push('DSAProblem: invalid url');
      if (!isValidDateString(record.nextRevisionDate)) errors.push('DSAProblem: invalid nextRevisionDate');
      break;
    }
    case 'DSAAttempt': {
      if (!record.id) errors.push('DSAAttempt: id is required');
      const pid = record.problemId || record.canonicalProblemId;
      if (!pid) errors.push('DSAAttempt: problemId is required');
      if (refs.dsaProblemIds && pid && !refs.dsaProblemIds.has(pid)) {
        errors.push(`DSAAttempt: missing referenced DSAProblem "${pid}"`);
      }
      if (!DSA_SOLVE_TYPES.has(record.solveType)) {
        errors.push(`DSAAttempt: invalid solveType "${record.solveType}"`);
      }
      if (!isValidDateString(record.date)) errors.push('DSAAttempt: invalid date');
      break;
    }
    case 'Project': {
      if (!record.id) errors.push('Project: id is required');
      if (!String(record.name || '').trim()) errors.push('Project: name is required');
      if (record.status && !PROJECT_STATES.has(record.status)) {
        errors.push(`Project: invalid status "${record.status}"`);
      }
      if (!isValidHttpUrl(record.repoUrl)) errors.push('Project: invalid repoUrl');
      if (!isValidHttpUrl(record.demoUrl)) errors.push('Project: invalid demoUrl');
      break;
    }
    case 'ProjectMilestone': {
      if (!record.id) errors.push('ProjectMilestone: id is required');
      if (!record.projectId) errors.push('ProjectMilestone: projectId is required');
      if (refs.projectIds && record.projectId && !refs.projectIds.has(record.projectId)) {
        errors.push(`ProjectMilestone: missing referenced Project "${record.projectId}"`);
      }
      if (!String(record.title || '').trim()) errors.push('ProjectMilestone: title is required');
      if (!isValidDateString(record.dueDate)) errors.push('ProjectMilestone: invalid dueDate');
      if (!isValidHttpUrl(record.evidenceUrl)) errors.push('ProjectMilestone: invalid evidenceUrl');
      break;
    }
    case 'Credential': {
      if (!record.id) errors.push('Credential: id is required');
      if (!String(record.provider || '').trim()) errors.push('Credential: provider is required');
      if (!String(record.name || '').trim()) errors.push('Credential: name is required');
      if (!isValidHttpUrl(record.credentialUrl)) errors.push('Credential: invalid credentialUrl');
      if (!isValidDateString(record.verifiedDate)) errors.push('Credential: invalid verifiedDate');
      break;
    }
    case 'RefreshRun': {
      if (!record.id) errors.push('RefreshRun: id is required');
      if (!isValidDateString(record.startedAt)) errors.push('RefreshRun: invalid startedAt');
      break;
    }
    case 'UserPreferences': {
      if (record.lastBackupAt && !isValidDateString(record.lastBackupAt)) {
        errors.push('UserPreferences: invalid lastBackupAt');
      }
      break;
    }
    case 'PlatformConnection': {
      if (!record.id) errors.push('PlatformConnection: id is required');
      if (!String(record.provider || '').trim()) errors.push('PlatformConnection: provider is required');
      break;
    }
    case 'PlatformSubmission': {
      if (!record.id) errors.push('PlatformSubmission: id is required');
      if (!String(record.provider || '').trim()) errors.push('PlatformSubmission: provider is required');
      if (!String(record.title || '').trim()) errors.push('PlatformSubmission: title is required');
      if (!isValidHttpUrl(record.sourceUrl)) errors.push('PlatformSubmission: invalid sourceUrl');
      break;
    }
    case 'LearningResource': {
      if (!record.id) errors.push('LearningResource: id is required');
      if (!String(record.title || '').trim()) errors.push('LearningResource: title is required');
      if (!isValidHttpUrl(record.url)) errors.push('LearningResource: invalid url');
      if (!isValidHttpUrl(record.fallbackSearchUrl)) errors.push('LearningResource: invalid fallbackSearchUrl');
      break;
    }
    case 'ResourceProgress': {
      if (!record.id) errors.push('ResourceProgress: id is required');
      if (!record.resourceId) errors.push('ResourceProgress: resourceId is required');
      break;
    }
    default:
      errors.push(`Unknown entity type "${entityType}"`);
  }

  return { valid: errors.length === 0, errors };
}

function findDuplicateIds(items = [], getId = (x) => x?.id) {
  const seen = new Set();
  const dups = [];
  for (const item of items) {
    const id = getId(item);
    if (!id) continue;
    if (seen.has(id)) dups.push(id);
    seen.add(id);
  }
  return dups;
}

export function validateStateIntegrity(state) {
  if (!state || typeof state !== 'object') {
    return {
      valid: false,
      errors: ['State root must be an object'],
      warnings: [],
      brokenReferences: [],
      duplicateIds: []
    };
  }

  const errors = [];
  const warnings = [];
  const brokenReferences = [];
  const duplicateIds = [];

  const jobIds = new Set((state.jobs || []).map((j) => j.canonical_job_id || j.id).filter(Boolean));
  const applicationIds = new Set((state.applications || []).map((a) => a.id).filter(Boolean));
  const playlistIds = new Set((state.playlists || []).map((p) => p.id).filter(Boolean));
  const dsaProblemIds = new Set(
    (state.dsaProblems || []).map((p) => p.canonicalProblemId || p.id).filter(Boolean)
  );
  const projectIds = new Set((state.projects || []).map((p) => p.id).filter(Boolean));
  const refs = { jobIds, applicationIds, playlistIds, dsaProblemIds, projectIds };

  const collectionChecks = [
    ['Job', state.jobs || [], (j) => j?.canonical_job_id || j?.id],
    ['Company', state.companies || [], (c) => c?.id],
    ['Application', state.applications || [], (a) => a?.id],
    ['Assessment', state.assessments || [], (a) => a?.id],
    ['Interview', state.interviews || [], (i) => i?.id],
    ['Offer', state.offers || [], (o) => o?.id],
    ['LearningItem', state.learningItems || [], (l) => l?.id],
    ['Playlist', state.playlists || [], (p) => p?.id],
    ['PlaylistVideo', state.playlistVideos || [], (v) => v?.id],
    ['DSAProblem', state.dsaProblems || [], (p) => p?.canonicalProblemId || p?.id],
    ['DSAAttempt', state.dsaAttempts || [], (a) => a?.id],
    ['Project', state.projects || [], (p) => p?.id],
    ['ProjectMilestone', state.projectMilestones || [], (m) => m?.id],
    ['Credential', state.credentials || [], (c) => c?.id],
    ['RefreshRun', state.refreshRuns || [], (r) => r?.id],
    ['PlatformConnection', state.platformConnections || [], (p) => p?.id],
    ['PlatformSubmission', state.platformSubmissions || [], (s) => s?.id],
    ['LearningResource', state.learningResources || [], (r) => r?.id],
    ['ResourceProgress', state.resourceProgress || [], (rp) => rp?.id]
  ];

  for (const [type, list, getId] of collectionChecks) {
    if (!Array.isArray(list)) {
      errors.push(`${type} collection must be an array`);
      continue;
    }
    const dups = findDuplicateIds(list, getId);
    for (const d of dups) {
      duplicateIds.push({ type, id: d });
      errors.push(`${type}: duplicate ID "${d}"`);
    }
    for (const item of list) {
      const res = validateEntity(type, item, refs);
      if (!res.valid) {
        for (const msg of res.errors) {
          if (msg.includes('missing referenced')) {
            brokenReferences.push({ type, id: getId(item), message: msg });
          }
          errors.push(msg);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    brokenReferences,
    duplicateIds
  };
}
