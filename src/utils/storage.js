import companiesSeed from '../../data/companies.seed.json';
import hackathonsSeed from '../../data/hackathons.seed.json';
import seedLinks from '../../data/seed-links.json';
import { DEFAULT_X_SAVED_SEARCHES } from '../integrations/sources/discoverAllSources.js';
import { DEFAULT_REDDIT_COMMUNITIES } from '../integrations/sources/reddit.js';
import { classifyJobEligibility } from '../domain/jobClassifier.js';
import { classifyLocationPriority } from '../domain/jobParser.js';
import { mergeFeedSnapshotIntoState } from '../domain/jobRefresh.js';
import { DEFAULT_POST_MVP_IDEAS } from '../domain/projectsAndCredentials.js';
import { SEED_LEARNING_RESOURCES } from '../data/learningResources.js';
import {
  SCHEMA_VERSION,
  createCompany,
  createUserPreferences
} from '../domain/canonicalModel.js';
import { migrateStateToLatest } from '../domain/migrations.js';
import {
  MAX_UNSAVED_JD_BYTES,
  prepareJobDescriptionForStorage,
  readJobDescription
} from './jdCompression.js';

export { MAX_UNSAVED_JD_BYTES, prepareJobDescriptionForStorage, readJobDescription };

export const STORAGE_KEY_2027 = 'placementOS.2027.v1';
export const LEGACY_BACKUP_KEY = 'placementOS.legacy_backup.v1';
export const ESTIMATED_LOCALSTORAGE_QUOTA_BYTES = 5 * 1024 * 1024;
export const TARGET_DATE_ISO = '2027-02-01';

export const LEGACY_KEYS = [
  'placementOS.v2',
  'placement_os_honest_reset_v1',
  'placement_os_honest_project_checks',
  'placement_os_honest_roadmap_checks',
  'placement_os_dsa_roadmap',
  'placement_os_striver_a2z',
  'placement_os_neetcode_150',
  'placement_os_dsa_python_master_plan',
  'placement_os_system_design',
  'placement_os_ml_roadmap',
  'placement_os_gs_puzzles',
  'placement_os_gs_finance',
  'placement_os_daily_applications',
  'placement_os_dsaPatterns_v1',
  'placement_os_pythonDSA_v1',
  'leetcode_username_v1',
  'leetcode_solved_count_v1',
  'leetcode_stats_data_v1',
  'codeforces_username_v1',
  'codeforces_solved_count_v1',
  'codeforces_stats_data_v1',
  'geeksforgeeks_username_v1',
  'geeksforgeeks_solved_count_v1',
  'geeksforgeeks_stats_data_v1'
];

export const DEFAULT_LOCATIONS = [
  'Bengaluru',
  'Hyderabad',
  'Pune',
  'Kolkata',
  'Bhubaneswar',
  'Remote within India'
];

export const ROLE_LANES = [
  'Data Analytics',
  'Data Engineering',
  'Applied Machine Learning',
  'Software Engineering',
  'Backend Development',
  'Solutions Engineering',
  'QA and Industrial Technology'
];

export const DEFAULT_LINKEDIN_SHORTCUTS = [
  {
    id: 'li-swe-fresher',
    label: 'Software Engineer Fresher (India, 24h)',
    url: 'https://www.linkedin.com/jobs/search/?keywords=fresher%20software%20engineer&location=India&f_TPR=r86400&f_E=1%2C2',
    status: 'unverified',
    lastTested: null
  },
  {
    id: 'li-da-fresher',
    label: 'Data Analyst Fresher (India, 7d)',
    url: 'https://www.linkedin.com/jobs/search/?keywords=data%20analyst%20fresher&location=India&f_TPR=r604800&f_E=1',
    status: 'unverified',
    lastTested: null
  },
  {
    id: 'li-py-fresher',
    label: 'Python Developer Fresher (India, 7d)',
    url: 'https://www.linkedin.com/jobs/search/?keywords=python%20developer%20fresher&location=India&f_TPR=r604800',
    status: 'unverified',
    lastTested: null
  },
  {
    id: 'li-kiit-alumni',
    label: 'KIIT Alumni Search (Replace [COMPANY])',
    url: 'https://www.linkedin.com/search/results/people/?keywords=KIIT%20%5BCOMPANY%5D',
    status: 'unverified',
    lastTested: null
  }
];

export const DEFAULT_CHECKPOINTS = [
  { id: 'cp-1', date: '2026-12-14', label: 'Mid-Dec Checkpoint', targetApps: null, targetOutreach: null, targetDsa: null },
  { id: 'cp-2', date: '2026-12-31', label: 'Year-End Checkpoint', targetApps: null, targetOutreach: null, targetDsa: null },
  { id: 'cp-3', date: '2027-01-15', label: 'Mid-Jan Checkpoint', targetApps: null, targetOutreach: null, targetDsa: null },
  { id: 'cp-4', date: '2027-02-01', label: 'Primary Target Milestone', targetApps: null, targetOutreach: null, targetDsa: null }
];

export function createInitialState(nowIso = new Date().toISOString()) {
  const defaultWeeklyTargets = {
    applicationsPerWeek: 15,
    outreachPerWeek: 5,
    dsaPerWeek: 10,
    portfolioMilestonesPerWeek: 1
  };
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      createdAt: nowIso,
      lastVisitedAt: nowIso,
      lastExportAt: null,
      exportBannerDismissedAt: null,
      exportSnoozedAtMutationCount: 0,
      mutationsSinceLastExport: 0,
      lastRestoredAt: null,
      migratedFromVersion: null,
      lastJobRefreshAt: null,
      lastLoadedFeedAt: null,
      pauseApplicationsUntil: null
    },
    settings: {
      graduationYear: 2027,
      confirmedGraduationDate: '',
      degreeTitle: 'B.Tech Electronics and Computer Science',
      college: 'KIIT University',
      currentCgpa: '',
      backlogStatus: 'unknown',
      hasActiveBacklogs: 'unknown',
      workExperience: '',
      preferredJobLanes: ['Data Analytics', 'Data Engineering', 'Applied Machine Learning'],
      minCompensationLpa: 8,
      compensationNegotiable: true,
      joiningAfterGraduationRequired: 'unknown',
      relocationWillingness: 'unknown',
      preferredLocations: [...DEFAULT_LOCATIONS],
      locationsConfirmed: false,
      workModes: ['remote', 'hybrid', 'on-site']
    },
    weeklyTargets: { ...defaultWeeklyTargets },
    userPreferences: createUserPreferences({
      weeklyTargets: defaultWeeklyTargets,
      lastBackupAt: null,
      includeRedditInScan: true,
      enabledRedditCommunities: DEFAULT_REDDIT_COMMUNITIES.map((c) => ({ ...c })),
      socialSearches: DEFAULT_X_SAVED_SEARCHES.map((s) => ({ ...s }))
    }),
    checkpoints: DEFAULT_CHECKPOINTS.map((c) => ({ ...c })),
    companies: companiesSeed.map((c, idx) => createCompany({ id: `seed-co-${idx + 1}`, ...c }, idx)),
    linkedinShortcuts: DEFAULT_LINKEDIN_SHORTCUTS.map((s) => ({ ...s })),
    jobs: [],
    applications: [],
    assessments: [],
    interviews: [],
    offers: [],
    learningItems: [],
    playlists: [],
    playlistVideos: [],
    dsaProblems: [],
    dsaAttempts: [],
    projects: [],
    projectMilestones: [],
    postMvpIdeas: DEFAULT_POST_MVP_IDEAS.map((x) => ({ ...x })),
    credentials: [],
    refreshRuns: [],
    platformConnections: [],
    platformSubmissions: [],
    learningResources: SEED_LEARNING_RESOURCES.map((r) => ({ ...r, verification: { ...r.verification }, evidence: [...(r.evidence || [])] })),
    resourceProgress: [],
    outreach: [],
    preparation: {
      minimumDayMode: false,
      dsaLogs: [],
      studySessions: [],
      studyTasks: [],
      restDays: [],
      minimumDayActions: []
    },
    opportunities: Array.isArray(hackathonsSeed.events) ? [...hackathonsSeed.events] : [],
    curriculumLinks: seedLinks.resources || []
  };
}

// JD compression helpers imported from ./jdCompression.js

/**
 * Prunes orphaned unsaved job descriptions older than 30 days.
 * Never prunes saved/applied jobs or user notes.
 */
export function pruneOrphanedUnsavedDescriptions(state, now = new Date()) {
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const linkedJobIds = new Set(
    (state.applications || []).map((a) => a.jobId).filter(Boolean)
  );
  let prunedCount = 0;

  const nextJobs = (state.jobs || []).map((job) => {
    const isSavedOrApplied =
      linkedJobIds.has(job.id) ||
      (job.applicationStatus &&
        job.applicationStatus !== 'Discovered' &&
        job.applicationStatus !== 'Unverified');

    if (isSavedOrApplied) return job;

    const seenDate = new Date(job.lastChecked || job.lastSeen || job.firstSeen || now.toISOString());
    if (!Number.isNaN(seenDate.getTime()) && now.getTime() - seenDate.getTime() > thirtyDaysMs) {
      if (job.jobDescriptionCompressed || job.jobDescription) {
        prunedCount++;
        return {
          ...job,
          jobDescription: '',
          jobDescriptionCompressed: '',
          jdPrunedAt: now.toISOString()
        };
      }
    }
    return job;
  });

  return {
    state: { ...state, jobs: nextJobs },
    prunedCount
  };
}

export function estimateLocalStorageUsage(storage = window.localStorage) {
  let totalBytes = 0;
  let appBytes = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      const v = storage.getItem(k) || '';
      const entryBytes = (k.length + v.length) * 2;
      totalBytes += entryBytes;
      if (k === STORAGE_KEY_2027) appBytes = entryBytes;
    }
  } catch {
    return { totalBytes: 0, appBytes: 0, estimatedQuotaBytes: ESTIMATED_LOCALSTORAGE_QUOTA_BYTES, pct: 0, highUsage: false };
  }
  const pct = Math.min(100, Math.round((totalBytes / ESTIMATED_LOCALSTORAGE_QUOTA_BYTES) * 100));
  return {
    totalBytes,
    appBytes,
    estimatedQuotaBytes: ESTIMATED_LOCALSTORAGE_QUOTA_BYTES,
    pct,
    highUsage: pct >= 70
  };
}

export function detectLegacyKeys(storage = window.localStorage) {
  const found = [];
  try {
    for (const key of LEGACY_KEYS) {
      const val = storage.getItem(key);
      if (val !== null) found.push(key);
    }
  } catch {
    return [];
  }
  return found;
}

export function exportLegacyDataSnapshot(storage = window.localStorage) {
  const snapshot = {};
  for (const key of LEGACY_KEYS) {
    const raw = storage.getItem(key);
    if (raw !== null) {
      try {
        snapshot[key] = JSON.parse(raw);
      } catch {
        snapshot[key] = raw;
      }
    }
  }
  return {
    exportedAt: new Date().toISOString(),
    source: 'Placement OS Legacy LocalStorage Snapshot',
    keys: snapshot
  };
}

export function saveLegacyBackupNamespace(storage = window.localStorage) {
  const snapshot = exportLegacyDataSnapshot(storage);
  storage.setItem(LEGACY_BACKUP_KEY, JSON.stringify(snapshot));
  return snapshot;
}

/**
 * Explicitly migrates a user-provided legacy export (or verified snapshot) into 2027 state
 * without deleting original keys.
 */
export function migrateLegacyExportInto2027(legacySnapshot, currentState) {
  const keys = legacySnapshot?.keys || legacySnapshot || {};
  const v2 = keys['placementOS.v2'] || {};
  const next = JSON.parse(JSON.stringify(currentState));
  const legacyCompanies = Array.isArray(v2.companies) ? v2.companies : [];

  for (const c of legacyCompanies) {
    if (c.status && c.status !== 'not applied') {
      const mappedStatus =
        c.status === 'applied'
          ? 'Applied'
          : c.status === 'interview'
            ? 'Technical Interview'
            : c.status === 'accepted'
              ? 'Offer'
              : c.status === 'rejected'
                ? 'Rejected'
                : 'Saved';
      next.applications.push({
        id: `migrated-app-${c.id || Math.random().toString(36).slice(2, 9)}`,
        company: c.companyName || 'Unknown',
        role: c.role || 'Unknown Role',
        jobUrl: '',
        jobDescription: '',
        location: '',
        employmentType: 'full_time',
        salaryStatus: 'unknown',
        salaryRange: c.ctc || '',
        eligibilityResult: 'unclear',
        verificationLevel: 'unverified',
        status: mappedStatus,
        dateSaved: new Date().toISOString().slice(0, 10),
        dateApplied: mappedStatus === 'Applied' ? new Date().toISOString().slice(0, 10) : '',
        deadline: '',
        resumeVersion: '',
        referralContact: '',
        followUpDate: '',
        nextAction: '',
        notes: `[Migrated from legacy v2] ${c.notes || ''}`.trim(),
        companyResearchNote: '',
        source: 'Legacy v2 Import',
        tailoredCoverLetter: false,
        customisedResume: false,
        referralRequested: false,
        archived: false
      });
    }
  }

  const legacyReferrals = Array.isArray(v2.referralOutreach) ? v2.referralOutreach : [];
  for (const r of legacyReferrals) {
    next.outreach.push({
      id: `migrated-out-${r.id || Math.random().toString(36).slice(2, 9)}`,
      name: r.contactName || 'Unknown',
      company: r.companyName || '',
      role: '',
      linkedinUrl: r.linkedinUrl || '',
      contactType: 'Other',
      source: 'Legacy v2 Import',
      dateContacted: r.dateMessaged || '',
      message: '',
      response: r.response || '',
      stage: r.referred ? 'Referred' : 'Connection Requested',
      followUpDate: '',
      notes: ''
    });
  }

  // Note: Never discard legacy DSA logs; deduplicate against existing dsaLogs by title+platform
  const existingDsaKeys = new Set(
    (next.preparation.dsaLogs || []).map(
      (d) => `${String(d.title || '').toLowerCase()}::${String(d.platform || '').toLowerCase()}`
    )
  );
  const legacyDsa = Array.isArray(v2.dsaProblems) ? v2.dsaProblems : [];
  for (const d of legacyDsa) {
    const key = `${String(d.problem || '').toLowerCase()}::${String(d.platform || '').toLowerCase()}`;
    if (d.status === 'solved' && !existingDsaKeys.has(key)) {
      existingDsaKeys.add(key);
      next.preparation.dsaLogs.push({
        id: `migrated-dsa-${d.id || Math.random().toString(36).slice(2, 9)}`,
        title: d.problem || 'Legacy Problem',
        platform: d.platform || 'Unknown',
        topic: d.topic || 'General',
        url: d.link || '',
        date: d.date || new Date().toISOString().slice(0, 10),
        independent: false,
        notes: 'Migrated from legacy v2 (independent flag unverified)'
      });
    }
  }

  return next;
}

export function loadState2027WithReport(storage = window.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY_2027);
    if (!raw) {
      return { ok: true, state: createInitialState(), warning: null };
    }
    const parsed = JSON.parse(raw);
    const migrated = migrateStateToLatest(parsed, createInitialState);
    if (!migrated.ok) {
      return {
        ok: false,
        state: createInitialState(),
        warning: migrated.error,
        code: migrated.code
      };
    }
    return {
      ok: true,
      state: migrated.state,
      warning: null,
      migratedFrom: migrated.migratedFrom
    };
  } catch (err) {
    return {
      ok: false,
      state: createInitialState(),
      warning: `Stored browser state could not be parsed (${err?.message || 'corrupted JSON'}). Loaded clean defaults without overwriting storage.`,
      code: 'CORRUPTED_STORAGE'
    };
  }
}

export function loadState2027(storage = window.localStorage) {
  return loadState2027WithReport(storage).state;
}

export function saveState2027(state, storage = window.localStorage) {
  try {
    const serialized = JSON.stringify(state);
    storage.setItem(STORAGE_KEY_2027, serialized);
    return { ok: true, error: null };
  } catch (err) {
    const isQuota =
      err &&
      (err.name === 'QuotaExceededError' ||
        err.code === 22 ||
        err.code === 1014 ||
        String(err.message || '').toLowerCase().includes('quota'));
    return {
      ok: false,
      quotaExceeded: isQuota,
      error: isQuota
        ? 'Browser storage quota exceeded. Export a JSON backup and prune old unsaved job descriptions in Settings.'
        : String(err?.message || 'Failed to save state')
    };
  }
}

export function daysUntilTarget(targetIso = TARGET_DATE_ISO, now = new Date()) {
  const target = new Date(`${targetIso}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export function formatLocalIsoDate(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getStartOfCurrentWeekIso(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  d.setDate(d.getDate() - diffToMon);
  return formatLocalIsoDate(d);
}

export function shouldShowWelcomeBack(lastVisitedAtIso, now = new Date()) {
  if (!lastVisitedAtIso) return false;
  const last = new Date(lastVisitedAtIso);
  if (Number.isNaN(last.getTime())) return false;
  return now.getTime() - last.getTime() > 48 * 60 * 60 * 1000;
}

export function shouldShowExportReminder(meta, now = new Date(), userPreferences = null) {
  if (!meta) return false;
  const hoursThreshold = Number(userPreferences?.backupReminderHours) || 48;
  const mutationThreshold = Number(userPreferences?.backupReminderMutationThreshold) || 10;
  const mutations = Number(meta.mutationsSinceLastExport) || 0;
  const snoozedAtMutations = Number(meta.exportSnoozedAtMutationCount) || 0;

  if (meta.exportBannerDismissedAt) {
    const dismissed = new Date(meta.exportBannerDismissedAt);
    const within24h = !Number.isNaN(dismissed.getTime()) && now.getTime() - dismissed.getTime() < 24 * 60 * 60 * 1000;
    if (within24h && mutations - snoozedAtMutations < mutationThreshold) {
      return false;
    }
  }

  if (!meta.lastExportAt) return true;
  if (mutations >= mutationThreshold) return true;

  const last = new Date(meta.lastExportAt);
  if (Number.isNaN(last.getTime())) return true;
  return now.getTime() - last.getTime() > hoursThreshold * 60 * 60 * 1000;
}

export function mergeFeedDatasetIntoState(state, feedData = { jobs: [] }, sourceHealthData = null, options = {}) {
  return mergeFeedSnapshotIntoState(state, feedData, sourceHealthData, options).nextState;
}

export function reevaluateAllGate2Jobs(jobs = [], settings = {}) {
  return jobs.map((job) => {
    const jd = readJobDescription(job);
    const ev = classifyJobEligibility(
      {
        title: job.title,
        description: jd,
        location: job.location,
        employmentType: job.employmentType
      },
      settings
    );
    const locInfo = classifyLocationPriority(job.location);
    return {
      ...job,
      location: locInfo.normalizedLocation,
      locationPriorityRank: locInfo.priorityRank,
      eligibilityResult: ev.label,
      eligibilityDisplayLabel: ev.displayLabel,
      eligibilityExplanation: ev.explanation,
      eligibilityReasonCodes: ev.reasonCodes,
      eligibilityEvidence: ev.evidence,
      matchedJdText: ev.matchedText,
      eligibilityRuleApplied: ev.reasonCodes[0] || null,
      conflictingText: ev.conflictingText,
      missingUserInfo: ev.missingUserInfo,
      humanConfirmations: ev.humanConfirmations,
      joiningAfterGraduation: ev.joiningAfterGraduation
    };
  });
}

export const reevaluateAllGate1Jobs = reevaluateAllGate2Jobs;
