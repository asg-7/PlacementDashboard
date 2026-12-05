import { createJob, createJobSource } from '../../domain/canonicalModel.js';
import { classifyJobEligibility } from '../../domain/jobClassifier.js';
import { parseAndNormalizeSalary } from '../../domain/jobIntelligence.js';
import { classifyLocationPriority } from '../../domain/jobParser.js';
import { prepareJobDescriptionForStorage } from '../../utils/jdCompression.js';

/**
 * Public read-only Reddit JSON check (zero login cookies, zero scraping bypass).
 * Respects HTTP 403/429 blocks honestly and marks source status accordingly.
 */
export async function fetchRedditJobs({
  subreddit = 'developersIndia',
  fetchImpl = globalThis.fetch,
  nowIso = new Date().toISOString(),
  settings = {},
  timeoutMs = 7000
} = {}) {
  if (typeof fetchImpl !== 'function') {
    return {
      source: 'reddit',
      sourceName: `Reddit (r/${subreddit})`,
      operationalStatus: 'error',
      success: false,
      fetchedAt: nowIso,
      retrievedCount: 0,
      jobs: [],
      error: 'Fetch API unavailable'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetchImpl(
      `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/search.json?q=hiring+OR+fresher+OR+referral&restrict_sr=1&sort=new&limit=15`,
      {
        signal: controller.signal,
        headers: { 'User-Agent': 'PlacementOS2027-LocalJobCheck/1.0' }
      }
    );
    if (!resp.ok) {
      return {
        source: 'reddit',
        sourceName: `Reddit (r/${subreddit})`,
        operationalStatus: resp.status === 403 || resp.status === 429 ? 'rate_limited_or_blocked' : 'error',
        success: false,
        fetchedAt: nowIso,
        retrievedCount: 0,
        jobs: [],
        error: `Reddit returned HTTP ${resp.status} — use manual Reddit post capture in Learning -> Community or Jobs.`
      };
    }

    const json = await resp.json();
    const children = Array.isArray(json?.data?.children) ? json.data.children : [];
    const jobs = [];

    for (const item of children) {
      const d = item?.data;
      if (!d || !d.title) continue;
      const text = `${d.title}\n${d.selftext || ''}`;
      if (!/\b(hiring|opening|referral|fresher|intern|job|developer|analyst|engineer|data)\b/i.test(text)) continue;

      const postUrl = d.permalink ? `https://www.reddit.com${d.permalink}` : d.url || '';
      const sal = parseAndNormalizeSalary(text);
      const locInfo = classifyLocationPriority(text);
      const elig = classifyJobEligibility({ title: d.title, description: d.selftext || '' }, settings);
      const storedJd = prepareJobDescriptionForStorage(d.selftext || d.title, false);

      const job = createJob({
        id: `reddit-${d.id}`,
        company: 'Reddit Lead (Confirm Company)',
        title: d.title.slice(0, 110),
        officialApplicationUrl: postUrl,
        canonicalJobUrl: postUrl,
        sourceUrl: postUrl,
        provider: 'reddit',
        subreddit: `r/${subreddit}`,
        sourceType: 'manual_only',
        sourceIdentifier: `reddit:${d.id}`,
        externalJobId: String(d.id),
        location: locInfo.normalizedLocation,
        locationPriorityRank: locInfo.priorityRank,
        jobDescriptionCompressed: storedJd.compressed,
        jdTruncated: storedJd.truncated,
        salaryStatus: sal.disclosureStatus === 'disclosed' ? 'third-party-reported' : 'undisclosed',
        disclosedSalaryRange: sal.disclosureStatus === 'disclosed' ? sal.summary : '',
        postingDate: d.created_utc ? new Date(d.created_utc * 1000).toISOString().slice(0, 10) : '',
        eligibilityResult: elig.label,
        eligibilityDisplayLabel: elig.displayLabel,
        eligibilityExplanation: elig.explanation,
        verificationLevel: 'unverified',
        nowIso
      });
      job.sources = [
        createJobSource({
          canonical_job_id: job.canonical_job_id,
          provider: 'reddit',
          subreddit: `r/${subreddit}`,
          sourceClass: 'third_party',
          sourceType: 'manual_only',
          externalJobId: String(d.id),
          sourceUrl: postUrl,
          sourceStatus: 'unverified',
          discoveredAt: nowIso
        })
      ];
      jobs.push(job);
    }

    return {
      source: 'reddit',
      sourceName: `Reddit (r/${subreddit})`,
      operationalStatus: 'healthy',
      success: true,
      fetchedAt: nowIso,
      retrievedCount: jobs.length,
      jobs,
      error: null
    };
  } catch (err) {
    return {
      source: 'reddit',
      sourceName: `Reddit (r/${subreddit})`,
      operationalStatus: 'error',
      success: false,
      fetchedAt: nowIso,
      retrievedCount: 0,
      jobs: [],
      error: err?.message || 'Reddit public JSON check failed — manual capture remains available.'
    };
  } finally {
    clearTimeout(timer);
  }
}
