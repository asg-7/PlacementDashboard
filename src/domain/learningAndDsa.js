import {
  createDSAAttempt,
  createDSAProblem,
  createLearningItem,
  createPlaylist,
  createPlaylistVideo,
  createResourceProgress,
  createStableId,
  getStrongerDsaMastery,
  getStrongerVideoStatus,
  normalizeUrlKey
} from './canonicalModel.js';
import { SQL_TOPICS } from '../data/sqlPatterns.js';
import { SUBJECT_DEFAULT_RESOURCE_IDS } from '../data/learningResources.js';

export { SQL_TOPICS };

export const LEARNING_SUBJECTS = [
  'Python fundamentals',
  'C fundamentals',
  'DSA',
  'SQL',
  'DBMS',
  'OOP',
  'Operating Systems',
  'Computer Networks',
  'Backend & APIs',
  'System Design fundamentals',
  'Data Engineering',
  'Data Analytics & BI',
  'Applied ML',
  'Cloud fundamentals',
  'DevOps fundamentals',
  'Technical Communication',
  'Web Development',
  'AI/ML Engineering'
];

export const LEARNING_LEVELS = ['Beginner', 'Intermediate', 'Interview Prep'];
export const LEARNING_STATUSES = ['Not started', 'In progress', 'Completed', 'Needs revision'];

export const DSA_PATTERNS = [
  'Arrays & Hashing',
  'Two Pointers',
  'Sliding Window',
  'Stack',
  'Binary Search',
  'Linked List',
  'Trees',
  'Tries',
  'Heap/Priority Queue',
  'Backtracking',
  'Graphs',
  'Dynamic Programming',
  'Greedy',
  'Bit Manipulation'
];

export const DEFAULT_REVISION_INTERVALS = [1, 3, 7, 14];

const STARTER_ROADMAP_BLUEPRINTS = [
  {
    topic: 'Variables, loops, functions, lists, dicts & sets',
    category: 'Python fundamentals',
    level: 'Beginner',
    prerequisites: 'None (start here)',
    plannedMinutes: 180,
    nextAction: 'Solve 10 HackerRank Python basics exercises'
  },
  {
    topic: 'Pointers, arrays, strings, structs & memory allocation',
    category: 'C fundamentals',
    level: 'Beginner',
    prerequisites: 'None',
    plannedMinutes: 180,
    nextAction: 'Implement array/string utilities cleanly in C'
  },
  {
    topic: 'Time/space complexity & core linear patterns',
    category: 'DSA',
    level: 'Beginner',
    prerequisites: 'Python fundamentals or C fundamentals',
    plannedMinutes: 240,
    nextAction: 'Track 5 Arrays & Hashing problems independently'
  },
  {
    topic: 'SELECT, JOINs, GROUP BY, CTEs & Window Functions',
    category: 'SQL',
    level: 'Beginner',
    prerequisites: 'None',
    plannedMinutes: 240,
    nextAction: 'Write 10 aggregation and window-function queries'
  },
  {
    topic: 'Normalization (1NF–BCNF), indexing, B+ trees & ACID transactions',
    category: 'DBMS',
    level: 'Intermediate',
    prerequisites: 'SQL basics',
    plannedMinutes: 180,
    nextAction: 'Explain clustered vs non-clustered indexes in notes'
  },
  {
    topic: 'Encapsulation, inheritance, polymorphism & SOLID principles',
    category: 'OOP',
    level: 'Beginner',
    prerequisites: 'Python fundamentals',
    plannedMinutes: 120,
    nextAction: 'Refactor one script cleanly using classes and unit tests'
  },
  {
    topic: 'Processes vs threads, scheduling, deadlocks & virtual memory',
    category: 'Operating Systems',
    level: 'Interview Prep',
    prerequisites: 'C fundamentals helpful',
    plannedMinutes: 150,
    nextAction: 'Review CPU scheduling & semaphore interview questions'
  },
  {
    topic: 'HTTP/HTTPS, TCP vs UDP, DNS, TLS & OSI/TCP-IP layers',
    category: 'Computer Networks',
    level: 'Interview Prep',
    prerequisites: 'None',
    plannedMinutes: 120,
    nextAction: 'Trace what happens when opening an HTTPS URL'
  },
  {
    topic: 'REST API design, status codes, validation & JWT/session auth',
    category: 'Backend & APIs',
    level: 'Intermediate',
    prerequisites: 'Python fundamentals, Computer Networks basics',
    plannedMinutes: 180,
    nextAction: 'Build and test a CRUD REST endpoint with validation'
  },
  {
    topic: 'Caching, load balancing, queues, sharding & rate limiting basics',
    category: 'System Design fundamentals',
    level: 'Interview Prep',
    prerequisites: 'Backend & APIs, DBMS',
    plannedMinutes: 150,
    nextAction: 'Diagram a simple URL shortener end-to-end'
  },
  {
    topic: 'ETL/ELT pipelines, schema modelling, Pandas & data quality checks',
    category: 'Data Engineering',
    level: 'Intermediate',
    prerequisites: 'Python fundamentals, SQL',
    plannedMinutes: 240,
    nextAction: 'Build a small idempotent CSV-to-SQLite ETL check'
  },
  {
    topic: 'KPI definitions, cohort/funnel analysis & dashboard storytelling',
    category: 'Data Analytics & BI',
    level: 'Beginner',
    prerequisites: 'SQL',
    plannedMinutes: 150,
    nextAction: 'Document 3 business metrics with SQL definitions'
  },
  {
    topic: 'Train/val/test split, leakage prevention, precision/recall & baseline models',
    category: 'Applied ML',
    level: 'Intermediate',
    prerequisites: 'Python fundamentals, Data Analytics & BI',
    plannedMinutes: 240,
    nextAction: 'Audit an existing ML project for leakage & metric honesty'
  },
  {
    topic: 'IAM, S3/object storage, serverless compute & billing guardrails',
    category: 'Cloud fundamentals',
    level: 'Beginner',
    prerequisites: 'Linux/CLI basics',
    plannedMinutes: 120,
    nextAction: 'Verify free-tier billing alerts before running cloud labs'
  },
  {
    topic: 'Git branching, Dockerfiles, environment variables & GitHub Actions CI',
    category: 'DevOps fundamentals',
    level: 'Intermediate',
    prerequisites: 'Backend & APIs',
    plannedMinutes: 150,
    nextAction: 'Add a lint + unit test CI check workflow'
  },
  {
    topic: 'STAR project walkthroughs & thinking aloud while coding',
    category: 'Technical Communication',
    level: 'Interview Prep',
    prerequisites: 'At least 1 documented project',
    plannedMinutes: 90,
    nextAction: 'Draft a 90-second architecture pitch for top project'
  },
  {
    topic: 'HTML, CSS, JavaScript, React & Full-Stack Web Apps',
    category: 'Web Development',
    level: 'Beginner',
    prerequisites: 'None',
    plannedMinutes: 300,
    nextAction: 'Follow CodeWithHarry (HTML/CSS/JS) then Hitesh Choudhary (React/Backend)'
  },
  {
    topic: 'AI/ML Engineering workflows, evaluation & model deployment',
    category: 'AI/ML Engineering',
    level: 'Intermediate',
    prerequisites: 'Python fundamentals, Applied ML',
    plannedMinutes: 240,
    nextAction: 'Import your saved Padho with Pratyush playlist and tick videos'
  }
];

export function mapTopicKeyToSubject(topicKey = '') {
  const key = String(topicKey || '').trim().toLowerCase();
  if (!key) return '';
  if (key.includes('python')) return 'Python fundamentals';
  if (key === 'c' || key.includes('c fundamental')) return 'C fundamentals';
  if (key.includes('sql')) return 'SQL';
  if (key.includes('dbms')) return 'DBMS';
  if (key.includes('oop')) return 'OOP';
  if (key.includes('core cs') || key.includes('os') || key.includes('operating')) return 'Operating Systems';
  if (key.includes('network')) return 'Computer Networks';
  if (key.includes('backend') || key.includes('api')) return 'Backend & APIs';
  if (key.includes('system design')) return 'System Design fundamentals';
  if (key.includes('data engineering') || key.includes('etl')) return 'Data Engineering';
  if (key.includes('analytics') || key.includes('bi')) return 'Data Analytics & BI';
  if (key.includes('ml') || key.includes('ai')) return 'Applied ML';
  if (key.includes('cloud')) return 'Cloud fundamentals';
  if (key.includes('devops') || key.includes('docker') || key.includes('testing')) return 'DevOps fundamentals';
  if (key.includes('communicat')) return 'Technical Communication';
  if (key.includes('web') || key.includes('html') || key.includes('css') || key.includes('react') || key.includes('javascript')) return 'Web Development';
  if (key.includes('ai/ml') || key.includes('genai') || key.includes('llm')) return 'AI/ML Engineering';
  if (key.includes('dsa')) return 'DSA';
  return '';
}

export function normalizeSqlTopicName(topic = '') {
  const raw = String(topic || '').trim();
  if (!raw) return 'Query foundations';
  const lower = raw.toLowerCase();
  const exact = SQL_TOPICS.find((t) => t.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes('window') || lower.includes('rank') || lower.includes('lag') || lower.includes('lead')) return 'Window functions';
  if (lower.includes('cte') || lower.includes('with') || lower.includes('recursive')) return 'CTEs';
  if (lower.includes('subquer') || lower.includes('exists')) return 'Subqueries';
  if (lower.includes('join')) return 'Joins';
  if (lower.includes('agg') || lower.includes('group') || lower.includes('having')) return 'Aggregation';
  if (lower.includes('filter') || lower.includes('case') || lower.includes('null')) return 'Filtering & logic';
  if (lower.includes('set') || lower.includes('union') || lower.includes('intersect') || lower.includes('except')) return 'Set operations';
  if (lower.includes('date') || lower.includes('string')) return 'Date & string operations';
  if (lower.includes('analysis') || lower.includes('cohort') || lower.includes('funnel') || lower.includes('island') || lower.includes('dedup') || lower.includes('top-n')) return 'Data analysis patterns';
  if (lower.includes('advanced') || lower.includes('pivot') || lower.includes('hierarch')) return 'Advanced querying';
  if (lower.includes('quality') || lower.includes('index') || lower.includes('plan') || lower.includes('transaction')) return 'Query quality';
  return 'Query foundations';
}

export function buildStarterRoadmapItems() {
  return STARTER_ROADMAP_BLUEPRINTS.map((bp) =>
    createLearningItem({
      id: createStableId('learn', `starter|${bp.category}|${bp.topic}`),
      topic: bp.topic,
      category: bp.category,
      level: bp.level,
      status: 'Not started',
      plannedMinutes: bp.plannedMinutes,
      actualMinutes: 0,
      resourceIds: SUBJECT_DEFAULT_RESOURCE_IDS[bp.category] || [],
      notes: `Prerequisites: ${bp.prerequisites}`,
      nextAction: bp.nextAction
    })
  );
}

export function mergeStarterRoadmapInDraft(draft) {
  if (!draft) return 0;
  if (!Array.isArray(draft.learningItems)) draft.learningItems = [];
  const existingById = new Map(draft.learningItems.map((i) => [i.id, i]));
  const existingByKey = new Map(
    draft.learningItems.map((i) => [`${String(i.category || '').toLowerCase()}::${String(i.topic || '').toLowerCase()}`, i])
  );
  let added = 0;
  for (const item of buildStarterRoadmapItems()) {
    const key = `${item.category.toLowerCase()}::${item.topic.toLowerCase()}`;
    const existing = existingById.get(item.id) || existingByKey.get(key);
    if (!existing) {
      draft.learningItems.push(item);
      added += 1;
    } else if (Array.isArray(item.resourceIds) && item.resourceIds.length > 0) {
      // Non-destructively attach missing resourceIds without touching user notes, status, or minutes
      const prevIds = new Set(existing.resourceIds || []);
      for (const rid of item.resourceIds) prevIds.add(rid);
      existing.resourceIds = [...prevIds];
    }
  }
  return added;
}

export function normalizePatternName(pattern = '') {
  const raw = String(pattern || '').trim();
  if (!raw) return 'Arrays & Hashing';
  const lower = raw.toLowerCase();
  if (lower.includes('heap') || lower.includes('priority')) return 'Heap/Priority Queue';
  const matched = DSA_PATTERNS.find((p) => p.toLowerCase() === lower);
  if (matched) return matched;
  if (lower.includes('array') || lower.includes('hash')) return 'Arrays & Hashing';
  if (lower.includes('two pointer')) return 'Two Pointers';
  if (lower.includes('sliding')) return 'Sliding Window';
  if (lower.includes('stack')) return 'Stack';
  if (lower.includes('binary search')) return 'Binary Search';
  if (lower.includes('linked')) return 'Linked List';
  if (lower.includes('trie')) return 'Tries';
  if (lower.includes('tree')) return 'Trees';
  if (lower.includes('backtrack')) return 'Backtracking';
  if (lower.includes('graph') || lower.includes('bfs') || lower.includes('dfs')) return 'Graphs';
  if (lower.includes('dp') || lower.includes('dynamic')) return 'Dynamic Programming';
  if (lower.includes('greedy')) return 'Greedy';
  if (lower.includes('bit')) return 'Bit Manipulation';
  return 'Arrays & Hashing';
}

export function normalizeSolveType(solveType = '') {
  const s = String(solveType || '').trim().toLowerCase();
  if (s === 'independent' || s === 'independent_solve' || s === 'no_help') return 'independent';
  if (s === 'viewed_solution' || s === 'viewed solution' || s === 'solution') return 'viewed_solution';
  if (s === 'imported_unconfirmed' || s === 'unknown') return 'imported_unconfirmed';
  return 'hint_used';
}

export function parseRevisionIntervals(input) {
  if (Array.isArray(input)) {
    const valid = input.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 1);
    return valid.length > 0 ? valid : [...DEFAULT_REVISION_INTERVALS];
  }
  const parsed = String(input || '')
    .split(/[,\s]+/)
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n >= 1);
  return parsed.length > 0 ? parsed : [...DEFAULT_REVISION_INTERVALS];
}

export function addDaysToIsoDate(isoDate, days = 1) {
  const base = isoDate ? new Date(`${String(isoDate).slice(0, 10)}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + Math.max(1, Math.round(Number(days) || 1)));
  return base.toISOString().slice(0, 10);
}

export function computeNextRevisionDate(attemptDateIso, revisionStage = 0, intervals = DEFAULT_REVISION_INTERVALS) {
  const normalizedIntervals = parseRevisionIntervals(intervals);
  const idx = Math.min(Math.max(0, Number(revisionStage) || 0), normalizedIntervals.length - 1);
  return addDaysToIsoDate(attemptDateIso, normalizedIntervals[idx]);
}

function findMatchingDsaProblem(problems = [], payload = {}) {
  const cid = payload.canonicalProblemId || payload.problemId || payload.id;
  if (cid) {
    const byId = problems.find((p) => p.canonicalProblemId === cid || p.id === cid);
    if (byId) return byId;
  }
  const pPlatform = String(payload.platform || '').trim().toLowerCase();
  const pPid = String(payload.platformId || '').trim().toLowerCase();
  if (pPlatform && pPid) {
    const byPlatId = problems.find(
      (p) =>
        String(p.platform || '').trim().toLowerCase() === pPlatform &&
        String(p.platformId || '').trim().toLowerCase() === pPid
    );
    if (byPlatId) return byPlatId;
  }
  const urlKey = normalizeUrlKey(payload.url);
  if (urlKey) {
    const byUrl = problems.find((p) => normalizeUrlKey(p.url) === urlKey);
    if (byUrl) return byUrl;
  }
  const titleKey = String(payload.title || '').trim().toLowerCase();
  if (titleKey) {
    const byTitle = problems.find(
      (p) =>
        String(p.title || '').trim().toLowerCase() === titleKey ||
        (p.aliases || []).some((al) => String(al || '').trim().toLowerCase() === titleKey)
    );
    if (byTitle) return byTitle;
  }
  return null;
}

/**
 * Logs a canonical DSA solve/practice attempt cleanly:
 * - Always appends a new DSAAttempt record (never erases earlier attempts)
 * - Distinguishes independent vs hint_used vs viewed_solution
 * - Never downgrades a previously solved problem back to unsolved
 */
export function logDsaAttemptInDraft(draft, payload = {}) {
  if (!draft) return null;
  if (!Array.isArray(draft.dsaProblems)) draft.dsaProblems = [];
  if (!Array.isArray(draft.dsaAttempts)) draft.dsaAttempts = [];

  const nowIso = payload.nowIso || new Date().toISOString();
  const todayIso = payload.date || nowIso.slice(0, 10);
  const domain = payload.domain === 'sql' ? 'sql' : 'dsa';
  const solveType = normalizeSolveType(payload.solveType);
  const intervals = parseRevisionIntervals(
    payload.revisionIntervalsDays || draft.userPreferences?.revisionIntervalsDays
  );

  let problem = findMatchingDsaProblem(draft.dsaProblems, payload);
  const normalizedPrimary =
    domain === 'sql'
      ? normalizeSqlTopicName(payload.primaryPattern || payload.topic)
      : normalizePatternName(payload.primaryPattern);
  const normalizedSecondary = Array.isArray(payload.secondaryPatterns)
    ? payload.secondaryPatterns
        .map((p) => (domain === 'sql' ? normalizeSqlTopicName(p) : normalizePatternName(p)))
        .filter((x) => x !== normalizedPrimary)
    : [];

  if (!problem) {
    problem = createDSAProblem({
      id: payload.id || payload.canonicalProblemId,
      canonicalProblemId: payload.canonicalProblemId || payload.id,
      domain,
      platform: payload.platform || (domain === 'sql' ? 'LeetCode SQL' : 'LeetCode'),
      platformId: payload.platformId || '',
      platformIds: payload.platformIds || (payload.platform && payload.platformId ? { [payload.platform]: payload.platformId } : {}),
      platformUrls: payload.platformUrls || (payload.platform && payload.url ? { [payload.platform]: payload.url } : {}),
      title: String(payload.title || '').trim() || 'Untitled Problem',
      aliases: Array.isArray(payload.aliases) ? payload.aliases : [],
      url: payload.url || '',
      difficulty: payload.difficulty || 'Medium',
      topic: payload.topic || '',
      primaryPattern: normalizedPrimary,
      secondaryPatterns: normalizedSecondary,
      technique: payload.technique || '',
      dialect: payload.dialect || '',
      language: payload.language || (domain === 'sql' ? 'SQL' : 'Python'),
      masteryState: 'not_started',
      platformAccepted: Boolean(payload.accepted),
      attemptCount: 0,
      firstAttemptAt: null,
      lastAttemptAt: null,
      solvedAt: null,
      independentSolved: false,
      complexityTime: payload.complexityTime || '',
      complexitySpace: payload.complexitySpace || '',
      latestRuntimeMs: payload.runtimeMs ?? null,
      latestMemoryBytes: payload.memoryBytes ?? null,
      runtimePercentile: payload.runtimePercentile ?? null,
      memoryPercentile: payload.memoryPercentile ?? null,
      lastSyncedAt: payload.lastSyncedAt || null,
      dataSource: payload.dataSource || 'manual',
      queryText: payload.queryText || '',
      mistakeNotes: payload.mistakeNotes || '',
      nextRevisionDate: null,
      revisionStage: 0
    });
    draft.dsaProblems.push(problem);
  } else {
    if (payload.title && !problem.title) problem.title = String(payload.title).trim();
    if (payload.url && !problem.url) problem.url = payload.url;
    if (payload.language) problem.language = payload.language;
    if (payload.dialect) problem.dialect = payload.dialect;
    if (payload.technique && !problem.technique) problem.technique = payload.technique;
    if (payload.topic && !problem.topic) problem.topic = payload.topic;
    if (payload.accepted) problem.platformAccepted = true;
    if (payload.runtimeMs !== undefined && payload.runtimeMs !== null) problem.latestRuntimeMs = payload.runtimeMs;
    if (payload.memoryBytes !== undefined && payload.memoryBytes !== null) problem.latestMemoryBytes = payload.memoryBytes;
    if (payload.runtimePercentile !== undefined && payload.runtimePercentile !== null) {
      problem.runtimePercentile = payload.runtimePercentile;
    }
    if (payload.memoryPercentile !== undefined && payload.memoryPercentile !== null) {
      problem.memoryPercentile = payload.memoryPercentile;
    }
    if (payload.queryText) problem.queryText = payload.queryText;
    if (payload.complexityTime) problem.complexityTime = payload.complexityTime;
    if (payload.complexitySpace) problem.complexitySpace = payload.complexitySpace;
    if (payload.mistakeNotes) {
      problem.mistakeNotes = problem.mistakeNotes
        ? `${problem.mistakeNotes}\n${payload.mistakeNotes}`
        : payload.mistakeNotes;
    }
  }

  const attemptId =
    payload.attemptId ||
    createStableId(
      'dsaa',
      `${problem.canonicalProblemId}|${nowIso}|${draft.dsaAttempts.length + 1}`
    );

  const attempt = createDSAAttempt({
    id: attemptId,
    problemId: problem.id,
    canonicalProblemId: problem.canonicalProblemId,
    domain: problem.domain || domain,
    provider: payload.provider || payload.platform || 'manual',
    externalSubmissionId: payload.externalSubmissionId || null,
    date: todayIso,
    attemptedAt: nowIso,
    language: payload.language || problem.language || (domain === 'sql' ? 'SQL' : 'Python'),
    dialect: payload.dialect || problem.dialect || '',
    solveType,
    verdict: payload.verdict || '',
    accepted: payload.accepted ?? (solveType === 'independent'),
    runtimeMs: payload.runtimeMs ?? null,
    memoryBytes: payload.memoryBytes ?? null,
    runtimePercentile: payload.runtimePercentile ?? null,
    memoryPercentile: payload.memoryPercentile ?? null,
    queryText: payload.queryText || '',
    durationMinutes: Number(payload.durationMinutes) || 0,
    complexityTime: payload.complexityTime || problem.complexityTime || '',
    complexitySpace: payload.complexitySpace || problem.complexitySpace || '',
    notes: payload.notes || payload.mistakeNotes || ''
  });
  draft.dsaAttempts.push(attempt);

  problem.attemptCount = (Number(problem.attemptCount) || 0) + 1;
  problem.firstAttemptAt = problem.firstAttemptAt || todayIso;
  problem.lastAttemptAt = todayIso;

  if (solveType === 'independent') {
    problem.independentSolved = true;
    problem.solvedAt = problem.solvedAt || todayIso;
    const candidateMastery = problem.attemptCount >= 2 ? 'interview_ready' : 'solved_independent';
    problem.masteryState = getStrongerDsaMastery(problem.masteryState, candidateMastery);
  } else {
    // Viewed solution or hint never counts as independent and never downgrades previously solved history
    const candidateMastery = problem.independentSolved ? problem.masteryState : 'solved_assisted';
    problem.masteryState = getStrongerDsaMastery(problem.masteryState, candidateMastery);
  }

  const nextStage = payload.advanceRevisionStage
    ? Math.min((Number(problem.revisionStage) || 0) + 1, intervals.length - 1)
    : Number(problem.revisionStage) || 0;
  problem.revisionStage = nextStage;
  problem.nextRevisionDate =
    payload.nextRevisionDate || computeNextRevisionDate(todayIso, nextStage, intervals);

  return { problem, attempt };
}

export function completeRevisionInDraft(draft, problemId, payload = {}) {
  return logDsaAttemptInDraft(draft, {
    ...payload,
    problemId,
    canonicalProblemId: problemId,
    advanceRevisionStage: true
  });
}

export function rescheduleRevisionInDraft(draft, problemId, newDateIso, note = '') {
  if (!draft || !Array.isArray(draft.dsaProblems)) return null;
  const problem = draft.dsaProblems.find(
    (p) => p.id === problemId || p.canonicalProblemId === problemId
  );
  if (!problem) return null;
  problem.nextRevisionDate = newDateIso;
  if (note) {
    problem.mistakeNotes = problem.mistakeNotes
      ? `${problem.mistakeNotes}\nRescheduled (${newDateIso}): ${note}`
      : `Rescheduled (${newDateIso}): ${note}`;
  }
  return problem;
}

export function getRevisionQueue(dsaProblems = [], todayIso = new Date().toISOString().slice(0, 10)) {
  const withDates = (dsaProblems || []).filter((p) => Boolean(p.nextRevisionDate));
  const overdue = withDates
    .filter((p) => p.nextRevisionDate < todayIso)
    .sort((a, b) => a.nextRevisionDate.localeCompare(b.nextRevisionDate));
  const dueToday = withDates
    .filter((p) => p.nextRevisionDate === todayIso)
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  const upcoming = withDates
    .filter((p) => p.nextRevisionDate > todayIso)
    .sort((a, b) => a.nextRevisionDate.localeCompare(b.nextRevisionDate));
  return {
    overdue,
    dueToday,
    dueOrOverdue: [...overdue, ...dueToday],
    upcoming
  };
}

/**
 * Computes transparent 14-pattern health strictly per Unit 08 criteria:
 * Weak ONLY when (attempted >= 2 && independentRate < 50%) OR (overdueRevisions >= 2).
 * Viewed solution NEVER counts as independent.
 */
export function computePatternHealthMap(
  dsaProblems = [],
  dsaAttempts = [],
  {
    todayIso = new Date().toISOString().slice(0, 10),
    patternOverrides = {},
    domain = 'dsa',
    weakThresholdPct = 50
  } = {}
) {
  const targetDomain = domain === 'sql' ? 'sql' : 'dsa';
  const patternList = targetDomain === 'sql' ? SQL_TOPICS : DSA_PATTERNS;
  const normalizePat = targetDomain === 'sql' ? normalizeSqlTopicName : normalizePatternName;
  const weakThresholdRatio = Math.max(10, Math.min(90, Number(weakThresholdPct) || 50)) / 100;

  const domainProblems = (dsaProblems || []).filter((p) => (p.domain || 'dsa') === targetDomain);
  const attemptsByProblem = new Map();
  for (const att of dsaAttempts || []) {
    const pid = att.canonicalProblemId || att.problemId;
    if (!pid) continue;
    if (!attemptsByProblem.has(pid)) attemptsByProblem.set(pid, []);
    attemptsByProblem.get(pid).push(att);
  }

  const patternStats = patternList.map((patternName) => {
    const seenIds = new Set();
    const mapped = [];
    for (const p of domainProblems) {
      const pid = p.canonicalProblemId || p.id;
      if (!pid || seenIds.has(pid)) continue;
      const pPatterns = [
        normalizePat(p.primaryPattern),
        ...(p.secondaryPatterns || []).map(normalizePat)
      ];
      if (pPatterns.includes(patternName)) {
        seenIds.add(pid);
        mapped.push(p);
      }
    }

    let solvedIndependently = 0;
    let solvedAssisted = 0;
    let viewedSolutionCount = 0;
    let unsolved = 0;
    let attemptedCount = 0;
    let overdueRevisions = 0;
    let dueTodayRevisions = 0;
    let lastPracticedDate = null;

    for (const p of mapped) {
      const pid = p.canonicalProblemId || p.id;
      const pAttempts = attemptsByProblem.get(pid) || [];
      const hasAttempts = (Number(p.attemptCount) || 0) > 0 || pAttempts.length > 0;
      const isIndependent = Boolean(
        p.independentSolved ||
          p.masteryState === 'solved_independent' ||
          p.masteryState === 'interview_ready' ||
          pAttempts.some((a) => a.solveType === 'independent')
      );

      if (!hasAttempts) {
        unsolved += 1;
      } else {
        attemptedCount += 1;
        if (isIndependent) {
          solvedIndependently += 1;
        } else {
          solvedAssisted += 1;
          if (pAttempts.some((a) => a.solveType === 'viewed_solution')) {
            viewedSolutionCount += 1;
          }
        }
      }

      if (p.nextRevisionDate) {
        if (p.nextRevisionDate < todayIso) overdueRevisions += 1;
        else if (p.nextRevisionDate === todayIso) dueTodayRevisions += 1;
      }

      if (p.lastAttemptAt && (!lastPracticedDate || p.lastAttemptAt > lastPracticedDate)) {
        lastPracticedDate = p.lastAttemptAt;
      }
    }

    const independentRate = attemptedCount > 0 ? solvedIndependently / attemptedCount : null;
    const independentPct = independentRate !== null ? Math.round(independentRate * 100) : null;

    let computedHealth = 'Not started';
    let reason = '0 problems attempted';

    if (overdueRevisions >= 2) {
      computedHealth = 'Weak';
      reason = `${overdueRevisions} overdue revisions (>= 2 threshold)`;
    } else if (attemptedCount >= 2 && independentRate < weakThresholdRatio) {
      computedHealth = 'Weak';
      reason = `${solvedIndependently}/${attemptedCount} independent (${independentPct}%) is below ${Math.round(weakThresholdRatio * 100)}% with >= 2 attempted`;
    } else if (attemptedCount === 0) {
      computedHealth = 'Not started';
      reason = '0 problems attempted yet';
    } else if (attemptedCount < 2) {
      computedHealth = 'Insufficient data';
      reason = `${attemptedCount} attempted problem (< 2 required before marking Weak)`;
    } else if (attemptedCount >= 5 && independentRate >= 0.8) {
      computedHealth = 'Strong';
      reason = `${solvedIndependently}/${attemptedCount} independent (${independentPct}% >= 80%)`;
    } else {
      computedHealth = 'Developing';
      reason = `${solvedIndependently}/${attemptedCount} independent (${independentPct}% >= ${Math.round(weakThresholdRatio * 100)}%)`;
    }

    const manualOverride = patternOverrides?.[patternName] || null;
    return {
      pattern: patternName,
      totalTracked: mapped.length,
      attemptedCount,
      solvedIndependently,
      solvedAssisted,
      viewedSolutionCount,
      unsolved,
      overdueRevisions,
      dueTodayRevisions,
      lastPracticedDate,
      independentRate,
      independentPct,
      computedHealth,
      health: manualOverride || computedHealth,
      manualOverride,
      reason
    };
  });

  // Overall unique problem summary (never double-counts problems mapped to multiple patterns)
  const uniqueProblems = new Map();
  for (const p of domainProblems) {
    const pid = p.canonicalProblemId || p.id;
    if (pid && !uniqueProblems.has(pid)) uniqueProblems.set(pid, p);
  }
  const uniqueList = [...uniqueProblems.values()];
  const uniqueAttempted = uniqueList.filter(
    (p) => (Number(p.attemptCount) || 0) > 0 || (attemptsByProblem.get(p.canonicalProblemId || p.id) || []).length > 0
  ).length;
  const uniqueIndependentSolved = uniqueList.filter(
    (p) =>
      p.independentSolved ||
      p.masteryState === 'solved_independent' ||
      p.masteryState === 'interview_ready' ||
      (attemptsByProblem.get(p.canonicalProblemId || p.id) || []).some((a) => a.solveType === 'independent')
  ).length;

  return {
    domain: targetDomain,
    patterns: patternStats,
    weakCount: patternStats.filter((s) => s.health === 'Weak').length,
    totals: {
      uniqueProblems: uniqueList.length,
      uniqueAttempted,
      uniqueIndependentSolved
    }
  };
}

export function computeSqlHealthMap(dsaProblems = [], dsaAttempts = [], options = {}) {
  return computePatternHealthMap(dsaProblems, dsaAttempts, { ...options, domain: 'sql' });
}

/**
 * Evidence-based per-problem recommendation generator (Unit D).
 * Cites underlying attempts and never fabricates averages or percentiles.
 */
export function evaluateProblemIntelligence(problem, attempts = [], patternStats = null) {
  if (!problem) return [];
  const recs = [];
  const probAttempts = (attempts || []).filter(
    (a) => a.canonicalProblemId === problem.canonicalProblemId || a.problemId === problem.id
  );
  const indepAttempts = probAttempts.filter((a) => a.solveType === 'independent');
  const wrongOrFailed = probAttempts.filter(
    (a) => a.accepted === false || (a.verdict && a.verdict !== 'OK' && a.verdict !== 'Accepted')
  );

  if (problem.runtimePercentile !== null && problem.runtimePercentile !== undefined && problem.runtimePercentile < 50 && problem.platformAccepted) {
    recs.push({
      id: 'rec-runtime-below-median',
      tone: 'warn',
      message: `Accepted, but runtime percentile (${problem.runtimePercentile}%) is below the platform's reported median. Revisit asymptotic complexity and bottleneck operations.`,
      evidence: `Source runtime percentile: ${problem.runtimePercentile}%`
    });
  }

  if (indepAttempts.length >= 2 && problem.masteryState !== 'interview_ready') {
    recs.push({
      id: 'rec-ready-mastery',
      tone: 'success',
      message: `Accepted independently ${indepAttempts.length} times (${indepAttempts.map((a) => a.date).join(', ')}); ready to confirm as interview_ready after spaced delay.`,
      evidence: `${indepAttempts.length} independent attempts`
    });
  } else if (problem.platformAccepted && !problem.independentSolved) {
    recs.push({
      id: 'rec-reattempt-independent',
      tone: 'info',
      message: 'Accepted only with assistance or via platform import without confirmed independence; schedule a fresh independent reattempt without hints.',
      evidence: `${probAttempts.length} logged attempt(s), 0 confirmed independent`
    });
  }

  if (wrongOrFailed.length >= 3) {
    recs.push({
      id: 'rec-repeated-wa',
      tone: 'warn',
      message: `${wrongOrFailed.length} non-accepted attempts logged; review the core invariant and write down the missed edge case in mistake notes.`,
      evidence: wrongOrFailed.slice(-3).map((a) => `${a.date}: ${a.verdict || 'Failed'}`).join('; ')
    });
  }

  if (patternStats && patternStats.attemptedCount >= 3 && patternStats.solvedIndependently < 2) {
    recs.push({
      id: 'rec-pattern-gap',
      tone: 'warn',
      message: `Pattern "${patternStats.pattern}" has ${patternStats.totalTracked} tracked problem(s) (${patternStats.attemptedCount} attempted) with only ${patternStats.solvedIndependently} independent solve(s); prioritise 2 new problems in this pattern.`,
      evidence: `${patternStats.solvedIndependently}/${patternStats.attemptedCount} independent`
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec-baseline',
      tone: 'neutral',
      message: probAttempts.length === 0
        ? 'No attempts logged yet. Attempt independently first, then record complexity and edge-case notes.'
        : `Tracked ${probAttempts.length} attempt(s). Keep following your spaced-repetition queue (${problem.nextRevisionDate || 'unscheduled'}).`,
      evidence: `${probAttempts.length} attempt(s)`
    });
  }

  return recs;
}

/**
 * Non-destructively merges a list of curated DSA problems into draft.dsaProblems.
 * Never reverts an already-solved or attempted problem back to unsolved.
 */
export function mergeDsaProblemsNonDestructiveInDraft(draft, incomingProblems = []) {
  if (!draft) return { added: 0, preserved: 0 };
  if (!Array.isArray(draft.dsaProblems)) draft.dsaProblems = [];

  let added = 0;
  let preserved = 0;
  for (const raw of incomingProblems || []) {
    const normalized = createDSAProblem({
      ...raw,
      primaryPattern: normalizePatternName(raw.primaryPattern || raw.pattern),
      secondaryPatterns: (raw.secondaryPatterns || []).map(normalizePatternName)
    });
    const existing = findMatchingDsaProblem(draft.dsaProblems, normalized);
    if (!existing) {
      draft.dsaProblems.push(normalized);
      added += 1;
    } else {
      existing.masteryState = getStrongerDsaMastery(existing.masteryState, normalized.masteryState);
      existing.independentSolved = Boolean(existing.independentSolved || normalized.independentSolved);
      existing.solvedAt = existing.solvedAt || normalized.solvedAt || null;
      existing.attemptCount = Math.max(Number(existing.attemptCount) || 0, Number(normalized.attemptCount) || 0);
      if (!existing.url && normalized.url) existing.url = normalized.url;
      preserved += 1;
    }
  }
  return { added, preserved };
}

/**
 * Imports or re-syncs public playlist metadata non-destructively:
 * - Deduplicates incoming videoId entries
 * - Preserves completed / in_progress / watchedDate / notes on existing videos
 * - Appends new videos as not_started
 * - Marks removed videos unavailable without deleting history
 */
export function upsertPlaylistAndMergeVideosInDraft(
  draft,
  {
    playlistMeta = {},
    videos = [],
    syncStatus = 'synced',
    sourceError = null,
    nowIso = new Date().toISOString()
  } = {}
) {
  if (!draft) return null;
  if (!Array.isArray(draft.playlists)) draft.playlists = [];
  if (!Array.isArray(draft.playlistVideos)) draft.playlistVideos = [];

  const normPlUrl = normalizeUrlKey(playlistMeta.url);
  let playlist = draft.playlists.find(
    (p) =>
      (playlistMeta.id && p.id === playlistMeta.id) ||
      (normPlUrl && normalizeUrlKey(p.url) === normPlUrl)
  );

  // Deduplicate incoming videos by videoId (or normalized url + title)
  const dedupedIncoming = [];
  const seenKeys = new Set();
  for (const v of videos || []) {
    const key = v.videoId || normalizeUrlKey(v.url) || `${String(v.title || '').toLowerCase()}::${v.position ?? ''}`;
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    dedupedIncoming.push(v);
  }

  if (!playlist) {
    playlist = createPlaylist({
      id: playlistMeta.id,
      url: playlistMeta.url || '',
      title: playlistMeta.title || 'Untitled Playlist',
      channel: playlistMeta.channel || '',
      videoCount: Number(playlistMeta.videoCount) || dedupedIncoming.length,
      lastSyncedAt: syncStatus === 'synced' ? nowIso : null,
      syncStatus,
      sourceError
    });
    draft.playlists.push(playlist);
  } else {
    if (playlistMeta.title) playlist.title = playlistMeta.title;
    if (playlistMeta.channel) playlist.channel = playlistMeta.channel;
    playlist.videoCount = Number(playlistMeta.videoCount) || Math.max(playlist.videoCount || 0, dedupedIncoming.length);
    playlist.syncStatus = syncStatus;
    playlist.sourceError = sourceError;
    if (syncStatus === 'synced') playlist.lastSyncedAt = nowIso;
  }

  const existingForPl = draft.playlistVideos.filter((v) => v.playlistId === playlist.id);
  const incomingIdSet = new Set();

  dedupedIncoming.forEach((inc, idx) => {
    const incVideoId = inc.videoId || '';
    const incUrlKey = normalizeUrlKey(inc.url);
    if (incVideoId) incomingIdSet.add(incVideoId);

    const existing = existingForPl.find(
      (ev) =>
        (incVideoId && ev.videoId === incVideoId) ||
        (incUrlKey && normalizeUrlKey(ev.url) === incUrlKey)
    );

    if (existing) {
      existing.title = inc.title || existing.title;
      existing.position = Number(inc.position ?? idx);
      existing.duration = inc.duration || existing.duration;
      existing.thumbnailUrl = inc.thumbnailUrl || existing.thumbnailUrl;
      existing.url = inc.url || existing.url;
      existing.unavailable = Boolean(inc.unavailable);
      // Never revert user-owned completion/status/notes/watchedDate
      const stronger = getStrongerVideoStatus(existing.status, inc.status || 'not_started');
      const completed = Boolean(existing.completed || inc.completed || stronger === 'completed');
      existing.completed = completed;
      existing.status = completed ? 'completed' : stronger;
    } else {
      draft.playlistVideos.push(
        createPlaylistVideo({
          playlistId: playlist.id,
          videoId: incVideoId,
          title: inc.title || `Video ${idx + 1}`,
          position: Number(inc.position ?? idx),
          duration: inc.duration || '',
          thumbnailUrl: inc.thumbnailUrl || '',
          url: inc.url || '',
          status: inc.completed ? 'completed' : 'not_started',
          completed: Boolean(inc.completed),
          unavailable: Boolean(inc.unavailable)
        })
      );
    }
  });

  // Retain removed/private videos from synced refreshes as unavailable without wiping user progress
  if (syncStatus === 'synced' && dedupedIncoming.length > 0) {
    for (const ev of existingForPl) {
      if (ev.videoId && !incomingIdSet.has(ev.videoId)) {
        ev.unavailable = true;
      }
    }
  }

  return playlist;
}

export function addManualVideoToPlaylistInDraft(draft, playlistId, videoInput = {}) {
  if (!draft) return null;
  if (!Array.isArray(draft.playlistVideos)) draft.playlistVideos = [];
  const pl = (draft.playlists || []).find((p) => p.id === playlistId);
  const existingForPl = draft.playlistVideos.filter((v) => v.playlistId === playlistId);
  const videoId = videoInput.videoId || '';
  const urlKey = normalizeUrlKey(videoInput.url);

  const duplicate = existingForPl.find(
    (v) => (videoId && v.videoId === videoId) || (urlKey && normalizeUrlKey(v.url) === urlKey)
  );
  if (duplicate) return duplicate;

  const created = createPlaylistVideo({
    playlistId,
    videoId,
    title: videoInput.title || `Manual Video ${existingForPl.length + 1}`,
    position: existingForPl.length,
    duration: videoInput.duration || '',
    url: videoInput.url || '',
    status: videoInput.completed ? 'completed' : 'not_started',
    completed: Boolean(videoInput.completed),
    notes: videoInput.notes || ''
  });
  draft.playlistVideos.push(created);
  if (pl) {
    pl.videoCount = Math.max(Number(pl.videoCount) || 0, existingForPl.length + 1);
  }
  return created;
}

export function togglePlaylistVideoInDraft(draft, videoRecordId, completedOverride = null) {
  if (!draft || !Array.isArray(draft.playlistVideos)) return null;
  const video = draft.playlistVideos.find((v) => v.id === videoRecordId);
  if (!video) return null;
  const nextCompleted = completedOverride !== null ? Boolean(completedOverride) : !video.completed;
  video.completed = nextCompleted;
  video.status = nextCompleted ? 'completed' : 'not_started';
  video.watchedDate = nextCompleted ? video.watchedDate || new Date().toISOString().slice(0, 10) : null;
  return video;
}

export function computePlaylistProgress(playlistId, playlistVideos = []) {
  const ordered = (playlistVideos || [])
    .filter((v) => v.playlistId === playlistId)
    .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
  const total = ordered.length;
  const completedCount = ordered.filter((v) => v.completed || v.status === 'completed').length;
  const percentage = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  const nextUpVideo =
    ordered.find((v) => !v.completed && v.status !== 'completed' && v.status !== 'skipped' && !v.unavailable) ||
    ordered.find((v) => !v.completed && v.status !== 'completed' && v.status !== 'skipped') ||
    null;
  return {
    videos: ordered,
    total,
    completedCount,
    percentage,
    nextUpVideo
  };
}

export function setPlaylistVideoStatusInDraft(
  draft,
  videoRecordId,
  { status = 'completed', notes = undefined, section = undefined, resourceId = '' } = {}
) {
  if (!draft || !Array.isArray(draft.playlistVideos)) return null;
  const video = draft.playlistVideos.find((v) => v.id === videoRecordId);
  if (!video) return null;

  const isDone = status === 'done' || status === 'completed';
  const mappedVideoStatus = isDone
    ? 'completed'
    : status === 'in_progress'
      ? 'in_progress'
      : status === 'skipped'
        ? 'skipped'
        : status === 'needs_revision'
          ? 'in_progress'
          : 'not_started';

  video.completed = isDone;
  video.status = mappedVideoStatus;
  if (notes !== undefined) video.notes = notes;
  if (section !== undefined) video.section = section;
  video.uiStatus = status;
  video.watchedDate = isDone ? video.watchedDate || new Date().toISOString().slice(0, 10) : null;

  if (!Array.isArray(draft.resourceProgress)) draft.resourceProgress = [];
  const resId = resourceId || video.playlistId;
  const vidKey = video.videoId || video.id;
  const rpId = `${resId}::${vidKey}`;
  const rpStatus = isDone ? 'done' : status;
  const idx = draft.resourceProgress.findIndex((rp) => rp.id === rpId);
  const nextRp = createResourceProgress({
    id: rpId,
    resourceId: resId,
    videoId: vidKey,
    status: rpStatus,
    doneAt: isDone ? new Date().toISOString() : null,
    notes: notes !== undefined ? notes : video.notes || '',
    section: section !== undefined ? section : video.section || '',
    updatedAt: new Date().toISOString()
  });
  if (idx >= 0) draft.resourceProgress[idx] = nextRp;
  else draft.resourceProgress.push(nextRp);

  return video;
}

export function markPlaylistUpToVideoInDraft(draft, playlistId, targetVideoRecordId) {
  if (!draft || !Array.isArray(draft.playlistVideos)) return [];
  const ordered = draft.playlistVideos
    .filter((v) => v.playlistId === playlistId)
    .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
  const targetIdx = ordered.findIndex((v) => v.id === targetVideoRecordId);
  if (targetIdx < 0) return [];

  const undoSnapshot = [];
  for (let i = 0; i <= targetIdx; i += 1) {
    const v = ordered[i];
    undoSnapshot.push({
      id: v.id,
      completed: Boolean(v.completed),
      status: v.status,
      uiStatus: v.uiStatus || (v.completed ? 'done' : 'not_started'),
      watchedDate: v.watchedDate || null
    });
    setPlaylistVideoStatusInDraft(draft, v.id, { status: 'done' });
  }
  return undoSnapshot;
}

export function restorePlaylistBatchUndoInDraft(draft, undoSnapshot = []) {
  if (!draft || !Array.isArray(draft.playlistVideos)) return 0;
  let restored = 0;
  for (const snap of undoSnapshot || []) {
    const video = draft.playlistVideos.find((v) => v.id === snap.id);
    if (video) {
      video.completed = snap.completed;
      video.status = snap.status;
      video.uiStatus = snap.uiStatus;
      video.watchedDate = snap.watchedDate;
      restored += 1;
    }
  }
  return restored;
}

export function addEvidenceThreadToResourceInDraft(draft, resourceId, { url, note, capturedAt = new Date().toISOString() } = {}) {
  if (!draft || !Array.isArray(draft.learningResources)) return null;
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return null;
  const res = draft.learningResources.find((r) => r.id === resourceId);
  if (!res) return null;
  if (!Array.isArray(res.evidence)) res.evidence = [];
  const exists = res.evidence.some((e) => normalizeUrlKey(e.url) === normalizeUrlKey(cleanUrl));
  if (!exists) {
    res.evidence.push({ url: cleanUrl, note: String(note || '').trim(), capturedAt });
  }
  if (res.provenance === 'candidate' && res.evidence.length >= 2) {
    res.provenance = 'community_validated';
  }
  res.updatedAt = capturedAt;
  return res;
}

export function updateResourceVerificationInDraft(draft, resourceId, verification = {}) {
  if (!draft || !Array.isArray(draft.learningResources)) return null;
  const res = draft.learningResources.find((r) => r.id === resourceId);
  if (!res) return null;
  res.verification = {
    ...(res.verification || {}),
    ...verification
  };
  if (verification.url !== undefined) {
    res.url = verification.url;
  }
  res.updatedAt = new Date().toISOString();
  return res;
}
