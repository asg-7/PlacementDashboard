import { evaluateGate2Eligibility } from '../utils/eligibility.js';

export const PRD_ELIGIBILITY_LABELS = {
  eligible: 'Eligible',
  likely_eligible: 'Likely eligible',
  unclear: 'Unclear',
  not_eligible: 'Not eligible',
  likely_ineligible: 'Likely ineligible',
  senior: 'Senior',
  internship_ppo_verified: 'Internship — PPO verified',
  internship_ppo_unclear: 'Internship — PPO unclear'
};

const SENIOR_TITLE_RE =
  /\b(?:senior|sr\.?|staff|principal|lead|tech\s+lead|team\s+lead|architect|manager|engineering\s+manager|director|head\s+of|vp|vice\s+president|chief|distinguished|fellow)\b/i;

const INTERNSHIP_TITLE_OR_TYPE_RE =
  /\b(?:intern|internship|summer\s+analyst|trainee\s+intern|co-op)\b/i;

const PPO_VERIFIED_RE =
  /\b(?:pre[-\s]*placement\s+offer|\bppo\b\s+(?:available|pathway|opportunity|included|offered|confirmed)|eligible\s+for\s+(?:full[-\s]*time\s+)?ppo|full[-\s]*time\s+conversion\s+(?:based\s+on\s+performance|pathway\s+documented)|conversion\s+to\s+full[-\s]*time\s+role\s+(?:after|upon)\s+completion)\b/i;

const PPO_EXCLUDED_RE =
  /\b(?:no\s+ppo|without\s+ppo|no\s+full[-\s]*time\s+conversion|no\s+conversion\s+pathway)\b/i;

const NON_TARGET_ROLE_TITLE_RE =
  /\b(?:accountant|chartered\s+accountant|hr\s+executive|human\s+resources|talent\s+acquisition|recruiter|legal\s+counsel|graphic\s+designer|sales\s+executive|business\s+development\s+manager|field\s+sales|content\s+writer|office\s+admin)\b/i;

const REQUIRED_SKILL_EXPERIENCE_RE =
  /\b(?:mandatory|must\s+have|required)\b[^.\n]{0,80}\b(?:[3-9]|1\d)\+\s*years\b/i;

const REMOTE_AMBIGUITY_RE =
  /\b(?:remote\s+(?:only\s+)?(?:in\s+)?(?:us|usa|united\s+states|uk|europe|emea|americas|canada|australia)|us\s+time\s+zone\s+only|must\s+reside\s+in\s+(?:us|uk|eu))\b/i;

/**
 * Classifies a job into the exact 7 PRD §5.2 eligibility labels:
 *   eligible | likely_eligible | unclear | not_eligible | senior |
 *   internship_ppo_verified | internship_ppo_unclear
 *
 * Returns plain-English explanation, reason codes, matched evidence, and
 * whether the job should be excluded from recommended entry-level feed.
 */
export function classifyJobEligibility(jobInput = {}, settings = {}) {
  const title = String(jobInput.title || '').trim();
  const description = String(jobInput.description || jobInput.jobDescription || '').trim();
  const location = String(jobInput.location || '').trim();
  const employmentType = String(jobInput.employmentType || '').toLowerCase();
  const combined = `${title}\n${description}`;
  const reasonCodes = [];
  const evidence = [];

  if (!title && !description) {
    return {
      label: 'unclear',
      displayLabel: PRD_ELIGIBILITY_LABELS.unclear,
      explanation: 'No job title or description provided; cannot verify eligibility.',
      reasonCodes: ['blank_input'],
      evidence: [],
      matchedText: '',
      conflictingText: '',
      missingUserInfo: [],
      humanConfirmations: ['Paste full job description or confirm eligibility manually.'],
      joiningAfterGraduation: 'unknown',
      excludeFromRecommended: false
    };
  }

  // 1. Seniority check (Senior title or 3+ years required) -> 'senior'
  const seniorTitleMatch = title.match(SENIOR_TITLE_RE);
  const gate2 = evaluateGate2Eligibility(description, settings);
  const threePlusMatch =
    description.match(/\b([3-9]|1\d)\s*\+\s*years?(?:\s+of)?(?:\s+\w+){0,3}\s*experience|\b([3-9]|1\d)\+\s*years(?:\s+required)?|\bminimum(?:\s+of)?\s+([3-9]|1\d)\s*years/i) ||
    combined.match(REQUIRED_SKILL_EXPERIENCE_RE);

  if (seniorTitleMatch || threePlusMatch || gate2.ruleApplied === 'experience_3_plus_years') {
    const matchText = seniorTitleMatch?.[0] || threePlusMatch?.[0] || gate2.matchedText;
    if (seniorTitleMatch) reasonCodes.push('senior_title');
    if (threePlusMatch || gate2.ruleApplied === 'experience_3_plus_years') reasonCodes.push('experience_3_plus_years');
    evidence.push(matchText);
    return {
      label: 'senior',
      displayLabel: PRD_ELIGIBILITY_LABELS.senior,
      explanation: `Classified as Senior due to "${matchText}". Excluded from recommended entry-level feed and kept for audit/history.`,
      reasonCodes,
      evidence,
      matchedText: matchText,
      conflictingText: gate2.conflictingText || '',
      missingUserInfo: gate2.missingUserInfo,
      humanConfirmations: gate2.humanConfirmations,
      joiningAfterGraduation: gate2.joiningAfterGraduation,
      excludeFromRecommended: true
    };
  }

  // 2. Explicit exclusions (batch year, CGPA below cutoff, active backlog block, strict degree exclusion)
  if (gate2.result === 'not_eligible' || gate2.result === 'likely_ineligible') {
    reasonCodes.push(gate2.ruleApplied || 'explicit_exclusion');
    if (gate2.matchedText) evidence.push(gate2.matchedText);
    return {
      label: 'not_eligible',
      displayLabel: PRD_ELIGIBILITY_LABELS.not_eligible,
      explanation: gate2.explanation,
      reasonCodes,
      evidence,
      matchedText: gate2.matchedText,
      conflictingText: gate2.conflictingText || '',
      missingUserInfo: gate2.missingUserInfo,
      humanConfirmations: gate2.humanConfirmations,
      joiningAfterGraduation: gate2.joiningAfterGraduation,
      excludeFromRecommended: true
    };
  }

  // 3. Location / Remote-region mismatch check
  const remoteGeoMismatch = combined.match(REMOTE_AMBIGUITY_RE) || location.match(REMOTE_AMBIGUITY_RE);
  if (remoteGeoMismatch) {
    reasonCodes.push('remote_region_restriction');
    evidence.push(remoteGeoMismatch[0]);
    return {
      label: 'not_eligible',
      displayLabel: PRD_ELIGIBILITY_LABELS.not_eligible,
      explanation: `Location/remote restriction "${remoteGeoMismatch[0]}" is outside India work eligibility.`,
      reasonCodes,
      evidence,
      matchedText: remoteGeoMismatch[0],
      conflictingText: '',
      missingUserInfo: gate2.missingUserInfo,
      humanConfirmations: gate2.humanConfirmations,
      joiningAfterGraduation: gate2.joiningAfterGraduation,
      excludeFromRecommended: true
    };
  }

  // 4. Internship PPO verification check
  const isInternship =
    employmentType === 'internship' ||
    INTERNSHIP_TITLE_OR_TYPE_RE.test(title) ||
    /\binternship\s+(?:role|program|opportunity|position)\b/i.test(description);

  if (isInternship) {
    const ppoExcluded = combined.match(PPO_EXCLUDED_RE);
    const ppoVerified = combined.match(PPO_VERIFIED_RE);
    if (ppoVerified && !ppoExcluded && gate2.result !== 'unclear') {
      reasonCodes.push('internship_ppo_documented');
      evidence.push(ppoVerified[0]);
      return {
        label: 'internship_ppo_verified',
        displayLabel: PRD_ELIGIBILITY_LABELS.internship_ppo_verified,
        explanation: `Internship with documented PPO pathway ("${ppoVerified[0]}"). ${gate2.explanation}`,
        reasonCodes,
        evidence,
        matchedText: ppoVerified[0],
        conflictingText: gate2.conflictingText || '',
        missingUserInfo: gate2.missingUserInfo,
        humanConfirmations: gate2.humanConfirmations,
        joiningAfterGraduation: gate2.joiningAfterGraduation,
        excludeFromRecommended: false
      };
    }

    const internEvidence = ppoExcluded?.[0] || title.match(INTERNSHIP_TITLE_OR_TYPE_RE)?.[0] || 'Internship';
    reasonCodes.push(ppoExcluded ? 'internship_no_ppo' : 'internship_ppo_unverified');
    evidence.push(internEvidence);
    return {
      label: 'internship_ppo_unclear',
      displayLabel: PRD_ELIGIBILITY_LABELS.internship_ppo_unclear,
      explanation: ppoExcluded
        ? `Internship explicitly indicates no PPO pathway ("${ppoExcluded[0]}").`
        : 'Internship listing does not document a verified PPO conversion pathway.',
      reasonCodes,
      evidence,
      matchedText: internEvidence,
      conflictingText: gate2.conflictingText || '',
      missingUserInfo: gate2.missingUserInfo,
      humanConfirmations: [...gate2.humanConfirmations, 'Confirm documented PPO conversion criteria before prioritizing.'],
      joiningAfterGraduation: gate2.joiningAfterGraduation,
      excludeFromRecommended: false
    };
  }

  // 5. Role-title mismatch check (non-IT roles like HR/Sales/Accounting)
  const nonTargetRoleMatch = title.match(NON_TARGET_ROLE_TITLE_RE);
  if (nonTargetRoleMatch) {
    reasonCodes.push('role_title_mismatch');
    evidence.push(nonTargetRoleMatch[0]);
    return {
      label: 'unclear',
      displayLabel: PRD_ELIGIBILITY_LABELS.unclear,
      explanation: `Role title ("${nonTargetRoleMatch[0]}") appears outside target IT/Data/Engineering roles; confirm if role matches your target track.`,
      reasonCodes,
      evidence,
      matchedText: nonTargetRoleMatch[0],
      conflictingText: '',
      missingUserInfo: gate2.missingUserInfo,
      humanConfirmations: gate2.humanConfirmations,
      joiningAfterGraduation: gate2.joiningAfterGraduation,
      excludeFromRecommended: false
    };
  }

  // 6. Conflicting inclusion + non-entry experience or unclear gate2 result
  if (gate2.result === 'unclear') {
    reasonCodes.push(gate2.ruleApplied || 'ambiguous_eligibility');
    if (gate2.matchedText) evidence.push(gate2.matchedText);
    return {
      label: 'unclear',
      displayLabel: PRD_ELIGIBILITY_LABELS.unclear,
      explanation: gate2.explanation,
      reasonCodes,
      evidence,
      matchedText: gate2.matchedText,
      conflictingText: gate2.conflictingText || '',
      missingUserInfo: gate2.missingUserInfo,
      humanConfirmations: gate2.humanConfirmations,
      joiningAfterGraduation: gate2.joiningAfterGraduation,
      excludeFromRecommended: false
    };
  }

  // 7. Eligible vs Likely eligible (explicit 2027 match + confirmed profile vs unconfirmed preconditions)
  const hasExplicit2027Signal =
    gate2.ruleApplied === 'explicit_inclusion_2027' ||
    gate2.ruleApplied === 'explicit_inclusion_year_range' ||
    gate2.ruleApplied === 'explicit_inclusion_final_year';

  const profileConfirmed =
    Boolean(settings.currentCgpa) &&
    settings.hasActiveBacklogs &&
    settings.hasActiveBacklogs !== 'unknown' &&
    Boolean(settings.confirmedGraduationDate) &&
    Boolean(settings.degreeTitle);

  if (gate2.matchedText) evidence.push(gate2.matchedText);

  if (hasExplicit2027Signal && profileConfirmed && gate2.humanConfirmations.length === 0) {
    reasonCodes.push(gate2.ruleApplied || 'verified_2027_match');
    return {
      label: 'eligible',
      displayLabel: PRD_ELIGIBILITY_LABELS.eligible,
      explanation: `${gate2.explanation} Confirmed 2027 graduate profile meets stated criteria.`,
      reasonCodes,
      evidence,
      matchedText: gate2.matchedText,
      conflictingText: gate2.conflictingText || '',
      missingUserInfo: [],
      humanConfirmations: [],
      joiningAfterGraduation: gate2.joiningAfterGraduation,
      excludeFromRecommended: false
    };
  }

  reasonCodes.push(gate2.ruleApplied || 'likely_eligible_signal');
  return {
    label: 'likely_eligible',
    displayLabel: PRD_ELIGIBILITY_LABELS.likely_eligible,
    explanation: gate2.explanation,
    reasonCodes,
    evidence,
    matchedText: gate2.matchedText,
    conflictingText: gate2.conflictingText || '',
    missingUserInfo: gate2.missingUserInfo,
    humanConfirmations: gate2.humanConfirmations,
    joiningAfterGraduation: gate2.joiningAfterGraduation,
    excludeFromRecommended: false
  };
}
