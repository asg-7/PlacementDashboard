import { OUTCOME_TERMINAL_STATUSES, AWAITING_FOLLOWUP_STATUSES, evaluateQualityApplication, isSubmittedApplication } from '../utils/quality.js';
import { formatLocalIsoDate, getStartOfCurrentWeekIso } from '../utils/storage.js';
import { completeRevisionInDraft, getRevisionQueue } from './learningAndDsa.js';
import { toggleProjectMilestoneInDraft } from './projectsAndCredentials.js';

export const DEFAULT_DAILY_TIME_ALLOCATION = {
  jobDiscoveryAndApps: 1.5,
  dsaAndCoding: 1.5,
  sqlCoreCsAndRolePrep: 1.0,
  projectImprovement: 1.0,
  interviewPrepAndRevision: 0.5
};

export const DAILY_TIME_BLOCKS = [
  { key: 'jobDiscoveryAndApps', label: 'Job discovery & quality applications', defaultHours: 1.5 },
  { key: 'dsaAndCoding', label: 'DSA & coding fundamentals (Python/C)', defaultHours: 1.5 },
  { key: 'sqlCoreCsAndRolePrep', label: 'SQL / Core CS / role-specific preparation', defaultHours: 1.0 },
  { key: 'projectImprovement', label: 'Project / portfolio improvement', defaultHours: 1.0 },
  { key: 'interviewPrepAndRevision', label: 'Interview preparation / spaced revision', defaultHours: 0.5 }
];

export const DEFAULT_WEEKLY_TARGETS = {
  applicationsPerWeek: 15,
  outreachPerWeek: 5,
  dsaPerWeek: 10,
  portfolioMilestonesPerWeek: 1
};

export function getEffectiveWeeklyTargets(state = {}) {
  const pref = state.userPreferences?.weeklyTargets || {};
  const legacy = state.weeklyTargets || {};
  return {
    applicationsPerWeek: Number(pref.applicationsPerWeek || legacy.applicationsPerWeek || DEFAULT_WEEKLY_TARGETS.applicationsPerWeek),
    outreachPerWeek: Number(pref.outreachPerWeek || legacy.outreachPerWeek || DEFAULT_WEEKLY_TARGETS.outreachPerWeek),
    dsaPerWeek: Number(pref.dsaPerWeek || legacy.dsaPerWeek || DEFAULT_WEEKLY_TARGETS.dsaPerWeek),
    portfolioMilestonesPerWeek: Number(
      pref.portfolioMilestonesPerWeek || legacy.portfolioMilestonesPerWeek || DEFAULT_WEEKLY_TARGETS.portfolioMilestonesPerWeek
    )
  };
}

export function getEffectiveDailyAllocation(state = {}) {
  const saved = state.userPreferences?.dailyTimeAllocationHours || {};
  const allocation = {};
  let totalHours = 0;
  for (const b of DAILY_TIME_BLOCKS) {
    const val = saved[b.key] !== undefined && saved[b.key] !== null ? Number(saved[b.key]) : b.defaultHours;
    const clean = Number.isFinite(val) && val >= 0 ? val : b.defaultHours;
    allocation[b.key] = clean;
    totalHours += clean;
  }
  return {
    allocation,
    totalHours: Math.round(totalHours * 100) / 100
  };
}

export function computeTodayDashboardMetrics(
  state = {},
  { now = new Date(), sourceHealth = null, failedFetches = null } = {}
) {
  const todayIso = formatLocalIsoDate(now);
  const weekStartIso = getStartOfCurrentWeekIso(now);

  const jobs = state.jobs || [];
  const fullTimeJobs = jobs.filter((j) => (j.employmentType || 'full_time') === 'full_time');
  const ftEligible = fullTimeJobs.filter(
    (j) => j.eligibilityResult === 'eligible' || j.eligibilityResult === 'likely_eligible'
  );
  const ftUnclear = fullTimeJobs.filter((j) => j.eligibilityResult === 'unclear');
  const awaitingReview = jobs.filter(
    (j) => j.eligibilityResult === 'unclear' || j.verificationLevel === 'unverified'
  );

  const applications = (state.applications || []).filter((a) => !a.archived);
  const submittedThisWeek = applications.filter(
    (a) => isSubmittedApplication(a) && (a.dateApplied || '') >= weekStartIso
  );
  const qualityThisWeek = submittedThisWeek.filter((a) => evaluateQualityApplication(a).isQuality);
  const awaitingFollowUp = applications.filter((a) => {
    if (!AWAITING_FOLLOWUP_STATUSES.has(a.status) || OUTCOME_TERMINAL_STATUSES.has(a.status)) return false;
    if (!a.followUpDate) return true;
    return a.followUpDate <= todayIso;
  });

  const outreach = state.outreach || [];
  const outreachThisWeek = outreach.filter(
    (c) => (c.dateContacted || '') >= weekStartIso && c.stage !== 'Identified'
  );

  const dsaLogs = state.preparation?.dsaLogs || [];
  const dsaAttempts = state.dsaAttempts || [];
  const canonicalIndependentThisWeek = dsaAttempts.filter(
    (a) => a.solveType === 'independent' && (a.date || '') >= weekStartIso
  );
  const dsaIndependentThisWeekCount =
    dsaLogs.filter((d) => d.independent && (d.date || '') >= weekStartIso).length +
    canonicalIndependentThisWeek.length;

  const projectMilestones = state.projectMilestones || [];
  const completedMilestonesThisWeek = projectMilestones.filter(
    (m) => m.status === 'completed' && (m.completedAt || '').slice(0, 10) >= weekStartIso
  );
  const openMilestones = projectMilestones.filter((m) => m.status !== 'completed');

  const assessments = state.assessments || [];
  const dueAssessments = assessments
    .filter((a) => !['Submitted', 'Cleared', 'Not Cleared'].includes(a.status))
    .sort((a, b) => String(a.dueDate || '9999-99-99').localeCompare(String(b.dueDate || '9999-99-99')));

  const interviews = state.interviews || [];
  const upcomingInterviews = interviews
    .filter((i) => !i.outcome || i.outcome === 'Pending')
    .sort((a, b) => String(a.scheduledAt || '9999-99-99').localeCompare(String(b.scheduledAt || '9999-99-99')));

  const revisionQueue = getRevisionQueue(state.dsaProblems || [], todayIso);
  const learningNextItems = (state.learningItems || []).filter(
    (i) => i.status !== 'Completed' && (Boolean(i.nextAction) || i.status === 'In progress' || i.status === 'Needs revision')
  );

  // Explicit user-logged time only (never inferred from page open)
  const studySessionsToday = (state.preparation?.studySessions || []).filter(
    (s) => s.date === todayIso
  );
  const loggedMinutesByBlock = {};
  let totalLoggedMinutesToday = 0;
  for (const s of studySessionsToday) {
    const mins = Math.max(0, Number(s.minutes) || 0);
    totalLoggedMinutesToday += mins;
    const key = s.blockKey || 'unassigned';
    loggedMinutesByBlock[key] = (loggedMinutesByBlock[key] || 0) + mins;
  }

  const latestRefreshRun = (state.refreshRuns || [])[0] || null;
  const sourcesList = sourceHealth?.sources || latestRefreshRun?.sourceResults || [];
  const healthySourceCount = sourcesList.filter((s) => s.status === 'healthy' || s.status === 'low_yield' || s.ok).length;
  const failedSourceCount = sourcesList.filter((s) => s.status === 'error' || s.ok === false).length || (failedFetches?.failures?.length ? 1 : 0);

  const hasAnyData =
    jobs.length > 0 ||
    applications.length > 0 ||
    outreach.length > 0 ||
    (state.dsaProblems || []).length > 0 ||
    dsaLogs.length > 0 ||
    (state.learningItems || []).length > 0 ||
    (state.projects || []).length > 0 ||
    (state.preparation?.studyTasks || []).length > 0;

  return {
    todayIso,
    weekStartIso,
    hasAnyData,
    ftEligible,
    ftUnclear,
    awaitingReview,
    submittedThisWeek,
    qualityThisWeek,
    awaitingFollowUp,
    outreachThisWeek,
    dsaIndependentThisWeekCount,
    completedMilestonesThisWeek,
    openMilestones,
    dueAssessments,
    upcomingInterviews,
    revisionQueue,
    learningNextItems,
    loggedMinutesByBlock,
    totalLoggedMinutesToday,
    weeklyTargets: getEffectiveWeeklyTargets(state),
    dailyAllocation: getEffectiveDailyAllocation(state),
    refreshStatus: {
      lastJobRefreshAt: state.meta?.lastJobRefreshAt || null,
      overallStatus: latestRefreshRun?.overallStatus || (healthySourceCount > 0 ? 'healthy' : 'not_run'),
      healthySourceCount,
      failedSourceCount,
      totalSources: sourcesList.length
    },
    totalsAllTime: {
      submitted: applications.filter(isSubmittedApplication).length,
      outreach: outreach.filter((o) => o.stage !== 'Identified').length,
      dsaIndependent:
        dsaLogs.filter((d) => d.independent).length +
        dsaAttempts.filter((a) => a.solveType === 'independent').length
    }
  };
}

/**
 * Builds the actionable cross-gate queue directly from real source records.
 */
export function buildCrossGateActionQueue(state = {}, { todayIso = formatLocalIsoDate() } = {}) {
  const queue = [];

  for (const asmt of state.assessments || []) {
    if (['Submitted', 'Cleared', 'Not Cleared'].includes(asmt.status)) continue;
    queue.push({
      id: `act-asmt-${asmt.id}`,
      sourceModule: 'assessments',
      sourceId: asmt.id,
      targetTab: 'applications',
      label: `Assessment (${asmt.platform || asmt.type}): ${asmt.company} — ${asmt.role}`,
      detail: `Due ${asmt.dueDate || 'unscheduled'} · Status: ${asmt.status}`,
      priority: asmt.dueDate && asmt.dueDate <= todayIso ? 0 : 1,
      canCompleteInline: true,
      completeLabel: 'Mark Submitted'
    });
  }

  for (const intv of state.interviews || []) {
    if (intv.outcome && intv.outcome !== 'Pending') continue;
    queue.push({
      id: `act-intv-${intv.id}`,
      sourceModule: 'interviews',
      sourceId: intv.id,
      targetTab: 'applications',
      label: `Interview (${intv.round}): ${intv.company} — ${intv.role}`,
      detail: `Scheduled ${intv.scheduledAt || 'unscheduled'}${intv.nextAction ? ` · ${intv.nextAction}` : ''}`,
      priority: 1,
      canCompleteInline: false
    });
  }

  for (const app of (state.applications || []).filter((a) => !a.archived && !OUTCOME_TERMINAL_STATUSES.has(a.status))) {
    const due = app.followUpDate && app.followUpDate <= todayIso;
    if (due || (AWAITING_FOLLOWUP_STATUSES.has(app.status) && !app.followUpDate)) {
      queue.push({
        id: `act-app-${app.id}`,
        sourceModule: 'applications',
        sourceId: app.id,
        targetTab: 'applications',
        label: `Follow up: ${app.company} (${app.role})`,
        detail: `Stage: ${app.status}${app.followUpDate ? ` · Due ${app.followUpDate}` : ''}`,
        priority: due ? 1 : 2,
        canCompleteInline: true,
        completeLabel: 'Log Follow-up (+7d)'
      });
    }
  }

  const revQueue = getRevisionQueue(state.dsaProblems || [], todayIso);
  for (const prob of revQueue.dueOrOverdue) {
    queue.push({
      id: `act-rev-${prob.id}`,
      sourceModule: 'dsaProblems',
      sourceId: prob.canonicalProblemId || prob.id,
      targetTab: 'dsa',
      label: `DSA Revision: ${prob.title} (${prob.primaryPattern})`,
      detail: prob.nextRevisionDate < todayIso ? `Overdue since ${prob.nextRevisionDate}` : `Due today (${prob.nextRevisionDate})`,
      priority: prob.nextRevisionDate < todayIso ? 1 : 2,
      canCompleteInline: true,
      completeLabel: 'Solved Independently'
    });
  }

  for (const ms of (state.projectMilestones || []).filter((m) => m.status !== 'completed')) {
    const proj = (state.projects || []).find((p) => p.id === ms.projectId);
    queue.push({
      id: `act-projms-${ms.id}`,
      sourceModule: 'projectMilestones',
      sourceId: ms.id,
      targetTab: 'projects',
      label: `Project milestone: ${ms.title}`,
      detail: `${proj ? `${proj.name} · ` : ''}${ms.dueDate ? `Due ${ms.dueDate}` : 'No due date'}`,
      priority: 3,
      canCompleteInline: true,
      completeLabel: 'Mark Completed'
    });
  }

  for (const item of (state.learningItems || []).filter((i) => i.status !== 'Completed' && i.nextAction)) {
    queue.push({
      id: `act-learn-${item.id}`,
      sourceModule: 'learningItems',
      sourceId: item.id,
      targetTab: 'learning',
      label: `Learning (${item.category}): ${item.topic}`,
      detail: `Next action: ${item.nextAction}`,
      priority: 3,
      canCompleteInline: true,
      completeLabel: 'Mark Completed'
    });
  }

  for (const contact of (state.outreach || []).filter(
    (o) => o.followUpDate && o.followUpDate <= todayIso && o.stage !== 'Closed' && o.stage !== 'Referred'
  )) {
    queue.push({
      id: `act-out-${contact.id}`,
      sourceModule: 'outreach',
      sourceId: contact.id,
      targetTab: 'outreach',
      label: `Message ${contact.name} (${contact.company || 'Target'})`,
      detail: `Outreach stage: ${contact.stage} · Follow-up ${contact.followUpDate}`,
      priority: 2,
      canCompleteInline: false
    });
  }

  return queue.sort((a, b) => a.priority - b.priority);
}

/**
 * Completing an action on Today MUST update its underlying source record,
 * never just hiding the dashboard item.
 */
export function completeActionItemInDraft(draft, action, { now = new Date() } = {}) {
  if (!draft || !action) return false;
  const nowIso = now.toISOString();
  const todayIso = formatLocalIsoDate(now);

  switch (action.sourceModule) {
    case 'assessments': {
      const a = (draft.assessments || []).find((x) => x.id === action.sourceId);
      if (!a) return false;
      a.status = 'Submitted';
      a.updatedAt = nowIso;
      return true;
    }
    case 'dsaProblems': {
      const res = completeRevisionInDraft(draft, action.sourceId, {
        solveType: 'independent',
        notes: 'Completed via Today action queue',
        nowIso,
        date: todayIso
      });
      return Boolean(res);
    }
    case 'projectMilestones': {
      const m = toggleProjectMilestoneInDraft(draft, action.sourceId, nowIso);
      return Boolean(m);
    }
    case 'learningItems': {
      const item = (draft.learningItems || []).find((x) => x.id === action.sourceId);
      if (!item) return false;
      item.status = 'Completed';
      item.updatedAt = nowIso;
      return true;
    }
    case 'applications': {
      const app = (draft.applications || []).find((x) => x.id === action.sourceId);
      if (!app) return false;
      const nextFollowUp = new Date(now.getTime() + 7 * 86400000);
      app.followUpDate = formatLocalIsoDate(nextFollowUp);
      app.notes = `${app.notes ? `${app.notes}\n` : ''}Follow-up logged on ${todayIso}`.trim();
      return true;
    }
    case 'studyTasks': {
      const t = (draft.preparation?.studyTasks || []).find((x) => x.id === action.sourceId);
      if (!t) return false;
      t.done = true;
      return true;
    }
    default:
      return false;
  }
}

export function logDailyTimeSessionInDraft(
  draft,
  { blockKey, minutes, note = '', now = new Date() } = {}
) {
  if (!draft) return null;
  const mins = Math.max(1, Math.round(Number(minutes) || 0));
  if (!draft.preparation) draft.preparation = { dsaLogs: [], studySessions: [], studyTasks: [], restDays: [], minimumDayActions: [] };
  if (!Array.isArray(draft.preparation.studySessions)) draft.preparation.studySessions = [];

  const todayIso = formatLocalIsoDate(now);
  const entry = {
    id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: todayIso,
    blockKey: blockKey || 'jobDiscoveryAndApps',
    minutes: mins,
    note: String(note || '').trim()
  };
  draft.preparation.studySessions.unshift(entry);
  return entry;
}
