import {
  STORAGE_KEY_2027,
  createInitialState,
  loadState2027,
  loadState2027WithReport,
  mergeFeedDatasetIntoState,
  prepareJobDescriptionForStorage,
  readJobDescription,
  reevaluateAllGate2Jobs,
  saveState2027,
  shouldShowExportReminder,
  shouldShowWelcomeBack
} from '../utils/storage';
import {
  SCHEMA_VERSION,
  createDSAAttempt,
  createDSAProblem,
  getStrongerDsaMastery,
  mergePlaylistMetadata
} from '../domain/canonicalModel';
import {
  applyBackupRestore,
  buildFullBackupPayload,
  previewBackupRestore
} from '../domain/backupRestore';
import { mergeFeedSnapshotIntoState } from '../domain/jobRefresh';
import { validateEntity, validateStateIntegrity } from '../domain/validation';

/**
 * Shared Data-Access Boundary (Units 01 & 02).
 * Feature modules should read, validate, mutate, and export/restore state
 * exclusively through this service.
 */

export {
  SCHEMA_VERSION,
  STORAGE_KEY_2027,
  createInitialState,
  prepareJobDescriptionForStorage,
  readJobDescription,
  shouldShowExportReminder,
  shouldShowWelcomeBack
};

export function loadAppState(storage) {
  return loadState2027(storage);
}

export function loadAppStateWithReport(storage) {
  return loadState2027WithReport(storage);
}

export function saveAppState(state, storage) {
  return saveState2027(state, storage);
}

export function applyStateMutation(prevState, mutator) {
  const draft = JSON.parse(JSON.stringify(prevState));
  mutator(draft);
  draft.meta = {
    ...(draft.meta || {}),
    mutationsSinceLastExport: (Number(draft.meta?.mutationsSinceLastExport) || 0) + 1
  };
  return draft;
}

export function mergeFeedIntoState(state, feedDataset, sourceHealthData = null, options = {}) {
  return mergeFeedDatasetIntoState(state, feedDataset, sourceHealthData, options);
}

export function mergeFeedIntoStateWithReport(state, feedDataset, sourceHealthData = null, options = {}) {
  return mergeFeedSnapshotIntoState(state, feedDataset, sourceHealthData, options);
}

export async function loadReadOnlyFeedArtifact(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, feed: null, sourceHealth: null, failedFetches: null };
  }
  const fetchJsonSafe = async (url) => {
    try {
      const res = await fetchImpl(url, { cache: 'no-store' });
      if (!res.ok) return null;
      const ct = res.headers?.get?.('content-type') || '';
      if (ct && !ct.includes('json') && !ct.includes('text/plain')) return null;
      return await res.json();
    } catch {
      return null;
    }
  };
  const [feed, health, failed] = await Promise.all([
    fetchJsonSafe('/data/jobs_feed.json'),
    fetchJsonSafe('/data/source_health.json'),
    fetchJsonSafe('/data/failed_fetches.json')
  ]);
  return {
    ok: Boolean(feed && Array.isArray(feed.jobs)),
    feed,
    sourceHealth: health,
    failedFetches: failed
  };
}

export function reevaluateJobsInState(state) {
  return {
    ...state,
    jobs: reevaluateAllGate2Jobs(state.jobs, state.settings)
  };
}

export function createExportSnapshot(state, nowIso = new Date().toISOString()) {
  const snapshot = buildFullBackupPayload(state, nowIso);
  return {
    snapshot,
    filename: `placement-os-2027-${nowIso.slice(0, 10)}.json`,
    jsonContent: JSON.stringify(snapshot, null, 2)
  };
}

export function previewRestoreBackup(rawInput, currentState) {
  return previewBackupRestore(rawInput, currentState, createInitialState);
}

export function commitBackupRestore(preview, currentState, options) {
  return applyBackupRestore(preview, currentState, options);
}

export function validateAppState(state) {
  return validateStateIntegrity(state);
}

export function upsertCanonicalEntity(state, collectionKey, entityType, record) {
  const validation = validateEntity(entityType, record);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors };
  }
  const next = applyStateMutation(state, (draft) => {
    if (!Array.isArray(draft[collectionKey])) draft[collectionKey] = [];
    const list = draft[collectionKey];
    const id = record.canonical_job_id || record.canonicalProblemId || record.id;
    const idx = list.findIndex((item) => (item.canonical_job_id || item.canonicalProblemId || item.id) === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...record };
    } else {
      list.unshift(record);
    }
  });
  return { ok: true, state: next };
}

export function deleteCanonicalEntity(state, collectionKey, id) {
  const referentialBlocks = [];
  if (collectionKey === 'jobs') {
    const linked = (state.applications || []).filter((a) => a.jobId === id && !a.archived);
    if (linked.length > 0) {
      referentialBlocks.push(`${linked.length} active application(s) link to this job`);
    }
  } else if (collectionKey === 'applications') {
    const asmt = (state.assessments || []).filter((a) => a.applicationId === id);
    const intv = (state.interviews || []).filter((i) => i.applicationId === id);
    const offers = (state.offers || []).filter((o) => o.applicationId === id);
    if (asmt.length + intv.length + offers.length > 0) {
      referentialBlocks.push('Assessments, interviews, or offers reference this application');
    }
  } else if (collectionKey === 'dsaProblems') {
    const attempts = (state.dsaAttempts || []).filter((a) => (a.problemId || a.canonicalProblemId) === id);
    if (attempts.length > 0) {
      referentialBlocks.push('Solved/attempt history cannot be silently deleted');
    }
  }

  if (referentialBlocks.length > 0) {
    return {
      ok: false,
      blocked: true,
      errors: referentialBlocks
    };
  }

  const next = applyStateMutation(state, (draft) => {
    draft[collectionKey] = (draft[collectionKey] || []).filter(
      (item) => (item.canonical_job_id || item.canonicalProblemId || item.id) !== id
    );
  });
  return { ok: true, state: next };
}

/**
 * Append-only DSA attempt helper (Unit 02 invariant: solved history never reverts).
 */
export function appendDsaProblemAttempt(state, problemInput, attemptInput) {
  const next = applyStateMutation(state, (draft) => {
    if (!Array.isArray(draft.dsaProblems)) draft.dsaProblems = [];
    if (!Array.isArray(draft.dsaAttempts)) draft.dsaAttempts = [];

    const normalizedProblem = createDSAProblem(problemInput);
    const pid = normalizedProblem.canonicalProblemId;
    const attempt = createDSAAttempt({ ...attemptInput, problemId: pid, canonicalProblemId: pid });
    draft.dsaAttempts.unshift(attempt);

    const existingIdx = draft.dsaProblems.findIndex((p) => (p.canonicalProblemId || p.id) === pid);
    const targetMastery =
      attempt.solveType === 'independent' ? 'solved_independent' : 'solved_assisted';

    if (existingIdx === -1) {
      draft.dsaProblems.unshift({
        ...normalizedProblem,
        attemptCount: 1,
        firstAttemptAt: attempt.attemptedAt,
        lastAttemptAt: attempt.attemptedAt,
        solvedAt: attempt.attemptedAt,
        independentSolved: attempt.independent,
        masteryState: targetMastery
      });
    } else {
      const existing = draft.dsaProblems[existingIdx];
      draft.dsaProblems[existingIdx] = {
        ...existing,
        attemptCount: (Number(existing.attemptCount) || 0) + 1,
        firstAttemptAt: existing.firstAttemptAt || attempt.attemptedAt,
        lastAttemptAt: attempt.attemptedAt,
        solvedAt: existing.solvedAt || attempt.attemptedAt,
        independentSolved: Boolean(existing.independentSolved || attempt.independent),
        masteryState: getStrongerDsaMastery(existing.masteryState, targetMastery)
      };
    }
  });
  return next;
}

export function refreshPlaylistMetadataInState(state, incomingPlaylist, incomingVideos) {
  return applyStateMutation(state, (draft) => {
    if (!Array.isArray(draft.playlists)) draft.playlists = [];
    if (!Array.isArray(draft.playlistVideos)) draft.playlistVideos = [];
    const existingPlaylist = draft.playlists.find(
      (p) => p.id === incomingPlaylist.id || (incomingPlaylist.url && p.url === incomingPlaylist.url)
    );
    const pid = existingPlaylist?.id || incomingPlaylist.id;
    const existingVideos = draft.playlistVideos.filter((v) => v.playlistId === pid);
    const { playlist, videos } = mergePlaylistMetadata(
      existingPlaylist,
      existingVideos,
      { ...incomingPlaylist, id: pid },
      incomingVideos
    );
    draft.playlists = [playlist, ...draft.playlists.filter((p) => p.id !== pid)];
    draft.playlistVideos = [...draft.playlistVideos.filter((v) => v.playlistId !== pid), ...videos];
  });
}

export function normalizeUserError(err, fallbackMessage = 'An unexpected error occurred.') {
  if (!err) {
    return { message: fallbackMessage, code: 'UNKNOWN_ERROR', isQuota: false };
  }
  if (typeof err === 'string') {
    return { message: err || fallbackMessage, code: 'APP_ERROR', isQuota: false };
  }
  const rawMessage = String(err.message || fallbackMessage);
  const isQuota =
    err.name === 'QuotaExceededError' ||
    rawMessage.toLowerCase().includes('quota');
  return {
    message: rawMessage || fallbackMessage,
    code: err.code || err.name || 'APP_ERROR',
    isQuota
  };
}
