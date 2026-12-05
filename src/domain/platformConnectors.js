import {
  createDSAAttempt,
  createDSAProblem,
  createPlatformConnection,
  createPlatformSubmission,
  normalizeUrlKey
} from './canonicalModel.js';
import { normalizePatternName } from './learningAndDsa.js';
import { neetcodeTopics } from '../data/neetcode150.js';
import { dsaPatternsData } from '../data/dsaPatterns.js';

export const PLATFORM_CONNECTOR_REGISTRY = [
  {
    id: 'codeforces',
    name: 'Codeforces',
    domain: 'dsa',
    supportTier: 'official',
    connectionMode: 'public_handle',
    defaultStatus: 'not_connected',
    dataTypes: ['Public profile (user.info)', 'Submission history (user.status)', 'Rating history (user.rating)', 'Verdict, language, runtime ms, memory bytes'],
    historyCoverage: 'Full public submission history (paginated)',
    runtimeMemoryAvailable: true,
    percentileAvailable: false,
    rateLimitPolicy: 'Max 1 API call per 2 seconds (official Codeforces API)',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Displays exact API error and retains all prior imported submissions and user notes.',
    capabilitySummary: 'Official public REST API. Verifies handle identity before importing public submissions and contest rating history.'
  },
  {
    id: 'neetcode_github_sync',
    name: 'NeetCode (via GitHub Sync Repo)',
    domain: 'dsa',
    supportTier: 'partner',
    connectionMode: 'public_handle',
    defaultStatus: 'partial',
    dataTypes: ['Committed solution files in public GitHub repo (e.g. asg-7/neetcode-submissions)', 'Language by file extension'],
    historyCoverage: 'Solutions synced to your GitHub repo only (requires user confirmation if repo contains accepted-only solutions)',
    runtimeMemoryAvailable: false,
    percentileAvailable: false,
    rateLimitPolicy: 'GitHub REST API unauthenticated quota (uses ETag caching)',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Surfaces GitHub API quota/error honestly and preserves previously imported records.',
    capabilitySummary: 'Partial support via your own public NeetCode GitHub Sync repository. Does not scrape neetcode.io.'
  },
  {
    id: 'leetcode',
    name: 'LeetCode (DSA & SQL)',
    domain: 'dsa',
    supportTier: 'user_export',
    connectionMode: 'user_export',
    defaultStatus: 'unsupported',
    dataTypes: ['Profile URL/handle shortcut', 'User-supplied CSV/JSON export', 'Manual runtime/memory/percentile capture'],
    historyCoverage: 'Manual import or quick-paste only (no official third-party personal submission API verified)',
    runtimeMemoryAvailable: true,
    percentileAvailable: true,
    rateLimitPolicy: 'N/A (Terms prohibit crawling/scraping; zero cookies or passwords stored)',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Preview validates rows before import; duplicates are skipped cleanly.',
    capabilitySummary: 'Not supported by official API — manual import and user-supplied CSV/JSON import available.'
  },
  {
    id: 'hackerrank',
    name: 'HackerRank (DSA & SQL)',
    domain: 'dsa',
    supportTier: 'manual',
    connectionMode: 'manual',
    defaultStatus: 'unsupported',
    dataTypes: ['Profile URL shortcut', 'Manual attempt & SQL capture'],
    historyCoverage: 'Manual import only (documented HackerRank APIs cover Work/team administration, not individual practice history)',
    runtimeMemoryAvailable: false,
    percentileAvailable: false,
    rateLimitPolicy: 'N/A',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Manual capture remains available offline.',
    capabilitySummary: 'Official API targets HackerRank for Work teams, not personal candidate practice history. Use manual capture.'
  },
  {
    id: 'gfg',
    name: 'GeeksforGeeks',
    domain: 'dsa',
    supportTier: 'manual',
    connectionMode: 'manual',
    defaultStatus: 'manual_only',
    dataTypes: ['Manual attempt logging', 'Canonical problem URL linking'],
    historyCoverage: 'Manual capture only (no official personal-practice API verified)',
    runtimeMemoryAvailable: false,
    percentileAvailable: false,
    rateLimitPolicy: 'N/A',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Manual capture remains available.',
    capabilitySummary: 'Manual/import workflow only; no official public personal-practice API verified.'
  },
  {
    id: 'codechef',
    name: 'CodeChef',
    domain: 'dsa',
    supportTier: 'manual',
    connectionMode: 'manual',
    defaultStatus: 'manual_only',
    dataTypes: ['Manual attempt logging'],
    historyCoverage: 'Manual capture only (no official personal-submission integration verified)',
    runtimeMemoryAvailable: false,
    percentileAvailable: false,
    rateLimitPolicy: 'N/A',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Manual capture remains available.',
    capabilitySummary: 'Manual/import workflow only.'
  },
  {
    id: 'atcoder',
    name: 'AtCoder',
    domain: 'dsa',
    supportTier: 'experimental',
    connectionMode: 'experimental',
    defaultStatus: 'manual_only',
    dataTypes: ['Manual attempt logging'],
    historyCoverage: 'Experimental / manual until an official first-party personal API contract is verified',
    runtimeMemoryAvailable: false,
    percentileAvailable: false,
    rateLimitPolicy: 'N/A',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Manual capture remains available.',
    capabilitySummary: 'Manual workflow active; community datasets not used as guaranteed account sync.'
  },
  {
    id: 'sql_platforms',
    name: 'SQL Practice Platforms (DataLemur / StrataScratch / SQLBolt)',
    domain: 'sql',
    supportTier: 'manual',
    connectionMode: 'manual',
    defaultStatus: 'manual_only',
    dataTypes: ['Manual SQL attempt logging', 'Dialect & optional query notes'],
    historyCoverage: 'Manual capture and direct problem links',
    runtimeMemoryAvailable: false,
    percentileAvailable: false,
    rateLimitPolicy: 'N/A',
    termsReviewedAt: '2026-12-05',
    failureBehavior: 'Manual capture remains available.',
    capabilitySummary: 'First-party SQL Mind Map tracks progress independently of external APIs.'
  }
];

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function inferPatternFromTags(tags = []) {
  for (const tag of tags || []) {
    const t = String(tag || '').toLowerCase();
    if (t.includes('dp') || t.includes('dynamic')) return 'Dynamic Programming';
    if (t.includes('graph') || t.includes('dfs') || t.includes('bfs') || t.includes('shortest')) return 'Graphs';
    if (t.includes('tree')) return 'Trees';
    if (t.includes('binary search')) return 'Binary Search';
    if (t.includes('two pointer')) return 'Two Pointers';
    if (t.includes('greedy')) return 'Greedy';
    if (t.includes('bitmask') || t.includes('bit')) return 'Bit Manipulation';
    if (t.includes('stack') || t.includes('queue')) return 'Stack';
    if (t.includes('heap') || t.includes('priority')) return 'Heap/Priority Queue';
  }
  return 'Arrays & Hashing';
}

export async function verifyCodeforcesHandle(handle, { fetchImpl = globalThis.fetch } = {}) {
  const cleanHandle = String(handle || '').trim();
  if (!cleanHandle) {
    return { ok: false, error: 'Enter a Codeforces handle.' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'Fetch API unavailable.' };
  }
  try {
    const resp = await fetchImpl(
      `https://codeforces.com/api/user.info?handles=${encodeURIComponent(cleanHandle)}`
    );
    const data = await resp.json();
    if (!resp.ok || data?.status !== 'OK' || !Array.isArray(data?.result) || !data.result[0]) {
      return {
        ok: false,
        error: data?.comment || `Codeforces returned HTTP ${resp.status}`
      };
    }
    const user = data.result[0];
    const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return {
      ok: true,
      profile: {
        externalAccountId: user.handle,
        handle: user.handle,
        displayName: displayName || user.handle,
        rating: user.rating ?? null,
        maxRating: user.maxRating ?? null,
        rank: user.rank || 'unrated',
        maxRank: user.maxRank || '',
        profileUrl: `https://codeforces.com/profile/${encodeURIComponent(user.handle)}`
      }
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Unable to reach Codeforces public API.'
    };
  }
}

export async function syncCodeforcesAccount(
  handle,
  {
    fetchImpl = globalThis.fetch,
    sleepImpl = defaultSleep,
    minIntervalMs = 2050,
    maxSubmissions = 200
  } = {}
) {
  const cleanHandle = String(handle || '').trim();
  if (!cleanHandle) {
    return { ok: false, error: 'Codeforces handle is required.' };
  }

  const infoRes = await verifyCodeforcesHandle(cleanHandle, { fetchImpl });
  if (!infoRes.ok) {
    return { ok: false, error: infoRes.error };
  }

  // Respect Codeforces official rate limit: max 1 call per 2 seconds
  if (minIntervalMs > 0) await sleepImpl(minIntervalMs);

  let submissions = [];
  try {
    const count = Math.min(500, Math.max(1, Number(maxSubmissions) || 200));
    const statusResp = await fetchImpl(
      `https://codeforces.com/api/user.status?handle=${encodeURIComponent(cleanHandle)}&from=1&count=${count}`
    );
    const statusJson = await statusResp.json();
    if (!statusResp.ok || statusJson?.status !== 'OK') {
      return {
        ok: false,
        profile: infoRes.profile,
        error: statusJson?.comment || `Codeforces user.status returned HTTP ${statusResp.status}`
      };
    }
    submissions = Array.isArray(statusJson.result) ? statusJson.result : [];
  } catch (err) {
    return {
      ok: false,
      profile: infoRes.profile,
      error: err?.message || 'Failed to fetch Codeforces submissions.'
    };
  }

  if (minIntervalMs > 0) await sleepImpl(minIntervalMs);

  let ratingHistory = [];
  try {
    const ratingResp = await fetchImpl(
      `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(cleanHandle)}`
    );
    if (ratingResp.ok) {
      const ratingJson = await ratingResp.json();
      if (ratingJson?.status === 'OK' && Array.isArray(ratingJson.result)) {
        ratingHistory = ratingJson.result.map((r) => ({
          contestId: r.contestId,
          contestName: r.contestName,
          rank: r.rank,
          oldRating: r.oldRating,
          newRating: r.newRating,
          ratingUpdateTimeSeconds: r.ratingUpdateTimeSeconds
        }));
      }
    }
  } catch {
    // Non-fatal: rating history may be empty for unrated handles
  }

  const nowIso = new Date().toISOString();
  const normalizedSubmissions = submissions.map((sub) => {
    const prob = sub.problem || {};
    const contestId = prob.contestId || '';
    const index = prob.index || '';
    const externalProblemId = contestId && index ? `${contestId}${index}` : prob.name || String(sub.id);
    const sourceUrl = contestId
      ? `https://codeforces.com/contest/${contestId}/submission/${sub.id}`
      : 'https://codeforces.com/problemset';
    const problemUrl = contestId && index
      ? `https://codeforces.com/problemset/problem/${contestId}/${index}`
      : '';
    return {
      submission: createPlatformSubmission({
        id: `codeforces:${sub.id}`,
        provider: 'codeforces',
        externalSubmissionId: String(sub.id),
        externalAccountId: infoRes.profile.handle,
        externalProblemId,
        problemSlug: externalProblemId,
        title: prob.name || `CF ${externalProblemId}`,
        submittedAt: sub.creationTimeSeconds
          ? new Date(sub.creationTimeSeconds * 1000).toISOString()
          : nowIso,
        language: sub.programmingLanguage || '',
        verdict: sub.verdict || 'UNKNOWN',
        accepted: sub.verdict === 'OK',
        runtimeMs: sub.timeConsumedMillis ?? null,
        memoryBytes: sub.memoryConsumedBytes ?? null,
        runtimePercentile: null,
        memoryPercentile: null,
        sourceUrl,
        rawSourceRef: `cf:${contestId}${index}`,
        importedAt: nowIso,
        lastSeenAt: nowIso
      }),
      problemMeta: {
        platform: 'Codeforces',
        platformId: externalProblemId,
        title: prob.name || `CF ${externalProblemId}`,
        url: problemUrl,
        difficulty: prob.rating ? `CF ${prob.rating}` : 'Medium',
        primaryPattern: inferPatternFromTags(prob.tags),
        tags: Array.isArray(prob.tags) ? prob.tags : []
      }
    };
  });

  return {
    ok: true,
    profile: infoRes.profile,
    ratingHistory,
    submissions: normalizedSubmissions,
    syncedAt: nowIso
  };
}

function buildCanonicalProblemLookup() {
  const lookup = [];
  const walk = (node, catName) => {
    if (Array.isArray(node.problems)) {
      for (const p of node.problems) {
        lookup.push({ ...p, inferredPattern: normalizePatternName(catName || node.name) });
      }
    }
    if (Array.isArray(node.children)) node.children.forEach((c) => walk(c, catName));
  };
  dsaPatternsData.forEach((cat) => walk(cat, cat.name));
  for (const grp of neetcodeTopics) {
    for (const p of grp.problems) {
      lookup.push({ ...p, inferredPattern: normalizePatternName(p.pattern) });
    }
  }
  return lookup;
}

export async function syncNeetcodeGithubRepo(
  repoFullName = 'asg-7/neetcode-submissions',
  {
    fetchImpl = globalThis.fetch,
    etag = null,
    userConfirmedAcceptedOnly = false
  } = {}
) {
  const cleanRepo = String(repoFullName || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!cleanRepo.includes('/')) {
    return { ok: false, error: 'Repository must be in owner/repo format (e.g. asg-7/neetcode-submissions).' };
  }
  const headers = { Accept: 'application/vnd.github+json' };
  if (etag) headers['If-None-Match'] = etag;

  try {
    const repoResp = await fetchImpl(`https://api.github.com/repos/${cleanRepo}`, { headers });
    if (repoResp.status === 304) {
      return { ok: true, notModified: true, submissions: [], etag };
    }
    if (repoResp.status === 403 || repoResp.status === 429) {
      return {
        ok: false,
        rateLimited: true,
        error: 'GitHub API rate limit reached. Cached data is preserved; retry later or use a server-side token.'
      };
    }
    if (!repoResp.ok) {
      return { ok: false, error: `GitHub API returned HTTP ${repoResp.status} for ${cleanRepo}.` };
    }
    const repoJson = await repoResp.json();
    const nextEtag = repoResp.headers?.get?.('etag') || etag;
    const defaultBranch = repoJson.default_branch || 'main';

    const treeResp = await fetchImpl(
      `https://api.github.com/repos/${cleanRepo}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
      { headers: { Accept: 'application/vnd.github+json' } }
    );
    if (!treeResp.ok) {
      return { ok: false, error: `Could not read repository file tree (HTTP ${treeResp.status}).` };
    }
    const treeJson = await treeResp.json();
    const codeExts = new Map([
      ['py', 'Python'],
      ['cpp', 'C++'],
      ['cc', 'C++'],
      ['c', 'C'],
      ['java', 'Java'],
      ['js', 'JavaScript'],
      ['ts', 'TypeScript']
    ]);

    const lookup = buildCanonicalProblemLookup();
    const nowIso = new Date().toISOString();
    const submissions = [];

    for (const item of treeJson.tree || []) {
      if (item.type !== 'blob') continue;
      const parts = String(item.path || '').split('/');
      const fileName = parts[parts.length - 1] || '';
      const extMatch = fileName.match(/\.([a-z0-9]+)$/i);
      if (!extMatch) continue;
      const lang = codeExts.get(extMatch[1].toLowerCase());
      if (!lang) continue;

      const baseSlug = fileName.replace(/\.[^.]+$/, '').replace(/^\d+[-_.]?/, '').replace(/[-_]+/g, ' ').trim();
      const slugNorm = baseSlug.toLowerCase();
      const hit = lookup.find(
        (p) =>
          String(p.title || '').toLowerCase() === slugNorm ||
          String(p.link || '').toLowerCase().includes(slugNorm.replace(/\s+/g, '-'))
      );

      submissions.push({
        submission: createPlatformSubmission({
          id: `neetcode_github_sync:${item.path}`,
          provider: 'neetcode_github_sync',
          externalSubmissionId: item.path,
          externalAccountId: cleanRepo,
          externalProblemId: hit?.id || item.path,
          problemSlug: baseSlug,
          title: hit?.title || baseSlug,
          submittedAt: nowIso,
          language: lang,
          verdict: userConfirmedAcceptedOnly ? 'Accepted (repo sync)' : 'Synced file (acceptance unconfirmed)',
          accepted: Boolean(userConfirmedAcceptedOnly),
          runtimeMs: null,
          memoryBytes: null,
          runtimePercentile: null,
          memoryPercentile: null,
          sourceUrl: `https://github.com/${cleanRepo}/blob/${defaultBranch}/${item.path}`,
          rawSourceRef: item.sha || item.path,
          importedAt: nowIso,
          lastSeenAt: nowIso
        }),
        problemMeta: {
          id: hit?.id,
          canonicalProblemId: hit?.id,
          platform: 'LeetCode',
          platformId: hit?.id || '',
          title: hit?.title || baseSlug,
          url: hit?.link || '',
          primaryPattern: hit?.inferredPattern || 'Arrays & Hashing'
        }
      });
    }

    return {
      ok: true,
      etag: nextEtag,
      repo: cleanRepo,
      defaultBranch,
      submissions,
      syncedAt: nowIso
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Unable to sync NeetCode GitHub repository.' };
  }
}

export function parseUserExportSubmissions(rawText = '', provider = 'leetcode') {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste JSON or CSV export content first.', rows: [] };
  }
  const cleanProvider = String(provider || 'leetcode').trim().toLowerCase();
  const lookup = buildCanonicalProblemLookup();
  const nowIso = new Date().toISOString();
  const parsedRows = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed);
      const list = Array.isArray(json) ? json : Array.isArray(json.submissions) ? json.submissions : [json];
      for (let i = 0; i < list.length; i += 1) {
        const r = list[i] || {};
        const title = String(r.title || r.problemTitle || r.name || '').trim();
        if (!title) continue;
        parsedRows.push({
          title,
          url: r.url || r.link || '',
          externalSubmissionId: String(r.id || r.submissionId || `${title.toLowerCase()}-${r.submittedAt || i}`),
          language: r.language || r.lang || 'Python',
          verdict: r.verdict || r.status || 'Accepted',
          accepted: r.accepted !== undefined ? Boolean(r.accepted) : String(r.verdict || r.status || 'Accepted').toLowerCase().includes('accept'),
          runtimeMs: r.runtimeMs !== undefined && r.runtimeMs !== null && r.runtimeMs !== '' ? Number(r.runtimeMs) : null,
          memoryBytes: r.memoryBytes !== undefined && r.memoryBytes !== null && r.memoryBytes !== '' ? Number(r.memoryBytes) : null,
          runtimePercentile: r.runtimePercentile !== undefined && r.runtimePercentile !== null && r.runtimePercentile !== '' ? Number(r.runtimePercentile) : null,
          memoryPercentile: r.memoryPercentile !== undefined && r.memoryPercentile !== null && r.memoryPercentile !== '' ? Number(r.memoryPercentile) : null,
          submittedAt: r.submittedAt || r.date || nowIso,
          primaryPattern: r.primaryPattern || r.pattern || ''
        });
      }
    } catch (err) {
      return { ok: false, error: `Invalid JSON: ${err.message}`, rows: [] };
    }
  } else {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const hasHeader = lines[0]?.toLowerCase().includes('title');
    const dataLines = hasHeader ? lines.slice(1) : lines;
    for (let i = 0; i < dataLines.length; i += 1) {
      const cols = dataLines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const title = cols[0];
      if (!title) continue;
      const verdict = cols[1] || 'Accepted';
      parsedRows.push({
        title,
        verdict,
        accepted: verdict.toLowerCase().includes('accept') || verdict.toLowerCase() === 'ok',
        language: cols[2] || 'Python',
        runtimeMs: cols[3] && !Number.isNaN(Number(cols[3])) ? Number(cols[3]) : null,
        runtimePercentile: cols[4] && !Number.isNaN(Number(cols[4])) ? Number(cols[4]) : null,
        url: cols[5] || '',
        externalSubmissionId: `${title.toLowerCase()}-${cols[6] || i}`,
        submittedAt: cols[6] || nowIso,
        primaryPattern: ''
      });
    }
  }

  const normalized = parsedRows.map((row) => {
    const urlKey = normalizeUrlKey(row.url);
    const titleLower = row.title.toLowerCase();
    const hit = lookup.find(
      (p) => (urlKey && normalizeUrlKey(p.link) === urlKey) || String(p.title || '').toLowerCase() === titleLower
    );
    return {
      submission: createPlatformSubmission({
        id: `${cleanProvider}:${row.externalSubmissionId}`,
        provider: cleanProvider,
        externalSubmissionId: row.externalSubmissionId,
        externalAccountId: 'user_export',
        externalProblemId: hit?.id || row.externalSubmissionId,
        title: hit?.title || row.title,
        submittedAt: row.submittedAt,
        language: row.language,
        verdict: row.verdict,
        accepted: row.accepted,
        runtimeMs: row.runtimeMs,
        memoryBytes: row.memoryBytes,
        runtimePercentile: row.runtimePercentile,
        memoryPercentile: row.memoryPercentile,
        sourceUrl: row.url || hit?.link || '',
        importedAt: nowIso,
        lastSeenAt: nowIso
      }),
      problemMeta: {
        id: hit?.id,
        canonicalProblemId: hit?.id,
        platform: cleanProvider === 'leetcode' ? 'LeetCode' : cleanProvider,
        platformId: hit?.id || '',
        title: hit?.title || row.title,
        url: row.url || hit?.link || '',
        primaryPattern: row.primaryPattern || hit?.inferredPattern || 'Arrays & Hashing'
      }
    };
  });

  return { ok: true, rows: normalized };
}

/**
 * Idempotently imports normalized PlatformSubmission records into draft.platformSubmissions,
 * maps them onto canonical draft.dsaProblems, and appends non-duplicate attempts without
 * overwriting user notes, solveType independence, or masteryState.
 */
export function importPlatformSubmissionsInDraft(draft, items = [], { provider = 'codeforces', handle = '' } = {}) {
  if (!draft) return { importedSubmissions: 0, skippedDuplicates: 0, newProblems: 0 };
  if (!Array.isArray(draft.platformSubmissions)) draft.platformSubmissions = [];
  if (!Array.isArray(draft.dsaProblems)) draft.dsaProblems = [];
  if (!Array.isArray(draft.dsaAttempts)) draft.dsaAttempts = [];

  const existingSubIds = new Set(draft.platformSubmissions.map((s) => s.id));
  const existingExtAttemptKeys = new Set(
    draft.dsaAttempts
      .filter((a) => a.externalSubmissionId)
      .map((a) => `${a.provider || ''}::${a.externalSubmissionId}`)
  );

  let importedSubmissions = 0;
  let skippedDuplicates = 0;
  let newProblems = 0;

  for (const entry of items || []) {
    const sub = entry.submission ? createPlatformSubmission(entry.submission) : createPlatformSubmission(entry);
    const meta = entry.problemMeta || {};

    // Match canonical problem by id, platform+platformId, normalized URL, or title
    let problem = draft.dsaProblems.find(
      (p) =>
        (meta.canonicalProblemId && (p.canonicalProblemId === meta.canonicalProblemId || p.id === meta.canonicalProblemId)) ||
        (meta.platform && meta.platformId && p.platformIds?.[meta.platform] === meta.platformId) ||
        (meta.platform && meta.platformId && p.platform === meta.platform && p.platformId === meta.platformId) ||
        (meta.url && normalizeUrlKey(p.url) === normalizeUrlKey(meta.url)) ||
        String(p.title || '').trim().toLowerCase() === String(sub.title || '').trim().toLowerCase()
    );

    if (!problem) {
      problem = createDSAProblem({
        id: meta.id || meta.canonicalProblemId,
        canonicalProblemId: meta.canonicalProblemId || meta.id,
        domain: 'dsa',
        platform: meta.platform || provider,
        platformId: meta.platformId || sub.externalProblemId || '',
        platformIds: meta.platformId ? { [meta.platform || provider]: meta.platformId } : {},
        platformUrls: meta.url ? { [meta.platform || provider]: meta.url } : {},
        title: sub.title || meta.title || 'Imported Problem',
        url: meta.url || sub.sourceUrl || '',
        difficulty: meta.difficulty || 'Medium',
        primaryPattern: normalizePatternName(meta.primaryPattern || 'Arrays & Hashing'),
        language: sub.language || 'Python',
        masteryState: 'not_started',
        platformAccepted: Boolean(sub.accepted),
        dataSource: provider,
        lastSyncedAt: sub.importedAt
      });
      draft.dsaProblems.push(problem);
      newProblems += 1;
    } else {
      // Update platform facts only; never overwrite user notes, masteryState, or independentSolved
      if (meta.platform && meta.platformId) {
        problem.platformIds = { ...(problem.platformIds || {}), [meta.platform]: meta.platformId };
      }
      if (meta.platform && meta.url) {
        problem.platformUrls = { ...(problem.platformUrls || {}), [meta.platform]: meta.url };
      }
      if (!problem.url && (meta.url || sub.sourceUrl)) problem.url = meta.url || sub.sourceUrl;
      if (sub.accepted) problem.platformAccepted = true;
      problem.lastSyncedAt = sub.importedAt;
    }

    sub.canonicalProblemId = problem.canonicalProblemId || problem.id;

    if (existingSubIds.has(sub.id)) {
      const existingSub = draft.platformSubmissions.find((s) => s.id === sub.id);
      if (existingSub) existingSub.lastSeenAt = sub.lastSeenAt;
      skippedDuplicates += 1;
      continue;
    }

    draft.platformSubmissions.push(sub);
    existingSubIds.add(sub.id);
    importedSubmissions += 1;

    // Update latest runtime/memory/percentile facts on problem if supplied
    if (sub.accepted) {
      if (sub.runtimeMs !== null && sub.runtimeMs !== undefined) problem.latestRuntimeMs = sub.runtimeMs;
      if (sub.memoryBytes !== null && sub.memoryBytes !== undefined) problem.latestMemoryBytes = sub.memoryBytes;
      if (sub.runtimePercentile !== null && sub.runtimePercentile !== undefined) {
        problem.runtimePercentile = sub.runtimePercentile;
      }
      if (sub.memoryPercentile !== null && sub.memoryPercentile !== undefined) {
        problem.memoryPercentile = sub.memoryPercentile;
      }
    }

    const attKey = `${sub.provider}::${sub.externalSubmissionId}`;
    if (!existingExtAttemptKeys.has(attKey)) {
      existingExtAttemptKeys.add(attKey);
      const attemptDate = String(sub.submittedAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
      draft.dsaAttempts.push(
        createDSAAttempt({
          id: `dsaa-sync-${sub.provider}-${sub.externalSubmissionId}`.slice(0, 80),
          problemId: problem.id,
          canonicalProblemId: problem.canonicalProblemId,
          domain: problem.domain || 'dsa',
          provider: sub.provider,
          externalSubmissionId: sub.externalSubmissionId,
          date: attemptDate,
          attemptedAt: sub.submittedAt,
          language: sub.language || problem.language || 'Python',
          // Never auto-label an imported submission as independent
          solveType: 'imported_unconfirmed',
          verdict: sub.verdict,
          accepted: sub.accepted,
          runtimeMs: sub.runtimeMs,
          memoryBytes: sub.memoryBytes,
          runtimePercentile: sub.runtimePercentile,
          memoryPercentile: sub.memoryPercentile,
          notes: `Imported from ${sub.provider}${handle ? ` (${handle})` : ''} — ${sub.verdict || (sub.accepted ? 'Accepted' : 'Attempted')}`
        })
      );
      problem.attemptCount = (Number(problem.attemptCount) || 0) + 1;
      problem.firstAttemptAt = problem.firstAttemptAt && problem.firstAttemptAt < attemptDate ? problem.firstAttemptAt : attemptDate;
      problem.lastAttemptAt = !problem.lastAttemptAt || attemptDate > problem.lastAttemptAt ? attemptDate : problem.lastAttemptAt;
    }
  }

  return { importedSubmissions, skippedDuplicates, newProblems };
}

export function upsertPlatformConnectionInDraft(draft, connectionInput = {}) {
  if (!draft) return null;
  if (!Array.isArray(draft.platformConnections)) draft.platformConnections = [];
  const next = createPlatformConnection(connectionInput);
  const idx = draft.platformConnections.findIndex((c) => c.provider === next.provider || c.id === next.id);
  if (idx >= 0) {
    draft.platformConnections[idx] = { ...draft.platformConnections[idx], ...next };
    return draft.platformConnections[idx];
  }
  draft.platformConnections.push(next);
  return next;
}
