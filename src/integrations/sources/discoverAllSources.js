import { runCompanyDiscoveryBatch } from '../../domain/atsAdapters.js';
import { deduplicateJobsCanonical } from '../../domain/jobDeduplication.js';
import { fetchYcJobs } from './yc.js';
import { fetchRedditJobs } from './reddit.js';

export const SOURCE_CAPABILITY_MANIFEST = [
  { id: 'greenhouse', name: 'Greenhouse ATS Boards', mode: 'direct_public_api', defaultEnabled: true },
  { id: 'lever', name: 'Lever ATS Boards', mode: 'direct_public_api', defaultEnabled: true },
  { id: 'ashby', name: 'Ashby ATS Boards', mode: 'direct_public_api', defaultEnabled: true },
  { id: 'smartrecruiters', name: 'SmartRecruiters ATS Boards', mode: 'direct_public_api', defaultEnabled: true },
  { id: 'yc', name: 'Y Combinator / HN Who is Hiring', mode: 'direct_public_api', defaultEnabled: true },
  { id: 'reddit', name: 'Reddit (r/developersIndia public JSON)', mode: 'public_readonly_with_fallback', defaultEnabled: false },
  { id: 'wellfound', name: 'Wellfound', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Terms restrict automated scraping; use alert paste or manual URL capture.' },
  { id: 'hirist', name: 'Hirist.tech', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Use job-alert email import or manual URL capture.' },
  { id: 'instahyre', name: 'Instahyre', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Use Instahyre preference alert paste or manual URL capture.' },
  { id: 'linkedin', name: 'LinkedIn', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Terms prohibit scraping; use LinkedIn job-alert email paste or manual capture.' },
  { id: 'naukri', name: 'Naukri', mode: 'alert_or_manual_only', defaultEnabled: false, note: 'Use Naukri job-alert email paste or manual URL capture.' }
];

export async function discoverAllPermittedSources({
  companies = [],
  includeAts = true,
  includeYc = true,
  includeReddit = false,
  fetchImpl = globalThis.fetch,
  nowIso = new Date().toISOString(),
  settings = {}
} = {}) {
  const sourceReports = [];
  const rawJobs = [];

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
      fetchRedditJobs({ fetchImpl, nowIso, settings }).then((res) => {
        rawJobs.push(...(res.jobs || []));
        sourceReports.push({
          sourceId: 'reddit',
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

  await Promise.allSettled(tasks);

  // Add honest manual/alert-only statuses for restricted portals
  for (const cap of SOURCE_CAPABILITY_MANIFEST) {
    if (cap.mode === 'alert_or_manual_only') {
      sourceReports.push({
        sourceId: cap.id,
        sourceName: cap.name,
        operationalStatus: 'manual_or_alert_only',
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
    sourceReports
  };
}
