import { evaluateGate2Eligibility, inferRoleLane } from './eligibility.js';
import { normalizeUrlForDup } from './csv.js';

export function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferEmploymentType(title = '', commitment = '') {
  const combined = `${title} ${commitment}`.toLowerCase();
  if (/\bintern\b|\binternship\b|\bsummer\s+analyst\b/i.test(combined)) return 'internship';
  if (/\bapprentice\b|\bapprenticeship\b/i.test(combined)) return 'apprenticeship';
  if (/\bcontract\b|\bfreelance\b|\bpart[-\s]*time\b/i.test(combined)) return 'contract';
  return 'full_time';
}

export function buildFeedJobRecord({
  id,
  company,
  title,
  officialApplicationUrl,
  sourceType,
  sourceIdentifier,
  location,
  workMode = 'unknown',
  employmentType,
  jobDescription,
  postingDate = '',
  nowIso,
  settings = {}
}) {
  const cleanJd = String(jobDescription || '').slice(0, 15000);
  const elig = evaluateGate2Eligibility(cleanJd, settings);
  const roleLane = inferRoleLane(title, cleanJd);

  return {
    id,
    company,
    title,
    officialApplicationUrl,
    sourceType,
    sourceIdentifier,
    location: location || 'Not specified',
    workMode,
    employmentType: employmentType || inferEmploymentType(title),
    jobDescription: cleanJd,
    requiredExperience: '',
    graduationEligibilityWording: elig.matchedText,
    skills: [],
    salaryStatus: 'unknown',
    disclosedSalaryRange: '',
    applicationDeadline: '',
    postingDate,
    firstSeen: nowIso,
    lastSeen: nowIso,
    lastChecked: nowIso,
    verificationLevel: 'auto_verified',
    eligibilityResult: elig.result,
    eligibilityExplanation: elig.explanation,
    matchedJdText: elig.matchedText,
    eligibilityRuleApplied: elig.ruleApplied,
    conflictingText: elig.conflictingText,
    missingUserInfo: elig.missingUserInfo,
    humanConfirmations: elig.humanConfirmations,
    joiningAfterGraduation: elig.joiningAfterGraduation,
    roleFitResult: roleLane,
    applicationStatus: 'Discovered'
  };
}

export function parseGreenhouseJobs(companyName, payload, nowIso = new Date().toISOString(), settings = {}) {
  const list = Array.isArray(payload?.jobs) ? payload.jobs : [];
  return list.map((j) =>
    buildFeedJobRecord({
      id: `gh-${companyName.toLowerCase().replace(/\W+/g, '-')}-${j.id}`,
      company: companyName,
      title: j.title || 'Untitled Role',
      officialApplicationUrl: j.absolute_url || '',
      sourceType: 'api_fed',
      sourceIdentifier: `greenhouse:${j.id}`,
      location: j.location?.name || 'Not specified',
      workMode: /remote/i.test(j.location?.name || '') ? 'remote' : 'unknown',
      employmentType: inferEmploymentType(j.title),
      jobDescription: stripHtml(j.content || ''),
      postingDate: j.updated_at ? String(j.updated_at).slice(0, 10) : '',
      nowIso,
      settings
    })
  );
}

export function parseLeverJobs(companyName, payload, nowIso = new Date().toISOString(), settings = {}) {
  const list = Array.isArray(payload) ? payload : [];
  return list.map((j) =>
    buildFeedJobRecord({
      id: `lv-${companyName.toLowerCase().replace(/\W+/g, '-')}-${j.id}`,
      company: companyName,
      title: j.text || 'Untitled Role',
      officialApplicationUrl: j.hostedUrl || j.applyUrl || '',
      sourceType: 'api_fed',
      sourceIdentifier: `lever:${j.id}`,
      location: j.categories?.location || 'Not specified',
      workMode: /remote/i.test(`${j.workplaceType || ''} ${j.categories?.location || ''}`) ? 'remote' : 'unknown',
      employmentType: inferEmploymentType(j.text, j.categories?.commitment),
      jobDescription: j.descriptionPlain || stripHtml(j.description || ''),
      postingDate: j.createdAt ? new Date(j.createdAt).toISOString().slice(0, 10) : '',
      nowIso,
      settings
    })
  );
}

export function parseAshbyJobs(companyName, payload, nowIso = new Date().toISOString(), settings = {}) {
  const list = Array.isArray(payload?.jobs) ? payload.jobs : [];
  return list.map((j) =>
    buildFeedJobRecord({
      id: `ab-${companyName.toLowerCase().replace(/\W+/g, '-')}-${j.id}`,
      company: companyName,
      title: j.title || 'Untitled Role',
      officialApplicationUrl: j.jobUrl || j.applyUrl || '',
      sourceType: 'api_fed',
      sourceIdentifier: `ashby:${j.id}`,
      location: j.location || 'Not specified',
      workMode: j.isRemote ? 'remote' : 'unknown',
      employmentType: inferEmploymentType(j.title, j.employmentType),
      jobDescription: j.descriptionPlain || stripHtml(j.descriptionHtml || ''),
      postingDate: j.publishedAt ? String(j.publishedAt).slice(0, 10) : '',
      nowIso,
      settings
    })
  );
}

export function parseSmartRecruitersJobs(companyName, payload, nowIso = new Date().toISOString(), settings = {}) {
  const list = Array.isArray(payload?.content) ? payload.content : [];
  return list.map((j) => {
    const loc = [j.location?.city, j.location?.country].filter(Boolean).join(', ');
    return buildFeedJobRecord({
      id: `sr-${companyName.toLowerCase().replace(/\W+/g, '-')}-${j.id}`,
      company: companyName,
      title: j.name || 'Untitled Role',
      officialApplicationUrl: j.ref || `https://jobs.smartrecruiters.com/${companyName}/${j.id}`,
      sourceType: 'api_fed',
      sourceIdentifier: `smartrecruiters:${j.id}`,
      location: loc || 'Not specified',
      workMode: j.location?.remote ? 'remote' : 'unknown',
      employmentType: inferEmploymentType(j.name, j.typeOfEmployment?.label),
      jobDescription: stripHtml(j.jobAd?.sections?.jobDescription?.text || j.jobAd?.sections?.qualifications?.text || j.name || ''),
      postingDate: j.releasedDate ? String(j.releasedDate).slice(0, 10) : '',
      nowIso,
      settings
    });
  });
}

export function parseWorkdayJobs(companyName, payload, host, nowIso = new Date().toISOString(), settings = {}) {
  const list = Array.isArray(payload?.jobPostings) ? payload.jobPostings : [];
  return list.map((j, idx) =>
    buildFeedJobRecord({
      id: `wd-${companyName.toLowerCase().replace(/\W+/g, '-')}-${idx}-${(j.externalPath || '').replace(/\W+/g, '')}`,
      company: companyName,
      title: j.title || 'Untitled Role',
      officialApplicationUrl: j.externalPath ? `https://${host}${j.externalPath}` : `https://${host}`,
      sourceType: 'workday_fed',
      sourceIdentifier: `workday:${host}`,
      location: j.locationsText || 'Not specified',
      workMode: /remote/i.test(j.locationsText || '') ? 'remote' : 'unknown',
      employmentType: inferEmploymentType(j.title),
      jobDescription: j.bulletFields ? j.bulletFields.join(' ') : j.title || '',
      postingDate: j.postedOn || '',
      nowIso,
      settings
    })
  );
}

/**
 * Deduplicates job records across sources by URL or normalized (company + title + location).
 * Keeps user-confirmed verification / application statuses if already tracked.
 */
export function deduplicateJobs(jobs = []) {
  const byKey = new Map();

  for (const job of jobs) {
    const urlKey = normalizeUrlForDup(job.officialApplicationUrl);
    const sigKey = `${String(job.company || '').trim().toLowerCase()}::${String(job.title || '').trim().toLowerCase()}::${String(job.location || '').trim().toLowerCase()}`;
    const lookupKey = urlKey ? `url:${urlKey}` : `sig:${sigKey}`;

    const existing = byKey.get(lookupKey) || (urlKey ? byKey.get(`sig:${sigKey}`) : null);
    if (!existing) {
      byKey.set(lookupKey, job);
      if (urlKey) byKey.set(`sig:${sigKey}`, job);
    } else {
      const merged = {
        ...job,
        ...existing,
        lastSeen: job.lastSeen || existing.lastSeen,
        lastChecked: job.lastChecked || existing.lastChecked,
        // Preserve manual verification and application status if user already acted
        verificationLevel:
          existing.verificationLevel === 'manually_confirmed' || existing.verificationLevel === 'link_checked'
            ? existing.verificationLevel
            : job.verificationLevel,
        applicationStatus:
          existing.applicationStatus && existing.applicationStatus !== 'Discovered'
            ? existing.applicationStatus
            : job.applicationStatus
      };
      byKey.set(lookupKey, merged);
      if (urlKey) byKey.set(`sig:${sigKey}`, merged);
    }
  }

  return [...new Set(byKey.values())];
}

/**
 * Updates per-source health stats (§10) with low_yield flag (< 5 for 3 consecutive fetches).
 */
export function updateSourceHealthRecord(prevRecord, outcome, nowIso = new Date().toISOString()) {
  const prev = prevRecord || {
    sourceName: outcome.sourceName,
    atsType: outcome.atsType,
    lastAttempt: null,
    lastSuccessfulFetch: null,
    errorCount: 0,
    lastError: null,
    jobsReturned: 0,
    jobsAfterFilters: 0,
    consecutiveLowYield: 0,
    status: 'unknown'
  };

  if (!outcome.ok) {
    return {
      ...prev,
      sourceName: outcome.sourceName,
      atsType: outcome.atsType,
      lastAttempt: nowIso,
      errorCount: (prev.errorCount || 0) + 1,
      lastError: outcome.error || 'Fetch failed',
      status: outcome.runnerBlocked ? 'runner_blocked' : 'error'
    };
  }

  const lowYieldCount = outcome.jobsAfterFilters < 5 ? (prev.consecutiveLowYield || 0) + 1 : 0;
  return {
    ...prev,
    sourceName: outcome.sourceName,
    atsType: outcome.atsType,
    lastAttempt: nowIso,
    lastSuccessfulFetch: nowIso,
    lastError: null,
    jobsReturned: outcome.jobsReturned,
    jobsAfterFilters: outcome.jobsAfterFilters,
    consecutiveLowYield: lowYieldCount,
    status: lowYieldCount >= 3 ? 'low_yield' : 'healthy'
  };
}
