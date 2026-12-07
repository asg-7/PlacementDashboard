import { runCompanyDiscoveryBatch } from '../../domain/atsAdapters.js';
import { reconcileCompanyRegistry } from '../../domain/companyRegistry.js';
import { deduplicateJobsCanonical, findDuplicateMatch } from '../../domain/jobDeduplication.js';
import { fetchYcJobs } from './yc.js';
import { DEFAULT_REDDIT_COMMUNITIES, fetchRedditCommunities } from './reddit.js';

function countNewAndDuplicatesForJobs(sourceJobs = [], existingJobs = [], maxPostingAgeDays = 60, nowIso = new Date().toISOString()) {
  let newCount = 0;
  let duplicateCount = 0;
  let staleCount = 0;
  let seniorCount = 0;
  const seenKeys = new Set();
  const nowMs = new Date(nowIso).getTime();

  for (const job of sourceJobs) {
    const rawDate = job.postingDate || job.posted_date || job.sourcePostedAt || '';
    const postedMs = rawDate ? new Date(rawDate).getTime() : NaN;
    if (Number.isFinite(postedMs) && Number.isFinite(nowMs) && Math.floor((nowMs - postedMs) / 86400000) > maxPostingAgeDays) {
      staleCount += 1;
    }
    if (['senior', 'likely_ineligible', 'not_eligible'].includes(job.eligibilityResult)) {
      seniorCount += 1;
    }

    const dedupeKey = `${String(job.company || '').toLowerCase()}|${String(job.title || '').toLowerCase()}|${job.officialApplicationUrl || job.canonicalJobUrl || job.externalJobId || ''}`;
    if (seenKeys.has(dedupeKey) || (existingJobs.length > 0 && findDuplicateMatch(job, existingJobs))) {
      duplicateCount += 1;
    } else {
      seenKeys.add(dedupeKey);
      newCount += 1;
    }
  }
  return { newCount, duplicateCount, staleCount, seniorCount };
}

export const DEFAULT_X_SAVED_SEARCHES = [
  {
    id: 'x-python-blr',
    label: 'Python / Backend Developer (India / Bengaluru)',
    query: 'hiring ("Python developer" OR "backend developer") ("India" OR "Bangalore" OR "Bengaluru")',
    lastOpenedAt: null
  },
  {
    id: 'x-fresher-india',
    label: 'Fresher / New Grad (0–1 yrs, India)',
    query: 'hiring (fresher OR "new grad" OR "0-1 years") India',
    lastOpenedAt: null
  },
  {
    id: 'x-dm-open',
    label: 'Direct Hiring / DMs Open (Developer / Engineer)',
    query: '"we are hiring" (developer OR engineer) ("DM me" OR "DMs open")',
    lastOpenedAt: null
  },
  {
    id: 'x-referral-india',
    label: 'Referral Offers (SDE / Data Analyst, India)',
    query: 'referral (SDE OR "software engineer" OR "data analyst") India',
    lastOpenedAt: null
  },
  {
    id: 'x-remote-python',
    label: 'Remote Python / SWE',
    query: 'hiring (remote OR "work from anywhere") (Python OR "software engineer")',
    lastOpenedAt: null
  },
  {
    id: 'x-interns-india',
    label: 'Tech / Data Internships (India)',
    query: '"looking for interns" (tech OR developer OR data) India',
    lastOpenedAt: null
  }
];

export function buildXSearchUrl(query = '') {
  return `https://x.com/search?q=${encodeURIComponent(String(query || '').trim())}&f=live`;
}

export const SOURCE_CAPABILITY_MANIFEST = [
  { id: 'greenhouse', name: 'Greenhouse ATS Boards', mode: 'direct_public_api', defaultEnabled: true, note: 'Public read-only Greenhouse job board API.' },
  { id: 'lever', name: 'Lever ATS Boards', mode: 'direct_public_api', defaultEnabled: true, note: 'Public read-only Lever postings API.' },
  { id: 'ashby', name: 'Ashby ATS Boards', mode: 'direct_public_api', defaultEnabled: true, note: 'Public read-only Ashby job board API.' },
  { id: 'smartrecruiters', name: 'SmartRecruiters ATS Boards', mode: 'direct_public_api', defaultEnabled: true, note: 'Public read-only SmartRecruiters postings API.' },
  { id: 'yc', name: 'Hacker News — Who is Hiring (community thread)', mode: 'direct_public_api', defaultEnabled: true, note: 'Public HN Algolia/Firebase API (community hiring thread).' },
  {
    id: 'reddit',
    name: 'Reddit Hiring Communities',
    mode: 'public_readonly_with_fallback',
    defaultEnabled: true,
    note: 'Public JSON checked per enabled subreddit where permitted; HTTP 403/429 falls back to search shortcuts and manual URL capture.'
  },
  { id: 'wellfound', name: 'Wellfound', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Terms restrict automated scraping; use alert paste or manual URL capture.' },
  { id: 'hirist', name: 'Hirist.tech', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Use job-alert email import or manual URL capture.' },
  { id: 'instahyre', name: 'Instahyre', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Use Instahyre preference alert paste or manual URL capture.' },
  { id: 'startuparena', name: 'StartupArena.gg', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'No verified public API; use manual URL/listing capture or alert paste.' },
  { id: 'dailyfreshjobs', name: 'DailyFreshJobs (Instagram)', mode: 'manual_or_url_capture', defaultEnabled: false, note: 'Manual Instagram post/reel URL and caption capture only; not automatically monitored.' },
  { id: 'x_twitter', name: 'X / Twitter Hiring Search', mode: 'saved_search_manual', defaultEnabled: false, note: 'Saved Latest-search shortcuts and manual post capture only; never auto-scrapes or auto-DMs.' },
  { id: 'linkedin', name: 'LinkedIn', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Terms prohibit scraping; use LinkedIn job-alert email paste or manual capture.' },
  { id: 'naukri', name: 'Naukri', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Use Naukri job-alert email paste or manual URL capture.' }
];

export async function discoverAllPermittedSources({
  companies = [],
  reconcileCompanies = true,
  existingJobs = [],
  includeAts = true,
  includeYc = true,
  includeReddit = false,
  subreddits = DEFAULT_REDDIT_COMMUNITIES.filter((c) => c.enabled),
  redditAccessToken = null,
  redditUserAgent = 'PlacementOS2027-LocalJobCheck/1.0',
  fetchImpl = globalThis.fetch,
  nowIso = new Date().toISOString(),
  settings = {},
  maxPostingAgeDays = 60
} = {}) {
  const sourceReports = [];
  const rawJobs = [];
  let redditSummary = null;

  const tasks = [];

  if (includeAts) {
    const effectiveCompanies = reconcileCompanies ? reconcileCompanyRegistry(companies) : companies || [];
    const verified = effectiveCompanies.filter((c) => (c.source_status || c.test_status) === 'verified_active');
    if (verified.length > 0) {
      const atsRequestedAt = new Date().toISOString();
      tasks.push(
        runCompanyDiscoveryBatch(verified, { fetchImpl, nowIso, settings, concurrency: 4 }).then((batch) => {
          for (const r of batch.results) {
            const jobs = r.jobs || [];
            rawJobs.push(...jobs);
            const counts = countNewAndDuplicatesForJobs(jobs, existingJobs, maxPostingAgeDays, nowIso);
            const excludedCount = counts.staleCount + counts.seniorCount;
            sourceReports.push({
              sourceId: `${r.atsProvider}:${r.companyName}`,
              sourceName: `${r.companyName} (${r.atsProvider})`,
              mode: 'live_api',
              modeLabel: 'Live API',
              requestedAt: atsRequestedAt,
              operationalStatus: r.ok ? 'healthy' : 'error',
              lastSuccessfulScan: r.ok ? nowIso : null,
              retrievedCount: r.rawCount || 0,
              rawCount: r.rawCount || 0,
              filteredCount: jobs.length,
              parsedRetainedCount: jobs.length,
              excludedCount,
              newCount: counts.newCount,
              duplicateCount: counts.duplicateCount,
              failedCount: r.ok ? 0 : 1,
              filterReasons: {
                staleOver60d: counts.staleCount,
                seniorOrIneligible: counts.seniorCount
              },
              error: r.error || null
            });
          }
        })
      );
    } else {
      sourceReports.push({
        sourceId: 'ats:registry',
        sourceName: 'Verified ATS Registry',
        mode: 'live_api',
        modeLabel: 'Live API',
        requestedAt: nowIso,
        operationalStatus: 'error',
        lastSuccessfulScan: null,
        retrievedCount: 0,
        rawCount: 0,
        filteredCount: 0,
        parsedRetainedCount: 0,
        excludedCount: 0,
        newCount: 0,
        duplicateCount: 0,
        failedCount: 0,
        filterReasons: null,
        error: 'No verified ATS company boards were scheduled.'
      });
    }
  }

  if (includeYc) {
    const ycRequestedAt = new Date().toISOString();
    tasks.push(
      fetchYcJobs({ fetchImpl, nowIso, settings }).then((res) => {
        const jobs = res.jobs || [];
        rawJobs.push(...jobs);
        const counts = countNewAndDuplicatesForJobs(jobs, existingJobs, maxPostingAgeDays, nowIso);
        const rawTotal = res.retrievedCount || jobs.length;
        const excludedNonMatch = Math.max(0, rawTotal - jobs.length);
        sourceReports.push({
          sourceId: 'yc',
          sourceName: res.sourceName,
          mode: 'live_api',
          modeLabel: 'Live API',
          requestedAt: ycRequestedAt,
          operationalStatus: res.operationalStatus,
          lastSuccessfulScan: res.success ? nowIso : null,
          retrievedCount: rawTotal,
          rawCount: rawTotal,
          filteredCount: jobs.length,
          parsedRetainedCount: jobs.length,
          excludedCount: excludedNonMatch + counts.staleCount + counts.seniorCount,
          newCount: counts.newCount,
          duplicateCount: counts.duplicateCount,
          failedCount: res.success ? 0 : 1,
          filterReasons: {
            excludedNonMatch,
            staleOver60d: counts.staleCount,
            seniorOrIneligible: counts.seniorCount
          },
          error: res.error || null
        });
      })
    );
  }

  if (includeReddit) {
    const redditRequestedAt = new Date().toISOString();
    tasks.push(
      fetchRedditCommunities({
        subreddits,
        fetchImpl,
        redditAccessToken,
        userAgent: redditUserAgent,
        nowIso,
        settings
      }).then((res) => {
        const allRedditJobs = res.jobs || [];
        rawJobs.push(...allRedditJobs);
        sourceReports.push(
          ...(res.sourceReports || []).map((sr) => {
            const subJobs = allRedditJobs.filter(
              (j) => String(j.subreddit || '').toLowerCase() === String(sr.subreddit || '').toLowerCase()
            );
            const counts = countNewAndDuplicatesForJobs(subJobs, existingJobs, maxPostingAgeDays, nowIso);
            const excludedCount = (sr.discussionsFilteredCount || 0) + counts.staleCount + counts.seniorCount;
            return {
              ...sr,
              mode: 'live_with_fallback',
              modeLabel: 'Live API',
              requestedAt: redditRequestedAt,
              rawCount: sr.retrievedCount ?? 0,
              parsedRetainedCount: sr.filteredCount ?? subJobs.length,
              excludedCount,
              newCount: counts.newCount,
              duplicateCount: counts.duplicateCount,
              filterReasons: {
                discussionsExcluded: sr.discussionsFilteredCount || 0,
                staleOver60d: counts.staleCount,
                seniorOrIneligible: counts.seniorCount
              }
            };
          })
        );
        redditSummary = res.summary || null;
      })
    );
  }

  await Promise.allSettled(tasks);

  // Add honest manual/alert/shortcut-only statuses for non-automated sources
  for (const cap of SOURCE_CAPABILITY_MANIFEST) {
    if (cap.mode === 'alert_or_manual_only' || cap.mode === 'manual_or_url_capture' || cap.mode === 'saved_search_manual') {
      sourceReports.push({
        sourceId: cap.id,
        sourceName: cap.name,
        mode: cap.mode === 'saved_search_manual' ? 'saved_search' : 'manual_only',
        modeLabel: cap.mode === 'saved_search_manual' ? 'Saved Search' : 'Manual Only',
        requestedAt: null,
        operationalStatus:
          cap.mode === 'alert_or_manual_only'
            ? 'manual_or_alert_only'
            : cap.mode === 'saved_search_manual'
              ? 'saved_search_manual'
              : 'manual_or_url_capture',
        lastSuccessfulScan: null,
        retrievedCount: 0,
        rawCount: 0,
        filteredCount: 0,
        parsedRetainedCount: 0,
        excludedCount: 0,
        newCount: 0,
        duplicateCount: 0,
        failedCount: 0,
        filterReasons: null,
        error: `Not scanned — manual source. ${cap.note}`
      });
    }
  }

  const deduped = deduplicateJobsCanonical(rawJobs);
  const dedupedJobs = deduped.jobs || [];
  const nowMs = new Date(nowIso).getTime();
  let staleExcludedCount = 0;
  let seniorExcludedCount = 0;
  let fresherEligibleCount = 0;
  let needsReviewCount = 0;
  for (const job of dedupedJobs) {
    const rawDate = job.postingDate || job.posted_date || job.sourcePostedAt || '';
    const postedMs = rawDate ? new Date(rawDate).getTime() : NaN;
    const ageDays = Number.isFinite(postedMs) && Number.isFinite(nowMs) ? Math.floor((nowMs - postedMs) / 86400000) : null;
    const isStale = ageDays !== null && ageDays > maxPostingAgeDays;
    const isSenior = ['senior', 'likely_ineligible', 'not_eligible'].includes(job.eligibilityResult);
    const isFresherEligible = ['eligible', 'likely_eligible', 'internship_ppo_verified'].includes(job.eligibilityResult);
    if (isStale) staleExcludedCount += 1;
    if (isSenior) seniorExcludedCount += 1;
    if (!isStale && !isSenior) {
      if (isFresherEligible) fresherEligibleCount += 1;
      else needsReviewCount += 1;
    }
  }

  return {
    scannedAt: nowIso,
    retrievedTotal: rawJobs.length,
    duplicatesLinked: deduped.duplicatesLinked || 0,
    jobs: dedupedJobs,
    sourceReports,
    redditSummary,
    freshnessSummary: {
      maxPostingAgeDays,
      totalDiscovered: dedupedJobs.length,
      fresherEligibleCount,
      needsReviewCount,
      staleExcludedCount,
      seniorExcludedCount
    }
  };
}
