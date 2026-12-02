/**
 * Gate 1 Minimal Eligibility Engine (§6.1)
 * Implements ONLY the six wording rules specified in SPEC-MVP.md §6.1.
 * Precedence: explicit exclusion > explicit inclusion > unclear.
 */

const GATE1_RULES = [
  {
    id: 'graduated_2024_2026',
    pattern: /graduated\s*2024\s*[–—-]\s*2026/i,
    result: 'likely_ineligible',
    category: 'explicit_exclusion',
    explanation: 'Explicitly excludes 2027'
  },
  {
    id: 'three_plus_years',
    pattern: /3\+\s*years(?:\s+required)?/i,
    result: 'likely_ineligible',
    category: 'experience_wording',
    explanation: 'Not an entry-level requirement'
  },
  {
    id: 'batch_2027',
    pattern: /\b2027\s+batch\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: "Explicitly includes the user's graduation batch"
  },
  {
    id: 'graduates_2027',
    pattern: /\b2027\s+graduates\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: 'Explicit graduation-year match'
  },
  {
    id: 'final_year_students',
    pattern: /\bfinal[-\s]+year\s+students\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: 'Explicitly includes final-year candidates'
  },
  {
    id: 'freshers',
    pattern: /\bfreshers?\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: 'Fresher wording, subject to other requirements'
  }
];

/**
 * Evaluates a job description against the Gate 1 minimal 6-rule check.
 * @param {string} jobDescription
 * @returns {{
 *   result: 'likely_eligible' | 'likely_ineligible' | 'unclear',
 *   ruleApplied: string | null,
 *   matchedText: string,
 *   explanation: string,
 *   provisional: boolean,
 *   conflictingMatches: Array<{ ruleId: string, matchedText: string, result: string }>
 * }}
 */
export function evaluateGate1Eligibility(jobDescription) {
  const text = typeof jobDescription === 'string' ? jobDescription : '';
  const matches = [];

  for (const rule of GATE1_RULES) {
    const m = text.match(rule.pattern);
    if (m) {
      matches.push({
        rule,
        matchedText: m[0]
      });
    }
  }

  if (matches.length === 0) {
    return {
      result: 'unclear',
      ruleApplied: null,
      matchedText: '',
      explanation: 'None of the six Gate 1 eligibility phrases matched. Human confirmation required.',
      provisional: true,
      conflictingMatches: []
    };
  }

  // Precedence: GATE1_RULES is ordered exclusions/experience first, then inclusions
  const primary = matches[0];
  const conflictingMatches = matches
    .slice(1)
    .filter((m) => m.rule.result !== primary.rule.result)
    .map((m) => ({
      ruleId: m.rule.id,
      matchedText: m.matchedText,
      result: m.rule.result
    }));

  return {
    result: primary.rule.result,
    ruleApplied: primary.rule.id,
    matchedText: primary.matchedText,
    explanation: primary.rule.explanation,
    provisional: true,
    conflictingMatches
  };
}

/**
 * Classifies role-lane relevance from job title + description.
 */
export function inferRoleLane(title = '', description = '') {
  const combined = `${title} ${description}`.toLowerCase();
  if (/data\s*analy|business\s*analy|bi\s*analy|analytics/i.test(combined)) return 'Data Analytics';
  if (/data\s*engineer|etl|spark|airflow|pipeline|warehouse/i.test(combined)) return 'Data Engineering';
  if (/machine\s*learning|ml\s*engineer|applied\s*ml|data\s*scien|ai\s*engineer|nlp/i.test(combined)) return 'Applied Machine Learning';
  if (/backend|api\s*engineer|server[-\s]*side|fastapi|node|django/i.test(combined)) return 'Backend Development';
  if (/solutions?\s*engineer|sales\s*engineer|implementation/i.test(combined)) return 'Solutions Engineering';
  if (/\bqa\b|quality\s*assurance|test\s*engineer|sdet|industrial|automation|embedded/i.test(combined)) return 'QA and Industrial Technology';
  if (/software|sde|developer|full[-\s]*stack|engineer/i.test(combined)) return 'Software Engineering';
  return 'Other';
}
