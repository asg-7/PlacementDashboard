import companiesSeed from '../../data/companies.seed.json';
import { createCompany } from './canonicalModel.js';

function normKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function getProvider(c = {}) {
  const p = String(c.ats_provider || c.ats_type || '').trim().toLowerCase();
  return !p || p === 'unknown' ? '' : p;
}

function getBoardId(c = {}) {
  return String(c.board_identifier ?? c.ats_board_slug ?? c.ats_identifier ?? '').trim();
}

const EXPLICIT_OVERRIDE_STATUSES = new Set(['manual_only', 'failed']);

/**
 * Reconciles browser-saved company records against the latest verified seed registry.
 * - Preserves user IDs, custom cities, notes, role_lanes, priority_tier, and explicit manual_only/failed overrides.
 * - Backfills missing ATS provider, board identifier, official careers URL, and verified_active metadata
 *   without resetting placementOS.2027.v1 or creating duplicates.
 * - Appends new seed entries missing from older saved state.
 */
export function reconcileCompanyRegistry(existingCompanies = [], seedCompanies = companiesSeed) {
  const seeds = Array.isArray(seedCompanies) ? seedCompanies : [];
  const existing = Array.isArray(existingCompanies) ? existingCompanies : [];

  const seedByName = new Map();
  const seedByBoard = new Map();
  for (let i = 0; i < seeds.length; i += 1) {
    const s = seeds[i];
    const nameKey = normKey(s.company_name || s.name);
    const provider = getProvider(s);
    const board = getBoardId(s).toLowerCase();
    if (nameKey && !seedByName.has(nameKey)) {
      seedByName.set(nameKey, { seed: s, index: i });
    }
    if (provider && board) {
      seedByBoard.set(`${provider}|${board}`, { seed: s, index: i });
    }
  }

  const matchedSeedKeys = new Set();
  const reconciled = [];
  const seenOutputNames = new Set();

  for (let idx = 0; idx < existing.length; idx += 1) {
    const raw = existing[idx];
    if (!raw || typeof raw !== 'object') continue;
    const nameKey = normKey(raw.company_name || raw.name);
    const rawProvider = getProvider(raw);
    const rawBoard = getBoardId(raw);
    const boardLookupKey = rawProvider && rawBoard ? `${rawProvider}|${rawBoard.toLowerCase()}` : '';

    const matchedEntry =
      (boardLookupKey && seedByBoard.get(boardLookupKey)) ||
      (nameKey && seedByName.get(nameKey)) ||
      null;

    if (!matchedEntry) {
      const normalizedCustom = createCompany(raw, idx);
      if (!nameKey || !seenOutputNames.has(nameKey)) {
        if (nameKey) seenOutputNames.add(nameKey);
        reconciled.push(normalizedCustom);
      }
      continue;
    }

    const { seed } = matchedEntry;
    const seedNameKey = normKey(seed.company_name || seed.name);
    if (seedNameKey) matchedSeedKeys.add(seedNameKey);
    if (seedNameKey && seenOutputNames.has(seedNameKey)) {
      continue;
    }
    if (seedNameKey) seenOutputNames.add(seedNameKey);

    const seedProvider = getProvider(seed);
    const seedBoard = getBoardId(seed);
    const rawStatus = String(raw.source_status || raw.test_status || '').trim().toLowerCase();
    const hasExplicitOverride =
      Boolean(raw.userStatusOverride) || EXPLICIT_OVERRIDE_STATUSES.has(rawStatus);

    const effectiveProvider = rawProvider || seedProvider || 'unknown';
    const effectiveBoard = rawBoard || seedBoard || null;
    const matchesVerifiedSeedBoard =
      seed.source_status === 'verified_active' &&
      (!rawProvider || rawProvider === seedProvider) &&
      (!rawBoard || rawBoard.toLowerCase() === seedBoard.toLowerCase());

    let nextSourceStatus = raw.source_status || raw.test_status || seed.source_status || 'unverified';
    if (!hasExplicitOverride && matchesVerifiedSeedBoard) {
      nextSourceStatus = 'verified_active';
    } else if (hasExplicitOverride) {
      nextSourceStatus = rawStatus;
    }

    const merged = createCompany(
      {
        ...seed,
        ...raw,
        id: raw.id || `seed-co-${matchedEntry.index + 1}`,
        company_name: raw.company_name || raw.name || seed.company_name || seed.name,
        name: raw.name || raw.company_name || seed.name || seed.company_name,
        cities:
          Array.isArray(raw.cities) && raw.cities.length > 0
            ? raw.cities
            : Array.isArray(raw.primary_locations) && raw.primary_locations.length > 0
              ? raw.primary_locations
              : seed.primary_locations || seed.cities || [],
        official_careers_url: raw.official_careers_url || raw.careers_url || seed.official_careers_url || seed.careers_url || null,
        careers_url: raw.careers_url || raw.official_careers_url || seed.careers_url || seed.official_careers_url || null,
        ats_type: effectiveProvider,
        ats_provider: effectiveProvider,
        board_identifier: effectiveBoard,
        ats_identifier: effectiveBoard,
        ats_board_slug: effectiveBoard,
        evidence_url: raw.evidence_url || seed.evidence_url || null,
        source_status: nextSourceStatus,
        test_status: nextSourceStatus,
        role_lanes:
          Array.isArray(raw.role_lanes) && raw.role_lanes.length > 0
            ? raw.role_lanes
            : seed.role_lanes || [],
        priority_tier: raw.priority_tier ?? seed.priority_tier ?? 2,
        notes: raw.notes || seed.notes || ''
      },
      idx
    );
    if (hasExplicitOverride) {
      merged.userStatusOverride = true;
    }
    reconciled.push(merged);
  }

  for (let i = 0; i < seeds.length; i += 1) {
    const seed = seeds[i];
    const seedNameKey = normKey(seed.company_name || seed.name);
    if ((seedNameKey && matchedSeedKeys.has(seedNameKey)) || (seedNameKey && seenOutputNames.has(seedNameKey))) {
      continue;
    }
    if (seedNameKey) seenOutputNames.add(seedNameKey);
    reconciled.push(createCompany({ id: `seed-co-${i + 1}`, ...seed }, i));
  }

  return reconciled;
}
