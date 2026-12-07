import { runCompanyDiscoveryBatch } from '../../domain/atsAdapters.js';
import { deduplicateJobsCanonical } from '../../domain/jobDeduplication.js';
import { fetchYcJobs } from './yc.js';
import { DEFAULT_REDDIT_COMMUNITIES, fetchRedditCommunities } from './reddit.js';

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
  { id: 'yc', name: 'Y Combinator / HN Who is Hiring', mode: 'direct_public_api', defaultEnabled: true, note: 'Public HN Algolia/Firebase API.' },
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
  includeAts = true,
  includeYc = true,
  includeReddit = false,
  subreddits = DEFAULT_REDDIT_COMMUNITIES.filter((c) => c.enabled),
  fetchImpl = globalThis.fetch,
  nowIso = new Date().toISOString(),
  settings = {}
} = {}) {
  const sourceReports = [];
  const rawJobs = [];
  let redditSummary = null;

  const tasks = [];

  if (includeAts) {
    const verified = (companies || []).filter((c) => c.source_status === 'verified_active');
    if (verified.length > 0) {
      tasks.push(
        runCompanyDiscoveryBatch(verified, { fetchImpl, nowIso, settings }).then((batch) => {
          for (const r of batch.results) {
            rawJobs.push(...(r.jobs || []));
            sourceReports.push({
              sourceId: `${r.atsProvider}:${r.companyName}`,
              sourceName: `${r.companyName} (${r.atsProvider})`,
              operationalStatus: r.ok ? 'healthy' : 'error',
              lastSuccessfulScan: r.ok ? nowIso : null,
              retrievedCount: r.rawCount || 0,
              filteredCount: (r.jobs || []).length,
              failedCount: r.ok ? 0 : 1,
              error: r.error || null
            });
          }
        })
      );
    }
  }

  if (includeYc) {
    tasks.push(
      fetchYcJobs({ fetchImpl, nowIso, settings }).then((res) => {
        rawJobs.push(...(res.jobs || []));
        sourceReports.push({
          sourceId: 'yc',
          sourceName: res.sourceName,
          operationalStatus: res.operationalStatus,
          lastSuccessfulScan: res.success ? nowIso : null,
          retrievedCount: res.retrievedCount || 0,
          filteredCount: (res.jobs || []).length,
          failedCount: res.success ? 0 : 1,
          error: res.error || null
        });
      })
    );
  }

  if (includeReddit) {
    tasks.push(
      fetchRedditCommunities({ subreddits, fetchImpl, nowIso, settings }).then((res) => {
        rawJobs.push(...(res.jobs || []));
        sourceReports.push(...(res.sourceReports || []));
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
        operationalStatus:
          cap.mode === 'alert_or_manual_only'
            ? 'manual_or_alert_only'
            : cap.mode === 'saved_search_manual'
              ? 'saved_search_manual'
              : 'manual_or_url_capture',
        lastSuccessfulScan: null,
        retrievedCount: 0,
        filteredCount: 0,
        failedCount: 0,
        error: cap.note
      });
    }
  }

  const deduped = deduplicateJobsCanonical(rawJobs);

  return {
    scannedAt: nowIso,
    retrievedTotal: rawJobs.length,
    duplicatesLinked: deduped.duplicatesLinked || 0,
    jobs: deduped.jobs || [],
    sourceReports,
    redditSummary
  };
}
