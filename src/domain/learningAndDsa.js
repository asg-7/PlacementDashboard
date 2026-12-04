import {
  createDSAAttempt,
  createDSAProblem,
  createLearningItem,
  createPlaylist,
  createPlaylistVideo,
  createStableId,
  getStrongerDsaMastery,
  getStrongerVideoStatus,
  normalizeUrlKey
} from './canonicalModel.js';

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
  'Technical Communication'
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
  if (key.includes('dsa')) return 'DSA';
  return '';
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
      notes: `Prerequisites: ${bp.prerequisites}`,
      nextAction: bp.nextAction
    })
  );
}

export function mergeStarterRoadmapInDraft(draft) {
  if (!draft) return 0;
  if (!Array.isArray(draft.learningItems)) draft.learningItems = [];
  const existingIds = new Set(draft.learningItems.map((i) => i.id));
  const existingKeys = new Set(
    draft.learningItems.map((i) => `${String(i.category || '').toLowerCase()}::${String(i.topic || '').toLowerCase()}`)
  );
  let added = 0;
  for (const item of buildStarterRoadmapItems()) {
    const key = `${item.category.toLowerCase()}::${item.topic.toLowerCase()}`;
    if (!existingIds.has(item.id) && !existingKeys.has(key)) {
      draft.learningItems.push(item);
      added += 1;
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
  const solveType = normalizeSolveType(payload.solveType);
  const intervals = parseRevisionIntervals(
    payload.revisionIntervalsDays || draft.userPreferences?.revisionIntervalsDays
  );

  let problem = findMatchingDsaProblem(draft.dsaProblems, payload);
  const normalizedPrimary = normalizePatternName(payload.primaryPattern);
  const normalizedSecondary = Array.isArray(payload.secondaryPatterns)
    ? payload.secondaryPatterns.map(normalizePatternName).filter((x) => x !== normalizedPrimary)
    : [];

  if (!problem) {
    problem = createDSAProblem({
      id: payload.id || payload.canonicalProblemId,
      canonicalProblemId: payload.canonicalProblemId || payload.id,
      platform: payload.platform || 'LeetCode',
      platformId: payload.platformId || '',
      title: String(payload.title || '').trim() || 'Untitled Problem',
      aliases: Array.isArray(payload.aliases) ? payload.aliases : [],
      url: payload.url || '',
      difficulty: payload.difficulty || 'Medium',
      primaryPattern: normalizedPrimary,
      secondaryPatterns: normalizedSecondary,
      language: payload.language === 'C' ? 'C' : 'Python',
      masteryState: 'not_started',
      attemptCount: 0,
      firstAttemptAt: null,
      lastAttemptAt: null,
      solvedAt: null,
      independentSolved: false,
      complexityTime: payload.complexityTime || '',
      complexitySpace: payload.complexitySpace || '',
      mistakeNotes: payload.mistakeNotes || '',
      nextRevisionDate: null,
      revisionStage: 0
    });
    draft.dsaProblems.push(problem);
  } else {
    if (payload.title && !problem.title) problem.title = String(payload.title).trim();
    if (payload.url && !problem.url) problem.url = payload.url;
    if (payload.language) problem.language = payload.language === 'C' ? 'C' : 'Python';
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
    date: todayIso,
    attemptedAt: nowIso,
    language: payload.language || problem.language || 'Python',
    solveType,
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
    patternOverrides = {}
  } = {}
) {
  const attemptsByProblem = new Map();
  for (const att of dsaAttempts || []) {
    const pid = att.canonicalProblemId || att.problemId;
    if (!pid) continue;
    if (!attemptsByProblem.has(pid)) attemptsByProblem.set(pid, []);
    attemptsByProblem.get(pid).push(att);
  }

  const patternStats = DSA_PATTERNS.map((patternName) => {
    const seenIds = new Set();
    const mapped = [];
    for (const p of dsaProblems || []) {
      const pid = p.canonicalProblemId || p.id;
      if (!pid || seenIds.has(pid)) continue;
      const pPatterns = [
        normalizePatternName(p.primaryPattern),
        ...(p.secondaryPatterns || []).map(normalizePatternName)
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
    } else if (attemptedCount >= 2 && independentRate < 0.5) {
      computedHealth = 'Weak';
      reason = `${solvedIndependently}/${attemptedCount} independent (${independentPct}%) is below 50% with >= 2 attempted`;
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
      reason = `${solvedIndependently}/${attemptedCount} independent (${independentPct}% >= 50%)`;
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
  for (const p of dsaProblems || []) {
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
    patterns: patternStats,
    weakCount: patternStats.filter((s) => s.health === 'Weak').length,
    totals: {
      uniqueProblems: uniqueList.length,
      uniqueAttempted,
      uniqueIndependentSolved
    }
  };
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
