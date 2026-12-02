import fs from 'node:fs';
import path from 'node:path';
import {
  deduplicateJobs,
  parseAshbyJobs,
  parseGreenhouseJobs,
  parseLeverJobs,
  parseSmartRecruitersJobs,
  updateSourceHealthRecord
} from '../src/utils/feeds.js';

const ROOT = process.cwd();
const COMPANIES_PATH = path.join(ROOT, 'data', 'companies.seed.json');
const FEED_PATH = path.join(ROOT, 'data', 'jobs.feed.json');
const HEALTH_PATH = path.join(ROOT, 'data', 'source-health.json');
const FAILED_PATH = path.join(ROOT, 'data', 'failed-fetches.json');

const UA = 'PlacementOS2027-FeedFetcher/1.0 (+https://github.com/asg-7/PlacementDashboard)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': UA, Accept: 'application/json' }
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    try {
      return { ok: true, status: res.status, data: JSON.parse(text) };
    } catch {
      return { ok: false, status: res.status, error: 'Non-JSON response' };
    }
  } catch (err) {
    return { ok: false, status: 0, error: String(err.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

function isRelevantLocationOrRole(job) {
  const loc = String(job.location || '').toLowerCase();
  const title = String(job.title || '').toLowerCase();
  const indiaOrRemote = /india|bengaluru|bangalore|hyderabad|pune|kolkata|bhubaneswar|mumbai|delhi|ncr|gurgaon|gurugram|noida|chennai|remote|not specified/i.test(loc);
  const relevantLane = job.roleFitResult && job.roleFitResult !== 'Other';
  const entryOrRelevant = relevantLane || /engineer|analyst|data|ml|developer|qa|software/i.test(title);
  return indiaOrRemote && entryOrRelevant;
}

async function run() {
  const nowIso = new Date().toISOString();
  const companies = readJsonSafe(COMPANIES_PATH, []);
  const prevFeed = readJsonSafe(FEED_PATH, { lastSuccessfulRefresh: null, jobs: [] });
  const prevHealth = readJsonSafe(HEALTH_PATH, { updatedAt: null, sources: [] });
  const prevFailed = readJsonSafe(FAILED_PATH, { failures: [] });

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
    const supported = ['greenhouse', 'lever', 'ashby', 'smartrecruiters'];
    if (!supported.includes(co.ats_type) || !co.ats_identifier) {
      continue;
    }

    await sleep(600);
    let url = '';
    if (co.ats_type === 'greenhouse') {
      url = `https://boards-api.greenhouse.io/v1/boards/${co.ats_identifier}/jobs?content=true`;
    } else if (co.ats_type === 'lever') {
      url = `https://api.lever.co/v0/postings/${co.ats_identifier}?mode=json`;
    } else if (co.ats_type === 'ashby') {
      url = `https://api.ashbyhq.com/posting-api/job-board/${co.ats_identifier}`;
    } else if (co.ats_type === 'smartrecruiters') {
      url = `https://api.smartrecruiters.com/v1/companies/${co.ats_identifier}/postings?limit=50`;
    }

    const res = await fetchJson(url);
    if (!res.ok) {
      // Retain previous jobs for this source when fetch fails (§10)
      const retained = prevJobsByCompany.get(co.name) || [];
      nextJobs.push(...retained);
      const isRunnerBlock = Boolean(process.env.GITHUB_ACTIONS) && (res.status === 403 || res.status === 429);
      nextHealth.push(
        updateSourceHealthRecord(
          prevHealthMap.get(co.name),
          { sourceName: co.name, atsType: co.ats_type, ok: false, error: res.error, runnerBlocked: isRunnerBlock },
          nowIso
        )
      );
      newFailures.push({
        timestamp: nowIso,
        sourceName: co.name,
        atsType: co.ats_type,
        url,
        error: res.error,
        environment: process.env.GITHUB_ACTIONS ? 'github_actions' : 'local',
        retainedPreviousCount: retained.length
      });
      continue;
    }

    anySuccess = true;
    let parsed = [];
    if (co.ats_type === 'greenhouse') parsed = parseGreenhouseJobs(co.name, res.data, nowIso);
    else if (co.ats_type === 'lever') parsed = parseLeverJobs(co.name, res.data, nowIso);
    else if (co.ats_type === 'ashby') parsed = parseAshbyJobs(co.name, res.data, nowIso);
    else if (co.ats_type === 'smartrecruiters') parsed = parseSmartRecruitersJobs(co.name, res.data, nowIso);

    const filtered = parsed.filter(isRelevantLocationOrRole);
    nextJobs.push(...filtered);
    nextHealth.push(
      updateSourceHealthRecord(
        prevHealthMap.get(co.name),
        {
          sourceName: co.name,
          atsType: co.ats_type,
          ok: true,
          jobsReturned: parsed.length,
          jobsAfterFilters: filtered.length
        },
        nowIso
      )
    );
  }

  const deduped = deduplicateJobs(nextJobs);
  const feedOut = {
    lastAttempt: nowIso,
    lastSuccessfulRefresh: anySuccess ? nowIso : prevFeed.lastSuccessfulRefresh,
    jobsCount: deduped.length,
    jobs: deduped
  };

  fs.writeFileSync(FEED_PATH, JSON.stringify(feedOut, null, 2));
  fs.writeFileSync(HEALTH_PATH, JSON.stringify({ updatedAt: nowIso, sources: nextHealth }, null, 2));
  fs.writeFileSync(
    FAILED_PATH,
    JSON.stringify({ failures: [...newFailures, ...(prevFailed.failures || [])].slice(0, 200) }, null, 2)
  );

  console.log(`Fetched ${deduped.length} deduplicated jobs across ${nextHealth.length} verified ATS feeds (${newFailures.length} failures).`);
}

run();
