import { createJob, createJobSource } from './canonicalModel.js';
import { classifyExperienceBand, classifyJobEligibility } from './jobClassifier.js';
import { classifyLocationPriority } from './jobParser.js';
import { inferRoleFamilyWithConfidence } from './rolePrep.js';
import { inferRoleLane } from '../utils/eligibility.js';
import { inferEmploymentType, stripHtml } from '../utils/feeds.js';

export const SUPPORTED_ATS_PROVIDERS = ['greenhouse', 'lever', 'ashby', 'smartrecruiters'];
export const COMPANY_SOURCE_STATUSES = ['verified_active', 'unverified', 'failed', 'manual_only'];

export function buildAtsEndpointUrl(atsProvider, boardIdentifier, pageOffset = 0, pageLimit = 50) {
  const provider = String(atsProvider || '').toLowerCase();
  const slug = String(boardIdentifier || '').trim();
  if (!slug) return null;

  switch (provider) {
    case 'greenhouse':
      return `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`;
    case 'lever':
      return `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
    case 'ashby':
      return `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`;
    case 'smartrecruiters':
      return `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=${pageLimit}&offset=${pageOffset}`;
    default:
      return null;
  }
}

export function validateAtsResponseShape(atsProvider, payload) {
  const provider = String(atsProvider || '').toLowerCase();
  if (payload === null || payload === undefined) {
    return { valid: false, error: 'Empty payload' };
  }

  switch (provider) {
    case 'greenhouse':
      if (typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.jobs)) {
        return { valid: false, error: 'Greenhouse payload missing jobs[] array' };
      }
      return { valid: true, items: payload.jobs, hasMore: false };

    case 'lever':
      if (!Array.isArray(payload)) {
        return { valid: false, error: 'Lever payload must be an array of postings' };
      }
      return { valid: true, items: payload, hasMore: false };

    case 'ashby':
      if (typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.jobs)) {
        return { valid: false, error: 'Ashby payload missing jobs[] array' };
      }
      return { valid: true, items: payload.jobs, hasMore: false };

    case 'smartrecruiters': {
      if (typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.content)) {
        return { valid: false, error: 'SmartRecruiters payload missing content[] array' };
      }
      const totalFound = Number(payload.totalFound);
      const offset = Number(payload.offset) || 0;
      const limit = Number(payload.limit) || payload.content.length;
      const hasMore =
        Number.isFinite(totalFound) &&
        payload.content.length > 0 &&
        offset + payload.content.length < totalFound &&
        limit > 0;
      return { valid: true, items: payload.content, hasMore, nextOffset: offset + payload.content.length };
    }

    default:
      return { valid: false, error: `Unsupported ATS provider: ${atsProvider}` };
  }
}

function buildNormalizedAtsJob({
  companyName,
  atsProvider,
  boardIdentifier,
  externalId,
  requisitionId,
  title,
  applicationUrl,
  location,
  workMode,
  employmentType,
  description,
  postingDate,
  postingDateReliability = 'missing',
  nowIso,
  settings = {}
}) {
  const cleanJd = String(description || '').slice(0, 15000);
  const resolvedEmploymentType = employmentType || inferEmploymentType(title);
  const locInfo = classifyLocationPriority(location);
  const elig = classifyJobEligibility(
    { title, description: cleanJd, location: locInfo.normalizedLocation, employmentType: resolvedEmploymentType },
    settings
  );
  const expInfo = classifyExperienceBand({ title, description: cleanJd });
  const roleInfo = inferRoleFamilyWithConfidence({ title, jobDescription: cleanJd });
  const roleLane = inferRoleLane(title, cleanJd);
  const seniority =
    elig.label === 'senior' || expInfo.band === '3_plus'
      ? 'senior'
      : resolvedEmploymentType === 'internship'
        ? 'internship'
        : ['eligible', 'likely_eligible'].includes(elig.label) || ['fresher', '0_1', '0_2'].includes(expInfo.band)
          ? 'entry_level'
          : expInfo.band === '1_2'
            ? 'junior_mid'
            : 'unknown';

  const sourceIdentifier = `${atsProvider}:${externalId}`;
  const canonicalSeed = {
    atsProvider,
    requisitionId: requisitionId || String(externalId),
    sourceIdentifier,
    officialApplicationUrl: applicationUrl,
    company: companyName,
    title
  };

  const job = createJob({
    id: `${atsProvider.slice(0, 2)}-${companyName.toLowerCase().replace(/\W+/g, '-')}-${externalId}`,
    company: companyName,
    title: title || 'Untitled Role',
    officialApplicationUrl: applicationUrl || '',
    canonicalJobUrl: applicationUrl || '',
    sourceType: 'api_fed',
    sourceIdentifier,
    atsProvider,
    boardSlug: boardIdentifier,
    externalJobId: String(externalId),
    requisitionId: requisitionId ? String(requisitionId) : '',
    location: locInfo.normalizedLocation,
    locationPriorityRank: locInfo.priorityRank,
    workMode: workMode || 'unknown',
    employmentType: resolvedEmploymentType,
    jobDescription: cleanJd,
    requiredExperience: expInfo.evidence || '',
    experienceBand: expInfo.band,
    experienceEvidence: expInfo.evidence || '',
    roleFitResult: roleLane,
    roleFamily: roleInfo.family,
    seniority,
    postingDate: postingDate || '',
    postingDateReliability: postingDate ? postingDateReliability : 'missing',
    discoveredDate: nowIso,
    firstSeen: nowIso,
    lastSeen: nowIso,
    lastChecked: nowIso,
    lastConfirmedActive: nowIso,
    activeStatus: 'Active',
    verificationLevel: 'auto_verified',
    eligibilityResult: elig.label,
    eligibilityDisplayLabel: elig.displayLabel,
    eligibilityExplanation: elig.explanation,
    eligibilityReasonCodes: elig.reasonCodes,
    eligibilityEvidence: elig.evidence,
    matchedJdText: elig.matchedText,
    eligibilityRuleApplied: elig.reasonCodes[0] || null,
    conflictingText: elig.conflictingText,
    missingUserInfo: elig.missingUserInfo,
    humanConfirmations: elig.humanConfirmations,
    joiningAfterGraduation: elig.joiningAfterGraduation,
    nowIso
  });

  job.sources = [
    createJobSource({
      canonical_job_id: job.canonical_job_id,
      sourceType: 'api_fed',
      atsProvider,
      boardSlug: boardIdentifier,
      externalJobId: String(externalId),
      requisitionId: requisitionId ? String(requisitionId) : '',
      sourceUrl: applicationUrl || '',
      discoveredAt: nowIso,
      lastCheckedAt: nowIso,
      lastConfirmedActiveAt: nowIso,
      sourceStatus: 'active'
    })
  ];

  // Keep canonical seed reference accessible if callers inspect provenance
  void canonicalSeed;
  return job;
}

export function normalizeProviderItems(companyName, atsProvider, boardIdentifier, items, nowIso, settings = {}) {
  const provider = String(atsProvider || '').toLowerCase();
  const normalized = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    if (provider === 'greenhouse') {
      if (!item.id || !item.title) continue;
      const publishedRaw = item.first_published || item.updated_at || '';
      const postingDateReliability = item.first_published
        ? 'publish_date'
        : item.updated_at
          ? 'updated_at_fallback'
          : 'missing';
      normalized.push(
        buildNormalizedAtsJob({
          companyName,
          atsProvider: 'greenhouse',
          boardIdentifier,
          externalId: item.id,
          requisitionId: item.requisition_id || item.internal_job_id || item.id,
          title: item.title,
          applicationUrl: item.absolute_url || '',
          location: item.location?.name || '',
          workMode: /remote/i.test(item.location?.name || '') ? 'remote' : 'unknown',
          employmentType: inferEmploymentType(item.title),
          description: stripHtml(item.content || ''),
          postingDate: publishedRaw ? String(publishedRaw).slice(0, 10) : '',
          postingDateReliability,
          nowIso,
          settings
        })
      );
    } else if (provider === 'lever') {
      if (!item.id || !item.text) continue;
      const hasDate = Boolean(item.createdAt);
      normalized.push(
        buildNormalizedAtsJob({
          companyName,
          atsProvider: 'lever',
          boardIdentifier,
          externalId: item.id,
          requisitionId: item.id,
          title: item.text,
          applicationUrl: item.hostedUrl || item.applyUrl || '',
          location: item.categories?.location || '',
          workMode: /remote/i.test(`${item.workplaceType || ''} ${item.categories?.location || ''}`) ? 'remote' : 'unknown',
          employmentType: inferEmploymentType(item.text, item.categories?.commitment),
          description: item.descriptionPlain || stripHtml(item.description || ''),
          postingDate: hasDate ? new Date(item.createdAt).toISOString().slice(0, 10) : '',
          postingDateReliability: hasDate ? 'publish_date' : 'missing',
          nowIso,
          settings
        })
      );
    } else if (provider === 'ashby') {
      if (!item.id || !item.title) continue;
      const hasDate = Boolean(item.publishedAt);
      normalized.push(
        buildNormalizedAtsJob({
          companyName,
          atsProvider: 'ashby',
          boardIdentifier,
          externalId: item.id,
          requisitionId: item.id,
          title: item.title,
          applicationUrl: item.jobUrl || item.applyUrl || '',
          location: item.location || '',
          workMode: item.isRemote ? 'remote' : 'unknown',
          employmentType: inferEmploymentType(item.title, item.employmentType),
          description: item.descriptionPlain || stripHtml(item.descriptionHtml || ''),
          postingDate: hasDate ? String(item.publishedAt).slice(0, 10) : '',
          postingDateReliability: hasDate ? 'publish_date' : 'missing',
          nowIso,
          settings
        })
      );
    } else if (provider === 'smartrecruiters') {
      if (!item.id || !item.name) continue;
      const loc = [item.location?.city, item.location?.country].filter(Boolean).join(', ');
      const hasDate = Boolean(item.releasedDate);
      normalized.push(
        buildNormalizedAtsJob({
          companyName,
          atsProvider: 'smartrecruiters',
          boardIdentifier,
          externalId: item.id,
          requisitionId: item.refNumber || item.id,
          title: item.name,
          applicationUrl: item.ref || `https://jobs.smartrecruiters.com/${boardIdentifier}/${item.id}`,
          location: loc,
          workMode: item.location?.remote ? 'remote' : 'unknown',
          employmentType: inferEmploymentType(item.name, item.typeOfEmployment?.label),
          description: stripHtml(
            item.jobAd?.sections?.jobDescription?.text ||
              item.jobAd?.sections?.qualifications?.text ||
              item.name ||
              ''
          ),
          postingDate: hasDate ? String(item.releasedDate).slice(0, 10) : '',
          postingDateReliability: hasDate ? 'publish_date' : 'missing',
          nowIso,
          settings
        })
      );
    }
  }

  return normalized;
}

async function fetchJsonWithTimeout(url, fetchImpl, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PlacementOS2027-FeedFetcher/1.0 (+https://github.com/asg-7/PlacementDashboard)',
        Accept: 'application/json'
      }
    });
    const text = await res.text();
    if (res.status === 429) {
      return { ok: false, status: 429, rateLimited: true, error: 'HTTP 429 Rate Limited' };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, rateLimited: false, error: `HTTP ${res.status}` };
    }
    try {
      return { ok: true, status: res.status, data: JSON.parse(text) };
    } catch {
      return { ok: false, status: res.status, error: 'Malformed JSON response' };
    }
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      timedOut: isTimeout,
      error: isTimeout ? 'Request timed out' : String(err?.message || err || 'Network error')
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches and validates postings for a single company registry entry.
 * Handles pagination, empty boards, malformed responses, timeouts, and rate limits.
 */
export async function fetchCompanySourceWithAdapter(company, options = {}) {
  const {
    fetchImpl = globalThis.fetch,
    timeoutMs = 12000,
    maxPages = 5,
    pageLimit = 50,
    nowIso = new Date().toISOString(),
    settings = {}
  } = options;

  const companyName = company.company_name || company.name || 'Unknown';
  const atsProvider = String(company.ats_provider || company.ats_type || 'unknown').toLowerCase();
  const boardIdentifier = company.board_identifier ?? company.ats_board_slug ?? company.ats_identifier ?? null;

  if (!SUPPORTED_ATS_PROVIDERS.includes(atsProvider) || !boardIdentifier) {
    return {
      ok: false,
      companyName,
      atsProvider,
      sourceStatus: company.source_status === 'failed' ? 'failed' : company.source_status === 'unverified' ? 'unverified' : 'manual_only',
      skipped: true,
      jobs: [],
      rawCount: 0,
      error: 'Manual capture only (no public ATS feed configured)'
    };
  }

  let offset = 0;
  let page = 0;
  const allItems = [];
  let lastHttpStatus = 0;

  while (page < maxPages) {
    const url = buildAtsEndpointUrl(atsProvider, boardIdentifier, offset, pageLimit);
    if (!url) {
      return {
        ok: false,
        companyName,
        atsProvider,
        sourceStatus: 'manual_only',
        jobs: [],
        rawCount: 0,
        error: 'No valid public endpoint URL'
      };
    }

    const res = await fetchJsonWithTimeout(url, fetchImpl, timeoutMs);
    lastHttpStatus = res.status;

    if (!res.ok) {
      return {
        ok: false,
        companyName,
        atsProvider,
        sourceStatus: 'failed',
        httpStatus: res.status,
        rateLimited: Boolean(res.rateLimited),
        timedOut: Boolean(res.timedOut),
        jobs: [],
        rawCount: allItems.length,
        error: res.error
      };
    }

    const shape = validateAtsResponseShape(atsProvider, res.data);
    if (!shape.valid) {
      return {
        ok: false,
        companyName,
        atsProvider,
        sourceStatus: 'failed',
        httpStatus: res.status,
        jobs: [],
        rawCount: allItems.length,
        error: shape.error
      };
    }

    allItems.push(...shape.items);
    page += 1;
    if (!shape.hasMore) break;
    offset = shape.nextOffset;
  }

  const jobs = normalizeProviderItems(companyName, atsProvider, boardIdentifier, allItems, nowIso, settings);
  return {
    ok: true,
    companyName,
    atsProvider,
    sourceStatus: 'verified_active',
    httpStatus: lastHttpStatus,
    isEmptyBoard: allItems.length === 0,
    rawCount: allItems.length,
    jobs,
    error: null
  };
}

/**
 * Discovers across a registry with bounded concurrency without letting one failure halt other providers.
 */
export async function runCompanyDiscoveryBatch(companies = [], options = {}) {
  const list = Array.isArray(companies) ? companies : [];
  const maxWorkers = Math.min(4, Math.max(1, Number(options.concurrency) || 4));
  const results = new Array(list.length);
  let cursor = 0;

  async function worker() {
    while (cursor < list.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await fetchCompanySourceWithAdapter(list[idx], options);
    }
  }

  if (list.length > 0) {
    const workers = Array.from({ length: Math.min(maxWorkers, list.length) }, () => worker());
    await Promise.all(workers);
  }

  const allJobs = [];
  for (const res of results) {
    if (res?.ok && res.jobs.length > 0) {
      allJobs.push(...res.jobs);
    }
  }

  return {
    results,
    jobs: allJobs,
    counts: {
      total: list.length,
      verified_active: results.filter((r) => r?.ok).length,
      failed: results.filter((r) => !r?.ok && r?.sourceStatus === 'failed').length,
      manual_only: results.filter((r) => r?.sourceStatus === 'manual_only').length,
      unverified: results.filter((r) => r?.sourceStatus === 'unverified').length
    }
  };
}
