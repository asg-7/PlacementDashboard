import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_JOB_SEARCH_PROFILE,
  DEFAULT_VERIFIED_CV_SUMMARY,
  evaluateJobAgainstProfile
} from '../src/domain/jobIntelligence.js';
import { discoverAllPermittedSources } from '../src/integrations/sources/discoverAllSources.js';

const ROOT = process.cwd();
const COMPANIES_PATH = path.join(ROOT, 'data', 'companies.seed.json');
const CV_PATH = path.join(ROOT, 'private', 'cv', 'master-cv.json');
const OUT_DIR = path.join(ROOT, 'private', 'local-scans');

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function runDailyLocalScan() {
  const nowIso = new Date().toISOString();
  const dateStamp = nowIso.slice(0, 10);
  const companies = readJsonSafe(COMPANIES_PATH, []);
  const cvProfile = readJsonSafe(CV_PATH, DEFAULT_VERIFIED_CV_SUMMARY);

  console.log(`[${nowIso}] Starting Placement OS local job discovery scan...`);
  const scan = await discoverAllPermittedSources({
    companies,
    includeAts: true,
    includeYc: true,
    includeReddit: false,
    nowIso
  });

  const ranked = (scan.jobs || [])
    .map((job) => ({
      job,
      match: evaluateJobAgainstProfile(job, {
        profile: DEFAULT_JOB_SEARCH_PROFILE,
        cvProfile
      })
    }))
    .filter((entry) => entry.match.eligible)
    .sort((a, b) => b.match.matchScore - a.match.matchScore);

  const reportPayload = {
    ...scan,
    eligibleCount: ranked.length,
    topMatches: ranked.slice(0, 15).map((r) => ({
      id: r.job.id,
      company: r.job.company,
      title: r.job.title,
      location: r.match.normalizedLocation.display,
      salary: r.match.normalizedSalary.summary,
      score: r.match.matchScore,
      category: r.match.matchCategory,
      url: r.job.officialApplicationUrl || r.job.canonicalJobUrl,
      reasons: r.match.reasons
    }))
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'latest-scan.json'), JSON.stringify(reportPayload, null, 2), 'utf8');

  const mdLines = [
    `# Placement OS Local Daily Job Shortlist (${dateStamp})`,
    `Scanned: ${scan.retrievedTotal} raw listings -> ${scan.jobs.length} unique -> ${ranked.length} eligible`,
    '',
    '## Top Matches',
    ...reportPayload.topMatches.map(
      (m, idx) =>
        `${idx + 1}. **${m.title}** @ ${m.company} — **${m.score}/100 (${m.category})** · ${m.location} · ${m.salary}\n   Apply: ${m.url || 'Manual link missing'}\n   Reasons: ${m.reasons.join(' | ')}`
    )
  ];
  fs.writeFileSync(path.join(OUT_DIR, `daily-report-${dateStamp}.md`), mdLines.join('\n'), 'utf8');

  console.log(`Scan complete: ${scan.jobs.length} unique jobs, ${ranked.length} eligible. Saved to private/local-scans/latest-scan.json.`);
}

runDailyLocalScan();
