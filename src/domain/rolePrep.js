import { readJobDescription } from '../utils/jdCompression.js';

export const ROLE_FAMILIES = [
  'Data/AI',
  'Backend',
  'Python',
  'Java',
  'Frontend',
  'DevOps/Cloud',
  'QA/Support',
  'General SDE',
  'Unknown'
];

const ROLE_FAMILY_RULES = [
  {
    family: 'Data/AI',
    titleRe: /\b(?:data\s+engineer|data\s+analyst|business\s+analyst|bi\s+analyst|analytics\s+engineer|machine\s+learning|ml\s+engineer|applied\s+ml|ai\s+engineer|data\s+scien)\b/i,
    jdRe: /\b(?:sql|etl|elt|airflow|spark|pandas|scikit-learn|pytorch|tensorflow|power\s*bi|tableau|data\s+warehouse|snowflake|bigquery)\b/gi
  },
  {
    family: 'Backend',
    titleRe: /\b(?:backend|back[-\s]?end|server[-\s]?side|api\s+engineer|platform\s+engineer|distributed\s+systems)\b/i,
    jdRe: /\b(?:rest\s*api|http|microservices|postgresql|mysql|mongodb|redis|authentication|jwt|fastapi|django|spring\s+boot|node\.?js)\b/gi
  },
  {
    family: 'Python',
    titleRe: /\bpython\s+(?:developer|engineer|intern|trainee)\b/i,
    jdRe: /\b(?:python|pytest|virtualenv|pip|flask|fastapi|django|pandas)\b/gi
  },
  {
    family: 'Java',
    titleRe: /\bjava\s+(?:developer|engineer|intern|trainee)\b/i,
    jdRe: /\b(?:java|spring\s+boot|jvm|maven|gradle|hibernate|collections)\b/gi
  },
  {
    family: 'Frontend',
    titleRe: /\b(?:frontend|front[-\s]?end|ui\s+engineer|react\s+developer|web\s+developer)\b/i,
    jdRe: /\b(?:react|javascript|typescript|html|css|dom|accessibility|redux|next\.?js)\b/gi
  },
  {
    family: 'DevOps/Cloud',
    titleRe: /\b(?:devops|cloud\s+engineer|sre|site\s+reliability|infrastructure|platform\s+ops)\b/i,
    jdRe: /\b(?:linux|docker|kubernetes|ci\/cd|github\s+actions|aws|gcp|azure|terraform|monitoring)\b/gi
  },
  {
    family: 'QA/Support',
    titleRe: /\b(?:qa|quality\s+assurance|sdet|test\s+engineer|support\s+engineer|technical\s+support|solutions?\s+engineer)\b/i,
    jdRe: /\b(?:selenium|playwright|pytest|test\s+cases|bug\s+reports|api\s+testing|troubleshooting)\b/gi
  },
  {
    family: 'General SDE',
    titleRe: /\b(?:software\s+engineer|sde|software\s+developer|graduate\s+engineer|associate\s+engineer|full[-\s]?stack)\b/i,
    jdRe: /\b(?:data\s+structures|algorithms|oop|git|sql|testing|rest)\b/gi
  }
];

const TOPIC_LIBRARY = {
  'Data/AI': [
    { id: 'sql-windows', label: 'SQL window functions, CTEs & query tuning', routeId: 'learning', topicKey: 'SQL', resourceName: 'LeetCode SQL 50' },
    { id: 'pandas-etl', label: 'Python, Pandas & ETL data modelling', routeId: 'learning', topicKey: 'Data Engineering', resourceName: 'Kaggle Learn' },
    { id: 'ml-eval', label: 'ML evaluation metrics & leakage prevention', routeId: 'learning', topicKey: 'Applied ML', resourceName: 'StatQuest' }
  ],
  Backend: [
    { id: 'rest-http', label: 'REST APIs, HTTP status codes & auth flows', routeId: 'learning', topicKey: 'Backend & APIs', resourceName: 'System Design Primer' },
    { id: 'sql-indexing', label: 'SQL indexing, normalization & DBMS ACID', routeId: 'learning', topicKey: 'SQL', resourceName: 'LeetCode SQL 50' },
    { id: 'dsa-arrays', label: 'DSA core patterns: Arrays, Hashing & Two Pointers', routeId: 'dsa', topicKey: 'Arrays & Hashing', resourceName: 'NeetCode' }
  ],
  Python: [
    { id: 'py-core', label: 'Python data structures, OOP, exceptions & venv', routeId: 'learning', topicKey: 'Python', resourceName: 'CodeWithHarry Python' },
    { id: 'py-testing', label: 'Unit testing (pytest) & API scripting', routeId: 'learning', topicKey: 'Python', resourceName: null },
    { id: 'dsa-py', label: 'Beginner DSA problem solving in Python', routeId: 'dsa', topicKey: 'Arrays & Hashing', resourceName: 'NeetCode' }
  ],
  Java: [
    { id: 'java-oop', label: 'Java OOP, Collections, Generics & Exceptions', routeId: 'learning', topicKey: 'OOP', resourceName: null },
    { id: 'dsa-java', label: 'DSA fundamentals & complexity analysis', routeId: 'dsa', topicKey: 'Binary Search', resourceName: 'Striver A2Z' }
  ],
  Frontend: [
    { id: 'fe-dom', label: 'HTML, CSS, DOM & JavaScript async/fetch', routeId: 'learning', topicKey: 'Frontend', resourceName: null },
    { id: 'fe-a11y', label: 'API integration, accessibility & component testing', routeId: 'learning', topicKey: 'Frontend', resourceName: null }
  ],
  'DevOps/Cloud': [
    { id: 'devops-linux', label: 'Linux CLI, networking basics & Git workflows', routeId: 'learning', topicKey: 'DevOps', resourceName: null },
    { id: 'devops-docker', label: 'Docker containers, CI/CD & cloud fundamentals', routeId: 'learning', topicKey: 'Cloud & DevOps', resourceName: 'Docker Getting Started' }
  ],
  'QA/Support': [
    { id: 'qa-cases', label: 'Test case design, bug reports & edge cases', routeId: 'learning', topicKey: 'Testing', resourceName: null },
    { id: 'qa-api-sql', label: 'API verification & SQL data validation queries', routeId: 'learning', topicKey: 'SQL', resourceName: 'LeetCode SQL 50' }
  ],
  'General SDE': [
    { id: 'sde-dsa', label: 'Core DSA patterns (Arrays, Sliding Window, Trees)', routeId: 'dsa', topicKey: 'Arrays & Hashing', resourceName: 'NeetCode' },
    { id: 'sde-cs', label: 'OOP, DBMS/SQL & OS/CN interview fundamentals', routeId: 'learning', topicKey: 'Core CS', resourceName: 'Striver A2Z' },
    { id: 'sde-git', label: 'REST APIs, Git & clean modular code', routeId: 'learning', topicKey: 'Backend & APIs', resourceName: 'System Design Primer' }
  ],
  Unknown: [
    { id: 'unk-core', label: 'Review JD manually and practice core Python/SQL + DSA basics', routeId: 'dsa', topicKey: 'Arrays & Hashing', resourceName: 'NeetCode' }
  ]
};

export function inferRoleFamilyWithConfidence(job = {}) {
  const title = String(job.title || '').trim();
  const jd = String(job.jobDescription || readJobDescription(job) || '').trim();

  if (!title && !jd) {
    return { family: 'Unknown', confidence: 'unknown', evidence: 'No title or JD available' };
  }

  for (const rule of ROLE_FAMILY_RULES) {
    const titleMatch = title.match(rule.titleRe);
    if (titleMatch) {
      return {
        family: rule.family,
        confidence: 'high',
        evidence: `Title matched "${titleMatch[0]}"`
      };
    }
  }

  let bestRule = null;
  let bestMatches = [];
  for (const rule of ROLE_FAMILY_RULES) {
    const hits = [...jd.matchAll(rule.jdRe)].map((m) => m[0]);
    const uniqueHits = [...new Set(hits.map((h) => h.toLowerCase()))];
    if (uniqueHits.length > bestMatches.length) {
      bestMatches = uniqueHits;
      bestRule = rule;
    }
  }

  if (bestRule && bestMatches.length >= 2) {
    return {
      family: bestRule.family,
      confidence: 'medium',
      evidence: `JD skills matched: ${bestMatches.slice(0, 4).join(', ')}`
    };
  }

  return {
    family: 'Unknown',
    confidence: 'unknown',
    evidence: 'Insufficient role-specific signals in title/JD'
  };
}

/**
 * Generates role-specific preparation tips linked to Gate 2 topics/resources.
 * Missing resources are explicitly flagged rather than creating dead links.
 */
export function buildRolePrepChecklist(job = {}, curriculumLinks = []) {
  const roleInfo = inferRoleFamilyWithConfidence(job);
  const baseTopics = TOPIC_LIBRARY[roleInfo.family] || TOPIC_LIBRARY.Unknown;
  const extractedSkills = Array.isArray(job.skills) ? job.skills : [];

  const resourceMap = new Map(
    (curriculumLinks || []).map((r) => [String(r.name || '').toLowerCase(), r])
  );

  const items = baseTopics.map((t) => {
    const linkedRes = t.resourceName ? resourceMap.get(t.resourceName.toLowerCase()) : null;
    const hasLink = Boolean(linkedRes?.url || t.routeId);
    const hasExternalResource = Boolean(linkedRes?.url);
    return {
      id: t.id,
      label: t.label,
      routeId: t.routeId,
      topicKey: t.topicKey,
      hasGate2Target: hasLink,
      hasVerifiedExternalResource: hasExternalResource,
      externalResourceUrl: linkedRes?.url || null,
      externalResourceVerified: Boolean(linkedRes?.verified),
      missingResourceReason: !t.resourceName || (linkedRes && !linkedRes.url)
        ? `No verified external link in catalogue yet for "${t.topicKey}"`
        : null
    };
  });

  // Add extracted JD-skill-specific tip if relevant (e.g. Docker / SQL / React)
  if (extractedSkills.length > 0) {
    const topSkills = extractedSkills.slice(0, 4).join(', ');
    items.push({
      id: 'jd-skills-drill',
      label: `JD-named skills drill: ${topSkills}`,
      routeId: 'learning',
      topicKey: extractedSkills[0],
      hasGate2Target: true,
      hasVerifiedExternalResource: false,
      externalResourceUrl: null,
      externalResourceVerified: false,
      missingResourceReason: null
    });
  }

  return {
    roleFamily: roleInfo.family,
    confidence: roleInfo.confidence,
    evidence: roleInfo.evidence,
    basisLabel: `Based on job description (${roleInfo.confidence} confidence)`,
    items
  };
}
