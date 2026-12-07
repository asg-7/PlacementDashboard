import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const COMPANIES_PATH = path.join(ROOT, 'data', 'companies.seed.json');
const FEED_PATH = path.join(ROOT, 'data', 'jobs.feed.json');
const HEALTH_PATH = path.join(ROOT, 'data', 'source-health.json');
const FAILED_PATH = path.join(ROOT, 'data', 'failed-fetches.json');

const PUBLIC_DATA_DIR = path.join(ROOT, 'public', 'data');
const PUBLIC_FEED_PATH = path.join(PUBLIC_DATA_DIR, 'jobs_feed.json');
const PUBLIC_HEALTH_PATH = path.join(PUBLIC_DATA_DIR, 'source_health.json');
const PUBLIC_FAILED_PATH = path.join(PUBLIC_DATA_DIR, 'failed_fetches.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function verifyRequiredDependencies(importImpl = (specifier) => import(specifier)) {
  try {
    await importImpl('lz-string');
  } catch (err) {
    if (err?.code === 'ERR_MODULE_NOT_FOUND' || String(err?.message || '').includes('lz-string')) {
      throw new Error('Dependencies are not installed. Run npm ci before running the ATS feed fetch.');
    }
    throw err;
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function isRelevantLocationOrRole(job) {
  const loc = String(job.location || '').toLowerCase();
  const title = String(job.title || '').toLowerCase();
  const indiaOrRemote = /india|bengaluru|bangalore|hyderabad|pune|kolkata|bhubaneswar|mumbai|delhi|ncr|gurgaon|gurugram|noida|chennai|remote|unknown|not specified/i.test(loc);
  const relevantLane = job.roleFitResult && job.roleFitResult !== 'Other';
  const entryOrRelevant = relevantLane || /engineer|analyst|data|ml|developer|qa|software|intern/i.test(title);
  return indiaOrRemote && entryOrRelevant;
}

export async function runFetchJobs({
  includeReddit = process.env.ENABLE_SCHEDULED_REDDIT === '1',
  redditSubreddits,
  fetchImpl = globalThis.fetch,
  companies: companiesOverride = null,
  writeFiles = true,
  delayMs = 600,
  nowIso = new Date().toISOString()
} = {}) {
  await verifyRequiredDependencies();

  const [
    { SUPPORTED_ATS_PROVIDERS, fetchCompanySourceWithAdapter },
    { deduplicateJobsCanonical },
    { updateSourceHealthRecord },
    { DEFAULT_REDDIT_COMMUNITIES, fetchRedditCommunities }
  ] = await Promise.all([
    import('../src/domain/atsAdapters.js'),
    import('../src/domain/jobDeduplication.js'),
    import('../src/utils/feeds.js'),
    import('../src/integrations/sources/reddit.js')
  ]);

  const companies = companiesOverride || readJsonSafe(COMPANIES_PATH, []);
  const prevFeed = readJsonSafe(PUBLIC_FEED_PATH, readJsonSafe(FEED_PATH, { lastSuccessfulRefresh: null, jobs: [] }));
  const prevHealth = readJsonSafe(PUBLIC_HEALTH_PATH, readJsonSafe(HEALTH_PATH, { updatedAt: null, sources: [] }));
  const prevFailed = readJsonSafe(PUBLIC_FAILED_PATH, readJsonSafe(FAILED_PATH, { failures: [] }));

  const prevHealthMap = new Map((prevHealth.sources || []).map((s) => [s.sourceName, s]));
  const prevJobsByCompany = new Map();
  const prevRedditJobsBySub = new Map();
  for (const job of prevFeed.jobs || []) {
    const isReddit =
      job.provider === 'reddit' ||
      (Array.isArray(job.sources) && job.sources.some((s) => s.provider === 'reddit'));
    if (isReddit) {
      const sub = String(
        job.subreddit ||
          job.sources?.find((s) => s.provider === 'reddit')?.subreddit ||
          'r/developersIndia'
      ).toLowerCase();
      if (!prevRedditJobsBySub.has(sub)) prevRedditJobsBySub.set(sub, []);
      prevRedditJobsBySub.get(sub).push(job);
    } else {
      if (!prevJobsByCompany.has(job.company)) prevJobsByCompany.set(job.company, []);
      prevJobsByCompany.get(job.company).push(job);
    }
  }

  const nextJobs = [];
  const nextHealth = [];
  const newFailures = [];
  let anyAtsSuccess = false;

  for (const co of companies) {
    const provider = String(co.ats_provider || co.ats_type || '').toLowerCase();
    const slug = co.board_identifier ?? co.ats_board_slug ?? co.ats_identifier;
    if (co.source_status !== 'verified_active' || !SUPPORTED_ATS_PROVIDERS.includes(provider) || !slug) {
      continue;
    }

    if (delayMs > 0) await sleep(delayMs);
    const res = await fetchCompanySourceWithAdapter(co, { nowIso, fetchImpl });
    const companyName = co.company_name || co.name;

    if (!res.ok) {
      const retained = prevJobsByCompany.get(companyName) || [];
      nextJobs.push(...retained);
      const isRunnerBlock = Boolean(process.env.GITHUB_ACTIONS) && (res.httpStatus === 403 || res.httpStatus === 429);
      nextHealth.push({
        ...updateSourceHealthRecord(
          prevHealthMap.get(companyName),
          { sourceName: companyName, atsType: provider, ok: false, error: res.error, runnerBlocked: isRunnerBlock },
          nowIso
        ),
        sourceCategory: 'employer_ats'
      });
      newFailures.push({
        timestamp: nowIso,
        sourceName: companyName,
        atsType: provider,
        error: res.error,
        environment: process.env.GITHUB_ACTIONS ? 'github_actions' : 'local',
        retainedPreviousCount: retained.length
      });
      continue;
    }

    anyAtsSuccess = true;
    const filtered = res.jobs.filter(isRelevantLocationOrRole);
    nextJobs.push(...filtered);
    nextHealth.push({
      ...updateSourceHealthRecord(
        prevHealthMap.get(companyName),
        {
          sourceName: companyName,
          atsType: provider,
          ok: true,
          jobsReturned: res.rawCount,
          jobsAfterFilters: filtered.length
        },
        nowIso
      ),
      sourceCategory: 'employer_ats'
    });
  }

  // Optional scheduled Reddit collection (disabled by default in CI when Reddit returns 403/429)
  if (includeReddit) {
    const subs = redditSubreddits || DEFAULT_REDDIT_COMMUNITIES.filter((c) => c.enabled);
    const redditRes = await fetchRedditCommunities({
      subreddits: subs,
      fetchImpl,
      nowIso
    });
    const jobsBySub = new Map();
    for (const rJob of redditRes.jobs || []) {
      const subKey = String(rJob.subreddit || rJob.sourceAccount || '').toLowerCase();
      if (!jobsBySub.has(subKey)) jobsBySub.set(subKey, []);
      jobsBySub.get(subKey).push(rJob);
    }

    for (const rep of redditRes.sourceReports || []) {
      const subKey = String(rep.subreddit || '').toLowerCase();
      const ok = rep.operationalStatus === 'healthy';
      if (ok) {
        nextJobs.push(...(jobsBySub.get(subKey) || []));
        nextHealth.push({
          ...updateSourceHealthRecord(
            prevHealthMap.get(rep.sourceName),
            {
              sourceName: rep.sourceName,
              atsType: 'reddit',
              ok: true,
              jobsReturned: rep.retrievedCount || 0,
              jobsAfterFilters: rep.filteredCount || 0
            },
            nowIso
          ),
          sourceCategory: 'social_community'
        });
      } else {
        const retained = prevRedditJobsBySub.get(subKey) || [];
        nextJobs.push(...retained);
        const isRunnerBlock =
          Boolean(process.env.GITHUB_ACTIONS) &&
          (rep.operationalStatus === 'rate_limited_or_blocked' || rep.httpStatus === 403 || rep.httpStatus === 429);
        nextHealth.push({
          ...updateSourceHealthRecord(
            prevHealthMap.get(rep.sourceName),
            {
              sourceName: rep.sourceName,
              atsType: 'reddit',
              ok: false,
              error: rep.error,
              runnerBlocked: isRunnerBlock
            },
            nowIso
          ),
          sourceCategory: 'social_community'
        });
        newFailures.push({
          timestamp: nowIso,
          sourceName: rep.sourceName,
          atsType: 'reddit',
          error: rep.error,
          environment: process.env.GITHUB_ACTIONS ? 'github_actions' : 'local',
          retainedPreviousCount: retained.length
        });
      }
    }
  }

  const { jobs: deduped, duplicatesLinked, possibleDuplicates } = deduplicateJobsCanonical(nextJobs);
  const feedOut = {
    lastAttempt: nowIso,
    lastSuccessfulRefresh: anyAtsSuccess ? nowIso : prevFeed.lastSuccessfulRefresh,
    jobsCount: deduped.length,
    duplicatesLinked,
    possibleDuplicates,
    jobs: deduped
  };
  const healthOut = { updatedAt: nowIso, sources: nextHealth };
  const failedOut = { failures: [...newFailures, ...(prevFailed.failures || [])].slice(0, 200) };

  if (writeFiles) {
    fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });
    fs.writeFileSync(PUBLIC_FEED_PATH, JSON.stringify(feedOut, null, 2));
    fs.writeFileSync(PUBLIC_HEALTH_PATH, JSON.stringify(healthOut, null, 2));
    fs.writeFileSync(PUBLIC_FAILED_PATH, JSON.stringify(failedOut, null, 2));

    // Keep data/ mirrors updated for build-time tools/tests
    fs.writeFileSync(FEED_PATH, JSON.stringify(feedOut, null, 2));
    fs.writeFileSync(HEALTH_PATH, JSON.stringify(healthOut, null, 2));
    fs.writeFileSync(FAILED_PATH, JSON.stringify(failedOut, null, 2));
  }

  console.log(`Fetched ${deduped.length} deduplicated jobs across ${nextHealth.length} feeds (${newFailures.length} failures, ${duplicatesLinked} duplicates linked).`);
  return { feedOut, healthOut, failedOut };
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectExecution) {
  runFetchJobs().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
