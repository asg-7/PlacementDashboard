import fs from 'node:fs';
import path from 'node:path';
import {
  SUPPORTED_ATS_PROVIDERS,
  fetchCompanySourceWithAdapter
} from '../src/domain/atsAdapters.js';
import { deduplicateJobsCanonical } from '../src/domain/jobDeduplication.js';
import { updateSourceHealthRecord } from '../src/utils/feeds.js';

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

async function run() {
  const nowIso = new Date().toISOString();
  const companies = readJsonSafe(COMPANIES_PATH, []);
  const prevFeed = readJsonSafe(PUBLIC_FEED_PATH, readJsonSafe(FEED_PATH, { lastSuccessfulRefresh: null, jobs: [] }));
  const prevHealth = readJsonSafe(PUBLIC_HEALTH_PATH, readJsonSafe(HEALTH_PATH, { updatedAt: null, sources: [] }));
  const prevFailed = readJsonSafe(PUBLIC_FAILED_PATH, readJsonSafe(FAILED_PATH, { failures: [] }));

  const prevHealthMap = new Map((prevHealth.sources || []).map((s) => [s.sourceName, s]));
  const prevJobsByCompany = new Map();
  for (const job of prevFeed.jobs || []) {
    if (!prevJobsByCompany.has(job.company)) prevJobsByCompany.set(job.company, []);
    prevJobsByCompany.get(job.company).push(job);
  }

  const nextJobs = [];
  const nextHealth = [];
  const newFailures = [];
  let anySuccess = false;

  for (const co of companies) {
    const provider = String(co.ats_provider || co.ats_type || '').toLowerCase();
    const slug = co.board_identifier ?? co.ats_board_slug ?? co.ats_identifier;
    if (co.source_status !== 'verified_active' || !SUPPORTED_ATS_PROVIDERS.includes(provider) || !slug) {
      continue;
    }

    await sleep(600);
    const res = await fetchCompanySourceWithAdapter(co, { nowIso });
    const companyName = co.company_name || co.name;

    if (!res.ok) {
      const retained = prevJobsByCompany.get(companyName) || [];
      nextJobs.push(...retained);
      const isRunnerBlock = Boolean(process.env.GITHUB_ACTIONS) && (res.httpStatus === 403 || res.httpStatus === 429);
      nextHealth.push(
        updateSourceHealthRecord(
          prevHealthMap.get(companyName),
          { sourceName: companyName, atsType: provider, ok: false, error: res.error, runnerBlocked: isRunnerBlock },
          nowIso
        )
      );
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

    anySuccess = true;
    const filtered = res.jobs.filter(isRelevantLocationOrRole);
    nextJobs.push(...filtered);
    nextHealth.push(
      updateSourceHealthRecord(
        prevHealthMap.get(companyName),
        {
          sourceName: companyName,
          atsType: provider,
          ok: true,
          jobsReturned: res.rawCount,
          jobsAfterFilters: filtered.length
        },
        nowIso
      )
    );
  }

  const { jobs: deduped, duplicatesLinked, possibleDuplicates } = deduplicateJobsCanonical(nextJobs);
  const feedOut = {
    lastAttempt: nowIso,
    lastSuccessfulRefresh: anySuccess ? nowIso : prevFeed.lastSuccessfulRefresh,
    jobsCount: deduped.length,
    duplicatesLinked,
    possibleDuplicates,
    jobs: deduped
  };
  const healthOut = { updatedAt: nowIso, sources: nextHealth };
  const failedOut = { failures: [...newFailures, ...(prevFailed.failures || [])].slice(0, 200) };

  fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });
  fs.writeFileSync(PUBLIC_FEED_PATH, JSON.stringify(feedOut, null, 2));
  fs.writeFileSync(PUBLIC_HEALTH_PATH, JSON.stringify(healthOut, null, 2));
  fs.writeFileSync(PUBLIC_FAILED_PATH, JSON.stringify(failedOut, null, 2));

  // Keep data/ mirrors updated for build-time tools/tests
  fs.writeFileSync(FEED_PATH, JSON.stringify(feedOut, null, 2));
  fs.writeFileSync(HEALTH_PATH, JSON.stringify(healthOut, null, 2));
  fs.writeFileSync(FAILED_PATH, JSON.stringify(failedOut, null, 2));

  console.log(`Fetched ${deduped.length} deduplicated jobs across ${nextHealth.length} verified ATS feeds (${newFailures.length} failures, ${duplicatesLinked} duplicates linked).`);
}

run();
