import { describe, expect, it } from 'vitest';
import {
  SCHEMA_VERSION,
  createApplication,
  createAssessment,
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
  deriveCanonicalJobId,
  mergeJobSourceUpdate,
  mergePlaylistMetadata
} from '../../src/domain/canonicalModel';
import { migrateStateToLatest } from '../../src/domain/migrations';
import { validateStateIntegrity } from '../../src/domain/validation';
import {
  appendDsaProblemAttempt,
  commitBackupRestore,
  createExportSnapshot,
  createInitialState,
  deleteCanonicalEntity,
  loadAppStateWithReport,
  previewRestoreBackup,
  refreshPlaylistMetadataInState,
  saveAppState,
  shouldShowExportReminder
} from '../../src/services/dataAccess';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
    get length() {
      return map.size;
    },
    key: (i) => Array.from(map.keys())[i] ?? null
  };
}

describe('Unit 02 — Canonical data model, validation & integrity invariants', () => {
  it('constructs and validates all 17 canonical entities and relationships', () => {
    const state = createInitialState('2026-12-05T00:00:00.000Z');
    const job = createJob({
      company: 'Razorpay',
      title: 'Associate Data Analyst',
      atsProvider: 'greenhouse',
      requisitionId: 'REQ-42',
      officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/42'
    });
    const app = createApplication({
      jobId: job.canonical_job_id,
      company: job.company,
      role: job.title,
      status: 'Applied',
      dateApplied: '2026-12-05'
    });
    const asmt = createAssessment({ applicationId: app.id, company: app.company, role: app.role, dueDate: '2026-12-10' });
    const intv = createInterview({ applicationId: app.id, company: app.company, role: app.role, scheduledAt: '2026-12-14' });
    const offer = createOffer({ applicationId: app.id, company: app.company, role: app.role, ctc: '₹9 LPA', fixedPay: '₹8 LPA' });
    const learning = createLearningItem({ topic: 'SQL Window Functions', category: 'SQL', level: 'Beginner' });
    const playlist = createPlaylist({ title: 'Python DSA', url: 'https://www.youtube.com/playlist?list=PL123' });
    const video = createPlaylistVideo({ playlistId: playlist.id, videoId: 'vid-1', title: 'Intro', completed: true });
    const prob = createDSAProblem({ title: 'Two Sum', platform: 'LeetCode', platformId: '1', masteryState: 'solved_independent', independentSolved: true });
    const attempt = createDSAAttempt({ problemId: prob.canonicalProblemId, solveType: 'independent' });
    const project = createProject({ name: 'ResumeIQ', repoUrl: 'https://github.com/asg-7/resumeiq', status: 'Audit' });
    const milestone = createProjectMilestone({ projectId: project.id, title: 'Add unit tests' });
    const cred = createCredential({ provider: 'Microsoft', name: 'Applied Skills' });
    const refreshRun = createRefreshRun({ trigger: 'manual', overallStatus: 'success' });
    const company = createCompany({ company_name: 'Groww', careers_url: 'https://groww.in/careers', test_status: 'verified_active' });
    const prefs = createUserPreferences({ lastBackupAt: '2026-12-05T00:00:00.000Z' });

    state.jobs = [job];
    state.companies = [company];
    state.applications = [app];
    state.assessments = [asmt];
    state.interviews = [intv];
    state.offers = [offer];
    state.learningItems = [learning];
    state.playlists = [playlist];
    state.playlistVideos = [video];
    state.dsaProblems = [prob];
    state.dsaAttempts = [attempt];
    state.projects = [project];
    state.projectMilestones = [milestone];
    state.credentials = [cred];
    state.refreshRuns = [refreshRun];
    state.userPreferences = prefs;

    const validation = validateStateIntegrity(state);
    expect(validation.valid).toBe(true);
    expect(validation.errors).toEqual([]);
  });

  it('derives deterministic canonical job IDs and preserves user-owned fields on source merge', () => {
    const id1 = deriveCanonicalJobId({
      atsProvider: 'greenhouse',
      requisitionId: '9981',
      company: 'Razorpay',
      title: 'Backend Engineer'
    });
    const id2 = deriveCanonicalJobId({
      atsProvider: 'greenhouse',
      requisitionId: '9981',
      company: 'Razorpay',
      title: 'Backend Engineer (Updated)'
    });
    expect(id1).toBe(id2);

    const existing = createJob({
      canonical_job_id: id1,
      company: 'Razorpay',
      title: 'Backend Engineer',
      applicationStatus: 'Applied',
      verificationLevel: 'manually_confirmed',
      notes: 'Referred by alumni'
    });
    const incoming = createJob({
      canonical_job_id: id1,
      company: 'Razorpay',
      title: 'Backend Engineer I',
      applicationStatus: 'Discovered',
      verificationLevel: 'auto_verified',
      notes: ''
    });

    const merged = mergeJobSourceUpdate(existing, incoming);
    expect(merged.title).toBe('Backend Engineer I');
    expect(merged.applicationStatus).toBe('Applied');
    expect(merged.verificationLevel).toBe('manually_confirmed');
    expect(merged.notes).toBe('Referred by alumni');
  });

  it('keeps DSA attempts append-only, preserves playlist completion, and guards referential deletes', () => {
    let state = createInitialState();
    state = appendDsaProblemAttempt(
      state,
      { title: 'Valid Anagram', platform: 'LeetCode', platformId: '242' },
      { solveType: 'independent', language: 'Python' }
    );
    state = appendDsaProblemAttempt(
      state,
      { title: 'Valid Anagram', platform: 'LeetCode', platformId: '242' },
      { solveType: 'viewed_solution', language: 'Python' }
    );

    expect(state.dsaProblems).toHaveLength(1);
    expect(state.dsaAttempts).toHaveLength(2);
    expect(state.dsaProblems[0].independentSolved).toBe(true);
    expect(state.dsaProblems[0].masteryState).toBe('solved_independent');

    const delBlocked = deleteCanonicalEntity(state, 'dsaProblems', state.dsaProblems[0].canonicalProblemId);
    expect(delBlocked.ok).toBe(false);
    expect(delBlocked.blocked).toBe(true);

    const pl = createPlaylist({ id: 'pl-1', title: 'Python Basics', url: 'https://youtube.com/playlist?list=PL1' });
    const v1 = createPlaylistVideo({ playlistId: 'pl-1', videoId: 'v1', title: 'Part 1', completed: true, notes: 'Done!' });
    state.playlists = [pl];
    state.playlistVideos = [v1];

    const refreshed = refreshPlaylistMetadataInState(
      state,
      { id: 'pl-1', title: 'Python Basics (Renamed)', url: pl.url },
      [
        { videoId: 'v1', title: 'Part 1 Updated', position: 1 },
        { videoId: 'v2', title: 'Part 2', position: 2 }
      ]
    );
    const rv1 = refreshed.playlistVideos.find((v) => v.videoId === 'v1');
    const rv2 = refreshed.playlistVideos.find((v) => v.videoId === 'v2');
    expect(rv1.completed).toBe(true);
    expect(rv1.notes).toBe('Done!');
    expect(rv2.completed).toBe(false);

    // Removed video remains in history as unavailable
    const { videos: afterRemoval } = mergePlaylistMetadata(pl, refreshed.playlistVideos, pl, [
      { videoId: 'v2', title: 'Part 2', position: 2 }
    ]);
    expect(afterRemoval.find((v) => v.videoId === 'v1').unavailable).toBe(true);
    expect(afterRemoval.find((v) => v.videoId === 'v1').completed).toBe(true);
  });
});

describe('Unit 02 — Persistence, migrations, backup reminders & wipe-and-restore drill', () => {
  it('migrates 2027.1 state to current schema and rejects unknown future schema versions', () => {
    const oldState = {
      schemaVersion: '2027.1',
      jobs: [{ id: 'j-legacy-1', company: 'Groww', title: 'Analyst', applicationStatus: 'Applied' }],
      applications: [{ id: 'a-legacy-1', jobId: 'j-legacy-1', company: 'Groww', role: 'Analyst', status: 'Applied' }]
    };
    const migrated = migrateStateToLatest(oldState, createInitialState);
    expect(migrated.ok).toBe(true);
    expect(migrated.state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.state.jobs[0].canonical_job_id).toBe('j-legacy-1');
    expect(migrated.state.applications[0].statusHistory).toHaveLength(1);

    const future = migrateStateToLatest({ schemaVersion: '2029.5', jobs: [] }, createInitialState);
    expect(future.ok).toBe(false);
    expect(future.code).toBe('UNSUPPORTED_SCHEMA_VERSION');
  });

  it('triggers backup reminder at >48h elapsed OR 10+ mutations', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(shouldShowExportReminder({ lastExportAt: null, mutationsSinceLastExport: 0 }, now)).toBe(true);
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-08T11:59:00Z', mutationsSinceLastExport: 0 }, now)).toBe(true);
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-09T12:00:00Z', mutationsSinceLastExport: 9 }, now)).toBe(false);
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-09T12:00:00Z', mutationsSinceLastExport: 10 }, now)).toBe(true);
  });

  it('rejects malformed JSON, unsupported schema versions, duplicate IDs, and missing references', () => {
    const current = createInitialState();

    const malformed = previewRestoreBackup('{bad json', current);
    expect(malformed.ok).toBe(false);
    expect(malformed.code).toBe('MALFORMED_JSON');

    const future = previewRestoreBackup(JSON.stringify({ schemaVersion: '2028.1', jobs: [] }), current);
    expect(future.ok).toBe(false);
    expect(future.code).toBe('UNSUPPORTED_SCHEMA_VERSION');

    const brokenPayload = {
      schemaVersion: SCHEMA_VERSION,
      jobs: [
        createJob({ canonical_job_id: 'j-dup', company: 'A', title: 'R1' }),
        createJob({ canonical_job_id: 'j-dup', company: 'A', title: 'R1' })
      ],
      assessments: [
        createAssessment({ id: 'asmt-orphan', applicationId: 'missing-app-id', company: 'A', role: 'R1' })
      ]
    };
    const preview = previewRestoreBackup(JSON.stringify(brokenPayload), current);
    expect(preview.ok).toBe(true);
    expect(preview.invalidRecords.length).toBe(2);
    expect(preview.invalidRecords.some((r) => r.errors[0].includes('Duplicate'))).toBe(true);
    expect(preview.invalidRecords.some((r) => r.errors[0].includes('missing referenced'))).toBe(true);
  });

  it('handles conflicting imports safely by preserving stronger user state unless overwrite is explicitly confirmed', () => {
    const current = createInitialState();
    const job = createJob({ canonical_job_id: 'job-1', company: 'Meesho', title: 'Data Analyst', applicationStatus: 'Applied' });
    const app = createApplication({ id: 'app-1', jobId: 'job-1', company: 'Meesho', role: 'Data Analyst', status: 'Offer', notes: 'Local offer note' });
    current.jobs = [job];
    current.applications = [app];

    const incomingBackup = createExportSnapshot({
      ...createInitialState(),
      jobs: [createJob({ canonical_job_id: 'job-1', company: 'Meesho', title: 'Data Analyst', applicationStatus: 'Saved' })],
      applications: [createApplication({ id: 'app-1', jobId: 'job-1', company: 'Meesho', role: 'Data Analyst', status: 'Saved', notes: 'Stale note' })]
    }).snapshot;

    const preview = previewRestoreBackup(JSON.stringify(incomingBackup), current);
    expect(preview.conflicts.length).toBeGreaterThanOrEqual(2);

    const safeRestore = commitBackupRestore(preview, current, { overwriteUserFields: false });
    expect(safeRestore.ok).toBe(true);
    expect(safeRestore.nextState.applications[0].status).toBe('Offer');
    expect(safeRestore.nextState.applications[0].notes).toBe('Local offer note');
    expect(safeRestore.report.preservedConflicts).toBeGreaterThanOrEqual(2);

    const overwriteRestore = commitBackupRestore(preview, current, { overwriteUserFields: true });
    expect(overwriteRestore.nextState.applications[0].status).toBe('Saved');
    expect(overwriteRestore.nextState.applications[0].notes).toBe('Stale note');
    expect(overwriteRestore.report.overwrittenConflicts).toBeGreaterThanOrEqual(2);
  });

  it('completes full wipe-and-restore drill preserving all entities and relationships across storage reload', () => {
    const storage = createMemoryStorage();
    let state = createInitialState('2026-12-05T00:00:00Z');
    const job = createJob({ canonical_job_id: 'job-drill-1', company: 'CRED', title: 'Backend Engineer' });
    const app = createApplication({ id: 'app-drill-1', jobId: job.canonical_job_id, company: 'CRED', role: 'Backend Engineer', status: 'Applied' });
    const asmt = createAssessment({ id: 'asmt-drill-1', applicationId: app.id, company: 'CRED', role: 'Backend Engineer', dueDate: '2026-12-12' });
    const project = createProject({ id: 'proj-drill-1', name: 'Grocery Intelligence', status: 'Testing' });
    const milestone = createProjectMilestone({ id: 'pm-drill-1', projectId: project.id, title: 'Verify extension manifest' });

    state.jobs = [job];
    state.applications = [app];
    state.assessments = [asmt];
    state.projects = [project];
    state.projectMilestones = [milestone];
    state = appendDsaProblemAttempt(state, { title: 'Binary Search', platform: 'LeetCode', platformId: '704' }, { solveType: 'independent' });

    saveAppState(state, storage);
    const { jsonContent } = createExportSnapshot(state, '2026-12-05T01:00:00Z');

    // Wipe storage completely
    storage.clear();
    const afterWipe = loadAppStateWithReport(storage);
    expect(afterWipe.state.applications).toHaveLength(0);

    // Restore from exported JSON
    const preview = previewRestoreBackup(jsonContent, afterWipe.state);
    expect(preview.ok).toBe(true);
    expect(preview.invalidRecords).toHaveLength(0);
    const restored = commitBackupRestore(preview, afterWipe.state, { overwriteUserFields: false });
    expect(restored.ok).toBe(true);

    saveAppState(restored.nextState, storage);
    const reloaded = loadAppStateWithReport(storage);
    expect(reloaded.ok).toBe(true);
    expect(reloaded.state.jobs.some((j) => j.canonical_job_id === 'job-drill-1')).toBe(true);
    expect(reloaded.state.applications[0].jobId).toBe('job-drill-1');
    expect(reloaded.state.assessments[0].applicationId).toBe('app-drill-1');
    expect(reloaded.state.projectMilestones[0].projectId).toBe('proj-drill-1');
    expect(reloaded.state.dsaProblems[0].independentSolved).toBe(true);
    expect(reloaded.state.dsaAttempts).toHaveLength(1);
    expect(validateStateIntegrity(reloaded.state).valid).toBe(true);
  });
});
