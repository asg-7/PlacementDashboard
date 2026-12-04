import {
  SCHEMA_VERSION,
  SUPPORTED_SCHEMA_VERSIONS,
  createApplication,
  createCompany,
  createCredential,
  createDSAAttempt,
  createDSAProblem,
  createInterview,
  createJob,
  createLearningItem,
  createOffer,
  createPlaylist,
  createPlaylistVideo,
  createProject,
  createProjectMilestone,
  createRefreshRun,
  createUserPreferences,
  createAssessment
} from './canonicalModel.js';

export function parseSchemaVersion(version) {
  const match = String(version || '').trim().match(/^(\d+)\.(\d+)$/);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]) };
}

export function isSupportedSchemaVersion(version) {
  return SUPPORTED_SCHEMA_VERSIONS.includes(String(version || '').trim());
}

export function migrateStateToLatest(rawState, createEmptyStateFn) {
  if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) {
    return {
      ok: false,
      code: 'INVALID_STATE_STRUCTURE',
      error: 'State payload must be a JSON object.'
    };
  }

  const version = String(rawState.schemaVersion || '').trim();
  if (!version) {
    return {
      ok: false,
      code: 'MISSING_SCHEMA_VERSION',
      error: 'Backup or stored state is missing schemaVersion.'
    };
  }

  if (!isSupportedSchemaVersion(version)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      schemaVersion: version,
      error: `Unsupported schemaVersion "${version}". Supported versions: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')}. Unknown future schema versions cannot be silently imported.`
    };
  }

  const base = createEmptyStateFn();

  const migratedJobs = Array.isArray(rawState.jobs)
    ? rawState.jobs.map((j) => createJob(j))
    : base.jobs;

  const migratedCompanies = Array.isArray(rawState.companies)
    ? rawState.companies.map((c, idx) => createCompany(c, idx))
    : base.companies;

  const migratedApplications = Array.isArray(rawState.applications)
    ? rawState.applications.map((a) => createApplication(a))
    : base.applications;

  const migratedAssessments = Array.isArray(rawState.assessments)
    ? rawState.assessments.map((a) => createAssessment(a))
    : [];

  const migratedInterviews = Array.isArray(rawState.interviews)
    ? rawState.interviews.map((i) => createInterview(i))
    : [];

  const migratedOffers = Array.isArray(rawState.offers)
    ? rawState.offers.map((o) => createOffer(o))
    : [];

  const migratedLearningItems = Array.isArray(rawState.learningItems)
    ? rawState.learningItems.map((l) => createLearningItem(l))
    : [];

  const migratedPlaylists = Array.isArray(rawState.playlists)
    ? rawState.playlists.map((p) => createPlaylist(p))
    : [];

  const migratedPlaylistVideos = Array.isArray(rawState.playlistVideos)
    ? rawState.playlistVideos.map((v) => createPlaylistVideo(v))
    : [];

  const migratedDsaProblems = Array.isArray(rawState.dsaProblems)
    ? rawState.dsaProblems.map((p) => createDSAProblem(p))
    : [];

  const migratedDsaAttempts = Array.isArray(rawState.dsaAttempts)
    ? rawState.dsaAttempts.map((a) => createDSAAttempt(a))
    : [];

  const migratedProjects = Array.isArray(rawState.projects)
    ? rawState.projects.map((p) => createProject(p))
    : [];

  const migratedProjectMilestones = Array.isArray(rawState.projectMilestones)
    ? rawState.projectMilestones.map((m) => createProjectMilestone(m))
    : [];

  const migratedCredentials = Array.isArray(rawState.credentials)
    ? rawState.credentials.map((c) => createCredential(c))
    : [];

  const migratedRefreshRuns = Array.isArray(rawState.refreshRuns)
    ? rawState.refreshRuns.map((r) => createRefreshRun(r))
    : [];

  const nextMeta = {
    ...base.meta,
    ...(rawState.meta || {}),
    mutationsSinceLastExport: Number(rawState.meta?.mutationsSinceLastExport) || 0,
    migratedFromVersion: version !== SCHEMA_VERSION ? version : rawState.meta?.migratedFromVersion || null
  };

  const nextWeeklyTargets = {
    ...base.weeklyTargets,
    ...(rawState.weeklyTargets || {})
  };

  const nextUserPreferences = createUserPreferences({
    ...base.userPreferences,
    ...(rawState.userPreferences || {}),
    weeklyTargets: {
      ...nextWeeklyTargets,
      ...(rawState.userPreferences?.weeklyTargets || {})
    },
    lastBackupAt: rawState.userPreferences?.lastBackupAt ?? nextMeta.lastExportAt ?? null
  });

  const existingLinks = Array.isArray(rawState.curriculumLinks) ? [...rawState.curriculumLinks] : [];
  const existingNames = new Set(existingLinks.map((l) => String(l?.name || '').toLowerCase()));
  const mergedCurriculumLinks = [
    ...existingLinks,
    ...(base.curriculumLinks || []).filter((l) => !existingNames.has(String(l?.name || '').toLowerCase()))
  ];

  const nextState = {
    ...base,
    ...rawState,
    schemaVersion: SCHEMA_VERSION,
    meta: nextMeta,
    settings: { ...base.settings, ...(rawState.settings || {}) },
    weeklyTargets: nextWeeklyTargets,
    userPreferences: nextUserPreferences,
    companies: migratedCompanies,
    jobs: migratedJobs,
    applications: migratedApplications,
    assessments: migratedAssessments,
    interviews: migratedInterviews,
    offers: migratedOffers,
    learningItems: migratedLearningItems,
    playlists: migratedPlaylists,
    playlistVideos: migratedPlaylistVideos,
    dsaProblems: migratedDsaProblems,
    dsaAttempts: migratedDsaAttempts,
    projects: migratedProjects,
    projectMilestones: migratedProjectMilestones,
    postMvpIdeas:
      Array.isArray(rawState.postMvpIdeas) && rawState.postMvpIdeas.length > 0
        ? rawState.postMvpIdeas.map((x) => ({ ...x }))
        : base.postMvpIdeas || [],
    credentials: migratedCredentials,
    refreshRuns: migratedRefreshRuns,
    curriculumLinks: mergedCurriculumLinks,
    preparation: {
      ...base.preparation,
      ...(rawState.preparation || {})
    }
  };

  return { ok: true, state: nextState, migratedFrom: version };
}
