import {
  createJob,
  createJobSource,
  deriveCanonicalJobId,
  getStrongerApplicationStatus,
  normalizeUrlKey
} from './canonicalModel.js';
import { readJobDescription } from '../utils/jdCompression.js';

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gh_jid',
  'lever-source',
  'source',
  'ref',
  'fbclid',
  'gclid'
]);

export function canonicalizeJobUrl(rawUrl) {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(String(rawUrl).trim());
    const keptParams = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      if (!TRACKING_QUERY_PARAMS.has(k.toLowerCase())) {
        keptParams.push([k, v]);
      }
    }
    keptParams.sort((a, b) => a[0].localeCompare(b[0]));
    const search = keptParams.length > 0 ? `?${new URLSearchParams(keptParams).toString()}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${pathname}${search}`;
  } catch {
    return normalizeUrlKey(rawUrl);
  }
}

function tokenizeDescription(text = '') {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return new Set(tokens);
}

export function computeDescriptionSimilarity(textA = '', textB = '') {
  const a = tokenizeDescription(textA);
  const b = tokenizeDescription(textB);
  if (a.size < 5 || b.size < 5) return 0;
  let intersection = 0;
  for (const tok of a) {
    if (b.has(tok)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function getRequisitionKey(job = {}) {
  const reqId =
    job.requisitionId ||
    job.sources?.find((s) => s.requisitionId)?.requisitionId ||
    '';
  if (!reqId) return '';
  const provider = (
    job.atsProvider ||
    job.sources?.[0]?.atsProvider ||
    job.company ||
    ''
  )
    .toString()
    .trim()
    .toLowerCase();
  return `${provider}::${String(reqId).trim().toLowerCase()}`;
}

function getExternalIdKey(job = {}) {
  const extId =
    job.externalJobId ||
    job.sourceIdentifier ||
    job.sources?.find((s) => s.externalJobId)?.externalJobId ||
    '';
  if (!extId || extId === 'Manual Capture') return '';
  const str = String(extId).trim().toLowerCase();
  if (str.includes(':')) return str;
  const provider = (job.atsProvider || job.sources?.[0]?.atsProvider || '').toString().trim().toLowerCase();
  return provider ? `${provider}:${str}` : str;
}

function isGenericOrUnconfirmedCompany(job = {}) {
  if (job.employerIdentityStatus === 'unconfirmed') return true;
  const company = String(job.company || '').trim().toLowerCase();
  if (!company) return true;
  return /^(company not identified|reddit lead|unknown|undisclosed|unidentified|confirm company)/i.test(company);
}

function getCompanyRoleLocationKey(job = {}) {
  if (isGenericOrUnconfirmedCompany(job)) return '';
  const company = String(job.company || '').trim().toLowerCase();
  const title = String(job.title || '').trim().toLowerCase();
  const location = String(job.location || '').trim().toLowerCase();
  if (!company || !title) return '';
  return `${company}::${title}::${location || 'unknown'}`;
}

function mergeSourcesList(existingSources = [], incomingSources = [], canonicalJobId) {
  const map = new Map();
  for (const src of [...existingSources, ...incomingSources]) {
    const normalized = createJobSource({ ...src, canonical_job_id: canonicalJobId });
    const key = `${normalized.provider}|${normalized.sourceType}|${normalized.externalJobId || normalized.requisitionId || canonicalizeJobUrl(normalized.sourceUrl)}`;
    const prev = map.get(key);
    map.set(
      key,
      prev
        ? {
            ...prev,
            ...normalized,
            id: prev.id,
            discoveredAt: prev.discoveredAt || normalized.discoveredAt
          }
        : normalized
    );
  }
  return Array.from(map.values());
}

export function pickPreferredApplyUrl(existingJob = {}, incomingJob = {}, sources = []) {
  const atsSrc = (sources || []).find(
    (s) => (s.sourceClass === 'employer_ats' || s.sourceType === 'ats_public') && s.sourceUrl
  );
  if (atsSrc) return atsSrc.sourceUrl;
  if (incomingJob.sourceType === 'ats_public' && incomingJob.officialApplicationUrl) {
    return incomingJob.officialApplicationUrl;
  }
  if (existingJob.sourceType === 'ats_public' && existingJob.officialApplicationUrl) {
    return existingJob.officialApplicationUrl;
  }
  if (existingJob.officialApplicationUrl || incomingJob.officialApplicationUrl) {
    return existingJob.officialApplicationUrl || incomingJob.officialApplicationUrl;
  }
  const isSocialLead = Boolean(
    existingJob.leadKind ||
      incomingJob.leadKind ||
      ['reddit', 'x_twitter', 'dailyfreshjobs'].includes(existingJob.provider) ||
      ['reddit', 'x_twitter', 'dailyfreshjobs'].includes(incomingJob.provider)
  );
  if (isSocialLead) return '';
  return existingJob.canonicalJobUrl || incomingJob.canonicalJobUrl || '';
}

/**
 * Matches an incoming job against existing canonical records using the exact 5-tier hierarchy:
 *   1. Exact ATS requisition ID
 *   2. Exact external job ID
 *   3. Canonicalized URL
 *   4. Company + role + location
 *   5. Description similarity (high confidence >=0.75 links; 0.45..0.75 flags possible_duplicate)
 */
export function findDuplicateMatch(incomingJob, existingJobs = []) {
  const incReq = getRequisitionKey(incomingJob);
  if (incReq) {
    const found = existingJobs.find((e) => getRequisitionKey(e) === incReq);
    if (found) return { match: found, tier: 1, tierName: 'exact_requisition_id', uncertain: false };
  }

  const incExt = getExternalIdKey(incomingJob);
  if (incExt) {
    const found = existingJobs.find((e) => getExternalIdKey(e) === incExt);
    if (found) return { match: found, tier: 2, tierName: 'exact_external_job_id', uncertain: false };
  }

  const incUrl = canonicalizeJobUrl(incomingJob.officialApplicationUrl || incomingJob.canonicalJobUrl);
  if (incUrl) {
    const found = existingJobs.find(
      (e) => canonicalizeJobUrl(e.officialApplicationUrl || e.canonicalJobUrl) === incUrl
    );
    if (found) return { match: found, tier: 3, tierName: 'canonical_url', uncertain: false };
  }

  const incSig = getCompanyRoleLocationKey(incomingJob);
  if (incSig) {
    const found = existingJobs.find((e) => getCompanyRoleLocationKey(e) === incSig);
    if (found) return { match: found, tier: 4, tierName: 'company_role_location', uncertain: false };
  }

  // Tier 5: Description similarity (same confirmed company required)
  const incCo = String(incomingJob.company || '').trim().toLowerCase();
  const incJd = incomingJob.jobDescription || readJobDescription(incomingJob);
  if (incCo && incJd && !isGenericOrUnconfirmedCompany(incomingJob)) {
    let best = null;
    let bestScore = 0;
    for (const ex of existingJobs) {
      if (isGenericOrUnconfirmedCompany(ex)) continue;
      if (String(ex.company || '').trim().toLowerCase() !== incCo) continue;
      const exJd = ex.jobDescription || readJobDescription(ex);
      const sim = computeDescriptionSimilarity(incJd, exJd);
      if (sim > bestScore) {
        bestScore = sim;
        best = ex;
      }
    }
    if (best && bestScore >= 0.75) {
      return {
        match: best,
        tier: 5,
        tierName: 'description_similarity',
        similarity: bestScore,
        uncertain: false
      };
    }
    if (best && bestScore >= 0.45) {
      return {
        match: best,
        tier: 5,
        tierName: 'description_similarity_uncertain',
        similarity: bestScore,
        uncertain: true
      };
    }
  }

  return null;
}

/**
 * Collapses a list of job records into canonical jobs while preserving user-owned state
 * and linking multiple JobSource entries onto one canonical job.
 */
export function deduplicateJobsCanonical(jobs = []) {
  const canonicalList = [];
  let duplicatesLinked = 0;
  let possibleDuplicates = 0;

  for (const rawJob of jobs) {
    const job = rawJob.canonical_job_id ? rawJob : createJob(rawJob);
    const matchInfo = findDuplicateMatch(job, canonicalList);

    if (!matchInfo) {
      canonicalList.push({
        ...job,
        canonical_job_id: deriveCanonicalJobId(job),
        sources: mergeSourcesList([], job.sources || [], deriveCanonicalJobId(job))
      });
      continue;
    }

    if (matchInfo.uncertain) {
      possibleDuplicates += 1;
      canonicalList.push({
        ...job,
        canonical_job_id: deriveCanonicalJobId(job),
        possibleDuplicateOf: matchInfo.match.canonical_job_id || matchInfo.match.id,
        possibleDuplicateSimilarity: Number(matchInfo.similarity.toFixed(2)),
        duplicateReviewStatus: 'possible_duplicate',
        sources: mergeSourcesList([], job.sources || [], deriveCanonicalJobId(job))
      });
      continue;
    }

    duplicatesLinked += 1;
    const existing = matchInfo.match;
    const canonicalId = existing.canonical_job_id || existing.id;
    const mergedSources = mergeSourcesList(existing.sources || [], job.sources || [], canonicalId);

    const idx = canonicalList.indexOf(existing);
    const preferredApplyUrl = pickPreferredApplyUrl(existing, job, mergedSources);
    canonicalList[idx] = {
      ...job,
      ...existing,
      id: existing.id || canonicalId,
      canonical_job_id: canonicalId,
      officialApplicationUrl: preferredApplyUrl,
      sources: mergedSources,
      lastSeen: job.lastSeen || existing.lastSeen,
      lastChecked: job.lastChecked || existing.lastChecked,
      lastConfirmedActive: job.lastConfirmedActive || existing.lastConfirmedActive || null,
      verificationLevel:
        existing.verificationLevel === 'manually_confirmed' || existing.verificationLevel === 'link_checked'
          ? existing.verificationLevel
          : job.verificationLevel || existing.verificationLevel,
      applicationStatus: getStrongerApplicationStatus(existing.applicationStatus, job.applicationStatus),
      saved: Boolean(existing.saved || job.saved || existing.applicationStatus === 'Saved'),
      notes: existing.notes || job.notes || '',
      userTags: Array.isArray(existing.userTags) && existing.userTags.length > 0 ? existing.userTags : (job.userTags || [])
    };
  }

  return {
    jobs: canonicalList,
    duplicatesLinked,
    possibleDuplicates
  };
}
