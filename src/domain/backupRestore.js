import {
  APPLICATION_STATUS_RANK,
  DSA_MASTERY_RANK,
  SCHEMA_VERSION,
  VIDEO_STATUS_RANK,
  getStrongerApplicationStatus,
  getStrongerDsaMastery,
  getStrongerResourceProgress,
  getStrongerVideoStatus,
  mergeJobSourceUpdate
} from './canonicalModel.js';
import { isSupportedSchemaVersion, migrateStateToLatest } from './migrations.js';
import { validateEntity } from './validation.js';

const CANONICAL_COLLECTIONS = [
  { key: 'jobs', entityType: 'Job', getId: (x) => x.canonical_job_id || x.id, labelFn: (x) => `${x.company} — ${x.title}` },
  { key: 'companies', entityType: 'Company', getId: (x) => x.id, labelFn: (x) => x.company_name || x.name },
  { key: 'applications', entityType: 'Application', getId: (x) => x.id, labelFn: (x) => `${x.company} — ${x.role}` },
  { key: 'assessments', entityType: 'Assessment', getId: (x) => x.id, labelFn: (x) => `${x.company} (${x.type})` },
  { key: 'interviews', entityType: 'Interview', getId: (x) => x.id, labelFn: (x) => `${x.company} — ${x.round}` },
  { key: 'offers', entityType: 'Offer', getId: (x) => x.id, labelFn: (x) => `${x.company} — ${x.role}` },
  { key: 'learningItems', entityType: 'LearningItem', getId: (x) => x.id, labelFn: (x) => `${x.category}: ${x.topic}` },
  { key: 'playlists', entityType: 'Playlist', getId: (x) => x.id, labelFn: (x) => x.title || x.url },
  { key: 'playlistVideos', entityType: 'PlaylistVideo', getId: (x) => x.id, labelFn: (x) => x.title },
  { key: 'dsaProblems', entityType: 'DSAProblem', getId: (x) => x.canonicalProblemId || x.id, labelFn: (x) => x.title },
  { key: 'dsaAttempts', entityType: 'DSAAttempt', getId: (x) => x.id, labelFn: (x) => `${x.problemId} (${x.solveType})` },
  { key: 'projects', entityType: 'Project', getId: (x) => x.id, labelFn: (x) => x.name },
  { key: 'projectMilestones', entityType: 'ProjectMilestone', getId: (x) => x.id, labelFn: (x) => x.title },
  { key: 'credentials', entityType: 'Credential', getId: (x) => x.id, labelFn: (x) => `${x.provider}: ${x.name}` },
  { key: 'refreshRuns', entityType: 'RefreshRun', getId: (x) => x.id, labelFn: (x) => `${x.trigger} @ ${x.startedAt}` },
  { key: 'platformConnections', entityType: 'PlatformConnection', getId: (x) => x.id, labelFn: (x) => `${x.provider} (${x.status})` },
  { key: 'platformSubmissions', entityType: 'PlatformSubmission', getId: (x) => x.id, labelFn: (x) => `${x.provider}: ${x.title}` },
  { key: 'learningResources', entityType: 'LearningResource', getId: (x) => x.id, labelFn: (x) => `${x.subject}: ${x.title}` },
  { key: 'resourceProgress', entityType: 'ResourceProgress', getId: (x) => x.id, labelFn: (x) => `${x.resourceId}${x.videoId ? ` (${x.videoId})` : ''}` }
];

export function buildFullBackupPayload(state, nowIso = new Date().toISOString()) {
  return {
    ...state,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso,
    meta: {
      ...(state.meta || {}),
      lastExportAt: nowIso,
      mutationsSinceLastExport: 0
    },
    userPreferences: {
      ...(state.userPreferences || {}),
      lastBackupAt: nowIso
    }
  };
}

export function parseBackupPayload(rawInput) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch (err) {
      return {
        ok: false,
        code: 'MALFORMED_JSON',
        error: `Malformed JSON file: ${err?.message || 'Unable to parse JSON'}`
      };
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      code: 'INVALID_STRUCTURE',
      error: 'Backup payload must be a JSON object.'
    };
  }

  if (parsed.keys?.['placementOS.v2'] || (Array.isArray(parsed.companies) && !parsed.schemaVersion)) {
    return {
      ok: true,
      kind: 'legacy_v2',
      payload: parsed.keys ? parsed : { keys: { 'placementOS.v2': parsed } }
    };
  }

  if (!parsed.schemaVersion) {
    return {
      ok: false,
      code: 'UNRECOGNIZED_FORMAT',
      error: 'Unrecognized JSON backup format: missing schemaVersion.'
    };
  }

  if (!isSupportedSchemaVersion(parsed.schemaVersion)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      schemaVersion: String(parsed.schemaVersion),
      error: `Unsupported backup schemaVersion "${parsed.schemaVersion}". Cannot silently import unknown future schema versions.`
    };
  }

  return {
    ok: true,
    kind: 'canonical',
    payload: parsed
  };
}

function detectRecordConflict(entityType, currentItem, incomingItem) {
  const reasons = [];

  if (entityType === 'Job') {
    const curRank = APPLICATION_STATUS_RANK[currentItem.applicationStatus] ?? 0;
    const incRank = APPLICATION_STATUS_RANK[incomingItem.applicationStatus] ?? 0;
    if (incRank < curRank) {
      reasons.push(`applicationStatus would downgrade (${currentItem.applicationStatus} -> ${incomingItem.applicationStatus})`);
    }
    if (currentItem.notes && incomingItem.notes !== undefined && incomingItem.notes !== currentItem.notes) {
      reasons.push('notes differ');
    }
    if (
      currentItem.verificationLevel === 'manually_confirmed' &&
      incomingItem.verificationLevel &&
      incomingItem.verificationLevel !== 'manually_confirmed'
    ) {
      reasons.push(`verificationLevel would downgrade (${currentItem.verificationLevel} -> ${incomingItem.verificationLevel})`);
    }
  } else if (entityType === 'Application') {
    const curRank = APPLICATION_STATUS_RANK[currentItem.status] ?? 0;
    const incRank = APPLICATION_STATUS_RANK[incomingItem.status] ?? 0;
    if (incRank < curRank) {
      reasons.push(`status would downgrade (${currentItem.status} -> ${incomingItem.status})`);
    }
    if (currentItem.notes && incomingItem.notes !== undefined && incomingItem.notes !== currentItem.notes) {
      reasons.push('notes differ');
    }
    if (currentItem.dateApplied && incomingItem.dateApplied !== currentItem.dateApplied) {
      reasons.push('dateApplied differs');
    }
  } else if (entityType === 'DSAProblem') {
    const curRank = DSA_MASTERY_RANK[currentItem.masteryState] ?? 0;
    const incRank = DSA_MASTERY_RANK[incomingItem.masteryState] ?? 0;
    if (incRank < curRank || (currentItem.independentSolved && !incomingItem.independentSolved)) {
      reasons.push(`solved mastery would downgrade (${currentItem.masteryState} -> ${incomingItem.masteryState})`);
    }
    if (currentItem.mistakeNotes && incomingItem.mistakeNotes !== undefined && incomingItem.mistakeNotes !== currentItem.mistakeNotes) {
      reasons.push('mistakeNotes differ');
    }
  } else if (entityType === 'PlaylistVideo') {
    const curRank = VIDEO_STATUS_RANK[currentItem.status] ?? 0;
    const incRank = VIDEO_STATUS_RANK[incomingItem.status] ?? 0;
    if (incRank < curRank || (currentItem.completed && !incomingItem.completed)) {
      reasons.push('completed video progress would revert');
    }
    if (currentItem.notes && incomingItem.notes !== undefined && incomingItem.notes !== currentItem.notes) {
      reasons.push('video notes differ');
    }
  } else if (entityType === 'Project' || entityType === 'ProjectMilestone') {
    if (currentItem.notes && incomingItem.notes !== undefined && incomingItem.notes !== currentItem.notes) {
      reasons.push('notes differ');
    }
    if (currentItem.status && incomingItem.status && currentItem.status !== incomingItem.status) {
      reasons.push(`status differs (${currentItem.status} vs ${incomingItem.status})`);
    }
  }

  return reasons;
}

function buildReferenceSets(state) {
  return {
    jobIds: new Set((state.jobs || []).map((j) => j.canonical_job_id || j.id).filter(Boolean)),
    applicationIds: new Set((state.applications || []).map((a) => a.id).filter(Boolean)),
    playlistIds: new Set((state.playlists || []).map((p) => p.id).filter(Boolean)),
    dsaProblemIds: new Set((state.dsaProblems || []).map((p) => p.canonicalProblemId || p.id).filter(Boolean)),
    projectIds: new Set((state.projects || []).map((p) => p.id).filter(Boolean))
  };
}

export function previewBackupRestore(rawInput, currentState, createEmptyStateFn) {
  const parsedRes = parseBackupPayload(rawInput);
  if (!parsedRes.ok) {
    return parsedRes;
  }

  if (parsedRes.kind === 'legacy_v2') {
    return {
      ok: true,
      kind: 'legacy_v2',
      payload: parsedRes.payload,
      additions: [],
      updates: [],
      conflicts: [],
      invalidRecords: [],
      unchangedCount: 0,
      summary: { additions: 0, updates: 0, conflicts: 0, invalid: 0, unchanged: 0 }
    };
  }

  const migratedRes = migrateStateToLatest(parsedRes.payload, createEmptyStateFn);
  if (!migratedRes.ok) {
    return migratedRes;
  }

  const incomingState = migratedRes.state;
  const combinedRefs = {
    jobIds: new Set([...buildReferenceSets(currentState).jobIds, ...buildReferenceSets(incomingState).jobIds]),
    applicationIds: new Set([...buildReferenceSets(currentState).applicationIds, ...buildReferenceSets(incomingState).applicationIds]),
    playlistIds: new Set([...buildReferenceSets(currentState).playlistIds, ...buildReferenceSets(incomingState).playlistIds]),
    dsaProblemIds: new Set([...buildReferenceSets(currentState).dsaProblemIds, ...buildReferenceSets(incomingState).dsaProblemIds]),
    projectIds: new Set([...buildReferenceSets(currentState).projectIds, ...buildReferenceSets(incomingState).projectIds])
  };

  const additions = [];
  const updates = [];
  const conflicts = [];
  const invalidRecords = [];
  let unchangedCount = 0;

  for (const col of CANONICAL_COLLECTIONS) {
    const curList = Array.isArray(currentState[col.key]) ? currentState[col.key] : [];
    const incList = Array.isArray(incomingState[col.key]) ? incomingState[col.key] : [];

    const curMap = new Map(curList.map((item) => [col.getId(item), item]));
    const seenIncomingIds = new Set();

    for (const incItem of incList) {
      const id = col.getId(incItem);
      if (id && seenIncomingIds.has(id)) {
        invalidRecords.push({
          collection: col.key,
          entityType: col.entityType,
          id,
          label: col.labelFn(incItem),
          errors: [`Duplicate ${col.entityType} ID "${id}" inside backup payload`]
        });
        continue;
      }
      if (id) seenIncomingIds.add(id);

      const validation = validateEntity(col.entityType, incItem, combinedRefs);
      if (!validation.valid) {
        invalidRecords.push({
          collection: col.key,
          entityType: col.entityType,
          id: id || '(missing)',
          label: col.labelFn(incItem) || '(invalid)',
          errors: validation.errors
        });
        continue;
      }

      const existing = curMap.get(id);
      if (!existing) {
        additions.push({
          collection: col.key,
          entityType: col.entityType,
          id,
          label: col.labelFn(incItem),
          record: incItem
        });
      } else {
        const conflictReasons = detectRecordConflict(col.entityType, existing, incItem);
        if (conflictReasons.length > 0) {
          conflicts.push({
            collection: col.key,
            entityType: col.entityType,
            id,
            label: col.labelFn(incItem),
            reasons: conflictReasons,
            existing,
            incoming: incItem
          });
        } else if (JSON.stringify(existing) !== JSON.stringify(incItem)) {
          updates.push({
            collection: col.key,
            entityType: col.entityType,
            id,
            label: col.labelFn(incItem),
            existing,
            incoming: incItem
          });
        } else {
          unchangedCount += 1;
        }
      }
    }
  }

  return {
    ok: true,
    kind: 'canonical',
    migratedFrom: migratedRes.migratedFrom,
    incomingState,
    additions,
    updates,
    conflicts,
    invalidRecords,
    unchangedCount,
    summary: {
      additions: additions.length,
      updates: updates.length,
      conflicts: conflicts.length,
      invalid: invalidRecords.length,
      unchanged: unchangedCount
    }
  };
}

function resolveNonOverwritingMerge(entityType, existing, incoming) {
  if (entityType === 'Job') {
    return mergeJobSourceUpdate(existing, incoming);
  }
  if (entityType === 'Application') {
    return {
      ...incoming,
      ...existing,
      status: getStrongerApplicationStatus(existing.status, incoming.status),
      notes: existing.notes || incoming.notes || '',
      dateApplied: existing.dateApplied || incoming.dateApplied || '',
      resumeVersion: existing.resumeVersion || incoming.resumeVersion || '',
      statusHistory:
        (existing.statusHistory?.length || 0) >= (incoming.statusHistory?.length || 0)
          ? existing.statusHistory
          : incoming.statusHistory
    };
  }
  if (entityType === 'DSAProblem') {
    const strongerMastery = getStrongerDsaMastery(existing.masteryState, incoming.masteryState);
    return {
      ...incoming,
      ...existing,
      masteryState: strongerMastery,
      independentSolved: Boolean(existing.independentSolved || incoming.independentSolved),
      attemptCount: Math.max(Number(existing.attemptCount) || 0, Number(incoming.attemptCount) || 0),
      solvedAt: existing.solvedAt || incoming.solvedAt || null,
      mistakeNotes: existing.mistakeNotes || incoming.mistakeNotes || ''
    };
  }
  if (entityType === 'PlaylistVideo') {
    const stronger = getStrongerVideoStatus(existing.status, incoming.status);
    const completed = Boolean(existing.completed || incoming.completed || stronger === 'completed');
    return {
      ...incoming,
      ...existing,
      status: completed ? 'completed' : stronger,
      completed,
      watchedDate: existing.watchedDate || incoming.watchedDate || null,
      notes: existing.notes || incoming.notes || ''
    };
  }
  if (entityType === 'ResourceProgress') {
    const stronger = getStrongerResourceProgress(existing.status, incoming.status);
    return {
      ...incoming,
      ...existing,
      status: stronger,
      doneAt: existing.doneAt || incoming.doneAt || null,
      notes: existing.notes || incoming.notes || ''
    };
  }
  return { ...incoming, ...existing };
}

export function applyBackupRestore(preview, currentState, options = {}) {
  const { overwriteUserFields = false } = options;

  if (!preview || !preview.ok || preview.kind !== 'canonical') {
    return {
      ok: false,
      error: preview?.error || 'Restore preview is not valid for canonical restore.'
    };
  }

  const next = JSON.parse(JSON.stringify(currentState));
  const collectionMap = new Map(CANONICAL_COLLECTIONS.map((c) => [c.key, c]));

  let addedCount = 0;
  let updatedCount = 0;
  let preservedConflictsCount = 0;
  let overwrittenConflictsCount = 0;

  for (const add of preview.additions) {
    if (!Array.isArray(next[add.collection])) next[add.collection] = [];
    next[add.collection].push(JSON.parse(JSON.stringify(add.record)));
    addedCount += 1;
  }

  for (const upd of preview.updates) {
    const col = collectionMap.get(upd.collection);
    const list = next[upd.collection] || [];
    const idx = list.findIndex((item) => col.getId(item) === upd.id);
    if (idx !== -1) {
      list[idx] = resolveNonOverwritingMerge(upd.entityType, list[idx], upd.incoming);
      updatedCount += 1;
    }
  }

  for (const conf of preview.conflicts) {
    const col = collectionMap.get(conf.collection);
    const list = next[conf.collection] || [];
    const idx = list.findIndex((item) => col.getId(item) === conf.id);
    if (idx !== -1) {
      if (overwriteUserFields) {
        list[idx] = JSON.parse(JSON.stringify(conf.incoming));
        overwrittenConflictsCount += 1;
      } else {
        list[idx] = resolveNonOverwritingMerge(conf.entityType, list[idx], conf.incoming);
        preservedConflictsCount += 1;
      }
    }
  }

  // Merge non-collection user arrays/objects cleanly (outreach, opportunities, checkpoints, preparation)
  const inc = preview.incomingState;
  const existingOutreachIds = new Set((next.outreach || []).map((o) => o.id));
  for (const o of inc.outreach || []) {
    if (!existingOutreachIds.has(o.id)) {
      next.outreach = [...(next.outreach || []), o];
    }
  }
  const existingOppIds = new Set((next.opportunities || []).map((o) => o.id));
  for (const o of inc.opportunities || []) {
    if (!existingOppIds.has(o.id)) {
      next.opportunities = [...(next.opportunities || []), o];
    }
  }

  // Merge legacy preparation.dsaLogs append-only without losing existing entries
  const existingLogIds = new Set((next.preparation?.dsaLogs || []).map((d) => d.id));
  for (const d of inc.preparation?.dsaLogs || []) {
    if (!existingLogIds.has(d.id)) {
      next.preparation.dsaLogs = [...(next.preparation?.dsaLogs || []), d];
    }
  }

  if (overwriteUserFields) {
    next.settings = { ...next.settings, ...(inc.settings || {}) };
    next.weeklyTargets = { ...next.weeklyTargets, ...(inc.weeklyTargets || {}) };
    next.userPreferences = { ...next.userPreferences, ...(inc.userPreferences || {}) };
  } else {
    next.settings = { ...(inc.settings || {}), ...(next.settings || {}) };
    next.weeklyTargets = { ...(inc.weeklyTargets || {}), ...(next.weeklyTargets || {}) };
    next.userPreferences = { ...(inc.userPreferences || {}), ...(next.userPreferences || {}) };
  }

  next.schemaVersion = SCHEMA_VERSION;
  next.meta = {
    ...next.meta,
    lastRestoredAt: new Date().toISOString()
  };

  const report = {
    ok: true,
    appliedAt: next.meta.lastRestoredAt,
    migratedFrom: preview.migratedFrom,
    added: addedCount,
    updated: updatedCount,
    preservedConflicts: preservedConflictsCount,
    overwrittenConflicts: overwrittenConflictsCount,
    skippedInvalid: preview.invalidRecords.length,
    unchanged: preview.unchangedCount,
    invalidRecords: preview.invalidRecords
  };

  return { ok: true, nextState: next, report };
}
